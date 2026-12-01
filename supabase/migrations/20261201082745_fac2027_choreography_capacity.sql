begin;

create schema if not exists scoreflow_fac2027_private;
revoke all on schema scoreflow_fac2027_private from public, anon, authenticated;
grant usage on schema scoreflow_fac2027_private to service_role;

create function scoreflow_fac2027_private.profiles(event_key text, excluded uuid default null, incoming jsonb default null)
returns table (account_id uuid, profile jsonb)
language sql stable set search_path = '' as $$
  select item.id, fields.profile
  from (
    select a.id, a.profile_json
    from public.scoreflow_athlete_accounts a
    where a.tenant_key = 'freestyle-academy-asd-cc67c735'
      and a.event_id = event_key and a.id is distinct from excluded
    union all
    select excluded, incoming where incoming is not null
  ) item
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(item.profile_json->'athletes') = 'array' then item.profile_json->'athletes'
         else jsonb_build_array(item.profile_json) end
  ) fields(profile);
$$;

create function scoreflow_fac2027_private.capacity(event_key text, excluded uuid default null, incoming jsonb default null)
returns table (discipline text, booked integer, capacity integer)
language sql stable set search_path = '' as $$
  with active as (
    select case
             when lower(trim(profile->>'discipline')) in ('cerchio', 'cerchio aereo') then 'cerchio'
             when lower(trim(profile->>'discipline')) in ('tessuti', 'tessuti aerei') then 'tessuti'
           end as discipline,
           nullif(profile->>'duoCode', '') as duo_code,
           profile->>'duoRole' as duo_role,
           nullif(profile#>>'{attachments,entryVideo,cloudPath}', '') is not null as has_video
    from scoreflow_fac2027_private.profiles(event_key, excluded, incoming)
    where profile#>>'{review,status}' is distinct from 'withdrawn'
  ), performances as (
    select discipline from active where duo_code is null and has_video
    union all
    select discipline from active where duo_code is not null group by discipline, duo_code
    having count(*) = 2 and bool_or(duo_role = 'lead' and has_video) and bool_or(duo_role = 'partner')
  )
  select limits.discipline, count(performances.discipline)::integer, limits.capacity
  from (values ('cerchio', 80), ('tessuti', 120)) limits(discipline, capacity)
  left join performances using (discipline)
  group by limits.discipline, limits.capacity;
$$;

create function public.scoreflow_fac2027_availability(event_key text)
returns table (discipline text, booked integer, capacity integer)
language sql stable set search_path = '' as $$
  select * from scoreflow_fac2027_private.capacity(event_key);
$$;

create function public.scoreflow_fac2027_duo(event_key text, duo_code text)
returns table (account_id uuid, profile jsonb)
language sql stable set search_path = '' as $$
  select entry.account_id, entry.profile from scoreflow_fac2027_private.profiles(event_key) entry
  where duo_code <> '' and entry.profile->>'duoCode' = duo_code;
$$;

create function scoreflow_fac2027_private.guard_capacity()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.tenant_key <> 'freestyle-academy-asd-cc67c735' or not exists (
    select 1 from public.scoreflow_tenants t
    cross join lateral jsonb_array_elements(coalesce(t.state_json->'events','[]')) e(event)
    where t.tenant_key = new.tenant_key and e.event->>'id' = new.event_id
      and left(e.event->>'startsAt', 10) = '2027-04-17' and left(e.event->>'endsAt', 10) = '2027-04-18'
  ) then return new; end if;
  if tg_op = 'UPDATE' and new.profile_json is not distinct from old.profile_json then return new; end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('scoreflow-fac2027:' || new.event_id, 0));
  if exists (
    select 1 from scoreflow_fac2027_private.profiles(new.event_id, new.id, new.profile_json)
    where nullif(profile->>'duoCode', '') is not null
    group by profile->>'duoCode'
    having count(*) filter (where profile->>'duoRole' = 'lead') <> 1
      or count(*) filter (where profile->>'duoRole' = 'partner') > 1
      or count(distinct (profile->>'discipline', profile->>'duoCategoryId')) <> 1
      or count(*) <> count(distinct lower(trim(concat_ws('|', profile->>'firstName', profile->>'lastName', profile->>'birthDate'))))
  ) then raise exception 'scoreflow:invalid-duo' using errcode = 'P0001'; end if;

  if exists (
    select 1 from scoreflow_fac2027_private.capacity(new.event_id, new.id, new.profile_json)
    where booked > capacity
  ) then raise exception 'scoreflow:fac-capacity' using errcode = 'P0001'; end if;
  return new;
end;
$$;

revoke all on all functions in schema scoreflow_fac2027_private from public, anon, authenticated;
grant execute on function scoreflow_fac2027_private.profiles(text, uuid, jsonb),
  scoreflow_fac2027_private.capacity(text, uuid, jsonb) to service_role;
revoke all on function public.scoreflow_fac2027_availability(text), public.scoreflow_fac2027_duo(text,text)
  from public, anon, authenticated;
grant execute on function public.scoreflow_fac2027_availability(text), public.scoreflow_fac2027_duo(text,text) to service_role;

create trigger scoreflow_fac2027_capacity before insert or update of profile_json
on public.scoreflow_athlete_accounts for each row execute function scoreflow_fac2027_private.guard_capacity();

commit;
