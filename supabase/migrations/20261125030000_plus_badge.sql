-- Nooks Plus members get the yellow "+" on their profile photo, so the feed, People cards and
-- profiles now say whether each person is a member (is_plus).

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
  allow_notes boolean,
  open_to_calls boolean,
  is_plus boolean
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
    t.allow_notes,
    -- Green dot on the avatar: the author is open to calls and would accept a call from me.
    (p.open_to_calls and not p.banned and not public.is_incognito(p.id)
      and (p.id = auth.uid() or public.can_call(auth.uid(), p.id))) as open_to_calls,
    -- Nooks Plus member (shown as the yellow "+" on their photo).
    public.has_owl_plus(p.id) as is_plus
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

grant execute on function public.get_topic_feed(text, uuid) to authenticated;

drop function if exists public.get_people_for_me();
drop function if exists public.get_profile_view(uuid);

create or replace function public.get_people_for_me()
returns table (
  id uuid, username text, avatar_path text, cover_path text, gender text,
  city text, bio text, languages text[], interests text[],
  open_to_calls boolean, allow_card_chats boolean, who_can_call text,
  is_private boolean, banned boolean, created_at timestamptz,
  show_age boolean, age int,
  last_seen_at timestamptz, open_since timestamptz,
  country text,
  talk_about text,
  hashtags text[],
  is_plus boolean
)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.avatar_path,
         case when v.full then p.cover_path end,
         p.gender,
         case when v.full then p.city end,
         case when v.full then p.bio end,
         p.languages,
         p.interests,
         p.open_to_calls, p.allow_card_chats, p.who_can_call,
         p.is_private, p.banned, p.created_at,
         p.show_age,
         case when p.show_age then extract(year from now())::int - p.birth_year end,
         p.last_seen_at, p.open_since,
         p.country,
         p.talk_about,
         p.hashtags,
         public.has_owl_plus(p.id)
  from public.profiles p
  cross join lateral (select public.can_see_full_profile(p.id) as full) v
  where p.open_to_calls
    and not p.banned
    and p.id <> auth.uid()
    and not public.is_blocked_between(auth.uid(), p.id)
    and public.can_call(auth.uid(), p.id)
    and not public.is_incognito(p.id)
  -- People who are around right now come first.
  order by p.last_seen_at desc nulls last, p.created_at desc
  limit 50;
$$;

create or replace function public.get_profile_view(target uuid)
returns table (
  id uuid, username text, avatar_path text, cover_path text, gender text,
  city text, bio text, languages text[], interests text[],
  open_to_calls boolean, allow_card_chats boolean, who_can_call text,
  is_private boolean, banned boolean, created_at timestamptz,
  limited boolean, topic_count bigint, can_call boolean, conversation_id uuid,
  show_age boolean, age int,
  last_seen_at timestamptz, open_since timestamptz,
  country text,
  talk_about text,
  hashtags text[],
  is_plus boolean
)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.avatar_path,
         case when v.full then p.cover_path end,
         p.gender,
         case when v.full then p.city end,
         case when v.full then p.bio end,
         p.languages,
         p.interests,
         p.open_to_calls, p.allow_card_chats, p.who_can_call,
         p.is_private, p.banned, p.created_at,
         not v.full,
         (select count(*) from public.topics t where t.user_id = p.id and not t.hidden),
         p.id <> auth.uid() and public.can_call(auth.uid(), p.id),
         public.active_conversation_between(auth.uid(), p.id),
         p.show_age,
         case when p.show_age then extract(year from now())::int - p.birth_year end,
         -- Incognito people don't show when they were last around.
         case when public.is_incognito(p.id) then null else p.last_seen_at end,
         p.open_since,
         p.country,
         p.talk_about,
         p.hashtags,
         public.has_owl_plus(p.id)
  from public.profiles p
  cross join lateral (select public.can_see_full_profile(p.id) as full) v
  where p.id = target
    and not public.is_blocked_between(auth.uid(), p.id);
$$;

grant execute on function public.get_people_for_me() to authenticated;
grant execute on function public.get_profile_view(uuid) to authenticated;
