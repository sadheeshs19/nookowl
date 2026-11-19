-- Calls between friends are free, so people keep talking here instead of moving to
-- other apps. Friends = an accepted chat AND at least one earlier call of 5+ minutes
-- together (either direction). The first call is charged as usual; after that they can
-- call each other even with no minutes left.

-- Were a and b friends at `at_time`? (Calls that ended after it don't count, so the
-- call that makes two people friends is still charged.)
create or replace function public.are_friends(a uuid, b uuid, at_time timestamptz default now())
returns boolean language sql stable security definer set search_path = public as $$
  select public.active_conversation_between(a, b) is not null
     and exists (
       select 1 from public.calls c
       where ((c.caller_id = a and c.callee_id = b) or (c.caller_id = b and c.callee_id = a))
         and c.accepted_at is not null and c.ended_at is not null
         and c.ended_at <= at_time
         and c.ended_at - c.accepted_at >= interval '5 minutes'
     );
$$;
revoke all on function public.are_friends(uuid, uuid, timestamptz) from public, anon;

-- For the app: is this person my friend (so calling them is free)?
create or replace function public.is_friend(other uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and public.are_friends(auth.uid(), other);
$$;
grant execute on function public.is_friend(uuid) to authenticated;

-- How long a call may last: up to 4 hours between friends, otherwise the caller's minutes.
create or replace function public.call_seconds_allowed(p_call_id uuid)
returns int
language plpgsql security definer set search_path = public as $$
declare c public.calls;
begin
  select * into c from public.calls where id = p_call_id and auth.uid() in (caller_id, callee_id);
  if not found then return 0; end if;
  if public.are_friends(c.caller_id, c.callee_id, coalesce(c.accepted_at, c.created_at)) then return 14400; end if;
  return public.credit_seconds_of(c.caller_id);
end $$;

-- Starting a call: friends don't need minutes. Otherwise unchanged.
drop policy if exists "start calls" on public.calls;
create policy "start calls" on public.calls for insert to authenticated
  with check (
    not public.is_blocked_between(caller_id, callee_id)
    and (public.credit_seconds_of(caller_id) >= 60 or public.are_friends(caller_id, callee_id))
    and (
      (
        callee_id = auth.uid()
        and rings_caller
        and exists (
          select 1 from public.call_requests r
          where r.from_id = caller_id and r.to_id = callee_id
            and r.status = 'accepted'
            and r.created_at > now() - interval '30 minutes'
        )
      )
      or (
        caller_id = auth.uid()
        and not rings_caller
        and public.can_call(caller_id, callee_id)
        and (
          exists (select 1 from public.profiles p where p.id = callee_id and p.open_to_calls)
          or public.active_conversation_between(caller_id, callee_id) is not null
        )
      )
    )
  );

-- Charging: friend calls are free (as are calls with the invite reward or Nooks Plus).
create or replace function public.charge_call()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  used int;
  row public.credits;
  from_free int;
begin
  if new.status = 'ended' and old.status <> 'ended' and new.accepted_at is not null then
    if public.are_friends(new.caller_id, new.callee_id, new.accepted_at) then
      return new;
    end if;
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
