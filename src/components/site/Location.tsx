import { CopyButton } from "@/components/site/CopyButton";
import { Heading } from "@/components/ui";
import { venue } from "@/lib/data";
import type { SiteSettings } from "@/lib/types";

/** "Find us" block: live map, full address, arrival tips, directions buttons. */
export function Location({ settings, compact = false }: { settings: SiteSettings; compact?: boolean }) {
  const v = venue(settings);
  return (
    <div className="fold-split grid border border-line bg-card md:grid-cols-[1.25fr_1fr]">
      <div className={`relative border-b border-line md:border-r md:border-b-0 ${compact ? "min-h-[260px]" : "min-h-[320px]"}`}>
        <iframe
          title={`Map to ${settings.locationName}, ${v.full}`}
          src={v.embed}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="absolute inset-0 h-full w-full border-0"
          // Darken Google's light map so it sits inside the Night Shift palette.
          style={{ filter: "invert(92%) hue-rotate(180deg) saturate(.6) brightness(.95) contrast(.9)" }}
        />
        {/* Phones: the map is a picture that opens Maps, so swiping scrolls the page instead of the map. */}
        <a
          href={v.google}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Open ${settings.locationName} in Google Maps`}
          className="absolute inset-0 flex items-end justify-end p-3 md:hidden"
        >
          <span className="bg-ink/90 px-3 py-2 text-[13px] font-semibold text-white">Tap to open in Maps ↗</span>
        </a>
      </div>
      <div className="flex flex-col p-[clamp(22px,3vw,32px)]">
        <div className="eyebrow">FIND US</div>
        <Heading hi={settings.locationName.replace(/^the\s+/i, "").toUpperCase() || "WAREHOUSE"} className="mt-2 text-[clamp(32px,3.6vw,40px)]">
          {/^the\s+/i.test(settings.locationName) ? "THE" : ""}
        </Heading>
        <address className="mt-4 text-[17px] leading-[1.55] text-white not-italic">
          {v.line1}
          <br />
          {v.line2}
        </address>
        <div className="mt-2 font-mono text-xs tracking-[1px] text-blue">TUESDAYS · 7:00 TO 10:00 PM</div>
        {settings.locationNote ? <p className="mt-4 text-sm leading-[1.6] text-body">{settings.locationNote}</p> : null}
        <div className="mt-auto flex flex-wrap gap-2.5 pt-6">
          <a
            href={v.google}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-[2px] bg-blue px-5 py-3 text-[13px] font-bold text-ink hover:bg-blue-hover"
          >
            GET DIRECTIONS ↗
          </a>
          <a
            href={v.apple}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-[2px] border border-line-strong px-5 py-3 text-[13px] font-bold text-white hover:border-blue hover:text-blue"
          >
            APPLE MAPS ↗
          </a>
          <CopyButton text={v.full} label="Copy address" />
        </div>
      </div>
    </div>
  );
}
