// Website newsletter sender ("The Weekly Rundown").
//
// Called by the website's admin (Admin > Newsletter) with the editor's own
// session token. The website has already rendered the email into
// site_newsletters.html / text_body with an {{unsubscribe_url}} placeholder.
//
//   { action: "test", id }  sends one copy to the signed-in editor's address.
//   { action: "send", id }  sends to every active subscriber, 100 per Resend
//                           batch call. Stops after ~110 s and answers
//                           { more: true }; the website calls again to carry on.
//
// Each recipient gets a row in site_newsletter_sends before the Resend call, so
// a resumed send never emails anyone twice. Unsubscribes take effect between
// batches.
//
// Secrets: RESEND_API_KEY (shared with the door app's emails). Optional:
// NEWSLETTER_FROM (default "Warehouse Swing <news@warehouseswing.com>"),
// NEWSLETTER_REPLY_TO (default support@warehouseswing.com),
// SITE_URL (default https://warehouseswing.com).
// Deploy with verify_jwt off: the function checks the caller itself.

import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const BATCH = 100;
const TIME_BUDGET_MS = 110_000;
const STALE_MINUTES = 10;

const SITE = (Deno.env.get("SITE_URL") ?? "https://warehouseswing.com").replace(/\/$/, "");
const FROM = Deno.env.get("NEWSLETTER_FROM") ?? "Warehouse Swing <news@warehouseswing.com>";
const REPLY_TO = Deno.env.get("NEWSLETTER_REPLY_TO") ?? "support@warehouseswing.com";

