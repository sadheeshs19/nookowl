-- Photos in chat.
-- Files live in the private bucket chat-images/<conversation id>/<file>, like voice notes.
-- Photos can only be sent once both people are chatting (an accepted chat), never in a
-- message request from a stranger.

alter table public.messages add column if not exists image_path text;
alter table public.messages add column if not exists image_w int;
alter table public.messages add column if not exists image_h int;

-- A message needs text, a voice note or a photo (the old rule only knew text and voice).
alter table public.messages drop constraint if exists messages_check;
-- (In case the old rule got a different auto-generated name.)
do $$
declare r record;
begin
  for r in select conname from pg_constraint
           where conrelid = 'public.messages'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) like '%body IS NOT NULL%audio_path IS NOT NULL%'
             and pg_get_constraintdef(oid) not like '%image_path%'
  loop
    execute format('alter table public.messages drop constraint %I', r.conname);
  end loop;
end $$;
alter table public.messages drop constraint if exists messages_has_content;
alter table public.messages add constraint messages_has_content
  check (body is not null or audio_path is not null or image_path is not null);

-- A photo must be stored in its own chat's folder.
alter table public.messages drop constraint if exists messages_image_in_chat;
alter table public.messages add constraint messages_image_in_chat
  check (image_path is null or image_path like conversation_id::text || '/%');

-- On top of the normal "send messages" rule: photos only in accepted chats.
drop policy if exists "photos only in accepted chats" on public.messages;
create policy "photos only in accepted chats" on public.messages
  as restrictive for insert to authenticated
  with check (
    image_path is null
    or exists (select 1 from public.conversations c where c.id = conversation_id and c.status = 'active')
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-images', 'chat-images', false, 5242880, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "upload photos to own accepted chats" on storage.objects;
create policy "upload photos to own accepted chats" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'chat-images'
  and exists (
    select 1 from public.conversations c
    where c.id::text = (storage.foldername(name))[1]
      and auth.uid() in (c.user_a, c.user_b)
      and c.status = 'active'
      and not public.is_blocked_between(c.user_a, c.user_b)
  )
);

drop policy if exists "read photos in own chats" on storage.objects;
create policy "read photos in own chats" on storage.objects
for select to authenticated
using (
  bucket_id = 'chat-images'
  and exists (
    select 1 from public.conversations c
    where c.id::text = (storage.foldername(name))[1]
      and auth.uid() in (c.user_a, c.user_b)
  )
);

-- Push text for a photo: "Photo" instead of an empty message.
create or replace function public.push_on_message()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  c public.conversations;
  other uuid;
  preview text;
begin
  select * into c from public.conversations where id = new.conversation_id;
  other := case when c.user_a = new.sender_id then c.user_b else c.user_a end;
  if c.status = 'ignored' then return new; end if;
  if c.status = 'request' then
    -- Keep strangers' first messages private until accepted.
    perform public.send_push(other, 'New message request',
      public.username_of(new.sender_id) || ' wants to chat with you.',
      jsonb_build_object('type', 'message', 'conversationId', c.id));
  else
    preview := case
      when new.image_path is not null then '📷 Photo'
      when new.audio_path is not null then 'Voice note'
      else left(new.body, 120) end;
    perform public.send_push(other, public.username_of(new.sender_id), preview,
      jsonb_build_object('type', 'message', 'conversationId', c.id));
  end if;
  return new;
end $$;
