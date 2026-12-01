import Link from "next/link";
import { notFound } from "next/navigation";
import { deletePlannedEvent } from "@/app/admin/actions";
import { EventEditor, type Planned } from "@/components/admin/EventEditor";
import { ConfirmButton } from "@/components/admin/forms";
import { requireEditor } from "@/lib/admin";
import { todayIso } from "@/lib/dates";
import { editorData } from "../../_data";

export const metadata = { title: "Edit night" };

export default async function EditPlannedPage({ params }: PageProps<"/admin/events/plan/[id]">) {
  const { id } = await params;
  const sb = await requireEditor();
  const [{ data }, { templates, teachers }] = await Promise.all([sb.from("site_planned_events").select("*").eq("id", id).maybeSingle(), editorData(sb)]);
  if (!data) notFound();
  const planned = data as Planned & { door_event_id: string | null };

  if (planned.door_event_id) {
    return (
      <div className="max-w-[620px]">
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
      </div>
    );
  }

  return (
    <>
      <EventEditor templates={templates} teachers={teachers} planned={planned} defaultDate={planned.date} today={todayIso()} />
      <form action={deletePlannedEvent} className="mt-6 flex justify-end">
        <input type="hidden" name="id" value={planned.id} />
        <ConfirmButton label="DELETE THIS NIGHT" confirm={`Delete the ${planned.date} night? It hasn't reached the door app yet.`} />
      </form>
    </>
  );
}
