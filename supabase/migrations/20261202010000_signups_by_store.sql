-- Admin page: which store each account came from (App Store or Google Play).
-- Only the store is saved, worked out from the app's connection; nothing else
-- about the phone is kept. Counts only on the admin page.
create table if not exists public.user_platforms (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  platform   text not null check (platform in ('ios', 'android')),
  created_at timestamptz not null default now()
);
alter table public.user_platforms enable row level security;
revoke all on public.user_platforms from anon, authenticated;

-- iOS builds connect as "NooksOwl/<build> CFNetwork ... Darwin"; Android builds as "okhttp/...".
-- Test apps (Expo Go) and browsers don't count as either store.
create or replace function public.platform_from_agent(ua text)
returns text language sql immutable as $$
  select case
    when ua ilike 'NooksOwl/%' and ua ilike '%Darwin%' then 'ios'
    when ua ilike 'okhttp/%' then 'android'
  end;
$$;

-- Fill in accounts that still have a sign-in on record (their first one).
insert into public.user_platforms (user_id, platform)
select distinct on (s.user_id) s.user_id, public.platform_from_agent(s.user_agent)
from auth.sessions s
where public.platform_from_agent(s.user_agent) is not null
order by s.user_id, s.created_at
on conflict (user_id) do nothing;

-- touch_presence runs about once a minute while the app is open: it now also
-- saves the store the first time it sees one (and the country, as before).
create or replace function public.touch_presence()
returns void language plpgsql security definer set search_path = public as $$
declare c text; p text; h json;
begin
  update public.profiles set last_seen_at = now()
  where id = auth.uid() and (last_seen_at is null or last_seen_at < now() - interval '50 seconds');
  if not found or auth.uid() is null then return; end if;
  begin
    h := current_setting('request.headers', true)::json;
    c := upper(coalesce(h ->> 'cf-ipcountry', ''));
    if c ~ '^[A-Z]{2}$' and c not in ('XX', 'T1') then
      insert into public.user_countries (user_id, country) values (auth.uid(), c)
      on conflict (user_id) do update set country = excluded.country, updated_at = now()
      where public.user_countries.country is distinct from excluded.country;
    end if;
    p := public.platform_from_agent(h ->> 'user-agent');
    if p is not null then
      insert into public.user_platforms (user_id, platform) values (auth.uid(), p)
      on conflict (user_id) do nothing;
    end if;
  exception when others then null;
  end;
end $$;
grant execute on function public.touch_presence() to authenticated;

create or replace function public.admin_stats(tz text default 'UTC')
returns json language sql stable security definer set search_path = public as $$
  with z as (select case when exists (select 1 from pg_timezone_names where name = tz) then tz else 'UTC' end as tz),
  u as (select au.created_at, coalesce(up.platform, 'unknown') as platform
        from auth.users au left join public.user_platforms up on up.user_id = au.id
        where not coalesce(au.is_anonymous, false)),
  r as (select * from public.reports where status = 'open'),
  a as (
    select case
      when extract(year from now())::int - birth_year < 25 then '18–24'
      when extract(year from now())::int - birth_year < 35 then '25–34'
      when extract(year from now())::int - birth_year < 45 then '35–44'
      when extract(year from now())::int - birth_year < 55 then '45–54'
      when extract(year from now())::int - birth_year < 65 then '55–64'
      else '65+' end as band
    from public.profiles where birth_year is not null
  )
  select json_build_object(
    'timezone', (select tz from z),
    'accounts', (select count(*) from u),
    'profiles', (select count(*) from public.profiles),
    'push_devices', (select count(distinct user_id) from public.push_tokens),
    'stores', json_build_object(
      'ios', (select count(*) from u where platform = 'ios'),
      'android', (select count(*) from u where platform = 'android'),
      'unknown', (select count(*) from u where platform = 'unknown')),
    'signups', coalesce((select json_agg(json_build_object('day', d, 'count', n, 'ios', i, 'android', an, 'unknown', un) order by d desc)
       from (select (u.created_at at time zone (select tz from z))::date as d, count(*) as n,
                    count(*) filter (where platform = 'ios') as i,
                    count(*) filter (where platform = 'android') as an,
                    count(*) filter (where platform = 'unknown') as un
             from u group by 1) s), '[]'::json),
    'countries', coalesce((select json_agg(json_build_object('country', country, 'count', n) order by n desc, country)
       from (select country, count(*) as n from public.user_countries group by 1) s), '[]'::json),
    'reports_open', (select count(*) from r),
    'reports_oldest', (select (min(created_at) at time zone (select tz from z))::date from r),
    'reports_by_kind', coalesce((select json_agg(json_build_object('kind', k, 'count', n) order by n desc, k)
       from (select case when call_id is not null then 'call' when comment_id is not null then 'comment'
                         when topic_id is not null then 'topic' else 'person' end as k, count(*) as n
             from r group by 1) s), '[]'::json),
    'suspended', (select count(*) from public.profiles where banned),
    'ages', coalesce((select json_agg(json_build_object('band', band, 'count', n) order by band)
       from (select band, count(*) as n from a group by 1) s), '[]'::json),
    'genders', coalesce((select json_agg(json_build_object('gender', g, 'count', n) order by n desc, g)
       from (select coalesce(gender, 'unspecified') as g, count(*) as n from public.profiles group by 1) s), '[]'::json)
  );
$$;
revoke all on function public.admin_stats(text) from public, anon, authenticated;
grant execute on function public.admin_stats(text) to service_role;
