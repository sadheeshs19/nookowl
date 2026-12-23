-- Gifts: stickers, bookmarks, medals and a trophy that people give each other and show on
-- the shelf on their profile.
--
-- * Two gifts are free (one free gift a day per person). The others are bought one at a time
--   through the App Store or Google Play; there are no coins.
-- * Paid gifts are only created by the send-gift Edge Function, after RevenueCat confirms the
--   purchase. Every store transaction can be used once (gift_purchases).
-- * You can give a gift to anyone who hasn't blocked you, but the note only goes with it when
--   you two already have an accepted chat.
-- * Apps older than 1.2.0 don't know the 'gift' notification, so they never get it (see
--   list_notifications below); in chats they show the message's plain text.

create table if not exists public.gift_types (
  id text primary key,
  name text not null,
  -- Product id in both stores. Null = free.
  product_id text unique
);
alter table public.gift_types enable row level security;
drop policy if exists "gift types readable" on public.gift_types;
create policy "gift types readable" on public.gift_types for select to authenticated using (true);

insert into public.gift_types (id, name, product_id) values
  ('gold_star', 'Gold Star', null),
  ('bookmark', 'Bookmark', null),
  ('warm_mug', 'Warm Mug', 'gift_warm_mug'),
  ('sleepy_moon', 'Sleepy Moon', 'gift_sleepy_moon'),
  ('paper_plane', 'Paper Plane', 'gift_paper_plane'),
  ('golden_quill', 'Golden Quill', 'gift_golden_quill'),
  ('class_monitor', 'Class Monitor', 'gift_class_monitor'),
  ('best_listener', 'Best Listener', 'gift_best_listener'),
  ('storyteller', 'Storyteller', 'gift_storyteller'),
  ('night_owl', 'Night Owl', 'gift_night_owl'),
  ('first_prize', 'First Prize', 'gift_first_prize'),
  ('best_friend', 'Best Friend Trophy', 'gift_best_friend')
on conflict (id) do update set name = excluded.name, product_id = excluded.product_id;

