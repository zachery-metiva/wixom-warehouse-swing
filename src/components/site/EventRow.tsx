import Link from "next/link";
import { fmt12, parseIso, shortLabel, WEEKDAYS } from "@/lib/dates";
import type { SiteEvent } from "@/lib/types";
import { AddToCalendar } from "./AddToCalendar";

export function EventRow({ ev, today }: { ev: SiteEvent; today: string }) {
  const tonight = ev.date === today;
  return (
    <div className="grid grid-cols-[minmax(96px,120px)_1fr_auto] items-center gap-[clamp(14px,2.5vw,24px)] border-t border-line py-[22px]">
      <div>
        <div className="font-display text-[34px] leading-none text-white">{shortLabel(ev.date)}</div>
        <div className={`font-mono text-xs ${tonight ? "text-blue" : "text-muted"}`}>{tonight ? "TONIGHT" : WEEKDAYS[parseIso(ev.date).getUTCDay()].toUpperCase()}</div>
      </div>
      <div className="min-w-0">
        <Link href="/calendar" className="text-[19px] font-bold text-white hover:text-blue">
          {ev.topic ? `${ev.name}: ${ev.topic}` : ev.name}
        </Link>
        <div className="mt-0.5 text-sm text-body">
          {fmt12(ev.start)} · The Warehouse, Wixom{ev.teachers ? ` · with ${ev.teachers}` : ""}
        </div>
      </div>
      <div className="col-span-2 col-start-2 min-[700px]:col-span-1 min-[700px]:col-start-auto">
        <AddToCalendar ev={ev} />
      </div>
    </div>
  );
}
