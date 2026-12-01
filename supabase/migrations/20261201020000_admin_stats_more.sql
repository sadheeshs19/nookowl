-- Admin page, part 2: the same sections as Joanna's admin page, as counts only.
-- Reports to review (how many and what kind, no names or text), suspended
-- accounts, age ranges and gender. Read-only: nothing here changes data.
create or replace function public.admin_stats(tz text default 'UTC')
returns json language sql stable security definer set search_path = public as $$
  with z as (select case when exists (select 1 from pg_timezone_names where name = tz) then tz else 'UTC' end as tz),
  u as (select created_at from auth.users where not coalesce(is_anonymous, false)),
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
    'signups', coalesce((select json_agg(json_build_object('day', d, 'count', n) order by d desc)
       from (select (u.created_at at time zone (select tz from z))::date as d, count(*) as n from u group by 1) s), '[]'::json),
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
