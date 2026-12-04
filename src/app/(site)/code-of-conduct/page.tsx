import type { Metadata } from "next";
import Link from "next/link";
import { PolicyText } from "@/components/site/PolicyText";
import { PageHeader } from "@/components/ui";
import { getWaiver } from "@/lib/data";

export const metadata: Metadata = {
  title: "Code of conduct",
  description: "How we treat each other on the floor at Warehouse Swing. Everyone agrees to this when they sign the waiver.",
};

export default async function ConductPage() {
  "use cache";
  const waiver = await getWaiver();
  const conduct = waiver?.bodies.conduct;

  return (
    <div className="wrap pt-12 pb-[72px]">
      <PageHeader
        eyebrow="ON THE FLOOR"
        hi="CONDUCT"
        lead="Every dancer agrees to this as part of the waiver they sign on their first night. If something doesn't feel right, tell any staff member."
      >
        CODE OF
      </PageHeader>

      <div className="mt-10 max-w-[860px] border border-blue/40 bg-blue/5 p-[clamp(22px,3.5vw,40px)]">
        {conduct ? (
          <PolicyText text={conduct} className="text-[clamp(17px,2vw,20px)] leading-[1.7] text-white" />
        ) : (
          <p className="text-body">The code of conduct couldn&apos;t be loaded right now. Please try again in a minute.</p>
        )}
      </div>

      <p className="mt-6 max-w-[860px] text-sm leading-[1.6] text-body">
        Dips and aerials are welcome on the floor: only with a partner who knows the move and agrees to it, with room around you, and never as a surprise.
        Trying one for the first time? Ask an instructor first.
      </p>

      <Link href="/waiver" className="tap mt-8 inline-block font-mono text-[13px] tracking-[1px] text-blue hover:text-blue-hover">
        READ THE FULL WAIVER{waiver?.version ? ` (VERSION ${waiver.version})` : ""} →
      </Link>
    </div>
  );
}
