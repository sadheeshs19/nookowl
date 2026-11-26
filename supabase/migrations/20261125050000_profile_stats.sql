-- Numbers on someone's profile page, for visitors: how many calls they've had and how many likes
-- their topics got. Calls are private (each person only sees their own), so this returns just the
-- totals. Nothing comes back if either person has blocked the other.

-- "calls" = calls that actually connected (were answered), either side, any length.
-- "likes" = likes on their visible (not hidden) topics.
create or replace function public.get_profile_stats(target uuid)
returns table (calls bigint, likes bigint)
language sql
stable
security definer
set search_path = public
as $$
  select
    (select count(*) from public.calls c
      where (c.caller_id = target or c.callee_id = target) and c.accepted_at is not null),
    (select count(*) from public.topic_likes l
      join public.topics t on t.id = l.topic_id
      where t.user_id = target and not t.hidden)
  where auth.uid() is not null
    and not public.is_blocked_between(auth.uid(), target);
$$;

revoke all on function public.get_profile_stats(uuid) from public, anon;
grant execute on function public.get_profile_stats(uuid) to authenticated;

-- Counting calls by caller needs its own index (there's already one on callee).
create index if not exists calls_caller_idx on public.calls (caller_id);
