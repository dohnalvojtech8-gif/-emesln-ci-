-- Náš domov – fáze 4: nákupy, majetek a opravy. Dokumenty a účtenky používají tabulku files z plánování.

-- Porovnávání názvů bez ohledu na velikost písmen, diakritiku a mezery.
create function private.name_key(p text) returns text
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(translate(lower(p), 'áäčďéěëíľĺňóôöŕřšťúůüýž', 'aacdeeeillnooorrstuuuyz'), '\s+', ' ', 'g'))
$$;

-- ───────────────────────── Nákupy ─────────────────────────

create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users (id) on delete set null,
  -- Společný nákup patří domácnosti, vlastní seznam jen svému majiteli.
  household_id uuid references public.households (id) on delete cascade,
  title text not null default 'Nákup' check (char_length(btrim(title)) between 1 and 120),
  status text not null default 'open' check (status in ('open', 'done', 'cancelled')),
  shop text not null default '' check (char_length(shop) <= 80),
  bought_on date,
  bought_by uuid references auth.users (id) on delete set null,
  -- Ručně zadaná celková cena; prázdná = součet cen položek.
  total bigint check (total between 1 and 100000000000),
  transaction_id uuid references public.transactions (id) on delete set null,
  note text not null default '' check (char_length(note) <= 1000),
  visibility public.visibility not null default 'private',
  allowed_user_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (visibility = case when household_id is null then 'private' else 'shared' end::public.visibility),
  check (allowed_user_ids = '{}'),
  check (case status when 'open' then bought_on is null when 'done' then bought_on is not null else true end)
);
create unique index purchases_open_household on public.purchases (household_id) where status = 'open' and household_id is not null;
create unique index purchases_open_own on public.purchases (owner_id) where status = 'open' and household_id is null;
create index purchases_household on public.purchases (household_id, bought_on desc);
create index purchases_owner on public.purchases (owner_id, bought_on desc);
create index purchases_transaction on public.purchases (transaction_id) where transaction_id is not null;

