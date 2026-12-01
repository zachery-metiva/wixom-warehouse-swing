-- Visitors can submit photos from the public Photos page. Files land in a
-- PRIVATE bucket and a pending row; editors approve (publish) or reject them
-- in admin. Nothing a visitor uploads is publicly reachable until approved.
-- Additive only.

create table if not exists public.site_photo_submissions (
  id uuid primary key default gen_random_uuid(),
  batch uuid not null,
  path text not null,            -- WebP for viewing, in site-submissions
  original_path text,            -- untouched file, in site-submissions
  width int,
  height int,
  name text not null default '',
  email text not null default '',
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists site_photo_submissions_created on public.site_photo_submissions (created_at desc);

alter table public.site_photo_submissions enable row level security;
create policy site_photo_submissions_editor_select on public.site_photo_submissions
  for select to authenticated using ((select public.site_is_editor()));
create policy site_photo_submissions_editor_delete on public.site_photo_submissions
  for delete to authenticated using ((select public.site_is_editor()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-submissions', 'site-submissions', false, 15728640,
        array['image/jpeg','image/png','image/webp','image/avif','image/heic','image/heif'])
on conflict (id) do nothing;

-- Anyone may upload, but only into incoming/<batch>/... and never read back.
create policy site_submissions_public_insert on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'site-submissions' and (storage.foldername(name))[1] = 'incoming');
create policy site_submissions_editor_select on storage.objects for select to authenticated
  using (bucket_id = 'site-submissions' and (select public.site_is_editor()));
create policy site_submissions_editor_delete on storage.objects for delete to authenticated
  using (bucket_id = 'site-submissions' and (select public.site_is_editor()));

-- Registers an uploaded batch. Checks every file really exists under this
-- batch's folder, caps batch size and the review queue.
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
  if jsonb_array_length(p_items) > 20 then
    raise exception 'Up to 20 photos at a time, please.';
  end if;
  if (select count(*) from public.site_photo_submissions) >= 1000 then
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

revoke all on function public.site_submit_photos(uuid, jsonb, text, text, text) from public;
grant execute on function public.site_submit_photos(uuid, jsonb, text, text, text) to anon, authenticated;
