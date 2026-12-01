import { EventEditor } from "@/components/admin/EventEditor";
import { requireEditor } from "@/lib/admin";
import { addDays, todayIso } from "@/lib/dates";
import { editorData } from "../_data";

export const metadata = { title: "New night" };

export default async function NewEventPage() {
  const sb = await requireEditor();
  const today = todayIso();
  const { templates, teachers } = await editorData(sb);
  // Default to the next Tuesday.
  let next = addDays(today, 1);
  while (new Date(`${next}T12:00:00Z`).getUTCDay() !== 2) next = addDays(next, 1);
  return <EventEditor templates={templates} teachers={teachers} defaultDate={next} today={today} />;
}
