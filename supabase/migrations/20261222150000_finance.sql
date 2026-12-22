-- Náš domov – fáze 2: finance.
--
-- Zásady:
--  * Částky jsou celá čísla v haléřích, aby součty byly vždy přesné.
--  * Osobní záznam nemá household_id. Společný ho má a nikdy není soukromý.
--  * Společný výdaj (faktura) a příspěvek člena jsou dva různé záznamy. Do výdajů domácnosti
--    se počítá jen faktura, do osobních výdajů člena jen jeho příspěvky. Nic se nesčítá dvakrát.
--  * Plán není skutečnost: do skutečných čísel vstupuje jen stav `done`.
--  * Převod, půjčka, pohledávka, závazek a splátka nejsou příjem ani výdaj.
--  * Finanční záznam nejde smazat, jen stornovat. Každá změna má stopu v historii.

create type public.transaction_type as enum (
  'income', 'expense', 'payment', 'contribution', 'refund', 'loan', 'installment',
  'receivable', 'liability', 'transfer', 'purchase', 'sale', 'other');
create type public.transaction_status as enum ('planned', 'done', 'cancelled');

create function private.today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Europe/Prague')::date $$;

-- Formát částky do hlášek a historie, např. „22 500 Kč“.
create function private.money(p_amount bigint, p_currency text default 'CZK') returns text
language sql immutable set search_path = '' as $$
  select btrim(replace(to_char(p_amount / 100, 'FM999,999,999,990'), ',', ' '))
    || case when p_amount % 100 <> 0 then ',' || lpad((p_amount % 100)::text, 2, '0') else '' end
    || ' ' || case p_currency when 'CZK' then 'Kč' else p_currency end
$$;

-- ───────────────────────── Kategorie a dlaždice ─────────────────────────

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  -- Vestavěná kategorie má klíč, společná domácnost, vlastní vlastníka.
  key text unique,
  household_id uuid references public.households (id) on delete cascade,
  owner_id uuid references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  kind text not null check (kind in ('expense', 'income')),
  icon text not null default 'tag' check (icon ~ '^[a-z0-9-]{1,30}$'),
  position integer not null default 100,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  check (num_nonnulls(key, household_id, owner_id) = 1)
);
create index categories_household on public.categories (household_id);
create index categories_owner on public.categories (owner_id);

insert into public.categories (key, name, kind, icon, position) values
  ('housing', 'Bydlení', 'expense', 'house', 10),
  ('rent', 'Nájem', 'expense', 'key-round', 11),
  ('energy', 'Energie', 'expense', 'zap', 12),
  ('phone', 'Operátor a internet', 'expense', 'smartphone', 13),
  ('groceries', 'Potraviny', 'expense', 'shopping-cart', 20),
  ('restaurants', 'Restaurace', 'expense', 'utensils', 21),
  ('transport', 'Doprava', 'expense', 'bus', 30),
  ('fuel', 'Tankování', 'expense', 'fuel', 31),
  ('car', 'Auto', 'expense', 'car', 32),
  ('clothing', 'Oblečení', 'expense', 'shirt', 40),
  ('health', 'Zdraví', 'expense', 'heart-pulse', 41),
  ('fun', 'Zábava', 'expense', 'party-popper', 42),
  ('subscriptions', 'Předplatné', 'expense', 'repeat', 43),
  ('equipment', 'Vybavení', 'expense', 'sofa', 50),
  ('repairs', 'Opravy', 'expense', 'wrench', 51),
  ('services', 'Služby', 'expense', 'briefcase', 52),
  ('other', 'Ostatní', 'expense', 'tag', 90),
  ('salary', 'Výplata', 'income', 'wallet', 10),
  ('business', 'Podnikání', 'income', 'briefcase', 11),
  ('sale', 'Prodej', 'income', 'store', 20),
  ('gift', 'Dar', 'income', 'gift', 21),
  ('other_income', 'Ostatní příjem', 'income', 'tag', 90);

-- Dlaždice domovské stránky. Každá sčítá vybrané kategorie, jedna („Jiné“) všechno ostatní.
create table public.home_tiles (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 30),
  icon text not null default 'tag' check (icon ~ '^[a-z0-9-]{1,30}$'),
  color text not null default 'violet' check (color in ('violet', 'blue', 'green', 'orange', 'red', 'gold')),
  category_ids uuid[] not null default '{}',
  is_rest boolean not null default false,
  monthly_plan bigint check (monthly_plan > 0),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index home_tiles_household on public.home_tiles (household_id, position);
create unique index home_tiles_one_rest on public.home_tiles (household_id) where is_rest;

create function private.default_tiles(p_household uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.home_tiles (household_id, name, icon, color, category_ids, is_rest, position)
  select p_household, t.name, t.icon, t.color,
    coalesce((select array_agg(c.id order by c.position) from public.categories c where c.key = any (t.keys)), '{}'), t.keys = '{}', t.pos
  from (values
    ('Nájem', 'key-round', 'violet', array['rent'], 1),
    ('Operátor', 'smartphone', 'blue', array['phone'], 2),
    ('Potraviny', 'shopping-cart', 'green', array['groceries'], 3),
    ('Tankování a doprava', 'fuel', 'orange', array['fuel', 'transport', 'car'], 4),
    ('Jiné', 'tag', 'gold', array[]::text[], 5)) t (name, icon, color, keys, pos)
$$;
create function private.household_defaults() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.default_tiles(new.id);
  return null;
end $$;
create trigger defaults after insert on public.households for each row execute function private.household_defaults();
select private.default_tiles(id) from public.households;

-- ───────────────────────── Účty ─────────────────────────

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  kind text not null default 'bank' check (kind in ('bank', 'cash', 'savings', 'other')),
  -- Zůstatek v den založení; dál ho mění jen záznamy s tímto účtem.
  opening_balance bigint not null default 0 check (abs(opening_balance) <= 100000000000),
  currency text not null default 'CZK' check (currency ~ '^[A-Z]{3}$'),
  archived boolean not null default false,
  visibility public.visibility not null default 'private',
  allowed_user_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (visibility = 'selected' or allowed_user_ids = '{}'),
  check (visibility <> 'selected' or cardinality(allowed_user_ids) between 1 and 50)
);
create index accounts_owner on public.accounts (owner_id);

-- ───────────────────────── Pravidelné platby ─────────────────────────

