-- Delete a chat for yourself (swipe left in Inbox): it leaves your Inbox and its history is
-- cleared for you only. The other person keeps their copy. If they message again, the chat
-- comes back, starting from that new message.

create table if not exists public.conversation_clears (
  user_id uuid not null references public.profiles (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  cleared_at timestamptz not null default now(),
  primary key (user_id, conversation_id)
);
alter table public.conversation_clears enable row level security;
drop policy if exists "see own clears" on public.conversation_clears;
create policy "see own clears" on public.conversation_clears for select to authenticated using (user_id = auth.uid());

create or replace function public.clear_conversation(conv uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.conversations c where c.id = conv and auth.uid() in (c.user_a, c.user_b)) then
    raise exception 'Chat not found';
  end if;
  insert into public.conversation_clears (user_id, conversation_id, cleared_at)
  values (auth.uid(), conv, now())
  on conflict (user_id, conversation_id) do update set cleared_at = excluded.cleared_at;
end $$;
grant execute on function public.clear_conversation(uuid) to authenticated;
