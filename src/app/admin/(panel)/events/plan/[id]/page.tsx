import Link from "next/link";
import { notFound } from "next/navigation";
import { deletePlannedEvent } from "@/app/admin/actions";
import { EventEditor, type Planned } from "@/components/admin/EventEditor";
import { CrossPost } from "@/components/admin/CrossPost";
import { ConfirmButton } from "@/components/admin/forms";
import { to12, type PostNight } from "@/lib/crosspost";
import { requireEditor } from "@/lib/admin";
import { todayIso } from "@/lib/dates";
import { editorData } from "../../_data";
import { NIGHT_END, postVenue } from "../../_post";

export const metadata = { title: "Edit night" };

export default async function EditPlannedPage({ params, searchParams }: PageProps<"/admin/events/plan/[id]">) {
  const { id } = await params;
  const { msg } = await searchParams;
  const sb = await requireEditor();
  const [{ data }, { templates, teachers }] = await Promise.all([sb.from("site_planned_events").select("*").eq("id", id).maybeSingle(), editorData(sb)]);
  if (!data) notFound();
  const planned = data as Planned & { door_event_id: string | null };
  const venue = await postVenue();
  const night: PostNight = {
    date: planned.date,
    name: planned.name,
    topic: planned.topic,
    level: planned.level,
    description: planned.description,
    teachers: planned.lesson_teacher,
    doors: to12(planned.doors_open),
    lesson: planned.lesson_start ? to12(planned.lesson_start) : "",
    social: to12(planned.social_start),
    end: NIGHT_END,
    priceCents: planned.price_cents,
  };
  // Once released, the website listing lives on the door-app event.
  const notes = planned.door_event_id
    ? (await sb.from("site_event_notes").select("meetup_url").eq("event_id", planned.door_event_id).maybeSingle()).data
    : null;
  const banner =
    typeof msg === "string" && msg ? (
      <div role="status" className="mb-5 border border-good/50 bg-good/10 px-4 py-3 text-sm text-good">
        {msg}
      </div>
    ) : null;

  if (planned.door_event_id) {
    return (
      <div className="max-w-[860px]">
        {banner}
        <Link href="/admin/events" className="font-mono text-[11px] text-muted hover:text-blue">
          ← EVENTS
        </Link>
        <h1 className="display mt-4 text-[40px] leading-none">
          ALREADY IN THE <span className="text-blue">DOOR APP</span>
        </h1>
        <p className="mt-4 text-sm leading-[1.6] text-body">
          This night was sent to the door app, which now owns its times, price and check-ins. Change those there; the website listing (topic,
          description, Meetup link) is still editable from the Events page.
        </p>
        <div className="mt-8">
          <CrossPost night={night} venue={venue} kind="event" id={planned.door_event_id} meetupUrl={notes?.meetup_url ?? planned.meetup_url} />
        </div>
      </div>
    );
  }

  return (
    <>
      {banner}
      <EventEditor templates={templates} teachers={teachers} planned={planned} defaultDate={planned.date} today={todayIso()} />
      <div className="mt-8 max-w-[860px]">
        <CrossPost night={night} venue={venue} kind="planned" id={planned.id} meetupUrl={planned.meetup_url} />
      </div>
      <form action={deletePlannedEvent} className="mt-6 flex justify-end">
        <input type="hidden" name="id" value={planned.id} />
        <ConfirmButton label="DELETE THIS NIGHT" confirm={`Delete the ${planned.date} night? It hasn't reached the door app yet.`} />
      </form>
    </>
  );
}
