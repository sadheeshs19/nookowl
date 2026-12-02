-- Save the store (App Store or Google Play) as soon as someone signs in, not only once
-- they have a profile. People who stop during profile setup no longer show as "unknown".

create or replace function public.touch_presence()
returns void language plpgsql security definer set search_path = public as $$
declare c text; p text; h json;
begin
  if auth.uid() is null then return; end if;
  begin
    h := current_setting('request.headers', true)::json;
    p := public.platform_from_agent(h ->> 'user-agent');
    if p is not null then
      insert into public.user_platforms (user_id, platform) values (auth.uid(), p)
      on conflict (user_id) do nothing;
    end if;
  exception when others then null;
  end;
  update public.profiles set last_seen_at = now()
  where id = auth.uid() and (last_seen_at is null or last_seen_at < now() - interval '50 seconds');
  if not found then return; end if;
  begin
    c := upper(coalesce(h ->> 'cf-ipcountry', ''));
    if c ~ '^[A-Z]{2}$' and c not in ('XX', 'T1') then
      insert into public.user_countries (user_id, country) values (auth.uid(), c)
      on conflict (user_id) do update set country = excluded.country, updated_at = now()
      where public.user_countries.country is distinct from excluded.country;
    end if;
  exception when others then null;
  end;
end $$;
grant execute on function public.touch_presence() to authenticated;

-- Catch up anyone who signed in since the first fill-in (their first app sign-in).
insert into public.user_platforms (user_id, platform)
select distinct on (s.user_id) s.user_id, public.platform_from_agent(s.user_agent)
from auth.sessions s
where public.platform_from_agent(s.user_agent) is not null
order by s.user_id, s.created_at
on conflict (user_id) do nothing;
