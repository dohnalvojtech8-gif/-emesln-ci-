-- Náš domov – fáze 6: Finanční guru.
--
-- Všechna čísla počítá databáze z uložených záznamů. Klient z nich jen skládá vysvětlení a doporučení.
-- Druhy výdajů, které guru rozlišuje:
--  * pravidelný   = platba s pravidelným předpisem,
--  * mimořádný    = velký ojedinělý výdaj (oprava auta, dovolená); uživatel může zařazení opravit,
--  * běžný        = všechno ostatní, z toho se odhaduje, kolik bude potřeba na další dny.
-- Druhy příjmů: pravidelný (s předpisem), opakovaný (stejný zdroj aspoň ve třech měsících), jednorázový.

create table public.guru_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  enabled boolean not null default true,
  -- Vypnuté části.
  disabled text[] not null default '{}'
    check (disabled <@ array['income', 'spending', 'overspending', 'savings', 'score', 'monthly', 'lessons', 'goals', 'compare', 'unusual']),
  -- Jak často přijde souhrn a rada.
  frequency text not null default 'week' check (frequency in ('day', 'week', 'month')),
  -- Vlastní rezerva na účtu; prázdná = navrhne ji guru.
  reserve bigint check (reserve between 0 and 100000000000),
  -- Lekce: {"rezerva": "read" | "saved" | "hidden"}
  lessons jsonb not null default '{}' check (jsonb_typeof(lessons) = 'object' and length(lessons::text) < 2000)
);
create function private.guru_defaults() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.guru_settings (user_id) values (new.id) on conflict do nothing;
  return null;
end $$;
create trigger guru_defaults after insert on public.profiles for each row execute function private.guru_defaults();
insert into public.guru_settings (user_id) select id from public.profiles on conflict do nothing;

-- Oprava zařazení výdaje: mimořádný, nebo běžný. Platí jen pro výpočty toho, kdo ji udělal.
create table public.guru_marks (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  transaction_id uuid not null references public.transactions (id) on delete cascade,
  exceptional boolean not null,
  primary key (user_id, transaction_id)
);
create index guru_marks_transaction on public.guru_marks (transaction_id);

-- Osobní plán. Odmítnutý návrh zůstává uložený, aby ho guru hned nenabízel znovu.
create table public.guru_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Doporučení, ze kterého úkol vznikl.
  tip text not null check (char_length(tip) between 1 and 80),
  -- limit = utratit v kategorii nejvýš, small = drobné nákupy nejvýš, save = odložit aspoň, repay = splatit aspoň, check = jednorázový krok
  kind text not null check (kind in ('limit', 'small', 'save', 'repay', 'check')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  step text not null default '' check (char_length(step) <= 500),
  category_id uuid references public.categories (id) on delete set null,
  target bigint check (target between 0 and 100000000000),
  -- Kolik to bylo obvykle, než úkol začal.
  baseline bigint,
  from_on date not null default private.today(),
  to_on date not null,
  status text not null default 'active' check (status in ('active', 'rejected', 'cancelled', 'done', 'missed')),
  -- Naměřený výsledek na konci.
  result bigint,
  created_at timestamptz not null default now(),
  evaluated_at timestamptz,
  check (to_on >= from_on and to_on <= from_on + 400),
  check ((kind = 'check') = (target is null)),
  check (kind <> 'limit' or category_id is not null or status <> 'active')
);
create index guru_tasks_user on public.guru_tasks (user_id, created_at desc);
create unique index guru_tasks_one_active on public.guru_tasks (user_id, tip) where status = 'active';

-- Odhady a průměry jsou v celých korunách, haléře by předstíraly přesnost.
create function private.crowns(p numeric) returns bigint
language sql immutable set search_path = '' as $$ select (round(p / 100) * 100)::bigint $$;

-- ───────────────────────── Pohyby se zařazením ─────────────────────────

create function private.guru_flows(p_scope text, p_user uuid, p_from date) returns table (
  id uuid, day date, side text, refund boolean, amount bigint, category_id uuid, recurring_id uuid, title text, source text, kind text, usual bigint, odd boolean, marked boolean)
