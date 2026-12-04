-- Security hardening from the adversarial review (2026-12-04). Website objects only.
--
-- 1. Visitor photo uploads: a visitor must open an upload group first
--    (site_open_upload_batch). Storage only accepts files for an open group,
--    up to two files per photo, while the submissions bucket stays under its
--    space budget. Groups are limited per visitor and per hour overall.
-- 2. Editors can see and clear abandoned uploads (files never sent for review).
-- 3. Submissions can carry a review note (for example: preview didn't match).
-- 4. Newsletter signup never re-subscribes someone who unsubscribed, and is capped per hour.
-- 5. Admin sign-in attempts are counted so repeated failures are slowed down.
-- 6. The public events feed only answers for the calendar's own window.

-- Who is calling, as seen by Supabase's gateway (for per-visitor limits). Stored hashed.
create or replace function public.site_caller_key()
returns text
language sql
stable
set search_path = public
as $$
  select md5(coalesce(
    nullif(current_setting('request.headers', true)::json->>'cf-connecting-ip', ''),
    nullif(trim(split_part(current_setting('request.headers', true)::json->>'x-forwarded-for', ',', 1)), ''),
    'unknown'));
$$;
revoke all on function public.site_caller_key() from public, anon, authenticated;

-- 1. Upload groups -----------------------------------------------------------
create table if not exists public.site_upload_batches (
  batch uuid primary key default gen_random_uuid(),
  files int not null check (files between 1 and 25),
  caller text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists site_upload_batches_created on public.site_upload_batches (created_at desc);
alter table public.site_upload_batches enable row level security;
-- No policies: only the security definer functions below read or write it.

create or replace function public.site_open_upload_batch(p_files int)
returns uuid
language plpgsql
volatile
security definer
set search_path = public, storage
as $$
declare
  v_batch uuid;
  v_caller text := public.site_caller_key();
begin
  if p_files is null or p_files < 1 or p_files > 25 then
    raise exception 'Send up to 25 photos at a time.' using errcode = '22023';
  end if;
  delete from public.site_upload_batches where created_at < now() - interval '2 days';
  if (select count(*) from public.site_upload_batches
       where caller = v_caller and created_at > now() - interval '1 hour') >= 12 then
    raise exception 'That''s a lot of photos for one hour. Please send the rest a little later.';
  end if;
  if (select count(*) from public.site_upload_batches where created_at > now() - interval '1 hour') >= 80 then
    raise exception 'Lots of photos are arriving right now. Please try again in an hour.';
  end if;
  if (select coalesce(sum((o.metadata->>'size')::bigint), 0) from storage.objects o
       where o.bucket_id = 'site-submissions') > 400 * 1024 * 1024 then
    raise exception 'Our review queue is full right now. Please try again later.';
  end if;
  insert into public.site_upload_batches (files, caller) values (p_files, v_caller) returning batch into v_batch;
  return v_batch;
end;
$$;
revoke all on function public.site_open_upload_batch(int) from public;
grant execute on function public.site_open_upload_batch(int) to anon, authenticated;

-- Storage check for one visitor upload: incoming/<open group>/<file>.
create or replace function public.site_can_upload(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, storage
as $$
declare
  parts text[] := string_to_array(p_name, '/');
  b public.site_upload_batches%rowtype;
begin
  if coalesce(array_length(parts, 1), 0) <> 3 or parts[1] <> 'incoming' or coalesce(parts[3], '') = ''
     or parts[2] !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  select * into b from public.site_upload_batches
   where batch = parts[2]::uuid and created_at > now() - interval '3 hours';
  if not found then
    return false;
  end if;
  if exists (select 1 from public.site_photo_submissions s where s.batch = b.batch) then
    return false;
  end if;
  if (select count(*) from storage.objects o
       where o.bucket_id = 'site-submissions' and o.name like 'incoming/' || parts[2] || '/%') >= b.files * 2 then
    return false;
  end if;
  if (select coalesce(sum((o.metadata->>'size')::bigint), 0) from storage.objects o
       where o.bucket_id = 'site-submissions') > 450 * 1024 * 1024 then
    return false;
  end if;
  return true;
end;
$$;
revoke all on function public.site_can_upload(text) from public;
grant execute on function public.site_can_upload(text) to anon, authenticated;

drop policy if exists site_submissions_public_insert on storage.objects;
create policy site_submissions_public_insert on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'site-submissions' and public.site_can_upload(name));

-- 3. Review notes on submissions (set by the approval check) ------------------
alter table public.site_photo_submissions add column if not exists review_note text;
drop policy if exists site_photo_submissions_editor_update on public.site_photo_submissions;
create policy site_photo_submissions_editor_update on public.site_photo_submissions
  for update to authenticated using ((select public.site_is_editor())) with check ((select public.site_is_editor()));

-- Registering a group: same as before, plus the group must have been opened,
-- and a file can't be listed twice.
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
  if jsonb_array_length(p_items) > 25 then
    raise exception 'Too many photos in one request.';
  end if;
  if not exists (select 1 from public.site_upload_batches where batch = p_batch) then
    raise exception 'Upload not found.';
  end if;
  if (select count(*) from public.site_photo_submissions) + jsonb_array_length(p_items) > 1000 then
    raise exception 'Our review queue is full right now. Please try again later.';
  end if;
  if exists (select 1 from public.site_photo_submissions where batch = p_batch) then
    raise exception 'Already submitted.';
  end if;
  if (select count(distinct x->>'path') from jsonb_array_elements(p_items) x) <> jsonb_array_length(p_items) then
    raise exception 'Upload not found.';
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

-- 2. Abandoned uploads: files in the submissions bucket that were never sent
--    for review (older than 3 hours). Editors remove them through the Storage API.
create or replace function public.site_abandoned_uploads()
returns table (name text, size bigint)
language plpgsql
stable
security definer
set search_path = public, storage
as $$
begin
  if not public.site_is_editor() then
    raise exception 'forbidden' using errcode = '28000';
  end if;
  return query
  select o.name, coalesce((o.metadata->>'size')::bigint, 0)
    from storage.objects o
   where o.bucket_id = 'site-submissions'
     and o.created_at < now() - interval '3 hours'
     and not exists (select 1 from public.site_photo_submissions s
                      where s.path = o.name or s.original_path = o.name)
   order by o.created_at
   limit 1000;
end;
$$;
revoke all on function public.site_abandoned_uploads() from public, anon;
grant execute on function public.site_abandoned_uploads() to authenticated;

-- 4. Newsletter signup -------------------------------------------------------
create or replace function public.site_subscribe(p_email text, p_source text default 'website')
returns boolean
language plpgsql
volatile
security definer
set search_path = public
as $$
declare v_email text := lower(trim(p_email));
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then
    raise exception 'invalid email' using errcode = '22023';
  end if;
  if (select count(*) from public.site_subscribers where created_at > now() - interval '1 hour') >= 200 then
    raise exception 'busy' using errcode = '53400';
  end if;
  -- Someone who unsubscribed stays unsubscribed: a form can't opt them back in.
  insert into public.site_subscribers (email, source)
  values (v_email, coalesce(nullif(substring(coalesce(p_source, '') from '^[a-z0-9-]{1,40}$'), ''), 'website'))
  on conflict (lower(email)) do nothing;
  return true;
end;
$$;
revoke execute on function public.site_subscribe(text, text) from public;
grant execute on function public.site_subscribe(text, text) to anon, authenticated;

-- 5. Admin sign-in attempts --------------------------------------------------
-- The website's server records failed sign-ins by email and visitor address
-- (both hashed) and refuses new tries after too many recent failures.
create table if not exists public.site_auth_failures (
  id bigint generated always as identity primary key,
  email_key text not null,
  ip_key text not null,
  at timestamptz not null default now()
);
create index if not exists site_auth_failures_at on public.site_auth_failures (at desc);
alter table public.site_auth_failures enable row level security;
-- No policies: only the functions below touch it.

create or replace function public.site_auth_allowed(p_email text, p_ip text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select (select count(*) from public.site_auth_failures
           where ip_key = md5(coalesce(p_ip, '')) and at > now() - interval '15 minutes') < 20
     and (select count(*) from public.site_auth_failures
           where ip_key = md5(coalesce(p_ip, '')) and email_key = md5(lower(trim(coalesce(p_email, ''))))
             and at > now() - interval '15 minutes') < 6;
$$;
revoke all on function public.site_auth_allowed(text, text) from public;
grant execute on function public.site_auth_allowed(text, text) to anon, authenticated;

create or replace function public.site_auth_failed(p_email text, p_ip text)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  delete from public.site_auth_failures where at < now() - interval '1 day';
  if (select count(*) from public.site_auth_failures) < 50000 then
    insert into public.site_auth_failures (email_key, ip_key)
    values (md5(lower(trim(coalesce(p_email, '')))), md5(coalesce(p_ip, '')));
  end if;
end;
$$;
revoke all on function public.site_auth_failed(text, text) from public;
grant execute on function public.site_auth_failed(text, text) to anon, authenticated;

-- 6. Public events feed: only the calendar's window (about 2 months back, ~13 ahead).
create or replace function public.site_public_events(p_from date, p_to date)
returns table (
  id uuid, date date, name text, lesson_start text, social_start text,
  lesson_teacher text, topic text, level text, description text, meetup_url text
)
language sql
stable
security definer
set search_path = public
as $$
  with w as (
    select greatest(p_from, public.site_today() - 70) as f,
           least(p_to, public.site_today() + 400) as t
  )
  select e.id, e.date, e.name, e.lesson_start, e.social_start, e.lesson_teacher,
         coalesce(n.topic, ''), coalesce(n.level, 'All levels'),
         coalesce(n.description, ''), n.meetup_url
    from w, public.events e
    left join public.site_event_notes n on n.event_id = e.id
   where e.date between w.f and w.t
     and coalesce(n.hidden, false) = false
  union all
  select p.id, p.date, p.name, p.lesson_start, p.social_start, p.lesson_teacher,
         p.topic, p.level, p.description, p.meetup_url
    from w, public.site_planned_events p
   where p.door_event_id is null and p.hidden = false
     and p.date between w.f and w.t
     and not exists (select 1 from public.events e2 where e2.date = p.date)
   order by 2;
$$;
revoke execute on function public.site_public_events(date, date) from public;
grant execute on function public.site_public_events(date, date) to anon, authenticated;
