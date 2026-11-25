-- Covers are always one of ours now (no uploading your own): the bookshelf (saved as no cover), the night
-- sky or plain black for everyone, and the Nooks+ covers for members only.

-- 1. Old uploaded cover photos go back to the bookshelf. (Their files stay in storage but aren't shown.)
update public.profiles
set cover_path = null
where cover_path is not null
  and cover_path !~ '/preset-(night|black|plus-monogram|plus-monogram-lavender|plus-holo|plus-chrome|plus-aurora|plus-foil)$';

-- 2. From now on a cover can only be one of ours, saved in the person's own folder.
alter table public.profiles drop constraint if exists cover_is_preset;
alter table public.profiles add constraint cover_is_preset check (
  cover_path is null
  or cover_path ~ ('^' || id::text || '/preset-(night|black|plus-monogram|plus-monogram-lavender|plus-holo|plus-chrome|plus-aurora|plus-foil)$')
);

-- 3. Only Nooks Plus members can pick a Nooks+ cover. (If Plus ends later, the cover stays saved but the
--    app shows the bookshelf until they're a member again.)
create or replace function public.check_plus_cover()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.cover_path ~ '/preset-plus-'
     and (tg_op = 'INSERT' or new.cover_path is distinct from old.cover_path)
     and not public.has_owl_plus(new.id) then
    raise exception 'Nooks+ covers are for Nooks Plus members';
  end if;
  return new;
end;
$$;

drop trigger if exists check_plus_cover on public.profiles;
create trigger check_plus_cover
before insert or update of cover_path on public.profiles
for each row execute function public.check_plus_cover();
