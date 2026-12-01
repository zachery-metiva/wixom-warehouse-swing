-- Gallery photos: keep a full-resolution original for downloads next to the
-- WebP used for viewing. Additive only.
alter table public.site_photos
  add column if not exists original_url text,
  add column if not exists width int,
  add column if not exists height int,
  add column if not exists source text not null default '';