language sql stable set search_path = '' as $$
  -- Vše jako materialized: jinak by databáze mediány počítala znovu pro každý řádek.
  with f as materialized (
    -- `base` je výdaj, ke kterému pohyb patří: u vratky ten původní, jinak on sám.
    select x.id, x.day, x.side, x.refund, x.amount, x.category_id, x.recurring_id, t.title, k.key as category_key, k.key is null as custom_category,
      case when x.refund then x.bill_id else x.id end as base_id, case when x.refund then p.amount else x.amount end as base_amount,
      private.name_key(coalesce(nullif(btrim(t.counterparty), ''), t.title)) as source, coalesce(x.category_id::text, '') as category
    -- Do konce měsíce: výdaj zaplacený před splatností patří do stejného měsíce jako v přehledech.
    from private.flows(p_scope, p_user, least(p_from, private.today() - 200), (date_trunc('month', private.today()) + interval '1 month')::date - 1) x
    join public.transactions t on t.id = x.id left join public.transactions p on x.refund and p.id = x.bill_id
    left join public.categories k on k.id = x.category_id
    where x.status = 'done'
  ), recent as materialized (
    select * from f where day > private.today() - 200
  ), medians as materialized (
    select category, count(*) as n, percentile_cont(0.5) within group (order by amount) as mid from recent
    where side = 'expense' and not refund and recurring_id is null group by 1
  ), typical as materialized (
    select percentile_cont(0.5) within group (order by total) as mid from (
      select sum(amount) as total from recent where side = 'expense' group by date_trunc('month', day)) m
  ), sources as materialized (
    select source, count(distinct date_trunc('month', day)) as months from recent where side = 'income' group by 1
  ), incomes as materialized (
    -- Podnikání nebo výplata od různých lidí je pořád opakovaný příjem. Dar a prodej věci ne.
    select category, count(distinct date_trunc('month', day)) as months from recent
    where side = 'income' and category <> '' and (category_key in ('salary', 'business') or custom_category) group by 1
  ), sorted as (
    select f.*, d.mid, d.n, m.exceptional as mark, coalesce(s.months, 0) >= 3 or coalesce(i.months, 0) >= 3 as repeated,
      f.side = 'expense' and f.recurring_id is null and coalesce(m.exceptional, coalesce(f.category_key, '') not in ('rent', 'housing', 'energy', 'phone', 'subscriptions')
        and f.base_amount >= 100000 and f.base_amount >= 0.2 * typical.mid and (d.n < 4 or f.base_amount >= 3 * d.mid)) as exceptional
    from f cross join typical
    left join medians d on f.side = 'expense' and d.category = f.category
    left join sources s on f.side = 'income' and s.source = f.source
    left join incomes i on f.side = 'income' and i.category = f.category
    left join public.guru_marks m on m.user_id = p_user and m.transaction_id = f.base_id
    where f.day >= p_from
  )
  select id, day, side, refund, amount, category_id, recurring_id, title, source,
    case when recurring_id is not null then 'regular' when side = 'income' then case when repeated then 'repeated' else 'once' end
      when coalesce(exceptional, false) then 'exceptional' else 'common' end,
    mid::bigint, side = 'expense' and not refund and recurring_id is null and (coalesce(exceptional, false) or (n >= 5 and amount >= 50000 and amount >= 3 * mid)),
    mark is not null and not refund
  from sorted
$$;

-- Měsíce od prvního záznamu. `whole` = celý měsíc s daty, z rozběhnutého se nedělají závěry.
create function private.guru_months(p_scope text, p_user uuid) returns table (
  month date, whole boolean, income bigint, once bigint, expense bigint, regular bigint, exceptional bigint, common bigint)
language sql stable set search_path = '' as $$
  with f as materialized (select * from private.guru_flows(p_scope, p_user, (date_trunc('month', private.today()) - interval '12 months')::date)),
  start as (select min(day) as first from f)
  select m::date, m::date < date_trunc('month', private.today()) and (m::date >= start.first or start.first - m::date <= 4),
    coalesce(sum(f.amount) filter (where f.side = 'income'), 0)::bigint, coalesce(sum(f.amount) filter (where f.kind = 'once'), 0)::bigint,
    coalesce(sum(f.amount) filter (where f.side = 'expense'), 0)::bigint, coalesce(sum(f.amount) filter (where f.side = 'expense' and f.kind = 'regular'), 0)::bigint,
    coalesce(sum(f.amount) filter (where f.kind = 'exceptional'), 0)::bigint, coalesce(sum(f.amount) filter (where f.kind = 'common'), 0)::bigint
  from start cross join generate_series(date_trunc('month', start.first::timestamp), date_trunc('month', private.today()::timestamp), interval '1 month') m
  left join f on date_trunc('month', f.day::timestamp) = m
  group by m, start.first order by 1
$$;

