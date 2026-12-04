"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useMemo, useState, type ReactNode } from "react";
import { savePlannedEvent, type FormState } from "@/app/admin/actions";
import { LEVELS, type SiteEvent } from "@/lib/types";

/** A night type from the door app's Settings → Event defaults. */
export type Template = { id: string; name: string; desc?: string; doors: string; lesson: string; social: string; capacity: number; priceCents: number };

export type Planned = {
  id: string;
  date: string;
  name: string;
  night_type: string | null;
  doors_open: string;
  lesson_start: string;
  social_start: string;
  lesson_teacher: string;
  capacity: number;
  price_cents: number;
  topic: string;
  level: string;
  description: string;
  meetup_url: string | null;
  hidden: boolean;
  enforce_capacity: boolean;
};

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MAX_NIGHTS = 100;

/** "7:00 PM" -> "19:00" for <input type=time>; "" stays "" (no lesson). */
function to24(t: string, fallback: string) {
  if (!t.trim()) return "";
  const m = t.trim().match(/^(\d{1,2}):(\d{2})\s*([AaPp])?/);
  if (!m) return fallback;
  let h = Number(m[1]);
  if (m[3]?.toLowerCase() === "p" && h < 12) h += 12;
  if (m[3]?.toLowerCase() === "a" && h === 12) h = 0;
  return `${String(h).padStart(2, "0")}:${m[2]}`;
}
function fmt12(hhmm: string) {
  if (!hhmm) return "";
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
const dow = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay();
function longDate(iso: string) {
  if (!iso) return "";
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}
function addDays(iso: string, n: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** Same rule the server uses: every chosen weekday from the first date through "until". */
export function recurDates(start: string, days: number[], until: string) {
  if (!start) return [];
  if (!days.length || !until) return [start];
  const out: string[] = [];
  for (let d = start; d <= until && out.length < MAX_NIGHTS; d = addDays(d, 1)) if (days.includes(dow(d))) out.push(d);
  return out.length ? out : [start];
}

// ---------- small pieces ----------

function Card({ title, sub, badge, right, children }: { title: string; sub?: ReactNode; badge?: string; right?: ReactNode; children?: ReactNode }) {
  return (
    <section className="border border-line bg-card">
      <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-1">
        <div>
          <h2 className="font-display text-[22px] leading-none tracking-[.5px] text-white uppercase">{title}</h2>
          {sub ? <div className="mt-1.5 text-[13px] leading-[1.5] text-body">{sub}</div> : null}
        </div>
        {badge ? <span className="shrink-0 border border-blue/40 px-2 py-1 font-mono text-[9.5px] tracking-[1.5px] text-blue">{badge}</span> : null}
        {right}
      </div>
      {children ? <div className="px-5 pt-3 pb-5">{children}</div> : <div className="pb-4" />}
    </section>
  );
}

const lbl = "mb-1.5 block font-mono text-[10.5px] tracking-[1.8px] text-[#8b8f99] uppercase";

function F({ label, hint, help, children, className = "" }: { label: string; hint?: string; help?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className={lbl}>
        {label}
        {hint ? <span className="ml-1.5 tracking-normal normal-case text-muted">({hint})</span> : null}
      </span>
      {children}
      {help ? <span className="mt-1.5 block font-mono text-[10.5px] text-muted">{help}</span> : null}
    </label>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors ${on ? "border-blue bg-blue" : "border-line-strong bg-ink"}`}
    >
      <span className={`absolute top-[3px] h-4 w-4 rounded-full transition-all ${on ? "left-[23px] bg-ink" : "left-[3px] bg-muted"}`} />
    </button>
  );
}

function ToggleRow({ title, sub, on, onChange }: { title: string; sub: ReactNode; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-4 border-t border-line py-3.5 first:border-t-0 first:pt-0">
      <div>
        <div className="text-sm font-bold text-white">{title}</div>
        <div className="mt-0.5 text-[12.5px] leading-[1.5] text-body">{sub}</div>
      </div>
      <Toggle on={on} onChange={onChange} label={title} />
    </div>
  );
}

function TeacherPicker({ value, onChange, pool }: { value: string[]; onChange: (v: string[]) => void; pool: string[] }) {
  const [guest, setGuest] = useState("");
  const remaining = pool.filter((p) => !value.includes(p));
  const add = (n: string) => {
    const name = n.trim();
    if (name && !value.includes(name)) onChange([...value, name]);
  };
  return (
    <>
      <div className="flex min-h-9 flex-wrap items-center gap-2">
        {value.length === 0 ? <span className="text-[13px] text-muted">No one added yet</span> : null}
        {value.map((n) => (
          <span key={n} className="inline-flex items-center gap-1.5 border border-blue bg-blue/10 py-1 pr-1 pl-2.5 text-[13px] text-white">
            {n}
            <button
              type="button"
              onClick={() => onChange(value.filter((v) => v !== n))}
              className="cursor-pointer px-1 font-mono text-[11px] text-blue hover:text-white"
              aria-label={`Remove ${n}`}
            >
              ✕
            </button>
          </span>
        ))}
      </div>
      {remaining.length ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {remaining.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => add(n)}
              className="cursor-pointer border border-line-strong px-2.5 py-1 text-[12.5px] text-body hover:border-blue hover:text-blue"
            >
              + {n}
            </button>
          ))}
        </div>
      ) : null}
      <div className="mt-3 flex gap-2">
        <input
          value={guest}
          onChange={(e) => setGuest(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add(guest);
              setGuest("");
            }
          }}
          placeholder="Add a guest instructor…"
          className="field flex-1"
        />
        <button
          type="button"
          disabled={!guest.trim()}
          onClick={() => (add(guest), setGuest(""))}
          className="cursor-pointer border border-line-strong px-3.5 font-mono text-[11px] text-body hover:border-blue hover:text-blue disabled:opacity-40"
        >
          ADD
        </button>
      </div>
    </>
  );
}

function DoorPreview({ name, doors, teachers, capacity, price, enforce }: { name: string; doors: string; teachers: string[]; capacity: number; price: number; enforce: boolean }) {
  return (
    <div className="border border-line bg-ink p-5">
      <div className="mb-3 flex items-center gap-2 font-mono text-[10px] tracking-[1.5px] text-muted">
        <span className="inline-block h-[7px] w-[7px] rounded-full bg-[#e11d48]" />
        HOW IT LOOKS ON THE DOOR IPAD
      </div>
      <div className="text-xl font-bold text-white">{name || "Untitled night"}</div>
      <div className="mt-1 text-[13px] text-body">
        {teachers.length ? (
          <>
            <b className="text-white">{teachers[0]}</b>
            {teachers.length > 1 ? ` +${teachers.length - 1}` : ""} teaching
          </>
        ) : (
          "No instructor"
        )}
        {" · "}Doors <b className="text-white">{fmt12(doors) || "TBA"}</b>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {[
          ["CAPACITY", `${capacity || 0}${enforce ? " · hard" : ""}`],
          ["DOOR PRICE", `$${price || 0}`],
          ["STATUS", "Live at 6 PM"],
        ].map(([l, v]) => (
          <div key={l} className="border border-line bg-card px-3 py-2.5">
            <div className="font-mono text-[9px] tracking-[1.5px] text-muted">{l}</div>
            <div className="mt-1 text-[15px] font-bold text-white">{v}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** The calendar row, laid out for the narrow preview column (same type and colors as the site). */
function SitePreview({ ev, today, dimmed }: { ev: SiteEvent; today: string; dimmed: boolean }) {
  const d = new Date(`${ev.date}T12:00:00Z`);
  const mon = d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }).toUpperCase();
  return (
    <div className={`border border-line bg-ink p-4 ${dimmed ? "opacity-50" : ""}`}>
      <div className="flex gap-4">
        <div className="w-[74px] shrink-0">
          <div className="font-display text-[34px] leading-none text-white">
            {mon} {String(d.getUTCDate()).padStart(2, "0")}
          </div>
          <div className={`mt-1 font-mono text-xs ${ev.date === today ? "text-blue" : "text-muted"}`}>
            {ev.date === today ? "TONIGHT" : DAY_NAMES[d.getUTCDay()].toUpperCase()}
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-[17px] leading-snug font-bold text-white">{ev.topic ? `${ev.name}: ${ev.topic}` : ev.name}</div>
          <div className="mt-1 text-[13px] leading-[1.5] text-body">
            {fmt12(ev.start)} · The Warehouse, Wixom{ev.teachers ? ` · with ${ev.teachers}` : ""}
          </div>
          {ev.level !== "All levels" || ev.description ? (
            <div className="mt-2 text-[12.5px] leading-[1.55] text-body">
              {ev.level !== "All levels" ? (
                <span className="mr-2 border border-line-strong px-1.5 py-0.5 font-mono text-[10px] text-strong uppercase">{ev.level}</span>
              ) : null}
              {ev.description}
            </div>
          ) : null}
          <span className="mt-3 inline-block border border-blue px-3 py-1.5 font-mono text-[11px] tracking-[1px] text-blue">+ ADD TO CALENDAR</span>
        </div>
      </div>
    </div>
  );
}

// ---------- main ----------

export function EventEditor({
  templates,
  planned,
  defaultDate,
  today,
  teachers: pool,
}: {
  templates: Template[];
  planned?: Planned;
  defaultDate: string;
  today: string;
  teachers: string[];
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState<FormState, FormData>(savePlannedEvent, null);
  const plannedId = planned?.id;
  useEffect(() => {
    if (!state?.ok) return;
    const msg = encodeURIComponent(state.message);
    // One new night: go to its page to post it on Meetup and Facebook. Otherwise back to the list.
    router.push(state.id ? `/admin/events/plan/${state.id}?msg=${msg}` : plannedId ? `/admin/events/plan/${plannedId}?msg=${msg}` : `/admin/events?msg=${msg}`);
  }, [state, router, plannedId]);

  const first = templates[0];
  const [nightType, setNightType] = useState(planned ? (planned.night_type ?? "") : (first?.id ?? ""));
  const [name, setName] = useState(planned?.name ?? first?.name ?? "Tuesday Social & Lesson");
  const [date, setDate] = useState(planned?.date ?? defaultDate);
  const [doors, setDoors] = useState(planned ? to24(planned.doors_open, "19:00") : first?.doors || "19:00");
  const [lesson, setLesson] = useState(planned ? to24(planned.lesson_start, "") : (first?.lesson ?? "19:00"));
  const [social, setSocial] = useState(planned ? to24(planned.social_start, "19:45") : first?.social || "19:45");
  const [capacity, setCapacity] = useState(planned?.capacity ?? first?.capacity ?? 100);
  const [price, setPrice] = useState((planned?.price_cents ?? first?.priceCents ?? 1000) / 100);
  const [teachers, setTeachers] = useState<string[]>(
    planned?.lesson_teacher
      ? planned.lesson_teacher
          .split(/,|&| and /)
          .map((s) => s.trim())
          .filter(Boolean)
      : [],
  );
  const [topic, setTopic] = useState(planned?.topic ?? "");
  const [level, setLevel] = useState(planned?.level ?? "All levels");
  const [description, setDescription] = useState(planned?.description ?? "");
  const [meetup, setMeetup] = useState(planned?.meetup_url ?? "");
  const [onSite, setOnSite] = useState(!planned?.hidden);
  const [enforce, setEnforce] = useState(planned?.enforce_capacity ?? false);
  const [repeat, setRepeat] = useState(false);
  const [days, setDays] = useState<number[]>(() => [dow(planned?.date ?? defaultDate)]);
  const [until, setUntil] = useState(() => addDays(planned?.date ?? defaultDate, 7 * 11));
  const [preview, setPreview] = useState<"site" | "door">("site");

  function pick(t: Template | null) {
    if (!t) return setNightType("");
    setNightType(t.id);
    setName(t.name);
    setDoors(t.doors || "19:00");
    setLesson(t.lesson ?? "");
    setSocial(t.social || "19:45");
    setCapacity(t.capacity);
    setPrice(t.priceCents / 100);
  }

  const dates = useMemo(() => (repeat && !planned ? recurDates(date, days, until) : date ? [date] : []), [repeat, planned, date, days, until]);
  const sendDate = date ? addDays(date, -7) : "";
  const sendsNow = !!date && sendDate <= today;
  const valid = !!name.trim() && !!date && !!doors && capacity >= 1 && (!repeat || days.length > 0);

  const siteEvent: SiteEvent = {
    date: date || today,
    name: name || "Untitled night",
    topic,
    level,
    description,
    teachers: teachers.join(" & "),
    meetupUrl: meetup || null,
    fromDoorApp: false,
    start: lesson || social || doors || "19:00",
    end: "22:00",
  };

  return (
    <form action={action}>
      {/* everything the server needs, kept in sync with the controls */}
      <input type="hidden" name="id" value={planned?.id ?? ""} />
      <input type="hidden" name="night_type" value={nightType} />
      <input type="hidden" name="lesson_teacher" value={teachers.join(", ")} />
      <input type="hidden" name="hidden" value={onSite ? "" : "on"} />
      <input type="hidden" name="enforce_capacity" value={enforce ? "on" : ""} />
      {repeat && !planned ? (
        <>
          {days.map((d) => (
            <input key={d} type="hidden" name="days" value={d} />
          ))}
          <input type="hidden" name="until" value={until} />
        </>
      ) : null}

      <div className="mb-6">
        <div className="mb-3 flex items-center gap-2 font-mono text-[11px] tracking-[1.5px] text-muted">
          <Link href="/admin/events" className="hover:text-blue">
            ← EVENTS
          </Link>
          <span className="text-line-strong">/</span>
          <span className="text-white">{planned ? "EDIT NIGHT" : "NEW NIGHT"}</span>
        </div>
        <div className="font-mono text-[11px] tracking-[3px] text-blue">{planned ? "PLANNED ON THE WEBSITE" : "NEW EVENT"}</div>
        <h1 className="display mt-2 text-[clamp(36px,5vw,48px)] leading-none">
          {planned ? "EDIT THIS " : "CREATE AN "}
          <span className="text-blue">EVENT NIGHT</span>
        </h1>
        <p className="mt-3 max-w-[620px] text-sm leading-[1.6] text-body">
          It shows on the public calendar right away. Seven days before the night it&apos;s sent to the door app, ready for check-in, the same way a
          night made there would be.
        </p>
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="flex min-w-0 flex-col gap-3.5">
          {templates.length ? (
            <Card title="What kind of night?" sub="Pick a night type and the usual times, capacity and price fill in. The types come from the door app's Settings → Event defaults.">
              <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3">
                {[...templates, null].map((t) => {
                  const active = t ? nightType === t.id : nightType === "";
                  return (
                    <button
                      key={t?.id ?? "custom"}
                      type="button"
                      onClick={() => pick(t)}
                      aria-pressed={active}
                      className={`cursor-pointer border p-3.5 text-left transition-colors ${active ? "border-blue bg-blue/10" : "border-line bg-ink hover:border-line-strong"}`}
                    >
                      <div className={`text-sm font-bold ${active ? "text-blue" : "text-white"}`}>{t?.name ?? "Custom"}</div>
                      <div className="mt-1 text-[12px] leading-[1.45] text-body">{t ? t.desc || `${fmt12(t.doors)} doors · $${t.priceCents / 100}` : "Set everything yourself."}</div>
                    </button>
                  );
                })}
              </div>
            </Card>
          ) : null}

          <Card title="Basics" sub="Shown on the website calendar and in the door console." badge="REQUIRED">
            <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
              <F label="Event name">
                <input name="name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Tuesday Social & Lesson" className="field" />
              </F>
              <F label="Date" help={date ? longDate(date) : undefined}>
                <input
                  type="date"
                  name="date"
                  required
                  min={today}
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    if (e.target.value && !planned) setDays((ds) => (ds.length <= 1 ? [dow(e.target.value)] : ds));
                  }}
                  className="field [color-scheme:dark]"
                />
              </F>
            </div>
          </Card>

          <Card title="Schedule" sub={<>Door staff use these to mark late arrivals as &ldquo;social only&rdquo;.</>}>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <F label="Doors open">
                <input type="time" name="doors_open" required value={doors} onChange={(e) => setDoors(e.target.value)} className="field [color-scheme:dark]" />
              </F>
              <F label="Lesson" hint="optional" help={lesson ? undefined : "No lesson"}>
                <input type="time" name="lesson_start" value={lesson} onChange={(e) => setLesson(e.target.value)} className="field [color-scheme:dark]" />
              </F>
              <F label="Social start">
                <input type="time" name="social_start" value={social} onChange={(e) => setSocial(e.target.value)} className="field [color-scheme:dark]" />
              </F>
              <F label="Capacity">
                <input type="number" name="capacity" min={1} value={capacity} onChange={(e) => setCapacity(parseInt(e.target.value) || 0)} className="field" />
              </F>
            </div>
            {lesson ? (
              <button type="button" onClick={() => setLesson("")} className="mt-2 cursor-pointer font-mono text-[10.5px] text-muted hover:text-blue">
                NO LESSON THIS NIGHT
              </button>
            ) : null}
          </Card>

          <Card title="Who's teaching" sub="Listed on the website and the door console.">
            <TeacherPicker value={teachers} onChange={setTeachers} pool={pool} />
          </Card>

          <Card
            title="Price"
            sub={
              <>
                The door price for this night. Student and other prices come from the door app&apos;s pricing settings. Use <b className="text-white">$0</b>{" "}
                for a free night.
              </>
            }
          >
            <div className="max-w-[200px]">
              <F label="Door price">
                <span className="relative block">
                  <span className="absolute top-1/2 left-3 -translate-y-1/2 text-muted">$</span>
                  <input type="number" name="price" min={0} step="0.5" value={price} onChange={(e) => setPrice(Number(e.target.value))} className="field pl-7" />
                </span>
              </F>
            </div>
          </Card>

          <Card title="Website listing" sub="What dancers see on the calendar. None of this goes to the door app.">
            <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
              <F label="Topic" hint="optional">
                <input name="topic" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Whip variations" maxLength={120} className="field" />
              </F>
              <F label="Level">
                <select name="level" value={level} onChange={(e) => setLevel(e.target.value)} className="field bg-ink">
                  {LEVELS.map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
              </F>
            </div>
            <F label="Description" hint={`${description.length} / 500`} className="mt-4">
              <textarea
                name="description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value.slice(0, 500))}
                placeholder="What dancers should know about this night…"
                className="field leading-[1.5]"
              />
            </F>
            {planned ? null : (
              <F label="Meetup link" hint="optional" className="mt-4" help="Or post it to Meetup after saving; the next page helps with that.">
                <input type="url" name="meetup_url" value={meetup} onChange={(e) => setMeetup(e.target.value)} placeholder="https://www.meetup.com/…" className="field" />
              </F>
            )}
            <div className="mt-5">
              <ToggleRow title="Show on the website" sub="Turn off to plan it quietly. It still goes to the door app 7 days out." on={onSite} onChange={setOnSite} />
            </div>
          </Card>

          {!planned ? (
            <Card title="Recurring" sub="Create the same night on a weekly schedule." right={<Toggle on={repeat} onChange={setRepeat} label="Recurring" />}>
              {repeat ? (
                <>
                  <span className={lbl}>Repeats on</span>
                  <div className="flex flex-wrap gap-1.5">
                    {DAYS.map((d, i) => {
                      const on = days.includes(i);
                      return (
                        <button
                          key={d}
                          type="button"
                          aria-pressed={on}
                          onClick={() => setDays(on ? days.filter((x) => x !== i) : [...days, i].sort())}
                          className={`w-12 cursor-pointer border py-2 font-mono text-[11px] ${on ? "border-blue bg-blue text-ink" : "border-line-strong text-body hover:border-blue"}`}
                        >
                          {d.toUpperCase()}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-4 max-w-[220px]">
                    <F label="Until">
                      <input type="date" min={date} value={until} onChange={(e) => setUntil(e.target.value)} className="field [color-scheme:dark]" />
                    </F>
                  </div>
                  <div className="mt-4 flex items-start gap-3 border border-blue/40 bg-blue/5 px-4 py-3">
                    <span className="font-mono text-blue">↻</span>
                    <div>
                      <div className="text-sm font-bold text-white">{days.length ? `Every ${days.map((d) => DAY_NAMES[d]).join(", ")}` : "No days picked"}</div>
                      <div className="mt-0.5 text-[12.5px] text-body">
                        First on {longDate(dates[0] ?? date)} · last on {longDate(dates.at(-1) ?? date)} · {dates.length} night{dates.length === 1 ? "" : "s"}
                        {dates.length >= MAX_NIGHTS ? ` (${MAX_NIGHTS} max at once)` : ""}. Dates that already have a night are skipped.
                      </div>
                    </div>
                  </div>
                </>
              ) : null}
            </Card>
          ) : null}

          <Card title="Door settings" sub="How check-in behaves on the night.">
            <ToggleRow
              title="Enforce capacity at the door"
              sub={`Once ${capacity || 0} are checked in, the kiosk stops self check-in (door staff can still add walk-ins).`}
              on={enforce}
              onChange={setEnforce}
            />
            <p className="mt-1 border-t border-line pt-3.5 text-[12.5px] leading-[1.5] text-body">
              Walk-ins, waivers and minors follow the door app&apos;s venue settings. The night arrives in the door app <b className="text-white">not live</b>{" "}
              and switches itself live at <b className="text-white">6 PM</b> on the night, unless door staff already started another night that day.
            </p>
          </Card>

          <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-x-3 gap-y-2.5 border border-line bg-[rgba(16,17,20,.96)] px-4 py-3 backdrop-blur sm:px-5 sm:py-4">
            <div className="min-w-0 basis-full text-[12.5px] leading-[1.45] text-body sm:basis-0 sm:flex-1 sm:text-[13px]">
              <span className="font-mono text-blue">✓</span>{" "}
              {dates.length > 1 ? `Creates ${dates.length} nights` : planned ? "Saving this night" : "Single night"}
              {date ? (
                <>
                  {" · "}
                  {sendsNow ? "goes to the door app right away (within 7 days)" : `goes to the door app ${longDate(sendDate)}`}
                </>
              ) : null}
            </div>
            {state && !state.ok ? <span className="w-full font-mono text-[11px] text-[#ff8a63] sm:w-auto">{state.message}</span> : null}
            <Link href="/admin/events" className="ml-auto border border-line-strong px-4 py-3 font-mono text-[11px] text-muted hover:border-advanced hover:text-advanced sm:ml-0">
              DISCARD
            </Link>
            <button
              type="submit"
              disabled={!valid || pending}
              className="cursor-pointer bg-blue px-5 py-3 text-[13px] font-bold text-ink hover:bg-blue-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending ? "SAVING…" : planned ? "SAVE NIGHT" : dates.length > 1 ? `ADD ${dates.length} NIGHTS` : "ADD TO CALENDAR"}
            </button>
          </div>
        </div>

        {/* live preview */}
        <aside className="xl:sticky xl:top-6">
          <div className="grid grid-cols-2 border border-line">
            {(
              [
                ["site", "WEBSITE CALENDAR"],
                ["door", "DOOR CONSOLE"],
              ] as const
            ).map(([k, l]) => (
              <button
                key={k}
                type="button"
                onClick={() => setPreview(k)}
                className={`cursor-pointer py-2.5 font-mono text-[10.5px] tracking-[1.5px] ${preview === k ? "bg-blue text-ink" : "text-body hover:text-white"}`}
              >
                {l}
              </button>
            ))}
          </div>
          <div className="border border-t-0 border-line bg-card p-4">
            <div className="mb-3 flex justify-between font-mono text-[10px] tracking-[1.5px] text-muted">
              <span>LIVE PREVIEW</span>
              <span className="tracking-normal">Updates as you type</span>
            </div>
            {preview === "site" ? (
              <SitePreview ev={siteEvent} today={today} dimmed={!onSite} />
            ) : (
              <DoorPreview name={name} doors={doors} teachers={teachers} capacity={capacity} price={price} enforce={enforce} />
            )}
            <p className="mt-3 text-[12px] leading-[1.5] text-muted">
              {preview === "site"
                ? onSite
                  ? "Dancers see this row on the calendar and home page."
                  : "Hidden: dancers won't see this night on the website."
                : "Door staff see this on the iPad once the night arrives in the door app."}
            </p>
          </div>
        </aside>
      </div>
    </form>
  );
}
