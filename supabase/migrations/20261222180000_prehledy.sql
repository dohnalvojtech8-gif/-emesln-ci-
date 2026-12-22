-- Náš domov – fáze 5: přehledy.
--
-- Součty počítá databáze, klient nikdy nestahuje celou historii. Platí stejná pravidla jako na hlavní stránce:
--  * osobní pohled = vlastní záznamy a vlastní příspěvky, domácnost = společné faktury,
--  * do skutečnosti vstupuje jen stav `done`, vratka výdaje snižuje, převody a půjčky se nepočítají,
--  * den záznamu je `period`: faktura podle splatnosti, ostatní podle data pohybu.

create index transactions_owner_period on public.transactions (owner_id, period);

-- Pohyby, které patří do přehledu. Vrácené jsou i s výdajem, ke kterému příspěvek nebo vratka patří.
create function private.flows(p_scope text, p_user uuid, p_from date, p_to date) returns table (
  id uuid, day date, side text, refund boolean, status public.transaction_status, amount bigint, category_id uuid, recurring_id uuid, bill_id uuid)
language sql stable set search_path = '' as $$
  select t.id, t.period, case when t.bucket = 'income' then 'income' else 'expense' end, t.bucket = 'refund', t.status,
    case when t.bucket = 'refund' then -t.amount else t.amount end, t.category_id, coalesce(t.recurring_id, p.recurring_id), coalesce(t.parent_id, t.id)
  from (
    select * from public.transactions x where p_scope = 'mine' and x.owner_id = p_user and x.period between p_from and p_to
      and (x.household_id is null or x.bucket = 'contribution')
    union all
    select * from public.transactions x where p_scope = 'household' and x.household_id = (select private.my_household()) and x.period between p_from and p_to
      and x.bucket <> 'contribution'
  ) t left join public.transactions p on p.id = t.parent_id
  where t.status <> 'cancelled' and t.bucket <> 'none'
$$;

create function private.flow_totals(p_scope text, p_user uuid, p_from date, p_to date) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'income', coalesce(sum(amount) filter (where side = 'income' and status = 'done'), 0),
    'expense', coalesce(sum(amount) filter (where side = 'expense' and status = 'done'), 0),
    'refunds', coalesce(-sum(amount) filter (where refund and status = 'done'), 0),
    'planned_income', coalesce(sum(amount) filter (where side = 'income' and status = 'planned'), 0),
    'planned_expense', coalesce(sum(amount) filter (where side = 'expense' and status = 'planned'), 0),
    'regular', coalesce(sum(amount) filter (where side = 'expense' and status = 'done' and recurring_id is not null), 0),
    'incomes', count(*) filter (where side = 'income' and status = 'done'),
    'expenses', count(*) filter (where side = 'expense' and status = 'done' and not refund))
  from private.flows(p_scope, p_user, p_from, p_to)
$$;

-- Vývoj po dnech, týdnech nebo měsících. Prázdné úseky jsou nulové, aby graf nelhal o čase.
create function private.flow_series(p_scope text, p_user uuid, p_from date, p_to date, p_step text) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('day', d, 'income', income, 'expense', expense, 'planned', planned) order by d), '[]')
  from (
    select s::date as d,
      coalesce(sum(f.amount) filter (where f.side = 'income' and f.status = 'done'), 0) as income,
      coalesce(sum(f.amount) filter (where f.side = 'expense' and f.status = 'done'), 0) as expense,
      coalesce(sum(f.amount) filter (where f.side = 'expense' and f.status = 'planned'), 0) as planned
    from generate_series(date_trunc(p_step, p_from::timestamp), p_to::timestamp, ('1 ' || p_step)::interval) s
    left join private.flows(p_scope, p_user, p_from, p_to) f on date_trunc(p_step, f.day::timestamp) = s
    group by s) x
$$;

create function private.flow_categories(p_scope text, p_user uuid, p_from date, p_to date) returns table (category_id uuid, amount bigint, records bigint)
language sql stable set search_path = '' as $$
  select category_id, sum(amount)::bigint, count(*) from private.flows(p_scope, p_user, p_from, p_to)
  where side = 'expense' and status = 'done' group by 1 having sum(amount) <> 0
$$;

