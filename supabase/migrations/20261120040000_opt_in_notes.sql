-- Notes on topics are opt-in: whoever posts a topic chooses whether people can send
-- them notes about it ("Allow notes" when posting). Topics posted before this keep notes
-- on; new topics start with notes off unless the author turns them on.

alter table public.topics add column if not exists allow_notes boolean not null default true;
alter table public.topics alter column allow_notes set default false;

create or replace function public.send_topic_note(p_topic uuid, p_body text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  owner uuid;
  notes_on boolean;
  new_id uuid;
begin
  if me is null then raise exception 'Sign in to send a note.'; end if;
  select t.user_id, t.allow_notes into owner, notes_on from public.topics t where t.id = p_topic and not t.hidden;
  if owner is null then raise exception 'This topic isn’t available any more.'; end if;
  if not notes_on then raise exception 'They turned off notes for this topic.'; end if;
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

-- The feed says whether a topic takes notes (new column, so drop and recreate).
drop function if exists public.get_topic_feed(text, uuid);

create or replace function public.get_topic_feed(q text default null, only_user uuid default null)
returns table (
  id uuid,
  body text,
  tags text[],
  created_at timestamptz,
  user_id uuid,
  username text,
  avatar_path text,
  city text,
  languages text[],
  like_count bigint,
  comment_count bigint,
  liked_by_me boolean,
  last_comment_username text,
  last_comment_body text,
  style text,
  mood text,
  allow_notes boolean
)
language sql stable security definer set search_path = public as $$
  with needle as (
    select nullif(lower(trim(both '#' from trim(coalesce(q, '')))), '') as n
  )
  select
    t.id, t.body, t.tags, t.created_at, t.user_id, p.username, p.avatar_path,
    case when v.full then p.city end,
    p.languages,
    (select count(*) from topic_likes l where l.topic_id = t.id) as like_count,
    (select count(*) from topic_comments c
      where c.topic_id = t.id and not public.is_blocked_between(auth.uid(), c.user_id)) as comment_count,
    exists (select 1 from topic_likes l where l.topic_id = t.id and l.user_id = auth.uid()) as liked_by_me,
    lc.username as last_comment_username,
    lc.body as last_comment_body,
    t.style,
    t.mood,
    t.allow_notes
  from topics t
  join profiles p on p.id = t.user_id
  cross join needle
  cross join lateral (select public.can_see_full_profile(t.user_id) as full) v
  left join lateral (
    select cp.username, c.body
    from topic_comments c join profiles cp on cp.id = c.user_id
    where c.topic_id = t.id and not public.is_blocked_between(auth.uid(), c.user_id)
    order by c.created_at desc
    limit 1
  ) lc on true
  where auth.uid() is not null
    and (not t.hidden or t.user_id = auth.uid())
    and not public.is_blocked_between(auth.uid(), t.user_id)
    and (only_user is null or t.user_id = only_user)
    and (
      needle.n is null
      or lower(t.body) like '%' || needle.n || '%'
      or lower(p.username) like '%' || needle.n || '%'
      or exists (select 1 from unnest(t.tags) tg where lower(tg) like needle.n || '%')
      or exists (select 1 from unnest(p.languages) lg where lower(lg) like needle.n || '%')
    )
  order by t.created_at desc
  limit 100;
$$;

grant execute on function public.send_topic_note(uuid, text) to authenticated;
grant execute on function public.get_topic_feed(text, uuid) to authenticated;
