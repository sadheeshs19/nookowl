-- Voice rooms, part 2 (version 1.2). Run after 20261106010000_rooms.sql.
--
-- * Who can join: anyone, women only, or invite only (invite only is Nooks Plus).
-- * Free hosts: rooms run up to 30 minutes with up to 50 listeners.
--   Nooks Plus hosts: no time limit, up to 200 listeners.
-- * Accounts less than a day old can listen and speak but can't host.
-- * Room chat: short text messages inside a room. No links or phone numbers, the word
--   filter applies, the host can delete messages and turn on slow mode, three reports
--   hide a message, and every message is deleted when the room ends.
--
-- Safe to run more than once.

-- ---------------------------------------------------------------------------
-- Rooms: new columns
-- ---------------------------------------------------------------------------
alter table public.rooms add column if not exists who_can_join text not null default 'anyone';
do $$ begin
  alter table public.rooms add constraint rooms_who_can_join_check check (who_can_join in ('anyone', 'women', 'invite'));
exception when duplicate_object then null; end $$;
alter table public.rooms add column if not exists ends_at timestamptz;
alter table public.rooms add column if not exists slow_mode_seconds int not null default 0;
do $$ begin
  alter table public.rooms add constraint rooms_slow_mode_check check (slow_mode_seconds between 0 and 120);
exception when duplicate_object then null; end $$;
update public.rooms set who_can_join = 'invite' where is_private and who_can_join <> 'invite';

grant select (id, host_id, title, tag, language, is_private, status, max_speakers, max_listeners, created_at, ended_at,
              who_can_join, ends_at, slow_mode_seconds)
  on public.rooms to authenticated;

