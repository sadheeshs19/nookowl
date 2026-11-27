-- Sign-up no longer asks for gender, so people pick it later in Settings.
-- That first pick (from no gender to one) shouldn't use up their one allowed change.
create or replace function public.limit_gender_changes()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.gender is distinct from old.gender and auth.uid() is not null then
    if old.gender is null then
      -- First pick after sign-up: free.
      new.gender_changes := old.gender_changes;
    elsif old.gender_changes >= 1 then
      raise exception 'You’ve already changed your gender once. To change it again, contact support.';
    else
      new.gender_changes := old.gender_changes + 1;
    end if;
  elsif auth.uid() is not null then
    -- Nobody can reset their own counter.
    new.gender_changes := old.gender_changes;
  end if;
  return new;
end $$;
