-- Online status: when someone was last active, and since when they've been open to calls.
-- * profiles.last_seen_at: the app calls touch_presence() about once a minute while open.
-- * profiles.open_since: set when "Open to calls" is switched on, cleared when it's off.
-- Both show on People cards and profiles ("Online", "Active 20 min ago",
-- "Open to calls since 9:30"). Incognito people don't show when they were last active.

alter table public.profiles add column if not exists last_seen_at timestamptz;
alter table public.profiles add column if not exists open_since timestamptz;
update public.profiles set open_since = now() where open_to_calls and open_since is null;

create or replace function public.track_open_since()
returns trigger language plpgsql as $$
begin
  if new.open_to_calls and not coalesce(old.open_to_calls, false) then
    new.open_since := now();
  elsif not new.open_to_calls then
    new.open_since := null;
  end if;
  return new;
end $$;
drop trigger if exists profiles_open_since on public.profiles;
create trigger profiles_open_since before insert or update of open_to_calls on public.profiles
for each row execute function public.track_open_since();

-- "I'm here": called by the app while it's open. At most one write a minute per person.
create or replace function public.touch_presence()
returns void language sql security definer set search_path = public as $$
  update public.profiles set last_seen_at = now()
  where id = auth.uid() and (last_seen_at is null or last_seen_at < now() - interval '50 seconds');
$$;
grant execute on function public.touch_presence() to authenticated;

-- The People list and profile pages now include both (new columns, so drop and recreate).
drop function if exists public.get_people_for_me();
drop function if exists public.get_profile_view(uuid);

create or replace function public.get_people_for_me()
returns table (
  id uuid, username text, avatar_path text, cover_path text, gender text,
  city text, bio text, languages text[], interests text[],
  open_to_calls boolean, allow_card_chats boolean, who_can_call text,
  is_private boolean, banned boolean, created_at timestamptz,
  show_age boolean, age int,
  last_seen_at timestamptz, open_since timestamptz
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
         p.last_seen_at, p.open_since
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
  last_seen_at timestamptz, open_since timestamptz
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
         p.open_since
  from public.profiles p
  cross join lateral (select public.can_see_full_profile(p.id) as full) v
  where p.id = target
    and not public.is_blocked_between(auth.uid(), p.id);
$$;

grant execute on function public.get_people_for_me() to authenticated;
grant execute on function public.get_profile_view(uuid) to authenticated;
