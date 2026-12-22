-- Náš domov – oznámení do zavřené aplikace, denní záloha a export vlastních dat.

-- ───────────────────────── Oznámení do zavřené aplikace ─────────────────────────
--
-- Nové upozornění zavolá funkci `push`, ta si vyzvedne, co má odeslat, a předá to službě prohlížeče.
-- Obsah je zašifrovaný klíčem konkrétního zařízení, služba prohlížeče ho nepřečte.

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Jen skutečné služby prohlížečů, aby si server nešlo splést s nástrojem na volání cizích adres.
  endpoint text not null unique check (char_length(endpoint) <= 1000
    and endpoint ~ '^https://([a-z0-9-]+\.)*(googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)/'),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  device text not null default '' check (char_length(device) <= 80),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user on public.push_subscriptions (user_id);

-- Nastavení odesílání. Klíče si funkce vytvoří sama při prvním spuštění, adresa se doplní při nasazení.
create table private.push_setup (
  only_one boolean primary key default true check (only_one),
  url text,
  secret text not null default gen_random_uuid()::text || gen_random_uuid()::text,
  public_key text,
  private_key text
);
insert into private.push_setup default values;

create function private.is_quiet(s public.notification_settings) returns boolean
language sql stable set search_path = '' as $$
  select coalesce(case when s.quiet_from <= s.quiet_to then t >= s.quiet_from and t < s.quiet_to else t >= s.quiet_from or t < s.quiet_to end, false)
  from (select (now() at time zone 'Europe/Prague')::time as t) x
$$;

create function private.push_wake() returns void
language plpgsql security definer set search_path = '' as $$
declare v private.push_setup;
begin
  select * into v from private.push_setup;
  if v.url is null then return; end if;
  perform net.http_post(url := v.url, body := '{}'::jsonb, headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v.secret), timeout_milliseconds := 20000);
exception when others then
  -- Nedostupné odesílání nikdy nesmí zablokovat uložení záznamu.
  raise warning 'Oznámení se nepodařilo předat k odeslání: %', sqlerrm;
end $$;
create function private.push_on_notification() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.push_subscriptions where user_id = new.user_id) then perform private.push_wake(); end if;
  return null;
end $$;
create trigger push after insert on public.notifications for each row execute function private.push_on_notification();

-- Přihlášení zařízení. Stejné zařízení patří vždy jen tomu, kdo je na něm právě přihlášený.
create function public.save_push(p_endpoint text, p_p256dh text, p_auth text, p_device text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if v_me is null then raise exception 'Nejdřív se přihlas.' using errcode = '42501'; end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, device) values (v_me, p_endpoint, p_p256dh, p_auth, left(p_device, 80))
  on conflict (endpoint) do update set user_id = v_me, p256dh = excluded.p256dh, auth = excluded.auth, device = excluded.device,
    created_at = case when public.push_subscriptions.user_id = v_me then public.push_subscriptions.created_at else now() end;
  delete from public.push_subscriptions where user_id = v_me and id not in (select id from public.push_subscriptions where user_id = v_me order by created_at desc limit 10);
end $$;
-- Veřejný klíč pro prohlížeč. Prázdný znamená, že odesílání ještě není zapnuté.
create function public.push_key() returns text
language sql stable security definer set search_path = '' as $$
  select public_key from private.push_setup where url is not null
$$;

