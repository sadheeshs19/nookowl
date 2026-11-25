-- Gender can be changed only once after sign-up.
-- Gender decides who can reach whom ("Who can call me: Women/Men" and the gender filter),
-- so switching back and forth would let people get around those settings.
-- Changes made from the dashboard / SQL Editor (no signed-in user) are always allowed,
-- so support can fix things by hand.

alter table public.profiles add column if not exists gender_changes int not null default 0;

create or replace function public.limit_gender_changes()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.gender is distinct from old.gender and auth.uid() is not null then
    if old.gender_changes >= 1 then
      raise exception 'You’ve already changed your gender once. To change it again, contact support.';
    end if;
    new.gender_changes := old.gender_changes + 1;
  elsif auth.uid() is not null then
    -- Nobody can reset their own counter.
    new.gender_changes := old.gender_changes;
  end if;
  return new;
end $$;

drop trigger if exists profiles_gender_once on public.profiles;
create trigger profiles_gender_once before update on public.profiles
  for each row execute function public.limit_gender_changes();
