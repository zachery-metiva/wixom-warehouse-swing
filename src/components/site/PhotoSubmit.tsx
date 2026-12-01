"use client";

import { useRef, useState } from "react";
import { browserClient } from "@/lib/supabase/browser";

type Pick = { file: File; preview: string };
const MAX = 20;

/** Resize to a WebP for viewing; keep the original for full-resolution downloads. */
async function toWebp(file: File, max = 2000): Promise<{ blob: Blob; width: number; height: number } | null> {
  const bm = await createImageBitmap(file).catch(() => null);
  if (!bm) return null;
  const scale = Math.min(1, max / Math.max(bm.width, bm.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bm.width * scale);
  c.height = Math.round(bm.height * scale);
  c.getContext("2d")?.drawImage(bm, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/webp", 0.85));
  return blob ? { blob, width: bm.width, height: bm.height } : null;
}

export function PhotoSubmit() {
  const [openPanel, setOpenPanel] = useState(false);
  const [picks, setPicks] = useState<Pick[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [err, setErr] = useState("");
  const [done, setDone] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  async function choose(list: FileList | null) {
    if (!list) return;
    setErr("");
    // Copy each file into memory right away. Safari can lose access to picked
    // files once the input changes, which then uploads an empty body.
    const files = (
      await Promise.all(
        [...list].map(async (f) => {
          try {
            const buf = await f.arrayBuffer();
            return buf.byteLength ? new File([buf], f.name, { type: f.type || "image/jpeg", lastModified: f.lastModified }) : null;
          } catch {
            return null;
          }
        }),
      )
    ).filter((f): f is File => !!f);
    const unreadable = list.length - files.length;
    const imgs = files.filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name));
    const tooBig = imgs.filter((f) => f.size > 15 * 1024 * 1024).length;
    const ok = imgs.filter((f) => f.size <= 15 * 1024 * 1024);
    if (unreadable) setErr(`${unreadable} photo${unreadable > 1 ? "s" : ""} couldn't be read. Try choosing ${unreadable > 1 ? "them" : "it"} again.`);
    setPicks((prev) => {
      const next = [...prev, ...ok.map((file) => ({ file, preview: URL.createObjectURL(file) }))].slice(0, MAX);
      if (prev.length + ok.length > MAX) setErr(`Up to ${MAX} photos at a time.`);
      return next;
    });
    if (tooBig) setErr(`${tooBig} photo${tooBig > 1 ? "s were" : " was"} over 15 MB and skipped.`);
    setOpenPanel(true);
  }

  async function submit(form: FormData) {
    if (!picks.length) return setErr("Choose at least one photo.");
    if (form.get("company")) return; // honeypot
    if (!form.get("consent")) return setErr("Please confirm the checkbox.");
    setBusy(true);
    setErr("");
    const sb = browserClient();
    const batch = crypto.randomUUID();
    const items: { path: string; original: string | null; width: number | null; height: number | null }[] = [];
    try {
      for (const [i, { file }] of picks.entries()) {
        setProgress(`Uploading ${i + 1} of ${picks.length}…`);
        if (!file.size) throw new Error("One of the photos was empty. Remove it and try again.");
        const id = crypto.randomUUID();
        const webp = await toWebp(file);
        const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
        const original = `incoming/${batch}/${id}-original.${ext}`;
        // Send raw bytes, not a Blob: the library wraps Blobs in a form field with a
        // blank name, which Safari drops (the upload then arrives empty).
        const up1 = await sb.storage.from("site-submissions").upload(original, await file.arrayBuffer(), { contentType: file.type || "image/jpeg" });
        if (up1.error) throw up1.error;
        // Photos the browser can't decode (some HEIC) are kept as the original only; admin converts on approval.
        let path = original;
        if (webp) {
          path = `incoming/${batch}/${id}.webp`;
          const up2 = await sb.storage.from("site-submissions").upload(path, await webp.blob.arrayBuffer(), { contentType: "image/webp" });
          if (up2.error) throw up2.error;
        }
        items.push({ path, original, width: webp?.width ?? null, height: webp?.height ?? null });
      }
      setProgress("Finishing…");
      const { data, error } = await sb.rpc("site_submit_photos", {
        p_batch: batch,
        p_items: items,
        p_name: String(form.get("name") ?? ""),
        p_email: String(form.get("email") ?? ""),
        p_note: String(form.get("note") ?? ""),
      });
      if (error) throw error;
      picks.forEach((p) => URL.revokeObjectURL(p.preview));
      setPicks([]);
      setDone(Number(data) || items.length);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Upload failed. Please try again.");
    } finally {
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
            onChange={async (e) => {
              const input = e.currentTarget;
              setDone(0);
              await choose(input.files);
              input.value = "";
            }}
          />
        </label>
      </div>

      {done && !picks.length ? (
        <div className="border-t border-blue/30 px-6 py-4 text-sm text-good" role="status">
          Thanks! We got {done} photo{done > 1 ? "s" : ""}. We&apos;ll review {done > 1 ? "them" : "it"} and add the best to the gallery.
        </div>
      ) : null}

      {openPanel && picks.length ? (
        <form action={submit} className="border-t border-blue/30 px-6 py-5">
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
            {picks.map((p, i) => (
              <div key={p.preview} className="relative aspect-square border border-line bg-ink">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.preview} alt="" className="h-full w-full object-cover" />
                {!busy ? (
                  <button
                    type="button"
                    onClick={() => setPicks((all) => all.filter((_, j) => j !== i))}
                    className="absolute top-1 right-1 h-6 w-6 cursor-pointer bg-ink/80 font-mono text-[11px] text-white hover:text-blue"
                    aria-label="Remove photo"
                  >
                    ✕
                  </button>
                ) : null}
              </div>
            ))}
            {picks.length < MAX && !busy ? (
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
              <span className="mb-1 block font-mono text-[10px] tracking-[1.5px] text-muted">YOUR NAME (FOR PHOTO CREDIT, OPTIONAL)</span>
              <input name="name" maxLength={80} className="w-full border border-line-strong bg-transparent px-3 py-2.5 text-sm text-white focus:border-blue focus:outline-none" />
            </label>
            <label className="block">
              <span className="mb-1 block font-mono text-[10px] tracking-[1.5px] text-muted">EMAIL (OPTIONAL, NEVER SHOWN)</span>
              <input name="email" type="email" maxLength={254} className="w-full border border-line-strong bg-transparent px-3 py-2.5 text-sm text-white focus:border-blue focus:outline-none" />
            </label>
          </div>
          <label className="mt-3 block">
            <span className="mb-1 block font-mono text-[10px] tracking-[1.5px] text-muted">WHICH NIGHT / ANYTHING WE SHOULD KNOW (OPTIONAL)</span>
            <input name="note" maxLength={500} className="w-full border border-line-strong bg-transparent px-3 py-2.5 text-sm text-white focus:border-blue focus:outline-none" />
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
              <button
                type="button"
                onClick={() => (picks.forEach((p) => URL.revokeObjectURL(p.preview)), setPicks([]), setErr(""))}
                className="cursor-pointer font-mono text-[11px] text-muted hover:text-white"
              >
                CANCEL
              </button>
            ) : null}
            <span className="font-mono text-[11px] text-muted">We review every photo before it goes up.</span>
          </div>
        </form>
      ) : null}

      {err ? <div className="border-t border-blue/30 px-6 py-3 font-mono text-[11px] text-[#ff8a63]">{err}</div> : null}
    </div>
  );
}
