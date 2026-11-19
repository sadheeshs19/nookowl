-- 5-star calls earn minutes: when the other person rates a call 5 stars, you get bonus
-- call minutes (they carry over, like ad minutes) and a note in Alerts.
-- Limits so it can't be farmed with a friend:
--   * the call lasted at least 2 minutes,
--   * once per call,
--   * once a day from the same person,
--   * at most 3 rewards a day.
-- Only the person who gave the rating can trigger it (you can't rate yourself through
-- the other person's rating field).

create table if not exists public.rating_rewards (
  call_id uuid not null references public.calls (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,   -- who got the minutes
  rater_id uuid not null references public.profiles (id) on delete cascade,  -- who gave 5 stars
  seconds int not null,
  created_at timestamptz not null default now(),
  primary key (call_id, user_id)
);
create index if not exists rating_rewards_user_idx on public.rating_rewards (user_id, created_at desc);
alter table public.rating_rewards enable row level security;
-- No policies: written by the trigger below, read through notifications.

-- Alerts can say "You got 5 stars".
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('like', 'comment', 'request_accepted', 'missed_call', 'five_stars'));

create or replace function public.reward_five_stars()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  reward_seconds constant int := 300;   -- 5 minutes
  min_call_seconds constant int := 120;
  max_per_day constant int := 3;
  rater uuid;
  rated uuid;
begin
  -- Who rated whom: caller_rating is the caller's rating of the callee, and the other way round.
  if new.caller_rating = 5 and old.caller_rating is distinct from 5 then
    rater := new.caller_id; rated := new.callee_id;
  elsif new.callee_rating = 5 and old.callee_rating is distinct from 5 then
    rater := new.callee_id; rated := new.caller_id;
  else
    return new;
  end if;

  -- Only the rater can give the reward.
  if auth.uid() is distinct from rater then return new; end if;
  -- A real conversation.
  if new.accepted_at is null or new.ended_at is null
     or extract(epoch from (new.ended_at - new.accepted_at)) < min_call_seconds then
    return new;
  end if;
  -- Once per call, once a day from the same person, a few a day in total.
  if exists (select 1 from public.rating_rewards r where r.call_id = new.id and r.user_id = rated) then return new; end if;
  if exists (select 1 from public.rating_rewards r
             where r.user_id = rated and r.rater_id = rater and r.created_at > now() - interval '1 day') then
    return new;
  end if;
  if (select count(*) from public.rating_rewards r
      where r.user_id = rated and r.created_at > now() - interval '1 day') >= max_per_day then
    return new;
  end if;

  insert into public.rating_rewards (call_id, user_id, rater_id, seconds) values (new.id, rated, rater, reward_seconds);
  perform public.refresh_credits(rated);
  update public.credits set bonus_seconds = bonus_seconds + reward_seconds where user_id = rated;
  insert into public.notifications (user_id, actor_id, kind) values (rated, rater, 'five_stars');
  return new;
end $$;

drop trigger if exists calls_reward_five_stars on public.calls;
create trigger calls_reward_five_stars after update of caller_rating, callee_rating on public.calls
for each row execute function public.reward_five_stars();
