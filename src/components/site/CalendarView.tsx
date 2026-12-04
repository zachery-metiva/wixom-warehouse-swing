"use client";

import { useEffect, useState } from "react";
import { fmt12, MONTHS, parseIso, shortLabel, WEEKDAYS } from "@/lib/dates";
import type { ScheduleItem, SiteEvent } from "@/lib/types";
import { AddToCalendar } from "./AddToCalendar";

const DOWS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const pad = (n: number) => String(n).padStart(2, "0");

export function CalendarView({
  today,
  events,
  meetupFallback,
  schedule,
}: {
  today: string;
  events: SiteEvent[];
  meetupFallback: string;
  schedule: ScheduleItem[];
}) {
  const isWeekly = (ev: SiteEvent) => ev.name === "Weekly Lessons + Social";
  const t = parseIso(today);
  const [ym, setYm] = useState({ y: t.getUTCFullYear(), m: t.getUTCMonth() });
  const [view, setView] = useState<"grid" | "list" | null>(null);
  // Tapping a night in the grid opens the list and scrolls to that night.
  const [jump, setJump] = useState<string | null>(null);
  useEffect(() => {
    if (!jump) return;
    document.getElementById(`night-${jump}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [jump]);
  const openNight = (date: string) => {
    setView("list");
    setJump(date);
  };

  const byDate = new Map(events.map((e) => [e.date, e]));
  const first = new Date(Date.UTC(ym.y, ym.m, 1));
  const startDow = first.getUTCDay();
  const dim = new Date(Date.UTC(ym.y, ym.m + 1, 0)).getUTCDate();
  const dimPrev = new Date(Date.UTC(ym.y, ym.m, 0)).getUTCDate();
  const total = Math.ceil((startDow + dim) / 7) * 7;
  const iso = (d: number) => `${ym.y}-${pad(ym.m + 1)}-${pad(d)}`;
  const monthEvents = events.filter((e) => e.date.startsWith(`${ym.y}-${pad(ym.m + 1)}`));

  const move = (delta: number) =>
    setYm(({ y, m }) => {
      const n = m + delta;
      return { y: y + Math.floor(n / 12), m: ((n % 12) + 12) % 12 };
    });

  const on = "bg-blue text-ink";
  // Until the visitor picks, the active button follows the screen size (grid on desktop, list on phones).
  const gridOn = view === "grid" ? on : view === null ? "text-body min-[700px]:bg-blue min-[700px]:text-ink" : "text-body";
  const listOn = view === "list" ? on : view === null ? "bg-blue text-ink min-[700px]:bg-transparent min-[700px]:text-body" : "text-body";
  const btn = "min-h-11 cursor-pointer px-[18px] font-mono text-[12px] tracking-[1px]";

  // List view is the default on narrow screens; CSS decides until the visitor picks.
  const gridCls = view === "list" ? "hidden" : view === "grid" ? "block" : "hidden min-[700px]:block";
  const listCls = view === "grid" ? "hidden" : view === "list" ? "block" : "block min-[700px]:hidden";

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex w-full items-center gap-2 min-[380px]:w-auto min-[380px]:gap-3.5">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => move(-1)}
            className="flex h-11 w-11 cursor-pointer items-center justify-center border border-line-strong text-lg text-white hover:border-blue hover:text-blue"
          >
            ‹
          </button>
          <div className="min-w-0 flex-1 text-center font-display text-[26px] min-[380px]:min-w-[210px] min-[380px]:flex-none min-[380px]:text-[30px] tracking-[1px] text-white" aria-live="polite">
            {MONTHS[ym.m].toUpperCase()} {ym.y}
          </div>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => move(1)}
            className="flex h-11 w-11 cursor-pointer items-center justify-center border border-line-strong text-lg text-white hover:border-blue hover:text-blue"
          >
            ›
          </button>
        </div>
        <div className="flex border border-line-strong" role="group" aria-label="Calendar view">
          <button type="button" className={`${btn} ${gridOn}`} aria-pressed={view === "grid"} onClick={() => setView("grid")}>
            GRID
          </button>
          <button type="button" className={`${btn} ${listOn}`} aria-pressed={view === "list"} onClick={() => setView("list")}>
            LIST
          </button>
        </div>
      </div>

      <div className={`mt-6 ${gridCls}`}>
        <div className="grid grid-cols-7 border-t border-l border-line">
          {DOWS.map((d) => (
            <div key={d} className="border-r border-b border-line bg-card px-2 py-2.5 text-center font-mono text-[12px] text-muted">
              {d}
            </div>
          ))}
          {Array.from({ length: total }, (_, i) => {
            const n = i - startDow + 1;
            const inMonth = n >= 1 && n <= dim;
            const date = inMonth ? iso(n) : "";
            const ev = inMonth ? byDate.get(date) : undefined;
            const isToday = date === today;
            const label = inMonth ? n : n < 1 ? dimPrev + n : n - dim;
            const Cell = ev ? "button" : "div";
            return (
              <Cell
                key={i}
                {...(ev ? { type: "button" as const, onClick: () => openNight(date), "aria-label": `${shortLabel(date)}: ${ev.name}. Show details` } : {})}
                className={`block min-h-[54px] w-full text-left align-top ${ev ? "cursor-pointer hover:bg-blue/[.12]" : ""} border-r border-b border-line px-[5px] py-1.5 min-[700px]:min-h-[92px] min-[700px]:px-2 min-[700px]:py-[9px] ${ev ? "bg-blue/[.06]" : isToday ? "bg-white/[.03]" : ""}`}
              >
                <div className={`font-mono text-xs ${!inMonth ? "text-line-strong" : ev ? "text-blue" : "text-body"}`}>{label}</div>
                {isToday ? <div className="mt-[5px] hidden bg-blue min-[700px]:inline-block px-[5px] py-0.5 font-mono text-[11px] text-ink">TODAY</div> : null}
                {ev ? <div aria-hidden className="mt-[5px] h-[7px] w-[7px] rounded-full bg-blue min-[700px]:hidden" /> : null}
                {ev ? (
                  <div className="mt-[5px] hidden border border-blue/50 min-[700px]:block px-[5px] py-[3px] font-mono text-[11px] leading-[1.35] text-blue">
                    {ev.fromDoorApp && ev.name !== "Weekly Lessons + Social" ? ev.name.toUpperCase() : "LESSONS + SOCIAL"}
                    <br />
                    {fmt12(ev.start)}
                  </div>
                ) : null}
              </Cell>
            );
          })}
        </div>
      </div>

      <div className={`mt-6 ${listCls}`}>
        <div className="flex flex-col border-b border-line">
          {monthEvents.length === 0 ? (
            <div className="border-t border-line py-6 text-sm text-body">No nights on the calendar this month yet.</div>
          ) : null}
          {monthEvents.map((ev) => {
            const past = ev.date < today;
            const tonight = ev.date === today;
            const rsvp = ev.meetupUrl || meetupFallback;
            return (
              <div
                key={ev.date}
                id={`night-${ev.date}`}
                className={`grid scroll-mt-24 grid-cols-1 gap-2 border-t border-line py-6 min-[520px]:grid-cols-[minmax(90px,110px)_1fr] min-[520px]:gap-[clamp(14px,2.5vw,24px)] ${past ? "opacity-45" : ""}`}
              >
                <div className="flex items-baseline gap-3 min-[520px]:block">
                  <div className="font-display text-[36px] leading-none text-white">{shortLabel(ev.date)}</div>
                  <div className={`mt-0.5 font-mono text-xs ${tonight ? "text-blue" : "text-muted"}`}>
                    {tonight ? "TONIGHT" : WEEKDAYS[parseIso(ev.date).getUTCDay()].toUpperCase()}
                  </div>
                </div>
                <div>
                  <div className="text-[19px] font-bold text-white">{ev.topic ? `${ev.name}: ${ev.topic}` : ev.name}</div>
                  {ev.description ? <p className="mt-1.5 text-sm text-body">{ev.description}</p> : null}
                  <div className="mt-2 font-mono text-xs leading-[1.8] text-body uppercase">
                    {isWeekly(ev)
                      ? schedule.map((it) => (
                          <div key={it.label}>
                            {it.time} {it.label}
                          </div>
                        ))
                      : `${fmt12(ev.start)} to ${fmt12(ev.end)}`}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2.5">
                    <span className="font-mono text-[12px] text-muted">
                      THE WAREHOUSE · WIXOM, MI{ev.teachers ? ` · ${ev.teachers.toUpperCase()}` : ""}
                    </span>
                    {rsvp && !past ? (
                      <a href={rsvp} target="_blank" rel="noopener noreferrer" className="tap font-mono text-[13px] text-blue hover:text-blue-hover">
                        RSVP ON MEETUP →
                      </a>
                    ) : null}
                    {!past ? <AddToCalendar ev={ev} compact /> : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
