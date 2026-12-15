-- Chats with someone you blocked, or who blocked you, are no longer visible to either person.
--
-- Why: profiles are hidden between blocked people, but their chat row was still readable.
-- The Inbox then got a chat whose other person was missing and the app closed (1.1.5 and older).
-- With this policy those chats stop coming back at all, so the apps already in the stores stop
-- crashing as soon as this runs, before the 1.1.6 update reaches people.
--
-- Safe to run more than once. Nothing is deleted: unblocking brings the chat back.

drop policy if exists "see own conversations" on public.conversations;
create policy "see own conversations" on public.conversations for select to authenticated
  using (
    auth.uid() in (user_a, user_b)
    and not public.is_blocked_between(user_a, user_b)
  );
