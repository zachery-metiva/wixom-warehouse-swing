import { addPhoto, approveSubmissions, cleanExistingOriginals, clearAbandonedUploads, deletePhoto, rejectSubmissions, savePhoto } from "@/app/admin/actions";
import { ActionForm, ConfirmButton, ImageUpload, PendingButton } from "@/components/admin/forms";
import { AdminTitle, Field, Label, Panel } from "@/components/admin/fields";
import { requireEditor } from "@/lib/admin";
import { todayIso } from "@/lib/dates";
import type { Photo } from "@/lib/types";

export const metadata = { title: "Photos" };
// Approving a large batch converts each photo on the server.
export const maxDuration = 300;

type Submission = {
  id: string;
  batch: string;
  path: string;
  original_path: string | null;
  name: string;
  email: string;
  note: string;
  created_at: string;
  review_note?: string | null;
};

export default async function PhotosAdmin() {
  const sb = await requireEditor();
  const { data } = await sb.from("site_photos").select("*").order("sort").order("taken_on", { ascending: false });
  const photos = (data ?? []) as Photo[];
  const { data: subRows, count: waiting } = await sb
    .from("site_photo_submissions")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: true })
    .limit(200);
  const subs = (subRows ?? []) as Submission[];
  // Previews for the queue, plus each full original (shown in place of the
  // preview when the two didn't match, and behind the ORIGINAL link).
  const files = [...new Set(subs.flatMap((s) => [s.path, s.original_path].filter((p): p is string => !!p)))];
  const signed = files.length ? (await sb.storage.from("site-submissions").createSignedUrls(files, 3600)).data ?? [] : [];
  const fileUrl = new Map(signed.filter((x) => x.path && x.signedUrl).map((x) => [x.path as string, x.signedUrl]));
  const mismatch = (s: Submission) => s.review_note === "mismatch" && !!s.original_path;
  const shown = (s: Submission) => fileUrl.get(mismatch(s) ? s.original_path! : s.path) ?? "";

  // Files visitors uploaded but never sent for review (abandoned or abusive).
  const { data: abandonedRows } = await sb.rpc("site_abandoned_uploads");
  const abandoned = (abandonedRows ?? []) as { name: string; size: number }[];
  const abandonedMb = abandoned.reduce((t, r) => t + Number(r.size || 0), 0) / 1048576;
  // Gallery originals published before GPS and camera details were stripped.
  const unclean = photos.filter((p) => p.original_url && !/\/clean-[^/]*$/.test(p.original_url)).length;

  return (
    <>
      <AdminTitle kicker="FROM THE FLOOR">PHOTOS</AdminTitle>
      {subs.length ? (
        <Panel className="mb-6 border-warn/50">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-3">
            <div className="font-mono text-[10px] tracking-[2px] text-warn">SENT IN BY VISITORS · {waiting ?? subs.length} WAITING FOR REVIEW
              {(waiting ?? 0) > subs.length ? ` · SHOWING THE OLDEST ${subs.length}` : ""}</div>
            <div className="flex gap-2">
              <form action={approveSubmissions}>
                {subs.map((s) => (
                  <input key={s.id} type="hidden" name="id" value={s.id} />
                ))}
                <PendingButton label="APPROVE ALL" pending="APPROVING…" className="bg-blue px-3 py-2 font-mono text-[11px] font-bold text-ink hover:bg-blue-hover" />
              </form>
              <form action={rejectSubmissions}>
                {subs.map((s) => (
                  <input key={s.id} type="hidden" name="id" value={s.id} />
                ))}
                <ConfirmButton label="REJECT ALL" confirm={`Delete these ${subs.length} submitted photos?`} />
              </form>
            </div>
          </div>
          <p className="mb-4 text-[13px] text-body">
            Photos whose preview doesn&apos;t match the real file stay in the queue, showing the real file, for a second look.
            Only approved photos appear on the site. Rejected photos are deleted. The queue holds up to 1,000 photos; visitors see a &quot;queue is
            full&quot; message beyond that.
          </p>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3">
            {subs.map((s) => (
              <div key={s.id} className="border border-line bg-ink">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={shown(s)} alt="" className="aspect-square w-full object-cover" />
                <div className="p-2.5 text-[12px] leading-[1.45] text-body">
                  {mismatch(s) ? (
                    <div className="mb-1.5 text-advanced">
                      The preview sent with this photo didn&apos;t match the real file. This is the real photo; check it before approving.
                    </div>
                  ) : null}
                  <div className="text-white">{s.name || "Anonymous"}</div>
                  {s.email ? <div className="truncate text-muted">{s.email}</div> : null}
                  {s.note ? <div className="mt-1">{s.note}</div> : null}
                  <div className="mt-1 font-mono text-[10px] text-muted">
                    {new Date(s.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Detroit" })}
                  </div>
                  {s.original_path && fileUrl.get(s.original_path) ? (
                    <a href={fileUrl.get(s.original_path) ?? undefined} target="_blank" rel="noreferrer" className="mt-1 inline-block font-mono text-[10px] text-blue hover:underline">
                      ORIGINAL
                    </a>
                  ) : null}
                  <div className="mt-2 flex gap-2">
                    <form action={approveSubmissions}>
                      <input type="hidden" name="id" value={s.id} />
                      {mismatch(s) ? <input type="hidden" name="force" value={s.id} /> : null}
                      <PendingButton label="APPROVE" pending="APPROVING…" className="border border-blue px-2.5 py-1.5 font-mono text-[10px] text-blue hover:bg-blue/10" />
                    </form>
                    <form action={rejectSubmissions}>
                      <input type="hidden" name="id" value={s.id} />
                      <PendingButton
                        label="REJECT"
                        pending="REMOVING…"
                        className="border border-line-strong px-2.5 py-1.5 font-mono text-[10px] text-muted hover:border-advanced hover:text-advanced"
                      />
                    </form>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      ) : null}
      {abandoned.length || unclean ? (
        <Panel className="mb-6">
          {abandoned.length ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[13px] text-body">
                {abandoned.length} uploaded file{abandoned.length === 1 ? " was" : "s were"} never sent for review ({abandonedMb.toFixed(1)} MB). They
                count against the storage the door app shares.
              </p>
              <form action={clearAbandonedUploads}>
                <PendingButton label="CLEAR THEM" pending="CLEARING…" className="border border-line-strong px-3 py-2 font-mono text-[11px] text-muted hover:text-white" />
              </form>
            </div>
          ) : null}
          {unclean ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 first:mt-0">
              <p className="text-[13px] text-body">
                {unclean} gallery download{unclean === 1 ? " still carries" : "s still carry"} hidden photo details (such as GPS location). Re-save
                {unclean === 1 ? " it" : " them"} without.
              </p>
              <form action={cleanExistingOriginals}>
                <PendingButton label="STRIP DETAILS" pending="WORKING…" className="border border-line-strong px-3 py-2 font-mono text-[11px] text-muted hover:text-white" />
              </form>
            </div>
          ) : null}
        </Panel>
      ) : null}
      <Panel className="mb-6 border-blue/40">
        <div className="mb-4 font-mono text-[10px] tracking-[2px] text-blue">ADD A PHOTO</div>
        <ActionForm action={addPhoto} submit="ADD TO GALLERY">
          <div className="mb-4">
            <Label>Photo</Label>
            <ImageUpload name="url" folder="gallery" label="Choose photo" keepOriginal />
          </div>
          <div className="grid gap-x-4 sm:grid-cols-[2fr_1fr_100px]">
            <Field label="Caption (also used as alt text)" name="caption" placeholder="Dips at the end of the night" />
            <Field label="Taken on" name="taken_on" type="date" defaultValue={todayIso()} />
            <Field label="Order" name="sort" type="number" defaultValue={0} />
          </div>
        </ActionForm>
        <p className="mt-3 font-mono text-[11px] text-muted">
          Photos are shown as WebP; a full-resolution copy (with GPS and camera details removed) is kept so visitors can download it. The first photo also appears on the About page. Get permission from anyone clearly identifiable before posting.
        </p>
      </Panel>

      <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3.5">
        {photos.map((p) => (
          <div key={p.id} className="border border-line bg-ink">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.url} alt={p.caption} className="aspect-[4/3] w-full object-cover" />
            <div className="p-4">
              <ActionForm action={savePhoto}>
                <input type="hidden" name="id" value={p.id} />
                <Field label="Caption" name="caption" defaultValue={p.caption} />
                <div className="grid grid-cols-[1fr_90px] gap-x-3">
                  <Field label="Taken on" name="taken_on" type="date" defaultValue={p.taken_on} />
                  <Field label="Order" name="sort" type="number" defaultValue={p.sort} />
                </div>
              </ActionForm>
              <form action={deletePhoto} className="mt-3 flex justify-end">
                <input type="hidden" name="id" value={p.id} />
                <ConfirmButton label="DELETE" confirm="Delete this photo?" />
              </form>
            </div>
          </div>
        ))}
      </div>
      {photos.length === 0 ? <p className="text-sm text-body">No photos yet. The public gallery shows placeholder tiles until you add some.</p> : null}
    </>
  );
}
