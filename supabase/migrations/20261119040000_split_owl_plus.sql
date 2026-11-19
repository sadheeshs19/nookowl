-- Split the invite reward from Owl Plus.
-- * Inviting 3 friends gives 3 days of FREE CALLS only (credits.pass_until, as before:
--   has_owl_pass() and the call-minute rules keep using it).
-- * Owl Plus is a separate premium (credits.plus_until): age filter, profile visitors,
--   incognito and no ads. Nothing sells it yet; it can be granted from the SQL editor:
--     update credits set plus_until = now() + interval '30 days' where user_id = '<id>';

alter table public.credits add column if not exists plus_until timestamptz;

create or replace function public.has_owl_plus(uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select plus_until > now() from public.credits where user_id = uid), false);
$$;
revoke all on function public.has_owl_plus(uuid) from public, anon;

-- When my Owl Plus ends (null if I don't have it).
create or replace function public.get_owl_plus()
returns timestamptz language sql stable security definer set search_path = public as $$
  select plus_until from public.credits where user_id = auth.uid() and plus_until > now();
$$;
grant execute on function public.get_owl_plus() to authenticated;

-- Incognito is an Owl Plus feature, not part of the free-calls reward.
create or replace function public.is_incognito(uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select p.incognito from public.profiles p where p.id = uid), false)
         and public.has_owl_plus(uid);
$$;
revoke all on function public.is_incognito(uuid) from public, anon;

-- Seeing who visited is Owl Plus too.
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
  cross join (select public.has_owl_plus(auth.uid()) as yes) plus
  where v.viewed_id = auth.uid()
    and v.visited_at > now() - interval '30 days'
    and not p.banned
    and not public.is_blocked_between(v.viewed_id, v.viewer_id)
  order by v.visited_at desc
  limit 100;
$$;
grant execute on function public.list_profile_visitors() to authenticated;
