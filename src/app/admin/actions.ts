"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { bool, num, parsePairs, requireEditor, str, url } from "@/lib/admin";
import { refreshAdmin, siteChanged } from "@/lib/admin-api";
import { getSettings, getUpcoming, venue } from "@/lib/data";
import { renderNewsletter } from "@/lib/newsletter";
import { DEFAULT_MEETUP } from "@/lib/meetup-defaults";
import { todayIso } from "@/lib/dates";
import { cleanOriginal, sameImage, toGalleryWebp } from "@/lib/webp";
import { serverClient } from "@/lib/supabase/server";
import { publicClient } from "@/lib/supabase/public";
import { SUPABASE_URL } from "@/lib/supabase/env";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://warehouseswing.com").replace(/\/$/, "");
import { CATEGORIES, DIFFICULTIES, LEVELS } from "@/lib/types";

export type FormState = { ok: boolean; message: string; id?: string } | null;

const done = (message = "Saved. The live site is updated."): FormState => {
  siteChanged();
  return { ok: true, message };
};
const fail = (error: { message: string } | null, fallback = "Could not save."): FormState => ({
  ok: false,
  message: error?.message ? `${fallback} ${error.message}` : fallback,
});

/* ---------- auth ---------- */

/** The visitor's address as Vercel reports it (Vercel sets this header itself). */
async function visitorIp() {
  const h = await headers();
  return (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
}

export async function signIn(_prev: FormState, form: FormData): Promise<FormState> {
  const email = str(form, "email", 254);
  const ip = await visitorIp();
  // Slow down password guessing: Supabase sees every sign-in as coming from
  // Vercel, so its own per-address limit doesn't apply here.
  const gate = await publicClient().rpc("site_auth_allowed", { p_email: email, p_ip: ip });
  if (gate.data === false) return { ok: false, message: "Too many tries. Wait 15 minutes, or reset your password." };
  const sb = await serverClient();
  const { error } = await sb.auth.signInWithPassword({ email, password: String(form.get("password") ?? "") });
  if (error) {
    await publicClient().rpc("site_auth_failed", { p_email: email, p_ip: ip });
    return { ok: false, message: "That email and password didn't match." };
  }
  // Same first-login step the door app runs: links the staff row to this login by email.
  await sb.rpc("get_my_staff_profile");
  const { data: ok } = await sb.rpc("site_is_editor");
  if (!ok) {
    await sb.auth.signOut();
    return { ok: false, message: "This account isn't allowed to edit the website. Ask an owner to grant access." };
  }
  redirect("/admin");
}

/** Final step of a password reset: the email link already signed this browser in. */
export async function setNewPassword(_prev: FormState, form: FormData): Promise<FormState> {
  const password = String(form.get("password") ?? "");
  if (password.length < 10) return { ok: false, message: "Use at least 10 characters." };
  if (password !== String(form.get("confirm") ?? "")) return { ok: false, message: "The two passwords don't match." };
  const sb = await serverClient();
  const { data } = await sb.auth.getUser();
  if (!data.user) return { ok: false, message: "This reset link has expired. Request a new one from the sign-in page." };
  const { error } = await sb.auth.updateUser({ password });
  if (error) {
    if (/same|different/i.test(error.message)) return { ok: false, message: "Choose a password you haven't used before." };
    if (/weak|pwned|leaked/i.test(error.message)) return { ok: false, message: "That password is too easy to guess. Try a longer one." };
    return { ok: false, message: error.message };
  }
  // Editors go straight to admin; door-only staff are signed out with a note.
  await sb.rpc("get_my_staff_profile");
  const { data: ok } = await sb.rpc("site_is_editor");
  if (!ok) {
    await sb.auth.signOut();
    redirect("/admin/login?reset=done");
  }
  redirect("/admin");
}

export async function signOut() {
  const sb = await serverClient();
  await sb.auth.signOut();
  redirect("/admin/login");
}

/* ---------- events ---------- */

export async function saveEventNotes(_prev: FormState, form: FormData): Promise<FormState> {
  const sb = await requireEditor();
  const level = str(form, "level");
  const { error } = await sb.from("site_event_notes").upsert({
    event_id: str(form, "event_id"),
    topic: str(form, "topic", 120),
    level: (LEVELS as readonly string[]).includes(level) ? level : "All levels",
    description: str(form, "description", 2000),
    ...(form.has("meetup_url") ? { meetup_url: url(form, "meetup_url") } : {}),
    hidden: bool(form, "hidden"),
  });
  return error ? fail(error) : done();
}

export async function addClosure(_prev: FormState, form: FormData): Promise<FormState> {
  const sb = await requireEditor();
  const date = str(form, "date", 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, message: "Pick a date." };
  if (date < todayIso()) return { ok: false, message: "That date has already passed." };
  const { error } = await sb.from("site_closures").upsert({ date, reason: str(form, "reason", 200) });
  return error ? fail(error) : done("Night removed from the public calendar.");
}

export async function removeClosure(form: FormData) {
  const sb = await requireEditor();
  await sb.from("site_closures").delete().eq("date", str(form, "date", 10));
  siteChanged();
}

/* ---------- planned events (website-created nights) ---------- */

function to12h(t: string, fallback: string) {
  const m = t.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallback;
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
}

function weekdayDates(start: string, days: number[], until: string) {
  const out: string[] = [];
  const d = new Date(`${start}T12:00:00Z`);
  const end = new Date(`${until}T12:00:00Z`);
  while (d <= end && out.length < 100) {
    if (days.includes(d.getUTCDay())) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out.length ? out : [start];
}

export async function savePlannedEvent(_prev: FormState, form: FormData): Promise<FormState> {
  const sb = await requireEditor();
  const id = str(form, "id");
  const date = str(form, "date", 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, message: "Pick a date." };
  if (date < todayIso()) return { ok: false, message: "That date has already passed." };
  const name = str(form, "name", 120);
  if (!name) return { ok: false, message: "Give the night a name." };
  const level = str(form, "level");
  const row = {
    name,
    night_type: str(form, "night_type", 40) || null,
    doors_open: to12h(str(form, "doors_open", 5), "7:00 PM"),
    lesson_start: to12h(str(form, "lesson_start", 5), ""),
    social_start: to12h(str(form, "social_start", 5), "7:45 PM"),
    lesson_teacher: str(form, "lesson_teacher", 200),
    capacity: Math.max(1, Math.round(num(form, "capacity", 100))),
    price_cents: Math.max(0, Math.round(num(form, "price", 10) * 100)),
    topic: str(form, "topic", 120),
    level: (LEVELS as readonly string[]).includes(level) ? level : "All levels",
    description: str(form, "description", 2000),
    hidden: bool(form, "hidden"),
    enforce_capacity: bool(form, "enforce_capacity"),
    // Only when the form has the field; the post-to-Meetup panel can also set it.
    ...(form.has("meetup_url") ? { meetup_url: url(form, "meetup_url") } : {}),
  };

  if (id) {
    const [clash, door] = await Promise.all([
      sb.from("site_planned_events").select("id").eq("date", date).neq("id", id).limit(1),
      sb.rpc("site_admin_events", { p_from: date, p_to: date }),
    ]);
    if (clash.data?.length) return { ok: false, message: "Another planned night is already on that date." };
    // Moving onto a door app night would overwrite that night's website notes when it's sent.
    if ((door.data as unknown[] | null)?.length) return { ok: false, message: "The door app already has a night on that date." };
    const { data: updated, error } = await sb.from("site_planned_events").update({ ...row, date }).eq("id", id).select("id");
    if (error) return fail(error);
    if (!updated?.length) return { ok: false, message: "This night was already sent to the door app, so edit it there instead." };
  } else {
    // Recurring: every chosen weekday from the first date through "until" (100 max), like the door app.
    const days = form
      .getAll("days")
      .map(Number)
      .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
    const until = str(form, "until", 10);
    const dates = days.length && /^\d{4}-\d{2}-\d{2}$/.test(until) ? weekdayDates(date, days, until) : [date];
    // Skip dates that already have a night, planned here or in the door app.
    const [planned, door] = await Promise.all([
      sb.from("site_planned_events").select("date").in("date", dates),
      sb.rpc("site_admin_events", { p_from: dates[0], p_to: dates.at(-1)! }),
    ]);
    if (planned.error) return fail(planned.error);
    const taken = new Set([...(planned.data ?? []).map((r) => r.date as string), ...((door.data ?? []) as { date: string }[]).map((r) => r.date)]);
    const fresh = dates.filter((d) => !taken.has(d));
    if (!fresh.length) return { ok: false, message: "Every one of those dates already has a night." };
    const { data: inserted, error } = await sb.from("site_planned_events").insert(fresh.map((d) => ({ ...row, date: d }))).select("id");
    if (error) return fail(error);
    const skipped = dates.length - fresh.length;
    const { data: released } = await sb.rpc("site_release_due_events");
    siteChanged();
    return {
      ok: true,
      // A single new night opens its page next, where it can be posted to Meetup and Facebook.
      id: inserted?.length === 1 ? (inserted[0].id as string) : undefined,
      message:
        `Added ${fresh.length} night${fresh.length === 1 ? "" : "s"}` +
        (skipped ? `, skipped ${skipped} date${skipped === 1 ? "" : "s"} that already had one` : "") +
        (released ? `. ${released} within a week went to the door app now.` : "."),
    };
  }
  const { data: released } = await sb.rpc("site_release_due_events");
  return done(released ? "Saved, and sent to the door app (it's within a week)." : "Saved. The live site is updated.");
}

export async function deletePlannedEvent(form: FormData) {
  const sb = await requireEditor();
  await sb.from("site_planned_events").delete().eq("id", str(form, "id"));
  siteChanged();
  redirect(`/admin/events?msg=${encodeURIComponent("Night deleted.")}`);
}

/* ---------- moves ---------- */

function slugify(s: string) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export async function saveMove(_prev: FormState, form: FormData): Promise<FormState> {
  const sb = await requireEditor();
  const id = str(form, "id");
  const name = str(form, "name", 80);
  if (!name) return { ok: false, message: "Give the move a name." };
  const category = str(form, "category");
  const difficulty = str(form, "difficulty");
  if (!(CATEGORIES as readonly string[]).includes(category)) return { ok: false, message: "Pick a category." };
  if (!(DIFFICULTIES as readonly string[]).includes(difficulty)) return { ok: false, message: "Pick a level." };

  const row = {
    name,
    slug: slugify(str(form, "slug") || name),
    category,
    difficulty,
    counts: Math.min(32, Math.max(1, Math.round(num(form, "counts", 6)))),
    summary: str(form, "summary", 600),
    steps: str(form, "steps", 6000)
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean),
    count_rows: parsePairs(str(form, "count_rows", 3000), "c", "t"),
    mistakes: parsePairs(str(form, "mistakes", 6000), "w", "f"),
    video_url: url(form, "video_url"),
    featured: bool(form, "featured"),
    published: bool(form, "published"),
    sort: Math.round(num(form, "sort", 0)),
  };

  const res = id ? await sb.from("site_moves").update(row).eq("id", id).select("id").single() : await sb.from("site_moves").insert(row).select("id").single();
  if (res.error) return fail(res.error, res.error.code === "23505" ? "That URL slug is already used." : "Could not save.");
  const moveId = res.data.id as string;

  const prereqs = form.getAll("prereqs").map(String).filter((p) => p && p !== moveId);
  const del = await sb.from("site_move_prereqs").delete().eq("move_id", moveId);
  if (del.error) return fail(del.error);
  if (prereqs.length) {
    const ins = await sb.from("site_move_prereqs").insert(prereqs.map((p) => ({ move_id: moveId, prereq_id: p })));
    if (ins.error) return fail(ins.error);
  }
  siteChanged();
  if (!id) redirect(`/admin/moves/${moveId}?created=1`);
  return { ok: true, message: "Saved. The live site is updated." };
}

export async function deleteMove(form: FormData) {
  const sb = await requireEditor();
  await sb.from("site_moves").delete().eq("id", str(form, "id"));
  siteChanged();
  redirect("/admin/moves");
}

/* ---------- FAQs ---------- */

export async function saveFaq(_prev: FormState, form: FormData): Promise<FormState> {
  const sb = await requireEditor();
  const id = str(form, "id");
  const row = {
    question: str(form, "question", 300),
    answer: str(form, "answer", 3000),
    sort: Math.round(num(form, "sort", 0)),
    published: bool(form, "published"),
  };
  if (!row.question || !row.answer) return { ok: false, message: "Both a question and an answer are needed." };
  const { error } = id ? await sb.from("site_faqs").update(row).eq("id", id) : await sb.from("site_faqs").insert(row);
  return error ? fail(error) : done();
}

export async function deleteFaq(form: FormData) {
  const sb = await requireEditor();
  await sb.from("site_faqs").delete().eq("id", str(form, "id"));
  siteChanged();
}

/* ---------- instructors ---------- */

export async function saveInstructor(_prev: FormState, form: FormData): Promise<FormState> {
  const sb = await requireEditor();
  const id = str(form, "id");
  const row = {
    name: str(form, "name", 80),
    role: str(form, "role", 80) || "Instructor",
    bio: str(form, "bio", 1000),
    headshot_url: url(form, "headshot_url"),
    sort: Math.round(num(form, "sort", 0)),
    active: bool(form, "active"),
  };
  if (!row.name) return { ok: false, message: "Name is required." };
  const { error } = id ? await sb.from("site_instructors").update(row).eq("id", id) : await sb.from("site_instructors").insert(row);
  return error ? fail(error) : done();
}

export async function deleteInstructor(form: FormData) {
  const sb = await requireEditor();
  await sb.from("site_instructors").delete().eq("id", str(form, "id"));
  siteChanged();
}

/* ---------- photos ---------- */

const MEDIA_BASE = `${SUPABASE_URL}/storage/v1/object/public/site-media/`;

/** Storage path of a public site-media URL from our own project, else null. */
function mediaPath(u: string | null | undefined) {
  if (!u || !SUPABASE_URL || !u.startsWith(MEDIA_BASE)) return null;
  const p = decodeURIComponent(u.slice(MEDIA_BASE.length).split("?")[0]);
  return p && !p.includes("..") ? p : null;
}

export async function addPhoto(_prev: FormState, form: FormData): Promise<FormState> {
  const sb = await requireEditor();
  const src = url(form, "url");
  if (!src) return { ok: false, message: "Upload a photo first." };
  let view = src;
  let [w, h] = str(form, "url_dims", 20).split("x").map(Number);
  let original = url(form, "url_original") ?? null;
  const media = sb.storage.from("site-media");
  // Only ever fetch our own storage, never a URL pointing somewhere else.
  const ownPath = mediaPath(original);
  if (original && ownPath) {
    const res = await fetch(original);
    if (res.ok) {
      const raw = await res.arrayBuffer();
      // Make the viewing copy on the server (Safari can't encode WebP).
      const out = await toGalleryWebp(raw);
      const viewPath = `gallery/${crypto.randomUUID()}.webp`;
      const up = await media.upload(viewPath, out.webp, { contentType: "image/webp", cacheControl: "31536000" });
      if (!up.error) {
        const srcPath = mediaPath(src);
        if (srcPath) await media.remove([srcPath]);
        view = media.getPublicUrl(viewPath).data.publicUrl;
        w = out.width ?? w;
        h = out.height ?? h;
      }
      // The download copy goes public, so strip GPS and camera details first.
      const clean = await cleanOriginal(raw);
      const cleanPath = `gallery/originals/clean-${crypto.randomUUID()}.${clean.ext}`;
      const up2 = await media.upload(cleanPath, clean.bytes, { contentType: clean.contentType, cacheControl: "31536000" });
      if (!up2.error) {
        await media.remove([ownPath]);
        original = media.getPublicUrl(cleanPath).data.publicUrl;
      }
    }
  }
  const { error } = await sb.from("site_photos").insert({
    url: view,
    original_url: original,
    width: w || null,
    height: h || null,
    caption: str(form, "caption", 200),
    taken_on: str(form, "taken_on", 10) || null,
    sort: Math.round(num(form, "sort", 0)),
  });
  return error ? fail(error) : done("Photo added.");
}

export async function savePhoto(_prev: FormState, form: FormData): Promise<FormState> {
  const sb = await requireEditor();
  const { error } = await sb
    .from("site_photos")
    .update({ caption: str(form, "caption", 200), taken_on: str(form, "taken_on", 10) || null, sort: Math.round(num(form, "sort", 0)) })
    .eq("id", str(form, "id"));
  return error ? fail(error) : done();
}

export async function deletePhoto(form: FormData) {
  const sb = await requireEditor();
  const id = str(form, "id");
  const { data } = await sb.from("site_photos").select("url, original_url").eq("id", id).maybeSingle();
  await sb.from("site_photos").delete().eq("id", id);
  const paths = [data?.url, data?.original_url].map(mediaPath).filter((p): p is string => !!p);
  if (paths.length) await sb.storage.from("site-media").remove(paths);
  siteChanged();
}

/* ---------- Meetup link (from the post-to-Meetup helper) ---------- */

export async function setMeetupLink(_prev: FormState, form: FormData): Promise<FormState> {
  const sb = await requireEditor();
  const id = str(form, "id");
  const raw = str(form, "meetup_url", 500);
  const link = url(form, "meetup_url");
  if (raw && !link) return { ok: false, message: "That doesn't look like a link." };
  if (link && !/^https:\/\/(www\.)?meetup\.com\//i.test(link)) return { ok: false, message: "Paste the meetup.com event link." };
  const { error } =
    str(form, "kind") === "event"
      ? await sb.from("site_event_notes").upsert({ event_id: id, meetup_url: link }, { onConflict: "event_id" })
      : await sb.from("site_planned_events").update({ meetup_url: link }).eq("id", id);
  if (error) return fail(error);
  return done(link ? "Saved. The website's RSVP button now opens it." : "Removed.");
}

/* ---------- visitor photo submissions ---------- */

/** Publishes one submission. Returns false (and flags it) when the photo the
 *  editor saw in the queue doesn't match the file that would be published. */
async function publishSubmission(sb: Awaited<ReturnType<typeof requireEditor>>, id: string, force: boolean) {
  const { data: sub, error } = await sb.from("site_photo_submissions").select("*").eq("id", id).maybeSingle();
  if (error || !sub) throw new Error("Submission not found.");
  const pid = crypto.randomUUID();
  const media = sb.storage.from("site-media");
  const queue = sb.storage.from("site-submissions");

  // The original (full resolution) is the source; fall back to the preview if it's missing.
  const srcPath = sub.original_path || sub.path;
  const src = await queue.download(srcPath);
  if (src.error) throw src.error;
  const bytes = await src.data.arrayBuffer();

  // The queue shows the visitor's preview, so check it really is the same picture.
  // "force" is only sent once the queue is showing the original itself.
  if (!force && sub.original_path && sub.path !== sub.original_path) {
    const prev = await queue.download(sub.path);
    const same = prev.error ? false : await sameImage(await prev.data.arrayBuffer(), bytes).catch(() => false);
    if (!same) {
      await sb.from("site_photo_submissions").update({ review_note: "mismatch" }).eq("id", sub.id);
      return false;
    }
  }

  const { webp, width, height } = await toGalleryWebp(bytes);
  const viewPath = `gallery/${pid}.webp`;
  const up = await media.upload(viewPath, webp, { contentType: "image/webp", cacheControl: "31536000" });
  if (up.error) throw up.error;

  let originalUrl: string | null = null;
  if (sub.original_path) {
    // Public download copy: full size, but without GPS and camera details.
    const clean = await cleanOriginal(bytes);
    const opath = `gallery/originals/clean-${pid}.${clean.ext}`;
    const up2 = await media.upload(opath, clean.bytes, { contentType: clean.contentType, cacheControl: "31536000" });
    if (!up2.error) originalUrl = media.getPublicUrl(opath).data.publicUrl;
  }

  const ins = await sb.from("site_photos").insert({
    url: media.getPublicUrl(viewPath).data.publicUrl,
    original_url: originalUrl,
    width: width ?? sub.width,
    height: height ?? sub.height,
    caption: sub.name ? `Photo by ${sub.name}` : "",
    source: "submission",
    sort: 0,
  });
  if (ins.error) throw ins.error;
  await removeSubmission(sb, sub);
  return true;
}

async function removeSubmission(sb: Awaited<ReturnType<typeof requireEditor>>, sub: { id: string; path: string; original_path: string | null }) {
  await sb.storage.from("site-submissions").remove([sub.path, sub.original_path].filter((p): p is string => !!p));
  await sb.from("site_photo_submissions").delete().eq("id", sub.id);
}

export async function approveSubmissions(form: FormData) {
  const sb = await requireEditor();
  const ids = form.getAll("id").map(String);
  const forced = new Set(form.getAll("force").map(String));
  // Four at a time keeps a big "approve all" well inside the time limit.
  for (let i = 0; i < ids.length; i += 4) {
    await Promise.all(
      ids.slice(i, i + 4).map((id) => publishSubmission(sb, id, forced.has(id)).catch((e) => console.error("[approve]", id, e))),
    );
  }
  siteChanged();
}

/** Removes files visitors uploaded but never sent for review (older than 3 hours). */
export async function clearAbandonedUploads() {
  const sb = await requireEditor();
  const { data } = await sb.rpc("site_abandoned_uploads");
  const names = ((data ?? []) as { name: string }[]).map((r) => r.name);
  for (let i = 0; i < names.length; i += 100) await sb.storage.from("site-submissions").remove(names.slice(i, i + 100));
  refreshAdmin();
}

/** One-off: re-saves gallery originals published before metadata stripping,
 *  so their downloads no longer carry GPS or camera details. */
export async function cleanExistingOriginals() {
  const sb = await requireEditor();
  const media = sb.storage.from("site-media");
  const { data } = await sb.from("site_photos").select("id, original_url").not("original_url", "is", null);
  for (const p of (data ?? []) as { id: string; original_url: string }[]) {
    const path = mediaPath(p.original_url);
    if (!path || path.split("/").pop()!.startsWith("clean-")) continue;
    try {
      const res = await fetch(p.original_url);
      if (!res.ok) continue;
      const clean = await cleanOriginal(await res.arrayBuffer());
      const cleanPath = `gallery/originals/clean-${crypto.randomUUID()}.${clean.ext}`;
      const up = await media.upload(cleanPath, clean.bytes, { contentType: clean.contentType, cacheControl: "31536000" });
      if (up.error) continue;
      const { error } = await sb.from("site_photos").update({ original_url: media.getPublicUrl(cleanPath).data.publicUrl }).eq("id", p.id);
      if (error) await media.remove([cleanPath]);
      else await media.remove([path]);
    } catch (e) {
      console.error("[clean originals]", p.id, e);
    }
  }
  siteChanged();
}

export async function rejectSubmissions(form: FormData) {
  const sb = await requireEditor();
  const ids = form.getAll("id").map(String);
  const { data } = await sb.from("site_photo_submissions").select("id, path, original_path").in("id", ids);
  for (const sub of data ?? []) await removeSubmission(sb, sub);
  refreshAdmin(); // re-render the review queue right away
}

/* ---------- settings ---------- */

export async function saveSettings(_prev: FormState, form: FormData): Promise<FormState> {
  const sb = await requireEditor();
  const schedule = str(form, "schedule", 2000)
    .split("\n")
    .map((l) => l.split("|").map((p) => p.trim()))
    .filter((p) => p[0] && p[1])
    .map(([time, label, blurb = ""]) => ({ time, label, blurb }));
  const data = {
    tagline: str(form, "tagline", 400),
    firstTimerStrip: bool(form, "firstTimerStrip"),
    email: str(form, "email", 254),
    locationName: str(form, "locationName", 80),
    locationNote: str(form, "locationNote", 400),
    mapUrl: url(form, "mapUrl") ?? "",
    address: {
      street: str(form, "street", 120),
      suite: str(form, "suite", 60),
      city: str(form, "city", 60) || "Wixom",
      state: str(form, "state", 20) || "MI",
      zip: str(form, "zip", 10),
    },
    monthlyPass: { enabled: bool(form, "passEnabled"), price: num(form, "passPrice", 32), label: str(form, "passLabel", 40) || "/ 4 TUESDAYS" },
    schedule,
    links: {
      meetup: url(form, "meetup") ?? "",
      instagram: url(form, "instagram") ?? "",
      facebook: url(form, "facebook") ?? "",
      discord: url(form, "discord") ?? "",
      waiver: url(form, "waiver") ?? "",
    },
    meetup: {
      titleLesson: str(form, "mu_titleLesson", 80) || DEFAULT_MEETUP.titleLesson,
      titleNoLesson: str(form, "mu_titleNoLesson", 80) || DEFAULT_MEETUP.titleNoLesson,
      lessonHeading: str(form, "mu_lessonHeading", 80) || DEFAULT_MEETUP.lessonHeading,
      lessonText: str(form, "mu_lessonText", 500),
      beginnerHeading: str(form, "mu_beginnerHeading", 80),
      beginnerText: str(form, "mu_beginnerText", 500),
      additionalInfo: str(form, "mu_additionalInfo", 2000),
    },
    customLinks: parsePairs(str(form, "customLinks", 4000), "label", "url")
      .filter((l) => l.label && /^https?:\/\/\S+$/i.test(l.url))
      .slice(0, 12)
      .map((l) => ({ label: l.label.slice(0, 60), url: l.url.slice(0, 500) })),
  };
  const { error } = await sb.from("site_settings").upsert({ id: "default", data });
  return error ? fail(error) : done();
}

/* ---------- waiver (shared with the door app) ---------- */

export async function publishWaiver(_prev: FormState, form: FormData): Promise<FormState> {
  const sb = await requireEditor();
  const bodies = Object.fromEntries(["risk", "release", "media", "conduct", "ack"].map((k) => [k, str(form, k, 6000)]));
  const { data, error } = await sb.rpc("site_publish_waiver", { p_bodies: bodies });
  if (error) return fail(error, "Could not publish.");
  siteChanged("waiver");
  return { ok: true, message: `Published version ${data}. The door app and the website now use it for new signatures.` };
}

/* ---------- subscribers ---------- */

export async function setSubscriberStatus(form: FormData) {
  const sb = await requireEditor();
  const status = str(form, "status");
  if (!["active", "unsubscribed", "bounced"].includes(status)) return;
  await sb
    .from("site_subscribers")
    .update({ status, unsubscribed_at: status === "unsubscribed" ? new Date().toISOString() : null })
    .eq("id", str(form, "id"));
  refreshAdmin();
}

/* ---------- music (Now playing in the app) ---------- */

/** Sends the browser to Spotify to link the account whose music the app shows.
 *  The Supabase Edge Function holds the Spotify secret and checks the editor. */
export async function linkSpotify() {
  const sb = await requireEditor();
  const { data, error } = await sb.functions.invoke("app-spotify-link", { body: { action: "start" } });
  if (error || !data?.url) redirect("/admin/settings?spotify=unavailable");
  redirect(data.url as string);
}

export async function unlinkSpotify() {
  const sb = await requireEditor();
  await sb.rpc("app_spotify_unlink");
  refreshAdmin();
}

export async function setSpotifyHideQueue(form: FormData) {
  const sb = await requireEditor();
  await sb.rpc("app_spotify_set_hide_queue", { p_hide: form.get("hide") === "1" });
  refreshAdmin();
}

/* ---------- newsletter ---------- */

const NEWSLETTER_BODY = `Hi everyone,

Here's what's happening at the Warehouse this week.

# This Tuesday

Write a line or two about the lesson, a guest DJ, a theme night or anything else worth knowing.

See you on the floor!`;

export async function createNewsletter() {
  const sb = await requireEditor();
  const { data, error } = await sb
    .from("site_newsletters")
    .insert({ subject: "This week at Warehouse Swing", body: NEWSLETTER_BODY, created_by: sb.userEmail })
    .select("id")
    .single();
  if (error || !data) redirect("/admin/newsletter?error=create");
  redirect(`/admin/newsletter/${data.id}`);
}

export async function deleteNewsletter(form: FormData) {
  const sb = await requireEditor();
  await sb.from("site_newsletters").delete().eq("id", str(form, "id")).eq("status", "draft");
  redirect("/admin/newsletter");
}

/** Save, send a test to yourself, or send to every active subscriber
 *  (the submit button's `intent`). Sending saves and renders first. */
export async function newsletterAction(_prev: FormState, form: FormData): Promise<FormState> {
  const sb = await requireEditor();
  const id = str(form, "id", 64);
  const intent = str(form, "intent", 10) || "save";
  const { data: row } = await sb.from("site_newsletters").select("status").eq("id", id).maybeSingle();
  if (!row) return { ok: false, message: "This newsletter no longer exists." };

  if (row.status === "draft") {
    const draft = {
      subject: str(form, "subject", 200),
      preview: str(form, "preview", 200),
      body: str(form, "body", 50000),
      includeEvents: bool(form, "include_events"),
    };
    if (intent !== "save" && (!draft.subject || !draft.body)) return { ok: false, message: "Add a subject and some text first." };
    const { html, text } = renderNewsletter(draft, await newsletterContext());
    const { error } = await sb
      .from("site_newsletters")
      .update({ subject: draft.subject, preview: draft.preview, body: draft.body, include_events: draft.includeEvents, html, text_body: text })
      .eq("id", id)
      .eq("status", "draft");
    if (error) return fail(error, "Could not save.");
    if (intent === "save") {
      refreshAdmin();
      return { ok: true, message: "Draft saved." };
    }
  } else if (row.status === "sent") {
    return { ok: false, message: "This newsletter was already sent." };
  } else if (intent !== "send") {
    return { ok: false, message: "This newsletter is being sent and can't be changed." };
  }

  if (intent === "test") {
    const res = await invokeNewsletter(sb, { action: "test", id });
    return res.error ? { ok: false, message: res.error } : { ok: true, message: `Test sent to ${res.to}. Check your inbox (and spam folder).` };
  }

  // Real send: the function works for up to ~2 minutes per call; keep calling while it has more.
  const started = Date.now();
  let res: NewsletterResult = {};
  do {
    res = await invokeNewsletter(sb, { action: "send", id });
  } while (!res.error && res.more && Date.now() - started < 200_000);
  refreshAdmin();
  if (res.error) return { ok: false, message: `Sending stopped: ${res.error} Sent so far: ${res.sent ?? 0}. Fix the problem and press Resume.` };
  if (res.more) return { ok: true, message: `Sent ${res.sent} so far. Press Resume to send the rest.` };
  return { ok: true, message: `Sent to ${res.sent} subscriber${res.sent === 1 ? "" : "s"}.${res.failed ? ` ${res.failed} failed.` : ""}` };
}

type NewsletterResult = { error?: string; to?: string; more?: boolean; sent?: number; failed?: number };

async function invokeNewsletter(sb: Awaited<ReturnType<typeof requireEditor>>, body: { action: string; id: string }): Promise<NewsletterResult> {
  const { data, error } = await sb.functions.invoke("site-newsletter", { body });
  if (!error) return data as NewsletterResult;
  // Non-2xx answers carry { error } in the body.
  const ctx = (error as { context?: unknown }).context;
  if (ctx instanceof Response) {
    const parsed = await ctx.json().catch(() => null);
    if (parsed?.error) return { ...parsed, error: String(parsed.error) };
  }
  return { error: error.message || "Could not reach the newsletter sender." };
}

/** Settings, upcoming nights and links the email template needs. */
async function newsletterContext() {
  const [settings, { events }] = await Promise.all([getSettings(), getUpcoming(4)]);
  return { settings, events, site: SITE_URL, address: venue(settings).full };
}
