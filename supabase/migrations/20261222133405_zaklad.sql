-- Náš domov – fáze 1: domácnost, členové, profily, oprávnění, pozvánky a audit.
--
-- Zásady:
--  * Klient mluví s databází přímo, proto o každém přístupu rozhodují pravidla RLS.
--  * Pomocné funkce jsou ve schématu `private`, které API nevystavuje.
--  * Správce domácnosti NEMÁ výjimku pro soukromá data ostatních.
--  * Historie změn vzniká v triggerech, takže ji klient nemůže obejít ani podvrhnout.

create schema private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create type public.visibility as enum ('private', 'selected', 'shared');
create type public.member_role as enum ('admin', 'member');

-- ───────────────────────── Tabulky ─────────────────────────

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.household_members (
  household_id uuid not null references public.households (id) on delete cascade,
  -- Uživatel patří nejvýše do jedné domácnosti.
  user_id uuid not null unique references auth.users (id) on delete cascade,
  role public.member_role not null default 'member',
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

-- Údaje, které vidí všichni členové domácnosti.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  first_name text not null default '' check (char_length(first_name) <= 60),
  last_name text not null default '' check (char_length(last_name) <= 60),
  nickname text not null default '' check (char_length(nickname) <= 40),
  accent text not null default 'gold' check (accent in ('gold', 'blue', 'violet', 'green')),
  avatar_path text check (avatar_path is null or avatar_path like id::text || '/%'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Část „Osobní přehled“: viditelná podle nastavení sdílení.
create table public.profile_details (
  user_id uuid primary key references auth.users (id) on delete cascade,
  bio text not null default '' check (char_length(bio) <= 500),
  updated_at timestamptz not null default now()
);

-- Osobní nastavení: vidí jen vlastník.
create table public.user_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  language text not null default 'cs' check (language in ('cs', 'en')),
  timezone text not null default 'Europe/Prague' check (char_length(timezone) between 1 and 64),
  theme text not null default 'midnight' check (theme in ('midnight', 'emerald', 'luxury', 'clean')),
  updated_at timestamptz not null default now()
);

-- Sdílení jednotlivých částí profilu; každý typ dat má vlastní oprávnění.
create table public.profile_sharing (
  user_id uuid not null references auth.users (id) on delete cascade,
  section text not null check (section in ('overview', 'finances', 'assets', 'loans', 'goals', 'documents', 'tasks', 'activity')),
  visibility public.visibility not null default 'private',
  allowed_user_ids uuid[] not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (user_id, section),
  check (visibility = 'selected' or allowed_user_ids = '{}'),
  check (visibility <> 'selected' or cardinality(allowed_user_ids) between 1 and 50)
);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and email like '%_@_%' and char_length(email) <= 254),
  role public.member_role not null default 'member',
  -- Ukládá se jen otisk; samotný odkaz uvidí správce jednou při vytvoření.
  token_hash text not null unique,
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  revoked_at timestamptz
);
create unique index invitations_one_open on public.invitations (household_id, email)
  where accepted_at is null and revoked_at is null;

-- Neměnná historie. Bez cizích klíčů, aby přežila i smazání účtu nebo domácnosti.
create table public.audit_log (
  id bigint generated always as identity primary key,
  event_id uuid not null unique default gen_random_uuid(),
  household_id uuid,
  user_id uuid,
  at timestamptz not null default now(),
  operation text not null,
  entity_type text not null,
  entity_id text not null,
  scope text not null check (scope in ('shared', 'private')),
  summary text not null default '',
  before jsonb,
  after jsonb
);
create index audit_log_shared on public.audit_log (household_id, at desc) where scope = 'shared';
create index audit_log_user on public.audit_log (user_id, at desc);

-- ───────────────────────── Pomocné funkce ─────────────────────────

create function private.my_household() returns uuid
language sql stable security definer set search_path = '' as $$
  select household_id from public.household_members where user_id = (select auth.uid())
$$;

create function private.is_admin(p_household uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.household_members
    where household_id = p_household and user_id = (select auth.uid()) and role = 'admin'
  )