create table if not exists public.gifts (
  id uuid primary key default gen_random_uuid(),
  gift text not null references public.gift_types (id),
  -- The gift stays on the shelf if the person who gave it deletes their account.
  from_id uuid references public.profiles (id) on delete set null,
  to_id uuid not null references public.profiles (id) on delete cascade,
  note text check (note is null or char_length(note) between 1 and 140),
  -- new = not decided yet, shown = on the shelf for everyone, private = only the owner sees it.
  status text not null default 'new' check (status in ('new', 'shown', 'private')),
  -- Worn beside their name on their profile (one at a time, and only while it's on the shelf).
  worn boolean not null default false,
  paid boolean not null default false,
  created_at timestamptz not null default now(),
  check (from_id is null or from_id <> to_id),
  check (not worn or status = 'shown')
);
create index if not exists gifts_to_idx on public.gifts (to_id, created_at desc);
create index if not exists gifts_from_idx on public.gifts (from_id, created_at desc);
create unique index if not exists gifts_one_worn_idx on public.gifts (to_id) where worn;

-- No direct access from the app: everything goes through the functions below.
alter table public.gifts enable row level security;

-- Store transactions that have been turned into a gift. Kept apart from gifts, so a purchase
-- can't be used again even if the gift is gone.
create table if not exists public.gift_purchases (
  transaction_id text primary key,
  user_id uuid not null,
  gift text not null,
  gift_id uuid,
  sandbox boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists gift_purchases_user_idx on public.gift_purchases (user_id);
alter table public.gift_purchases enable row level security;

-- ---------------------------------------------------------------------------
-- A gift in a chat
-- ---------------------------------------------------------------------------
alter table public.messages add column if not exists gift_id uuid references public.gifts (id) on delete set null;
alter table public.messages add column if not exists gift text;
alter table public.messages add column if not exists gift_note text;

-- Only the functions below can put a gift in a message.
drop policy if exists "gifts only from the server" on public.messages;
create policy "gifts only from the server" on public.messages
  as restrictive for insert to authenticated
  with check (gift_id is null and gift is null and gift_note is null);

-- ---------------------------------------------------------------------------
-- Giving
-- ---------------------------------------------------------------------------

-- Why `giver` can't give `target` something right now, or null if they can.
create or replace function public.gift_blocked_reason(giver uuid, target uuid)
returns text language sql stable security definer set search_path = public as $$
  select case
    when giver is null then 'Not signed in.'
    when giver = target then 'You can’t give yourself a gift.'
    when not exists (select 1 from public.profiles where id = giver) then 'Finish your profile first.'
    when public.is_banned(giver) then 'Your account has been suspended for breaking the Terms of Use.'
    when not exists (select 1 from public.profiles where id = target and not banned)
      or public.is_blocked_between(giver, target) then 'You can’t send a gift to this person.'
  end;
$$;
revoke all on function public.gift_blocked_reason(uuid, uuid) from public, anon, authenticated;

-- Creates the gift, its alert, its chat message (if they chat) and one push.
create or replace function public.give_gift(giver uuid, target uuid, p_gift text, p_note text, p_paid boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  why text := public.gift_blocked_reason(giver, target);
  conv uuid;
  gname text;
  clean text;
  new_id uuid;
begin
  if why is not null then raise exception '%', why using errcode = 'P0001'; end if;
  select name into gname from public.gift_types where id = p_gift;
  if gname is null then raise exception 'That gift isn’t available.' using errcode = 'P0001'; end if;

  conv := public.active_conversation_between(giver, target);
  -- A note is a message, so strangers' gifts arrive without one.
  if conv is not null then clean := nullif(left(trim(coalesce(p_note, '')), 140), ''); end if;
  if clean is not null and public.has_banned_word(clean) then
    raise exception 'That includes words that aren’t allowed on Nooks Owl. Please keep it kind.' using errcode = 'P0001';
  end if;

  insert into public.gifts (gift, from_id, to_id, note, paid)
  values (p_gift, giver, target, clean, p_paid) returning id into new_id;

  insert into public.notifications (user_id, actor_id, kind, gift_id, preview)
  values (target, giver, 'gift', new_id, p_gift);

  if conv is not null then
    -- The message's own push tells them (push_on_message). Older apps show `body`.
    insert into public.messages (conversation_id, sender_id, body, gift_id, gift, gift_note)
    values (conv, giver, '🎁 Gave you a gift: ' || gname || coalesce('. “' || clean || '”', ''), new_id, p_gift, clean);
  else
    perform public.send_push(target, public.username_of(giver) || ' gave you a gift',
      gname, jsonb_build_object('type', 'gift', 'giftId', new_id));
  end if;
  return new_id;
end $$;
revoke all on function public.give_gift(uuid, uuid, text, text, boolean) from public, anon, authenticated;

-- What the gift screen needs to know before anything is bought.
create or replace function public.gift_options(target uuid)
returns table (blocked_reason text, can_note boolean, free_left int)
language sql stable security definer set search_path = public as $$
  select public.gift_blocked_reason(auth.uid(), target),
         public.active_conversation_between(auth.uid(), target) is not null,
         case when exists (
           select 1 from public.gifts g where g.from_id = auth.uid() and not g.paid
             and (g.created_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date
         ) then 0 else 1 end
  where auth.uid() is not null;
$$;

-- Gives a free gift: one a day.
create or replace function public.send_free_gift(target uuid, p_gift text, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in.' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.gift_types where id = p_gift and product_id is null) then
    raise exception 'That gift isn’t free.' using errcode = 'P0001';
  end if;
  -- One at a time per person, so two quick taps can't send two.
  perform pg_advisory_xact_lock(hashtextextended('free_gift:' || me::text, 0));
  if exists (
    select 1 from public.gifts g where g.from_id = me and not g.paid
      and (g.created_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date
  ) then
    raise exception 'You’ve given today’s free gift. You get another one tomorrow.' using errcode = 'P0001';
  end if;
  return public.give_gift(me, target, p_gift, p_note, false);
end $$;

-- Gives a paid gift. Only the send-gift Edge Function (service role) can call this, with a
-- transaction it has just checked with RevenueCat.
create or replace function public.send_paid_gift(
  giver uuid, target uuid, p_gift text, p_note text, p_transaction text, p_sandbox boolean
)
returns uuid language plpgsql security definer set search_path = public as $$
declare new_id uuid;
begin
  if coalesce(p_transaction, '') = '' then raise exception 'No purchase found.' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.gift_types where id = p_gift and product_id is not null) then
    raise exception 'That gift isn’t available.' using errcode = 'P0001';
  end if;
  -- Fails if this purchase was used before; undone if giving the gift fails.
  insert into public.gift_purchases (transaction_id, user_id, gift, sandbox)
  values (p_transaction, giver, p_gift, coalesce(p_sandbox, false));
  new_id := public.give_gift(giver, target, p_gift, p_note, true);
  update public.gift_purchases set gift_id = new_id where transaction_id = p_transaction;
  return new_id;
end $$;
revoke all on function public.send_paid_gift(uuid, uuid, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.send_paid_gift(uuid, uuid, text, text, text, boolean) to service_role;

-- ---------------------------------------------------------------------------
-- The shelf
-- ---------------------------------------------------------------------------

-- Someone's gifts, newest first. The owner sees all of them with their notes; everyone else
-- sees only what's on the shelf, without notes (those are private).
create or replace function public.list_gifts(target uuid)
returns table (
  id uuid, gift text, note text, status text, worn boolean, created_at timestamptz,
  from_id uuid, username text, avatar_path text
)
language sql stable security definer set search_path = public as $$
  select g.id, g.gift,
         case when target = auth.uid() then g.note end,
         g.status, g.worn, g.created_at,
         p.id, p.username, p.avatar_path
  from public.gifts g
  left join public.profiles p on p.id = g.from_id
    and not p.banned and not public.is_blocked_between(auth.uid(), p.id)
  where auth.uid() is not null
    and g.to_id = target
    and (target = auth.uid() or g.status = 'shown')
    and not public.is_blocked_between(auth.uid(), target)
    -- Gifts from someone the owner has blocked (or who blocked them) are hidden.
    and (g.from_id is null or not public.is_blocked_between(target, g.from_id))
  order by g.created_at desc
  limit 300;
$$;

-- Puts one of my gifts on the shelf, or keeps it private.
create or replace function public.set_gift_status(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_status not in ('shown', 'private') then raise exception 'Unknown choice.' using errcode = 'P0001'; end if;
  update public.gifts set status = p_status, worn = worn and p_status = 'shown'
  where id = p_id and to_id = auth.uid();
  if not found then raise exception 'That gift isn’t yours.' using errcode = 'P0001'; end if;
end $$;

-- Wears one of my gifts beside my name (this also puts it on the shelf), or takes it off with false.
create or replace function public.wear_gift(p_id uuid, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.gifts where id = p_id and to_id = auth.uid()) then
    raise exception 'That gift isn’t yours.' using errcode = 'P0001';
  end if;
  update public.gifts set worn = false where to_id = auth.uid() and worn and (id <> p_id or not p_on);
  if p_on then
    update public.gifts set worn = true, status = 'shown' where id = p_id and to_id = auth.uid();
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Alerts
-- ---------------------------------------------------------------------------
alter table public.notifications add column if not exists gift_id uuid references public.gifts (id) on delete cascade;
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('like', 'comment', 'request_accepted', 'missed_call', 'five_stars', 'gift'));

-- Apps before 1.2.0 crash on a kind they don't know, so the old functions leave gifts out...
create or replace function public.list_notifications()
returns table (
  id uuid, kind text, created_at timestamptz, read_at timestamptz,
  actor_id uuid, username text, avatar_path text,
  topic_id uuid, topic_body text, preview text
)
language sql stable security definer set search_path = public as $$
  select n.id, n.kind, n.created_at, n.read_at,
         n.actor_id, p.username, p.avatar_path,
         n.topic_id, t.body, n.preview
  from public.notifications n
  join public.profiles p on p.id = n.actor_id
  left join public.topics t on t.id = n.topic_id
  where n.user_id = auth.uid()
    and n.kind <> 'gift'
    and not public.is_blocked_between(n.user_id, n.actor_id)
    and (n.topic_id is null or (t.id is not null and not t.hidden))
  order by n.created_at desc
  limit 100;
$$;

create or replace function public.unread_notification_count()
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.notifications n
  where n.user_id = auth.uid() and n.read_at is null and n.kind <> 'gift'
    and not public.is_blocked_between(n.user_id, n.actor_id);
$$;

-- ...and 1.2.0 and later use these, which include them.
create or replace function public.list_notifications_v2()
returns table (
  id uuid, kind text, created_at timestamptz, read_at timestamptz,
  actor_id uuid, username text, avatar_path text,
  topic_id uuid, topic_body text, preview text, gift_id uuid
)
language sql stable security definer set search_path = public as $$
  select n.id, n.kind, n.created_at, n.read_at,
         n.actor_id, p.username, p.avatar_path,
         n.topic_id, t.body, n.preview, n.gift_id
  from public.notifications n
  join public.profiles p on p.id = n.actor_id
  left join public.topics t on t.id = n.topic_id
  where n.user_id = auth.uid()
    and not public.is_blocked_between(n.user_id, n.actor_id)
    and (n.topic_id is null or (t.id is not null and not t.hidden))
  order by n.created_at desc
  limit 100;
$$;

create or replace function public.unread_notification_count_v2()
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.notifications n
  where n.user_id = auth.uid() and n.read_at is null
    and not public.is_blocked_between(n.user_id, n.actor_id);
$$;

revoke all on function public.gift_options(uuid) from public, anon;
revoke all on function public.send_free_gift(uuid, text, text) from public, anon;
revoke all on function public.list_gifts(uuid) from public, anon;
revoke all on function public.set_gift_status(uuid, text) from public, anon;
revoke all on function public.wear_gift(uuid, boolean) from public, anon;
revoke all on function public.list_notifications_v2() from public, anon;
revoke all on function public.unread_notification_count_v2() from public, anon;
grant execute on function public.gift_options(uuid) to authenticated;
grant execute on function public.send_free_gift(uuid, text, text) to authenticated;
grant execute on function public.list_gifts(uuid) to authenticated;
grant execute on function public.set_gift_status(uuid, text) to authenticated;
grant execute on function public.wear_gift(uuid, boolean) to authenticated;
grant execute on function public.list_notifications_v2() to authenticated;
grant execute on function public.unread_notification_count_v2() to authenticated;
