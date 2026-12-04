@AGENTS.md

# Warehouse Swing website

Public website, link hub and admin CMS for Warehouse Swing, a weekly Modern Swing lesson and social in Wixom, MI.
Live at **https://warehouseswing.com**. It shares one Supabase project with the door/check-in app ("the door app",
repo `~/waiver`), which owns events, staff, pricing, waivers and check-ins.

## Golden rules

1. **Only touch `site_*` objects in the database.** Tables, functions, storage buckets and cron jobs the website owns
   all start with `site_`. Never change the door app's tables, functions, policies or data without asking the owner
   first. The one approved exception so far: `set_active_event` (see "Door app integration").
2. **Database changes go in a new file in `supabase/migrations/`** (`YYYYMMDDHHMMSS_site_<what>.sql`), applied to
   Supabase and committed. Prefer additive changes and `create or replace`; a `drop function` needs owner sign-off.
3. **No em-dashes in any copy or generated content** (owner preference). Use colons, commas or periods.
4. **Supabase rejects `UPDATE`/`DELETE` without a `WHERE` clause** when called through the API (safe-update guard).
   Always add a `WHERE`, even when updating "every" row (e.g. `where is_active or id = $1`).
5. Admins sign in with their **door app staff account**. Anything that changes auth affects door staff too.
6. Ask before deploying to production or changing DNS, Vercel, or Supabase auth settings.

## Stack