-- Běžné výdaje na jeden den z posledních 90 dní, bez pravidelných a mimořádných.
create function private.guru_daily(p_scope text, p_user uuid) returns table (daily bigint, days integer, exact numeric)
language sql stable set search_path = '' as $$
  select case when x.days >= 7 then greatest(0, private.crowns(x.total / x.days)) end, x.days, case when x.days >= 7 then greatest(0, x.total / x.days) else 0 end from (
    select coalesce(sum(amount) filter (where kind = 'common'), 0) as total, least(90, private.today() - min(day) + 1) as days
    from private.guru_flows(p_scope, p_user, private.today() - 89)) x
$$;

-- ───────────────────────── Bezpečně volné peníze ─────────────────────────

-- Zůstatky vlastních účtů. Počítají se i příspěvky ostatních, které na účet přišly a které uživatel sám nemusí vidět.
create function private.own_balances(p_user uuid) returns table (kind text, balance bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is distinct from p_user and (select auth.uid()) is not null then raise exception 'Cizí účty.' using errcode = '42501'; end if;
  return query select a.kind, (a.opening_balance
      + coalesce((select sum(t.direction * t.amount) from public.transactions t where t.account_id = a.id and t.status = 'done'), 0)
      + coalesce((select sum(t.amount) from public.transactions t where t.to_account_id = a.id and t.status = 'done'), 0)
      + coalesce((select sum(c.amount) from public.transactions b join public.transactions c on c.parent_id = b.id
          where b.account_id = a.id and b.status = 'done' and c.type = 'contribution' and c.status = 'done' and not c.auto_cover), 0))::bigint
    from public.accounts a where a.owner_id = p_user and not a.archived and a.currency = 'CZK';
end $$;

-- Co je potřeba do zadaného dne zaplatit: vlastní plánované platby, vlastní podíly a dluhy. Každý závazek jednou.
create function private.guru_upcoming(p_user uuid, p_until date) returns table (id uuid, title text, due_on date, amount bigint, kind text)
language sql stable set search_path = '' as $$
  select t.id, t.title, t.due_on, t.amount, 'bill' from public.transactions t
  where t.owner_id = p_user and t.household_id is null and t.status = 'planned' and t.bucket = 'expense' and t.due_on between private.today() - 60 and p_until
  union all
  select s.transaction_id, s.title, coalesce(s.due_on, s.period), s.amount - s.paid, 'share' from public.share_status s
  where s.user_id = p_user and s.status in ('unpaid', 'partial', 'overdue') and s.paid < s.amount and coalesce(s.due_on, s.period) <= p_until
  union all
  select d.id, d.title, d.due_on, d.amount - d.repaid, 'debt' from public.debt_status d
  where d.owner_id = p_user and d.type in ('loan', 'liability') and d.due_on <= p_until and d.repaid < d.amount
$$;

create function private.guru_money(p_user uuid) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  v_today date := private.today(); v_balance bigint; v_savings bigint; v_accounts integer; v_whole integer; v_avg numeric; v_dev numeric;
  v_stability text; v_middle numeric; v_weak numeric; v_careful numeric; v_expense bigint; v_daily bigint; v_days integer; v_until date; v_next record; v_upcoming bigint; v_items jsonb;
  v_expected bigint; v_exact numeric; v_own_reserve bigint; v_reserve bigint; v_goals bigint; v_covered bigint; v_ready bigint; v_week bigint;
begin
  select coalesce(sum(b.balance) filter (where b.kind <> 'savings'), 0), coalesce(sum(b.balance) filter (where b.kind = 'savings'), 0), count(*)
    into v_balance, v_savings, v_accounts from private.own_balances(p_user) b;

  -- Příjem pro plánování: posledních šest celých měsíců bez jednorázových příjmů.
  with last as (select income - once as steady, expense - exceptional as spent from private.guru_months('mine', p_user) where whole order by month desc limit 6),
  ranked as (select steady, spent, row_number() over (order by steady) as n, count(*) over () as total from last)
  select count(*), avg(steady), stddev_pop(steady), private.crowns(percentile_cont(0.5) within group (order by spent)::numeric),
    percentile_cont(0.5) within group (order by steady), avg(steady) filter (where n <= ceil(total / 2.0)) into v_whole, v_avg, v_dev, v_expense, v_middle, v_weak from ranked;
  v_stability := case when v_whole < 3 or coalesce(v_avg, 0) <= 0 then 'unknown' when v_dev / v_avg <= 0.15 then 'stable' when v_dev / v_avg <= 0.4 then 'varying' else 'irregular' end;
  -- Stálý příjem = prostřední měsíc. Jinak průměr slabší poloviny měsíců, ať plán nestojí na jednom dobrém měsíci.
  v_careful := case when v_stability = 'stable' then v_middle else v_weak end;

  select d.daily, d.days, coalesce(d.exact, 0) into v_daily, v_days, v_exact from private.guru_daily('mine', p_user) d;
  -- Bez celého měsíce poslouží denní průměr a předpisy pravidelných plateb.
  if v_whole = 0 or v_expense is null then
    v_expense := private.crowns(v_exact * 30.4 + coalesce((select sum(r.monthly) from private.guru_recurring('mine', p_user) r), 0));
  end if;

  select t.due_on, t.amount, t.title into v_next from public.transactions t
  where t.owner_id = p_user and t.household_id is null and t.status = 'planned' and t.bucket = 'income' and t.recurring_id is not null and t.due_on > v_today
  order by t.due_on limit 1;
  v_until := case when v_next.due_on is not null and v_stability <> 'irregular' then least(greatest(v_next.due_on - 1, v_today + 13), v_today + 44) else v_today + 29 end;

  select coalesce(sum(u.amount), 0), coalesce(jsonb_agg(to_jsonb(u) order by u.due_on, u.title), '[]') into v_upcoming, v_items from private.guru_upcoming(p_user, v_until) u;
  v_expected := private.crowns(v_exact * (v_until - v_today + 1));

  select s.reserve into v_own_reserve from public.guru_settings s where s.user_id = p_user;
  v_reserve := coalesce(v_own_reserve, ceil(v_expense * (case v_stability when 'stable' then 0.5 when 'irregular' then 1 else 0.75 end) / 10000.0)::bigint * 10000);
  select coalesce(sum(greatest(g.saved, 0)), 0) into v_goals from public.goal_status g where g.owner_id = p_user and g.household_id is null and g.status = 'active';
  v_covered := least(greatest(v_savings, 0), v_reserve + v_goals);
  v_ready := v_balance - v_upcoming - v_expected;

  select coalesce(sum(f.amount), 0) into v_week from private.guru_flows('mine', p_user, v_today - 6) f where f.side = 'income';

  return jsonb_build_object('accounts', v_accounts, 'balance', v_balance, 'savings', v_savings, 'until', v_until,
    'next_income', case when v_next.due_on is not null then jsonb_build_object('day', v_next.due_on, 'amount', v_next.amount, 'title', v_next.title) end,
    'upcoming', v_upcoming, 'items', v_items, 'daily', v_daily, 'days', v_days, 'expected', v_expected,
    'reserve', v_reserve, 'own_reserve', v_own_reserve is not null, 'goals', v_goals, 'covered', v_covered,
    'ready', v_ready, 'safe', v_ready - (v_reserve + v_goals - v_covered),
    'stability', v_stability, 'spread', case when v_avg > 0 then round(v_dev / v_avg, 3) end, 'whole_months', v_whole,
    'average_income', private.crowns(v_avg), 'careful_income', private.crowns(v_careful), 'month_expense', v_expense, 'week_income', v_week);
end $$;

-- Pravidelné platby přepočtené na měsíc. U společných jen vlastní podíl, v pohledu domácnosti celá částka.
create function private.guru_recurring(p_scope text, p_user uuid) returns table (id uuid, title text, category_id uuid, monthly bigint, shared boolean)
language sql stable set search_path = '' as $$
  select r.id, r.title, r.category_id, private.crowns(x.amount * case r.unit when 'day' then 30.4 when 'week' then 4.35 when 'month' then 1 else 1 / 12.0 end / r.every), r.household_id is not null
  from public.recurring_payments r cross join lateral (
    select case when r.household_id is null or p_scope = 'household' then r.amount
      else (select sum(s.amount) from jsonb_to_recordset(r.shares) s (user_id uuid, amount bigint) where s.user_id = p_user) end as amount) x
  where r.type = 'expense' and r.status = 'active' and x.amount > 0 and (r.end_on is null or r.end_on >= private.today())
    and case p_scope when 'mine' then (r.household_id is null and r.owner_id = p_user) or r.household_id = private.my_household() else r.household_id = private.my_household() end
$$;

-- ───────────────────────── Podklady pro stránku guru ─────────────────────────

create function private.guru_categories(p_scope text, p_user uuid) returns table (
  id uuid, now bigint, now_common bigint, records bigint, before bigint, before_common bigint, month_common bigint, usual bigint)
language sql stable set search_path = '' as $$
  with m as (select date_trunc('month', private.today())::date as this, private.today() - date_trunc('month', private.today())::date as passed),
  f as materialized (select x.*, date_trunc('month', x.day)::date as month from private.guru_flows(p_scope, p_user, (date_trunc('month', private.today()) - interval '6 months')::date) x where x.side = 'expense'),
  -- Celé měsíce s daty, nejvýš šest.
  whole as (select g.month, row_number() over (order by g.month desc) as n from private.guru_months(p_scope, p_user) g where g.whole order by g.month desc limit 6),
  used as (select distinct category_id from f),
  monthly as (
    select u.category_id, w.month, w.n, coalesce(sum(f.amount) filter (where f.kind = 'common'), 0) as common,
      coalesce(sum(f.amount) filter (where f.day - f.month <= m.passed), 0) as part,
      coalesce(sum(f.amount) filter (where f.kind = 'common' and f.day - f.month <= m.passed), 0) as part_common
    from used u cross join m cross join whole w left join f on f.month = w.month and f.category_id is not distinct from u.category_id
    group by 1, 2, 3)
  select u.category_id,
    coalesce((select sum(f.amount) from f, m where f.month = m.this and f.category_id is not distinct from u.category_id), 0)::bigint,
    coalesce((select sum(f.amount) from f, m where f.month = m.this and f.kind = 'common' and f.category_id is not distinct from u.category_id), 0)::bigint,
    (select count(*) from f, m where f.month = m.this and not f.refund and f.category_id is not distinct from u.category_id),
    (select private.crowns(avg(y.part)) from monthly y where y.n <= 3 and y.category_id is not distinct from u.category_id),
    (select private.crowns(avg(y.part_common)) from monthly y where y.n <= 3 and y.category_id is not distinct from u.category_id),
    (select private.crowns(avg(y.common)) from monthly y where y.n <= 3 and y.category_id is not distinct from u.category_id),
    (select private.crowns(percentile_cont(0.5) within group (order by y.common)::numeric) from monthly y where y.category_id is not distinct from u.category_id)
  from used u
$$;

create function public.guru(p_scope text) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  v_me uuid := (select auth.uid()); v_today date := private.today(); v_month date := date_trunc('month', private.today())::date;
  v_end date := (date_trunc('month', private.today()) + interval '1 month')::date - 1; v_result jsonb; v_spent bigint; v_planned bigint;
begin
  if p_scope not in ('mine', 'household') then raise exception 'Neznámý přehled.' using errcode = 'P0001'; end if;
  select coalesce(sum(amount) filter (where status = 'done'), 0), coalesce(sum(amount) filter (where status = 'planned'), 0) into v_spent, v_planned
  from private.flows(p_scope, v_me, v_month, v_end) where side = 'expense';
  if p_scope = 'mine' then
    v_planned := coalesce((select sum(u.amount) from private.guru_upcoming(v_me, v_end) u where u.kind <> 'debt' and u.due_on >= v_month), 0);
  end if;
  v_result := jsonb_build_object('today', v_today,
    'months', (select coalesce(jsonb_agg(to_jsonb(m) order by m.month), '[]') from private.guru_months(p_scope, v_me) m),
    'categories', (select coalesce(jsonb_agg(to_jsonb(c) order by c.now desc, c.month_common desc), '[]') from private.guru_categories(p_scope, v_me) c),
    'recurring', (select coalesce(jsonb_agg(to_jsonb(r) order by r.monthly desc), '[]') from private.guru_recurring(p_scope, v_me) r),
    'unusual', (select coalesce(jsonb_agg(to_jsonb(u) order by u.day desc), '[]') from (
      select f.id, f.title, f.day, f.amount, f.category_id, f.usual, f.kind = 'exceptional' as exceptional, f.marked
      from private.guru_flows(p_scope, v_me, v_today - 45) f where f.odd or f.marked order by f.day desc, f.amount desc limit 12) u),
    'pace', (select jsonb_build_object('spent', v_spent, 'planned', v_planned, 'daily', d.daily, 'days', d.days, 'left', v_end - v_today, 'rest', private.crowns(coalesce(d.exact, 0) * (v_end - v_today)),
      'end', v_end) from private.guru_daily(p_scope, v_me) d));
  if p_scope = 'household' then return v_result; end if;

  return v_result || jsonb_build_object('money', private.guru_money(v_me),
    'sources', (select coalesce(jsonb_agg(to_jsonb(s) order by s.total desc), '[]') from (
      select min(f.title) as title, f.kind, count(*) as records, count(distinct date_trunc('month', f.day)) as months, sum(f.amount) as total, max(f.day) as last_on
      from private.guru_flows('mine', v_me, (v_month - interval '6 months')::date) f where f.side = 'income' group by f.source, f.kind order by 5 desc limit 12) s),
    -- Drobné nákupy do 300 Kč za poslední tři celé měsíce, průměr na měsíc.
    'small', (select jsonb_build_object('months', count(distinct w.month), 'records', round(count(f.id)::numeric / nullif(count(distinct w.month), 0)), 'amount', private.crowns(coalesce(sum(f.amount), 0) / nullif(count(distinct w.month), 0)))
      from (select month from private.guru_months('mine', v_me) where whole order by month desc limit 3) w
      left join private.guru_flows('mine', v_me, (v_month - interval '4 months')::date) f on date_trunc('month', f.day)::date = w.month and f.kind = 'common' and not f.refund and f.amount <= 30000),
    'debts', (select jsonb_build_object('left', coalesce(sum(d.amount - d.repaid), 0), 'late', count(*) filter (where d.due_on < v_today)) from public.debt_status d
      where d.owner_id = v_me and d.type in ('loan', 'liability') and d.repaid < d.amount),
    'installments', (select coalesce(private.crowns(sum(t.amount) / 3.0), 0) from public.transactions t where t.owner_id = v_me and t.type = 'installment' and t.direction = -1 and t.status = 'done'
      and t.day >= (v_month - interval '3 months')::date and t.day < v_month));
end $$;

-- Srovnání dvou období rozložené na části. Teprve rozdíl v běžných výdajích je skutečná úspora.
create function private.guru_part(p_user uuid, p_from date, p_to date) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('days', p_to - p_from + 1, 'income', coalesce(sum(amount) filter (where side = 'income'), 0), 'once', coalesce(sum(amount) filter (where kind = 'once'), 0),
    'expense', coalesce(sum(amount) filter (where side = 'expense'), 0), 'regular', coalesce(sum(amount) filter (where side = 'expense' and kind = 'regular'), 0),
    'exceptional', coalesce(sum(amount) filter (where kind = 'exceptional'), 0), 'common', coalesce(sum(amount) filter (where kind = 'common'), 0),
    -- Splatné, ale nezaplacené: nižší výdaje kvůli nim nejsou úspora.
    'waiting', coalesce((select sum(u.amount) from private.guru_upcoming(p_user, least(p_to, private.today())) u where u.due_on >= p_from and u.kind <> 'debt'), 0),
    'records', count(*))
  from private.guru_flows('mine', p_user, p_from) where day <= p_to
$$;
create function public.guru_compare(p_from date, p_to date, p_before_from date, p_before_to date) returns jsonb
language plpgsql stable set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  perform private.check_range(p_from, p_to, 'month');
  perform private.check_range(p_before_from, p_before_to, 'month');
  return jsonb_build_object('now', private.guru_part(v_me, p_from, p_to), 'before', private.guru_part(v_me, p_before_from, p_before_to),
    'enough', exists (select 1 from public.transactions t where t.owner_id = v_me and t.status = 'done' and t.period <= p_before_from + 4));
end $$;

-- ───────────────────────── Osobní plán ─────────────────────────

create function private.guru_task_value(p_task public.guru_tasks) returns bigint
language sql stable set search_path = '' as $$
  select case p_task.kind
    when 'limit' then (select coalesce(sum(f.amount), 0) from private.guru_flows('mine', p_task.user_id, p_task.from_on) f
      where f.kind = 'common' and f.side = 'expense' and f.day <= p_task.to_on and f.category_id = p_task.category_id)
    when 'small' then (select coalesce(sum(f.amount), 0) from private.guru_flows('mine', p_task.user_id, p_task.from_on) f
      where f.kind = 'common' and not f.refund and f.amount <= 30000 and f.day <= p_task.to_on)
    -- Odloženo na vlastní cíle a převody na spořicí účet, mínus výběry z něj.
    when 'save' then (select coalesce(sum(e.amount), 0) from public.goal_entries e join public.goals g on g.id = e.goal_id
        where e.user_id = p_task.user_id and g.household_id is null and not e.cancelled and e.day between p_task.from_on and p_task.to_on)
      + (select coalesce(sum(case when b.kind = 'savings' then t.amount else 0 end - case when a.kind = 'savings' then t.amount else 0 end), 0)
        from public.transactions t join public.accounts a on a.id = t.account_id join public.accounts b on b.id = t.to_account_id
        where t.owner_id = p_task.user_id and t.type = 'transfer' and t.status = 'done' and t.occurred_on between p_task.from_on and p_task.to_on)
    when 'repay' then (select coalesce(sum(t.amount), 0) from public.transactions t
      where t.owner_id = p_task.user_id and t.type = 'installment' and t.direction = -1 and t.status = 'done' and t.occurred_on between p_task.from_on and p_task.to_on)
  end::bigint
$$;

create function public.guru_plan() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(t) || jsonb_build_object('value', case when t.status = 'active' then private.guru_task_value(t) else t.result end) order by t.created_at desc), '[]')
  from (select * from public.guru_tasks where user_id = (select auth.uid()) order by created_at desc limit 60) t
