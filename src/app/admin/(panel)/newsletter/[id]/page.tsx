import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteNewsletter, newsletterAction } from "@/app/admin/actions";
import { NewsletterEditor, type NewsletterRow } from "@/components/admin/NewsletterEditor";
import { ActionForm, ConfirmButton } from "@/components/admin/forms";
import { AdminTitle, Panel } from "@/components/admin/fields";
import { requireEditor } from "@/lib/admin";
import { getSettings, getUpcoming, venue } from "@/lib/data";
import { UNSUB } from "@/lib/newsletter";

export const metadata = { title: "Newsletter" };
// A send to the whole list can take a few minutes.
export const maxDuration = 300;

type Full = NewsletterRow & {
  status: string;
  html: string | null;
  recipients: number;
  sent_count: number;
  failed_count: number;
  last_error: string | null;
  sent_by: string | null;
  started_at: string | null;
  sent_at: string | null;
};

const SITE = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://warehouseswing.com").replace(/\/$/, "");

function when(iso: string | null) {
  return iso ? new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Detroit" }) : "";
}

export default async function NewsletterPage({ params }: PageProps<"/admin/newsletter/[id]">) {
  const { id } = await params;
  const sb = await requireEditor();
  const [{ data }, subs] = await Promise.all([
    sb.from("site_newsletters").select("*").eq("id", id).maybeSingle(),
    sb.from("site_subscribers").select("id", { count: "exact", head: true }).eq("status", "active"),
  ]);
  if (!data) notFound();
  const n = data as Full;
  const back = (
    <Link href="/admin/newsletter" className="font-mono text-[11px] tracking-[2px] text-muted hover:text-blue">
      ← ALL NEWSLETTERS
    </Link>
  );

  if (n.status === "draft") {
    const [settings, { events }] = await Promise.all([getSettings(), getUpcoming(4)]);
    const ctx = { settings, events, site: SITE, address: venue(settings).full };
    return (
      <>
        <AdminTitle
          kicker="DRAFT"
          actions={
            <div className="flex items-center gap-4">
              {back}
              <form action={deleteNewsletter}>
                <input type="hidden" name="id" value={n.id} />
                <ConfirmButton label="DELETE DRAFT" confirm="Delete this draft?" />
              </form>
            </div>
          }
        >
          NEWSLETTER
        </AdminTitle>
        <NewsletterEditor row={n} ctx={ctx} active={subs.count ?? 0} editorEmail={sb.userEmail} />
      </>
    );
  }

  // Sending, stopped part way, or sent: show the result and the email as sent.
  const { data: problems } = await sb
    .from("site_newsletter_sends")
    .select("email,status,error")
    .eq("newsletter_id", n.id)
    .in("status", ["failed", "queued"])
    .limit(200);
  // A send that is still running refuses a second one, and one that died is
  // taken over after 10 minutes, so Resume is safe to offer whenever it isn't done.
  const canResume = n.status !== "sent";

  return (
    <>
      <AdminTitle kicker={n.status === "sent" ? `SENT ${when(n.sent_at).toUpperCase()}` : n.status.toUpperCase()} actions={back}>
        NEWSLETTER
      </AdminTitle>
      <div className="grid gap-3.5 xl:grid-cols-[1fr_1fr]">
        <Panel>
          <h2 className="text-xl font-bold text-white">{n.subject}</h2>
          <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 font-mono text-xs">
            <dt className="text-muted">SENT</dt>
            <dd className="text-good">
              {n.sent_count} of {n.recipients}
            </dd>
            <dt className="text-muted">FAILED</dt>
            <dd className={n.failed_count ? "text-[#ff8a63]" : "text-body"}>{n.failed_count}</dd>
            <dt className="text-muted">BY</dt>
            <dd className="text-body">{n.sent_by}</dd>
            <dt className="text-muted">STARTED</dt>
            <dd className="text-body">{when(n.started_at)}</dd>
          </dl>
          {n.status === "sending" ? (
            <p className="mt-5 text-sm text-warn">
              Sending now. Refresh in a minute to see the totals. If it stays like this for more than 10 minutes, press Resume.
            </p>
          ) : null}
          {n.last_error ? <p className="mt-5 font-mono text-xs text-[#ff8a63]">Last error: {n.last_error}</p> : null}
          {canResume ? (
            <ActionForm action={newsletterAction} submit="RESUME SENDING" className="mt-5">
              <input type="hidden" name="id" value={n.id} />
              <input type="hidden" name="intent" value="send" />
              <p className="text-sm text-body">Resuming sends only to subscribers who haven&apos;t received it yet, and retries the failed ones.</p>
            </ActionForm>
          ) : null}
          {problems?.length ? (
            <div className="mt-6">
              <div className="mb-2 font-mono text-[11px] tracking-[2px] text-[#8b8f99]">NOT DELIVERED TO RESEND</div>
              <ul className="space-y-1 font-mono text-xs text-body">
                {problems.map((p) => (
                  <li key={p.email}>
                    {p.email}: {p.status === "queued" ? "unknown (interrupted, not retried to avoid a double send)" : p.error || "failed"}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Panel>
        <section className="border border-line bg-ink p-3">
          <div className="px-3 pt-2 pb-3 font-mono text-[11px] tracking-[2px] text-[#8b8f99]">AS SENT</div>
          <iframe title="Email as sent" sandbox="" srcDoc={(n.html ?? "").replaceAll(UNSUB, "#")} className="h-[760px] w-full border-0 bg-[#101114]" />
        </section>
      </div>
    </>
  );
}
