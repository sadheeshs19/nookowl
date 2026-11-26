-- Numbers on profile pages: how many calls someone has had, how many likes their topics got, and
-- their call rating (the average of the stars other people gave them after calls).
-- Calls and ratings are private (each person only sees their own calls), so this returns just the
-- totals. Nothing comes back if either person has blocked the other.

-- "calls"   = calls that actually connected (were answered), either side, any length.
-- "likes"   = likes on their visible (not hidden) topics.
-- "rating"  = average stars they received (caller_rating rates the callee, callee_rating the caller),
--             rounded to one decimal. "ratings" = how many ratings that average is based on; the app
--             only shows the average from 3 ratings up, so no single rating can be worked out.
drop function if exists public.get_profile_stats(uuid);
create function public.get_profile_stats(target uuid)
returns table (calls bigint, likes bigint, rating numeric, ratings bigint)
language sql
stable
security definer
set search_path = public
as $$
  with received as (
    select c.caller_rating as stars from public.calls c where c.callee_id = target and c.caller_rating is not null
    union all
    select c.callee_rating from public.calls c where c.caller_id = target and c.callee_rating is not null
  )
  select
    (select count(*) from public.calls c
      where (c.caller_id = target or c.callee_id = target) and c.accepted_at is not null),
    (select count(*) from public.topic_likes l
      join public.topics t on t.id = l.topic_id
      where t.user_id = target and not t.hidden),
    (select round(avg(stars)::numeric, 1) from received),
    (select count(*) from received)
  where auth.uid() is not null
    and not public.is_blocked_between(auth.uid(), target);
$$;

revoke all on function public.get_profile_stats(uuid) from public, anon;
grant execute on function public.get_profile_stats(uuid) to authenticated;

-- Counting calls by caller needs its own index (there's already one on callee).
create index if not exists calls_caller_idx on public.calls (caller_id);
