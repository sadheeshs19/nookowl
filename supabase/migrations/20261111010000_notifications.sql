-- Notifications for the Alerts tab: likes and comments on your topics, call requests
-- people accepted, and calls you missed. Rows are written by the triggers below, never
-- by the app, and each person can only see and mark their own.

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,   -- who sees it
  actor_id uuid not null references public.profiles (id) on delete cascade,  -- who did it
  kind text not null check (kind in ('like', 'comment', 'request_accepted', 'missed_call')),
  topic_id uuid references public.topics (id) on delete cascade,
  comment_id uuid references public.topic_comments (id) on delete cascade,
  preview text,  -- short comment text, so the list doesn't need another lookup
  created_at timestamptz not null default now(),
  read_at timestamptz,
  check (user_id <> actor_id)
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
create index if not exists notifications_unread_idx on public.notifications (user_id) where read_at is null;

alter table public.notifications enable row level security;
drop policy if exists "see own notifications" on public.notifications;
create policy "see own notifications" on public.notifications for select to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Triggers that write notifications
-- ---------------------------------------------------------------------------

-- Someone liked my topic. (Unliking removes it again.)
create or replace function public.notify_on_like()
returns trigger language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  if tg_op = 'DELETE' then
    delete from public.notifications n
    where n.kind = 'like' and n.topic_id = old.topic_id and n.actor_id = old.user_id;
    return old;
  end if;
  select t.user_id into owner from public.topics t where t.id = new.topic_id;
  if owner is not null and owner <> new.user_id then
    insert into public.notifications (user_id, actor_id, kind, topic_id)
    values (owner, new.user_id, 'like', new.topic_id);
  end if;
  return new;
end $$;
drop trigger if exists topic_likes_notify on public.topic_likes;
create trigger topic_likes_notify after insert or delete on public.topic_likes
for each row execute function public.notify_on_like();

-- Someone commented on my topic.
create or replace function public.notify_on_comment()
returns trigger language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  select t.user_id into owner from public.topics t where t.id = new.topic_id;
  if owner is not null and owner <> new.user_id then
    insert into public.notifications (user_id, actor_id, kind, topic_id, comment_id, preview)
    values (owner, new.user_id, 'comment', new.topic_id, new.id, left(new.body, 80));
  end if;
  return new;
end $$;
drop trigger if exists topic_comments_notify on public.topic_comments;
create trigger topic_comments_notify after insert on public.topic_comments
for each row execute function public.notify_on_comment();

-- Someone accepted the call request I sent them.
create or replace function public.notify_on_request_accepted()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'accepted' and old.status is distinct from 'accepted' then
    insert into public.notifications (user_id, actor_id, kind)
    values (new.from_id, new.to_id, 'request_accepted');
  end if;
  return new;
end $$;
drop trigger if exists call_requests_notify on public.call_requests;
create trigger call_requests_notify after update of status on public.call_requests
for each row execute function public.notify_on_request_accepted();

-- Someone called me and I didn't pick up.
create or replace function public.notify_on_missed_call()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'missed' and old.status is distinct from 'missed' then
    insert into public.notifications (user_id, actor_id, kind)
    values (new.callee_id, new.caller_id, 'missed_call');
  end if;
  return new;
end $$;
drop trigger if exists calls_notify_missed on public.calls;
create trigger calls_notify_missed after update of status on public.calls
for each row execute function public.notify_on_missed_call();

-- ---------------------------------------------------------------------------
-- Reading them
-- ---------------------------------------------------------------------------

-- My notifications, newest first, with who did it and which topic. Hides people
-- I've blocked (or who blocked me) and topics that moderators hid.
create or replace function public.list_notifications()
returns table (
  id uuid, kind text, created_at timestamptz, read_at timestamptz,
  actor_id uuid, username text, avatar_path text,
  topic_id uuid, topic_body text, preview text
)
language sql stable security definer set search_path = public as $$
  select n.id, n.kind, n.created_at, n.read_at,
         n.actor_id, p.username, p.avatar_path,
         n.topic_id, t.body, n.preview
  from public.notifications n
  join public.profiles p on p.id = n.actor_id
  left join public.topics t on t.id = n.topic_id
  where n.user_id = auth.uid()
    and not public.is_blocked_between(n.user_id, n.actor_id)
    and (n.topic_id is null or (t.id is not null and not t.hidden))
  order by n.created_at desc
  limit 100;
$$;

-- How many I haven't seen yet (the badge on the Alerts tab).
create or replace function public.unread_notification_count()
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.notifications n
  where n.user_id = auth.uid() and n.read_at is null
    and not public.is_blocked_between(n.user_id, n.actor_id);
$$;

-- Opening the Alerts tab marks everything as seen.
create or replace function public.mark_notifications_read()
returns void language sql security definer set search_path = public as $$
  update public.notifications set read_at = now()
  where user_id = auth.uid() and read_at is null;
$$;

grant execute on function public.list_notifications() to authenticated;
grant execute on function public.unread_notification_count() to authenticated;
grant execute on function public.mark_notifications_read() to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null; end $$;
