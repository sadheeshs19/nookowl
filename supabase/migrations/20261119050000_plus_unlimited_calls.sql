-- Owl Plus includes unlimited calls, like the free-calls reward from inviting friends.
-- Same functions as 20261108010000, with "free-calls reward OR Owl Plus" in place of
-- "free-calls reward".

-- Unlimited calling right now: the invite reward or Owl Plus.
create or replace function public.has_unlimited_calls(c public.credits, at_time timestamptz default now())
returns boolean language sql stable as $$
  select coalesce(c.pass_until > at_time, false) or coalesce(c.plus_until > at_time, false);
$$;

create or replace function public.credit_seconds_of(uid uuid)
returns int
language plpgsql security definer set search_path = public as $$
declare row public.credits;
begin
  row := public.refresh_credits(uid);
  if public.has_unlimited_calls(row) then return 14400; end if;
  return row.free_seconds + row.bonus_seconds;
end $$;
revoke all on function public.credit_seconds_of(uuid) from public, anon;

create or replace function public.get_credits()
returns table (free_seconds int, bonus_seconds int, total_seconds int, ads_today int, ads_left int, ad_seconds int)
language plpgsql security definer set search_path = public as $$
declare
  row public.credits;
  s record;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select * into s from public.credit_settings();
  row := public.refresh_credits(auth.uid());
  return query select row.free_seconds, row.bonus_seconds,
    case when public.has_unlimited_calls(row) then 14400 else row.free_seconds + row.bonus_seconds end,
    row.ads_today, greatest(0, s.max_ads_per_day - row.ads_today), s.ad_seconds;
end $$;

create or replace function public.charge_call()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  used int;
  row public.credits;
  from_free int;
begin
  if new.status = 'ended' and old.status <> 'ended' and new.accepted_at is not null then
    row := public.refresh_credits(new.caller_id);
    if public.has_unlimited_calls(row, new.accepted_at) then
      return new;
    end if;
    used := greatest(0, ceil(extract(epoch from (new.ended_at - new.accepted_at)))::int);
    from_free := least(used, row.free_seconds);
    update public.credits c set
      free_seconds = c.free_seconds - from_free,
      bonus_seconds = greatest(0, c.bonus_seconds - (used - from_free))
    where c.user_id = new.caller_id;
  end if;
  return new;
end $$;
