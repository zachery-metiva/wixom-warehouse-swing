import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { AddToCalendar } from "@/components/site/AddToCalendar";
import { Wordmark } from "@/components/ui";
import { getSettings, getUpcoming, venue } from "@/lib/data";
import { fmt12, parseIso, SHORT, WEEKDAYS } from "@/lib/dates";

export const metadata: Metadata = {
  title: "Links",
  description: "Warehouse Swing: RSVP, the weekly schedule, first-timer info, the waiver, and where to find us.",
};

const utm = (url: string) => {
  if (!url || url.startsWith("mailto:")) return url;
  try {
    const u = new URL(url);
    u.searchParams.set("utm_source", "links");
    return u.toString();
  } catch {
    return url;
  }
};

/** "instagram.com/warehouse_swing/" -> "@warehouse_swing" */
function handle(url: string) {
  try {
    const seg = new URL(url).pathname.split("/").filter(Boolean)[0];
    return seg ? `@${seg}` : "";
  } catch {
    return "";
  }
}

type Btn = { label: string; sub?: string; href: string; ext?: boolean; tag?: string; primary?: boolean };

function LinkButton({ b }: { b: Btn }) {
  const cls = b.primary
    ? "border-blue bg-blue text-ink hover:bg-blue-hover"
    : "border-line-strong bg-card/85 text-white hover:border-blue [&:hover_.lb-label]:text-blue";
  const inner = (
    <>
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center font-mono text-[12px] tracking-[1px] ${
          b.primary ? "bg-ink/15 text-ink" : "border border-line bg-recess text-blue"
        }`}
        aria-hidden
      >
        {b.tag}
      </span>
      <span className="min-w-0 flex-1">
        <span className="lb-label block text-[15px] leading-tight font-bold tracking-[.5px]">{b.label}</span>
        {b.sub ? <span className={`mt-0.5 block truncate text-[12.5px] ${b.primary ? "text-ink/75" : "text-muted"}`}>{b.sub}</span> : null}
      </span>
      <span className="font-mono text-[13px]" aria-hidden>
        {b.ext ? "↗" : "→"}
      </span>
    </>
  );
  const className = `flex min-h-[60px] w-full items-center gap-3.5 border px-3 py-2.5 text-left transition-colors ${cls}`;
  return b.ext ? (
    <a href={utm(b.href)} target="_blank" rel="noopener noreferrer" className={className}>
      {inner}
    </a>
  ) : (
    <Link href={b.href} className={className}>
      {inner}
    </Link>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="w-full">
      <div className="mb-2.5 flex items-center gap-3 font-mono text-[12px] tracking-[2.5px] text-muted">
        {title}
        <span className="h-px flex-1 bg-line" />
      </div>
      <div className="flex flex-col gap-2.5">{children}</div>
    </section>
  );
}

export default async function LinksPage() {
  "use cache";
  const [s, { today, events }] = await Promise.all([getSettings(), getUpcoming(1)]);
  const v = venue(s);
  const next = events[0];
  const d = next ? parseIso(next.date) : null;
  const when = next && d ? (next.date === today ? "TONIGHT" : `${WEEKDAYS[d.getUTCDay()].toUpperCase()} · ${SHORT[d.getUTCMonth()]} ${d.getUTCDate()}`) : "";

  const social = [
    { label: "Instagram", href: s.links.instagram },
    { label: "Facebook", href: s.links.facebook },
    { label: "Discord", href: s.links.discord },
    { label: "Meetup", href: s.links.meetup },
  ].filter((l) => l.href);

  const thisWeek: Btn[] = [
    ...(s.links.meetup
      ? [{ label: "RSVP ON MEETUP", sub: "Let us know you're coming", href: s.links.meetup, ext: true, tag: "RSVP", primary: true }]
      : []),
    { label: "THE CALENDAR", sub: "Every Tuesday, plus special nights", href: "/calendar", tag: "CAL", primary: !s.links.meetup },
    { label: "FIRST TIME? START HERE", sub: "What to expect, pricing, what to wear", href: "/faq", tag: "NEW" },
  ];
  const beforeYouCome: Btn[] = [
    s.links.waiver
      ? { label: "SIGN THE WAIVER", sub: "Skip the line at the door", href: s.links.waiver, ext: true, tag: "SIGN" }
      : { label: "READ THE WAIVER", sub: "The one you'll sign on your first night", href: "/waiver", tag: "DOC" },
    { label: "CODE OF CONDUCT", sub: "Ask, accept no, dance safe", href: "/code-of-conduct", tag: "COC" },
    { label: "GET DIRECTIONS", sub: v.line1 || s.locationName, href: v.google, ext: true, tag: "MAP" },
  ];
  const community: Btn[] = [
    ...(s.links.discord ? [{ label: "JOIN THE DISCORD", sub: "Chat, rides, practice partners", href: s.links.discord, ext: true, tag: "DC" }] : []),
    ...(s.links.instagram ? [{ label: "INSTAGRAM", sub: handle(s.links.instagram), href: s.links.instagram, ext: true, tag: "IG" }] : []),
    ...(s.links.facebook ? [{ label: "FACEBOOK", sub: "Wixom Warehouse Swing", href: s.links.facebook, ext: true, tag: "FB" }] : []),
    { label: "LEARN THE MOVES", sub: "Step-by-step breakdowns from the floor", href: "/moves", tag: "MV" },
  ];
  const more: Btn[] = [
    ...s.customLinks.map((l) => ({ label: l.label.toUpperCase(), href: l.url, ext: true, tag: "↗" })),
    { label: "EMAIL US", sub: s.email, href: `mailto:${s.email}`, ext: true, tag: "@" },
  ];

  return (
    <main
      className="flex min-h-screen flex-col items-center px-5 pt-12 pb-11"
      style={{
        backgroundImage:
          "radial-gradient(ellipse 600px 320px at 50% 0,rgba(46,182,245,.14),transparent 70%),repeating-linear-gradient(0deg,rgba(46,182,245,.045) 0,rgba(46,182,245,.045) 1px,transparent 1px,transparent 64px),repeating-linear-gradient(90deg,rgba(46,182,245,.045) 0,rgba(46,182,245,.045) 1px,transparent 1px,transparent 64px)",
      }}
    >
      <div className="flex w-full max-w-[440px] flex-col items-center gap-7">
        <header className="flex flex-col items-center">
          <Image src="/logo.png" alt="Warehouse Swing logo" width={96} height={96} priority className="h-24 w-24 border border-line object-cover" />
          <div className="mt-4">
            <Wordmark size={32} />
          </div>
          <div className="mt-2 text-center font-mono text-[12px] tracking-[2px] text-muted">WIXOM, MI · TUESDAYS 7:00 TO 10:00 PM</div>
          {social.length ? (
            <nav aria-label="Social" className="mt-4 flex flex-wrap justify-center gap-2">
              {social.map((l) => (
                <a
                  key={l.label}
                  href={utm(l.href)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-10 items-center border border-line px-3 font-mono text-[12px] tracking-[1.5px] text-body uppercase hover:border-blue hover:text-blue"
                >
                  {l.label}
                </a>
              ))}
            </nav>
          ) : null}
        </header>

        {next ? (
          <section className="w-full border border-blue/60 bg-[#0f1a22]/90 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <span className="font-mono text-[12px] tracking-[2px] whitespace-nowrap text-blue">NEXT UP · {when}</span>
              <span className="font-mono text-[12px] tracking-[1px] whitespace-nowrap text-muted">
                {fmt12(next.start)} TO {fmt12(next.end)}
              </span>
            </div>
            <div className="mt-2 font-display text-[26px] leading-none tracking-[.5px] text-white uppercase">{next.name}</div>
            {next.topic ? <div className="mt-1.5 text-[13px] text-body">{next.topic}</div> : null}
            <div className="mt-1.5 text-[13px] text-muted">
              {s.locationName}
              {v.line1 ? ` · ${v.line1}` : ""}
            </div>
            <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
              <AddToCalendar ev={next} />
              {next.meetupUrl ? (
                <a href={utm(next.meetupUrl)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center border border-line-strong px-3.5 font-mono text-[13px] tracking-[1px] text-white hover:border-blue hover:text-blue">
                  RSVP ↗
                </a>
              ) : null}
            </div>
          </section>
        ) : null}

        <Section title="THIS WEEK">
          {thisWeek.map((b) => (
            <LinkButton key={b.label} b={b} />
          ))}
        </Section>
        <Section title="BEFORE YOU COME">
          {beforeYouCome.map((b) => (
            <LinkButton key={b.label} b={b} />
          ))}
        </Section>
        <Section title="COMMUNITY">
          {community.map((b) => (
            <LinkButton key={b.label} b={b} />
          ))}
        </Section>
        <Section title="MORE">
          {more.map((b) => (
            <LinkButton key={b.label + b.href} b={b} />
          ))}
        </Section>

        <footer className="flex flex-col items-center">
          <Link href="/" className="tap font-mono text-[13px] tracking-[2px] text-muted hover:text-blue">
            WAREHOUSESWING.COM →
          </Link>
          <div className="mt-2.5 font-mono text-[12px] tracking-[2px] text-line-strong">SEE YOU TUESDAY.</div>
        </footer>
      </div>
    </main>
  );
}
