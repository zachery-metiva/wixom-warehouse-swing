-- Extra fields the "post to Meetup / Facebook" helper needs for door-app nights
-- (doors time and door price). Editors only, read-only. Additive.
create or replace function public.site_admin_events_post(p_from date, p_to date)
returns table(id uuid, doors_open text, price_cents int)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.site_is_editor() then raise exception 'forbidden' using errcode = '28000'; end if;
  return query select e.id, e.doors_open, e.price_cents from public.events e where e.date between p_from and p_to;
end; $$;
revoke all on function public.site_admin_events_post(date, date) from public, anon;
grant execute on function public.site_admin_events_post(date, date) to authenticated;
