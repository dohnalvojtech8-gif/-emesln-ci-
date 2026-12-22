-- Náš domov – chat domácnosti.
--
-- Konverzace jsou tří druhů: společná (vždy jedna, všichni členové), soukromá (dvojice, vzniká sama) a skupina.
-- Co člen vidí, rozhoduje jediná věc: jestli je mezi účastníky konverzace. Správce domácnosti v tom výjimku nemá.

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  kind text not null check (kind in ('shared', 'direct', 'group')),
  title text not null default '' check (char_length(title) <= 60),
  -- Soukromá konverzace: dvojice seřazená podle id, aby vznikla jen jednou.
  pair uuid[],
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check ((kind = 'group') = (btrim(title) <> '')),
  check ((kind = 'direct') = (pair is not null)),
  check (pair is null or (cardinality(pair) = 2 and pair[1] < pair[2]))
);
create unique index conversations_shared on public.conversations (household_id) where kind = 'shared';
create unique index conversations_pair on public.conversations (household_id, pair) where kind = 'direct';

create table public.conversation_members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  last_read_at timestamptz not null default now(),
  muted boolean not null default false,
  primary key (conversation_id, user_id)
);
create index conversation_members_user on public.conversation_members (user_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  author_id uuid default auth.uid() references auth.users (id) on delete set null,
  body text not null default '' check (char_length(body) <= 4000),
  reply_to uuid references public.messages (id) on delete set null,
  -- Odkaz na záznam v aplikaci. Kdo k záznamu nemá přístup, po otevření se k němu nedostane.
  link text check (link ~ '^/[a-z]' and char_length(link) <= 200),
  link_title text check (char_length(link_title) between 1 and 160),
  files smallint not null default 0 check (files between 0 and 10),
  created_at timestamptz not null default clock_timestamp(),
  edited_at timestamptz,
  deleted_at timestamptz,
  pinned_at timestamptz,
  pinned_by uuid references auth.users (id) on delete set null,
  search text generated always as (private.name_key(body)) stored,
  check ((link is null) = (link_title is null)),
  check (deleted_at is not null or btrim(body) <> '' or link is not null or files > 0)
);
create index messages_conversation on public.messages (conversation_id, created_at desc);
create index messages_reply on public.messages (reply_to) where reply_to is not null;
create index messages_pinned on public.messages (conversation_id) where pinned_at is not null;

create table public.message_reactions (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  emoji text not null check (emoji in ('👍', '❤️', '😂', '😮', '😢', '🙏')),
  primary key (message_id, user_id)
);

create function private.in_conversation(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conversation_members where conversation_id = p_id and user_id = (select auth.uid()))
$$;
create function private.can_see_message(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.messages m join public.conversation_members c on c.conversation_id = m.conversation_id and c.user_id = (select auth.uid())
    where m.id = p_id and m.deleted_at is null)
$$;

-- ───────────────────────── Účastníci podle členství v domácnosti ─────────────────────────

create function private.join_chats() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; r record;
begin
  insert into public.conversations (household_id, kind) values (new.household_id, 'shared') on conflict do nothing;
  insert into public.conversation_members (conversation_id, user_id)
  select id, new.user_id from public.conversations where household_id = new.household_id and kind = 'shared' on conflict do nothing;
  for r in select user_id from public.household_members where household_id = new.household_id and user_id <> new.user_id loop
    insert into public.conversations (household_id, kind, pair) values (new.household_id, 'direct', array[least(r.user_id, new.user_id), greatest(r.user_id, new.user_id)]) on conflict do nothing;
    select id into v_id from public.conversations where household_id = new.household_id and kind = 'direct' and pair = array[least(r.user_id, new.user_id), greatest(r.user_id, new.user_id)];
    insert into public.conversation_members (conversation_id, user_id) values (v_id, r.user_id), (v_id, new.user_id) on conflict do nothing;
  end loop;
  return null;
end $$;
create trigger join_chats after insert on public.household_members for each row execute function private.join_chats();

-- Po odchodu z domácnosti člen nevidí žádnou její konverzaci. Ostatním historie zůstane.
create function private.leave_chats() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.conversation_members m using public.conversations c
  where c.id = m.conversation_id and c.household_id = old.household_id and m.user_id = old.user_id;
  return null;
