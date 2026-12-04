-- Newsletter sending ("The Weekly Rundown").
--
-- Editors write a newsletter in Admin > Newsletter. The website renders it to
-- email HTML and stores it on the row; the `site-newsletter` Edge Function then
-- sends one copy per active subscriber through Resend (the door app's existing
-- RESEND_API_KEY), recording each recipient in site_newsletter_sends so a send
-- can resume without emailing anyone twice.
--
-- Every email carries a personal unsubscribe link (/unsubscribe?t=<token>) and
-- one-click List-Unsubscribe headers. Unsubscribing is final for the signup
-- forms (site_subscribe never re-activates anyone); only the person holding the
-- link, or an editor, can turn it back on.

-- 1. Personal unsubscribe tokens ---------------------------------------------
alter table public.site_subscribers add column if not exists unsub_token uuid not null default gen_random_uuid();
alter table public.site_subscribers add column if not exists unsubscribed_at timestamptz;
create unique index if not exists site_subscribers_unsub_token_idx on public.site_subscribers (unsub_token);

-- 2. Newsletters ---------------------------------------------------------------
create table if not exists public.site_newsletters (
  id uuid primary key default gen_random_uuid(),
  subject text not null default '' check (length(subject) <= 200),
  preview text not null default '' check (length(preview) <= 200),
  body text not null default '' check (length(body) <= 50000),
  include_events boolean not null default true,
  -- Rendered by the website just before a test or real send. Contains the
  -- placeholder {{unsubscribe_url}}, filled in per recipient.
  html text,
  text_body text,
  -- draft: editable. sending: a send is running. partial: stopped part way
  -- (time limit or an error), can be resumed. sent: done.
  status text not null default 'draft' check (status in ('draft', 'sending', 'partial', 'sent')),
  recipients int not null default 0,
  sent_count int not null default 0,
  failed_count int not null default 0,
  last_error text,
  created_by text,
  sent_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  started_at timestamptz,
  sent_at timestamptz
);
drop trigger if exists site_newsletters_touch on public.site_newsletters;
create trigger site_newsletters_touch before update on public.site_newsletters for each row execute function public.site_touch_updated_at();

create table if not exists public.site_newsletter_sends (
  newsletter_id uuid not null references public.site_newsletters (id) on delete cascade,
  subscriber_id uuid not null references public.site_subscribers (id) on delete cascade,
  email text not null,
  -- queued: handed to Resend, outcome unknown (never retried, to avoid doubles).
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  resend_id text,
  error text,
  created_at timestamptz not null default now(),
  primary key (newsletter_id, subscriber_id)
);
create index if not exists site_newsletter_sends_status_idx on public.site_newsletter_sends (newsletter_id, status);

alter table public.site_newsletters enable row level security;
alter table public.site_newsletter_sends enable row level security;

-- Editors read everything; they can create drafts and change or delete only
-- drafts. Sending (status changes, counts, send rows) is done by the Edge
-- Function with the service role.
drop policy if exists site_newsletters_read on public.site_newsletters;
create policy site_newsletters_read on public.site_newsletters for select to authenticated using ((select public.site_is_editor()));
drop policy if exists site_newsletters_insert on public.site_newsletters;
create policy site_newsletters_insert on public.site_newsletters for insert to authenticated with check ((select public.site_is_editor()) and status = 'draft');
drop policy if exists site_newsletters_update on public.site_newsletters;
create policy site_newsletters_update on public.site_newsletters for update to authenticated
  using ((select public.site_is_editor()) and status = 'draft')
  with check ((select public.site_is_editor()) and status = 'draft');
drop policy if exists site_newsletters_delete on public.site_newsletters;
create policy site_newsletters_delete on public.site_newsletters for delete to authenticated using ((select public.site_is_editor()) and status = 'draft');

drop policy if exists site_newsletter_sends_read on public.site_newsletter_sends;
create policy site_newsletter_sends_read on public.site_newsletter_sends for select to authenticated using ((select public.site_is_editor()));

-- 3. Unsubscribe by token (public: the token is the proof) -------------------
-- Masked address and status for the unsubscribe page.
create or replace function public.site_unsubscribe_lookup(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
           'email', left(split_part(email, '@', 1), 1) || '***@' || split_part(email, '@', 2),
           'status', status)
    from public.site_subscribers
   where unsub_token = p_token;
$$;
revoke execute on function public.site_unsubscribe_lookup(uuid) from public;
grant execute on function public.site_unsubscribe_lookup(uuid) to anon, authenticated;

-- p_on = false unsubscribes; p_on = true undoes it (from the same link).
create or replace function public.site_set_subscription(p_token uuid, p_on boolean)
returns boolean
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  if p_on then
    update public.site_subscribers
       set status = 'active', unsubscribed_at = null
     where unsub_token = p_token and status = 'unsubscribed';
  else
    update public.site_subscribers
       set status = 'unsubscribed', unsubscribed_at = now()
     where unsub_token = p_token and status in ('active', 'pending');
  end if;
  return exists (select 1 from public.site_subscribers where unsub_token = p_token);
end;
$$;
revoke execute on function public.site_set_subscription(uuid, boolean) from public;
grant execute on function public.site_set_subscription(uuid, boolean) to anon, authenticated;