create function private.check_push_secret(p_secret text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.push_setup where secret = p_secret) then raise exception 'Neplatné volání.' using errcode = '42501'; end if;
end $$;
create function public.set_push_keys(p_secret text, p_public text, p_private text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_push_secret(p_secret);
  update private.push_setup set public_key = p_public, private_key = p_private where public_key is null;
end $$;

-- Vyzvedne nepřečtená upozornění a hned je označí, takže se žádné neodešle dvakrát.
-- V tichém režimu počkají, po dvanácti hodinách už nemají smysl.
create function public.claim_push(p_secret text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v private.push_setup; v_items jsonb;
begin
  perform private.check_push_secret(p_secret);
  select * into v from private.push_setup;
  if v.public_key is null then return jsonb_build_object('keys', null, 'items', '[]'::jsonb); end if;
  with due as (
    select n.id from public.notifications n join public.notification_settings s on s.user_id = n.user_id
    where n.pushed_at is null and n.read_at is null and n.created_at > now() - interval '12 hours' and not private.is_quiet(s)
      -- Nové zařízení nedostane najednou všechno, co se stalo předtím.
      and exists (select 1 from public.push_subscriptions p where p.user_id = n.user_id and p.created_at <= n.created_at)
    order by n.created_at limit 100 for update of n skip locked
  ), claimed as (
    update public.notifications n set pushed_at = now() from due where n.id = due.id returning n.*
  )
  select jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'body', c.body, 'link', c.link, 'tag', c.key, 'silent', not s.sound,
    'devices', (select jsonb_agg(jsonb_build_object('id', p.id, 'endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth)) from public.push_subscriptions p where p.user_id = c.user_id and p.created_at <= c.created_at)) order by c.created_at)
  into v_items from claimed c join public.notification_settings s on s.user_id = c.user_id;
  return jsonb_build_object('keys', jsonb_build_object('public', v.public_key, 'private', v.private_key), 'items', coalesce(v_items, '[]'));
end $$;
-- Zařízení, která už oznámení nechtějí, se zapomenou. Co se nepodařilo předat, zkusí se znovu.
create function public.finish_push(p_secret text, p_gone uuid[], p_retry uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_push_secret(p_secret);
  delete from public.push_subscriptions where id = any (p_gone);
  update public.notifications set pushed_at = null where id = any (p_retry);
end $$;

-- ───────────────────────── Denní záloha ─────────────────────────
--
-- Otisk všech tabulek aplikace, drží se 14 dní. Vrací omyly v datech; proti ztrátě celého projektu
-- je potřeba kopie mimo něj (docs/ZALOHY.md). Přes aplikaci se k zálohám nikdo nedostane, ani správce.

create table private.backups (
  id bigint generated always as identity primary key,
  made_at timestamptz not null default now(),
  tables jsonb not null
);

create function private.app_tables() returns setof regclass
language sql stable set search_path = '' as $$
  select c.oid::regclass from pg_catalog.pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
    and c.relname not in ('notifications', 'push_subscriptions')
    and not exists (select 1 from pg_catalog.pg_depend d where d.objid = c.oid and d.deptype = 'e') order by c.relname
$$;

create function private.make_backup() returns bigint
language plpgsql security definer set search_path = '' as $$
declare t regclass; v_rows jsonb; v_all jsonb := '{}'; v_id bigint;
begin
  for t in select * from private.app_tables() loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from %s x', t) into v_rows;
    v_all := v_all || jsonb_build_object((select relname from pg_catalog.pg_class where oid = t), v_rows);
  end loop;
  insert into private.backups (tables) values (v_all) returning id into v_id;
  delete from private.backups where made_at < now() - interval '14 days' and id <> v_id;
  return v_id;
end $$;

-- Obnova ze zálohy. Bez `p_replace` jen doplní chybějící řádky, s ním vrátí data přesně do stavu zálohy.
-- Spouští ji jen vlastník databáze. Vrací počet vložených řádků podle tabulek.
create function private.restore_backup(p_id bigint, p_replace boolean default false) returns jsonb
language plpgsql set search_path = '' as $$
declare v jsonb; t regclass; r record; v_name text; v_columns text; v_count bigint; v_done jsonb := '{}'; v_changed boolean;
begin
  select tables into v from private.backups where id = p_id;
  if v is null then raise exception 'Záloha % neexistuje.', p_id; end if;
  -- Bez triggerů: obnova nesmí nic přepočítat, nikoho upozornit ani zapsat do historie.
  -- Příkaz SET, ne set_config(): jen ten v Supabase povoluje i vlastníkovi projektu.
  set local session_replication_role = replica;
  for t in select * from private.app_tables() loop
    v_name := (select relname from pg_catalog.pg_class where oid = t);
    continue when not v ? v_name;
    if p_replace then execute format('delete from %s', t); end if;
    select string_agg(quote_ident(attname), ', ') into v_columns from pg_catalog.pg_attribute where attrelid = t and attnum > 0 and not attisdropped and attgenerated = '';
    execute format('insert into %s (%s) overriding system value select %s from jsonb_populate_recordset(null::%s, $1) on conflict do nothing', t, v_columns, v_columns, t) using v -> v_name;
    get diagnostics v_count = row_count;
    if v_count > 0 then v_done := v_done || jsonb_build_object(v_name, v_count); end if;
  end loop;
  -- Vazby na to, co mezitím zaniklo (třeba zrušený účet), se vyřeší stejně, jako by zaniklo teď.
  loop
    v_changed := false;
    for r in select c.conrelid::regclass as child, c.confrelid::regclass as parent, c.confdeltype,
        (select string_agg(format('x.%I = p.%I', a.attname, b.attname), ' and ') from unnest(c.conkey, c.confkey) k (ck, pk)
          join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.ck join pg_catalog.pg_attribute b on b.attrelid = c.confrelid and b.attnum = k.pk) as same,
        (select string_agg(format('x.%I is not null', a.attname), ' and ') from unnest(c.conkey) k join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = k) as filled,
        (select string_agg(format('%I = null', a.attname), ', ') from unnest(c.conkey) k join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = k) as empty
      from pg_catalog.pg_constraint c where c.contype = 'f' and c.conrelid in (select * from private.app_tables()) loop
      if r.confdeltype in ('n', 'd') then
        execute format('update %s x set %s where %s and not exists (select 1 from %s p where %s)', r.child, r.empty, r.filled, r.parent, r.same);
      else
        execute format('delete from %s x where %s and not exists (select 1 from %s p where %s)', r.child, r.filled, r.parent, r.same);
      end if;
      get diagnostics v_count = row_count;
      v_changed := v_changed or v_count > 0;
    end loop;
    exit when not v_changed;
  end loop;
  set local session_replication_role = origin;
  return v_done;
end $$;

-- ───────────────────────── Export vlastních dat ─────────────────────────
--
-- Vlastní záznamy a společné záznamy domácnosti. Co s uživatelem sdílí jiný člen jen osobně, v exportu není.

create function public.export_my_data() returns jsonb
language sql stable set search_path = '' as $$
  with me as (select (select auth.uid()) as id),
  mine as materialized (select t.* from public.transactions t, me where t.owner_id = me.id or (t.household_id is not null and t.visibility = 'shared')),
  g as materialized (select x.* from public.goals x, me where x.owner_id = me.id or (x.household_id is not null and x.visibility = 'shared')),
  p as materialized (select x.* from public.purchases x, me where x.owner_id = me.id or x.household_id is not null)
  select jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(x) from public.profiles x, me where x.id = me.id),
    'profile_details', (select to_jsonb(x) from public.profile_details x, me where x.user_id = me.id),
    'profile_sharing', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.profile_sharing x, me where x.user_id = me.id),
    'user_settings', (select to_jsonb(x) from public.user_settings x, me where x.user_id = me.id),
    'notification_settings', (select to_jsonb(x) from public.notification_settings x, me where x.user_id = me.id),
    'guru_settings', (select to_jsonb(x) from public.guru_settings x, me where x.user_id = me.id),
    'household', (select to_jsonb(x) from public.households x),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('user_id', m.user_id, 'role', m.role, 'joined_at', m.joined_at, 'first_name', pr.first_name, 'last_name', pr.last_name)), '[]')
      from public.household_members m join public.profiles pr on pr.id = m.user_id),
    'categories', (select coalesce(jsonb_agg(to_jsonb(x) order by x.position, x.name), '[]') from public.categories x),
    'accounts', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from public.accounts x, me where x.owner_id = me.id),
    'transactions', (select coalesce(jsonb_agg(to_jsonb(x) order by x.day, x.created_at), '[]') from mine x),
    'transaction_shares', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.transaction_shares x where x.transaction_id in (select id from mine)),
    'recurring_payments', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from public.recurring_payments x, me where x.owner_id = me.id or (x.household_id is not null and x.visibility = 'shared')),
    'events', (select coalesce(jsonb_agg(to_jsonb(x) order by x.starts_on), '[]') from public.events x, me where x.owner_id = me.id or (x.household_id is not null and x.visibility = 'shared')),
    'goals', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from g x),
    'goal_entries', (select coalesce(jsonb_agg(to_jsonb(x) order by x.day), '[]') from public.goal_entries x where x.goal_id in (select id from g)),
    'purchases', (select coalesce(jsonb_agg(to_jsonb(x) order by x.bought_on), '[]') from p x),
    'purchase_items', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from public.purchase_items x where x.purchase_id in (select id from p)),
    'items', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from public.items x, me where x.owner_id = me.id or (x.household_id is not null and x.visibility = 'shared')),
    'repairs', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from public.repairs x, me where x.owner_id = me.id or (x.household_id is not null and x.visibility = 'shared')),
    'files', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from public.files x, me where x.deleted_at is null and (x.owner_id = me.id or (x.entity_id is null and x.household_id is not null and x.visibility = 'shared'))),
    'guru_tasks', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from public.guru_tasks x, me where x.user_id = me.id),
    'messages', (select coalesce(jsonb_agg(to_jsonb(x) - 'search' order by x.created_at), '[]') from public.messages x, me where x.author_id = me.id and x.deleted_at is null)
  )
