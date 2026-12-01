/** Builds the copy-and-paste text for posting a night on Meetup and Facebook.
 *  Neither site lets us create the event automatically (Meetup needs its paid
 *  Pro plan; Facebook removed event creation from its API), so we prepare
 *  everything and open their create-event pages. */

export type PostNight = {
  date: string; // YYYY-MM-DD
  name: string;
  topic: string;
  level: string;
  description: string;
  teachers: string; // "Grant, Zack"
  doors: string; // "7:00 PM"
  lesson: string; // "7:00 PM" or ""
  social: string; // "7:45 PM"
  end: string; // "10:00 PM"
  priceCents: number;
};

export type PostVenue = { name: string; address: string; note: string; site: string; meetupGroup: string; weekly: ScheduleBlock[] };

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function longDate(iso: string) {
  const d = new Date(`${iso}T12:00:00Z`);
  return `${WEEKDAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

function teacherList(s: string) {
  const names = s
    .split(/,|&| and /)
    .map((x) => x.trim())
    .filter(Boolean);
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} & ${names.at(-1)}`;
}

/** Meetup caps titles at 80 characters. */
export function postTitle(n: PostNight) {
  const t = n.topic ? `${n.name}: ${n.topic}` : n.name;
  return t.length > 80 ? `${t.slice(0, 79).trimEnd()}…` : t;
}

type Block = { from: string; to: string; label: string };

/** Weekly schedule times are written without AM/PM ("7:45-10:00"); dance nights are evenings. */
function evening(t: string) {
  const m = t.trim().match(/^(\d{1,2}):(\d{2})\s*([AaPp][Mm])?$/);
  if (!m) return "";
  return m[3] ? to12(t) : `${Number(m[1]) % 12 || 12}:${m[2]} PM`;
}

/** "7:00 PM", "7:30 PM" -> "7:00 to 7:30 PM" (drop the first PM when both match). */
function range(from: string, to: string) {
  const [f, fm] = from.split(" ");
  const [t, tm] = to.split(" ");
  return fm && fm === tm ? `${f} to ${t} ${tm}` : `${from} to ${to}`;
}

/** The night's agenda. Standard Tuesdays use the weekly schedule from Settings
 *  (advanced lesson, beginner lesson, social); other nights use their own times. */
function agenda(n: PostNight, weekly: ScheduleBlock[]): Block[] {
  const w = weekly
    .map((b) => {
      const [from, to] = b.time.split("-").map(evening);
      return { from, to, label: b.label };
    })
    .filter((b) => b.from && b.to);
  const matchesWeekly = w.length >= 2 && !!n.lesson && w[0].from === n.lesson && w.at(-1)!.from === n.social;
  if (matchesWeekly) {
    return w.map((b, i) => (i === 0 && n.topic ? { ...b, label: `${n.topic} Lesson` } : b));
  }
  const out: Block[] = [];
  if (n.lesson) out.push({ from: n.lesson, to: n.social, label: n.topic ? `${n.topic} Lesson` : "Lesson" });
  out.push({ from: n.social, to: n.end, label: "Social Dance" });
  return out;
}

export type ScheduleBlock = { time: string; label: string; blurb: string };

type Section = { heading: string; by?: string; lines: string[] };

function sections(n: PostNight, v: PostVenue): Section[] {
  const blocks = agenda(n, v.weekly);
  const by = n.teachers ? `taught by ${teacherList(n.teachers)}` : undefined;
  const price = n.priceCents ? `$${(n.priceCents / 100).toFixed(n.priceCents % 100 ? 2 : 0)} at the door (cash, Venmo or card).` : "Free.";
  const out: Section[] = [{ heading: "Agenda", lines: blocks.map((b) => `${range(b.from, b.to)}: ${b.label}`) }];

  const lessons = blocks.filter((b) => /lesson/i.test(b.label));
  if (lessons.length) {
    // First lesson of the night: the topic and description from the website.
    out.push({
      heading: n.topic ? `${n.topic} Lesson` : "Swing Lesson",
      by,
      lines: [n.description.trim() || (n.level && n.level !== "All levels" ? `${n.level} level.` : "Details coming soon.")].concat(
        n.description.trim() && n.level && n.level !== "All levels" ? [`Level: ${n.level}.`] : [],
      ),
    });
    // Standard Tuesday: the beginner lesson, using its blurb from Settings.
    const beginner = v.weekly.find((b) => /beginner/i.test(b.label));
    if (lessons.length > 1 && beginner) out.push({ heading: "Beginner Modern Swing Lesson", by, lines: [beginner.blurb || "Everything you need for your first dance."] });
  } else if (n.description.trim()) {
    out.push({ heading: "About this night", lines: [n.description.trim()] });
  }

  out.push({
    heading: "Additional Info",
    lines: [
      "All experience levels are welcome, and no partner is required.",
      price,
      `First time? Everyone signs a quick waiver on their first night: ${v.site}/waiver`,
      v.note || "",
      `All upcoming nights: ${v.site}/calendar`,
    ].filter(Boolean),
  });
  return out;
}

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The description in Meetup's style: bold section headings, then lines.
 *  `html` keeps the bold when pasted into Meetup's or Facebook's editor; `text` is the plain fallback. */
export function postDetails(n: PostNight, v: PostVenue) {
  const secs = sections(n, v);
  const text = secs.map((s) => [`${s.heading}${s.by ? ` (${s.by})` : ""}`, ...s.lines].join("\n")).join("\n\n");
  const html = secs
    .map((s) => `<p><strong>${esc(s.heading)}</strong>${s.by ? ` <em>(${esc(s.by)})</em>` : ""}<br>${s.lines.map(esc).join("<br>")}</p>`)
    .join("");
  return { text, html };
}

/** The group's page, where organizers click "Create event". */
export function meetupGroupUrl(group: string) {
  return group || "https://www.meetup.com/";
}

export const FACEBOOK_CREATE_URL = "https://www.facebook.com/events/create/";

/** "19:00" or "7:00 PM" -> "7:00 PM" */
export function to12(t: string) {
  const m = t.trim().match(/^(\d{1,2}):(\d{2})\s*([AaPp][Mm])?$/);
  if (!m) return t.trim();
  if (m[3]) return `${Number(m[1])}:${m[2]} ${m[3].toUpperCase()}`;
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
}
