import type { Template } from "@/components/admin/EventEditor";
import { requireEditor } from "@/lib/admin";

/** Night types from the door app plus active instructors, for the event editor. */
export async function editorData(sb: Awaited<ReturnType<typeof requireEditor>>) {
  const [tp, tr] = await Promise.all([sb.rpc("site_event_templates"), sb.from("site_instructors").select("name").eq("active", true).order("sort")]);
  const templates = ((tp.data ?? []) as Template[]).filter((t) => t && t.id && t.name);
  const teachers = (tr.data ?? []).map((t) => t.name as string);
  return { templates, teachers };
}