$$;

-- Vyhodnotí úkoly, kterým skončilo období. Jednorázový krok bez potvrzení se nepočítá jako splněný.
create function private.evaluate_tasks(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.guru_tasks; v_value bigint; v_ok boolean;
begin
  for v in select * from public.guru_tasks where user_id = p_user and status = 'active' and to_on < private.today() for update loop
    v_value := private.guru_task_value(v);
    v_ok := coalesce(case when v.kind in ('limit', 'small') then v_value <= v.target when v.kind in ('save', 'repay') then v_value >= v.target end, false);
    update public.guru_tasks set status = case when v_ok then 'done' else 'missed' end, result = v_value, evaluated_at = now() where id = v.id;
    perform private.notify(p_user, 'guru', case when v_ok then 'Plán splněný: ' else 'Plán nevyšel: ' end || v.title,
      case when v.kind = 'check' then 'Krok zůstal bez potvrzení.'
        else 'Výsledek ' || private.money(v_value) || case when v.kind in ('limit', 'small') then ', strop byl ' else ', cíl byl ' end || private.money(v.target) || '.' end, '/guru/plan', 'guru-task:' || v.id);
  end loop;
end $$;

-- ───────────────────────── Upozornění guru ─────────────────────────

create function private.guru_reminders(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.guru_settings; v jsonb; r record; v_today date := private.today(); v_month date := date_trunc('month', private.today())::date;
  v_week text := to_char(private.today(), 'IYYY-IW');
begin
  select * into s from public.guru_settings where user_id = p_user;
  if not found or not s.enabled then return; end if;
  perform private.evaluate_tasks(p_user);
  -- Kdo upozornění guru nechce, nemusí se mu nic počítat.
  if exists (select 1 from public.notification_settings n where n.user_id = p_user and 'guru' = any (n.disabled)) then return; end if;
  v := private.guru_money(p_user);

  if (v ->> 'accounts')::integer > 0 then
    if (v ->> 'ready')::bigint < 0 then
      perform private.notify(p_user, 'guru', 'Peníze nemusí stačit', 'Do ' || to_char((v ->> 'until')::date, 'FMDD. FMMM.') || ' odhadem chybí ' || private.money(-(v ->> 'ready')::bigint)
        || '. Podívej se, které platby se blíží.', '/guru', 'guru-short:' || v_week);
    elsif (v ->> 'daily') is not null then
      perform private.notify(p_user, 'guru', 'Bezpečně volné: ' || private.money(greatest(0, (v ->> 'safe')::bigint)),
        'Na účtu máš ' || private.money((v ->> 'balance')::bigint) || ', do ' || to_char((v ->> 'until')::date, 'FMDD. FMMM.') || ' čeká zaplatit ' || private.money((v ->> 'upcoming')::bigint) || '.',
        '/guru', 'guru-summary:' || case s.frequency when 'day' then v_today::text when 'week' then v_week else to_char(v_today, 'YYYY-MM') end);
    end if;
  end if;

  if 'income' <> all (s.disabled) and (v ->> 'whole_months')::integer >= 3 and (v ->> 'careful_income')::numeric > 0
    and (v ->> 'week_income')::numeric >= 2 * (v ->> 'careful_income')::numeric / 4.35 and (v ->> 'stability') in ('varying', 'irregular') then
    perform private.notify(p_user, 'guru', 'Silný týden', 'Za 7 dní přišlo ' || private.money((v ->> 'week_income')::bigint) || ', víc než obvykle. Část si odlož na slabší období.', '/guru', 'guru-week:' || v_week);
  end if;

  if 'unusual' <> all (s.disabled) then
    for r in select f.id, f.title, f.amount, f.usual from private.guru_flows('mine', p_user, v_today - 3) f where f.odd and not f.marked loop
      perform private.notify(p_user, 'guru', 'Neobvyklý výdaj: ' || r.title, private.money(r.amount) || ', obvykle v téhle kategorii ' || private.money(r.usual) || '. Byla to mimořádnost?', '/guru/rozbor', 'guru-odd:' || r.id);
    end loop;
  end if;

  if 'overspending' <> all (s.disabled) and (v ->> 'whole_months')::integer >= 2 and v_today - v_month >= 6 then
    for r in select k.name, c.id, c.now_common, c.before_common from private.guru_categories('mine', p_user) c join public.categories k on k.id = c.id
      where c.before_common > 0 and c.now_common >= 1.3 * c.before_common and c.now_common - c.before_common >= 50000 loop
      perform private.notify(p_user, 'guru', 'Víc než obvykle: ' || r.name, 'Tenhle měsíc ' || private.money(r.now_common) || ', touto dobou bývá ' || private.money(r.before_common) || '.', '/guru/rozbor',
        'guru-over:' || r.id || ':' || v_month);
    end loop;
  end if;

  if 'monthly' <> all (s.disabled) and v_today - v_month < 10 then
    select * into r from private.guru_months('mine', p_user) m where m.month = (v_month - interval '1 month')::date and m.whole and m.income + m.expense > 0;
    if found then
      perform private.notify(p_user, 'guru', 'Hodnocení měsíce je připravené', 'Příjmy ' || private.money(r.income) || ', výdaje ' || private.money(r.expense) || ', rozdíl ' || private.money(r.income - r.expense) || '.', '/guru/mesic', 'guru-month:' || v_month);
    end if;
  end if;
end $$;

create or replace function public.ensure_reminders() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.make_reminders((select auth.uid()));
  perform private.guru_reminders((select auth.uid()));
end $$;
create or replace function private.make_all_reminders() returns void
language plpgsql security definer set search_path = '' as $$
declare r record; v public.recurring_payments;
begin
  for v in select * from public.recurring_payments where status = 'active' loop perform private.materialize(v); end loop;
  for r in select user_id from public.household_members loop
    perform private.make_reminders(r.user_id);
    perform private.guru_reminders(r.user_id);
  end loop;
end $$;

-- ───────────────────────── Oprávnění a RLS ─────────────────────────

revoke all on public.guru_settings, public.guru_marks, public.guru_tasks from anon, authenticated;
grant select, update (enabled, disabled, frequency, reserve, lessons) on public.guru_settings to authenticated;
grant select, insert (transaction_id, exceptional), update (transaction_id, exceptional), delete on public.guru_marks to authenticated;
grant select, insert (tip, kind, title, step, category_id, target, baseline, from_on, to_on, status), update (title, step, target, to_on, status) on public.guru_tasks to authenticated;

alter table public.guru_settings enable row level security;
alter table public.guru_marks enable row level security;
alter table public.guru_tasks enable row level security;
create policy "vlastní nastavení guru" on public.guru_settings for select to authenticated using (user_id = (select auth.uid()));
create policy "vlastní nastavení guru mění uživatel" on public.guru_settings for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "vlastní zařazení výdajů" on public.guru_marks for all to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (select 1 from public.transactions t where t.id = transaction_id));
create policy "vlastní plán" on public.guru_tasks for select to authenticated using (user_id = (select auth.uid()));
create policy "úkol přijme nebo odmítne uživatel" on public.guru_tasks for insert to authenticated
  with check (user_id = (select auth.uid()) and status in ('active', 'rejected') and result is null and (category_id is null or exists (select 1 from public.categories c where c.id = category_id)));
-- Splnění s částkou zapisuje jen vyhodnocení, uživatel potvrzuje pouze jednorázové kroky.
create policy "běžící úkol upraví uživatel" on public.guru_tasks for update to authenticated using (user_id = (select auth.uid()) and status = 'active')
  with check (user_id = (select auth.uid()) and (status in ('active', 'cancelled') or (status = 'done' and kind = 'check')));

revoke all on function public.guru(text), public.guru_compare(date, date, date, date), public.guru_plan(), public.ensure_reminders() from public, anon;
grant execute on function public.guru(text), public.guru_compare(date, date, date, date), public.guru_plan(), public.ensure_reminders() to authenticated;
revoke all on function private.crowns, private.guru_defaults, private.guru_flows, private.guru_months, private.guru_daily, private.own_balances, private.guru_upcoming, private.guru_money, private.guru_recurring,
  private.guru_categories, private.guru_part, private.guru_task_value, private.evaluate_tasks, private.guru_reminders, private.make_all_reminders from public;
grant execute on function private.crowns, private.guru_flows, private.guru_months, private.guru_daily, private.own_balances, private.guru_upcoming, private.guru_money, private.guru_recurring,
  private.guru_categories, private.guru_part, private.guru_task_value to authenticated;
grant execute on function private.name_key(text) to authenticated;
