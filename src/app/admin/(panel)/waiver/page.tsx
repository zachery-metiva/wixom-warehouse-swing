import { publishWaiver } from "@/app/admin/actions";
import { ActionForm } from "@/components/admin/forms";
import { AdminTitle, Area, Panel } from "@/components/admin/fields";
import { PolicyText } from "@/components/site/PolicyText";
import { requireEditor } from "@/lib/admin";
import { WAIVER_SECTIONS } from "@/lib/waiver";

export const metadata = { title: "Waiver" };

type AdminWaiver = {
  version: number | null;
  bodies: Record<string, string>;
  history: { version: number; publishedAt: string }[];
  canPublish: boolean;
};

export default async function WaiverAdmin() {
  const sb = await requireEditor();
  const { data, error } = await sb.rpc("site_admin_waiver");
  const w = data as AdminWaiver | null;

  return (
    <>
      <AdminTitle kicker={w?.version ? `LIVE · VERSION ${w.version} · SHARED WITH THE DOOR APP` : "SHARED WITH THE DOOR APP"}>WAIVER + CONDUCT</AdminTitle>
      <p className="mb-6 max-w-[760px] text-sm leading-[1.6] text-body">
        This is the same waiver dancers sign at the door. Publishing here creates a new version in the door app: everyone who signs from now on signs
        the new text, and earlier signatures stay tied to the version they signed. The public Waiver and Code of Conduct pages update within a few
        minutes. Type <code className="font-mono text-blue">{"{{venue_name}}"}</code> to insert the venue name, and wrap words in{" "}
        <code className="font-mono text-blue">**double asterisks**</code> for bold.
      </p>
      {error ? <p className="mb-4 font-mono text-xs text-[#ff8a63]">Could not load the waiver: {error.message}</p> : null}

      {w ? (
        <div className="grid gap-3.5 xl:grid-cols-[1.3fr_1fr]">
          <Panel>
            {w.canPublish ? (
              <ActionForm action={publishWaiver} submit={`PUBLISH AS VERSION ${(w.version ?? 0) + 1}`}>
                {WAIVER_SECTIONS.map((s) => (
                  <Area key={s.key} label={s.title} name={s.key} defaultValue={w.bodies[s.key] ?? ""} rows={s.key === "ack" ? 3 : 5} />
                ))}
                <p className="font-mono text-[11px] leading-[1.6] text-warn">
                  Publishing changes the legal waiver for everyone going forward. Have your lawyer or insurer review wording changes.
                </p>
              </ActionForm>
            ) : (
              <>
                <p className="mb-4 text-sm text-warn">
                  Your staff role can view the waiver but not publish changes. Owners (or anyone granted &quot;edit venue&quot; in the door app) can
                  publish.
                </p>
                {WAIVER_SECTIONS.map((s) => (
                  <div key={s.key} className="mb-5">
                    <div className="mb-1 font-mono text-[11px] tracking-[2px] text-[#8b8f99] uppercase">{s.title}</div>
                    <PolicyText text={w.bodies[s.key] ?? ""} className="text-sm leading-[1.6] text-strong" />
                  </div>
                ))}
              </>
            )}
          </Panel>
          <Panel>
            <div className="font-mono text-[10px] tracking-[2px] text-blue">VERSION HISTORY</div>
            <ul className="mt-3">
              {w.history.map((h) => (
                <li key={h.version} className="flex justify-between gap-3 border-b border-hair py-2.5 text-sm">
                  <span className="text-white">
                    Version {h.version}
                    {h.version === w.version ? <span className="ml-2 font-mono text-[10px] text-good">LIVE</span> : null}
                  </span>
                  <span className="font-mono text-xs text-body">
                    {new Date(h.publishedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Detroit" })}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex flex-col gap-2 text-sm">
              <a href="/waiver" target="_blank" className="text-blue hover:text-blue-hover">
                View public waiver page ↗
              </a>
              <a href="/code-of-conduct" target="_blank" className="text-blue hover:text-blue-hover">
                View public code of conduct ↗
              </a>
            </div>
          </Panel>
        </div>
      ) : null}
    </>
  );
}
