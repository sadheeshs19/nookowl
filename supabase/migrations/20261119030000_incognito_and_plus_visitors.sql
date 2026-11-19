-- Owl Plus extras:
-- 1. Incognito: while on (and Owl Plus is active) you're hidden from People and your
--    profile visits aren't recorded. You can still message people and send call requests.
-- 2. Profile visitors become an Owl Plus feature: without it you see that someone visited
--    and when, but not who.

alter table public.profiles add column if not exists incognito boolean not null default false;

-- Incognito only counts while Owl Plus is active, so it switches off by itself when the pass ends.
create or replace function public.is_incognito(uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select p.incognito from public.profiles p where p.id = uid), false)
         and public.has_owl_pass(uid);
$$;
revoke all on function public.is_incognito(uuid) from public, anon;

-- People list: same as before, minus anyone in incognito.
create or replace function public.get_people_for_me()
returns table (
  id uuid, username text, avatar_path text, cover_path text, gender text,
  city text, bio text, languages text[], interests text[],
  open_to_calls boolean, allow_card_chats boolean, who_can_call text,
  is_private boolean, banned boolean, created_at timestamptz,
  show_age boolean, age int
)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.avatar_path,
         case when v.full then p.cover_path end,
         p.gender,
         case when v.full then p.city end,
         case when v.full then p.bio end,
         case when v.full then p.languages else '{}' end,
         case when v.full then p.interests else '{}' end,
         p.open_to_calls, p.allow_card_chats, p.who_can_call,
         p.is_private, p.banned, p.created_at,
         p.show_age,
         case when v.full and p.show_age then extract(year from now())::int - p.birth_year end
  from public.profiles p
  cross join lateral (select public.can_see_full_profile(p.id) as full) v
  where p.open_to_calls
    and not p.banned
    and p.id <> auth.uid()
    and not public.is_blocked_between(auth.uid(), p.id)
    and public.can_call(auth.uid(), p.id)
    and not public.is_incognito(p.id)
  order by p.created_at desc
  limit 50;
$$;

-- Visits made in incognito aren't recorded.
create or replace function public.record_profile_visit(target uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null or target is null or target = me then return; end if;
  if public.is_blocked_between(me, target) then return; end if;
  if public.is_incognito(me) then return; end if;
  insert into public.profile_visits (viewer_id, viewed_id, visited_at)
  values (me, target, now())
  on conflict (viewer_id, viewed_id) do update set visited_at = excluded.visited_at;
end $$;

-- Visitors: who and when with Owl Plus; only when (and a placeholder) without it.
create or replace function public.list_profile_visitors()
returns table (viewer_id uuid, username text, avatar_path text, gender text, visited_at timestamptz)
language sql stable security definer set search_path = public as $$
  select case when plus.yes then v.viewer_id end,
         case when plus.yes then p.username end,
         case when plus.yes then p.avatar_path end,
         case when plus.yes then p.gender end,
         v.visited_at
  from public.profile_visits v
  join public.profiles p on p.id = v.viewer_id
  cross join (select public.has_owl_pass(auth.uid()) as yes) plus
  where v.viewed_id = auth.uid()
    and v.visited_at > now() - interval '30 days'
    and not p.banned
    and not public.is_blocked_between(v.viewed_id, v.viewer_id)
  order by v.visited_at desc
  limit 100;
$$;

grant execute on function public.get_people_for_me() to authenticated;
grant execute on function public.record_profile_visit(uuid) to authenticated;
grant execute on function public.list_profile_visitors() to authenticated;