$$;

-- ───────────────────────── Pravidelné úlohy ─────────────────────────

-- Každých pět minut: připomínky událostí a plateb i lidem, kteří mají aplikaci zavřenou. Rozbor guru stačí jednou za hodinu.
create function private.tick() returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if extract(minute from now()) < 5 then
    perform private.make_all_reminders();
  else
    for r in select user_id from public.household_members loop perform private.make_reminders(r.user_id); end loop;
  end if;
  update public.notifications set pushed_at = created_at where pushed_at is null and created_at < now() - interval '12 hours';
  if (select public_key is null from private.push_setup) or exists (select 1 from public.notifications n where n.pushed_at is null and n.read_at is null and exists (select 1 from public.push_subscriptions p where p.user_id = n.user_id and p.created_at <= n.created_at)) then
    perform private.push_wake();
  end if;
end $$;

-- V testech na čistém PostgreSQL rozšíření nejsou, v Supabase ano.
do $$ begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_net') then create extension if not exists pg_net with schema extensions; end if;
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('nas-domov-pripominky', '*/5 * * * *', 'select private.tick()');
    perform cron.schedule('nas-domov-zaloha', '17 2 * * *', 'select private.make_backup()');
  end if;
end $$;

-- ───────────────────────── Oprávnění a RLS ─────────────────────────