$$;

create function private.shares_household(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.household_members m
    where m.user_id = p_user and m.household_id = private.my_household()
  )
$$;

-- Obecné pravidlo viditelnosti záznamu; použijí ho i další moduly.
create function private.can_view(p_owner uuid, p_visibility public.visibility, p_allowed uuid[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_owner = (select auth.uid())
    or (
      private.shares_household(p_owner)
      and (p_visibility = 'shared' or (p_visibility = 'selected' and (select auth.uid()) = any (p_allowed)))
    )
$$;

create function private.can_view_section(p_owner uuid, p_section text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_owner = (select auth.uid()) or exists (
    select 1 from public.profile_sharing s
    where s.user_id = p_owner and s.section = p_section
      and private.can_view(s.user_id, s.visibility, s.allowed_user_ids)
  )
$$;

create function private.hash_token(p_token text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
$$;

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger touch before update on public.households for each row execute function private.touch_updated_at();
create trigger touch before update on public.profiles for each row execute function private.touch_updated_at();
create trigger touch before update on public.profile_details for each row execute function private.touch_updated_at();
create trigger touch before update on public.user_settings for each row execute function private.touch_updated_at();
create trigger touch before update on public.profile_sharing for each row execute function private.touch_updated_at();

-- ───────────────────────── Audit ─────────────────────────

create function private.audit_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Auditní záznamy nelze upravovat ani mazat.' using errcode = '42501';
end $$;
create trigger immutable before update or delete on public.audit_log
  for each row execute function private.audit_immutable();
create trigger immutable_truncate before truncate on public.audit_log
  for each statement execute function private.audit_immutable();

create function private.write_audit(
  p_household uuid, p_user uuid, p_operation text, p_entity_type text, p_entity_id text,
  p_scope text, p_summary text, p_before jsonb default null, p_after jsonb default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare v_topic text;
begin
  insert into public.audit_log (household_id, user_id, operation, entity_type, entity_id, scope, summary, before, after)
  values (p_household, p_user, p_operation, p_entity_type, p_entity_id, p_scope, p_summary, p_before, p_after);
  -- Živé upozornění klientům: jen signál k obnovení, žádná data.
  v_topic := case when p_scope = 'shared' and p_household is not null
    then 'household:' || p_household else 'user:' || p_user end;
  if v_topic is not null then
    perform realtime.send(jsonb_build_object('entity', p_entity_type), 'changed', v_topic, true);
  end if;
end $$;

-- Jen změněné sloupce, bez technických polí.
create function private.changed(p_from jsonb, p_to jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(key, value), '{}') from jsonb_each(p_from)
  where key <> 'updated_at' and value is distinct from p_to -> key
$$;

create function private.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_actor uuid := (select auth.uid());
  v_owner uuid;
  v_household uuid;
  v_name text;
begin
  if tg_op = 'UPDATE' then
    v_old := private.changed(to_jsonb(old), to_jsonb(new));
    v_new := private.changed(to_jsonb(new), to_jsonb(old));
    if v_new = '{}' then return null; end if;
  end if;

  if tg_table_name = 'households' then
    perform private.write_audit((v_row ->> 'id')::uuid, coalesce(v_actor, (v_row ->> 'created_by')::uuid),
      lower(tg_op), 'household', v_row ->> 'id', 'shared',
      case tg_op when 'INSERT' then 'Založení domácnosti' when 'UPDATE' then 'Úprava domácnosti' else 'Zrušení domácnosti' end,
      v_old, v_new);

  elsif tg_table_name = 'household_members' then
    v_owner := (v_row ->> 'user_id')::uuid;
    select coalesce(nullif(btrim(first_name || ' ' || last_name), ''), 'člen') into v_name from public.profiles where id = v_owner;
    perform private.write_audit((v_row ->> 'household_id')::uuid, coalesce(v_actor, v_owner),
      case tg_op when 'INSERT' then 'create' when 'UPDATE' then 'permission_change' else 'delete' end,
      'member', v_owner::text, 'shared',
      case tg_op when 'INSERT' then 'Nový člen: ' when 'UPDATE' then 'Změna role: ' else 'Odchod člena: ' end || coalesce(v_name, 'člen'),
      v_old, v_new);

  elsif tg_table_name = 'invitations' then
    -- E-mail pozvaného do společné historie nepatří, otisk odkazu nikam.
    perform private.write_audit((v_row ->> 'household_id')::uuid, v_actor, lower(tg_op), 'invitation', v_row ->> 'id', 'shared',
      case when tg_op = 'INSERT' then 'Pozvánka nového člena'
           when v_new ? 'accepted_at' then 'Přijetí pozvánky'
           when v_new ? 'revoked_at' then 'Zrušení pozvánky' else 'Změna pozvánky' end);

  else
    v_owner := coalesce(v_row ->> 'user_id', v_row ->> 'id')::uuid;
    select household_id into v_household from public.household_members where user_id = v_owner;
    if tg_table_name = 'profiles' then
      perform private.write_audit(v_household, v_owner, 'update', 'profile', v_owner::text, 'shared', 'Úprava profilu', v_old, v_new);
    elsif tg_table_name = 'profile_sharing' then
      perform private.write_audit(v_household, v_owner, 'visibility_change', 'profile_sharing', v_row ->> 'section', 'private',
        'Změna sdílení profilu', v_old, v_new);
    else
      perform private.write_audit(v_household, v_owner, 'update', tg_table_name, v_owner::text, 'private',
        case tg_table_name when 'user_settings' then 'Úprava osobních nastavení' else 'Úprava osobního přehledu' end, v_old, v_new);
    end if;
  end if;
  return null;
end $$;

create trigger audit after insert or update on public.households for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.household_members for each row execute function private.audit_row();
create trigger audit after insert or update on public.invitations for each row execute function private.audit_row();
create trigger audit after update on public.profiles for each row execute function private.audit_row();
create trigger audit after update on public.profile_details for each row execute function private.audit_row();
create trigger audit after update on public.user_settings for each row execute function private.audit_row();
create trigger audit after update on public.profile_sharing for each row execute function private.audit_row();

-- ───────────────────────── Účet a členství ─────────────────────────

-- Nový účet dostane profil, nastavení a sdílení (vše soukromé kromě osobního přehledu).
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}');
begin
  insert into public.profiles (id, first_name, last_name, nickname)
  values (new.id,
    left(btrim(coalesce(m ->> 'first_name', '')), 60),
    left(btrim(coalesce(m ->> 'last_name', '')), 60),
    left(btrim(coalesce(m ->> 'nickname', '')), 40));
  insert into public.profile_details (user_id) values (new.id);
  insert into public.user_settings (user_id) values (new.id);
  insert into public.profile_sharing (user_id, section, visibility)
  select new.id, s, case when s = 'overview' then 'shared' else 'private' end::public.visibility
  from unnest(array['overview', 'finances', 'assets', 'loans', 'goals', 'documents', 'tasks', 'activity']) s;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- Domácnost s členy musí mít vždy aspoň jednoho správce.
create function private.keep_one_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role <> 'admin' or (tg_op = 'UPDATE' and new.role = 'admin') then
    return coalesce(new, old);
  end if;
  -- Zámek brání tomu, aby se dva správci odebrali navzájem ve stejný okamžik.
  perform 1 from public.households where id = old.household_id for update;
  if (select auth.uid()) is not null
    and exists (select 1 from public.household_members where household_id = old.household_id and user_id <> old.user_id)
    and not exists (select 1 from public.household_members
                    where household_id = old.household_id and user_id <> old.user_id and role = 'admin')
  then
    raise exception 'Domácnost musí mít alespoň jednoho správce.' using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end $$;
create trigger keep_one_admin before update of role or delete on public.household_members
  for each row execute function private.keep_one_admin();

-- Po odchodu člena se zruší přístup, který mu ostatní udělili (a naopak).
create function private.clean_sharing() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profile_sharing s set
    allowed_user_ids = array_remove(s.allowed_user_ids, old.user_id),
    visibility = case when s.allowed_user_ids = array[old.user_id] then 'private' else s.visibility end
  where old.user_id = any (s.allowed_user_ids);
  update public.profile_sharing set visibility = 'private', allowed_user_ids = '{}'
  where user_id = old.user_id and visibility = 'selected';
  return null;
end $$;
create trigger clean_sharing after delete on public.household_members
  for each row execute function private.clean_sharing();

-- Vybrat lze jen ostatní členy vlastní domácnosti.
create function private.check_sharing() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.visibility = 'selected' and exists (
    select 1 from unnest(new.allowed_user_ids) a (id)
    where a.id is null or a.id = new.user_id or not exists (
      select 1 from public.household_members me join public.household_members other using (household_id)
      where me.user_id = new.user_id and other.user_id = a.id)
  ) then
    raise exception 'Vybrat lze jen ostatní členy domácnosti.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger check_sharing before insert or update on public.profile_sharing
  for each row execute function private.check_sharing();

-- ───────────────────────── Operace volané z aplikace ─────────────────────────

create function public.create_household(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_user uuid := (select auth.uid());
begin
  if v_user is null then raise exception 'Nejste přihlášen.' using errcode = '42501'; end if;
  if private.my_household() is not null then raise exception 'Už jste členem domácnosti.' using errcode = 'P0001'; end if;
  insert into public.households (name, created_by) values (btrim(p_name), v_user) returning id into v_id;
  insert into public.household_members (household_id, user_id, role) values (v_id, v_user, 'admin');
  return v_id;
end $$;

-- Vrátí tajný kód pozvánky. Zobrazí se jen jednou, v databázi zůstane pouze jeho otisk.
create function public.create_invitation(p_email text, p_role public.member_role default 'member') returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_household uuid := private.my_household();
  v_email text := lower(btrim(p_email));
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if v_household is null or not private.is_admin(v_household) then
    raise exception 'Zvát členy může jen správce domácnosti.' using errcode = '42501';
  end if;
  if exists (select 1 from public.household_members m join auth.users u on u.id = m.user_id
             where m.household_id = v_household and lower(u.email) = v_email) then
    raise exception 'Tento člověk už je členem domácnosti.' using errcode = 'P0001';
  end if;
  -- Nová pozvánka na stejný e-mail nahradí předchozí.
  update public.invitations set revoked_at = now()
  where household_id = v_household and email = v_email and accepted_at is null and revoked_at is null;
  insert into public.invitations (household_id, email, role, token_hash, invited_by)
  values (v_household, v_email, p_role, private.hash_token(v_token), (select auth.uid()));
  return v_token;
end $$;

create function public.revoke_invitation(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.invitations set revoked_at = now()
  where id = p_id and accepted_at is null and revoked_at is null and private.is_admin(household_id);
  if not found then raise exception 'Pozvánka nebyla nalezena.' using errcode = 'P0001'; end if;
end $$;

create function public.accept_invitation(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := (select auth.uid()); v_inv public.invitations;
begin
  if v_user is null then raise exception 'Nejste přihlášen.' using errcode = '42501'; end if;
  if private.my_household() is not null then raise exception 'Už jste členem domácnosti.' using errcode = 'P0001'; end if;
  -- Kód platí jen pro ověřený e-mail, na který byla pozvánka vystavena.
  select i.* into v_inv from public.invitations i join auth.users u on u.id = v_user
  where i.token_hash = private.hash_token(p_token) and i.accepted_at is null and i.revoked_at is null
    and i.expires_at > now() and lower(u.email) = i.email and u.email_confirmed_at is not null
  for update of i;
  if not found then
    raise exception 'Pozvánka neplatí, vypršela, nebo je vystavená na jiný e-mail.' using errcode = 'P0001';
  end if;
  insert into public.household_members (household_id, user_id, role) values (v_inv.household_id, v_user, v_inv.role);
  update public.invitations set accepted_at = now() where id = v_inv.id;
  return v_inv.household_id;
end $$;

-- Které části profilu daného člena smí přihlášený uživatel vidět.
create function public.visible_sections(p_member uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(s.section order by s.section), '{}') from public.profile_sharing s
  where s.user_id = p_member and private.can_view_section(s.user_id, s.section)
$$;

-- ───────────────────────── Oprávnění a RLS ─────────────────────────

revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public;

grant select on public.households, public.household_members, public.profiles, public.profile_details,
  public.user_settings, public.profile_sharing, public.audit_log to authenticated;
grant select (id, household_id, email, role, invited_by, created_at, expires_at, accepted_at, revoked_at)
  on public.invitations to authenticated;
grant update (name) on public.households to authenticated;
grant update (role), delete on public.household_members to authenticated;
grant update (first_name, last_name, nickname, accent, avatar_path) on public.profiles to authenticated;
grant update (bio) on public.profile_details to authenticated;
grant update (language, timezone, theme) on public.user_settings to authenticated;
grant update (visibility, allowed_user_ids) on public.profile_sharing to authenticated;

grant execute on function public.create_household(text), public.create_invitation(text, public.member_role),
  public.revoke_invitation(uuid), public.accept_invitation(text), public.visible_sections(uuid) to authenticated;
grant execute on function private.my_household(), private.is_admin(uuid), private.shares_household(uuid),
  private.can_view(uuid, public.visibility, uuid[]), private.can_view_section(uuid, text) to authenticated;

alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.profiles enable row level security;
alter table public.profile_details enable row level security;
alter table public.user_settings enable row level security;
alter table public.profile_sharing enable row level security;
alter table public.invitations enable row level security;
alter table public.audit_log enable row level security;

create policy "členové vidí svou domácnost" on public.households for select to authenticated
  using (id = (select private.my_household()));
create policy "správce upravuje domácnost" on public.households for update to authenticated
  using ((select private.is_admin(id))) with check ((select private.is_admin(id)));

create policy "členové vidí členy" on public.household_members for select to authenticated
  using (household_id = (select private.my_household()));
create policy "správce mění role" on public.household_members for update to authenticated
  using ((select private.is_admin(household_id))) with check ((select private.is_admin(household_id)));
create policy "odejít sám, nebo odebrat správcem" on public.household_members for delete to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin(household_id)));

create policy "profil vidí vlastník a domácnost" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.shares_household(id));
create policy "profil upravuje vlastník" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "osobní přehled podle sdílení" on public.profile_details for select to authenticated
  using (private.can_view_section(user_id, 'overview'));
create policy "osobní přehled upravuje vlastník" on public.profile_details for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "nastavení vidí vlastník" on public.user_settings for select to authenticated
  using (user_id = (select auth.uid()));
create policy "nastavení upravuje vlastník" on public.user_settings for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "sdílení vidí vlastník" on public.profile_sharing for select to authenticated
  using (user_id = (select auth.uid()));
create policy "sdílení upravuje vlastník" on public.profile_sharing for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "pozvánky vidí správce" on public.invitations for select to authenticated
  using ((select private.is_admin(household_id)));

create policy "historie společná a vlastní soukromá" on public.audit_log for select to authenticated
  using ((scope = 'shared' and household_id = (select private.my_household())) or user_id = (select auth.uid()));

-- ───────────────────────── Živá synchronizace a fotografie ─────────────────────────

create policy "živý kanál domácnosti a vlastní" on realtime.messages for select to authenticated
  using ((select realtime.topic()) in ('household:' || (select private.my_household()), 'user:' || (select auth.uid())));
create policy "stav online v domácnosti" on realtime.messages for insert to authenticated
  with check (extension = 'presence' and (select realtime.topic()) = 'household:' || (select private.my_household()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp']);

create policy "fotku vidí vlastník a domácnost" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and exists (
    select 1 from public.profiles p where p.id::text = (storage.foldername(name))[1]));
create policy "fotku nahrává vlastník" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "fotku mění vlastník" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "fotku maže vlastník" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