create table public.recurring_payments (
  id uuid primary key default gen_random_uuid(),
  -- U společné platby navrhovatel.
  owner_id uuid default auth.uid() references auth.users (id) on delete set null,
  household_id uuid references public.households (id) on delete cascade,
  type public.transaction_type not null default 'expense' check (type in ('expense', 'income')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  note text not null default '' check (char_length(note) <= 1000),
  amount bigint not null check (amount between 1 and 100000000000),
  currency text not null default 'CZK' check (currency ~ '^[A-Z]{3}$'),
  category_id uuid references public.categories (id),
  account_id uuid references public.accounts (id) on delete set null,
  unit text not null default 'month' check (unit in ('day', 'week', 'month', 'year')),
  every integer not null default 1 check (every between 1 and 365),
  start_on date not null,
  end_on date check (end_on >= start_on),
  -- proposed = čeká na schválení, active = platí, paused = pozastavená, rejected = odmítnutá, ended = ukončená
  status text not null default 'active' check (status in ('proposed', 'active', 'paused', 'rejected', 'ended')),
  -- Od kterého dne se tvoří plánované platby (do minulosti se nedoplňují).
  active_from date not null default private.today(),
  -- Rozdělení mezi členy: [{"user_id": …, "amount": …}]
  shares jsonb not null default '[]',
  -- Navržená změna už schválené platby; do schválení platí původní podmínky.
  proposal jsonb,
  -- Každý nový návrh nebo jeho úprava je nové kolo schvalování.
  round integer not null default 1,
  visibility public.visibility not null default 'private',
  allowed_user_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (household_id is null or (visibility <> 'private' and type = 'expense')),
  check (household_id is not null or (status <> 'proposed' and status <> 'rejected' and proposal is null and shares = '[]')),
  check (visibility = 'selected' or allowed_user_ids = '{}'),
  check (visibility <> 'selected' or cardinality(allowed_user_ids) between 1 and 50)
);
create index recurring_owner on public.recurring_payments (owner_id);
create index recurring_household on public.recurring_payments (household_id);

create table public.recurring_votes (
  payment_id uuid not null references public.recurring_payments (id) on delete cascade,
  round integer not null,
  user_id uuid not null,
  decision text not null check (decision in ('approved', 'rejected', 'change')),
  note text not null default '' check (char_length(note) <= 500),
  at timestamptz not null default now(),
  primary key (payment_id, round, user_id)
);

-- ───────────────────────── Finanční záznamy ─────────────────────────

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  type public.transaction_type not null,
  status public.transaction_status not null default 'done',
  owner_id uuid default auth.uid() references auth.users (id) on delete set null,
  household_id uuid references public.households (id) on delete cascade,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  -- Kdo společnou fakturu skutečně uhradil.
  paid_by uuid references auth.users (id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  note text not null default '' check (char_length(note) <= 1000),
  counterparty text not null default '' check (char_length(counterparty) <= 80),
  amount bigint not null check (amount between 1 and 100000000000),
  currency text not null default 'CZK' check (currency ~ '^[A-Z]{3}$'),
  -- Vliv na účet: 1 přibude, -1 ubude, 0 beze změny. Doplňuje trigger podle typu.
  direction smallint not null default 0 check (direction in (-1, 0, 1)),
  category_id uuid references public.categories (id),
  account_id uuid references public.accounts (id) on delete set null,
  to_account_id uuid references public.accounts (id) on delete set null,
  -- Příspěvek → společný výdaj, vratka → výdaj, splátka → půjčka, pohledávka nebo závazek.
  parent_id uuid references public.transactions (id) on delete cascade,
  recurring_id uuid references public.recurring_payments (id) on delete set null,
  occurred_on date,
  due_on date,
  -- Měsíc, do kterého výdaj patří: faktura podle splatnosti, ostatní podle data pohybu.
  period date generated always as (coalesce(due_on, occurred_on)) stored,
  day date generated always as (coalesce(occurred_on, due_on)) stored,
  -- Kam se záznam počítá ve statistikách.
  bucket text generated always as (case
    when type in ('income', 'sale') then 'income'
    when type in ('expense', 'payment', 'purchase') then 'expense'
    when type = 'refund' then 'refund'
    when type = 'contribution' then 'contribution'
    when type = 'other' and direction = 1 then 'income'
    when type = 'other' and direction = -1 then 'expense'
    else 'none' end) stored,
  visibility public.visibility not null default 'private',
  allowed_user_ids uuid[] not null default '{}',
  cancel_reason text check (char_length(cancel_reason) <= 300),
  -- Podíl plátce, který se vyrovnal sám tím, že plátce uhradil celou fakturu.
  auto_cover boolean not null default false check (not auto_cover or type = 'contribution'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'done' or occurred_on is not null),
  check (status <> 'planned' or due_on is not null),
  check (household_id is null or visibility <> 'private'),
  check (visibility = 'selected' or allowed_user_ids = '{}'),
  check (visibility <> 'selected' or cardinality(allowed_user_ids) between 1 and 50),
  unique (recurring_id, due_on)
);
create index transactions_owner on public.transactions (owner_id, day desc, id);
create index transactions_household on public.transactions (household_id, day desc, id) where household_id is not null;
create index transactions_period on public.transactions (household_id, period) where household_id is not null;
create index transactions_parent on public.transactions (parent_id) where parent_id is not null;
create index transactions_account on public.transactions (account_id) where account_id is not null;
create index transactions_to_account on public.transactions (to_account_id) where to_account_id is not null;

-- Podíly členů na společném výdaji. Bez cizího klíče na uživatele, aby podíl nezmizel s účtem.
create table public.transaction_shares (
  transaction_id uuid not null references public.transactions (id) on delete cascade,
  user_id uuid not null,
  amount bigint not null check (amount > 0),
  primary key (transaction_id, user_id)
);
create index transaction_shares_user on public.transaction_shares (user_id);

create trigger touch before update on public.home_tiles for each row execute function private.touch_updated_at();
create trigger touch before update on public.accounts for each row execute function private.touch_updated_at();
create trigger touch before update on public.recurring_payments for each row execute function private.touch_updated_at();
create trigger touch before update on public.transactions for each row execute function private.touch_updated_at();

-- ───────────────────────── Kontroly ─────────────────────────

-- Vybraní lidé musí být členové vlastní domácnosti (kromě vlastníka samotného).
create function private.assert_allowed(p_owner uuid, p_allowed uuid[]) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (
    select 1 from unnest(p_allowed) a (id)
    where a.id is null or a.id = p_owner or not exists (
      select 1 from public.household_members me join public.household_members other using (household_id)
      where me.user_id = p_owner and other.user_id = a.id)
  ) then
    raise exception 'Vybrat lze jen ostatní členy domácnosti.' using errcode = 'P0001';
  end if;
end $$;

create function private.check_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.currency <> old.currency then
    raise exception 'Měnu účtu nejde změnit.' using errcode = 'P0001';
  end if;
  if tg_op = 'INSERT' or new.allowed_user_ids <> old.allowed_user_ids then
    perform private.assert_allowed(new.owner_id, new.allowed_user_ids);
  end if;
  return new;
end $$;
create trigger check_account before insert or update on public.accounts for each row execute function private.check_account();

-- Smí záznam použít tuto kategorii? Společný jen vestavěnou nebo společnou, osobní i vlastní.
create function private.assert_category(p_category uuid, p_owner uuid, p_household uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_category is not null and not exists (
    select 1 from public.categories c where c.id = p_category and (
      c.key is not null
      or (p_household is not null and c.household_id = p_household)
      or (p_household is null and (c.owner_id = p_owner
        or c.household_id = (select household_id from public.household_members where user_id = p_owner))))
  ) then
    raise exception 'Tuto kategorii tady nejde použít.' using errcode = 'P0001';
  end if;
end $$;

create function private.assert_account(p_account uuid, p_owner uuid, p_currency text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_account is not null and not exists (
    select 1 from public.accounts where id = p_account and owner_id = p_owner and currency = p_currency) then
    raise exception 'Vyberte svůj účet ve stejné měně.' using errcode = 'P0001';
  end if;
end $$;

create function private.child_allowed(p_parent public.transactions, p_owner uuid) returns uuid[]
language sql immutable set search_path = '' as $$
  select case when p_parent.visibility = 'selected'
    then array_remove(array_remove(p_parent.allowed_user_ids || p_parent.owner_id, p_owner), null) else '{}' end
$$;

create function private.check_transaction() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_parent public.transactions;
begin
  if tg_op = 'UPDATE' then
    -- Smazaný účet uživatele smí vazby jen vynulovat.
    if (new.owner_id is distinct from old.owner_id and new.owner_id is not null)
      or new.household_id is distinct from old.household_id
      or new.type <> old.type or new.parent_id is distinct from old.parent_id or new.currency <> old.currency then
      raise exception 'Typ, vlastníka ani vazbu záznamu nejde změnit. Záznam stornujte a založte nový.' using errcode = 'P0001';
    end if;
    if old.status = 'cancelled' and new.status <> 'cancelled' then
      raise exception 'Stornovaný záznam nejde obnovit. Založte nový.' using errcode = 'P0001';
    end if;
    -- Účet se smí jen vynulovat, když ho uživatel zruší.
    if old.status = 'cancelled' and ((new.amount, new.title, new.note, new.occurred_on, new.due_on, new.category_id)
      is distinct from (old.amount, old.title, old.note, old.occurred_on, old.due_on, old.category_id)
      or (new.account_id is distinct from old.account_id and new.account_id is not null)) then
      raise exception 'Stornovaný záznam nejde upravit.' using errcode = 'P0001';
    end if;
    if new.status = 'cancelled' and old.status <> 'cancelled' and exists (
      select 1 from public.transactions c where c.parent_id = new.id and c.type <> 'contribution' and c.status <> 'cancelled') then
      raise exception 'Nejdřív stornujte navázané splátky nebo vratky.' using errcode = 'P0001';
    end if;
  end if;

  if new.status = 'planned' then new.occurred_on := null; end if;
  if new.status = 'done' and new.occurred_on > private.today() then
    raise exception 'Datum provedení nemůže být v budoucnosti. Uložte záznam jako plánovaný.' using errcode = 'P0001';
  end if;

  if new.parent_id is not null then
    select * into v_parent from public.transactions where id = new.parent_id;
    if v_parent.status = 'cancelled' and new.status <> 'cancelled' then
      raise exception 'Původní záznam je stornovaný.' using errcode = 'P0001';
    end if;
    -- Navázaný záznam vidí vždy stejní lidé jako původní.
    new.visibility := v_parent.visibility;
    new.allowed_user_ids := private.child_allowed(v_parent, new.owner_id);
  end if;

  if new.type = 'contribution' then
    if v_parent.id is null or v_parent.household_id is null or v_parent.household_id is distinct from new.household_id or v_parent.bucket <> 'expense' then
      raise exception 'Příspěvek musí patřit ke společnému výdaji.' using errcode = 'P0001';
    end if;
  elsif new.type = 'installment' then
    if v_parent.id is null or v_parent.type not in ('loan', 'receivable', 'liability') or v_parent.owner_id is distinct from new.owner_id and new.owner_id is not null then
      raise exception 'Splátka musí patřit k půjčce, pohledávce nebo závazku.' using errcode = 'P0001';
    end if;
  elsif new.type = 'refund' then
    if new.parent_id is not null and (v_parent.bucket <> 'expense' or v_parent.household_id is distinct from new.household_id
      or (new.household_id is null and v_parent.owner_id is distinct from new.owner_id and new.owner_id is not null)) then
      raise exception 'Vratka musí patřit k výdaji.' using errcode = 'P0001';
    end if;
  elsif new.parent_id is not null then
    raise exception 'Tento typ záznamu nemá nadřazený záznam.' using errcode = 'P0001';
  end if;

  new.direction := case
    when new.type in ('income', 'sale', 'refund', 'loan') then 1
    when new.type in ('expense', 'payment', 'purchase', 'contribution', 'receivable', 'transfer') then -1
    when new.type = 'liability' then 0
    when new.type = 'installment' then case when v_parent.type = 'receivable' then 1 else -1 end
    else new.direction end;
  if new.type = 'other' and new.direction = 0 then
    raise exception 'Určete, jestli peníze přibyly, nebo ubyly.' using errcode = 'P0001';
  end if;

  if new.type = 'transfer' then
    if tg_op = 'INSERT' and (new.account_id is null or new.to_account_id is null or new.account_id = new.to_account_id) then
      raise exception 'Převod potřebuje dva různé účty.' using errcode = 'P0001';
    end if;
  else
    new.to_account_id := null;
  end if;

  -- Vlastník je prázdný jen po zrušení účtu uživatele, tam už není co ověřovat.
  if new.owner_id is not null then
    if tg_op = 'INSERT' or new.category_id is distinct from old.category_id then
      perform private.assert_category(new.category_id, new.owner_id, new.household_id);
    end if;
    if tg_op = 'INSERT' or new.account_id is distinct from old.account_id or new.to_account_id is distinct from old.to_account_id then
      perform private.assert_account(new.account_id, case when new.household_id is not null and new.type <> 'contribution' then coalesce(new.paid_by, new.owner_id) else new.owner_id end, new.currency);
      perform private.assert_account(new.to_account_id, new.owner_id, new.currency);
    end if;
    if new.household_id is null and (tg_op = 'INSERT' or new.allowed_user_ids <> old.allowed_user_ids) then
      perform private.assert_allowed(new.owner_id, new.allowed_user_ids);
    end if;
  end if;
  return new;
end $$;
create trigger check_transaction before insert or update on public.transactions
  for each row execute function private.check_transaction();

-- Splátky nesmí přesáhnout dluh a vratky výdaj, ke kterému patří. Hlídá se z obou stran.
create function private.check_children() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_parent public.transactions; v_sum bigint;
begin
  if new.status = 'cancelled' or new.type = 'contribution' then return null; end if;
  select * into v_parent from public.transactions where id = coalesce(new.parent_id, new.id) for update;
  select coalesce(sum(amount), 0) into v_sum from public.transactions
    where parent_id = v_parent.id and type in ('refund', 'installment') and status <> 'cancelled';
  if v_sum > v_parent.amount then
    raise exception '%', case when v_parent.bucket = 'expense' then 'Vratka je vyšší než původní výdaj.' else 'Splátky jsou vyšší než dluh.' end using errcode = 'P0001';
  end if;
  return null;
end $$;
create trigger check_children after insert or update of amount, status on public.transactions
  for each row execute function private.check_children();

create function private.cascade_visibility() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Hodnoty doplní check_transaction podle původního záznamu.
  update public.transactions set visibility = new.visibility, allowed_user_ids = private.child_allowed(new, owner_id) where parent_id = new.id;
  return null;
end $$;
create trigger cascade_visibility after update on public.transactions for each row
  when (old.visibility <> new.visibility or old.allowed_user_ids <> new.allowed_user_ids) execute function private.cascade_visibility();

create function private.check_recurring() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and ((new.owner_id is distinct from old.owner_id and new.owner_id is not null)
    or new.household_id is distinct from old.household_id or new.type <> old.type) then
    raise exception 'Typ ani vlastníka pravidelné platby nejde změnit.' using errcode = 'P0001';
  end if;
  if new.owner_id is not null then
    perform private.assert_category(new.category_id, new.owner_id, new.household_id);
    perform private.assert_account(new.account_id, new.owner_id, new.currency);
    if new.household_id is null then perform private.assert_allowed(new.owner_id, new.allowed_user_ids); end if;
  end if;
  return new;
end $$;
create trigger check_recurring before insert or update on public.recurring_payments
  for each row execute function private.check_recurring();

create function private.check_tile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from unnest(new.category_ids) x (id) where not exists (
    select 1 from public.categories c where c.id = x.id and (c.key is not null or c.household_id = new.household_id))) then
    raise exception 'Tuto kategorii tady nejde použít.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger check_tile before insert or update on public.home_tiles for each row execute function private.check_tile();

-- ───────────────────────── Přístup k záznamům ─────────────────────────

create function private.can_view_record(p_owner uuid, p_household uuid, p_visibility public.visibility, p_allowed uuid[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when p_household is null then private.can_view(p_owner, p_visibility, p_allowed)
    else p_household = private.my_household()
      and (p_visibility = 'shared' or p_owner = (select auth.uid()) or (select auth.uid()) = any (p_allowed)) end
$$;

-- Společný záznam upravuje autor, ten kdo ho uhradil, a správce, pokud ho vidí.
create function private.editable_shared(p_id uuid) returns public.transactions
language plpgsql security definer set search_path = '' as $$
declare v public.transactions; v_user uuid := (select auth.uid());
begin
  select * into v from public.transactions where id = p_id and household_id is not null
    and private.can_view_record(owner_id, household_id, visibility, allowed_user_ids) for update;
  if not found then raise exception 'Záznam nebyl nalezen.' using errcode = 'P0001'; end if;
  if v_user not in (coalesce(v.created_by, v_user), coalesce(v.owner_id, v_user), coalesce(v.paid_by, v.created_by, v_user))
    and not private.is_admin(v.household_id) then
    raise exception 'Upravit ho může jen autor, plátce nebo správce domácnosti.' using errcode = '42501';
  end if;
  if v.status = 'cancelled' then raise exception 'Stornovaný záznam nejde upravit.' using errcode = 'P0001'; end if;
  return v;
end $$;

-- ───────────────────────── Historie a živé upozornění ─────────────────────────

-- Společná pro všechny záznamy s vlastníkem, domácností a viditelností, i v dalších modulech.
create function private.audit_record() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new jsonb := to_jsonb(new);
  v_actor uuid := (select auth.uid());
  v_owner uuid := (v_new ->> 'owner_id')::uuid;
  v_household uuid := (v_new ->> 'household_id')::uuid;
  v_shared boolean;
  v_member uuid;
  v_op text := case tg_op when 'INSERT' then 'create' else 'update' end;
  v_what text;
begin
  if tg_op = 'UPDATE' then
    v_old := private.changed(to_jsonb(old), to_jsonb(new)) - array['period', 'day', 'bucket', 'direction'];
    v_new := private.changed(to_jsonb(new), to_jsonb(old)) - array['period', 'day', 'bucket', 'direction'];
    if v_new = '{}' then return null; end if;
    if v_new ->> 'status' = 'cancelled' then v_op := 'cancel'; end if;
  else
    v_new := jsonb_strip_nulls(v_new) - array['id', 'owner_id', 'created_by', 'created_at', 'updated_at', 'household_id', 'period', 'day', 'bucket', 'direction', 'round', 'active_from'];
  end if;
  -- Termín, který připravila sama aplikace z pravidelné platby, nikomu nepřipisujeme.
  if tg_op = 'INSERT' and v_new ->> 'recurring_id' is not null then v_op := 'plan'; v_actor := null; end if;
  if v_household is null and v_owner is not null then
    select household_id into v_household from public.household_members where user_id = v_owner;
  end if;
  -- Do společné historie jen to, co bylo i zůstalo viditelné všem.
  v_shared := v_household is not null and new.visibility = 'shared' and (tg_op = 'INSERT' or old.visibility = 'shared');
  v_what := case tg_table_name
    when 'transactions' then case to_jsonb(new) ->> 'type'
      when 'income' then 'Příjem' when 'expense' then 'Výdaj' when 'payment' then 'Platba' when 'contribution' then 'Příspěvek'
      when 'refund' then 'Vratka' when 'loan' then 'Půjčka' when 'installment' then 'Splátka' when 'receivable' then 'Pohledávka'
      when 'liability' then 'Závazek' when 'transfer' then 'Převod' when 'purchase' then 'Nákup' when 'sale' then 'Prodej' else 'Jiný pohyb' end
    when 'recurring_payments' then 'Pravidelná platba' when 'accounts' then 'Účet' when 'events' then 'Událost' when 'goals' then 'Cíl'
    when 'files' then 'Dokument' when 'items' then 'Majetek' when 'repairs' then 'Oprava' when 'purchases' then 'Nákup' else tg_table_name end;
  perform private.write_audit(v_household,
    -- Soukromou změnu uvidí jen vlastník záznamu, i kdyby ji vyvolal někdo jiný.
    case when v_op = 'plan' and v_shared then null when v_shared or (to_jsonb(new) ->> 'household_id') is not null then coalesce(v_actor, v_owner) else v_owner end,
    v_op, tg_table_name, new.id::text, case when v_shared then 'shared' else 'private' end,
    v_what || ': ' || coalesce(to_jsonb(new) ->> 'title', to_jsonb(new) ->> 'name')
      || coalesce(', ' || private.money((to_jsonb(new) ->> 'amount')::bigint, coalesce(to_jsonb(new) ->> 'currency', 'CZK')), ''),
    v_old, v_new);
  -- Vybraní členové dostanou jen signál, že si mají data obnovit.
  if new.visibility = 'selected' or (tg_op = 'UPDATE' and old.visibility <> 'private' and not v_shared) then
    foreach v_member in array (select array_agg(distinct m) from unnest(new.allowed_user_ids || case when tg_op = 'UPDATE' then old.allowed_user_ids else '{}' end || v_owner) m) loop
      if v_member is not null then
        perform realtime.send(jsonb_build_object('entity', tg_table_name), 'changed', 'user:' || v_member, true);
      end if;
    end loop;
  end if;
  -- Zveřejnění i skrytí záznamu se ostatním projeví hned.
  if tg_op = 'UPDATE' and v_household is not null and (old.visibility = 'shared') <> (new.visibility = 'shared') then
    perform realtime.send(jsonb_build_object('entity', tg_table_name), 'changed', 'household:' || v_household, true);
  end if;
  return null;
end $$;
create trigger audit after insert or update on public.accounts for each row execute function private.audit_record();
create trigger audit after insert or update on public.recurring_payments for each row execute function private.audit_record();
create trigger audit after insert or update on public.transactions for each row execute function private.audit_record();

create function private.audit_shares() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_tx public.transactions;
begin
  select * into v_tx from public.transactions where id = new.transaction_id;
  perform private.write_audit(v_tx.household_id, (select auth.uid()), 'update', 'transaction_shares', v_tx.id::text,
    case when v_tx.visibility = 'shared' then 'shared' else 'private' end, 'Změna podílu: ' || v_tx.title
      || coalesce(' (' || (select coalesce(nullif(nickname, ''), first_name) from public.profiles where id = new.user_id) || ')', ''),
    jsonb_build_object('member', new.user_id, 'amount', old.amount), jsonb_build_object('member', new.user_id, 'amount', new.amount));
  return null;
end $$;
create trigger audit after update of amount on public.transaction_shares for each row
  when (old.amount is distinct from new.amount) execute function private.audit_shares();

create function private.audit_vote() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v public.recurring_payments;
begin
  select * into v from public.recurring_payments where id = new.payment_id;
  perform private.write_audit(v.household_id, new.user_id, 'vote', 'recurring_payments', v.id::text,
    case when v.visibility = 'shared' then 'shared' else 'private' end,
    case new.decision when 'approved' then 'Schválení: ' when 'rejected' then 'Odmítnutí: ' else 'Návrh změny: ' end || v.title,
    null, jsonb_strip_nulls(jsonb_build_object('note', nullif(new.note, ''))));
  return null;
end $$;
create trigger audit after insert or update on public.recurring_votes for each row execute function private.audit_vote();

create function private.audit_settings() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_row jsonb := to_jsonb(coalesce(new, old)); v_owner uuid := (v_row ->> 'owner_id')::uuid;
begin
  if v_row ->> 'key' is not null then return null; end if;
  perform private.write_audit((v_row ->> 'household_id')::uuid, coalesce(v_owner, (select auth.uid())),
    case tg_op when 'INSERT' then 'create' when 'UPDATE' then 'update' else 'delete' end, tg_table_name, v_row ->> 'id',
    case when v_owner is null then 'shared' else 'private' end,
    case tg_table_name when 'home_tiles' then 'Dlaždice: ' else 'Kategorie: ' end || (v_row ->> 'name'),
    case when tg_op = 'UPDATE' then private.changed(to_jsonb(old), to_jsonb(new)) end,
    case when tg_op = 'UPDATE' then private.changed(to_jsonb(new), to_jsonb(old)) end);
  return null;
end $$;
create trigger audit after insert or update on public.categories for each row execute function private.audit_settings();
-- Výchozí dlaždice nové domácnosti se do historie nezapisují.
create trigger audit after update or delete on public.home_tiles for each row execute function private.audit_settings();

-- ───────────────────────── Odchod člena a zrušení účtu ─────────────────────────

create or replace function private.clean_sharing() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_table text;
begin
  update public.profile_sharing s set
    allowed_user_ids = array_remove(s.allowed_user_ids, old.user_id),
    visibility = case when s.allowed_user_ids = array[old.user_id] then 'private' else s.visibility end
  where old.user_id = any (s.allowed_user_ids);
  update public.profile_sharing set visibility = 'private', allowed_user_ids = '{}'
  where user_id = old.user_id and visibility = 'selected';
  -- Společné pravidelné platby s podílem odchozího člena počkají na nové rozdělení.
  update public.recurring_payments p set status = case when p.status in ('active', 'paused') then 'paused' else 'ended' end, proposal = null
  where p.household_id = old.household_id and p.status in ('active', 'paused', 'proposed')
    and (p.shares @> jsonb_build_array(jsonb_build_object('user_id', old.user_id))
      or p.proposal -> 'shares' @> jsonb_build_array(jsonb_build_object('user_id', old.user_id)));
  -- Osobní záznamy: odchozí člen ztratí přístup k cizím a ostatní k jeho.
  foreach v_table in array array['transactions', 'accounts', 'recurring_payments'] loop
    execute format('update public.%I t set
        allowed_user_ids = array_remove(t.allowed_user_ids, $1),
        visibility = case when t.allowed_user_ids = array[$1] then ''private'' else t.visibility end
      where $1 = any (t.allowed_user_ids) %s', v_table, case when v_table = 'accounts' then '' else 'and t.household_id is null' end)
    using old.user_id;
    execute format('update public.%I set visibility = ''private'', allowed_user_ids = ''{}''
      where owner_id = $1 and visibility = ''selected'' %s', v_table, case when v_table = 'accounts' then '' else 'and household_id is null' end)
    using old.user_id;
  end loop;
  return null;
end $$;

-- Se zrušením účtu zmizí osobní záznamy, společné zůstanou domácnosti.
create function private.remove_personal_money() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.transactions where owner_id = old.id and household_id is null;
  delete from public.recurring_payments where owner_id = old.id and household_id is null;
  return old;
end $$;
create trigger remove_personal_money before delete on auth.users
  for each row execute function private.remove_personal_money();

-- ───────────────────────── Společné výdaje ─────────────────────────

-- Ověří rozdělení a vrátí ho očištěné o nulové podíly. Součet musí přesně sedět na částku.
create function private.clean_shares(p_household uuid, p_shares jsonb, p_amount bigint, p_keep uuid[] default '{}')
returns table (user_id uuid, amount bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  return query select s.user_id, s.amount from jsonb_to_recordset(p_shares) s (user_id uuid, amount bigint) where s.amount <> 0;
  if (select coalesce(sum(s.amount), 0) from jsonb_to_recordset(p_shares) s (user_id uuid, amount bigint)) <> p_amount then
    raise exception 'Součet podílů musí přesně odpovídat částce %.', private.money(p_amount) using errcode = 'P0001';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_shares) s (user_id uuid, amount bigint) where s.amount is null or s.amount < 0)
    or (select count(*) <> count(distinct s.user_id) from jsonb_to_recordset(p_shares) s (user_id uuid, amount bigint)) then
    raise exception 'Rozdělení mezi členy není platné.' using errcode = 'P0001';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_shares) s (user_id uuid, amount bigint)
    where s.amount <> 0 and s.user_id <> all (p_keep) and not exists (
      select 1 from public.household_members m where m.household_id = p_household and m.user_id = s.user_id)) then
    raise exception 'Podíl může mít jen člen domácnosti.' using errcode = 'P0001';
  end if;
end $$;

-- Kdo se na výdaji podílí, musí ho vidět.
create function private.allowed_with_shares(p_household uuid, p_owner uuid, p_visibility public.visibility, p_allowed uuid[], p_shares jsonb) returns uuid[]
language plpgsql stable security definer set search_path = '' as $$
declare v uuid[];
begin
  if p_visibility <> 'selected' then return '{}'; end if;
  select array_agg(distinct x.id) into v from (
    select unnest(p_allowed) id union select s.user_id from jsonb_to_recordset(p_shares) s (user_id uuid, amount bigint) where s.amount > 0) x
  where x.id is distinct from p_owner;
  if v is null then raise exception 'Vyberte, kdo další výdaj uvidí.' using errcode = 'P0001'; end if;
  if exists (select 1 from unnest(v) x (id) where not exists (
    select 1 from public.household_members m where m.household_id = p_household and m.user_id = x.id)) then
    raise exception 'Vybrat lze jen ostatní členy domácnosti.' using errcode = 'P0001';
  end if;
  return v;
end $$;

-- Kolik člen na výdaj přispěl sám, bez automatického vyrovnání plátce.
create function private.contributed(p_id uuid, p_user uuid, p_with_cover boolean default true) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(amount), 0)::bigint from public.transactions
  where parent_id = p_id and type = 'contribution' and status = 'done' and owner_id = p_user and (p_with_cover or not auto_cover)
$$;

create function private.insert_contribution(p_bill public.transactions, p_user uuid, p_amount bigint, p_on date, p_account uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_left bigint;
begin
  select s.amount - private.contributed(p_bill.id, p_user) into v_left
  from public.transaction_shares s where s.transaction_id = p_bill.id and s.user_id = p_user;
  if v_left is null then raise exception 'Tento člen na výdaji nemá podíl.' using errcode = 'P0001'; end if;
  if v_left <= 0 then raise exception 'Podíl už je zaplacený.' using errcode = 'P0001'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Zadejte částku větší než nula.' using errcode = 'P0001'; end if;
  if p_amount > v_left then
    raise exception 'Zbývá zaplatit už jen %.', private.money(v_left, p_bill.currency) using errcode = 'P0001';
  end if;
  insert into public.transactions (type, status, owner_id, household_id, title, amount, currency, category_id, account_id, parent_id, occurred_on, visibility)
  values ('contribution', 'done', p_user, p_bill.household_id, p_bill.title, p_amount, p_bill.currency, p_bill.category_id, p_account, p_bill.id, p_on, 'shared')
  returning id into v_id;
  return v_id;
end $$;

-- Kdo zaplatil celou fakturu ze svého, má tím vyrovnaný i vlastní podíl. Drží se i po změně částky.
create function private.sync_cover(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.transactions; v_cover uuid; v_left bigint;
begin
  select * into v from public.transactions where id = p_id;
  select id into v_cover from public.transactions where parent_id = p_id and auto_cover and status = 'done';
  select s.amount - private.contributed(p_id, v.paid_by, false) into v_left
  from public.transaction_shares s where s.transaction_id = p_id and s.user_id = v.paid_by;
  if v.status <> 'done' or coalesce(v_left, 0) <= 0 then
    update public.transactions set status = 'cancelled', cancel_reason = 'Změna úhrady výdaje' where id = v_cover;
  elsif v_cover is null then
    insert into public.transactions (type, status, owner_id, household_id, title, amount, currency, category_id, parent_id, occurred_on, visibility, auto_cover)
    values ('contribution', 'done', v.paid_by, v.household_id, v.title, v_left, v.currency, v.category_id, v.id, v.occurred_on, 'shared', true);
  else
    update public.transactions set amount = v_left, occurred_on = v.occurred_on where id = v_cover and (amount, occurred_on) is distinct from (v_left, v.occurred_on);
  end if;
end $$;

-- Kdo záznam uvidí, určuje jeho vlastník. Správce, plátce nebo odpovědný člen může záznam upravit, ale ne ho ukázat dalším.
-- Kdo se na záznamu podílí nebo účastní (p_invited), ho vidí vždy.
create function private.assert_audience(p_owner uuid, p_old public.visibility, p_old_allowed uuid[], p_new public.visibility, p_new_allowed uuid[], p_invited uuid[] default '{}')
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if p_owner is null or (select auth.uid()) is null or p_owner = (select auth.uid()) or p_old = 'shared' or p_new = 'private' then return; end if;
  if p_new = 'shared' or exists (select 1 from unnest(p_new_allowed) x where x <> p_owner and x <> all (array_remove(p_old_allowed || p_invited, null))) then
    raise exception 'Kdo záznam uvidí, určuje jen jeho vlastník.' using errcode = 'P0001';
  end if;
end $$;

-- Založí nebo upraví společný výdaj i s rozdělením. S p_paid_on je rovnou uhrazený přihlášeným členem.
create function public.save_shared_expense(
  p_title text, p_amount bigint, p_shares jsonb, p_due_on date default null, p_paid_on date default null,
  p_category uuid default null, p_note text default '', p_counterparty text default '',
  p_visibility public.visibility default 'shared', p_allowed uuid[] default '{}',
  p_account uuid default null, p_type public.transaction_type default 'expense', p_id uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid()); v_household uuid := private.my_household();
  v public.transactions; v_keep uuid[] := '{}'; v_owner uuid := v_user; r record;
begin
  if v_household is null then raise exception 'Nejste členem domácnosti.' using errcode = '42501'; end if;
  if p_type not in ('expense', 'payment', 'purchase') then raise exception 'Rozdělit lze jen výdaj.' using errcode = 'P0001'; end if;
  if p_visibility = 'private' then raise exception 'Společný výdaj nemůže být soukromý.' using errcode = 'P0001'; end if;
  if p_id is null and coalesce(p_due_on, p_paid_on) is null then raise exception 'Zadejte datum.' using errcode = 'P0001'; end if;
  if p_id is not null then
    v := private.editable_shared(p_id);
    if v.bucket <> 'expense' then raise exception 'Záznam nebyl nalezen.' using errcode = 'P0001'; end if;
    v_owner := v.owner_id;
    perform private.assert_audience(v_owner, v.visibility, v.allowed_user_ids, p_visibility, p_allowed, array(select (x ->> 'user_id')::uuid from jsonb_array_elements(p_shares) x));
    select coalesce(array_agg(s.user_id), '{}') into v_keep from public.transaction_shares s where s.transaction_id = p_id;
  end if;
  if jsonb_array_length(p_shares) = 0 then raise exception 'Vyberte, kdo se na výdaji podílí.' using errcode = 'P0001'; end if;
  perform 1 from private.clean_shares(v_household, p_shares, p_amount, v_keep);

  if p_id is null then
    insert into public.transactions (type, status, household_id, title, note, counterparty, amount, category_id, due_on, occurred_on, paid_by, account_id,
      visibility, allowed_user_ids)
    values (p_type, case when p_paid_on is null then 'planned' else 'done' end::public.transaction_status, v_household, btrim(p_title), btrim(p_note),
      btrim(p_counterparty), p_amount, p_category, p_due_on, p_paid_on, case when p_paid_on is not null then v_user end, case when p_paid_on is not null then p_account end,
      p_visibility, private.allowed_with_shares(v_household, v_owner, p_visibility, p_allowed, p_shares))
    returning * into v;
    insert into public.transaction_shares (transaction_id, user_id, amount)
    select v.id, s.user_id, s.amount from private.clean_shares(v_household, p_shares, p_amount) s;
    if p_paid_on is not null then perform private.sync_cover(v.id); end if;
    return v.id;
  end if;

  for r in select k.id user_id, private.contributed(p_id, k.id, false) paid, coalesce(s.amount, 0) amount
    from unnest(v_keep) k (id) left join private.clean_shares(v_household, p_shares, p_amount, v_keep) s on s.user_id = k.id loop
    if r.paid > r.amount then
      raise exception 'Člen už přispěl částkou %. Podíl nemůže být nižší, nejdřív zrušte příspěvek.', private.money(r.paid) using errcode = 'P0001';
    end if;
  end loop;
  update public.transactions set title = btrim(p_title), note = btrim(p_note), counterparty = btrim(p_counterparty), amount = p_amount,
    category_id = p_category, due_on = case when v.status = 'planned' then coalesce(p_due_on, v.due_on) else p_due_on end,
    occurred_on = case when v.status = 'done' then coalesce(p_paid_on, v.occurred_on) end,
    visibility = p_visibility, allowed_user_ids = private.allowed_with_shares(v_household, v_owner, p_visibility, p_allowed, p_shares)
  where id = p_id returning * into v;
  delete from public.transaction_shares s where s.transaction_id = p_id
    and not exists (select 1 from private.clean_shares(v_household, p_shares, p_amount, v_keep) n where n.user_id = s.user_id);
  insert into public.transaction_shares (transaction_id, user_id, amount)
  select p_id, s.user_id, s.amount from private.clean_shares(v_household, p_shares, p_amount, v_keep) s
  on conflict (transaction_id, user_id) do update set amount = excluded.amount;
  if exists (select 1 from public.transactions where parent_id = p_id and auto_cover and status = 'done') then perform private.sync_cover(p_id); end if;
  return p_id;
end $$;

-- Skutečná úhrada faktury. Kdokoli z domácnosti, kdo ji vidí, ji může označit za zaplacenou sebou.
create function public.pay_shared_expense(p_id uuid, p_paid_on date, p_account uuid default null, p_cover_own_share boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.transactions;
begin
  select * into v from public.transactions where id = p_id and household_id is not null and bucket = 'expense'
    and private.can_view_record(owner_id, household_id, visibility, allowed_user_ids) for update;
  if not found then raise exception 'Záznam nebyl nalezen.' using errcode = 'P0001'; end if;
  if v.status <> 'planned' then raise exception 'Tento výdaj už je zaplacený nebo stornovaný.' using errcode = 'P0001'; end if;
  update public.transactions set status = 'done', occurred_on = p_paid_on, paid_by = (select auth.uid()), account_id = p_account where id = p_id;
  if p_cover_own_share then perform private.sync_cover(p_id); end if;
end $$;

-- Vrátí omylem zaplacenou fakturu mezi nezaplacené. Příspěvky členů zůstanou.
create function public.unpay_shared_expense(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.transactions := private.editable_shared(p_id);
begin
  if v.status <> 'done' or v.bucket <> 'expense' then raise exception 'Tento výdaj není zaplacený.' using errcode = 'P0001'; end if;
  update public.transactions set status = 'planned', due_on = coalesce(due_on, occurred_on), paid_by = null, account_id = null where id = p_id;
  perform private.sync_cover(p_id);
end $$;

-- Vrácené peníze ke společnému výdaji, třeba přeplatek energií. Podíly členů se tím nemění.
create function public.refund_shared_expense(p_id uuid, p_amount bigint, p_on date, p_note text default '', p_account uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v public.transactions := private.editable_shared(p_id); v_id uuid;
begin
  if v.status <> 'done' or v.bucket <> 'expense' then raise exception 'Vratku lze zapsat jen k zaplacenému výdaji.' using errcode = 'P0001'; end if;
  insert into public.transactions (type, household_id, title, note, amount, currency, category_id, account_id, parent_id, occurred_on, visibility)
  values ('refund', v.household_id, v.title, btrim(p_note), p_amount, v.currency, v.category_id, p_account, p_id, p_on, 'shared')
  returning id into v_id;
  return v_id;
end $$;

-- Příspěvek člena k jeho podílu. Zapsat ho smí i jiný člen, v historii je vidět kdo.
create function public.add_contribution(p_id uuid, p_amount bigint, p_on date, p_user uuid default null, p_account uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v public.transactions; v_me uuid := (select auth.uid()); v_user uuid := coalesce(p_user, v_me);
begin
  select * into v from public.transactions where id = p_id and household_id is not null and bucket = 'expense'
    and private.can_view_record(owner_id, household_id, visibility, allowed_user_ids) for update;
  if not found then raise exception 'Záznam nebyl nalezen.' using errcode = 'P0001'; end if;
  if v.status = 'cancelled' then raise exception 'Výdaj je stornovaný.' using errcode = 'P0001'; end if;
  if p_account is not null and v_user <> v_me then raise exception 'Účet můžete vybrat jen u vlastního příspěvku.' using errcode = 'P0001'; end if;
  return private.insert_contribution(v, v_user, p_amount, p_on, p_account);
end $$;

-- Storno místo mazání. U společného výdaje stornuje i příspěvky.
create function public.cancel_transaction(p_id uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.transactions; v_user uuid := (select auth.uid());
begin
  select * into v from public.transactions where id = p_id
    and private.can_view_record(owner_id, household_id, visibility, allowed_user_ids) for update;
  if not found then raise exception 'Záznam nebyl nalezen.' using errcode = 'P0001'; end if;
  if v.status = 'cancelled' then raise exception 'Záznam už je stornovaný.' using errcode = 'P0001'; end if;
  if v.household_id is null then
    if v.owner_id <> v_user then raise exception 'Stornovat ho může jen vlastník.' using errcode = '42501'; end if;
  else
    perform private.editable_shared(p_id);
  end if;
  update public.transactions set status = 'cancelled', cancel_reason = nullif(btrim(p_reason), '')
  where status <> 'cancelled' and (id = p_id or parent_id = p_id);
end $$;

-- ───────────────────────── Pravidelné platby ─────────────────────────

create function private.occurrence(p_start date, p_unit text, p_every integer, p_n integer) returns date
language sql immutable set search_path = '' as $$
  -- Vždy od začátku, aby platba k 31. dni po únoru zůstala na 31.
  select (p_start + case p_unit when 'day' then make_interval(days => p_every * p_n) when 'week' then make_interval(weeks => p_every * p_n)
    when 'month' then make_interval(months => p_every * p_n) else make_interval(years => p_every * p_n) end)::date
$$;

-- Termíny pravidelné platby v daném období.
create function private.occurrences(p_start date, p_end date, p_unit text, p_every integer, p_from date, p_to date) returns setof date
language plpgsql immutable set search_path = '' as $$
declare
  v_days integer := case p_unit when 'day' then 1 when 'week' then 7 when 'month' then 31 else 366 end;
  v_n integer; v_day date;
begin
  v_n := greatest(0, (greatest(p_from, p_start) - p_start) / (v_days * p_every) - 1);
  loop
    v_day := private.occurrence(p_start, p_unit, p_every, v_n);
    exit when v_day > p_to or (p_end is not null and v_day > p_end);
    if v_day >= p_from then return next v_day; end if;
    v_n := v_n + 1;
  end loop;
end $$;

-- Doplní plánované platby na příštích 45 dní. Opakované volání nic nezdvojí.
create function private.materialize(p_payment public.recurring_payments) returns void
language plpgsql security definer set search_path = '' as $$
declare v_day date; v_id uuid;
begin
  if p_payment.status <> 'active' then return; end if;
  for v_day in select * from private.occurrences(p_payment.start_on, p_payment.end_on, p_payment.unit, p_payment.every,
    greatest(p_payment.active_from, p_payment.start_on), private.today() + 45) loop
    v_id := null;
    insert into public.transactions (type, status, owner_id, household_id, created_by, title, note, amount, currency, category_id, account_id,
      recurring_id, due_on, visibility, allowed_user_ids)
    values (p_payment.type, 'planned', p_payment.owner_id, p_payment.household_id, p_payment.owner_id, p_payment.title, p_payment.note, p_payment.amount,
      p_payment.currency, p_payment.category_id, case when p_payment.household_id is null then p_payment.account_id end,
      p_payment.id, v_day, p_payment.visibility, p_payment.allowed_user_ids)
    on conflict (recurring_id, due_on) do nothing returning id into v_id;
    if v_id is not null and p_payment.household_id is not null then
      insert into public.transaction_shares (transaction_id, user_id, amount)
      select v_id, s.user_id, s.amount from jsonb_to_recordset(p_payment.shares) s (user_id uuid, amount bigint) where s.amount > 0;
    end if;
  end loop;
end $$;

-- Volá aplikace při otevření: připraví plánované platby moje a mé domácnosti.
create function public.ensure_planned() returns void
language plpgsql security definer set search_path = '' as $$
declare v public.recurring_payments; v_user uuid := (select auth.uid()); v_household uuid := private.my_household();
begin
  for v in select * from public.recurring_payments where status = 'active'
    and ((household_id is null and owner_id = v_user) or household_id = v_household) loop
    perform private.materialize(v);
  end loop;
end $$;

-- Po změně podmínek se upraví jen budoucí nezaplacené platby, na které ještě nikdo nepřispěl.
create function private.refresh_planned(p_payment public.recurring_payments) returns void
language plpgsql security definer set search_path = '' as $$
declare v_tx public.transactions; v_valid boolean;
begin
  for v_tx in select * from public.transactions t where t.recurring_id = p_payment.id and t.status = 'planned' and t.due_on >= private.today()
    and not exists (select 1 from public.transactions c where c.parent_id = t.id and c.status <> 'cancelled') loop
    v_valid := p_payment.status = 'active' and exists (
      select 1 from private.occurrences(p_payment.start_on, p_payment.end_on, p_payment.unit, p_payment.every, v_tx.due_on, v_tx.due_on));
    if not v_valid then
      -- Bez vazby, aby stornovaný termín neblokoval pozdější obnovení platby.
      update public.transactions set status = 'cancelled', cancel_reason = 'Změna pravidelné platby', recurring_id = null where id = v_tx.id;
    else
      update public.transactions set title = p_payment.title, note = p_payment.note, amount = p_payment.amount, category_id = p_payment.category_id,
        account_id = case when p_payment.household_id is null then p_payment.account_id end,
        visibility = p_payment.visibility, allowed_user_ids = p_payment.allowed_user_ids where id = v_tx.id;
      if p_payment.household_id is not null then
        delete from public.transaction_shares where transaction_id = v_tx.id;
        insert into public.transaction_shares (transaction_id, user_id, amount)
        select v_tx.id, s.user_id, s.amount from jsonb_to_recordset(p_payment.shares) s (user_id uuid, amount bigint) where s.amount > 0;
      end if;
    end if;
  end loop;
  perform private.materialize(p_payment);
end $$;

create function private.recurring_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or (new.title, new.note, new.amount, new.category_id, new.account_id, new.unit, new.every, new.start_on, new.end_on, new.status, new.shares, new.visibility, new.allowed_user_ids)
    is distinct from (old.title, old.note, old.amount, old.category_id, old.account_id, old.unit, old.every, old.start_on, old.end_on, old.status, old.shares, old.visibility, old.allowed_user_ids) then
    perform private.refresh_planned(new);
  end if;
  return null;
end $$;
create trigger materialize after insert or update on public.recurring_payments
  for each row execute function private.recurring_changed();

-- Použije schválený návrh změny.
create function private.apply_votes(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.recurring_payments; v_shares jsonb; p jsonb;
begin
  select * into v from public.recurring_payments where id = p_id for update;
  p := v.proposal;
  v_shares := coalesce(p -> 'shares', v.shares);
  if exists (select 1 from public.recurring_votes where payment_id = p_id and round = v.round and decision = 'rejected') then
    update public.recurring_payments set proposal = null, status = case when v.status = 'proposed' then 'rejected' else v.status end where id = p_id;
    return;
  end if;
  -- Schválit musí každý, koho se platba týká.
  if exists (select 1 from jsonb_to_recordset(v_shares) s (user_id uuid, amount bigint) where s.amount > 0 and not exists (
    select 1 from public.recurring_votes o where o.payment_id = p_id and o.round = v.round and o.user_id = s.user_id and o.decision = 'approved')) then
    return;
  end if;
  if p is null then
    update public.recurring_payments set status = 'active' where id = p_id and status = 'proposed';
  else
    update public.recurring_payments set title = p ->> 'title', note = p ->> 'note', amount = (p ->> 'amount')::bigint, category_id = (p ->> 'category_id')::uuid,
      unit = p ->> 'unit', every = (p ->> 'every')::integer, start_on = (p ->> 'start_on')::date, end_on = (p ->> 'end_on')::date,
      shares = p -> 'shares', visibility = (p ->> 'visibility')::public.visibility,
      allowed_user_ids = coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(p -> 'allowed_user_ids') x), '{}'), proposal = null
    where id = p_id;
  end if;
end $$;

-- Návrh nové společné pravidelné platby, nebo změny té stávající.
create function public.propose_recurring(
  p_title text, p_amount bigint, p_shares jsonb, p_start_on date, p_unit text default 'month', p_every integer default 1,
  p_end_on date default null, p_category uuid default null, p_note text default '',
  p_visibility public.visibility default 'shared', p_allowed uuid[] default '{}', p_id uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid()); v_household uuid := private.my_household(); v public.recurring_payments;
  v_allowed uuid[]; v_shares jsonb; v_owner uuid := v_user;
begin
  if v_household is null then raise exception 'Nejste členem domácnosti.' using errcode = '42501'; end if;
  if p_visibility = 'private' then raise exception 'Společná platba nemůže být soukromá.' using errcode = 'P0001'; end if;
  if p_id is not null then
    select * into v from public.recurring_payments where id = p_id and household_id = v_household
      and private.can_view_record(owner_id, household_id, visibility, allowed_user_ids) for update;
    if not found then raise exception 'Platba nebyla nalezena.' using errcode = 'P0001'; end if;
    if v.status = 'ended' then raise exception 'Platba už je ukončená.' using errcode = 'P0001'; end if;
    v_owner := v.owner_id;
    perform private.assert_audience(v_owner, v.visibility, v.allowed_user_ids, p_visibility, p_allowed, array(select (x ->> 'user_id')::uuid from jsonb_array_elements(p_shares) x));
  end if;
  if jsonb_array_length(p_shares) = 0 then raise exception 'Vyberte, kdo se na platbě podílí.' using errcode = 'P0001'; end if;
  select jsonb_agg(jsonb_build_object('user_id', s.user_id, 'amount', s.amount)) into v_shares from private.clean_shares(v_household, p_shares, p_amount) s;
  v_allowed := private.allowed_with_shares(v_household, v_owner, p_visibility, p_allowed, p_shares);
  perform private.assert_category(p_category, v_user, v_household);

  if p_id is null then
    insert into public.recurring_payments (household_id, title, note, amount, category_id, unit, every, start_on, end_on, status, shares, visibility, allowed_user_ids)
    values (v_household, btrim(p_title), btrim(p_note), p_amount, p_category, p_unit, p_every, p_start_on, p_end_on, 'proposed', v_shares, p_visibility, v_allowed)
    returning * into v;
  elsif v.status in ('proposed', 'rejected') then
    -- Ještě neschválený návrh se přepíše a schvaluje se znovu.
    update public.recurring_payments set title = btrim(p_title), note = btrim(p_note), amount = p_amount, category_id = p_category, unit = p_unit, every = p_every,
      start_on = p_start_on, end_on = p_end_on, shares = v_shares, visibility = p_visibility, allowed_user_ids = v_allowed, status = 'proposed', round = round + 1
    where id = p_id returning * into v;
  else
    if p_end_on < p_start_on or char_length(btrim(p_title)) not between 1 and 120 or p_every not between 1 and 365 or p_unit not in ('day', 'week', 'month', 'year')
      or p_amount not between 1 and 100000000000 then
      raise exception 'Některý z údajů nemá platnou hodnotu.' using errcode = 'P0001';
    end if;
    update public.recurring_payments set round = round + 1, proposal = jsonb_build_object('title', btrim(p_title), 'note', btrim(p_note), 'amount', p_amount,
      'category_id', p_category, 'unit', p_unit, 'every', p_every, 'start_on', p_start_on, 'end_on', p_end_on, 'shares', v_shares,
      'visibility', p_visibility, 'allowed_user_ids', to_jsonb(v_allowed), 'proposed_by', v_user)
    where id = p_id returning * into v;
  end if;
  insert into public.recurring_votes (payment_id, round, user_id, decision) values (v.id, v.round, v_user, 'approved');
  perform private.apply_votes(v.id);
  return v.id;
end $$;

create function public.vote_recurring(p_id uuid, p_decision text, p_note text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare v public.recurring_payments; v_user uuid := (select auth.uid());
begin
  select * into v from public.recurring_payments where id = p_id and household_id = private.my_household()
    and private.can_view_record(owner_id, household_id, visibility, allowed_user_ids) for update;
  if not found then raise exception 'Platba nebyla nalezena.' using errcode = 'P0001'; end if;
  if v.status <> 'proposed' and v.proposal is null then raise exception 'Není co schvalovat.' using errcode = 'P0001'; end if;
  if not exists (select 1 from jsonb_to_recordset(coalesce(v.proposal -> 'shares', v.shares)) s (user_id uuid) where s.user_id = v_user)
    and not exists (select 1 from jsonb_to_recordset(v.shares) s (user_id uuid) where s.user_id = v_user) then
    raise exception 'O platbě rozhodují jen členové, kterých se týká.' using errcode = '42501';
  end if;
  if p_decision = 'change' and btrim(p_note) = '' then raise exception 'Napište, co navrhujete změnit.' using errcode = 'P0001'; end if;
  insert into public.recurring_votes (payment_id, round, user_id, decision, note) values (p_id, v.round, v_user, p_decision, btrim(p_note))
  on conflict (payment_id, round, user_id) do update set decision = excluded.decision, note = excluded.note, at = now();
  perform private.apply_votes(p_id);
end $$;

-- Pozastavit, obnovit nebo ukončit. U společné platby kdokoli z těch, kterých se týká, nebo správce.
create function public.set_recurring_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.recurring_payments; v_user uuid := (select auth.uid());
begin
  select * into v from public.recurring_payments where id = p_id
    and private.can_view_record(owner_id, household_id, visibility, allowed_user_ids) for update;
  if not found then raise exception 'Platba nebyla nalezena.' using errcode = 'P0001'; end if;
  if v.owner_id is distinct from v_user and (v.household_id is null or not (private.is_admin(v.household_id)
    or exists (select 1 from jsonb_to_recordset(v.shares) s (user_id uuid) where s.user_id = v_user))) then
    raise exception 'K této akci nemáte oprávnění.' using errcode = '42501';
  end if;
  if not ((v.status, p_status) in (('active', 'paused'), ('paused', 'active'), ('active', 'ended'), ('paused', 'ended'), ('proposed', 'ended'), ('rejected', 'ended'))) then
    raise exception 'Tuto změnu stavu nejde provést.' using errcode = 'P0001';
  end if;
  if p_status = 'active' and v.household_id is not null and exists (
    select 1 from jsonb_to_recordset(v.shares) s (user_id uuid) where not exists (
      select 1 from public.household_members m where m.household_id = v.household_id and m.user_id = s.user_id)) then
    raise exception 'Některý z členů už v domácnosti není. Navrhněte nové rozdělení.' using errcode = 'P0001';
  end if;
  update public.recurring_payments set status = p_status, proposal = case when p_status = 'ended' then null else proposal end,
    active_from = case when p_status = 'active' then private.today() else active_from end where id = p_id;
end $$;

-- ───────────────────────── Přehledy pro aplikaci ─────────────────────────

-- Stav podílů: kolik má kdo zaplatit a kolik už přispěl.
create view public.share_status with (security_invoker = on) as
select s.transaction_id, s.user_id, s.amount, c.paid, t.title, t.household_id, t.category_id, t.period, t.due_on, t.paid_by, t.currency,
  t.status as bill_status,
  case when t.status = 'cancelled' then 'cancelled'
    when c.paid >= s.amount then 'paid'
    when t.due_on < private.today() then 'overdue'
    when c.paid > 0 then 'partial'
    else 'unpaid' end as status
from public.transaction_shares s
join public.transactions t on t.id = s.transaction_id
cross join lateral (
  select coalesce(sum(x.amount), 0)::bigint as paid from public.transactions x
  where x.parent_id = s.transaction_id and x.type = 'contribution' and x.status = 'done' and x.owner_id = s.user_id) c;

-- Zůstatky účtů, které uživatel smí vidět. Počítá se ze všech záznamů, i těch, které sám nevidí,
-- jinak by u sdíleného účtu vyšlo špatné číslo. Příspěvky ostatních přichází na účet, ze kterého se faktura platí.
create function public.account_balances() returns table (account_id uuid, balance bigint)
language sql stable security definer set search_path = '' as $$
  select a.id, (a.opening_balance
    + coalesce((select sum(t.direction * t.amount) from public.transactions t where t.account_id = a.id and t.status = 'done'), 0)
    + coalesce((select sum(t.amount) from public.transactions t where t.to_account_id = a.id and t.status = 'done'), 0)
    + coalesce((select sum(c.amount) from public.transactions b join public.transactions c on c.parent_id = b.id
        where b.account_id = a.id and b.status = 'done' and c.type = 'contribution' and c.status = 'done' and not c.auto_cover), 0))::bigint
  from public.accounts a
  where a.owner_id = (select auth.uid()) or private.can_view(a.owner_id, a.visibility, a.allowed_user_ids)
$$;

-- Dluhy: kolik zbývá splatit z půjček, pohledávek a závazků.
create view public.debt_status with (security_invoker = on) as
select t.id, t.owner_id, t.type, t.title, t.counterparty, t.amount, t.currency, t.due_on, t.occurred_on, t.status, t.visibility,
  coalesce((select sum(i.amount) from public.transactions i where i.parent_id = t.id and i.type = 'installment' and i.status = 'done'), 0)::bigint as repaid
from public.transactions t where t.type in ('loan', 'receivable', 'liability') and t.status <> 'cancelled';

-- Součty dlaždic za měsíc: skutečně zaplaceno, co ještě čeká a plán.
create function public.tile_summary(p_month date) returns table (tile_id uuid, paid bigint, waiting bigint, plan bigint, records bigint)
language sql stable set search_path = '' as $$
  with month as (select date_trunc('month', p_month)::date as first),
  rows as (
    select t.category_id, t.amount, t.status, t.bucket from public.transactions t, month
    where t.household_id = private.my_household() and t.bucket in ('expense', 'refund') and t.status <> 'cancelled'
      and t.period >= month.first and t.period < (month.first + interval '1 month')::date
  ),
  tiles as (select * from public.home_tiles where household_id = private.my_household())
  select x.id,
    coalesce(sum(case when r.bucket = 'refund' then -r.amount else r.amount end) filter (where r.status = 'done'), 0)::bigint,
    coalesce(sum(r.amount) filter (where r.status = 'planned' and r.bucket = 'expense'), 0)::bigint,
    coalesce(x.monthly_plan, coalesce(sum(r.amount) filter (where r.bucket = 'expense'), 0)::bigint),
    count(r.amount)
  from tiles x left join rows r on case when x.is_rest
    then r.category_id is null or not exists (select 1 from tiles o where not o.is_rest and r.category_id = any (o.category_ids))
    else r.category_id = any (x.category_ids) end
  group by x.id, x.monthly_plan, x.position
  order by x.position
$$;

-- Kolik má kdo za měsíc zaplatit na společných výdajích a kolik už přispěl.
create function public.share_summary(p_month date) returns table (user_id uuid, share bigint, paid bigint, overdue bigint)
language sql stable set search_path = '' as $$
  select s.user_id, sum(s.amount)::bigint, sum(least(s.paid, s.amount))::bigint, coalesce(sum(s.amount - s.paid) filter (where s.status = 'overdue'), 0)::bigint
  from public.share_status s
  where s.household_id = private.my_household() and s.status <> 'cancelled'
    and s.period >= date_trunc('month', p_month)::date and s.period < (date_trunc('month', p_month) + interval '1 month')::date
  group by s.user_id
$$;

-- Kdo komu dluží z už zaplacených společných výdajů, po vzájemném započtení.
create function public.settlement() returns table (debtor uuid, creditor uuid, amount bigint)
language sql stable set search_path = '' as $$
  with owed as (
    select s.user_id as debtor, s.paid_by as creditor, sum(s.amount - s.paid)::bigint as amount from public.share_status s
    where s.household_id = private.my_household() and s.bill_status = 'done' and s.paid_by is not null and s.user_id <> s.paid_by and s.paid < s.amount
    group by 1, 2)
  select a.debtor, a.creditor, a.amount - coalesce(b.amount, 0) from owed a
  left join owed b on b.debtor = a.creditor and b.creditor = a.debtor
  where a.amount > coalesce(b.amount, 0)
$$;

-- Nový člen dostane barvu, kterou v domácnosti ještě nikdo nemá. Kdo si ji vybral sám, tomu zůstane.
create function private.pick_accent() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_free text;
begin
  if (select accent from public.profiles where id = new.user_id) = 'gold' and exists (
    select 1 from public.household_members m join public.profiles p on p.id = m.user_id
    where m.household_id = new.household_id and m.user_id <> new.user_id and p.accent = 'gold') then
    select c.name into v_free from unnest(array['blue', 'violet', 'green']) with ordinality c (name, n)
    where not exists (select 1 from public.household_members m join public.profiles p on p.id = m.user_id
      where m.household_id = new.household_id and p.accent = c.name) order by c.n limit 1;
    if v_free is not null then update public.profiles set accent = v_free where id = new.user_id; end if;
  end if;
  return null;
end $$;
create trigger pick_accent after insert on public.household_members for each row execute function private.pick_accent();

-- ───────────────────────── Titulní fotka domácnosti ─────────────────────────

alter table public.households add column cover_path text check (cover_path ~ ('^' || id::text || '/[^/]+$'));
grant update (cover_path) on public.households to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('household', 'household', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']);
create policy "společné fotky vidí domácnost" on storage.objects for select to authenticated
  using (bucket_id = 'household' and (storage.foldername(name))[1] = (select private.my_household())::text);
create policy "společné fotky nahrává domácnost" on storage.objects for insert to authenticated
  with check (bucket_id = 'household' and (storage.foldername(name))[1] = (select private.my_household())::text);
create policy "společné fotky maže domácnost" on storage.objects for delete to authenticated
  using (bucket_id = 'household' and (storage.foldername(name))[1] = (select private.my_household())::text);

-- ───────────────────────── Oprávnění a RLS ─────────────────────────

revoke all on public.categories, public.home_tiles, public.accounts, public.recurring_payments, public.recurring_votes,
  public.transactions, public.transaction_shares, public.share_status, public.debt_status from anon, authenticated;
revoke all on all functions in schema public from public, anon;
revoke all on all functions in schema private from public;

grant select on public.categories, public.home_tiles, public.accounts, public.recurring_payments, public.recurring_votes,
  public.transactions, public.transaction_shares, public.share_status, public.debt_status to authenticated;
grant insert (household_id, owner_id, name, kind, icon, position), update (name, icon, position, archived) on public.categories to authenticated;
grant insert (household_id, name, icon, color, category_ids, monthly_plan, position), update (name, icon, color, category_ids, monthly_plan, position), delete
  on public.home_tiles to authenticated;
grant insert (name, kind, opening_balance, visibility, allowed_user_ids), update (name, kind, opening_balance, archived, visibility, allowed_user_ids)
  on public.accounts to authenticated;
-- Přímo jen osobní záznamy; společné mění výhradně funkce, které hlídají rozdělení a schválení.
grant insert (type, title, note, amount, category_id, account_id, unit, every, start_on, end_on, visibility, allowed_user_ids),
  update (title, note, amount, category_id, account_id, unit, every, start_on, end_on, visibility, allowed_user_ids) on public.recurring_payments to authenticated;
grant insert (type, status, title, note, counterparty, amount, direction, category_id, account_id, to_account_id, parent_id, occurred_on, due_on, visibility, allowed_user_ids),
  update (status, title, note, counterparty, amount, category_id, account_id, to_account_id, occurred_on, due_on, visibility, allowed_user_ids) on public.transactions to authenticated;

grant execute on function
  public.save_shared_expense(text, bigint, jsonb, date, date, uuid, text, text, public.visibility, uuid[], uuid, public.transaction_type, uuid),
  public.pay_shared_expense(uuid, date, uuid, boolean), public.unpay_shared_expense(uuid), public.add_contribution(uuid, bigint, date, uuid, uuid),
  public.refund_shared_expense(uuid, bigint, date, text, uuid), public.account_balances(),
  public.cancel_transaction(uuid, text), public.ensure_planned(),
  public.propose_recurring(text, bigint, jsonb, date, text, integer, date, uuid, text, public.visibility, uuid[], uuid),
  public.vote_recurring(uuid, text, text), public.set_recurring_status(uuid, text),
  public.tile_summary(date), public.share_summary(date), public.settlement() to authenticated;
grant execute on function private.today(), private.can_view_record(uuid, uuid, public.visibility, uuid[]), private.assert_audience to authenticated;

alter table public.categories enable row level security;
alter table public.home_tiles enable row level security;
alter table public.accounts enable row level security;
alter table public.recurring_payments enable row level security;
alter table public.recurring_votes enable row level security;
alter table public.transactions enable row level security;
alter table public.transaction_shares enable row level security;

create policy "kategorie vestavěné, vlastní a společné" on public.categories for select to authenticated
  using (key is not null or owner_id = (select auth.uid()) or household_id = (select private.my_household()));
create policy "vlastní kategorie, společné jen správce" on public.categories for insert to authenticated
  with check (key is null and (owner_id = (select auth.uid()) or (select private.is_admin(household_id))));
create policy "úprava vlastní, společné jen správce" on public.categories for update to authenticated
  using (key is null and (owner_id = (select auth.uid()) or (select private.is_admin(household_id))))
  with check (key is null and (owner_id = (select auth.uid()) or (select private.is_admin(household_id))));

create policy "dlaždice vidí domácnost" on public.home_tiles for select to authenticated using (household_id = (select private.my_household()));
create policy "dlaždice přidává správce" on public.home_tiles for insert to authenticated with check ((select private.is_admin(household_id)));
create policy "dlaždice mění správce" on public.home_tiles for update to authenticated
  using ((select private.is_admin(household_id))) with check ((select private.is_admin(household_id)));
create policy "dlaždice maže správce" on public.home_tiles for delete to authenticated using (not is_rest and (select private.is_admin(household_id)));

create policy "účet podle viditelnosti" on public.accounts for select to authenticated
  using (owner_id = (select auth.uid()) or private.can_view(owner_id, visibility, allowed_user_ids));
create policy "účet zakládá vlastník" on public.accounts for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "účet mění vlastník" on public.accounts for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create policy "pravidelná platba podle viditelnosti" on public.recurring_payments for select to authenticated
  using ((household_id is null and owner_id = (select auth.uid())) or private.can_view_record(owner_id, household_id, visibility, allowed_user_ids));
create policy "osobní pravidelnou platbu zakládá vlastník" on public.recurring_payments for insert to authenticated
  with check (household_id is null and owner_id = (select auth.uid()));
create policy "osobní pravidelnou platbu mění vlastník" on public.recurring_payments for update to authenticated
  using (household_id is null and owner_id = (select auth.uid())) with check (household_id is null and owner_id = (select auth.uid()));
create policy "hlasy vidí, kdo vidí platbu" on public.recurring_votes for select to authenticated
  using (exists (select 1 from public.recurring_payments p where p.id = payment_id));

create policy "záznam podle viditelnosti" on public.transactions for select to authenticated
  using ((owner_id = (select auth.uid()) and (household_id is null or type = 'contribution'))
    or private.can_view_record(owner_id, household_id, visibility, allowed_user_ids));
create policy "osobní záznam zakládá vlastník" on public.transactions for insert to authenticated
  with check (household_id is null and owner_id = (select auth.uid()) and type <> 'contribution' and status <> 'cancelled');
create policy "osobní záznam mění vlastník" on public.transactions for update to authenticated
  using (household_id is null and owner_id = (select auth.uid())) with check (household_id is null and owner_id = (select auth.uid()));
create policy "podíly vidí, kdo vidí výdaj" on public.transaction_shares for select to authenticated
  using (exists (select 1 from public.transactions t where t.id = transaction_id));
