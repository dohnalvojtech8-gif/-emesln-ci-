-- Náš domov – fáze 3: kalendář, cíle, soubory a upozornění.

-- ───────────────────────── Soubory ─────────────────────────
-- Jeden mechanismus pro fotky, účtenky i dokumenty. Soubor připojený k záznamu vidí ti, kdo vidí
-- záznam; samostatný dokument má vlastní viditelnost. Úložiště se řídí stejnou tabulkou.

create table public.files (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Doplní trigger. Soukromý záznam k domácnosti nepatří.
  household_id uuid references public.households (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  path text not null unique check (path ~ ('^' || owner_id::text || '/[^/]+$')),
  mime text not null check (mime ~ '^(image/(jpeg|png|webp)|application/pdf|text/plain)$'),
  size integer not null check (size between 1 and 15728640),
  kind text not null default 'other' check (kind in ('photo', 'receipt', 'invoice', 'contract', 'warranty', 'insurance', 'other')),
  entity_type text check (entity_type in ('goal', 'event', 'transaction', 'item', 'repair', 'purchase')),
  entity_id uuid,
  -- Konec záruky, smlouvy nebo pojištění.
  valid_until date,
  note text not null default '' check (char_length(note) <= 1000),
  visibility public.visibility not null default 'private',
  allowed_user_ids uuid[] not null default '{}',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((entity_type is null) = (entity_id is null)),
  check (visibility = 'selected' or allowed_user_ids = '{}'),
  check (visibility <> 'selected' or cardinality(allowed_user_ids) between 1 and 50)
);
create index files_entity on public.files (entity_type, entity_id) where entity_id is not null;
create index files_owner on public.files (owner_id);
create index files_household on public.files (household_id);

-- ───────────────────────── Události ─────────────────────────

create table public.events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid default auth.uid() references auth.users (id) on delete set null,
  -- Doplní trigger. Soukromý záznam k domácnosti nepatří.
  household_id uuid references public.households (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  note text not null default '' check (char_length(note) <= 2000),
  place text not null default '' check (char_length(place) <= 120),
  kind text not null default 'event' check (kind in ('event', 'payment', 'installment', 'payday', 'plan', 'shopping', 'repair', 'deadline')),
  starts_on date not null,
  start_time time,
  ends_on date not null,
  end_time time,
  responsible_id uuid references auth.users (id) on delete set null,
  participant_ids uuid[] not null default '{}' check (cardinality(participant_ids) <= 50),
  amount bigint check (amount between 1 and 100000000000),
  -- Připomínky v minutách před začátkem (celodenní událost začíná v 9:00).
  remind integer[] not null default '{}' check (cardinality(remind) <= 5 and 0 <= all (remind) and 43200 >= all (remind)),
  -- Opakování. Prázdné unit = jednorázová událost.
  unit text check (unit in ('day', 'week', 'month', 'year')),
  every integer not null default 1 check (every between 1 and 365),
  until date,
  -- Vynechané termíny (zrušené nebo upravené samostatně).
  skipped date[] not null default '{}',
  cancelled boolean not null default false,
  visibility public.visibility not null default 'private',
  allowed_user_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on >= starts_on and ends_on - starts_on <= 366),
  check (end_time is null or start_time is not null),
  check (ends_on > starts_on or end_time is null or end_time >= start_time),
  check (visibility = 'selected' or allowed_user_ids = '{}'),
  check (visibility <> 'selected' or cardinality(allowed_user_ids) between 1 and 50)
);
create index events_household on public.events (household_id, starts_on) where not cancelled;
create index events_owner on public.events (owner_id) where not cancelled;

create function private.check_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_people uuid[];
begin
  if new.owner_id is null then return new; end if;
  new.household_id := case when new.visibility <> 'private' then private.household_of(new.owner_id, new.household_id) end;
  select coalesce(array_agg(distinct x), '{}') into v_people from unnest(new.participant_ids || new.responsible_id) x where x is not null and x <> new.owner_id;
  if new.visibility = 'private' and v_people <> '{}' then
    raise exception 'Soukromou událost vidíte jen vy. Změňte, kdo ji uvidí.' using errcode = 'P0001';
  end if;
  -- Kdo se účastní nebo má událost na starosti, musí ji vidět.
  if new.visibility = 'selected' then
    select array_agg(distinct x) into new.allowed_user_ids from unnest(new.allowed_user_ids || v_people) x where x <> new.owner_id;
  end if;
  if tg_op = 'INSERT' or new.allowed_user_ids <> old.allowed_user_ids or new.participant_ids <> old.participant_ids or new.responsible_id is distinct from old.responsible_id then
    perform private.assert_allowed(new.owner_id, coalesce(new.allowed_user_ids, '{}') || v_people);
  end if;
  return new;
end $$;
create function private.keep_audience() returns trigger language plpgsql security definer set search_path = '' as $$
declare v jsonb := to_jsonb(new);
begin
  perform private.assert_audience(old.owner_id, old.visibility, old.allowed_user_ids, new.visibility, new.allowed_user_ids,
    array(select x::uuid from jsonb_array_elements_text(coalesce(v -> 'participant_ids', '[]')) x) || (v ->> 'responsible_id')::uuid);
  return new;
