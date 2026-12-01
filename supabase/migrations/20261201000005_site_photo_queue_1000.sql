-- Review queue safety limit: 1000 photos waiting.
create or replace function public.site_submit_photos(
  p_batch uuid, p_items jsonb, p_name text default '', p_email text default '', p_note text default ''
) returns int
language plpgsql security definer set search_path = public, storage
as $$
declare
  it jsonb;
  n int := 0;
  prefix text := 'incoming/' || p_batch::text || '/';
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'No photos.';
  end if;
  if jsonb_array_length(p_items) > 100 then
    raise exception 'Too many photos in one request.';
  end if;
  if (select count(*) from public.site_photo_submissions) + jsonb_array_length(p_items) > 1000 then
    raise exception 'Our review queue is full right now. Please try again later.';
  end if;
  if exists (select 1 from public.site_photo_submissions where batch = p_batch) then
    raise exception 'Already submitted.';
  end if;
  for it in select * from jsonb_array_elements(p_items) loop
    if left(it->>'path', length(prefix)) <> prefix
       or not exists (select 1 from storage.objects o where o.bucket_id = 'site-submissions' and o.name = it->>'path') then
      raise exception 'Upload not found.';
    end if;
    if it->>'original' is not null and (
       left(it->>'original', length(prefix)) <> prefix
       or not exists (select 1 from storage.objects o where o.bucket_id = 'site-submissions' and o.name = it->>'original')) then
      raise exception 'Upload not found.';
    end if;
    insert into public.site_photo_submissions (batch, path, original_path, width, height, name, email, note)
    values (p_batch, it->>'path', it->>'original',
            nullif(it->>'width','')::int, nullif(it->>'height','')::int,
            left(coalesce(p_name,''), 80), left(coalesce(p_email,''), 254), left(coalesce(p_note,''), 500));
    n := n + 1;
  end loop;
  return n;
end $$;