revoke all on public.push_subscriptions from anon, authenticated;
grant select (id, user_id, endpoint, device, created_at), delete on public.push_subscriptions to authenticated;
alter table public.push_subscriptions enable row level security;
create policy "vlastní zařízení" on public.push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy "vlastní zařízení odhlásí" on public.push_subscriptions for delete to authenticated using (user_id = (select auth.uid()));

alter table private.push_setup enable row level security;
alter table private.backups enable row level security;
revoke all on private.push_setup, private.backups from public, anon, authenticated, service_role;

revoke all on function public.save_push, public.push_key, public.export_my_data, public.set_push_keys, public.claim_push, public.finish_push from public, anon, authenticated;
grant execute on function public.save_push, public.push_key, public.export_my_data to authenticated;
grant execute on function public.set_push_keys, public.claim_push, public.finish_push to service_role;
revoke all on function private.is_quiet, private.push_wake, private.push_on_notification, private.check_push_secret, private.app_tables, private.make_backup, private.restore_backup, private.tick from public;

-- ── Rychlost ───────────────────────────────────────────────────────────────
-- Pravidla čtení počítají domácnost a její členy jednou za dotaz, ne pro každý řádek, a databáze v nich může použít indexy.
-- Význam je stejný jako u private.can_view_record, shodu hlídá supabase/tests/prava.test.ts.
create function private.my_members() returns uuid[] language sql stable security definer set search_path = '' as $$
  select array_agg(user_id) from public.household_members where household_id = private.my_household()
$$;
revoke all on function private.my_members from public;
grant execute on function private.my_members to authenticated;

do $$
declare
  v_rule constant text := $rule$
    (household_id is null and owner_id = (select auth.uid()))
    or (household_id = (select private.my_household()) and (visibility = 'shared' or owner_id = (select auth.uid()) or (select auth.uid()) = any (allowed_user_ids)))
    or (household_id is null and visibility <> 'private' and owner_id = any ((select private.my_members())::uuid[]) and (visibility = 'shared' or (select auth.uid()) = any (allowed_user_ids)))
  $rule$;
begin
  execute format('alter policy "záznam podle viditelnosti" on public.transactions using (%s or (owner_id = (select auth.uid()) and type = ''contribution''))', v_rule);
  execute format('alter policy "pravidelná platba podle viditelnosti" on public.recurring_payments using (%s)', v_rule);
  execute format('alter policy "událost podle viditelnosti" on public.events using (%s)', v_rule);
  execute format('alter policy "cíl podle viditelnosti" on public.goals using (%s)', v_rule);
  execute format('alter policy "majetek podle viditelnosti" on public.items using (%s)', v_rule);
  execute format('alter policy "oprava podle viditelnosti" on public.repairs using (%s)', v_rule);
  execute format('alter policy "soubor podle záznamu nebo vlastní viditelnosti" on public.files using (owner_id = (select auth.uid())
    or (entity_id is null and (%s)) or (entity_id is not null and private.can_view_entity(entity_type, entity_id)))', v_rule);
end $$;

create function private.my_conversations() returns uuid[] language sql stable security definer set search_path = '' as $$
  select array_agg(conversation_id) from public.conversation_members where user_id = (select auth.uid())
$$;
revoke all on function private.my_conversations from public;
grant execute on function private.my_conversations to authenticated;
alter policy "zprávy čtou účastníci" on public.messages using (conversation_id = any ((select private.my_conversations())::uuid[]));
alter policy "položky vidí, kdo vidí nákup" on public.purchase_items using (exists (select 1 from public.purchases p where p.id = purchase_id));