create table public.purchase_items (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.purchases (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  name_key text generated always as (private.name_key(name)) stored,
  quantity text not null default '' check (char_length(quantity) <= 20),
  -- Cena celé položky, ne za kus.
  price bigint check (price between 0 and 100000000000),
  bought boolean not null default false,
  -- Komu věc patří; prázdné = všem.
  for_user_id uuid references auth.users (id) on delete set null,
  added_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index purchase_items_purchase on public.purchase_items (purchase_id, created_at);
create index purchase_items_name on public.purchase_items (name_key);

create function private.can_use_purchase(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.purchases p where p.id = p_id
    and (p.household_id = private.my_household() or (p.household_id is null and p.owner_id = (select auth.uid()))))
$$;

create function private.check_purchase_item() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v public.purchases;
begin
  select * into v from public.purchases where id = case when tg_op = 'DELETE' then old.purchase_id else new.purchase_id end;
  if v.status = 'done' and (select auth.uid()) is not null then
    -- Někdo nákup mezitím dokončil. Nová položka nesmí zmizet v historii, patří na nový seznam.
    if tg_op = 'INSERT' then
      new.purchase_id := public.open_list(v.household_id is not null);
      select * into v from public.purchases where id = new.purchase_id;
    else
      raise exception 'Nákup už je dokončený.' using errcode = 'P0001';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if v.status = 'cancelled' then raise exception 'Nákup je zrušený.' using errcode = 'P0001'; end if;
  if new.for_user_id is not null and (tg_op = 'INSERT' or new.for_user_id is distinct from old.for_user_id)
    and new.for_user_id is distinct from v.owner_id
    and not exists (select 1 from public.household_members where user_id = new.for_user_id and household_id = v.household_id) then
    raise exception 'Vybrat lze jen členy domácnosti.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger check_purchase_item before insert or update or delete on public.purchase_items for each row execute function private.check_purchase_item();

-- Signál k obnovení, ať seznam vidí všichni hned. Do historie změn se jednotlivé položky nepíšou.
create function private.signal_purchase_item() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v public.purchases;
begin
  select * into v from public.purchases where id = coalesce(new.purchase_id, old.purchase_id);
  if found then
    perform realtime.send(jsonb_build_object('entity', 'purchases'), 'changed', case when v.household_id is null then 'user:' || v.owner_id else 'household:' || v.household_id end, true);
  end if;
  return null;
end $$;
create trigger signal after insert or update or delete on public.purchase_items for each row execute function private.signal_purchase_item();
create function private.signal_purchase() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.owner_id is not null or new.household_id is not null then
    perform realtime.send(jsonb_build_object('entity', 'purchases'), 'changed', case when new.household_id is null then 'user:' || new.owner_id else 'household:' || new.household_id end, true);
  end if;
  return null;
end $$;
create trigger signal after insert or update on public.purchases for each row execute function private.signal_purchase();

-- Vrátí rozepsaný seznam, a když žádný není, založí ho.
create function public.open_list(p_shared boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := (select auth.uid()); v_household uuid := private.my_household(); v_id uuid;
begin
  if v_user is null or (p_shared and v_household is null) then raise exception 'Nejste členem domácnosti.' using errcode = '42501'; end if;
  select id into v_id from public.purchases where status = 'open' and case when p_shared then household_id = v_household else owner_id = v_user and household_id is null end;
  if v_id is not null then return v_id; end if;
  insert into public.purchases (owner_id, household_id, visibility) values (v_user, case when p_shared then v_household end, case when p_shared then 'shared' else 'private' end::public.visibility)
  on conflict do nothing returning id into v_id;
  if v_id is null then
    select id into v_id from public.purchases where status = 'open' and case when p_shared then household_id = v_household else owner_id = v_user and household_id is null end;
  end if;
  return v_id;
end $$;

-- Dokončí nákup: zapíše výdaj, u společného i rozdělení a příspěvky, které už někdo dal.
-- Nekoupené položky zůstanou v novém seznamu. Bez ceny se nákup jen uzavře a výdaj nevznikne.
create function public.finish_purchase(
  p_id uuid, p_total bigint, p_on date, p_shop text default '', p_shares jsonb default '[]', p_paid jsonb default '[]',
  p_category uuid default null, p_account uuid default null, p_note text default ''
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v public.purchases; v_user uuid := (select auth.uid()); v_tx uuid; v_next uuid; v_title text; r record;
begin
  select * into v from public.purchases where id = p_id and private.can_use_purchase(p_id) for update;
  if not found then raise exception 'Nákup nebyl nalezen.' using errcode = 'P0001'; end if;
  if v.status <> 'open' then raise exception 'Nákup už je dokončený.' using errcode = 'P0001'; end if;
  if p_on is null or p_on > private.today() + 1 then raise exception 'Zadejte dnešní nebo dřívější datum.' using errcode = 'P0001'; end if;
  if p_total is not null and p_total <= 0 then raise exception 'Částka musí být větší než nula.' using errcode = 'P0001'; end if;
  if p_total is null and not exists (select 1 from public.purchase_items where purchase_id = p_id and bought) then
    raise exception 'Zaškrtněte, co jste koupili, nebo zadejte celkovou cenu.' using errcode = 'P0001';
  end if;
  v_title := left('Nákup' || coalesce(' ' || nullif(btrim(p_shop), ''), ''), 120);

  if p_total is not null then
    if v.household_id is not null then
      v_tx := public.save_shared_expense(v_title, p_total, p_shares, null, p_on, p_category, p_note, p_shop, 'shared', '{}', p_account, 'purchase');
      for r in select x.user_id, x.amount from jsonb_to_recordset(p_paid) x (user_id uuid, amount bigint) where x.user_id <> v_user and x.amount > 0 loop
        perform public.add_contribution(v_tx, r.amount, p_on, r.user_id);
      end loop;
    else
      insert into public.transactions (owner_id, created_by, type, status, title, note, counterparty, amount, category_id, occurred_on, account_id)
      values (v_user, v_user, 'purchase', 'done', v_title, btrim(p_note), btrim(p_shop), p_total, p_category, p_on, p_account) returning id into v_tx;
    end if;
  end if;

  update public.purchases set status = 'done', title = v_title, shop = btrim(p_shop), bought_on = p_on, bought_by = v_user, total = p_total, transaction_id = v_tx, note = btrim(p_note) where id = p_id;
  if exists (select 1 from public.purchase_items where purchase_id = p_id and not bought) then
    v_next := public.open_list(v.household_id is not null);
    update public.purchase_items set purchase_id = v_next where purchase_id = p_id and not bought;
  end if;
  return p_id;
end $$;

-- Zruší dokončený nákup i s výdajem, který k němu patří.
create function public.cancel_purchase(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.purchases;
begin
  select * into v from public.purchases where id = p_id and private.can_use_purchase(p_id) for update;
  if not found or v.status <> 'done' then raise exception 'Zrušit jde jen dokončený nákup.' using errcode = 'P0001'; end if;
  if v.household_id is not null and v.bought_by is distinct from (select auth.uid()) and not private.is_admin(v.household_id) then
    raise exception 'Nákup může zrušit ten, kdo nakupoval, nebo správce.' using errcode = '42501';
  end if;
  if exists (select 1 from public.transactions where id = v.transaction_id and status <> 'cancelled') then
    perform public.cancel_transaction(v.transaction_id, p_reason);
  end if;
  update public.purchases set status = 'cancelled' where id = p_id;
end $$;

-- Co nejspíš dochází: podle vlastní historie nákupů, bez odhadů odjinud.
create function public.shopping_suggestions(p_shared boolean) returns table (name text, price bigint, times integer, last_on date, every_days integer, due boolean)
language sql stable set search_path = '' as $$
  with bought as (
    select i.name_key, i.name, i.price, p.bought_on from public.purchase_items i join public.purchases p on p.id = i.purchase_id
    where p.status = 'done' and i.bought and (p.household_id is not null) = p_shared and p.bought_on > private.today() - 400
  ), stats as (
    select b.name_key, (array_agg(b.name order by b.bought_on desc))[1] as name, (array_agg(b.price order by b.bought_on desc) filter (where b.price > 0))[1] as price,
      count(distinct b.bought_on)::integer as times, max(b.bought_on) as last_on,
      case when count(distinct b.bought_on) > 1 then greatest(1, round((max(b.bought_on) - min(b.bought_on))::numeric / (count(distinct b.bought_on) - 1)))::integer end as every_days
    from bought b group by b.name_key
  )
  select s.name, s.price, s.times, s.last_on, s.every_days, coalesce(private.today() - s.last_on >= s.every_days, false)
  from stats s
  where not exists (select 1 from public.purchase_items i join public.purchases p on p.id = i.purchase_id
    where p.status = 'open' and (p.household_id is not null) = p_shared and i.name_key = s.name_key)
  order by coalesce(private.today() - s.last_on >= s.every_days, false) desc, coalesce((private.today() - s.last_on)::numeric / s.every_days, 0) desc, s.times desc, s.last_on desc
  limit 30
$$;

-- Naučené fotky produktů: číselný otisk obrázku, samotná fotka se neukládá ani neodesílá.
create table public.product_prints (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default private.my_household() references public.households (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  print real[] not null check (cardinality(print) between 64 and 2048),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index product_prints_household on public.product_prints (household_id, created_at desc);
-- Pro jeden produkt stačí několik posledních pohledů.
create function private.trim_prints() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.product_prints where id in (select id from public.product_prints
    where household_id = new.household_id and private.name_key(name) = private.name_key(new.name) order by created_at desc, id offset 6);
  return null;
end $$;
create trigger trim_prints after insert on public.product_prints for each row execute function private.trim_prints();

-- Vypínače focení a hlasu, každý uživatel sám za sebe.
alter table public.user_settings add column shopping_photo boolean not null default true, add column shopping_voice boolean not null default true;
grant update (shopping_photo, shopping_voice) on public.user_settings to authenticated;

-- ───────────────────────── Majetek a opravy ─────────────────────────

create table public.items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid default auth.uid() references auth.users (id) on delete set null,
  household_id uuid references public.households (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  category text not null default 'other' check (category in ('furniture', 'electronics', 'appliances', 'tools', 'equipment', 'vehicles', 'other')),
  price bigint check (price between 1 and 100000000000),
  bought_on date,
  estimated_value bigint check (estimated_value between 0 and 100000000000),
  condition text not null default 'good' check (condition in ('new', 'good', 'worn', 'broken')),
  place text not null default '' check (char_length(place) <= 120),
  note text not null default '' check (char_length(note) <= 2000),
  status text not null default 'owned' check (status in ('owned', 'sold', 'discarded')),
  gone_on date,
  sold_price bigint check (sold_price between 1 and 100000000000),
  visibility public.visibility not null default 'private',
  allowed_user_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'owned') = (gone_on is null)),
  check (sold_price is null or status = 'sold'),
  check (household_id is null or visibility <> 'private'),
  check (visibility = 'selected' or allowed_user_ids = '{}'),
  check (visibility <> 'selected' or cardinality(allowed_user_ids) between 1 and 50)
);
create index items_household on public.items (household_id);
create index items_owner on public.items (owner_id);

create table public.repairs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid default auth.uid() references auth.users (id) on delete set null,
  household_id uuid references public.households (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  note text not null default '' check (char_length(note) <= 2000),
  place text not null default '' check (char_length(place) <= 120),
  material text not null default '' check (char_length(material) <= 1000),
  status text not null default 'planned' check (status in ('planned', 'working', 'done', 'cancelled')),
  planned_on date,
  done_on date,
  responsible_id uuid references auth.users (id) on delete set null,
  cost bigint check (cost between 1 and 100000000000),
  item_id uuid references public.items (id) on delete set null,
  transaction_id uuid references public.transactions (id) on delete set null,
  visibility public.visibility not null default 'private',
  allowed_user_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'done') = (done_on is not null)),
  check (household_id is null or visibility <> 'private'),
  check (visibility = 'selected' or allowed_user_ids = '{}'),
  check (visibility <> 'selected' or cardinality(allowed_user_ids) between 1 and 50)
);
create index repairs_household on public.repairs (household_id);
create index repairs_owner on public.repairs (owner_id);
create index repairs_item on public.repairs (item_id) where item_id is not null;
create index repairs_transaction on public.repairs (transaction_id) where transaction_id is not null;

create function private.check_thing() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_new jsonb := to_jsonb(new); v_old jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end; v_responsible uuid := (v_new ->> 'responsible_id')::uuid; v_item uuid := (v_new ->> 'item_id')::uuid; v_tx uuid := (v_new ->> 'transaction_id')::uuid;
begin
  if tg_op = 'UPDATE' and (new.owner_id is distinct from old.owner_id and new.owner_id is not null) then
    raise exception 'Vlastníka záznamu nejde změnit.' using errcode = 'P0001';
  end if;
  if new.owner_id is null then return new; end if;
  if tg_op = 'INSERT' or new.allowed_user_ids <> old.allowed_user_ids then perform private.assert_allowed(new.owner_id, new.allowed_user_ids); end if;
  if v_responsible is not null and v_responsible <> new.owner_id and (v_old is null or v_new -> 'responsible_id' <> v_old -> 'responsible_id' or new.visibility <> old.visibility or new.allowed_user_ids <> old.allowed_user_ids) then
    perform private.assert_allowed(new.owner_id, array[v_responsible]);
    if new.visibility = 'private' then raise exception 'Kdo má opravu na starosti, musí ji vidět.' using errcode = 'P0001'; end if;
    if new.visibility = 'selected' and v_responsible <> all (new.allowed_user_ids) then new.allowed_user_ids := new.allowed_user_ids || v_responsible; end if;
  end if;
  if v_item is not null and (v_old is null or v_new -> 'item_id' <> v_old -> 'item_id') and not exists (select 1 from public.items i where i.id = v_item and private.can_view_record(i.owner_id, i.household_id, i.visibility, i.allowed_user_ids)) then
    raise exception 'Věc z majetku nebyla nalezena.' using errcode = 'P0001';
  end if;
  if v_tx is not null and (v_old is null or v_new -> 'transaction_id' <> v_old -> 'transaction_id') and not exists (select 1 from public.transactions t where t.id = v_tx and private.can_view_record(t.owner_id, t.household_id, t.visibility, t.allowed_user_ids)) then
    raise exception 'Výdaj nebyl nalezen.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger check_thing before insert or update on public.items for each row execute function private.check_thing();
create trigger check_thing before insert or update on public.repairs for each row execute function private.check_thing();

create trigger touch before update on public.purchases for each row execute function private.touch_updated_at();
create trigger keep_audience before update on public.items for each row execute function private.keep_audience();
create trigger touch before update on public.items for each row execute function private.touch_updated_at();
create trigger keep_audience before update on public.repairs for each row execute function private.keep_audience();
create trigger touch before update on public.repairs for each row execute function private.touch_updated_at();
-- Nákup s cenou zapíše do historie jeho výdaj, tady stačí nákup bez ceny a zrušení.
create trigger audit after update on public.purchases for each row
  when (new.status <> old.status and (new.status = 'cancelled' or new.transaction_id is null)) execute function private.audit_record();
create trigger audit after insert or update on public.items for each row execute function private.audit_record();
create trigger audit after insert or update on public.repairs for each row execute function private.audit_record();

create function private.notify_repair() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := (select auth.uid());
begin
  if v_actor is null then return null; end if;
  if new.responsible_id is distinct from v_actor and (tg_op = 'INSERT' or new.responsible_id is distinct from old.responsible_id) then
    perform private.notify(new.responsible_id, 'repair', 'Máš na starosti: ' || new.title, coalesce('Termín ' || to_char(new.planned_on, 'FMDD. FMMM. YYYY'), 'Zatím bez termínu'), '/evidence/opravy/' || new.id);
  end if;
  if tg_op = 'UPDATE' and new.status = 'done' and old.status <> 'done' and new.owner_id is distinct from v_actor then
    perform private.notify(new.owner_id, 'repair', 'Opraveno: ' || new.title, 'Zápis: ' || private.name_of(v_actor), '/evidence/opravy/' || new.id);
  end if;
  return null;
end $$;
create trigger notify after insert or update on public.repairs for each row execute function private.notify_repair();

-- ───────────────────────── Napojení na zbytek aplikace ─────────────────────────

create or replace function private.can_view_entity(p_type text, p_id uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return coalesce(case p_type
    when 'goal' then (select private.can_view_record(owner_id, household_id, visibility, allowed_user_ids) from public.goals where id = p_id)
    when 'event' then (select private.can_view_record(owner_id, household_id, visibility, allowed_user_ids) from public.events where id = p_id)
    when 'transaction' then (select private.can_view_record(owner_id, household_id, visibility, allowed_user_ids) from public.transactions where id = p_id)
    when 'item' then (select private.can_view_record(owner_id, household_id, visibility, allowed_user_ids) from public.items where id = p_id)
    when 'repair' then (select private.can_view_record(owner_id, household_id, visibility, allowed_user_ids) from public.repairs where id = p_id)
    when 'purchase' then private.can_use_purchase(p_id)
  end, false);
end $$;

create or replace function public.calendar_items(p_from date, p_to date) returns table (
  source text, id uuid, day date, end_day date, start_time time, end_time time, title text, kind text, amount bigint, done boolean, repeats boolean,
  owner_id uuid, visibility public.visibility)
language sql stable set search_path = '' as $$
  select 'event', e.id, o.d, o.d + (e.ends_on - e.starts_on), e.start_time, e.end_time, e.title, e.kind, e.amount, false, e.unit is not null, e.owner_id, e.visibility
  from public.events e
  cross join lateral private.occurrences(e.starts_on, case when e.unit is null then e.starts_on else e.until end, coalesce(e.unit, 'day'), e.every, p_from - (e.ends_on - e.starts_on), p_to) o (d)
  where not e.cancelled and e.starts_on <= p_to and o.d <> all (e.skipped)
  union all
  select 'transaction', t.id, t.due_on, t.due_on, null, null, t.title,
    case when t.type in ('loan', 'receivable', 'liability') then 'installment' when t.bucket = 'income' then 'payday' else 'payment' end,
    t.amount, t.status = 'done' and t.type not in ('loan', 'receivable', 'liability'), t.recurring_id is not null, t.owner_id, t.visibility
  from public.transactions t
  where t.due_on between p_from and p_to and t.status <> 'cancelled' and (t.bucket in ('income', 'expense') or t.type in ('loan', 'receivable', 'liability'))
    and (t.household_id is not null or t.owner_id = (select auth.uid()))
  union all
  select 'recurring', r.id, o.d, o.d, null, null, r.title, case when r.type = 'income' then 'payday' else 'payment' end, r.amount, false, true, r.owner_id, r.visibility
  from public.recurring_payments r
  cross join lateral private.occurrences(r.start_on, r.end_on, r.unit, r.every, greatest(p_from, private.today() + 46, r.active_from), p_to) o (d)
  where r.status = 'active' and p_to > private.today() + 45 and (r.household_id is not null or r.owner_id = (select auth.uid()))
  union all
  select 'goal', g.id, g.deadline, g.deadline, null, null, g.title, 'plan', g.target, g.status = 'done', false, g.owner_id, g.visibility
  from public.goals g where g.deadline between p_from and p_to and g.status <> 'cancelled' and (g.household_id is not null or g.owner_id = (select auth.uid()))
  union all
  select 'file', f.id, f.valid_until, f.valid_until, null, null, 'Končí platnost: ' || f.title, 'deadline', null, false, false, f.owner_id, f.visibility
  from public.files f where f.valid_until between p_from and p_to and f.deleted_at is null
  union all
  select 'repair', r.id, coalesce(r.done_on, r.planned_on), coalesce(r.done_on, r.planned_on), null, null, r.title, 'repair', r.cost, r.status = 'done', false, r.owner_id, r.visibility
  from public.repairs r where coalesce(r.done_on, r.planned_on) between p_from and p_to and r.status <> 'cancelled'
$$;

create function private.clean_things() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_table text;
begin
  update public.repairs set responsible_id = null where responsible_id = old.user_id and (household_id = old.household_id or owner_id is distinct from old.user_id);
  foreach v_table in array array['items', 'repairs'] loop
    execute format('update public.%I t set allowed_user_ids = array_remove(t.allowed_user_ids, $1),
        visibility = case when t.allowed_user_ids = array[$1] then ''private'' else t.visibility end
      where $1 = any (t.allowed_user_ids) and t.household_id is null', v_table) using old.user_id;
    execute format('update public.%I set visibility = ''private'', allowed_user_ids = ''{}'' %s where owner_id = $1 and visibility = ''selected'' and household_id is null',
      v_table, case when v_table = 'repairs' then ', responsible_id = null' else '' end) using old.user_id;
  end loop;
  return null;
end $$;
create trigger clean_things after delete on public.household_members for each row execute function private.clean_things();

create function private.remove_personal_things() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.purchases where owner_id = old.id and household_id is null;
  delete from public.repairs where owner_id = old.id and household_id is null;
  delete from public.items where owner_id = old.id and household_id is null;
  return old;
end $$;
create trigger remove_personal_things before delete on auth.users for each row execute function private.remove_personal_things();

-- ───────────────────────── Oprávnění a RLS ─────────────────────────

revoke all on public.purchases, public.purchase_items, public.product_prints, public.items, public.repairs from anon, authenticated;
revoke all on function public.open_list(boolean), public.finish_purchase(uuid, bigint, date, text, jsonb, jsonb, uuid, uuid, text), public.shopping_suggestions(boolean), public.cancel_purchase(uuid, text) from public, anon;
revoke all on all functions in schema private from public;

grant select on public.purchases, public.purchase_items, public.product_prints, public.items, public.repairs to authenticated;
grant update (total, shop, note) on public.purchases to authenticated;
grant insert (purchase_id, name, quantity, price, bought, for_user_id), update (name, quantity, price, bought, for_user_id), delete on public.purchase_items to authenticated;
grant insert (name, print), delete on public.product_prints to authenticated;
grant insert (household_id, title, category, price, bought_on, estimated_value, condition, place, note, visibility, allowed_user_ids),
  update (title, category, price, bought_on, estimated_value, condition, place, note, status, gone_on, sold_price, visibility, allowed_user_ids) on public.items to authenticated;
grant insert (household_id, title, note, place, material, status, planned_on, done_on, responsible_id, cost, item_id, transaction_id, visibility, allowed_user_ids),
  update (title, note, place, material, status, planned_on, done_on, responsible_id, cost, item_id, transaction_id, visibility, allowed_user_ids) on public.repairs to authenticated;
grant execute on function public.open_list(boolean), public.finish_purchase(uuid, bigint, date, text, jsonb, jsonb, uuid, uuid, text), public.shopping_suggestions(boolean), public.cancel_purchase(uuid, text) to authenticated;
grant execute on function private.can_use_purchase(uuid), private.name_key(text) to authenticated;

alter table public.purchases enable row level security;
alter table public.purchase_items enable row level security;
alter table public.product_prints enable row level security;
alter table public.items enable row level security;
alter table public.repairs enable row level security;

create policy "nákup vidí domácnost, vlastní jen majitel" on public.purchases for select to authenticated
  using (household_id = (select private.my_household()) or (household_id is null and owner_id = (select auth.uid())));
-- Dokončuje finish_purchase a ruší cancel_purchase; přímo jde měnit jen rozepsaný seznam.
create policy "nákup mění, kdo ho vidí" on public.purchases for update to authenticated
  using (status = 'open' and (household_id = (select private.my_household()) or (household_id is null and owner_id = (select auth.uid()))))
  with check (household_id = (select private.my_household()) or (household_id is null and owner_id = (select auth.uid())));
create policy "položky vidí, kdo vidí nákup" on public.purchase_items for select to authenticated using (private.can_use_purchase(purchase_id));
create policy "položky přidává, kdo vidí nákup" on public.purchase_items for insert to authenticated with check (private.can_use_purchase(purchase_id));
create policy "položky mění, kdo vidí nákup" on public.purchase_items for update to authenticated using (private.can_use_purchase(purchase_id)) with check (private.can_use_purchase(purchase_id));
create policy "položky maže, kdo vidí nákup" on public.purchase_items for delete to authenticated using (private.can_use_purchase(purchase_id));
create policy "otisky produktů vidí domácnost" on public.product_prints for select to authenticated using (household_id = (select private.my_household()));
create policy "otisk přidává člen" on public.product_prints for insert to authenticated with check (household_id = (select private.my_household()));
create policy "otisk maže člen" on public.product_prints for delete to authenticated using (household_id = (select private.my_household()));

create policy "majetek podle viditelnosti" on public.items for select to authenticated
  using ((owner_id = (select auth.uid()) and household_id is null) or private.can_view_record(owner_id, household_id, visibility, allowed_user_ids));
create policy "majetek zakládá vlastník" on public.items for insert to authenticated
  with check (owner_id = (select auth.uid()) and (household_id is null or household_id = (select private.my_household())));
create policy "majetek mění vlastník, společný i správce" on public.items for update to authenticated
  using (private.can_edit_record(owner_id, household_id, visibility, allowed_user_ids) and (owner_id = (select auth.uid()) or household_id is not null))
  with check (private.can_edit_record(owner_id, household_id, visibility, allowed_user_ids) and (owner_id = (select auth.uid()) or household_id is not null));
create policy "oprava podle viditelnosti" on public.repairs for select to authenticated
  using ((owner_id = (select auth.uid()) and household_id is null) or private.can_view_record(owner_id, household_id, visibility, allowed_user_ids));
create policy "opravu zakládá vlastník" on public.repairs for insert to authenticated
  with check (owner_id = (select auth.uid()) and (household_id is null or household_id = (select private.my_household())));
create policy "opravu mění vlastník, odpovědný a u společné správce" on public.repairs for update to authenticated
  using (private.can_edit_record(owner_id, household_id, visibility, allowed_user_ids, responsible_id) and (owner_id = (select auth.uid()) or responsible_id = (select auth.uid()) or household_id is not null))
  with check (private.can_edit_record(owner_id, household_id, visibility, allowed_user_ids, responsible_id) and (owner_id = (select auth.uid()) or responsible_id = (select auth.uid()) or household_id is not null));
