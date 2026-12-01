-- Website-planned nights arrive in the door app switched off (they are sent 7
-- days early, and the kiosk always follows the newest live night). On the
-- night itself, from 3 PM Detroit time, switch it live the same way the door
-- console's switch does (set_active_event): one live night at a time.
-- Acts once per night, so a night staff turn off on purpose stays off, and it
-- never overrides another night already live for that date. Logged in the door
-- app's activity history.

alter table public.site_planned_events add column if not exists auto_live_at timestamptz;

create or replace function public.site_auto_live_tonight()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamp := now() at time zone 'America/Detroit';
  v_today date := v_now::date;
  r record;
begin
  -- Hourly job only (no signed-in user); editors can't trigger it from the website.
  if auth.uid() is not null then
    raise exception 'forbidden' using errcode = '28000';
  end if;
  if extract(hour from v_now) < 15 then
    return 0;
  end if;

  select p.id as planned_id, e.id as event_id, e.name
    into r
    from public.site_planned_events p
    join public.events e on e.id = p.door_event_id
   where e.date = v_today
     and p.auto_live_at is null
     and e.closed_at is null
     and not e.is_active
   order by e.created_at
   limit 1;
  if not found then
    return 0;
  end if;

  -- Another night for today is already live: staff are handling it.
  if exists (select 1 from public.events where is_active and date = v_today) then
    update public.site_planned_events set auto_live_at = now() where id = r.planned_id;
    return 0;
  end if;

  update public.events set is_active = (id = r.event_id) where is_active or id = r.event_id;
  update public.site_planned_events set auto_live_at = now() where id = r.planned_id;
  insert into public.audit_log (staff_id, staff_name, action, subject_id, details)
  values ('website', 'Website (auto-live)', 'event_set_active', r.event_id::text,
          jsonb_build_object('name', r.name, 'source', 'website', 'planned_id', r.planned_id));
  return 1;
end;
$$;

revoke all on function public.site_auto_live_tonight() from public, anon, authenticated;

select cron.schedule('site-auto-live', '12 * * * *', 'select public.site_auto_live_tonight()');
