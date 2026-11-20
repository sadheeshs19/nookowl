-- Country on profiles, shown as a flag ("🇮🇳 India"). Optional: no country is "Nooks", the
-- default, for people who'd rather not show one. Country stays visible with "Hide personal
-- details" on, like languages, since it's broad enough not to feel exposing.

alter table public.profiles add column if not exists country text;
alter table public.profiles drop constraint if exists profiles_country_check;
alter table public.profiles add constraint profiles_country_check check (country is null or country ~ '^[A-Z]{2}$');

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
  country text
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
         p.country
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
  country text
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
         p.country
  from public.profiles p
  cross join lateral (select public.can_see_full_profile(p.id) as full) v
  where p.id = target
    and not public.is_blocked_between(auth.uid(), p.id);
$$;

grant execute on function public.get_people_for_me() to authenticated;
grant execute on function public.get_profile_view(uuid) to authenticated;
