-- Admin page: sign-ups by date and countries (counts only).
--
-- * public.user_countries: the two-letter country code each account last used the app from,
--   taken from Cloudflare's CF-IPCountry request header. The IP address is never saved.
--   Saved by touch_presence() (the app's "I'm here", about once a minute while open), so it
--   fills in from 1 December 2026 as people open the app. Removed with the account.
-- * public.admin_stats(tz): counts for the admin page. Only the admin-stats Edge Function
--   (service role, checks ADMIN_KEY) can call it.

create table if not exists public.user_countries (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  country    text not null check (country ~ '^[A-Z]{2}$'),
  updated_at timestamptz not null default now()
);
alter table public.user_countries enable row level security;
revoke all on public.user_countries from anon, authenticated;

-- Same as before (at most one write a minute per person), plus the country code.
-- Saving the country can never make the presence update fail.
create or replace function public.touch_presence()
returns void language plpgsql security definer set search_path = public as $$
declare
  c text;
begin
  update public.profiles set last_seen_at = now()
  where id = auth.uid() and (last_seen_at is null or last_seen_at < now() - interval '50 seconds');
  if not found or auth.uid() is null then
    return;
  end if;
  begin
    c := upper(coalesce(current_setting('request.headers', true)::json ->> 'cf-ipcountry', ''));
    if c ~ '^[A-Z]{2}$' and c not in ('XX', 'T1') then
      insert into public.user_countries (user_id, country) values (auth.uid(), c)
      on conflict (user_id) do update set country = excluded.country, updated_at = now()
      where public.user_countries.country is distinct from excluded.country;
    end if;
  exception when others then
    null;
  end;
end $$;
grant execute on function public.touch_presence() to authenticated;

create or replace function public.admin_stats(tz text default 'UTC')
returns json language sql stable security definer set search_path = public as $$
  with z as (
    select case when exists (select 1 from pg_timezone_names where name = tz) then tz else 'UTC' end as tz
  ), u as (
    select created_at from auth.users where not coalesce(is_anonymous, false)
  )
  select json_build_object(
    'timezone', (select tz from z),
    'accounts', (select count(*) from u),
    'profiles', (select count(*) from public.profiles),
    'push_devices', (select count(distinct user_id) from public.push_tokens),
    'signups', coalesce((
      select json_agg(json_build_object('day', d, 'count', n) order by d desc)
      from (select (u.created_at at time zone (select tz from z))::date as d, count(*) as n from u group by 1) s
    ), '[]'::json),
    'countries', coalesce((
      select json_agg(json_build_object('country', country, 'count', n) order by n desc, country)
      from (select country, count(*) as n from public.user_countries group by 1) s
    ), '[]'::json)
  );
$$;
revoke all on function public.admin_stats(text) from public, anon, authenticated;
grant execute on function public.admin_stats(text) to service_role;