type Newsletter = {
  id: string;
  subject: string;
  html: string | null;
  text_body: string | null;
  status: string;
};
type Sub = { id: string; email: string; unsub_token: string };
// deno-lint-ignore no-explicit-any
type Admin = SupabaseClient<any, "public", "public", any, any>;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  // Only signed-in website editors (site_is_editor, run as the caller).
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: auth } = await admin.auth.getUser(jwt);
  if (!auth?.user) return json({ error: "Sign in first." }, 401);
  const asCaller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${jwt}` } },
  });
  const { data: isEditor } = await asCaller.rpc("site_is_editor");
  if (!isEditor) return json({ error: "This account can't send the newsletter." }, 403);
  if (!Deno.env.get("RESEND_API_KEY")) return json({ error: "RESEND_API_KEY is not set for Edge Functions." }, 500);

  let body: { action?: string; id?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Bad request." }, 400);
  }
  if (typeof body.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id)) return json({ error: "Missing newsletter id." }, 400);

  const { data: nl } = await admin.from("site_newsletters").select("id, subject, html, text_body, status").eq("id", body.id).maybeSingle();
  const n = nl as Newsletter | null;
  if (!n) return json({ error: "Newsletter not found." }, 404);
  if (!n.html || !n.subject.trim()) return json({ error: "Add a subject and body first." }, 400);

  if (body.action === "test") {
    const to = auth.user.email;
    if (!to) return json({ error: "Your account has no email address." }, 400);
    const res = await resend("/emails", message(n, to, `${SITE}/unsubscribe?t=test`, `[TEST] ${n.subject}`, null));
    if (!res.ok) return json({ error: `Resend: ${res.error}` }, 502);
    return json({ ok: true, to });
  }
  if (body.action !== "send") return json({ error: "Unknown action." }, 400);

  // Claim the send. Only one run at a time; a run that died is taken over after STALE_MINUTES.
  const stale = new Date(Date.now() - STALE_MINUTES * 60_000).toISOString();
  const { data: claimed } = await admin
    .from("site_newsletters")
    .update({ status: "sending", started_at: new Date().toISOString(), sent_by: auth.user.email, last_error: null })
    .eq("id", n.id)
    .or(`status.in.(draft,partial),and(status.eq.sending,started_at.lt."${stale}")`)
    .select("id");
  if (!claimed?.length) {
    return json({ error: n.status === "sent" ? "This newsletter was already sent." : "A send is already running. Check back in a minute." }, 409);
  }
  if (n.status === "draft") {
    const { count } = await admin.from("site_subscribers").select("id", { count: "exact", head: true }).eq("status", "active");
    await admin.from("site_newsletters").update({ recipients: count ?? 0 }).eq("id", n.id);
  }

  const started = Date.now();
  let error: string | null = null;
  let more = false;
  for (;;) {
    if (Date.now() - started > TIME_BUDGET_MS) {
      more = true;
      break;
    }
    const subs = await nextBatch(admin, n.id);
    if (subs === null) {
      error = "Could not read the subscriber list.";
      break;
    }
    if (!subs.length) break;

    // Record first: a recipient with a row is never sent to again.
    const rows = subs.map((s) => ({ newsletter_id: n.id, subscriber_id: s.id, email: s.email, status: "queued", error: null, resend_id: null }));
    const ins = await admin.from("site_newsletter_sends").upsert(rows, { onConflict: "newsletter_id,subscriber_id" });
    if (ins.error) {
      error = `Could not record recipients: ${ins.error.message}`;
      break;
    }

    const payload = subs.map((s) => {
      const unsub = `${SITE}/unsubscribe?t=${s.unsub_token}`;
      return message(n, s.email, unsub, n.subject, `${SITE}/unsubscribe/one-click?t=${s.unsub_token}`);
    });
    const res = await resend("/emails/batch", payload);
    if (!res.ok) {
      await admin
        .from("site_newsletter_sends")
        .update({ status: "failed", error: res.error.slice(0, 500) })
        .eq("newsletter_id", n.id)
        .in("subscriber_id", subs.map((s) => s.id));
      error = `Resend: ${res.error}`;
      break;
    }
    const ids = Array.isArray(res.data?.data) ? (res.data.data as { id?: string }[]) : [];
    // One update per recipient keeps the Resend id; batches are small.
    await Promise.all(
      subs.map((s, i) =>
        admin
          .from("site_newsletter_sends")
          .update({ status: "sent", resend_id: ids[i]?.id ?? null })
          .eq("newsletter_id", n.id)
          .eq("subscriber_id", s.id),
      ),
    );
    // Stay under Resend's request rate limit.
    await new Promise((r) => setTimeout(r, 600));
  }

  const counts = await tally(admin, n.id);
  const status = error || more ? "partial" : "sent";
  await admin
    .from("site_newsletters")
    .update({
      status,
      sent_count: counts.sent,
      failed_count: counts.failed,
      last_error: error,
      ...(status === "sent" ? { sent_at: new Date().toISOString() } : {}),
    })
    .eq("id", n.id);

  if (error) return json({ error, ...counts }, 502);
  return json({ ok: true, more, ...counts });
});

/** Active subscribers who have no send row yet, or whose last try failed. */
async function nextBatch(admin: Admin, id: string): Promise<Sub[] | null> {
  const { data: done, error: e1 } = await admin
    .from("site_newsletter_sends")
    .select("subscriber_id")
    .eq("newsletter_id", id)
    .in("status", ["queued", "sent"]);
  if (e1) return null;
  const skip = new Set((done ?? []).map((r: { subscriber_id: string }) => r.subscriber_id));
  const out: Sub[] = [];
  for (let from = 0; out.length < BATCH; from += 1000) {
    const { data, error } = await admin
      .from("site_subscribers")
      .select("id, email, unsub_token")
      .eq("status", "active")
      .order("created_at")
      .order("id")
      .range(from, from + 999);
    if (error) return null;
    for (const s of (data ?? []) as Sub[]) {
      if (!skip.has(s.id) && out.length < BATCH) out.push(s);
    }
    if (!data || data.length < 1000) break;
  }
  return out;
}

async function tally(admin: Admin, id: string) {
  const count = async (status: string) =>
    (await admin.from("site_newsletter_sends").select("subscriber_id", { count: "exact", head: true }).eq("newsletter_id", id).eq("status", status))
      .count ?? 0;
  const [sent, failed, queued] = await Promise.all([count("sent"), count("failed"), count("queued")]);
  return { sent, failed, queued };
}

function message(n: Newsletter, to: string, unsubUrl: string, subject: string, oneClick: string | null) {
  const fill = (s: string) => s.replaceAll("{{unsubscribe_url}}", unsubUrl);
  return {
    from: FROM,
    to: [to],
    reply_to: REPLY_TO,
    subject,
    html: fill(n.html ?? ""),
    text: fill(n.text_body ?? ""),
    headers: oneClick
      ? { "List-Unsubscribe": `<${oneClick}>, <mailto:${REPLY_TO}?subject=unsubscribe>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }
      : {},
    tags: [{ name: "kind", value: "newsletter" }],
  };
}

async function resend(path: string, payload: unknown): Promise<{ ok: true; data: { data?: unknown } | null } | { ok: false; error: string }> {
  try {
    const res = await fetch(`https://api.resend.com${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`,
      },
      body: JSON.stringify(payload),
    });
    const text = await res.text();
    if (!res.ok) {
      console.error("Resend error", res.status, text);
      let msg = text;
      try {
        msg = JSON.parse(text).message ?? text;
      } catch {
        /* keep text */
      }
      return { ok: false, error: `${res.status} ${msg}`.slice(0, 300) };
    }
    return { ok: true, data: text ? JSON.parse(text) : null };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "network error" };
  }
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}