end $$;
create trigger check_event before insert or update on public.events for each row execute function private.check_event();

create function private.can_edit_record(p_owner uuid, p_household uuid, p_visibility public.visibility, p_allowed uuid[], p_responsible uuid default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_owner = (select auth.uid()) or (private.can_view_record(p_owner, p_household, p_visibility, p_allowed)
    and p_visibility <> 'private' and (p_responsible = (select auth.uid()) or private.is_admin(p_household)))
$$;

-- Úprava nebo zrušení opakované události: jen tento termín ('one'), tento a další ('following'),
-- nebo celá budoucí série ('future'). Minulé termíny se nikdy nepřepisují.
create function public.change_event(p_id uuid, p_day date, p_scope text, p_event jsonb default null) returns uuid
language plpgsql set search_path = '' as $$
declare
  v public.events; n public.events; v_split date; v_shift integer; v_id uuid; v_length integer;
begin
  select * into v from public.events where id = p_id and not cancelled for update;
  if not found then raise exception 'K úpravě této události nemáte oprávnění.' using errcode = '42501'; end if;
  if v.unit is null then
    raise exception 'Tato událost se neopakuje.' using errcode = 'P0001';
  end if;
  if p_day = any (v.skipped) or not exists (select 1 from private.occurrences(v.starts_on, v.until, v.unit, v.every, p_day, p_day)) then
    raise exception 'Tento termín už neexistuje.' using errcode = 'P0001';
  end if;
  if p_event is not null then
    n := jsonb_populate_record(v, p_event - array['id', 'owner_id', 'household_id', 'skipped', 'cancelled', 'created_at', 'updated_at']);
    perform private.assert_audience(v.owner_id, v.visibility, v.allowed_user_ids, n.visibility, n.allowed_user_ids, n.participant_ids || n.responsible_id);
    v_shift := n.starts_on - p_day;
    v_length := n.ends_on - n.starts_on;
  end if;

  if p_scope = 'one' then
    update public.events set skipped = array_append(skipped, p_day) where id = p_id;
    if p_event is null then return p_id; end if;
    n.unit := null; n.every := 1; n.until := null;
  elsif p_scope in ('following', 'future') then
    v_split := p_day;
    if p_scope = 'future' then
      select min(d) into v_split from private.occurrences(v.starts_on, v.until, v.unit, v.every, private.today(), greatest(p_day, private.today())) d;
      v_split := coalesce(v_split, p_day);
    end if;
    if v_split <= v.starts_on then
      -- Série ještě nezačala, není co zachovávat.
      if p_event is null then
        update public.events set cancelled = true where id = p_id;
      else
        update public.events set title = n.title, note = n.note, place = n.place, kind = n.kind, starts_on = v.starts_on + v_shift, start_time = n.start_time,
          ends_on = v.starts_on + v_shift + v_length, end_time = n.end_time, responsible_id = n.responsible_id, participant_ids = n.participant_ids, amount = n.amount,
          remind = n.remind, unit = n.unit, every = n.every, until = n.until, visibility = n.visibility, allowed_user_ids = n.allowed_user_ids,
          skipped = coalesce((select array_agg(d + v_shift) from unnest(v.skipped) d), '{}')
        where id = p_id;
      end if;
      return p_id;
    end if;
    update public.events set until = v_split - 1 where id = p_id;
    if p_event is null then return p_id; end if;
    n.starts_on := v_split + v_shift;
    n.ends_on := n.starts_on + v_length;
  else
    raise exception 'Vyberte, co se má změnit.' using errcode = 'P0001';
  end if;

  insert into public.events (title, note, place, kind, starts_on, start_time, ends_on, end_time, responsible_id, participant_ids, amount, remind, unit, every, until, visibility, allowed_user_ids)
  values (n.title, n.note, n.place, n.kind, n.starts_on, n.start_time, n.ends_on, n.end_time, n.responsible_id, n.participant_ids, n.amount, n.remind, n.unit, n.every, n.until, n.visibility,
    -- Novou událost vlastní ten, kdo ji upravil.
    case when n.visibility = 'selected' then array_remove(n.allowed_user_ids || v.owner_id, (select auth.uid())) else '{}' end)
  returning id into v_id;
  if p_scope <> 'one' then
    update public.events set skipped = coalesce((select array_agg(d + v_shift) from unnest(v.skipped) d where d > v_split), '{}') where id = v_id;
  end if;
  return v_id;
end $$;

-- ───────────────────────── Finanční cíle ─────────────────────────

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid default auth.uid() references auth.users (id) on delete set null,
  -- Společný cíl má domácnost, osobní ne.
  household_id uuid references public.households (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  note text not null default '' check (char_length(note) <= 1000),
  target bigint not null check (target between 1 and 100000000000),
  deadline date,
  status text not null default 'active' check (status in ('active', 'done', 'cancelled')),
  visibility public.visibility not null default 'private',
  allowed_user_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (household_id is null or visibility <> 'private'),
  check (visibility = 'selected' or allowed_user_ids = '{}'),
  check (visibility <> 'selected' or cardinality(allowed_user_ids) between 1 and 50)
);
create index goals_owner on public.goals (owner_id);
create index goals_household on public.goals (household_id);

-- Vklady a výběry. Odložené peníze nejsou výdaj, proto nejsou mezi transakcemi.
create table public.goal_entries (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals (id) on delete cascade,
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  amount bigint not null check (amount <> 0 and abs(amount) <= 100000000000),
  day date not null default private.today() check (day <= private.today() + 1),
  note text not null default '' check (char_length(note) <= 300),
  cancelled boolean not null default false,
  created_at timestamptz not null default now()
);
create index goal_entries_goal on public.goal_entries (goal_id, day desc);

create view public.goal_status with (security_invoker = on) as
select g.*, coalesce((select sum(e.amount) from public.goal_entries e where e.goal_id = g.id and not e.cancelled), 0)::bigint as saved from public.goals g;

create function private.check_goal() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (new.owner_id is distinct from old.owner_id and new.owner_id is not null or new.household_id is distinct from old.household_id) then
    raise exception 'Vlastníka cíle nejde změnit.' using errcode = 'P0001';
  end if;
  if new.owner_id is not null and (tg_op = 'INSERT' or new.allowed_user_ids <> old.allowed_user_ids) then
    perform private.assert_allowed(new.owner_id, new.allowed_user_ids);
  end if;
  return new;
end $$;
create trigger check_goal before insert or update on public.goals for each row execute function private.check_goal();

create function private.check_goal_entry() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v public.goals; v_saved bigint;
begin
  select * into v from public.goals where id = new.goal_id for update;
  if tg_op = 'INSERT' and v.status <> 'active' then raise exception 'Cíl už je uzavřený.' using errcode = 'P0001'; end if;
  if tg_op = 'UPDATE' and (old.cancelled or (new.goal_id, new.amount, new.day) is distinct from (old.goal_id, old.amount, old.day)) then
    raise exception 'Zapsaný vklad nejde upravit, jen stornovat.' using errcode = 'P0001';
  end if;
  select coalesce(sum(amount), 0) into v_saved from public.goal_entries where goal_id = new.goal_id and not cancelled and id <> new.id;
  if v_saved + (case when new.cancelled then 0 else new.amount end) < 0 then
    raise exception 'Vybrat jde nejvýš %.', private.money(v_saved) using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger check_goal_entry before insert or update on public.goal_entries for each row when (new.user_id is not null) execute function private.check_goal_entry();

create function private.audit_goal_entry() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v public.goals; v_shared boolean;
begin
  select * into v from public.goals where id = new.goal_id;
  if new.user_id is null or v.id is null then return null; end if;
  v_shared := v.visibility = 'shared' and private.household_of(v.owner_id, v.household_id) is not null;
  perform private.write_audit(private.household_of(v.owner_id, v.household_id), coalesce((select auth.uid()), new.user_id),
    case when new.cancelled then 'cancel' else 'create' end, 'goals', v.id::text, case when v_shared then 'shared' else 'private' end,
    case when new.amount > 0 then 'Vklad na cíl ' else 'Výběr z cíle ' end || v.title || ': ' || private.money(abs(new.amount)));
  perform private.signal(v.visibility, v.allowed_user_ids || v.owner_id, 'goals');
  return null;
end $$;
create function private.household_of(p_owner uuid, p_household uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce(p_household, (select household_id from public.household_members where user_id = p_owner))
$$;
-- Vybraným členům pošle signál, že si mají obnovit data.
create function private.signal(p_visibility public.visibility, p_users uuid[], p_entity text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  if p_visibility <> 'selected' then return; end if;
  foreach v_user in array p_users loop
    if v_user is not null then perform realtime.send(jsonb_build_object('entity', p_entity), 'changed', 'user:' || v_user, true); end if;
  end loop;
end $$;
create trigger audit after insert or update on public.goal_entries for each row execute function private.audit_goal_entry();

-- ───────────────────────── Přístup k připojeným souborům ─────────────────────────

-- Další moduly funkci rozšíří o své záznamy.
create function private.can_view_entity(p_type text, p_id uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return coalesce(case p_type
    when 'goal' then (select private.can_view_record(owner_id, household_id, visibility, allowed_user_ids) from public.goals where id = p_id)
    when 'event' then (select private.can_view_record(owner_id, household_id, visibility, allowed_user_ids) from public.events where id = p_id)
    when 'transaction' then (select private.can_view_record(owner_id, household_id, visibility, allowed_user_ids) from public.transactions where id = p_id)
  end, false);
end $$;

create function private.check_file() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.household_id := case when new.visibility <> 'private' then private.household_of(new.owner_id, new.household_id) end;
  if new.entity_id is not null and (tg_op = 'INSERT' or new.entity_id is distinct from old.entity_id) then
    if not private.can_view_entity(new.entity_type, new.entity_id) then raise exception 'Záznam nebyl nalezen.' using errcode = 'P0001'; end if;
  end if;
  if tg_op = 'INSERT' or new.allowed_user_ids <> old.allowed_user_ids then perform private.assert_allowed(new.owner_id, new.allowed_user_ids); end if;
  return new;
end $$;
create trigger check_file before insert or update on public.files for each row execute function private.check_file();

create trigger touch before update on public.files for each row execute function private.touch_updated_at();
create trigger keep_audience before update on public.events for each row execute function private.keep_audience();
create trigger touch before update on public.events for each row execute function private.touch_updated_at();
create trigger keep_audience before update on public.goals for each row execute function private.keep_audience();
create trigger touch before update on public.goals for each row execute function private.touch_updated_at();
create trigger audit after insert or update on public.events for each row execute function private.audit_record();
create trigger audit after insert or update on public.goals for each row execute function private.audit_record();
-- Fotka u záznamu se do historie nepíše, samostatný dokument ano.
create trigger audit after insert or update on public.files for each row when (new.entity_id is null) execute function private.audit_record();

create function private.signal_file() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_household uuid := private.household_of(new.owner_id, new.household_id);
begin
  if new.entity_id is not null and v_household is not null then
    perform realtime.send(jsonb_build_object('entity', 'files'), 'changed', 'household:' || v_household, true);
  end if;
  return null;
end $$;
create trigger signal after insert or update on public.files for each row execute function private.signal_file();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('files', 'files', false, 15728640, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain']);
create policy "soubor vidí, kdo vidí jeho záznam" on storage.objects for select to authenticated
  using (bucket_id = 'files' and exists (select 1 from public.files f where f.path = name));
create policy "soubor nahrává vlastník" on storage.objects for insert to authenticated
  with check (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "soubor maže vlastník" on storage.objects for delete to authenticated
  using (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ───────────────────────── Kalendář ─────────────────────────

-- Co se má do kalendáře samo promítat. Vypnuté zdroje: payments, income, installments, goals, repairs, documents.
alter table public.user_settings add column calendar_hidden text[] not null default '{}' check (cardinality(calendar_hidden) <= 10);
grant update (calendar_hidden) on public.user_settings to authenticated;

-- Všechno, co má v daném období svůj den. Platby, splátky a cíle se jen promítají, nic se nekopíruje.
create function public.calendar_items(p_from date, p_to date) returns table (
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
  -- Vzdálenější termíny pravidelných plateb, pro které ještě nevznikl záznam.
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
$$;

-- ───────────────────────── Upozornění ─────────────────────────

create table public.notification_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- Vypnuté druhy: due, share, event, change, member, proposal, decision, goal, guru, chat, repair.
  disabled text[] not null default '{}' check (cardinality(disabled) <= 20),
  lead_days integer not null default 2 check (lead_days between 0 and 30),
  -- Po kolika dnech znovu připomenout nezaplacené po splatnosti, 0 = jen jednou.
  repeat_days integer not null default 3 check (repeat_days between 0 and 30),
  quiet_from time,
  quiet_to time,
  sound boolean not null default true,
  check ((quiet_from is null) = (quiet_to is null))
);
create function private.notification_defaults() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notification_settings (user_id) values (new.id) on conflict do nothing;
  return null;
end $$;
create trigger notification_defaults after insert on public.profiles for each row execute function private.notification_defaults();
insert into public.notification_settings (user_id) select id from public.profiles on conflict do nothing;

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null,
  title text not null,
  body text not null default '',
  -- Cesta v aplikaci, kam upozornění vede.
  link text not null default '/' check (link like '/%'),
  -- Brání tomu, aby stejná připomínka přišla dvakrát.
  key text not null default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  pushed_at timestamptz,
  unique (user_id, key)
);
create index notifications_user on public.notifications (user_id, created_at desc);
create index notifications_to_push on public.notifications (created_at) where pushed_at is null;

create function private.notify(p_user uuid, p_type text, p_title text, p_body text, p_link text, p_key text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null or not exists (select 1 from public.notification_settings where user_id = p_user and p_type <> all (disabled)) then return; end if;
  insert into public.notifications (user_id, type, title, body, link, key)
  values (p_user, p_type, left(p_title, 200), left(p_body, 500), p_link, coalesce(p_key, gen_random_uuid()::text))
  on conflict (user_id, key) do nothing;
  if found then perform realtime.send(jsonb_build_object('entity', 'notifications'), 'changed', 'user:' || p_user, true); end if;
end $$;

create function private.name_of(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select coalesce(nullif(nickname, ''), nullif(first_name, '')) from public.profiles where id = p_user), 'Člen')
$$;

-- Nový podíl na společném výdaji. Pravidelné platby připomene až blížící se splatnost.
create function private.notify_share() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v public.transactions;
begin
  select * into v from public.transactions where id = new.transaction_id;
  if new.user_id is distinct from (select auth.uid()) and v.recurring_id is null then
    perform private.notify(new.user_id, 'share', 'Nový podíl: ' || v.title, 'Tvůj podíl ' || private.money(new.amount, v.currency) || ', zápis: ' || private.name_of(v.created_by)
      || coalesce(', splatnost ' || to_char(v.due_on, 'FMDD. FMMM.'), ''), '/finance/zaznam/' || v.id);
  end if;
  return null;
end $$;
create trigger notify after insert on public.transaction_shares for each row execute function private.notify_share();

create function private.notify_transaction() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := (select auth.uid()); v_bill public.transactions; r record; v_text text;
begin
  if new.household_id is null or v_actor is null then return null; end if;
  if tg_op = 'INSERT' then
    if new.type = 'contribution' and not new.auto_cover then
      select * into v_bill from public.transactions where id = new.parent_id;
      if v_bill.paid_by is distinct from v_actor and v_bill.paid_by is distinct from new.owner_id then
        perform private.notify(v_bill.paid_by, 'share', private.name_of(new.owner_id) || ': příspěvek ' || private.money(new.amount, new.currency), v_bill.title, '/finance/zaznam/' || v_bill.id);
      end if;
      if new.owner_id is distinct from v_actor then
        perform private.notify(new.owner_id, 'change', 'Zapsaný tvůj příspěvek ' || private.money(new.amount, new.currency), v_bill.title || ', zápis: ' || private.name_of(v_actor), '/finance/zaznam/' || v_bill.id);
      end if;
    end if;
    return null;
  end if;
  if new.bucket <> 'expense' then return null; end if;
  v_text := case
    when new.status = 'cancelled' and old.status <> 'cancelled' then case when new.recurring_id is distinct from old.recurring_id then null else 'Stornováno: ' || new.title end
    when new.amount <> old.amount then 'Změna částky: ' || new.title || ', ' || private.money(new.amount, new.currency)
    when new.due_on is distinct from old.due_on and new.status = 'planned' and old.status = 'planned' then 'Nová splatnost: ' || new.title || ', ' || to_char(new.due_on, 'FMDD. FMMM.')
    when new.status = 'done' and old.status = 'planned' then 'Uhrazeno: ' || new.title || ', ' || private.money(new.amount, new.currency) end;
  if v_text is null then return null; end if;
  for r in select user_id from public.transaction_shares where transaction_id = new.id and user_id <> v_actor loop
    perform private.notify(r.user_id, 'change', v_text, 'Změna: ' || private.name_of(v_actor), '/finance/zaznam/' || new.id);
  end loop;
  return null;
end $$;
create trigger notify after insert or update of amount, due_on, status on public.transactions for each row execute function private.notify_transaction();

create function private.notify_recurring() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := (select auth.uid()); r record; v_terms jsonb; v_link text := '/finance/pravidelne/' || new.id;
begin
  if new.household_id is null then return null; end if;
  if (tg_op = 'INSERT' or new.round <> old.round) and (new.status = 'proposed' or new.proposal is not null) then
    v_terms := coalesce(new.proposal, to_jsonb(new));
    for r in select s.user_id, s.amount from jsonb_to_recordset(v_terms -> 'shares') s (user_id uuid, amount bigint) where s.user_id is distinct from v_actor and s.amount > 0 loop
      perform private.notify(r.user_id, 'proposal', 'Ke schválení: ' || (v_terms ->> 'title'),
        private.name_of(v_actor) || ' navrhuje ' || private.money((v_terms ->> 'amount')::bigint) || ', tvůj podíl ' || private.money(r.amount), v_link);
    end loop;
  elsif tg_op = 'UPDATE' and new.status <> 'ended' and ((old.status = 'proposed' and new.status = 'active') or (old.proposal is not null and new.proposal is null and new.amount is not distinct from (old.proposal ->> 'amount')::bigint
      and new.shares = old.proposal -> 'shares')) then
    for r in select s.user_id from jsonb_to_recordset(new.shares) s (user_id uuid) where s.user_id is distinct from v_actor loop
      perform private.notify(r.user_id, 'decision', 'Schváleno všemi: ' || new.title, private.money(new.amount) || ' od teď platí', v_link);
    end loop;
  end if;
  return null;
end $$;
create trigger notify after insert or update on public.recurring_payments for each row execute function private.notify_recurring();

create function private.notify_vote() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v public.recurring_payments; v_to uuid;
begin
  select * into v from public.recurring_payments where id = new.payment_id;
  v_to := coalesce((v.proposal ->> 'proposed_by')::uuid, v.owner_id);
  if v_to is distinct from new.user_id and new.round = v.round then
    perform private.notify(v_to, 'decision', private.name_of(new.user_id) || case new.decision when 'approved' then ' souhlasí: ' when 'rejected' then ' odmítá: ' else ' chce změnu: ' end
      || coalesce(v.proposal ->> 'title', v.title), new.note, '/finance/pravidelne/' || v.id);
  end if;
  return null;
end $$;
create trigger notify after insert or update on public.recurring_votes for each row execute function private.notify_vote();

create function private.notify_member() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select user_id from public.household_members where household_id = new.household_id and user_id <> new.user_id loop
    perform private.notify(r.user_id, 'member', 'Nový člen domácnosti: ' || private.name_of(new.user_id), '', '/clenove/' || new.user_id);
  end loop;
  return null;
end $$;
create trigger notify after insert on public.household_members for each row execute function private.notify_member();

create function private.notify_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record; v_actor uuid := (select auth.uid());
begin
  if new.visibility = 'private' or v_actor is null then return null; end if;
  if tg_op = 'UPDATE' and (new.title, new.starts_on, new.start_time, new.place, new.cancelled) is not distinct from (old.title, old.starts_on, old.start_time, old.place, old.cancelled) then return null; end if;
  for r in select distinct x id from unnest(new.participant_ids || new.responsible_id || new.owner_id) x where x is not null and x <> v_actor loop
    perform private.notify(r.id, 'event', case when new.cancelled then 'Zrušeno: ' when tg_op = 'INSERT' then 'Nová událost: ' else 'Změna události: ' end || new.title,
      to_char(new.starts_on, 'FMDD. FMMM. YYYY') || coalesce(' v ' || to_char(new.start_time, 'FMHH24:MI'), '') || coalesce(', ' || nullif(new.place, ''), ''),
      '/kalendar/' || new.id || '?den=' || new.starts_on);
  end loop;
  return null;
end $$;
create trigger notify after insert or update on public.events for each row execute function private.notify_event();

create function private.notify_goal() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v public.goals; v_saved bigint; r record;
begin
  if new.cancelled or tg_op <> 'INSERT' then return null; end if;
  select * into v from public.goals where id = new.goal_id;
  select sum(amount) into v_saved from public.goal_entries where goal_id = v.id and not cancelled;
  if v_saved < v.target or v_saved - new.amount >= v.target then return null; end if;
  for r in select v.owner_id id union select m.user_id from public.household_members m where m.household_id = v.household_id
      and private.can_view_as(m.user_id, v.owner_id, v.household_id, v.visibility, v.allowed_user_ids) loop
    perform private.notify(r.id, 'goal', 'Cíl splněný: ' || v.title, 'Máte ' || private.money(v_saved), '/cile/' || v.id, 'goal-done:' || v.id);
  end loop;
  return null;
end $$;
-- Vidí záznam konkrétní člen? Pro práci na pozadí, kde není přihlášený uživatel.
create function private.can_view_as(p_user uuid, p_owner uuid, p_household uuid, p_visibility public.visibility, p_allowed uuid[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user = p_owner or p_user = any (p_allowed) or (p_visibility = 'shared' and exists (
    select 1 from public.household_members where user_id = p_user and household_id = private.household_of(p_owner, p_household)))
$$;
create trigger notify after insert on public.goal_entries for each row execute function private.notify_goal();

-- Připomínky závislé na čase: splatnosti, události a termíny. Opakované volání nic nezdvojí.
create function private.make_reminders(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.notification_settings; r record; v_today date := private.today(); v_days integer;
begin
  select * into s from public.notification_settings where user_id = p_user;
  if not found then return; end if;

  -- Vlastní podíly.
  for r in select x.transaction_id, x.title, x.due_on, x.amount - x.paid as left_amount, x.currency from public.share_status x
    where x.user_id = p_user and x.status in ('unpaid', 'partial', 'overdue') and x.due_on <= v_today + s.lead_days
      and exists (select 1 from public.household_members m where m.user_id = p_user and m.household_id = x.household_id) loop
    v_days := r.due_on - v_today;
    if v_days >= 0 then
      perform private.notify(p_user, 'due', private.due_text(v_days) || ': ' || r.title, 'Zbývá zaplatit ' || private.money(r.left_amount, r.currency), '/finance/zaznam/' || r.transaction_id, 'share:' || r.transaction_id || ':' || r.due_on);
    else
      perform private.notify(p_user, 'share', 'Po splatnosti: ' || r.title, 'Zbývá zaplatit ' || private.money(r.left_amount, r.currency), '/finance/zaznam/' || r.transaction_id,
        'late:' || r.transaction_id || ':' || case when s.repeat_days > 0 then (-v_days - 1) / s.repeat_days else 0 end);
    end if;
  end loop;

  -- Osobní naplánované platby a společné faktury, které zapsal tento člen.
  for r in select t.id, t.title, t.due_on, t.amount, t.currency, t.bucket from public.transactions t
    where t.owner_id = p_user and t.status = 'planned' and t.bucket in ('expense', 'income') and t.due_on between v_today - 30 and v_today + s.lead_days
      and not exists (select 1 from public.share_status x where x.transaction_id = t.id and x.user_id = p_user and x.paid < x.amount) loop
    v_days := r.due_on - v_today;
    perform private.notify(p_user, 'due', case when r.bucket = 'income' then 'Má přijít' when v_days < 0 then 'Po splatnosti' else private.due_text(v_days) end || ': ' || r.title, private.money(r.amount, r.currency),
      '/finance/zaznam/' || r.id, case when v_days < 0 then 'late:' else 'tx:' end || r.id || ':' || case when v_days < 0 then (case when s.repeat_days > 0 then (-v_days - 1) / s.repeat_days else 0 end)::text else r.due_on::text end);
  end loop;

  -- Události. Bez účastníků se připomínají všem, kdo je vidí.
  for r in select e.id, e.title, e.place, e.start_time, o.d, m.minutes, (o.d + coalesce(e.start_time, time '09:00')) at time zone 'Europe/Prague' as starts
    from public.events e cross join lateral unnest(e.remind) m (minutes)
    cross join lateral private.occurrences(e.starts_on, case when e.unit is null then e.starts_on else e.until end, coalesce(e.unit, 'day'), e.every, v_today, v_today + 31) o (d)
    where not e.cancelled and e.remind <> '{}' and o.d <> all (e.skipped)
      and private.can_view_as(p_user, e.owner_id, e.household_id, e.visibility, e.allowed_user_ids)
      and (e.owner_id = p_user or e.responsible_id = p_user or p_user = any (e.participant_ids) or (e.participant_ids = '{}' and e.responsible_id is null)) loop
    if now() >= r.starts - make_interval(mins => r.minutes) and now() < r.starts + interval '2 hours' then
      perform private.notify(p_user, 'event', r.title, case r.d - v_today when 0 then 'Dnes' when 1 then 'Zítra' else to_char(r.d, 'FMDD. FMMM.') end
        || coalesce(' v ' || to_char(r.start_time, 'FMHH24:MI'), '') || coalesce(', ' || nullif(r.place, ''), ''), '/kalendar/' || r.id || '?den=' || r.d, 'event:' || r.id || ':' || r.d || ':' || r.minutes);
    end if;
  end loop;

  -- Termíny cílů a konce platnosti dokumentů.
  for r in select g.id, g.title, g.deadline, g.target - g.saved as left_amount from public.goal_status g
    where g.owner_id = p_user and g.status = 'active' and g.saved < g.target and g.deadline between v_today and v_today + 7 loop
    perform private.notify(p_user, 'goal', 'Blíží se termín cíle: ' || r.title, 'Zbývá ' || private.money(r.left_amount), '/cile/' || r.id, 'goal:' || r.id || ':' || r.deadline);
  end loop;
  for r in select f.id, f.title, f.valid_until from public.files f where f.owner_id = p_user and f.deleted_at is null and f.valid_until between v_today and v_today + 30 loop
    perform private.notify(p_user, 'due', 'Končí platnost: ' || r.title, to_char(r.valid_until, 'FMDD. FMMM. YYYY'), '/evidence/dokumenty/' || r.id, 'file:' || r.id || ':' || r.valid_until);
  end loop;
end $$;
create function private.due_text(p_days integer) returns text
language sql immutable set search_path = '' as $$
  select case p_days when 0 then 'Splatnost dnes' when 1 then 'Splatnost zítra' else 'Splatnost za ' || p_days || case when p_days < 5 then ' dny' else ' dní' end end
$$;

-- Volá aplikace při otevření a potom každých pár minut.
create function public.ensure_reminders() returns void
language sql security definer set search_path = '' as $$ select private.make_reminders((select auth.uid())) $$;

-- Pro plánovač na serveru: připomínky všem, i když nemají aplikaci otevřenou.
create function private.make_all_reminders() returns void
language plpgsql security definer set search_path = '' as $$
declare r record; v public.recurring_payments;
begin
  for v in select * from public.recurring_payments where status = 'active' loop perform private.materialize(v); end loop;
  for r in select user_id from public.household_members loop perform private.make_reminders(r.user_id); end loop;
end $$;

-- ───────────────────────── Odchod člena ─────────────────────────

create function private.clean_plans() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_table text;
begin
  update public.events set participant_ids = array_remove(participant_ids, old.user_id), responsible_id = nullif(responsible_id, old.user_id),
    allowed_user_ids = array_remove(allowed_user_ids, old.user_id),
    visibility = case when allowed_user_ids = array[old.user_id] then 'private' else visibility end
  where owner_id is distinct from old.user_id and (old.user_id = any (participant_ids || allowed_user_ids) or responsible_id = old.user_id);
  -- Vlastní sdílené události odcházejícího zůstanou jen jemu.
  update public.events set visibility = 'private', allowed_user_ids = '{}', participant_ids = '{}', responsible_id = null
  where owner_id = old.user_id and visibility = 'selected';
  foreach v_table in array array['goals', 'files'] loop
    execute format('update public.%I t set allowed_user_ids = array_remove(t.allowed_user_ids, $1),
        visibility = case when t.allowed_user_ids = array[$1] then ''private'' else t.visibility end
      where $1 = any (t.allowed_user_ids) %s', v_table, case when v_table = 'goals' then 'and t.household_id is null' else '' end) using old.user_id;
    execute format('update public.%I set visibility = ''private'', allowed_user_ids = ''{}'' where owner_id = $1 and visibility = ''selected'' %s',
      v_table, case when v_table = 'goals' then 'and household_id is null' else '' end) using old.user_id;
  end loop;
  return null;
end $$;
create trigger clean_plans after delete on public.household_members for each row execute function private.clean_plans();

create function private.remove_personal_plans() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.events where owner_id = old.id and visibility = 'private';
  delete from public.goals where owner_id = old.id and household_id is null;
  return old;
end $$;
create trigger remove_personal_plans before delete on auth.users for each row execute function private.remove_personal_plans();

-- ───────────────────────── Oprávnění a RLS ─────────────────────────

revoke all on public.files, public.events, public.goals, public.goal_entries, public.goal_status, public.notification_settings, public.notifications from anon, authenticated;
revoke all on all functions in schema public from public, anon;
revoke all on all functions in schema private from public;

grant select on public.files, public.events, public.goals, public.goal_entries, public.goal_status, public.notification_settings, public.notifications to authenticated;
grant insert (title, path, mime, size, kind, entity_type, entity_id, valid_until, note, visibility, allowed_user_ids),
  update (title, kind, valid_until, note, visibility, allowed_user_ids, deleted_at) on public.files to authenticated;
grant insert (title, note, place, kind, starts_on, start_time, ends_on, end_time, responsible_id, participant_ids, amount, remind, unit, every, until, visibility, allowed_user_ids),
  update (title, note, place, kind, starts_on, start_time, ends_on, end_time, responsible_id, participant_ids, amount, remind, unit, every, until, skipped, cancelled, visibility, allowed_user_ids)
  on public.events to authenticated;
grant insert (household_id, title, note, target, deadline, visibility, allowed_user_ids), update (title, note, target, deadline, status, visibility, allowed_user_ids) on public.goals to authenticated;
grant insert (goal_id, amount, day, note), update (cancelled) on public.goal_entries to authenticated;
grant update (disabled, lead_days, repeat_days, quiet_from, quiet_to, sound) on public.notification_settings to authenticated;
grant update (read_at), delete on public.notifications to authenticated;
grant execute on function public.change_event(uuid, date, text, jsonb), public.calendar_items(date, date), public.ensure_reminders() to authenticated;
grant execute on function private.occurrences(date, date, text, integer, date, date), private.occurrence(date, text, integer, integer), private.can_edit_record(uuid, uuid, public.visibility, uuid[], uuid),
  private.can_view_entity(text, uuid) to authenticated;

alter table public.files enable row level security;
alter table public.events enable row level security;
alter table public.goals enable row level security;
alter table public.goal_entries enable row level security;
alter table public.notification_settings enable row level security;
alter table public.notifications enable row level security;

create policy "soubor podle záznamu nebo vlastní viditelnosti" on public.files for select to authenticated
  using (owner_id = (select auth.uid()) or (entity_id is null and private.can_view_record(owner_id, household_id, visibility, allowed_user_ids))
    or (entity_id is not null and private.can_view_entity(entity_type, entity_id)));
create policy "soubor přidává vlastník" on public.files for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "soubor mění vlastník" on public.files for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create policy "událost podle viditelnosti" on public.events for select to authenticated
  using ((owner_id = (select auth.uid()) and visibility = 'private') or private.can_view_record(owner_id, household_id, visibility, allowed_user_ids));
create policy "událost zakládá vlastník" on public.events for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "událost mění vlastník, odpovědný nebo správce" on public.events for update to authenticated
  using (private.can_edit_record(owner_id, household_id, visibility, allowed_user_ids, responsible_id))
  with check (private.can_edit_record(owner_id, household_id, visibility, allowed_user_ids, responsible_id));

create policy "cíl podle viditelnosti" on public.goals for select to authenticated
  using ((owner_id = (select auth.uid()) and household_id is null) or private.can_view_record(owner_id, household_id, visibility, allowed_user_ids));
create policy "cíl zakládá vlastník" on public.goals for insert to authenticated
  with check (owner_id = (select auth.uid()) and (household_id is null or household_id = (select private.my_household())));
create policy "cíl mění vlastník, společný i správce" on public.goals for update to authenticated
  using (owner_id = (select auth.uid()) or (household_id is not null and private.can_edit_record(owner_id, household_id, visibility, allowed_user_ids)))
  with check (owner_id = (select auth.uid()) or (household_id is not null and private.can_edit_record(owner_id, household_id, visibility, allowed_user_ids)));
create policy "vklady vidí, kdo vidí cíl" on public.goal_entries for select to authenticated using (exists (select 1 from public.goals g where g.id = goal_id));
-- Na společný cíl přispívá kdokoli, kdo ho vidí, na osobní jen vlastník.
create policy "vklad zapisuje člen za sebe" on public.goal_entries for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.goals g where g.id = goal_id and (g.household_id is not null or g.owner_id = (select auth.uid()))));
create policy "vklad stornuje, kdo ho zapsal" on public.goal_entries for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "vlastní nastavení upozornění" on public.notification_settings for select to authenticated using (user_id = (select auth.uid()));
create policy "vlastní nastavení mění uživatel" on public.notification_settings for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "vlastní upozornění" on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy "vlastní upozornění označí uživatel" on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "vlastní upozornění maže uživatel" on public.notifications for delete to authenticated using (user_id = (select auth.uid()));
