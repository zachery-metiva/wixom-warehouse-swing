"use client";

import { useActionState, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/app/admin/actions";
import { browserClient } from "@/lib/supabase/browser";

type Action = (prev: FormState, form: FormData) => Promise<FormState>;

/** A form bound to a server action that shows a saved / error line. */
export function ActionForm({ action, children, className = "", submit = "SAVE" }: { action: Action; children: ReactNode; className?: string; submit?: string }) {
  const [state, run] = useActionState<FormState, FormData>(action, null);
  return (
    <form action={run} className={className}>
      {children}
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <SaveButton label={submit} />
        {state ? (
          <span role="status" className={`font-mono text-[11px] tracking-[1px] ${state.ok ? "text-good" : "text-[#ff8a63]"}`}>
            {state.ok ? "✓ " : ""}
            {state.message}
          </span>
        ) : null}
      </div>
    </form>
  );
}

export function SaveButton({ label = "SAVE" }: { label?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="cursor-pointer rounded-[2px] bg-blue px-5 py-2.5 text-[13px] font-bold text-ink hover:bg-blue-hover disabled:opacity-60"
    >
      {pending ? "SAVING…" : label}
    </button>
  );
}

/** Submit button that shows a working label and disables itself while its form's action runs. */
export function PendingButton({ label, pending: pendingLabel, className = "" }: { label: string; pending: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`cursor-pointer disabled:cursor-wait disabled:opacity-60 ${className}`}>
      {pending ? pendingLabel : label}
    </button>
  );
}

export function ConfirmButton({ label, confirm }: { label: string; confirm: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      onClick={(e) => {
        if (!window.confirm(confirm)) e.preventDefault();
      }}
      className="cursor-pointer border border-line-strong px-3 py-2 font-mono text-[11px] tracking-[1px] text-muted hover:border-advanced hover:text-advanced"
    >
      {pending ? "WORKING…" : label}
    </button>
  );
}

/** Uploads an image straight from the browser to the public site-media bucket
 *  (storage policies only allow website editors), then fills a hidden input
 *  with its public URL for the surrounding form. */
export function ImageUpload({
  name,
  initial,
  folder,
  label = "Upload image",
  keepOriginal = false,
}: {
  name: string;
  initial?: string | null;
  folder: string;
  label?: string;
  /** Also store the untouched file (as `${name}_original`) for full-resolution downloads. */
  keepOriginal?: boolean;
}) {
  const [value, setValue] = useState(initial ?? "");
  const [original, setOriginal] = useState("");
  const [dims, setDims] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function onFile(file: File | undefined) {
    if (!file) return;
    setErr("");
    if (!file.type.startsWith("image/")) return setErr("Choose an image file.");
    setBusy(true);
    try {
      const id = crypto.randomUUID();
      const blob = await shrink(file, 2000, keepOriginal);
      const ext = blob.type === "image/webp" ? "webp" : blob.type === "image/jpeg" ? "jpg" : file.name.split(".").pop()?.toLowerCase() || "jpg";
      const path = `${folder}/${id}.${ext}`;
      const sb = browserClient();
      // Raw bytes, not a Blob: Safari drops the blank-named form field the library uses for Blobs.
      const { error } = await sb.storage.from("site-media").upload(path, await blob.arrayBuffer(), { contentType: blob.type || "image/jpeg", cacheControl: "31536000" });
      if (error) throw error;
      setValue(sb.storage.from("site-media").getPublicUrl(path).data.publicUrl);
      if (keepOriginal) {
        const fitted = await fitUnder(file, LIMIT);
        const oext = fitted === file ? file.name.split(".").pop()?.toLowerCase() || "jpg" : "jpg";
        const opath = `${folder}/originals/${id}.${oext}`;
        const up = await sb.storage
          .from("site-media")
          .upload(opath, await fitted.arrayBuffer(), { contentType: fitted === file ? file.type || "image/jpeg" : "image/jpeg", cacheControl: "31536000" });
        if (up.error) throw up.error;
        setOriginal(sb.storage.from("site-media").getPublicUrl(opath).data.publicUrl);
        const bm = await createImageBitmap(file).catch(() => null);
        setDims(bm ? `${bm.width}x${bm.height}` : "");
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <input type="hidden" name={name} value={value} />
      {keepOriginal ? (
        <>
          <input type="hidden" name={`${name}_original`} value={original} />
          <input type="hidden" name={`${name}_dims`} value={dims} />
        </>
      ) : null}
      {value ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={value} alt="" className="h-20 w-20 border border-line object-cover" />
      ) : (
        <div className="hatch h-20 w-20 border border-line" />
      )}
      <label className="cursor-pointer border border-line-strong px-3.5 py-2 font-mono text-[11px] tracking-[1px] text-body hover:border-blue hover:text-blue">
        {busy ? "UPLOADING…" : label.toUpperCase()}
        <input type="file" accept="image/*" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} disabled={busy} />
      </label>
      {value ? (
        <button type="button" onClick={() => (setValue(""), setOriginal(""), setDims(""))} className="cursor-pointer font-mono text-[11px] text-muted hover:text-advanced">
          REMOVE
        </button>
      ) : null}
      {err ? <span className="font-mono text-[11px] text-[#ff8a63]">{err}</span> : null}
    </div>
  );
}

const LIMIT = 15 * 1024 * 1024;

/** Keep a file as-is if it's within the limit; otherwise re-encode as a
 *  high-quality JPEG, lowering quality and then size until it fits. */
async function fitUnder(file: File, limit: number): Promise<Blob> {
  if (file.size <= limit) return file;
  const bm = await createImageBitmap(file).catch(() => null);
  if (!bm) throw new Error("This photo is over 15 MB and couldn't be compressed in this browser.");
  let scale = Math.min(1, Math.sqrt(16_000_000 / (bm.width * bm.height)));
  let q = 0.92;
  for (let i = 0; i < 12; i++) {
    const c = document.createElement("canvas");
    c.width = Math.round(bm.width * scale);
    c.height = Math.round(bm.height * scale);
    c.getContext("2d")?.drawImage(bm, 0, 0, c.width, c.height);
    const b = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", q));
    if (b && b.size <= limit) return b;
    if (q > 0.8) q -= 0.06;
    else scale *= 0.85;
  }
  throw new Error("This photo is too large to compress under 15 MB.");
}

/** Resize large photos in the browser before upload (keeps storage and page weight down). */
async function shrink(file: File, max: number, forceWebp = false): Promise<Blob> {
  if (file.type === "image/gif" || file.type === "image/svg+xml") return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  if (!forceWebp && scale === 1 && file.size < 1_500_000) return file;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const webp = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/webp", 0.85));
  if (webp?.type === "image/webp") return webp;
  // Safari can't encode WebP (it hands back a PNG); use a JPEG instead.
  return await new Promise<Blob>((res) => canvas.toBlob((b) => res(b ?? file), "image/jpeg", 0.85));
}