end $$;
create trigger leave_chats after delete on public.household_members for each row execute function private.leave_chats();

-- Domácnosti založené před chatem.
insert into public.conversations (household_id, kind) select id, 'shared' from public.households on conflict do nothing;
insert into public.conversations (household_id, kind, pair)
  select a.household_id, 'direct', array[a.user_id, b.user_id] from public.household_members a join public.household_members b on b.household_id = a.household_id and b.user_id > a.user_id on conflict do nothing;
insert into public.conversation_members (conversation_id, user_id)
  select c.id, m.user_id from public.conversations c join public.household_members m on m.household_id = c.household_id where c.kind = 'shared' or m.user_id = any (c.pair) on conflict do nothing;

-- ───────────────────────── Zprávy ─────────────────────────

create function private.check_message() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := clock_timestamp();
    if new.reply_to is not null and not exists (select 1 from public.messages m where m.id = new.reply_to and m.conversation_id = new.conversation_id) then
      raise exception 'Odpovědět jde jen na zprávu ze stejné konverzace.' using errcode = 'P0001';
    end if;
  elsif new.deleted_at is not null and old.deleted_at is null then
    -- Smazaná zpráva po sobě nechá jen informaci, že tu byla.
    new.deleted_at := now(); new.body := ''; new.link := null; new.link_title := null; new.files := 0; new.pinned_at := null; new.pinned_by := null;
  elsif old.deleted_at is not null then
    raise exception 'Smazanou zprávu už nejde upravit.' using errcode = 'P0001';
  elsif new.body <> old.body then
    new.edited_at := now();
  end if;
  return new;
end $$;
create trigger check_message before insert or update on public.messages for each row execute function private.check_message();

create function private.signal_chat(p_conversation uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  for v_user in select user_id from public.conversation_members where conversation_id = p_conversation loop
    perform realtime.send(jsonb_build_object('entity', 'chat'), 'changed', 'user:' || v_user, true);
  end loop;
end $$;

create function private.message_text(p_body text, p_link_title text, p_files integer) returns text
language sql immutable set search_path = '' as $$
  select case when btrim(p_body) <> '' then p_body when p_link_title is not null then p_link_title when p_files > 0 then 'Příloha' else '' end
$$;

create function private.message_sent() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v public.conversations; r record; v_key text := 'chat:' || new.conversation_id;
begin
  if tg_op = 'INSERT' then
    select * into v from public.conversations where id = new.conversation_id;
    -- Vlastní zpráva znamená, že autor konverzaci četl.
    update public.conversation_members set last_read_at = new.created_at where conversation_id = new.conversation_id and user_id = new.author_id;
    for r in select user_id from public.conversation_members where conversation_id = new.conversation_id and user_id is distinct from new.author_id and not muted loop
      -- Za každou konverzaci je v přehledu jen jedno upozornění, vždy s poslední zprávou.
      delete from public.notifications where user_id = r.user_id and key = v_key;
      perform private.notify(r.user_id, 'chat', private.name_of(new.author_id) || case v.kind when 'shared' then ' (společný chat)' when 'group' then ' (' || v.title || ')' else '' end,
        left(private.message_text(new.body, new.link_title, new.files), 160), '/chat/' || new.conversation_id, v_key);
    end loop;
  end if;
  perform private.signal_chat(new.conversation_id);
  return null;
end $$;
create trigger message_sent after insert or update on public.messages for each row execute function private.message_sent();

create function private.reaction_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  select conversation_id into v_id from public.messages where id = coalesce(new.message_id, old.message_id);
  if v_id is not null then perform private.signal_chat(v_id); end if;
  return null;
end $$;
create trigger reaction_changed after insert or update or delete on public.message_reactions for each row execute function private.reaction_changed();

-- ───────────────────────── Přílohy ─────────────────────────

alter table public.files drop constraint files_entity_type_check, drop constraint files_mime_check, drop constraint files_size_check;
alter table public.files
  add constraint files_entity_type_check check (entity_type in ('goal', 'event', 'transaction', 'item', 'repair', 'purchase', 'message', 'conversation')),
  add constraint files_mime_check check (mime ~ '^(image/(jpeg|png|webp)|application/pdf|text/plain|audio/(webm|mp4|mpeg|ogg)|video/(mp4|webm|quicktime))$'),
  add constraint files_size_check check (size between 1 and case when mime like 'video/%' then 52428800 else 15728640 end);
update storage.buckets set file_size_limit = 52428800,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain', 'audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'video/mp4', 'video/webm', 'video/quicktime']
where id = 'files';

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
    when 'message' then private.can_see_message(p_id)
    when 'conversation' then private.in_conversation(p_id)
  end, false);
