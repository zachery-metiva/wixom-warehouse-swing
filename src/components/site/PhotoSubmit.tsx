"use client";

import { useRef, useState } from "react";
import { browserClient } from "@/lib/supabase/browser";

type Pick = { file: File; preview: string };
type Item = { path: string; original: string | null; width: number | null; height: number | null };

const LIMIT = 15 * 1024 * 1024; // storage limit per file
const CHUNK = 25; // photos registered per request
const PARALLEL = 3; // uploads in flight at once
const SHOWN = 23; // thumbnails shown before "+N more"
// iOS Safari refuses canvases above ~16.7 megapixels.
const MAX_PIXELS = 16_000_000;

function canvasBlob(bm: ImageBitmap, scale: number, type: string, quality: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bm.width * scale));
  c.height = Math.max(1, Math.round(bm.height * scale));
  c.getContext("2d")?.drawImage(bm, 0, 0, c.width, c.height);
  return new Promise<Blob | null>((r) => c.toBlob(r, type, quality));
}

/** Small JPEG preview for the review queue. (The site's WebP is made on the
 *  server when a photo is approved; Safari can't encode WebP in the browser.) */
async function toPreview(bm: ImageBitmap, max = 1200) {
  return canvasBlob(bm, Math.min(1, max / Math.max(bm.width, bm.height)), "image/jpeg", 0.8);
}

/** Keep the original as-is unless it's over 15 MB; then re-encode as a high-quality
 *  JPEG, stepping quality and then size down until it fits. */
async function fitOriginal(file: File, bm: ImageBitmap | null): Promise<Blob> {
  if (file.size <= LIMIT) return file;
  if (!bm) throw new Error("too-big");
  let scale = Math.min(1, Math.sqrt(MAX_PIXELS / (bm.width * bm.height)));
  let q = 0.92;
  for (let i = 0; i < 12; i++) {
    const b = await canvasBlob(bm, scale, "image/jpeg", q);
    if (b && b.size <= LIMIT) return b;
    if (q > 0.8) q -= 0.06;
    else scale *= 0.85;
  }
  throw new Error("too-big");
}

