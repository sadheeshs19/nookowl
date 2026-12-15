-- Gifts and titles.
--
-- Gifts: people send each other keepsakes after a talk. Two are free (a Gold Star sticker and a
-- Thank-You Card); seven are premium keepsakes, each its own one-time in-app purchase. A gift
-- shows on the receiver's profile shelf (as counts, never who sent it).
--
-- Titles: earned by how someone uses the app (never for sale). Each person picks one to show.
--
-- This migration only adds new tables and functions. It changes nothing that already exists,
-- and it adds no new kinds to public.notifications, so older app versions keep working.

-- ---------------------------------------------------------------- gifts
create table if not exists public.gifts (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles (id) on delete cascade,
  receiver_id uuid not null references public.profiles (id) on delete cascade,
  gift text not null check (gift in (
    'gold_star', 'thank_you_card',
    'library_bookmark', 'good_listener', 'storyteller', 'best_speaker',
    'class_monitor', 'first_prize', 'golden_owl'
  )),
  line text check (line in ('thanks', 'great_talk', 'good_night', 'well_said', 'keep_going', 'made_my_day')),
  -- The App Store transaction of a paid gift (one gift per purchase). Null for free gifts.
  store_tx text unique,
  created_at timestamptz not null default now(),
  -- Hidden by the receiver, or sent while a block stood.
  hidden boolean not null default false,
  -- Set when Apple refunds the purchase; the gift leaves the shelf.
  refunded boolean not null default false,
  seen_at timestamptz,
  check (sender_id <> receiver_id)
);
create index if not exists gifts_receiver_idx on public.gifts (receiver_id, created_at desc);
create index if not exists gifts_sender_idx on public.gifts (sender_id, created_at desc);

alter table public.gifts enable row level security;
drop policy if exists "gifts: own rows" on public.gifts;
create policy "gifts: own rows" on public.gifts
  for select to authenticated using (auth.uid() in (sender_id, receiver_id));
-- No insert/update/delete policies: everything goes through the functions below.

create table if not exists public.gift_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  who_can_send text not null default 'everyone' check (who_can_send in ('everyone', 'talked', 'no_one')),
  shelf_hidden boolean not null default false,
  hidden_gifts text[] not null default '{}',
  shown_title text
);
alter table public.gift_settings enable row level security;
drop policy if exists "gift settings: own row" on public.gift_settings;
create policy "gift settings: own row" on public.gift_settings
  for select to authenticated using (auth.uid() = user_id);

create table if not exists public.user_titles (
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (title in (
    'new_owl', 'regular', 'chatterbox', 'night_owl', 'topic_starter', 'welcomer', 'kind_voice', 'wise_owl'
  )),
  earned_at timestamptz not null default now(),
  primary key (user_id, title)
);
alter table public.user_titles enable row level security;
drop policy if exists "titles: own rows" on public.user_titles;
create policy "titles: own rows" on public.user_titles
  for select to authenticated using (auth.uid() = user_id);

-- ---------------------------------------------------------------- helpers
create or replace function public.gift_name(g text)
returns text language sql immutable as $$
  select case g
    when 'gold_star' then 'Gold Star sticker'
    when 'thank_you_card' then 'Thank-You Card'
    when 'library_bookmark' then 'Library Bookmark'
    when 'good_listener' then 'Good Listener badge'
    when 'storyteller' then 'Storyteller badge'
    when 'best_speaker' then 'Best Speaker ribbon'
    when 'class_monitor' then 'Class Monitor medal'
    when 'first_prize' then 'First Prize medal'
    when 'golden_owl' then 'Golden Owl trophy'
    else 'gift' end;
$$;

create or replace function public.gift_safe_tz(tz text)
returns text language sql stable as $$
  select case when tz is not null and exists (select 1 from pg_timezone_names where name = tz) then tz else 'UTC' end;
$$;

/** True when the two people have had a call that connected and lasted at least 2 minutes. */
create or replace function public.gift_have_talked(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.calls c
    where ((c.caller_id = a and c.callee_id = b) or (c.caller_id = b and c.callee_id = a))
      and c.accepted_at is not null and c.ended_at is not null
      and c.ended_at - c.accepted_at >= interval '2 minutes'
  );
$$;

create or replace function public.gift_has_plus(uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.credits where user_id = uid and plus_until > now());
$$;

/**
 * Why `sender` can't send a gift to `receiver` right now, or null when they can.
 * Used before a purchase (so nobody pays for a gift that can't be delivered) and for free gifts.
 */
