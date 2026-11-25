"use client";

import { useState } from "react";

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        } catch {
          // Clipboard blocked: nothing to do, the address is visible on the page.
        }
      }}
      className="cursor-pointer px-2 py-3 font-mono text-[11px] tracking-[1px] text-muted hover:text-blue"
      aria-live="polite"
    >
      {done ? "✓ COPIED" : label}
    </button>
  );
}
