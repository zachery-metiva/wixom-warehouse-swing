import Link from "next/link";
import { createNewsletter } from "@/app/admin/actions";
import { PendingButton } from "@/components/admin/forms";
import { AdminTitle } from "@/components/admin/fields";
import { requireEditor } from "@/lib/admin";

export const metadata = { title: "Newsletter" };

type Row = { id: string; subject: string; status: string; sent_count: number; failed_count: number; created_at: string; sent_at: string | null };

const STATUS: Record<string, string> = { draft: "text-body", sending: "text-warn", partial: "text-warn", sent: "text-good" };

function day(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Detroit" });
}

export default async function NewsletterList({ searchParams }: PageProps<"/admin/newsletter">) {
  const { error } = await searchParams;
  const sb = await requireEditor();
  const [{ data }, subs] = await Promise.all([
    sb.from("site_newsletters").select("id,subject,status,sent_count,failed_count,created_at,sent_at").order("created_at", { ascending: false }).limit(200),
    sb.from("site_subscribers").select("id", { count: "exact", head: true }).eq("status", "active"),
  ]);
  const rows = (data ?? []) as Row[];

  return (
    <>
      <AdminTitle
        kicker={`THE WEEKLY RUNDOWN · ${subs.count ?? 0} ACTIVE SUBSCRIBERS`}
        actions={
          <form action={createNewsletter}>
            <PendingButton label="NEW NEWSLETTER" pending="CREATING…" className="rounded-[2px] bg-blue px-5 py-2.5 text-[13px] font-bold text-ink hover:bg-blue-hover" />
          </form>
        }
      >
        NEWSLETTER
      </AdminTitle>
      <p className="mb-6 max-w-[760px] text-sm leading-[1.6] text-body">
        Write an email, preview it, send yourself a test, then send it to everyone on the{" "}
        <Link href="/admin/subscribers" className="text-blue hover:underline">
          subscriber list
        </Link>
        . Each email has its own unsubscribe link; people who unsubscribe are skipped automatically and can&apos;t be re-added by the signup forms.
      </p>
      {error ? <p className="mb-4 font-mono text-xs text-[#ff8a63]">Could not create a newsletter. Try again.</p> : null}
      <div className="overflow-x-auto border border-line">
        <table className="w-full min-w-[620px] border-collapse text-sm">
          <thead>
            <tr className="bg-cell text-left font-mono text-[10.5px] tracking-[2px] text-[#8b8f99]">
              {["SUBJECT", "STATUS", "SENT", "DATE"].map((h) => (
                <th key={h} className="border-b border-line px-4 py-3 font-normal">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="border-b border-hair px-4 py-3">
                  <Link href={`/admin/newsletter/${r.id}`} className="text-white hover:text-blue">
                    {r.subject || "(no subject)"}
                  </Link>
                </td>
                <td className={`border-b border-hair px-4 py-3 font-mono text-[11px] ${STATUS[r.status] ?? "text-body"}`}>{r.status.toUpperCase()}</td>
                <td className="border-b border-hair px-4 py-3 font-mono text-xs text-body">
                  {r.status === "draft" ? "" : `${r.sent_count}${r.failed_count ? ` · ${r.failed_count} FAILED` : ""}`}
                </td>
                <td className="border-b border-hair px-4 py-3 font-mono text-xs text-body">{day(r.sent_at ?? r.created_at)}</td>
              </tr>
            ))}
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-body">
                  No newsletters yet. Press New newsletter to write the first one.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}
