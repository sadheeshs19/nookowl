-- Who visited my profile: one row per visitor and profile, updated each time they look.
-- Visits are recorded only through record_profile_visit() and listed through
-- list_profile_visitors(); nobody can read the table directly.

create table if not exists public.profile_visits (
  viewer_id uuid not null references public.profiles (id) on delete cascade,
  viewed_id uuid not null references public.profiles (id) on delete cascade,
  visited_at timestamptz not null default now(),
  primary key (viewer_id, viewed_id),
  check (viewer_id <> viewed_id)
);
create index if not exists profile_visits_viewed_idx on public.profile_visits (viewed_id, visited_at desc);

alter table public.profile_visits enable row level security;
-- No policies: the app only uses the functions below.

-- I opened someone's profile.
create or replace function public.record_profile_visit(target uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null or target is null or target = me then return; end if;
  if public.is_blocked_between(me, target) then return; end if;
  insert into public.profile_visits (viewer_id, viewed_id, visited_at)
  values (me, target, now())
  on conflict (viewer_id, viewed_id) do update set visited_at = excluded.visited_at;
end $$;

-- People who looked at my profile in the last 30 days, most recent first.
create or replace function public.list_profile_visitors()
returns table (viewer_id uuid, username text, avatar_path text, gender text, visited_at timestamptz)
language sql stable security definer set search_path = public as $$
  select v.viewer_id, p.username, p.avatar_path, p.gender, v.visited_at
  from public.profile_visits v
  join public.profiles p on p.id = v.viewer_id
  where v.viewed_id = auth.uid()
    and v.visited_at > now() - interval '30 days'
    and not p.banned
    and not public.is_blocked_between(v.viewed_id, v.viewer_id)
  order by v.visited_at desc
  limit 100;
$$;

grant execute on function public.record_profile_visit(uuid) to authenticated;
grant execute on function public.list_profile_visitors() to authenticated;
