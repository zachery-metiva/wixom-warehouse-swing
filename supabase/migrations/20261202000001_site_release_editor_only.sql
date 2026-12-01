-- Security check: only website editors (or the hourly job) can trigger the
-- hand-off of planned nights to the door app. Same behaviour otherwise.
create or replace function public.site_release_due_events()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.site_planned_events%rowtype;
  v_id uuid;
  v_count int := 0;
  v_today date := public.site_today();
  v_type jsonb;
  v_mode text;
  v_value numeric;
begin
  -- The hourly job runs with no signed-in user. When called from the website,
  -- only website editors may trigger it.
  if auth.uid() is not null and not public.site_is_editor() then
    raise exception 'forbidden' using errcode = '28000';
  end if;

  for r in
    select * from public.site_planned_events
     where door_event_id is null and released_at is null
       and date between v_today and v_today + 7
     order by date
     for update skip locked
  loop
    select id into v_id from public.events where date = r.date order by created_at limit 1;
    if v_id is null then
      -- The night type's studio split, as the door app's form would set it.
      select t into v_type
        from public.venue_settings s, jsonb_array_elements(coalesce(s.data->'eventDefaults', '[]'::jsonb)) t
       where s.id = 'default' and t->>'id' = r.night_type
       limit 1;
      v_mode := case when v_type->>'splitMode' in ('percent', 'flat') then v_type->>'splitMode' else 'default' end;
      v_value := case when v_mode = 'default' then null else nullif(v_type->>'splitValue', '')::numeric end;

      insert into public.events (name, date, is_active, doors_open, lesson_start, social_start,
                                 lesson_teacher, capacity, price_cents, night_type, enforce_capacity,
                                 split_mode, split_value)
      values (r.name, r.date, false, r.doors_open, r.lesson_start, r.social_start,
              r.lesson_teacher, r.capacity, r.price_cents, r.night_type, r.enforce_capacity,
              v_mode, v_value)
      returning id into v_id;

      insert into public.audit_log (staff_id, staff_name, action, subject_id, details)
      values (coalesce(r.created_by, 'website'), 'Website (auto-release)', 'event_create', v_id::text,
              jsonb_build_object('name', r.name, 'date', r.date, 'source', 'website', 'planned_id', r.id));
    end if;

    insert into public.site_event_notes (event_id, topic, level, description, meetup_url, hidden)
    values (v_id, r.topic, r.level, r.description, r.meetup_url, r.hidden)
    on conflict (event_id) do update
      set topic = excluded.topic, level = excluded.level, description = excluded.description,
          meetup_url = excluded.meetup_url, hidden = excluded.hidden;

    update public.site_planned_events set door_event_id = v_id, released_at = now() where id = r.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
