-- Invite friends -> Owl Plus.
-- Every person gets a short invite code. A new person can enter one code during
-- their first week. Every 3 friends who join with your code give you 3 days of
-- Owl Plus: unlimited call minutes and no ads. Rewards are capped so fake
-- accounts can't farm endless passes.

alter table public.credits add column if not exists pass_until timestamptz;

create table if not exists public.invite_codes (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  code text not null unique check (code ~ '^[A-Z2-9]{6}$'),
  created_at timestamptz not null default now()
);

create table if not exists public.referrals (
  invitee_id uuid primary key references public.profiles (id) on delete cascade,
  inviter_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (invitee_id <> inviter_id)
);
create index if not exists referrals_inviter on public.referrals (inviter_id);

-- Only these functions touch the tables.
alter table public.invite_codes enable row level security;
alter table public.referrals enable row level security;

create or replace function public.invite_settings()
returns table (friends_per_pass int, pass_days int, max_passes int, invite_window_days int)
language sql immutable as $$ select 3, 3, 10, 7 $$;

-- Is this person's Owl Plus active right now?
create or replace function public.has_owl_pass(uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select pass_until > now() from public.credits where user_id = uid), false);
$$;
revoke all on function public.has_owl_pass(uuid) from public, anon;

-- With a pass, calls aren't limited by minutes (one call can still last up to 4 hours).
create or replace function public.credit_seconds_of(uid uuid)
returns int
language plpgsql security definer set search_path = public as $$
declare row public.credits;
begin
  row := public.refresh_credits(uid);
  if row.pass_until is not null and row.pass_until > now() then return 14400; end if;
  return row.free_seconds + row.bonus_seconds;
end $$;
revoke all on function public.credit_seconds_of(uuid) from public, anon;

-- Same shape as before, so older app versions keep working; with a pass the
-- total is shown as 4 hours.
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
    case when row.pass_until > now() then 14400 else row.free_seconds + row.bonus_seconds end,
    row.ads_today, greatest(0, s.max_ads_per_day - row.ads_today), s.ad_seconds;
end $$;

-- Calls made with a pass don't use up minutes.
create or replace function public.charge_call()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  used int;
  row public.credits;
  from_free int;
begin
  if new.status = 'ended' and old.status <> 'ended' and new.accepted_at is not null then
    row := public.refresh_credits(new.caller_id);
    if row.pass_until is not null and row.pass_until > new.accepted_at then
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

-- My code, how many friends joined with it, and my pass.
create or replace function public.get_my_invite()
returns table (code text, friends_joined int, friends_per_pass int, pass_days int, pass_until timestamptz,
               passes_earned int, max_passes int, can_redeem boolean, invited_by text)
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  s record;
  c text;
  n int;
  joined timestamptz;
begin
  if me is null then raise exception 'Not signed in'; end if;
  if not exists (select 1 from public.profiles where id = me) then raise exception 'Finish your profile first'; end if;
  select * into s from public.invite_settings();
  select ic.code into c from public.invite_codes ic where ic.user_id = me;
  while c is null loop
    begin
      c := (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
            from generate_series(1, 6));
      insert into public.invite_codes (user_id, code) values (me, c);
    exception when unique_violation then
      c := null;
      select ic.code into c from public.invite_codes ic where ic.user_id = me;
    end;
  end loop;
  select count(*) into n from public.referrals r where r.inviter_id = me;
  select u.created_at into joined from auth.users u where u.id = me;
  perform public.refresh_credits(me);
  return query select c, n, s.friends_per_pass, s.pass_days,
    (select cr.pass_until from public.credits cr where cr.user_id = me),
    least(n / s.friends_per_pass, s.max_passes), s.max_passes,
    (not exists (select 1 from public.referrals r where r.invitee_id = me)
       and coalesce(joined, now()) > now() - make_interval(days => s.invite_window_days)),
    (select p.username from public.referrals r join public.profiles p on p.id = r.inviter_id where r.invitee_id = me);
end $$;

-- A new person enters a friend's code. Every 3rd friend gives the inviter 3 more days.
create or replace function public.redeem_invite(p_code text)
returns text
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  s record;
  inviter uuid;
  joined timestamptz;
  n int;
begin
  if me is null then raise exception 'Not signed in'; end if;
  if not exists (select 1 from public.profiles where id = me) then raise exception 'Finish your profile first'; end if;
  select * into s from public.invite_settings();
  select ic.user_id into inviter from public.invite_codes ic where ic.code = upper(trim(p_code));
  if inviter is null then raise exception 'That invite code doesn’t exist. Check it with your friend.'; end if;
  if inviter = me then raise exception 'That’s your own code. Share it with friends instead.'; end if;
  if exists (select 1 from public.referrals r where r.invitee_id = me) then
    raise exception 'You’ve already used an invite code.';
  end if;
  select u.created_at into joined from auth.users u where u.id = me;
  if coalesce(joined, now()) < now() - make_interval(days => s.invite_window_days) then
    raise exception 'Invite codes are for new people in their first week.';
  end if;
  if public.is_blocked_between(me, inviter) then raise exception 'That invite code can’t be used.'; end if;

  insert into public.referrals (invitee_id, inviter_id) values (me, inviter);
  select count(*) into n from public.referrals r where r.inviter_id = inviter;

  if n % s.friends_per_pass = 0 and n / s.friends_per_pass <= s.max_passes then
    perform public.refresh_credits(inviter);
    update public.credits c
      set pass_until = greatest(coalesce(c.pass_until, now()), now()) + make_interval(days => s.pass_days)
      where c.user_id = inviter;
    perform public.send_push(inviter, 'You unlocked Owl Plus! 🦉',
      format('%s friends joined with your code. Enjoy %s days of unlimited calls and no ads.', n, s.pass_days),
      jsonb_build_object('type', 'owl_pass'));
  else
    perform public.send_push(inviter, 'A friend joined Nooks Owl 🦉',
      format('%s joined with your code. %s more for 3 more days of Owl Plus.',
             public.username_of(me), s.friends_per_pass - (n % s.friends_per_pass)),
      jsonb_build_object('type', 'invite'));
  end if;
  return public.username_of(inviter);
end $$;

revoke all on function public.get_my_invite() from public, anon;
revoke all on function public.redeem_invite(text) from public, anon;
grant execute on function public.get_my_invite() to authenticated;
grant execute on function public.redeem_invite(text) to authenticated;