create function private.check_range(p_from date, p_to date, p_step text) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Konec období musí být po začátku.' using errcode = 'P0001'; end if;
  if p_step not in ('day', 'week', 'month') or (p_to - p_from) / (case p_step when 'day' then 1 when 'week' then 7 else 28 end) > 400 then
    raise exception 'Období je příliš dlouhé.' using errcode = 'P0001';
  end if;
end $$;

-- Celý přehled za období. Porovnání bere stejně dlouhý úsek, který určí klient.
create function public.report(p_scope text, p_from date, p_to date, p_step text, p_before_from date, p_before_to date) returns jsonb
language plpgsql stable set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_result jsonb;
begin
  perform private.check_range(p_from, p_to, p_step);
  if p_scope not in ('mine', 'household') then raise exception 'Neznámý přehled.' using errcode = 'P0001'; end if;
  v_result := jsonb_build_object(
    'totals', private.flow_totals(p_scope, v_me, p_from, p_to),
    'before', private.flow_totals(p_scope, v_me, p_before_from, p_before_to),
    'series', private.flow_series(p_scope, v_me, p_from, p_to, p_step),
    'categories', (select coalesce(jsonb_agg(jsonb_build_object('id', c.category_id, 'amount', c.amount, 'count', c.records) order by c.amount desc), '[]')
      from private.flow_categories(p_scope, v_me, p_from, p_to) c),
    'regular', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'title', r.title, 'amount', f.amount, 'count', f.records) order by f.amount desc), '[]')
      from (select recurring_id, sum(amount) as amount, count(*) as records from private.flows(p_scope, v_me, p_from, p_to)
        where side = 'expense' and status = 'done' and recurring_id is not null group by 1) f
      join public.recurring_payments r on r.id = f.recurring_id),
    'shops', (select coalesce(jsonb_agg(jsonb_build_object('shop', shop, 'amount', amount, 'count', records) order by amount desc), '[]')
      from (select btrim(p.shop) as shop, sum(p.total) as amount, count(*) as records from public.purchases p
        where p.status = 'done' and p.total is not null and p.bought_on between p_from and p_to
          and case p_scope when 'mine' then p.household_id is null and p.owner_id = v_me else p.household_id = private.my_household() end
        group by 1 order by 2 desc limit 20) s));
  if p_scope = 'household' then
    v_result := v_result || jsonb_build_object('members', (
      select coalesce(jsonb_agg(jsonb_build_object('user_id', user_id, 'share', share, 'paid', paid) order by share desc), '[]') from (
        select s.user_id, sum(s.amount) as share, sum(least(s.paid, s.amount)) as paid from public.share_status s
        where s.household_id = private.my_household() and s.status <> 'cancelled' and s.period between p_from and p_to group by 1) m));
  else
    -- Kolik ještě zbývá doplatit na vlastních podílech.
    v_result := v_result || jsonb_build_object('shares_due', (
      select coalesce(sum(s.amount - s.paid), 0) from public.share_status s
      where s.user_id = v_me and s.status <> 'cancelled' and s.paid < s.amount and s.period between p_from and p_to));
  end if;
  return v_result;
end $$;

-- Jen vývoj, pro graf posledních dvanácti měsíců.
create function public.report_series(p_scope text, p_from date, p_to date, p_step text) returns jsonb
language plpgsql stable set search_path = '' as $$
begin
  perform private.check_range(p_from, p_to, p_step);
  return private.flow_series(p_scope, (select auth.uid()), p_from, p_to, p_step);
end $$;

-- Konkrétní záznamy za kterýmkoli číslem nebo grafem, po stránkách. Bere stejné pohyby jako součty.
create function public.report_records(
  p_scope text, p_from date, p_to date, p_side text default null, p_status public.transaction_status default null, p_category text default null,
  p_regular boolean default null, p_recurring uuid default null, p_member uuid default null, p_refund boolean default null,
  p_offset integer default 0, p_limit integer default 50) returns jsonb