end $$;
-- Přílohu zprávy oznámí už sama zpráva jejím účastníkům, zbytek domácnosti se o ní nedozví.
create or replace function private.signal_file() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_household uuid := private.household_of(new.owner_id, new.household_id);
begin
  if new.entity_type = 'conversation' then perform private.signal_chat(new.entity_id);
  elsif new.entity_id is not null and new.entity_type <> 'message' and v_household is not null then
    perform realtime.send(jsonb_build_object('entity', 'files'), 'changed', 'household:' || v_household, true);
  end if;
  return null;
end $$;

-- ───────────────────────── Operace volané z aplikace ─────────────────────────

-- Zpráva a její přílohy vzniknou najednou. Soubory už jsou v úložišti ve složce autora.
create function public.send_message(p_conversation uuid, p_body text default '', p_reply uuid default null, p_link text default null, p_link_title text default null, p_files jsonb default '[]') returns uuid
language plpgsql set search_path = '' as $$
declare v_id uuid;
begin
  insert into public.messages (conversation_id, body, reply_to, link, link_title, files)
  values (p_conversation, btrim(coalesce(p_body, '')), p_reply, p_link, p_link_title, jsonb_array_length(p_files)) returning id into v_id;
  insert into public.files (title, path, mime, size, kind, entity_type, entity_id)
  select left(f.title, 120), f.path, f.mime, f.size, case when f.mime like 'image/%' then 'photo' else 'other' end, 'message', v_id
  from jsonb_to_recordset(p_files) f (title text, path text, mime text, size integer);
  return v_id;
end $$;

