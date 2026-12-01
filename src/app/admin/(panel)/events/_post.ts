import { getSettings, venue } from "@/lib/data";
import type { PostVenue } from "@/lib/crosspost";

/** Venue details for the post-to-Meetup/Facebook helper, from site Settings. */
export async function postVenue(): Promise<PostVenue> {
  const s = await getSettings();
  const v = venue(s);
  return {
    name: s.locationName,
    address: v.full,
    note: s.locationNote,
    site: (process.env.NEXT_PUBLIC_SITE_URL ?? "https://warehouseswing.com").replace(/\/$/, ""),
    meetupGroup: s.links.meetup,
    weekly: s.schedule,
    meetup: s.meetup,
  };
}

/** Social runs until 10 PM, as on the public calendar. */
export const NIGHT_END = "10:00 PM";