language sql stable set search_path = '' as $$
  with found as (
    select f.* from private.flows(p_scope, (select auth.uid()), p_from, p_to) f
    where (p_side is null or f.side = p_side) and (p_status is null or f.status = p_status)
      and (p_category is null or coalesce(f.category_id::text, 'none') = p_category)
      and (p_regular is null or (f.recurring_id is not null) = p_regular) and (p_recurring is null or f.recurring_id = p_recurring)
      and (p_refund is null or f.refund = p_refund)
      and (p_member is null or exists (select 1 from public.transaction_shares s where s.transaction_id = f.bill_id and s.user_id = p_member))
  )
  select jsonb_build_object('count', (select count(*) from found),
    'income', (select coalesce(sum(amount), 0) from found where side = 'income'), 'expense', (select coalesce(sum(amount), 0) from found where side = 'expense'),
    'rows', (select coalesce(jsonb_agg(to_jsonb(t) order by t.period desc, t.created_at desc, t.id), '[]') from (
      select t.* from public.transactions t join found on found.id = t.id
      order by t.period desc, t.created_at desc, t.id offset greatest(p_offset, 0) limit least(greatest(p_limit, 1), 500)) t))
$$;

-- Pohyby na vlastních účtech, včetně peněz, které ostatní poslali na účet, ze kterého se platila společná faktura.
create function private.account_moves() returns table (day date, amount bigint)
language sql stable security definer set search_path = '' as $$
  select t.occurred_on, t.direction * t.amount from public.transactions t join public.accounts a on a.id = t.account_id
  where a.owner_id = (select auth.uid()) and not a.archived and t.status = 'done' and t.direction <> 0
  union all
  select t.occurred_on, t.amount from public.transactions t join public.accounts a on a.id = t.to_account_id
  where a.owner_id = (select auth.uid()) and not a.archived and t.status = 'done'
  union all
  select c.occurred_on, c.amount from public.transactions c join public.transactions b on b.id = c.parent_id join public.accounts a on a.id = b.account_id
  where a.owner_id = (select auth.uid()) and not a.archived and b.status = 'done' and c.type = 'contribution' and c.status = 'done' and not c.auto_cover
$$;

-- Zůstatek vlastních účtů na konci každého úseku, nejdál do dneška.
create function public.balance_series(p_from date, p_to date, p_step text) returns table (day date, balance bigint)
language plpgsql stable set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_opening bigint; v_first date; v_last date := least(p_to, private.today());
begin
  perform private.check_range(p_from, p_to, p_step);
  select sum(opening_balance), min((created_at at time zone 'Europe/Prague')::date) into v_opening, v_first
  from public.accounts where owner_id = v_me and not archived;
  if v_first is null then return; end if;
  v_first := least(v_first, (select min(m.day) from private.account_moves() m));
  return query
    select e.d, (v_opening + coalesce((select sum(m.amount) from private.account_moves() m where m.day <= e.d), 0))::bigint
    from (select least((s + ('1 ' || p_step)::interval - interval '1 day')::date, v_last) as d
      from generate_series(date_trunc(p_step, p_from::timestamp), v_last::timestamp, ('1 ' || p_step)::interval) s) e
    where e.d >= v_first and e.d >= p_from order by 1;
end $$;

-- Osobní statistiky člena pro jeho profil. Ostatní je dostanou, jen když jim člen zpřístupnil část Finance,
-- a i pak pouze součty: žádné názvy záznamů ani vlastních kategorií.
create function public.member_report(p_member uuid, p_from date, p_to date, p_step text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.check_range(p_from, p_to, p_step);
  if not private.can_view_section(p_member, 'finances') then return null; end if;
  return jsonb_build_object(
    'totals', private.flow_totals('mine', p_member, p_from, p_to),
    'series', private.flow_series('mine', p_member, p_from, p_to, p_step),
    'categories', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'amount', x.amount, 'count', x.records) order by x.amount desc), '[]') from (
      select case when k.owner_id is null or k.owner_id = (select auth.uid()) then k.id end as id, sum(c.amount) as amount, sum(c.records) as records
      from private.flow_categories('mine', p_member, p_from, p_to) c left join public.categories k on k.id = c.category_id group by 1) x));
end $$;

revoke all on function public.report, public.report_series, public.report_records, public.balance_series, public.member_report from public, anon;
grant execute on function public.report, public.report_series, public.report_records, public.balance_series, public.member_report to authenticated;
revoke all on function private.flows, private.flow_totals, private.flow_series, private.flow_categories, private.check_range, private.account_moves from public;
grant execute on function private.flows, private.flow_totals, private.flow_series, private.flow_categories, private.check_range, private.account_moves to authenticated;