-- Women-only rooms are only seen by women (and the host, and moderators).
create or replace function public.can_see_room(r public.rooms, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select r.who_can_join <> 'women'
      or r.host_id = p_user
      or public.is_admin()
      or exists (select 1 from profiles p where p.id = p_user and p.gender = 'woman');
$$;

drop policy if exists "see rooms" on public.rooms;
create policy "see rooms" on public.rooms for select to authenticated
  using ((not is_private and status = 'live' and public.can_see_room(rooms)) or public.is_room_member(id) or host_id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------------------
-- Ending rooms: the host left, the app died, or a free room ran out of time
-- ---------------------------------------------------------------------------
create or replace function public.end_abandoned_rooms()
returns void language sql security definer set search_path = public as $$
  update rooms r set status = 'ended', ended_at = now()
  where r.status = 'live'
    and ((r.ends_at is not null and r.ends_at <= now())
      or not exists (
        select 1 from room_members m
        where m.room_id = r.id and m.user_id = r.host_id and m.left_at is null
          and m.last_seen > now() - interval '2 minutes'));
$$;

create or replace function public.room_guard_live(p_room uuid)
returns public.rooms language plpgsql security definer set search_path = public as $$
declare r public.rooms;
begin
  select * into r from rooms where id = p_room;
  if not found then raise exception 'This room doesn’t exist.' using errcode = 'P0001'; end if;
  if r.status = 'live' and r.ends_at is not null and r.ends_at <= now() then
    update rooms set status = 'ended', ended_at = now() where id = p_room;
    r.status := 'ended';
  end if;
  if r.status <> 'live' then raise exception 'This room has ended.' using errcode = 'P0001'; end if;
  return r;
end $$;

create or replace function public.room_heartbeat(p_room uuid)
returns text language plpgsql security definer set search_path = public as $$
declare r public.rooms; v_role text;
begin
  select * into r from rooms where id = p_room;
  if not found or r.status <> 'live' then return 'ended'; end if;
  if r.ends_at is not null and r.ends_at <= now() then
    update rooms set status = 'ended', ended_at = now() where id = p_room;
    return 'ended';
  end if;
  update room_members set last_seen = now() where room_id = p_room and user_id = auth.uid() and left_at is null
  returning room_members.role into v_role;
  return coalesce(v_role, 'left');
end $$;

-- ---------------------------------------------------------------------------
-- Starting and joining
-- ---------------------------------------------------------------------------
drop function if exists public.create_room(text, text, text, boolean);
create or replace function public.create_room(p_title text, p_tag text default null, p_language text default null, p_who text default 'anyone')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  prof public.profiles;
  plus boolean;
  rid uuid;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if public.is_banned(me) then raise exception 'Your account has been suspended for breaking the Terms of Use.' using errcode = 'P0001'; end if;
  select * into prof from profiles where id = me;
  if p_who not in ('anyone', 'women', 'invite') then raise exception 'Choose who can join.' using errcode = 'P0001'; end if;
  if prof.created_at > now() - interval '1 day' and not public.is_admin() then
    raise exception 'New accounts can listen and speak in rooms. You can start your own room after your first day.' using errcode = 'P0001';
  end if;
  plus := public.has_owl_plus(me);
  if p_who = 'invite' and not plus then
    raise exception 'Invite-only rooms are part of Nooks Plus.' using errcode = 'P0001';
  end if;
  if p_who = 'women' and coalesce(prof.gender, '') <> 'woman' then
    raise exception 'Only women can start a women-only room. You can set your gender in Settings.' using errcode = 'P0001';
  end if;

  -- One live room per host: close any old one first.
  update rooms set status = 'ended', ended_at = now() where host_id = me and status = 'live';
  insert into rooms (host_id, title, tag, language, is_private, who_can_join, invite_code, max_listeners, ends_at)
  values (me, trim(p_title), nullif(lower(trim(both '#' from trim(coalesce(p_tag, '')))), ''),
          nullif(trim(coalesce(p_language, '')), ''), p_who = 'invite', p_who,
          case when p_who = 'invite' then upper(substr(md5(gen_random_uuid()::text), 1, 6)) end,
          case when plus then 200 else 50 end,
          case when plus then null else now() + interval '30 minutes' end)
  returning id into rid;
  insert into room_members (room_id, user_id, role) values (rid, me, 'host');
  return rid;
end $$;

create or replace function public.join_room(p_room uuid, p_invite_code text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  r public.rooms;
  existing public.room_members;
  listeners int;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  r := public.room_guard_live(p_room);
  if public.is_banned(me) then raise exception 'Your account has been suspended for breaking the Terms of Use.' using errcode = 'P0001'; end if;
  if exists (select 1 from room_bans where room_id = p_room and user_id = me) then
    raise exception 'The host removed you from this room.' using errcode = 'P0001';
  end if;
  if public.is_blocked_between(me, r.host_id) then
    raise exception 'You can’t join this room.' using errcode = 'P0001';
  end if;

  select * into existing from room_members where room_id = p_room and user_id = me;
  if found then
    -- Coming back (e.g. after the app was closed): keep the role they had.
    update room_members set left_at = null, last_seen = now(), hand_raised = false
    where room_id = p_room and user_id = me;
    return existing.role;
  end if;

  if not public.can_see_room(r, me) then
    raise exception 'This room is for women only.' using errcode = 'P0001';
  end if;
  if r.is_private and coalesce(upper(trim(p_invite_code)), '') <> coalesce(r.invite_code, '#') then
    raise exception 'This room is invite only. Ask the host for the code.' using errcode = 'P0001';
  end if;
  select count(*) into listeners from room_members m
  where m.room_id = p_room and public.room_member_present(m);
  if listeners >= r.max_listeners + r.max_speakers then
    raise exception 'This room is full right now.' using errcode = 'P0001';
  end if;
  insert into room_members (room_id, user_id, role) values (p_room, me, 'listener');
  return 'listener';
end $$;

-- ---------------------------------------------------------------------------
-- The list: rooms you're in, then rooms started by people you chat with, then the busiest
-- ---------------------------------------------------------------------------
drop function if exists public.list_live_rooms();
create or replace function public.list_live_rooms()
returns table (
  id uuid, title text, tag text, language text, is_private boolean, who_can_join text, created_at timestamptz,
  ends_at timestamptz, host_id uuid, host_username text, host_avatar text,
  speaker_count bigint, listener_count bigint, i_am_in boolean, host_is_friend boolean,
  speaker_avatars text[]
)
language plpgsql security definer set search_path = public as $$
begin
  perform public.end_abandoned_rooms();
  return query
  with live as (
    select r.*,
           exists (select 1 from conversations c
                   where c.status = 'active'
                     and least(c.user_a, c.user_b) = least(auth.uid(), r.host_id)
                     and greatest(c.user_a, c.user_b) = greatest(auth.uid(), r.host_id)) as friend,
           (select count(*) from room_members m where m.room_id = r.id and public.room_member_present(m)) as here
    from rooms r
    where r.status = 'live'
  )
  select r.id, r.title, r.tag, r.language, r.is_private, r.who_can_join, r.created_at, r.ends_at,
         r.host_id, hp.username, hp.avatar_path,
         (select count(*) from room_members m where m.room_id = r.id and m.role in ('host', 'speaker') and public.room_member_present(m)),
         (select count(*) from room_members m where m.room_id = r.id and m.role = 'listener' and public.room_member_present(m)),
         public.is_room_member(r.id),
         r.friend,
         array(select p.avatar_path from room_members m join profiles p on p.id = m.user_id
               where m.room_id = r.id and m.role in ('host', 'speaker') and public.room_member_present(m)
               order by (m.role = 'host') desc, m.joined_at limit 3)
  from live r join profiles hp on hp.id = r.host_id
  where not hp.banned
    and not public.is_blocked_between(auth.uid(), r.host_id)
    and (not r.is_private or public.is_room_member(r.id) or r.host_id = auth.uid())
    and public.can_see_room((select x from rooms x where x.id = r.id))
  order by public.is_room_member(r.id) desc, r.friend desc, r.here desc, r.created_at desc
  limit 100;
end $$;

-- ---------------------------------------------------------------------------
-- Room chat
-- ---------------------------------------------------------------------------
create table if not exists public.room_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 300),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists room_messages_room_idx on public.room_messages (room_id, created_at desc);
create index if not exists room_messages_user_idx on public.room_messages (room_id, user_id, created_at desc);

create table if not exists public.room_message_reports (
  message_id uuid not null references public.room_messages (id) on delete cascade,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (message_id, reporter_id)
);

alter table public.room_messages enable row level security;
alter table public.room_message_reports enable row level security;

-- Members see the room's messages; writing only goes through the functions below.
drop policy if exists "see room messages" on public.room_messages;
create policy "see room messages" on public.room_messages for select to authenticated
  using ((public.is_room_member(room_id) and not hidden and not public.is_blocked_between(auth.uid(), user_id)) or public.is_admin());

-- No links, web addresses, emails or phone numbers in room chat (spam and scams).
create or replace function public.room_text_has_contact(t text)
returns boolean language sql immutable as $$
  select t ~* '(https?://|www\.|[a-z0-9-]+\.(com|net|org|in|io|me|co|app|link|ly|gg|xyz|info|site|online)\b|@[a-z0-9-]+\.[a-z]|t\.me/|wa\.me/)'
      or regexp_replace(t, '[^0-9]', '', 'g') ~ '[0-9]{8,}';
$$;

create or replace function public.send_room_message(p_room uuid, p_body text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  r public.rooms;
  b text := trim(coalesce(p_body, ''));
  last_at timestamptz;
  mid uuid;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  r := public.room_guard_live(p_room);
  if public.is_banned(me) then raise exception 'Your account has been suspended for breaking the Terms of Use.' using errcode = 'P0001'; end if;
  if not exists (select 1 from room_members m where m.room_id = p_room and m.user_id = me and m.left_at is null) then
    raise exception 'Join the room first.' using errcode = 'P0001';
  end if;
  if char_length(b) = 0 then raise exception 'Write a message first.' using errcode = 'P0001'; end if;
  if char_length(b) > 300 then raise exception 'Keep it under 300 letters.' using errcode = 'P0001'; end if;
  if public.has_banned_word(b) then
    raise exception 'That includes words that aren’t allowed on Nooks Owl. Please keep it kind.' using errcode = 'P0001';
  end if;
  if public.room_text_has_contact(b) then
    raise exception 'Links and phone numbers aren’t allowed in room chat.' using errcode = 'P0001';
  end if;

  select max(created_at) into last_at from room_messages where room_id = p_room and user_id = me;
  if last_at is not null and me <> r.host_id then
    if last_at > now() - make_interval(secs => greatest(r.slow_mode_seconds, 2)) then
      if r.slow_mode_seconds > 0 then
        raise exception 'Slow mode is on: one message every % seconds.', r.slow_mode_seconds using errcode = 'P0001';
      end if;
      raise exception 'You’re sending messages too fast.' using errcode = 'P0001';
    end if;
  end if;

  insert into room_messages (room_id, user_id, body) values (p_room, me, b) returning id into mid;
  return mid;
end $$;

create or replace function public.get_room_messages(p_room uuid)
returns table (id uuid, user_id uuid, username text, avatar_path text, body text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_room_member(p_room) and not public.is_admin() then
    raise exception 'Join the room first.' using errcode = 'P0001';
  end if;
  return query
  select * from (
    select m.id, m.user_id, p.username, p.avatar_path, m.body, m.created_at
    from room_messages m join profiles p on p.id = m.user_id
    where m.room_id = p_room and not m.hidden
      and not public.is_blocked_between(auth.uid(), m.user_id)
    order by m.created_at desc
    limit 100
  ) latest order by latest.created_at;
end $$;

-- Host, moderators or the writer can delete a message.
create or replace function public.delete_room_message(p_message uuid)
returns void language plpgsql security definer set search_path = public as $$
declare m public.room_messages; host uuid;
begin
  select * into m from room_messages where id = p_message;
  if not found then return; end if;
  select host_id into host from rooms where id = m.room_id;
  if m.user_id <> auth.uid() and host <> auth.uid() and not public.is_admin() then
    raise exception 'Only the host can delete other people’s messages.' using errcode = 'P0001';
  end if;
  update room_messages set hidden = true where id = p_message;
end $$;

-- Report a message. It goes to the moderators; three reports hide it until they look.
create or replace function public.report_room_message(p_message uuid)
returns void language plpgsql security definer set search_path = public as $$
declare m public.room_messages; n int;
begin
  select * into m from room_messages where id = p_message;
  if not found then return; end if;
  if not public.is_room_member(m.room_id) then raise exception 'Join the room first.' using errcode = 'P0001'; end if;
  if m.user_id = auth.uid() then return; end if;
  insert into room_message_reports (message_id, reporter_id) values (p_message, auth.uid()) on conflict do nothing;
  if not found then return; end if;
  insert into reports (reporter_id, target_user_id, room_id, reason)
  values (auth.uid(), m.user_id, m.room_id, left('Room chat message: ' || m.body, 500));
  select count(*) into n from room_message_reports where message_id = p_message;
  if n >= 3 then update room_messages set hidden = true where id = p_message; end if;
end $$;

-- Host: slow mode (0 turns it off).
create or replace function public.room_set_slow_mode(p_room uuid, p_seconds int)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.room_require_host(p_room);
  update rooms set slow_mode_seconds = least(greatest(coalesce(p_seconds, 0), 0), 120) where id = p_room;
end $$;

-- Room chat goes when the room ends. Nothing is kept (reports keep their own copy of a reported message).
create or replace function public.clear_room_messages()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'ended' and old.status <> 'ended' then
    delete from room_messages where room_id = new.id;
  end if;
  return new;
end $$;

drop trigger if exists rooms_clear_messages on public.rooms;
create trigger rooms_clear_messages after update of status on public.rooms
for each row execute function public.clear_room_messages();

-- Clean up chat from rooms that ended before this migration.
delete from public.room_messages m using public.rooms r where r.id = m.room_id and r.status = 'ended';

revoke all on function public.room_text_has_contact(text) from public, anon;
revoke all on function public.can_see_room(public.rooms, uuid) from public, anon;
grant execute on function public.can_see_room(public.rooms, uuid) to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.room_messages;
exception when duplicate_object then null; end $$;
