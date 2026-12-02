-- People tab: remember who you've swiped, so Refresh and coming back to the tab show
-- new people instead of the same cards again.
--
-- * A left swipe (Pass) is saved with pass_person(); a right swipe (Talk) is saved by the
--   call request itself (trigger below). Either way the person stays out of your deck for
--   3 days.
-- * Also left out: people you have a call request waiting with, and people you already
--   have an active chat with.
-- * restore_passed() brings back the people you passed (not the ones you asked to talk),
--   for the "See people you passed" button when the deck runs out.
-- * A second call request to the same person is refused while the first one is waiting.
-- * get_people_page() pages past the first 50 people. get_people_for_me() (used by app
--   versions already in the stores) now returns the first page of it.
-- * The App Review account (review1@nooksowl.com) only hides swiped people for 30 minutes
--   and still sees people it chats with, so the deck never runs dry during a review.

create table if not exists public.people_seen (
  user_id uuid not null references public.profiles (id) on delete cascade,
  seen_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('pass', 'talk')),
  seen_at timestamptz not null default now(),
  primary key (user_id, seen_id),
  check (user_id <> seen_id)
);
create index if not exists people_seen_seen_id_idx on public.people_seen (seen_id);
alter table public.people_seen enable row level security;
-- Only your own rows, and only through the functions below.
drop policy if exists "see own swipes" on public.people_seen;
create policy "see own swipes" on public.people_seen for select to authenticated using (user_id = auth.uid());

-- Whether this account is the one App Review signs in with.
create or replace function public.is_review_account(uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from auth.users u where u.id = uid and u.email = 'review1@nooksowl.com');
$$;
revoke execute on function public.is_review_account(uuid) from public, anon, authenticated;

-- Left swipe. A Talk in the last 3 days stays a Talk (so restore_passed won't bring it back).
create or replace function public.pass_person(target uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or target is null or target = auth.uid() then return; end if;
  insert into public.people_seen (user_id, seen_id, kind, seen_at)
  values (auth.uid(), target, 'pass', now())
  on conflict (user_id, seen_id) do update
    set kind = case
                 when public.people_seen.kind = 'talk' and public.people_seen.seen_at > now() - interval '3 days' then 'talk'
                 else 'pass'
               end,
        seen_at = now();
end $$;
grant execute on function public.pass_person(uuid) to authenticated;

-- "See people you passed": puts the people you passed back in your deck. Returns how many.
create or replace function public.restore_passed()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from public.people_seen where user_id = auth.uid() and kind = 'pass';
  get diagnostics n = row_count;
  return n;
end $$;
grant execute on function public.restore_passed() to authenticated;

-- One waiting request per person, and every request counts as a right swipe.
create or replace function public.call_requests_no_repeat()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (
    select 1 from public.call_requests r
    where r.from_id = new.from_id and r.to_id = new.to_id
      and r.status = 'pending' and r.expires_at > now()
  ) then
    raise exception 'You’ve already asked them to talk. We’ll ring you if they say yes.';
  end if;
  return new;
end $$;
drop trigger if exists call_requests_no_repeat on public.call_requests;
create trigger call_requests_no_repeat before insert on public.call_requests
  for each row execute function public.call_requests_no_repeat();

create or replace function public.call_requests_mark_seen()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.people_seen (user_id, seen_id, kind, seen_at)
  values (new.from_id, new.to_id, 'talk', now())
  on conflict (user_id, seen_id) do update set kind = 'talk', seen_at = now();
  return new;
end $$;
drop trigger if exists call_requests_mark_seen on public.call_requests;
create trigger call_requests_mark_seen after insert on public.call_requests
  for each row execute function public.call_requests_mark_seen();

-- The People deck, a page at a time. `exclude` = people already in the app's deck.
create or replace function public.get_people_page(exclude uuid[] default '{}', lim int default 50)
returns table (
  id uuid, username text, avatar_path text, cover_path text, gender text,
  city text, bio text, languages text[], interests text[],
  open_to_calls boolean, allow_card_chats boolean, who_can_call text,
  is_private boolean, banned boolean, created_at timestamptz,
  show_age boolean, age int,
  last_seen_at timestamptz, open_since timestamptz,
  country text,
  talk_about text,
  hashtags text[],
  is_plus boolean
)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.avatar_path,
         case when v.full then p.cover_path end,
         p.gender,
         case when v.full then p.city end,
         case when v.full then p.bio end,
         p.languages,
         p.interests,
         p.open_to_calls, p.allow_card_chats, p.who_can_call,
         p.is_private, p.banned, p.created_at,
         p.show_age,
         case when p.show_age then extract(year from now())::int - p.birth_year end,
         p.last_seen_at, p.open_since,
         p.country,
         p.talk_about,
         p.hashtags,
         public.has_owl_plus(p.id)
  from public.profiles p
  cross join (select public.is_review_account(auth.uid()) as review) w
  cross join lateral (select public.can_see_full_profile(p.id) as full) v
  where p.open_to_calls
    and not p.banned
    and p.id <> auth.uid()
    and not (p.id = any(coalesce(exclude, '{}')))
    and not public.is_blocked_between(auth.uid(), p.id)
    and public.can_call(auth.uid(), p.id)
    and not public.is_incognito(p.id)
    -- Swiped lately (3 days; 30 minutes for the App Review account).
    and not exists (
      select 1 from public.people_seen s
      where s.user_id = auth.uid() and s.seen_id = p.id
        and s.seen_at > now() - case when w.review then interval '30 minutes' else interval '3 days' end
    )
    -- A call request from me still waiting for their answer.
    and not exists (
      select 1 from public.call_requests r
      where r.from_id = auth.uid() and r.to_id = p.id
        and r.status = 'pending' and r.expires_at > now()
    )
    -- Already chatting (Inbox is the place for them).
    and (w.review or public.active_conversation_between(auth.uid(), p.id) is null)
  -- People who are around right now come first.
  order by p.last_seen_at desc nulls last, p.created_at desc
  limit least(greatest(coalesce(lim, 50), 1), 100);
$$;
grant execute on function public.get_people_page(uuid[], int) to authenticated;

-- Older app versions: same deck, first page.
create or replace function public.get_people_for_me()
returns table (
  id uuid, username text, avatar_path text, cover_path text, gender text,
  city text, bio text, languages text[], interests text[],
  open_to_calls boolean, allow_card_chats boolean, who_can_call text,
  is_private boolean, banned boolean, created_at timestamptz,
  show_age boolean, age int,
  last_seen_at timestamptz, open_since timestamptz,
  country text,
  talk_about text,
  hashtags text[],
  is_plus boolean
)
language sql stable security definer set search_path = public as $$
  select * from public.get_people_page('{}', 50);
$$;
grant execute on function public.get_people_for_me() to authenticated;
