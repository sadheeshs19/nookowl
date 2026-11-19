-- Notes on topics: a short private note someone sends to a topic's author. It shows up
-- in the author's Inbox under Notes, and they can reply, which opens a normal chat.
-- Notes are written only through send_topic_note(), which checks blocks and limits spam.

create table if not exists public.topic_notes (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.topics (id) on delete cascade,
  from_id uuid not null references public.profiles (id) on delete cascade,
  to_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 200),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  check (from_id <> to_id)
);
create index if not exists topic_notes_to_idx on public.topic_notes (to_id, created_at desc);
create index if not exists topic_notes_from_idx on public.topic_notes (from_id, created_at desc);

alter table public.topic_notes enable row level security;
drop policy if exists "see own topic notes" on public.topic_notes;
create policy "see own topic notes" on public.topic_notes for select to authenticated
  using (to_id = auth.uid() or from_id = auth.uid());
drop policy if exists "delete notes sent to me" on public.topic_notes;
create policy "delete notes sent to me" on public.topic_notes for delete to authenticated
  using (to_id = auth.uid());

-- Send a note to the author of a topic.
create or replace function public.send_topic_note(p_topic uuid, p_body text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  owner uuid;
  new_id uuid;
begin
  if me is null then raise exception 'Sign in to send a note.'; end if;
  select t.user_id into owner from public.topics t where t.id = p_topic and not t.hidden;
  if owner is null then raise exception 'This topic isn’t available any more.'; end if;
  if owner = me then raise exception 'You can’t send a note to your own topic.'; end if;
  if public.is_blocked_between(me, owner) then raise exception 'You can’t send a note to this person.'; end if;
  if char_length(btrim(coalesce(p_body, ''))) = 0 then raise exception 'Write a note first.'; end if;
  -- Spam limits: 3 notes per topic, 30 notes a day.
  if (select count(*) from public.topic_notes n where n.from_id = me and n.topic_id = p_topic) >= 3 then
    raise exception 'You’ve already sent a few notes on this topic. Wait for a reply.';
  end if;
  if (select count(*) from public.topic_notes n where n.from_id = me and n.created_at > now() - interval '1 day') >= 30 then
    raise exception 'You’ve sent a lot of notes today. Try again tomorrow.';
  end if;
  insert into public.topic_notes (topic_id, from_id, to_id, body)
  values (p_topic, me, owner, left(btrim(p_body), 200))
  returning id into new_id;
  return new_id;
end $$;

-- Notes sent to me, newest first, with who sent them and which topic.
create or replace function public.list_topic_notes()
returns table (
  id uuid, body text, created_at timestamptz, read_at timestamptz,
  from_id uuid, username text, avatar_path text,
  topic_id uuid, topic_body text
)
language sql stable security definer set search_path = public as $$
  select n.id, n.body, n.created_at, n.read_at,
         n.from_id, p.username, p.avatar_path,
         n.topic_id, t.body
  from public.topic_notes n
  join public.profiles p on p.id = n.from_id
  join public.topics t on t.id = n.topic_id
  where n.to_id = auth.uid()
    and not public.is_blocked_between(n.to_id, n.from_id)
  order by n.created_at desc
  limit 100;
$$;

-- How many notes I haven't seen yet (part of the Inbox badge).
create or replace function public.unread_topic_note_count()
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.topic_notes n
  where n.to_id = auth.uid() and n.read_at is null
    and not public.is_blocked_between(n.to_id, n.from_id);
$$;

-- Opening the Notes tab marks them all as seen.
create or replace function public.mark_topic_notes_read()
returns void language sql security definer set search_path = public as $$
  update public.topic_notes set read_at = now()
  where to_id = auth.uid() and read_at is null;
$$;

grant execute on function public.send_topic_note(uuid, text) to authenticated;
grant execute on function public.list_topic_notes() to authenticated;
grant execute on function public.unread_topic_note_count() to authenticated;
grant execute on function public.mark_topic_notes_read() to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.topic_notes;
exception when duplicate_object then null; end $$;
