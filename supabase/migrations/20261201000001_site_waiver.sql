-- Public read of the door app's waiver (the one everyone signs at the door),
-- and a website path to publish a new version of it. The waiver itself stays
-- in venue_settings.data.waiver, so the door app and the website always show
-- the same text.

create or replace function public.site_public_waiver()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with v as (
    select data->'waiver' w, coalesce(data->'venue'->>'name', 'Warehouse Swing') venue
      from public.venue_settings where id = 'default'
  )
  select jsonb_build_object(
    'version', w->'version',
    'publishedAt', (select h->>'publishedAt' from jsonb_array_elements(coalesce(w->'history','[]'::jsonb)) h
                     where h->'version' = w->'version' limit 1),
    'bodies', (select jsonb_object_agg(k, replace(val, '{{venue_name}}', venue))
                 from jsonb_each_text(coalesce(w->'bodies','{}'::jsonb)) b(k, val)),
    'guardian', coalesce((w->'toggles'->>'guardian')::boolean, true)
  )
  from v;
$$;
revoke execute on function public.site_public_waiver() from public;
grant execute on function public.site_public_waiver() to anon, authenticated;

-- Raw (unsubstituted) waiver for the editor, plus whether this staff member may publish.
create or replace function public.site_admin_waiver()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.site_is_editor() then
    raise exception 'forbidden' using errcode = '28000';
  end if;
  return (select jsonb_build_object(
            'version', data->'waiver'->'version',
            'bodies', data->'waiver'->'bodies',
            'history', (select coalesce(jsonb_agg(h - 'bodies' order by (h->>'version')::int desc), '[]'::jsonb)
                          from jsonb_array_elements(coalesce(data->'waiver'->'history','[]'::jsonb)) h),
            'canPublish', public.staff_can('editVenue'))
            from public.venue_settings where id = 'default');
end;
$$;
revoke execute on function public.site_admin_waiver() from public, anon;
grant execute on function public.site_admin_waiver() to authenticated;

-- Publish a new waiver version exactly the way the door app stores it:
-- bump the version, set the bodies, append {version, publishedAt, bodies} to history.
-- Requires the same permission the door app uses for venue settings (editVenue).
create or replace function public.site_publish_waiver(p_bodies jsonb)
returns int
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_staff public.staff%rowtype;
  v_data jsonb;
  v_new int;
  v_now text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  k text;
begin
  if not public.staff_can('editVenue') then
    raise exception 'forbidden: publishing the waiver needs the editVenue permission' using errcode = '28000';
  end if;
  select * into v_staff from public.staff where auth_id = auth.uid();

  foreach k in array array['risk','release','media','conduct','ack'] loop
    if coalesce(trim(p_bodies->>k), '') = '' then
      raise exception 'The % section cannot be empty', k using errcode = '22023';
    end if;
  end loop;

  select data into v_data from public.venue_settings where id = 'default' for update;
  v_new := greatest(
    coalesce((v_data->'waiver'->>'version')::int, 0),
    coalesce((select max((h->>'version')::int) from jsonb_array_elements(coalesce(v_data->'waiver'->'history','[]'::jsonb)) h), 0)
  ) + 1;

  update public.venue_settings
     set data = jsonb_set(
                  data, '{waiver}',
                  coalesce(data->'waiver', '{}'::jsonb)
                  || jsonb_build_object(
                       'version', v_new,
                       'bodies', p_bodies,
                       'history', coalesce(data->'waiver'->'history', '[]'::jsonb)
                                  || jsonb_build_array(jsonb_build_object('version', v_new, 'publishedAt', v_now, 'bodies', p_bodies)))),
         updated_at = now()
   where id = 'default';

  insert into public.audit_log (staff_id, staff_name, action, subject_id, details)
  values (v_staff.id, trim(v_staff.first_name || ' ' || v_staff.last_name) || ' (website)', 'waiver_publish', 'default',
          jsonb_build_object('version', v_new, 'source', 'website'));
  return v_new;
end;
$$;
revoke execute on function public.site_publish_waiver(jsonb) from public, anon;
grant execute on function public.site_publish_waiver(jsonb) to authenticated;