- **Next.js 16.4.6** (App Router, Turbopack) with `cacheComponents: true` and `partialPrefetching: true`.
  Read `node_modules/next/dist/docs/` before using unfamiliar APIs (see AGENTS.md).
  - Middleware lives in `src/proxy.ts` (Next 16 name). It guards `/admin/*`.
  - Data functions use `"use cache"` + `cacheTag("site")` + `cacheLife(...)`. Admin writes call `updateTag(SITE_TAG)`;
    actions that only need the current page re-rendered call `refresh()` from `next/cache`.
  - Anything reading cookies, `searchParams` or `usePathname` must sit inside `<Suspense>`.
  - Page props: `PageProps<"/route">`, layouts: `LayoutProps<"/route">` (types generated at build; run `npm run build`
    if a new route's type is missing).
- **React 19.3**, server actions with `useActionState`; `useFormStatus` for pending buttons.
- **Tailwind v4** (`@theme inline` tokens in `src/app/globals.css`). Base element styles must stay inside
  `@layer base` or they override utilities. Admin input style is the `field` utility.
- **Supabase** via `@supabase/ssr` 0.12 / `supabase-js` 2.119. Clients in `src/lib/supabase/`:
  `public.ts` (anon, for cached public reads), `server.ts` (cookie session, admin), `browser.ts` (client uploads).
- **sharp** for server-side image conversion (`src/lib/webp.ts`).
- Hosting: **Vercel** project `warehouse-swing` (`prj_nFpGOyYFPdFh6BtqfC7xM7SHjcg6`, team `team_WUZNDEwttJas6oQmxOFg6qRt`).

## Run, check, ship

```bash
npm install
cp .env.example .env.local      # shared Supabase project; publishable key is browser-safe
npm run dev                     # http://localhost:3000
npx tsc --noEmit && npm run lint && npm run build   # all three must pass before committing
```

Env vars (set for Production, Preview and Development in Vercel): `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL=https://warehouseswing.com`.

**Branches and deploys**
- Work on `website-v1`. Every push builds a Vercel preview at
  `warehouse-swing-git-website-v1-metzaves-projects.vercel.app` (behind Vercel login; make a share link to show it).
- Production deploys from `main`. Ship by opening a PR `website-v1 -> main`; the owner merges it on GitHub.
- End commit messages with the `Co-Authored-By` / `Claude-Session` lines the session provides.

**Working copies.** The repo lives at `~/Documents/GitHub/wws-website/wixom-warehouse-swing` (in iCloud). A second,
non-git mirror at `~/Documents/GitHub/wws-website/site` is kept identical to it; update both. iCloud evicts files, so
reads can fail with "Resource deadlock avoided" until the file is downloaded, and git can time out writing
`.git/index.lock`. If a commit times out, check for a stale lock and simply retry.

## Domain and DNS

- Registrar and DNS: **Squarespace Domains** (Google Domains nameservers).
- `warehouseswing.com`: A records `216.198.79.1` and `64.29.17.1` (Vercel).
- `www`: CNAME `c56f008d230abf5f.vercel-dns-017.com`; Vercel redirects www to the apex (308).
- **Do not touch** the email records: Proton Mail MX/DKIM/SPF/verification, DMARC, Resend (`resend._domainkey`),
  Amazon SES (`send` MX/SPF), Apple verification TXT. Contact address is `support@warehouseswing.com` (Proton).

## Map of the code

| Area | Path | Notes |
| --- | --- | --- |
| Public pages | `src/app/(site)/` | Home, calendar, moves (+ `[slug]`), about, photos, FAQ + pricing, contact, waiver, code-of-conduct |
| Link hub | `src/app/links/` | Linktree-style page, no nav/footer; buttons from Settings |
| Calendar feeds | `src/app/calendar.ics`, `src/app/event.ics` | Subscribe / add-to-calendar files |
| Admin | `src/app/admin/(panel)/` | Dashboard, events, moves, FAQs, instructors, photos, waiver, subscribers, settings |
| Admin auth | `src/app/admin/{login,forgot,reset-password,auth/callback}` | Signed-out pages, framed by `AuthCard.tsx` |
| Server actions | `src/app/admin/actions.ts` | Every admin write; each starts with `requireEditor()` |
| Data reads | `src/lib/data.ts` | Cached public reads, `DEFAULT_SETTINGS`, `venue()` address helper |
| Types | `src/lib/types.ts` | `SiteSettings`, `SiteEvent`, `Photo`, `MeetupDefaults`, ... |
| Meetup/Facebook text | `src/lib/crosspost.ts`, `src/lib/meetup-defaults.ts` | Builds the copy-and-paste post |
| Dates | `src/lib/dates.ts` | Always America/Detroit; `todayIso()`, `fmt12()` |
| Image conversion | `src/lib/webp.ts` | Upright (EXIF) 2000px WebP via sharp |
| Admin UI kit | `src/components/admin/fields.tsx`, `forms.tsx` | `Field`, `Area`, `Panel`, `ActionForm`, `PendingButton`, `ConfirmButton`, `ImageUpload` |
| Favicon sources | `design/` | `favicon.ico` holds a simplified 16px drawing plus 32/48px; `apple-icon.png` 180px |

## Database (shared Supabase project `rmnafshkfauzvrimiwrv`, us-east-2, free plan)

**Website tables:** `site_settings` (one row `default`, JSON: tagline, email, address, schedule, links, customLinks,
monthlyPass, meetup defaults), `site_moves`, `site_move_prereqs`, `site_faqs`, `site_instructors`, `site_photos`,
`site_photo_submissions`, `site_upload_batches`, `site_auth_failures`, `site_event_notes` (topic/level/description/Meetup link/hidden per door event),
`site_planned_events`, `site_closures` (skipped Tuesdays), `site_subscribers` (with a personal `unsub_token`),
`site_newsletters`, `site_newsletter_sends` (one row per recipient per newsletter).

**Website functions:** `site_is_editor()` (wraps the door app's `staff_can('editWebsite')`; used by public read
policies, so it must stay executable by `anon`), `site_public_events`, `site_public_pricing`, `site_public_waiver`,
`site_subscribe`, `site_open_upload_batch`, `site_submit_photos`, `site_auth_allowed`/`site_auth_failed` (public; `site_can_upload` backs the upload storage policy); `site_admin_events`, `site_admin_events_post`, `site_admin_waiver`,
`site_event_templates`, `site_publish_waiver`, `site_abandoned_uploads` (editors); `site_release_due_events`, `site_auto_live_tonight` (cron);
`site_today()` (Detroit date); `site_unsubscribe_lookup`, `site_set_subscription` (public, by unsubscribe token).

**Edge Function:** `site-newsletter` (`supabase/functions/`, Deno, deploy with verify_jwt off; it checks
`site_is_editor` itself). Uses the door app's `RESEND_API_KEY`; optional `NEWSLETTER_FROM`, `NEWSLETTER_REPLY_TO`,
`SITE_URL`. Excluded from the Next type check and lint.

**Storage:** `site-media` (public, 15 MB/file, editor uploads) and `site-submissions` (private, visitor uploads
land in `incoming/<batch>/`, editors review).

**Cron (pg_cron):** `site-release-events` at :07 every hour, `site-auto-live` at :12 every hour.
(`ws-nightly` belongs to the door app.)

Security functions check permissions inside and are `security definer` with `set search_path = public`.
The Supabase security advisor's warnings about public `site_*` functions are expected.

## Door app integration

- **Who can edit:** owners always; managers by default; door staff only if granted `editWebsite` in the door app.
  Publishing the waiver needs `editVenue`.
- **Events lifecycle:**
  1. Admins plan nights in the website editor (`/admin/events/new`, styled after the door app's Create event form).
     Planned nights live in `site_planned_events` and show on the public calendar immediately.
  2. `site_release_due_events` (hourly) copies each night into the door app's `events` table **7 days out**, with
     price, capacity, enforce_capacity, teachers, night type and the night type's studio split, plus
     `site_event_notes`. Nights arrive **not live** (`is_active = false`) because the kiosk always follows the newest
     live night. Once released, the door app owns times, price and check-ins.
  3. `site_auto_live_tonight` (hourly) switches a released night live on its own date from **6 PM Detroit** (3 PM until 2026-12-04), once,
     unless another night for that date is already live. Logged in `audit_log` as "Website (auto-live)".
  - Regular Tuesdays appear on the public calendar even with nothing planned; closures remove them.
- **Night types** come from the door app's `venue_settings.data.eventDefaults`.
- **Prices** shown on the site come from the door app's pricing tiers. The door app keeps `events.price` and
  `price_cents` in sync with a trigger; set `price_cents`.
- **Waiver:** the website reads and publishes the door app's waiver in its own format (versioned; past signatures keep
  their version). The waiver's legal text intentionally keeps its original wording.
- **Approved door app change:** `set_active_event` got a `WHERE` clause (2026-12-01) because the safe-update guard
  broke the console's live switch. Its migration file is in the door app repo:
  `supabase/migrations/20261202000100_set_active_event_where_clause.sql`.

## Feature notes and gotchas

- **Photos:** gallery shows WebP; the download button serves the full-res original (`?download=` on the public URL).
  Visitors upload via "Send us your photos" (no count limit, sent in groups of 25, three at a time); files over
  15 MB are re-encoded as JPEG in the browser (capped near 16 MP for iOS canvas limits). Everything waits in the
  review queue (max 1,000 pending) until approved in admin. Approval makes the WebP **on the server** with sharp.
  Each group of 25 is opened first with `site_open_upload_batch` (12 groups per visitor per hour, 80 overall, submissions
  bucket capped near 450 MB); storage refuses files outside an open group. Approval checks the visitor's preview matches
  the original (`sameImage`) and flags mismatches; download copies are re-saved without EXIF/GPS (`cleanOriginal`,
  files named `clean-*`). Admin > Photos can clear abandoned uploads.
- **Safari uploads:** never pass a `Blob`/`File` to `storage.upload()`; supabase-js wraps it in a blank-named form
  field that Safari drops ("No content provided"). Pass `await blob.arrayBuffer()` with `contentType`.
- **Safari can't encode WebP** in canvas (it silently returns PNG). Make WebP on the server only.
- **Meetup and Facebook:** neither allows automatic event creation (Meetup's API needs paid Pro; Facebook removed
  event creation from its API). Each night has a "Post to Meetup & Facebook" panel with copy-ready title, date,
  location and details (bold headings on paste) and a box to save the Meetup link back. On Meetup and Facebook nights
  are billed as "Modern Swing" (so they aren't mistaken for East or West Coast Swing); the website keeps its own
  names. Wording defaults are editable in Admin > Settings > Meetup & Facebook posts.
- **Admin password reset:** `/admin/forgot` sends the email from the browser (PKCE), so the link must be opened in the
  same browser. The link lands on `/admin/auth/callback`, then `/admin/reset-password`. Requires
  `https://warehouseswing.com/admin/auth/callback` in Supabase Auth > URL Configuration > Redirect URLs; the Site URL
  stays the door app so its own resets keep working.
- **Venue:** The Warehouse, 28243 Beck Rd, **Unit B2**, Wixom, MI 48393 (editable in Settings; `src/lib/ics.ts` has a
  fallback copy). Payment at the door: cash, Venmo or card.
- **Instructors:** first names only, in order Grant (Owner, Instructor), Rhythm and Zack (Organizer, Instructor),
  Austin, Cierra, Mack. Bios and photos still to come.
- **Newsletter:** Admin > Newsletter writes "The Weekly Rundown": live preview, optional next 4 nights from the
  calendar, test send to yourself, then send to all active subscribers. The website renders the HTML
  (`src/lib/newsletter.ts`) into `site_newsletters.html` with an `{{unsubscribe_url}}` placeholder; the Edge Function
  sends 100 per Resend batch call, records every recipient first (no double sends on resume), and stops after
  ~110 s so the admin action calls it again. Every email has a personal `/unsubscribe?t=` link plus one-click
  `List-Unsubscribe` headers (`/unsubscribe/one-click`, POST only). Unsubscribed people are never re-added by the
  signup forms. Bounces are not tracked yet (would need a Resend webhook).
- Times: always format and compare in America/Detroit (`src/lib/dates.ts`, `site_today()`).

## Open items

- Merge PR #3 (admin password reset + auto-live migration file) and add the Redirect URL above in Supabase.
- Door app venue settings still say suite "Studio B2" and ZIP 94607; owner to decide whether to update to Unit B2 / 48393.
- Copy to confirm with the owner: About page story, 7:00 advanced lesson, "door with the blue light", 7:20 arrival.
- Instructor bios/photos, move videos, door app waiver signing link (Settings) still to add.
- Newsletter: apply `20261204130000_site_newsletter.sql`, deploy `site-newsletter`, send a test. Bounce tracking via a
  Resend webhook is a possible follow-up.
- Door app migration file for the `set_active_event` fix is not yet committed in the door app repo.
