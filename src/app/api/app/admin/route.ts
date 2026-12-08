import { NextResponse, type NextRequest } from "next/server";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import {
  addClosure,
  addPhoto,
  approveSubmissions,
  clearAbandonedUploads,
  deleteFaq,
  deleteInstructor,
  deleteMove,
  deletePhoto,
  deletePlannedEvent,
  publishWaiver,
  rejectSubmissions,
  removeClosure,
  saveEventNotes,
  saveFaq,
  saveInstructor,
  saveMove,
  savePhoto,
  savePlannedEvent,
  saveSettings,
  setMeetupLink,
  setSubscriberStatus,
  type FormState,
} from "@/app/admin/actions";
import { appAdmin } from "@/lib/admin-api";
import { meetupPost } from "./post";
import { requireEditor } from "@/lib/admin";
import { getSettings } from "@/lib/data";

/**
 * The mobile app's admin API (Staff tab, Website). It runs the same admin
 * actions as warehouseswing.com/admin, with the staff member's Supabase token
 * from the phone instead of the session cookie. requireEditor() checks
 * site_is_editor() exactly as for the website, and the public site's cache is
 * refreshed the same way. The app reads admin data straight from Supabase
 * (the database rules allow editors); only writes come through here, so photo
 * processing and cache refreshes stay in one place.
 *
 * POST { action, fields } -> { ok, message, id? }
 * fields: { name: value | value[] }, the same names as the admin forms.
 */
// Approving photos converts each one on the server.
export const maxDuration = 300;

type Handler = (form: FormData) => Promise<FormState | void>;

const ACTIONS: Record<string, Handler> = {
  saveEventNotes: (f) => saveEventNotes(null, f),
  addClosure: (f) => addClosure(null, f),
  removeClosure,
  savePlannedEvent: (f) => savePlannedEvent(null, f),
  deletePlannedEvent,
  setMeetupLink: (f) => setMeetupLink(null, f),
  approveSubmissions,
  rejectSubmissions,
  clearAbandonedUploads: () => clearAbandonedUploads(),
  saveMove: (f) => saveMove(null, f),
  deleteMove,
  saveFaq: (f) => saveFaq(null, f),
  deleteFaq,
  saveInstructor: (f) => saveInstructor(null, f),
  deleteInstructor,
  addPhoto: (f) => addPhoto(null, f),
  savePhoto: (f) => savePhoto(null, f),
  deletePhoto,
  saveSettings: (f) => saveSettings(null, f),
  publishWaiver: (f) => publishWaiver(null, f),
  setSubscriberStatus,
};

export async function POST(request: NextRequest) {
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, message: "Sign in again." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { action?: string; fields?: Record<string, unknown> } | null;
  // Read-only: Settings with the website's defaults filled in, for the app's Settings form.
  if (body?.action === "settings") {
    try {
      await appAdmin.run({ token }, () => requireEditor());
    } catch {
      return NextResponse.json({ ok: false, message: "Your staff login can't edit the website." }, { status: 403 });
    }
    return NextResponse.json({ ok: true, message: "", settings: await getSettings() });
  }

  // Read-only: the copy-ready Meetup and Facebook post for a night.
  if (body?.action === "meetupPost") {
    const f = body.fields ?? {};
    try {
      const post = await appAdmin.run({ token }, () => meetupPost(String(f.kind ?? ""), String(f.id ?? ""), String(f.date ?? "")));
      return post
        ? NextResponse.json({ ok: true, message: "", post })
        : NextResponse.json({ ok: false, message: "That night wasn't found." }, { status: 404 });
    } catch (e) {
      if (isRedirectError(e)) return NextResponse.json({ ok: false, message: "Your staff login can't edit the website." }, { status: 403 });
      throw e;
    }
  }

  const run = body?.action && Object.hasOwn(ACTIONS, body.action) ? ACTIONS[body.action] : undefined;
  if (!run) return NextResponse.json({ ok: false, message: "Unknown action." }, { status: 400 });

  const form = new FormData();
  for (const [k, v] of Object.entries(body?.fields ?? {})) {
    for (const item of Array.isArray(v) ? v : [v]) {
      if (item === null || item === undefined || item === false) continue;
      form.append(k, item === true ? "on" : String(item));
    }
  }

  try {
    const result = await appAdmin.run({ token }, () => run(form));
    return NextResponse.json(result ?? { ok: true, message: "Saved." });
  } catch (e) {
    if (isRedirectError(e)) {
      // requireEditor() sends signed-out or non-editor visitors to the login page.
      const to = String((e as { digest?: string }).digest ?? "");
      if (to.includes("/admin/login")) {
        return NextResponse.json({ ok: false, message: "Your staff login can't edit the website." }, { status: 403 });
      }
      // A new move redirects to its own page: hand its id back to the app.
      const id = to.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)?.[0];
      return NextResponse.json({ ok: true, message: "Saved. The live site is updated.", ...(id ? { id } : {}) });
    }
    console.error("[app admin]", body?.action, e);
    return NextResponse.json({ ok: false, message: "Could not save. Try again." }, { status: 500 });
  }
}