export function PhotoSubmit() {
  const [picks, setPicks] = useState<Pick[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [err, setErr] = useState("");
  const [done, setDone] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const sending = useRef(false); // blocks a second tap before the button disables

  function choose(list: FileList | null) {
    if (!list) return;
    setErr("");
    const imgs = [...list].filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name));
    if (imgs.length < list.length) setErr("Only photos can be uploaded; other files were skipped.");
    setPicks((prev) => [...prev, ...imgs.map((file) => ({ file, preview: URL.createObjectURL(file) }))]);
  }

  function clear() {
    picks.forEach((p) => URL.revokeObjectURL(p.preview));
    setPicks([]);
  }

  async function submit(form: FormData) {
    if (!picks.length) return setErr("Choose at least one photo.");
    if (form.get("company")) return; // honeypot
    if (!form.get("consent")) return setErr("Please confirm the checkbox.");
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setErr("");
    const sb = browserClient();
    const meta = { p_name: String(form.get("name") ?? ""), p_email: String(form.get("email") ?? ""), p_note: String(form.get("note") ?? "") };
    const total = picks.length;
    let uploaded = 0;
    let saved = 0;
    let failed = 0;

    // Upload one photo into a chunk's folder; returns null if it can't be processed.
    async function uploadOne(file: File, batch: string): Promise<Item | null> {
      try {
        if (!file.size) return null;
        const bm = await createImageBitmap(file).catch(() => null);
        const original = await fitOriginal(file, bm);
        const id = crypto.randomUUID();
        const resized = original !== file;
        const ext = resized ? "jpg" : (file.name.split(".").pop() || "jpg").toLowerCase();
        const opath = `incoming/${batch}/${id}-original.${ext}`;
        // Send raw bytes, not a Blob: the library wraps Blobs in a form field with a
        // blank name, which Safari drops (the upload then arrives empty).
        const up1 = await sb.storage
          .from("site-submissions")
          .upload(opath, await original.arrayBuffer(), { contentType: resized ? "image/jpeg" : file.type || "image/jpeg" });
        if (up1.error) throw up1.error;
        // Photos the browser can't decode (some HEIC) have no preview; the server converts the original on approval.
        let path = opath;
        const preview = bm ? await toPreview(bm) : null;
        if (preview) {
          path = `incoming/${batch}/${id}-preview.jpg`;
          const up2 = await sb.storage.from("site-submissions").upload(path, await preview.arrayBuffer(), { contentType: "image/jpeg" });
          if (up2.error) throw up2.error;
        }
        const item = { path, original: opath, width: bm?.width ?? null, height: bm?.height ?? null };
        bm?.close();
        return item;
      } catch {
        return null;
      } finally {
        uploaded++;
        setProgress(`Uploading ${uploaded} of ${total}…`);
      }
    }

    try {
      setProgress(`Uploading 0 of ${total}…`);
      for (let start = 0; start < total; start += CHUNK) {
        const chunk = picks.slice(start, start + CHUNK).map((p) => p.file);
        // The server opens an upload group first; storage only accepts files for an open group.
        const opened = await sb.rpc("site_open_upload_batch", { p_files: chunk.length });
        // PGRST202: the database doesn't have upload groups yet; fall back to a fresh folder.
        if (opened.error && opened.error.code !== "PGRST202") throw opened.error;
        const batch = opened.error ? crypto.randomUUID() : String(opened.data);
        const items: Item[] = [];
        for (let i = 0; i < chunk.length; i += PARALLEL) {
          const res = await Promise.all(chunk.slice(i, i + PARALLEL).map((f) => uploadOne(f, batch)));
          res.forEach((r) => (r ? items.push(r) : failed++));
        }
        if (items.length) {
          const { data, error } = await sb.rpc("site_submit_photos", { p_batch: batch, p_items: items, ...meta });
          if (error) throw error;
          saved += Number(data) || items.length;
        }
      }
      clear();
      setDone(saved);
      if (failed) setErr(`${failed} photo${failed > 1 ? "s" : ""} couldn't be uploaded (unsupported or unreadable). Try those again, or send them another way.`);
    } catch (e) {
      setDone(saved);
      setErr(
        (e instanceof Error ? e.message : "Upload failed.") +
          (saved ? ` ${saved} photo${saved > 1 ? "s were" : " was"} received before the error.` : " Please try again."),
      );
    } finally {
      sending.current = false;
      setBusy(false);
      setProgress("");
    }
  }

  return (
    <div className="mt-7 border border-blue/40 bg-blue/5">
      <div className="flex flex-wrap items-center justify-between gap-3.5 px-6 py-5">
        <div className="text-sm text-strong">Got shots from a past Tuesday? We&apos;d love to add them.</div>
        <label className="cursor-pointer border border-blue px-4 py-[9px] font-mono text-xs text-blue hover:bg-blue/10">
          {done ? "SEND MORE PHOTOS +" : "SEND US YOUR PHOTOS +"}
          {/* accept=image/* + multiple opens the photo library / camera on phones */}
          <input
            ref={input}
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              setDone(0);
              choose(e.currentTarget.files);
              e.currentTarget.value = "";
            }}
          />
        </label>
      </div>

      {done && !picks.length ? (
        <div className="border-t border-blue/30 px-6 py-4 text-sm text-good" role="status">
          Thanks! We got {done} photo{done > 1 ? "s" : ""}. We&apos;ll review {done > 1 ? "them" : "it"} and add the best to the gallery.
        </div>
      ) : null}

      {picks.length ? (
        <form action={submit} className="border-t border-blue/30 px-6 py-5">
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
            {picks.slice(0, SHOWN).map((p, i) => (
              <div key={p.preview} className="relative aspect-square border border-line bg-ink">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.preview} alt="" loading="lazy" className="h-full w-full object-cover" />
                {!busy ? (
                  <button
                    type="button"
                    onClick={() =>
                      setPicks((all) => {
                        URL.revokeObjectURL(all[i].preview);
                        return all.filter((_, j) => j !== i);
                      })
                    }
                    className="absolute top-1 right-1 h-6 w-6 cursor-pointer bg-ink/80 font-mono text-[12px] text-white hover:text-blue"
                    aria-label="Remove photo"
                  >
                    ✕
                  </button>
                ) : null}
              </div>
            ))}
            {picks.length > SHOWN ? (
              <div className="flex aspect-square items-center justify-center border border-line bg-ink font-mono text-sm text-body">+{picks.length - SHOWN}</div>
            ) : null}
            {!busy ? (
              <button
                type="button"
                onClick={() => input.current?.click()}
                className="flex aspect-square cursor-pointer items-center justify-center border border-dashed border-line-strong font-mono text-xl text-muted hover:border-blue hover:text-blue"
                aria-label="Add more photos"
              >
                +
              </button>
            ) : null}
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block font-mono text-[12px] tracking-[1.5px] text-muted">YOUR NAME (FOR PHOTO CREDIT, OPTIONAL)</span>
              <input name="name" maxLength={80} className="w-full border border-line-strong bg-transparent px-3 py-2.5 text-base text-white focus:border-blue focus:outline-none" />
            </label>
            <label className="block">
              <span className="mb-1 block font-mono text-[12px] tracking-[1.5px] text-muted">EMAIL (OPTIONAL, NEVER SHOWN)</span>
              <input name="email" type="email" maxLength={254} className="w-full border border-line-strong bg-transparent px-3 py-2.5 text-base text-white focus:border-blue focus:outline-none" />
            </label>
          </div>
          <label className="mt-3 block">
            <span className="mb-1 block font-mono text-[12px] tracking-[1.5px] text-muted">WHICH NIGHT / ANYTHING WE SHOULD KNOW (OPTIONAL)</span>
            <input name="note" maxLength={500} className="w-full border border-line-strong bg-transparent px-3 py-2.5 text-base text-white focus:border-blue focus:outline-none" />
          </label>
          <input type="text" name="company" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
          <label className="mt-4 flex items-start gap-2.5 text-[13px] leading-[1.5] text-body">
            <input type="checkbox" name="consent" className="mt-0.5 h-4 w-4 accent-[var(--ws-blue)]" />
            I took these photos (or have the photographer&apos;s OK), and I&apos;m fine with Warehouse Swing posting them. Anyone clearly pictured is okay
            with it too.
          </label>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button type="submit" disabled={busy} className="cursor-pointer bg-blue px-5 py-3 text-[13px] font-bold text-ink hover:bg-blue-hover disabled:opacity-60">
              {busy ? progress || "UPLOADING…" : `SEND ${picks.length} PHOTO${picks.length > 1 ? "S" : ""}`}
            </button>
            {!busy ? (
              <button type="button" onClick={() => (clear(), setErr(""))} className="min-h-11 cursor-pointer px-1 text-[14px] font-semibold text-body hover:text-white">
                Cancel
              </button>
            ) : (
              <span className="font-mono text-[12px] text-muted">Keep this page open until it finishes.</span>
            )}
            {!busy ? <span className="font-mono text-[12px] text-muted">We review every photo before it goes up.</span> : null}
          </div>
        </form>
      ) : null}

      {err ? <div className="border-t border-blue/30 px-6 py-3 font-mono text-[12px] text-[#ff8a63]">{err}</div> : null}
    </div>
  );
}