create function public.pin_message(p_id uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_see_message(p_id) then raise exception 'Zpráva nebyla nalezena.' using errcode = 'P0001'; end if;
  update public.messages set pinned_at = case when p_on then now() end, pinned_by = case when p_on then (select auth.uid()) end where id = p_id;
end $$;

-- Přečteno do teď. Zároveň zmizí upozornění na tuhle konverzaci.
create function public.read_conversation(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  update public.conversation_members m set last_read_at = clock_timestamp()
  where m.conversation_id = p_id and m.user_id = v_me
    and exists (select 1 from public.messages x where x.conversation_id = p_id and x.created_at > m.last_read_at);
  if found then perform private.signal_chat(p_id); end if;
  update public.notifications set read_at = now() where user_id = v_me and key = 'chat:' || p_id and read_at is null;
end $$;

create function private.group_members(p_household uuid, p_members uuid[]) returns uuid[]
language plpgsql stable security definer set search_path = '' as $$
declare v_all uuid[];
begin
  select array_agg(distinct x) into v_all from unnest(p_members || (select auth.uid())) x where x is not null;
  if exists (select 1 from unnest(v_all) x where not exists (select 1 from public.household_members m where m.household_id = p_household and m.user_id = x)) then
    raise exception 'Do skupiny jde přidat jen členy domácnosti.' using errcode = 'P0001';
  end if;
  if cardinality(v_all) < 2 then raise exception 'Vyber aspoň jednoho dalšího člena.' using errcode = 'P0001'; end if;
  return v_all;
end $$;

create function public.create_group(p_title text, p_members uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_household uuid := private.my_household(); v_members uuid[]; v_id uuid;
begin
  if v_household is null then raise exception 'Nejdřív založ domácnost.' using errcode = 'P0001'; end if;
  if btrim(coalesce(p_title, '')) = '' then raise exception 'Zadej název skupiny.' using errcode = 'P0001'; end if;
  v_members := private.group_members(v_household, p_members);
  insert into public.conversations (household_id, kind, title, created_by) values (v_household, 'group', btrim(p_title), (select auth.uid())) returning id into v_id;
  insert into public.conversation_members (conversation_id, user_id) select v_id, x from unnest(v_members) x;
  perform private.signal_chat(v_id);
  return v_id;
end $$;

-- Skupinu spravuje její zakladatel. Když ve skupině už není, kdokoli z účastníků.
create function private.can_manage_group(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.in_conversation(p_id) and exists (select 1 from public.conversations c where c.id = p_id and c.kind = 'group'
    and (c.created_by = (select auth.uid()) or not exists (select 1 from public.conversation_members m where m.conversation_id = p_id and m.user_id = c.created_by)))
$$;
create function public.update_group(p_id uuid, p_title text, p_members uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v_members uuid[];
begin
  if not private.can_manage_group(p_id) then raise exception 'Skupinu může upravit jen její zakladatel.' using errcode = '42501'; end if;
  if btrim(coalesce(p_title, '')) = '' then raise exception 'Zadej název skupiny.' using errcode = 'P0001'; end if;
  v_members := private.group_members((select household_id from public.conversations where id = p_id), p_members);
  -- Signál před změnou dostanou i ti, kdo skupinu opouštějí.
  perform private.signal_chat(p_id);
  update public.conversations set title = btrim(p_title) where id = p_id;
  delete from public.conversation_members where conversation_id = p_id and user_id <> all (v_members);
  insert into public.conversation_members (conversation_id, user_id) select p_id, x from unnest(v_members) x on conflict do nothing;
  perform private.signal_chat(p_id);
end $$;
create function public.leave_group(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.conversations where id = p_id and kind = 'group') then raise exception 'Odejít jde jen ze skupiny.' using errcode = 'P0001'; end if;
  perform private.signal_chat(p_id);
  delete from public.conversation_members where conversation_id = p_id and user_id = (select auth.uid());
  -- Skupina bez účastníků by nikomu nebyla vidět.
  delete from public.conversations c where c.id = p_id and not exists (select 1 from public.conversation_members m where m.conversation_id = p_id);
end $$;

-- Seznam konverzací: poslední zpráva, počet nepřečtených a kdo je účastník.
create function public.chat_overview() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x.last_at desc nulls last, x.kind = 'shared' desc, x.created_at), '[]') from (
    select c.id, c.kind, c.title, c.created_by, c.created_at, me.muted, me.last_read_at, private.can_manage_group(c.id) as manage,
      (select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'last_read_at', m.last_read_at) order by m.joined_at, m.user_id) from public.conversation_members m where m.conversation_id = c.id) as members,
      l.created_at as last_at, l.author_id as last_author, l.deleted_at is not null as last_deleted, private.message_text(left(l.body, 200), l.link_title, l.files) as last_text,
      (select count(*) from public.messages u where u.conversation_id = c.id and u.created_at > me.last_read_at and u.author_id is distinct from me.user_id and u.deleted_at is null) as unread,
      (select f.path from public.files f where f.entity_type = 'conversation' and f.entity_id = c.id and f.deleted_at is null order by f.created_at desc limit 1) as photo
    from public.conversation_members me join public.conversations c on c.id = me.conversation_id
    left join lateral (select * from public.messages m where m.conversation_id = c.id order by m.created_at desc limit 1) l on true
    where me.user_id = (select auth.uid())) x
$$;

-- Záznamy, na které jde ve zprávě odkázat. Vrací jen to, co smí hledající sám vidět.
create function public.find_records(p_query text default '') returns table (type text, id uuid, title text, link text, day date, amount bigint)
language sql stable set search_path = '' as $$
  with q as (select '%' || replace(replace(replace(private.name_key(coalesce(p_query, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%' as mask),
  hits as (
    select 'transaction' as type, t.id, t.title, '/finance/zaznam/' || t.id as link, t.day, t.amount, t.created_at from public.transactions t where t.status <> 'cancelled' and t.type <> 'contribution'
    union all select 'recurring', r.id, r.title, '/finance/pravidelne/' || r.id, null, r.amount, r.created_at from public.recurring_payments r where r.status <> 'ended'
    union all select 'event', e.id, e.title, '/kalendar/' || e.id, e.starts_on, e.amount, e.created_at from public.events e where not e.cancelled
    union all select 'goal', g.id, g.title, '/cile/' || g.id, null, null, g.created_at from public.goals g
    union all select 'purchase', p.id, p.title, '/evidence/nakup/' || p.id, p.bought_on, p.total, p.created_at from public.purchases p where p.status = 'done'
    union all select 'item', i.id, i.title, '/evidence/majetek/' || i.id, null, null, i.created_at from public.items i
    union all select 'repair', r.id, r.title, '/evidence/opravy/' || r.id, r.planned_on, r.cost, r.created_at from public.repairs r
    union all select 'document', f.id, f.title, '/evidence/dokumenty/' || f.id, null, null, f.created_at from public.files f where f.entity_id is null and f.deleted_at is null)
  select h.type, h.id, h.title, h.link, h.day, h.amount from hits h, q where private.name_key(h.title) like q.mask order by h.created_at desc limit 25
$$;

-- ───────────────────────── Oprávnění a RLS ─────────────────────────

revoke all on public.conversations, public.conversation_members, public.messages, public.message_reactions from anon, authenticated;
grant select on public.conversations, public.conversation_members, public.messages, public.message_reactions to authenticated;
grant update (muted) on public.conversation_members to authenticated;
grant insert (conversation_id, body, reply_to, link, link_title, files), update (body, deleted_at) on public.messages to authenticated;
grant insert (message_id, emoji), update (message_id, emoji), delete on public.message_reactions to authenticated;

alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.message_reactions enable row level security;
create policy "konverzaci vidí účastníci" on public.conversations for select to authenticated using ((select private.in_conversation(id)));
create policy "účastníky vidí účastníci" on public.conversation_members for select to authenticated using ((select private.in_conversation(conversation_id)));
create policy "ztlumí si každý sám" on public.conversation_members for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "zprávy čtou účastníci" on public.messages for select to authenticated using ((select private.in_conversation(conversation_id)));
create policy "píše účastník za sebe" on public.messages for insert to authenticated with check (author_id = (select auth.uid()) and (select private.in_conversation(conversation_id)));
create policy "zprávu mění autor" on public.messages for update to authenticated
  using (author_id = (select auth.uid()) and (select private.in_conversation(conversation_id))) with check (author_id = (select auth.uid()));
create policy "reakce vidí účastníci" on public.message_reactions for select to authenticated using ((select private.can_see_message(message_id)));
create policy "reaguje účastník za sebe" on public.message_reactions for insert to authenticated with check (user_id = (select auth.uid()) and (select private.can_see_message(message_id)));
create policy "svou reakci změní" on public.message_reactions for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and (select private.can_see_message(message_id)));
create policy "svou reakci zruší" on public.message_reactions for delete to authenticated using (user_id = (select auth.uid()));

-- „Píše…“ se posílá přímo mezi zařízeními v soukromém kanálu konverzace, do databáze se neukládá.
create function private.chat_topic() returns uuid
language sql stable set search_path = '' as $$
  select case when (select realtime.topic()) ~ '^chat:[0-9a-f-]{36}$' then substr((select realtime.topic()), 6)::uuid end
$$;
create policy "psaní vidí účastníci" on realtime.messages for select to authenticated using ((select private.in_conversation((select private.chat_topic()))));
create policy "psaní hlásí účastníci" on realtime.messages for insert to authenticated with check (extension = 'broadcast' and (select private.in_conversation((select private.chat_topic()))));

revoke all on function public.send_message, public.pin_message, public.read_conversation, public.create_group, public.update_group, public.leave_group, public.chat_overview, public.find_records from public, anon;
grant execute on function public.send_message, public.pin_message, public.read_conversation, public.create_group, public.update_group, public.leave_group, public.chat_overview, public.find_records to authenticated;
revoke all on function private.in_conversation, private.can_see_message, private.join_chats, private.leave_chats, private.check_message, private.signal_chat, private.message_text, private.message_sent,
  private.reaction_changed, private.group_members, private.can_manage_group, private.chat_topic from public;
grant execute on function private.in_conversation, private.can_see_message, private.can_manage_group, private.message_text, private.chat_topic to authenticated;
