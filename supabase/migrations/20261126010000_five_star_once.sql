-- 5-star bonus minutes are now a one-time welcome reward of 10 minutes (was 5): you get them for your
-- FIRST 5-star rating only. After that, 5 stars still counts towards your call rating (shown on your profile) but
-- gives no minutes, so ratings stay honest now that the average is public.
-- Everything else is the same as 20261119060000_five_star_minutes.sql.

create or replace function public.reward_five_stars()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  reward_seconds constant int := 600;   -- 10 minutes
  min_call_seconds constant int := 120;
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
  -- Once ever per person.
  if exists (select 1 from public.rating_rewards r where r.user_id = rated) then return new; end if;

  insert into public.rating_rewards (call_id, user_id, rater_id, seconds) values (new.id, rated, rater, reward_seconds);
  perform public.refresh_credits(rated);
  update public.credits set bonus_seconds = bonus_seconds + reward_seconds where user_id = rated;
  insert into public.notifications (user_id, actor_id, kind) values (rated, rater, 'five_stars');
  return new;
end $$;
