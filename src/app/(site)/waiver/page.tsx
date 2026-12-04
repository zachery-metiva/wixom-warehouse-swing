import type { Metadata } from "next";
import Link from "next/link";
import { PolicyText } from "@/components/site/PolicyText";
import { PageHeader } from "@/components/ui";
import { getSettings, getWaiver } from "@/lib/data";
import { WAIVER_SECTIONS } from "@/lib/waiver";

export const metadata: Metadata = {
  title: "Waiver",
  description: "The liability waiver and code of conduct every dancer signs at Warehouse Swing.",
};

function published(iso: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/Detroit" });
}

export default async function WaiverPage() {
  "use cache";
  const [waiver, settings] = await Promise.all([getWaiver(), getSettings()]);
  const date = published(waiver?.publishedAt ?? null);

  return (
    <div className="wrap fold-one pt-12 pb-[72px]">
      <PageHeader
        eyebrow={waiver?.version ? `VERSION ${waiver.version}${date ? ` · UPDATED ${date.toUpperCase()}` : ""}` : "SIGNED AT THE DOOR"}
        hi="WAIVER"
        lead="Everyone signs this once, on their first night. It's the same waiver you'll sign at the door, shown here so you can read it ahead of time."
      >
        THE
      </PageHeader>

      {waiver ? (
        <div className="mt-10 grid max-w-[860px] gap-px border border-line bg-line">
          {WAIVER_SECTIONS.filter((s) => waiver.bodies[s.key]).map((s, i) => (
            <section key={s.key} id={s.key} className="scroll-mt-24 bg-card p-[clamp(20px,3vw,32px)]">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-[12px] text-blue">{String(i + 1).padStart(2, "0")}</span>
                <h2 className="display m-0 text-[28px]">{s.title}</h2>
              </div>
              <PolicyText text={waiver.bodies[s.key]} className="mt-3 text-[15px] leading-[1.75] text-strong" />
            </section>
          ))}
        </div>
      ) : (
        <p className="mt-10 text-body">The waiver couldn&apos;t be loaded right now. Please try again in a minute.</p>
      )}

      {waiver?.guardian ? (
        <p className="mt-6 max-w-[860px] text-sm leading-[1.6] text-body">Dancers under 18 need a parent or guardian to sign for them.</p>
      ) : null}

      <div className="mt-8 flex flex-wrap gap-3">
        {settings.links.waiver ? (
          <a href={settings.links.waiver} className="rounded-[2px] bg-blue px-6 py-3.5 text-sm font-bold text-ink hover:bg-blue-hover">
            SIGN IT NOW ↗
          </a>
        ) : null}
        <Link href="/code-of-conduct" className="rounded-[2px] border border-line-strong px-6 py-3.5 text-sm font-bold text-white hover:border-blue hover:text-blue">
          CODE OF CONDUCT
        </Link>
      </div>
    </div>
  );
}
