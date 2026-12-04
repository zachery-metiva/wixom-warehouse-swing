import type { Metadata } from "next";
import { socialLinks } from "@/components/site/Footer";
import { Location } from "@/components/site/Location";
import { NewsletterForm } from "@/components/site/NewsletterForm";
import { PageHeader } from "@/components/ui";
import { getSettings } from "@/lib/data";

export const metadata: Metadata = {
  title: "Contact",
  description: "Email Warehouse Swing, find us on Meetup and social, and get directions to the Warehouse in Wixom, MI.",
};

const HANDLE: Record<string, string> = {
  Meetup: "RSVP + ADDRESS →",
  Instagram: "@WAREHOUSE_SWING →",
  Facebook: "WAREHOUSE SWING →",
  Discord: "JOIN THE SERVER →",
};

export default async function ContactPage() {
  "use cache";
  const s = await getSettings();
  const social = socialLinks(s);

  return (
    <div className="wrap fold-one pt-12 pb-[72px]">
      <PageHeader eyebrow="GET IN TOUCH" hi="HELLO">
        SAY
      </PageHeader>

      <div className="mt-9 grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4">
        <a href={`mailto:${s.email}`} className="block border border-line bg-card p-[26px] hover:border-blue">
          <div className="font-mono text-[12px] tracking-[2px] text-muted">EMAIL</div>
          <div className="mt-2 text-[clamp(18px,2.4vw,22px)] font-bold break-all text-blue">{s.email}</div>
        </a>
        {social.map((l) => (
          <a
            key={l.label}
            href={l.href}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col justify-between gap-3 border border-line p-[26px] hover:border-blue"
          >
            <span className="text-base font-bold text-white">{l.label}</span>
            <span className="font-mono text-xs text-blue">{HANDLE[l.label]}</span>
          </a>
        ))}
      </div>

      <div className="mt-7">
        <Location settings={s} compact />
      </div>

      <div className="mt-7 flex flex-wrap items-center justify-between gap-5 border border-line bg-card p-5 sm:p-7">
        <div className="min-w-0 flex-[1_1_240px]">
          <div className="font-display text-[26px] text-white">GET THE WEEKLY RUNDOWN</div>
          <div className="mt-1 text-[13px] text-body">One email a week. Events, playlists, and the move of the week.</div>
        </div>
        <div className="flex min-w-0 flex-[1_1_320px]">
          <NewsletterForm source="contact" align="end" />
        </div>
      </div>
    </div>
  );
}
