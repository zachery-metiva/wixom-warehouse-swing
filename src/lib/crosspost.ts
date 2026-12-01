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

export type PostVenue = { name: string; address: string; note: string; site: string; meetupGroup: string };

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

export function postDetails(n: PostNight, v: PostVenue) {
  const price = n.priceCents ? `$${(n.priceCents / 100).toFixed(n.priceCents % 100 ? 2 : 0)} at the door` : "Free";
  const schedule = [`Doors ${n.doors}`, n.lesson ? `lesson ${n.lesson}` : "", `social dancing ${n.social} to ${n.end}`].filter(Boolean).join(" · ");
  const lines = [
    n.description.trim(),
    n.description.trim() ? "" : null,
    schedule,
    n.teachers ? `Teaching: ${teacherList(n.teachers)}` : null,
    n.level && n.level !== "All levels" ? `Level: ${n.level}` : null,
    `${price} (cash, Venmo or card). No partner or experience needed.`,
    "",
    `${v.name}, ${v.address}`,
    v.note || null,
    "",
    `First time? Everyone signs a quick waiver on their first night: ${v.site}/waiver`,
    `All upcoming nights: ${v.site}/calendar`,
  ];
  return lines.filter((l) => l !== null).join("\n").replace(/\n{3,}/g, "\n\n").trim();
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
