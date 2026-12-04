"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import type { Photo } from "@/lib/types";

// Repeating mosaic from the design: big, small, tall, small, tall, small...
const SPANS = ["col-span-2 row-span-2", "", "row-span-2", "", "row-span-2", "", "col-span-2 row-span-2", "", "", "row-span-2", "", "col-span-2"];

/** Supabase serves a file as an attachment when ?download=<name> is set. */
function downloadHref(p: Photo) {
  const src = p.original_url || p.url;
  const ext = (src.split("?")[0].split(".").pop() || "jpg").toLowerCase();
  const name = `warehouse-swing${p.taken_on ? `-${p.taken_on}` : ""}-${p.id.slice(0, 6)}.${ext}`;
  return src.includes("/storage/v1/object/public/") ? `${src}${src.includes("?") ? "&" : "?"}download=${encodeURIComponent(name)}` : src;
}

export function PhotoGallery({ photos }: { photos: Photo[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const step = useCallback((d: number) => setOpen((i) => (i === null ? i : (i + d + photos.length) % photos.length)), [photos.length]);

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, close, step]);

  // Swipe left/right on phones.
  const [touchX, setTouchX] = useState<number | null>(null);

  const cur = open === null ? null : photos[open];

  return (
    <>
      <div className="mt-8 grid grid-flow-dense auto-rows-[110px] grid-cols-2 gap-2.5 min-[700px]:auto-rows-[150px] min-[700px]:grid-cols-[repeat(auto-fill,minmax(220px,1fr))] min-[700px]:gap-3.5">
        {photos.map((p, i) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setOpen(i)}
            className={`group relative cursor-zoom-in overflow-hidden border border-line focus-visible:outline-2 focus-visible:outline-blue ${SPANS[i % SPANS.length]}`}
            aria-label={`Open photo${p.caption ? `: ${p.caption}` : ""}`}
          >
            <Image
              src={p.url}
              alt={p.caption || "Dancers at Warehouse Swing"}
              fill
              sizes="(max-width: 700px) 50vw, 33vw"
              className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          </button>
        ))}
      </div>

      {cur ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Photo viewer"
          className="fixed inset-0 z-[100] flex flex-col bg-[rgba(8,9,11,.96)]"
          onClick={close}
          onTouchStart={(e) => setTouchX(e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (touchX === null) return;
            const dx = e.changedTouches[0].clientX - touchX;
            if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
            setTouchX(null);
          }}
        >
          <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6" onClick={(e) => e.stopPropagation()}>
            <span className="font-mono text-[12px] tracking-[2px] text-muted">
              {open! + 1} / {photos.length}
            </span>
            <div className="flex items-center gap-2">
              <a
                href={downloadHref(cur)}
                download
                className="inline-flex min-h-11 items-center bg-blue px-4 text-[14px] font-bold text-ink hover:bg-blue-hover"
              >
                ↓ Download{cur.width && cur.height ? ` · ${cur.width}×${cur.height}` : ""}
              </a>
              <button type="button" onClick={close} className="flex h-11 w-11 cursor-pointer items-center justify-center border border-line-strong text-[15px] text-white hover:border-blue" aria-label="Close">
                ✕
              </button>
            </div>
          </div>

          <div className="relative min-h-0 flex-1">
            <Image
              key={cur.id}
              src={cur.url}
              alt={cur.caption || "Dancers at Warehouse Swing"}
              fill
              sizes="100vw"
              priority
              className="object-contain"
              onClick={(e) => e.stopPropagation()}
            />
            {photos.length > 1 ? (
              <>
                <button
                  type="button"
                  onClick={(e) => (e.stopPropagation(), step(-1))}
                  className="absolute top-1/2 left-2 hidden h-12 w-12 -translate-y-1/2 cursor-pointer items-center justify-center border border-line-strong bg-ink/70 text-xl text-white hover:border-blue sm:flex"
                  aria-label="Previous photo"
                >
                  ‹
                </button>
                <button
                  type="button"
                  onClick={(e) => (e.stopPropagation(), step(1))}
                  className="absolute top-1/2 right-2 hidden h-12 w-12 -translate-y-1/2 cursor-pointer items-center justify-center border border-line-strong bg-ink/70 text-xl text-white hover:border-blue sm:flex"
                  aria-label="Next photo"
                >
                  ›
                </button>
              </>
            ) : null}
          </div>

          <div className="min-h-[52px] px-4 py-3 text-center text-sm text-body sm:px-6" onClick={(e) => e.stopPropagation()}>
            {cur.caption}
            {cur.taken_on ? <span className="ml-2 font-mono text-[12px] text-muted">{cur.taken_on}</span> : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
