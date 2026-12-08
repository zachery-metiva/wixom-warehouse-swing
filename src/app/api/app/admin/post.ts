import "server-only";
import { requireEditor } from "@/lib/admin";
import { FACEBOOK_CREATE_URL, longDate, meetupGroupUrl, postDetails, postTitle, to12, type PostNight } from "@/lib/crosspost";
import { NIGHT_END, postVenue } from "@/app/admin/(panel)/events/_post";

/** The copy-ready Meetup and Facebook post for one night, built by the same code
 *  as the admin's "Post to Meetup & Facebook" panel, so the app shows the same text.
 *  kind "planned": a website-only night (site_planned_events id).
 *  kind "event": a night in the door app (events id), on the given date. */
export async function meetupPost(kind: string, id: string, date: string) {
  const sb = await requireEditor();
  let night: PostNight | null = null;
  if (kind === "planned") {
    const { data: p } = await sb.from("site_planned_events").select("*").eq("id", id).maybeSingle();
    if (p) {
      night = {
        date: p.date,
        name: p.name,
        topic: p.topic,
        level: p.level,
        description: p.description,
        teachers: p.lesson_teacher,
        doors: to12(p.doors_open),
        lesson: p.lesson_start ? to12(p.lesson_start) : "",
        social: to12(p.social_start),
        end: NIGHT_END,
        priceCents: p.price_cents,
      };
    }
  } else {
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      const [ev, extra] = await Promise.all([
        sb.rpc("site_admin_events", { p_from: date, p_to: date }),
        sb.rpc("site_admin_events_post", { p_from: date, p_to: date }),
      ]);
      const e = ((ev.data ?? []) as Record<string, string>[]).find((x) => x.id === id);
      const x = ((extra.data ?? []) as { id: string; doors_open: string; price_cents: number }[]).find((r) => r.id === id);
      if (e) {
        night = {
          date: e.date,
          name: e.name,
          topic: e.topic ?? "",
          level: e.level ?? "",
          description: e.description ?? "",
          teachers: e.lesson_teacher ?? "",
          doors: to12(x?.doors_open || e.lesson_start || "7:00 PM"),
          lesson: e.lesson_start ? to12(e.lesson_start) : "",
          social: to12(e.social_start || "7:45 PM"),
          end: NIGHT_END,
          priceCents: x?.price_cents ?? 0,
        };
      }
    }
  }
  if (!night) return null;
  const venue = await postVenue();
  const details = postDetails(night, venue);
  return {
    title: postTitle(night, venue.meetup),
    when: `${longDate(night.date)}, ${night.doors} to ${night.end}`,
    location: `${venue.name}, ${venue.address}`,
    details: details.text,
    detailsHtml: details.html,
    meetupGroupUrl: meetupGroupUrl(venue.meetupGroup),
    facebookUrl: FACEBOOK_CREATE_URL,
  };
}