create or replace function public.gift_block_reason(sender uuid, receiver uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare
  setting text;
begin
  if sender is null then return 'Please sign in again.'; end if;
  if sender = receiver then return 'You can''t send a gift to yourself.'; end if;
  if not exists (select 1 from public.profiles where id = receiver and not banned) then
    return 'This person isn''t on Nooks Owl any more.';
  end if;
  if public.is_blocked_between(sender, receiver) then return 'You can''t send gifts to this person.'; end if;
  select who_can_send into setting from public.gift_settings where user_id = receiver;
  if setting = 'no_one' then return 'This person has turned gifts off.'; end if;
  if setting = 'talked' and not public.gift_have_talked(sender, receiver) then
    return 'This person takes gifts only from people they''ve talked to.';
  end if;
  if (select count(*) from public.gifts g
      where g.sender_id = sender and g.receiver_id = receiver and not g.refunded
        and g.created_at > now() - interval '24 hours') >= 3 then
    return 'You''ve sent this person 3 gifts today. Try again tomorrow.';
  end if;
  return null;
end;
$$;

-- ---------------------------------------------------------------- free gifts
/** How many free gifts I have left today (1 a day, 3 with Nooks Plus), by my own clock. */
create or replace function public.free_gifts_left(tz text default 'UTC')
returns int language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  zone text := public.gift_safe_tz(tz);
  allowance int;
  used int;
begin
  if me is null then return 0; end if;
  allowance := case when public.gift_has_plus(me) then 3 else 1 end;
  select count(*) into used from public.gifts g
   where g.sender_id = me and g.store_tx is null
     and (g.created_at at time zone zone)::date = (now() at time zone zone)::date;
  return greatest(allowance - used, 0);
end;
$$;

/** Can I send `receiver` a gift (paid or free)? Returns null when yes, or the reason why not. */
create or replace function public.can_send_gift(receiver uuid)
returns text language sql stable security definer set search_path = public as $$
  select public.gift_block_reason(auth.uid(), receiver);
$$;

create or replace function public.send_free_gift(receiver uuid, gift text, line text default null, tz text default 'UTC')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  reason text;
  new_id uuid;
  my_name text;
begin
  if gift not in ('gold_star', 'thank_you_card') then raise exception 'That gift isn''t free.'; end if;
  reason := public.gift_block_reason(me, receiver);
  if reason is not null then raise exception '%', reason; end if;
  if not public.gift_have_talked(me, receiver) then
    raise exception 'Free gifts are for people you''ve talked to. Have a call first.';
  end if;
  if public.free_gifts_left(tz) <= 0 then
    raise exception 'You''ve used today''s free gift. A new one comes tomorrow.';
  end if;
  insert into public.gifts (sender_id, receiver_id, gift, line)
  values (me, receiver, gift, line) returning id into new_id;

  select username into my_name from public.profiles where id = me;
  perform public.send_push(receiver, 'A gift for you',
    coalesce(my_name, 'Someone') || ' sent you a ' || public.gift_name(gift),
    jsonb_build_object('type', 'gift', 'giftId', new_id));
  return new_id;
end;
$$;

/**
 * Records a paid gift. Only the send-gift edge function calls this (with the service key), after it
 * has checked the purchase with RevenueCat. The buyer has already paid, so it records the gift even
 * if a limit was reached in the meantime; if a block stands, the gift is kept hidden and no alert goes out.
 */
create or replace function public.record_paid_gift(sender uuid, receiver uuid, gift text, line text, store_tx text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  new_id uuid;
  blocked boolean;
  my_name text;
begin
  if gift in ('gold_star', 'thank_you_card') then raise exception 'That gift is free'; end if;
  select id into new_id from public.gifts g where g.store_tx = record_paid_gift.store_tx;
  if new_id is not null then return new_id; end if;  -- already recorded (a retry)
  blocked := public.is_blocked_between(sender, receiver)
    or exists (select 1 from public.profiles where id = receiver and banned);
  insert into public.gifts (sender_id, receiver_id, gift, line, store_tx, hidden)
  values (sender, receiver, gift, line, store_tx, blocked) returning id into new_id;
  if not blocked then
    select username into my_name from public.profiles where id = sender;
    perform public.send_push(receiver, 'A gift for you',
      coalesce(my_name, 'Someone') || ' sent you a ' || public.gift_name(gift),
      jsonb_build_object('type', 'gift', 'giftId', new_id));
  end if;
  return new_id;
end;
$$;

/** Takes a refunded purchase's gift off the shelf (called by the edge function on a refund). */
create or replace function public.refund_paid_gift(store_tx text)
returns void language sql security definer set search_path = public as $$
  update public.gifts g set refunded = true where g.store_tx = refund_paid_gift.store_tx;
$$;

-- ---------------------------------------------------------------- shelves and lists
/** The gifts on someone's profile shelf: each kind with how many they've received. */
create or replace function public.get_gift_shelf(target uuid)
returns table (gift text, count bigint, last_at timestamptz)
language sql stable security definer set search_path = public as $$
  select g.gift, count(*), max(g.created_at)
    from public.gifts g
    left join public.gift_settings s on s.user_id = g.receiver_id
   where g.receiver_id = target and not g.hidden and not g.refunded
     and auth.uid() is not null
     and not public.is_blocked_between(auth.uid(), target)
     and (auth.uid() = target or not coalesce(s.shelf_hidden, false))
     and not (g.gift = any (coalesce(s.hidden_gifts, '{}')))
   group by g.gift;
$$;

/** Gifts I've received, newest first, with who sent them. */
create or replace function public.my_received_gifts()
returns table (id uuid, gift text, line text, created_at timestamptz, seen_at timestamptz,
               sender_id uuid, sender_name text, sender_avatar text)
language sql stable security definer set search_path = public as $$
  select g.id, g.gift, g.line, g.created_at, g.seen_at, p.id, p.username, p.avatar_path
    from public.gifts g join public.profiles p on p.id = g.sender_id
   where g.receiver_id = auth.uid() and not g.hidden and not g.refunded
     and not public.is_blocked_between(auth.uid(), g.sender_id)
   order by g.created_at desc
   limit 100;
$$;

create or replace function public.mark_gifts_seen()
returns void language sql security definer set search_path = public as $$
  update public.gifts set seen_at = now() where receiver_id = auth.uid() and seen_at is null;
$$;

create or replace function public.my_gift_settings()
returns table (who_can_send text, shelf_hidden boolean, hidden_gifts text[], shown_title text)
language sql stable security definer set search_path = public as $$
  select coalesce(s.who_can_send, 'everyone'), coalesce(s.shelf_hidden, false),
         coalesce(s.hidden_gifts, '{}'), s.shown_title
    from (select auth.uid() as uid) me
    left join public.gift_settings s on s.user_id = me.uid
   where me.uid is not null;
$$;

create or replace function public.save_gift_settings(who_can_send text, shelf_hidden boolean, hidden_gifts text[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  insert into public.gift_settings (user_id, who_can_send, shelf_hidden, hidden_gifts)
  values (auth.uid(), who_can_send, shelf_hidden, coalesce(hidden_gifts, '{}'))
  on conflict (user_id) do update
    set who_can_send = excluded.who_can_send,
        shelf_hidden = excluded.shelf_hidden,
        hidden_gifts = excluded.hidden_gifts;
end;
$$;

-- ---------------------------------------------------------------- titles
/**
 * Works out which titles I've earned (by my own clock for Night Owl and Regular), saves any new
 * ones and returns them. Counts only calls that connected and lasted 2 minutes or more, and the
 * same person counts once a day.
 */
create or replace function public.check_my_titles(tz text default 'UTC')
returns table (title text)
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  zone text := public.gift_safe_tz(tz);
  joined timestamptz;
  is_banned boolean;
  n_calls int;
  n_night int;
  best_run int;
  n_topics int;
  n_invites int;
  n_five int;
  n_rated int;
  avg_rating numeric;
  earned text[] := '{}';
begin
  if me is null then return; end if;
  select created_at, banned into joined, is_banned from public.profiles where id = me;
  if is_banned then
    delete from public.user_titles where user_id = me;
    return;
  end if;

  with mc as (
    select case when c.caller_id = me then c.callee_id else c.caller_id end as other,
           (c.accepted_at at time zone zone)::date as day,
           extract(hour from c.accepted_at at time zone zone)::int as local_hour,
           case when c.caller_id = me then c.callee_rating else c.caller_rating end as stars
      from public.calls c
     where (c.caller_id = me or c.callee_id = me)
       and c.accepted_at is not null and c.ended_at is not null
       and c.ended_at - c.accepted_at >= interval '2 minutes'
  ),
  days as (select distinct mc.day from mc),
  runs as (
    select count(*) as run from (
      select days.day - (row_number() over (order by days.day))::int as grp from days
    ) r group by r.grp
  )
  select
    -- One count per person per day.
    (select count(*) from (select distinct mc.other, mc.day from mc) x),
    (select count(*) from (select distinct mc.other, mc.day from mc where mc.local_hour >= 22 or mc.local_hour < 4) x),
    (select coalesce(max(runs.run), 0) from runs),
    (select count(*) from mc where mc.stars is not null),
    (select round(avg(mc.stars)::numeric, 2) from mc where mc.stars is not null),
    (select count(*) from mc where mc.stars = 5)
  into n_calls, n_night, best_run, n_rated, avg_rating, n_five;

  select count(*) into n_topics from public.topics t
   where t.user_id = me and not t.hidden
     and exists (select 1 from public.topic_comments c where c.topic_id = t.id and c.user_id <> me);
  select count(*) into n_invites from public.referrals where inviter_id = me;

  if joined > now() - interval '30 days' then earned := earned || 'new_owl'::text; end if;
  if best_run >= 7 then earned := earned || 'regular'::text; end if;
  if n_calls >= 50 then earned := earned || 'chatterbox'::text; end if;
  if n_night >= 20 then earned := earned || 'night_owl'::text; end if;
  if n_topics >= 10 then earned := earned || 'topic_starter'::text; end if;
  if n_invites >= 3 then earned := earned || 'welcomer'::text; end if;
  if n_five >= 30 then earned := earned || 'kind_voice'::text; end if;
  if n_calls >= 200 and n_rated >= 20 and avg_rating >= 4.8 then earned := earned || 'wise_owl'::text; end if;

  -- New Owl lasts only for the first 30 days.
  if joined <= now() - interval '30 days' then
    delete from public.user_titles where user_id = me and user_titles.title = 'new_owl';
    update public.gift_settings set shown_title = null where user_id = me and shown_title = 'new_owl';
  end if;

  return query
  with ins as (
    insert into public.user_titles (user_id, title)
    select me, e from unnest(earned) e
    on conflict do nothing
    returning user_titles.title as t
  )
  select ins.t from ins;

  -- Show the first title someone earns, until they pick another.
  if exists (select 1 from public.user_titles where user_id = me)
     and not exists (select 1 from public.gift_settings where user_id = me and shown_title is not null) then
    insert into public.gift_settings (user_id, shown_title)
    select me, ut.title from public.user_titles ut where ut.user_id = me order by ut.earned_at desc limit 1
    on conflict (user_id) do update set shown_title = excluded.shown_title;
  end if;
end;
$$;

/** Someone's titles, and which one they show. */
create or replace function public.get_titles(target uuid)
returns table (title text, earned_at timestamptz, shown boolean)
language sql stable security definer set search_path = public as $$
  select ut.title, ut.earned_at, ut.title = s.shown_title
    from public.user_titles ut
    join public.profiles p on p.id = ut.user_id and not p.banned
    left join public.gift_settings s on s.user_id = ut.user_id
   where ut.user_id = target
     and auth.uid() is not null
     and not public.is_blocked_between(auth.uid(), target)
     and (ut.title <> 'new_owl' or p.created_at > now() - interval '30 days')
   order by ut.earned_at;
$$;

create or replace function public.set_shown_title(title text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if title is not null and not exists (
    select 1 from public.user_titles ut where ut.user_id = auth.uid() and ut.title = set_shown_title.title
  ) then
    raise exception 'You haven''t earned that title yet.';
  end if;
  insert into public.gift_settings (user_id, shown_title) values (auth.uid(), title)
  on conflict (user_id) do update set shown_title = excluded.shown_title;
end;
$$;

-- ---------------------------------------------------------------- who may call what
revoke all on function public.gift_name(text) from public, anon;
revoke all on function public.gift_safe_tz(text) from public, anon;
revoke all on function public.gift_have_talked(uuid, uuid) from public, anon, authenticated;
revoke all on function public.gift_has_plus(uuid) from public, anon, authenticated;
revoke all on function public.gift_block_reason(uuid, uuid) from public, anon, authenticated;
revoke all on function public.record_paid_gift(uuid, uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.refund_paid_gift(text) from public, anon, authenticated;
grant execute on function public.record_paid_gift(uuid, uuid, text, text, text) to service_role;
grant execute on function public.refund_paid_gift(text) to service_role;
grant execute on function public.gift_block_reason(uuid, uuid) to service_role;

do $$
declare f text;
begin
  foreach f in array array[
    'public.free_gifts_left(text)', 'public.can_send_gift(uuid)', 'public.send_free_gift(uuid, text, text, text)',
    'public.get_gift_shelf(uuid)', 'public.my_received_gifts()', 'public.mark_gifts_seen()',
    'public.my_gift_settings()', 'public.save_gift_settings(text, boolean, text[])',
    'public.check_my_titles(text)', 'public.get_titles(uuid)', 'public.set_shown_title(text)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
