"use client";

import { useMemo, useState } from "react";
import { MoveCard } from "@/components/site/MoveCard";
import { CATEGORIES, DIFFICULTIES, type Move } from "@/lib/types";

type Card = Pick<Move, "id" | "slug" | "name" | "category" | "difficulty" | "counts">;

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`min-h-10 shrink-0 cursor-pointer border px-3.5 text-[14px] font-semibold select-none hover:border-blue ${
        active ? "border-blue bg-blue text-ink" : "border-line-strong text-body"
      }`}
    >
      {children}
    </button>
  );
}

const ROW =
  "-mx-[clamp(20px,4vw,40px)] flex items-center gap-2 overflow-x-auto px-[clamp(20px,4vw,40px)] [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0";
const ROW_LABEL = "mr-0.5 w-[76px] shrink-0 font-mono text-[12px] tracking-[2px] text-muted sm:w-auto";

export function MoveVault({ moves }: { moves: Card[] }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("All");
  const [diff, setDiff] = useState<string>("All");

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return moves.filter(
      (m) =>
        (cat === "All" || m.category === cat) &&
        (diff === "All" || m.difficulty === diff) &&
        (!s || `${m.name} ${m.category} ${m.difficulty}`.toLowerCase().includes(s)),
    );
  }, [moves, q, cat, diff]);

  const label =
    filtered.length === moves.length ? `${moves.length} MOVES IN THE VAULT` : `${filtered.length} OF ${moves.length} MOVES`;

  return (
    <>
      <label htmlFor="vault-search" className="sr-only">
        Search the vault
      </label>
      <input
        id="vault-search"
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search the vault…"
        className="mt-8 w-full border border-line-strong bg-card px-[18px] py-4 text-base text-white focus:border-blue focus:outline-none"
      />

      {/* Phones: each filter is one row that scrolls sideways. Wider screens: rows wrap. */}
      <div className="mt-[18px] flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-6">
        <div className={ROW}>
          <span className={ROW_LABEL}>CATEGORY</span>
          {["All", ...CATEGORIES].map((c) => (
            <Chip key={c} active={cat === c} onClick={() => setCat(c)}>
              {c}
            </Chip>
          ))}
        </div>
        <div className={ROW}>
          <span className={ROW_LABEL}>LEVEL</span>
          {["All", ...DIFFICULTIES].map((d) => (
            <Chip key={d} active={diff === d} onClick={() => setDiff(d)}>
              {d}
            </Chip>
          ))}
        </div>
      </div>

      <div className="mt-[26px] font-mono text-xs tracking-[1px] text-muted" aria-live="polite">
        {label}
      </div>

      {filtered.length ? (
        <div className="mt-3.5 grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-5">
          {filtered.map((m) => (
            <MoveCard key={m.id} move={m} />
          ))}
        </div>
      ) : (
        <div className="mt-3.5 border border-dashed border-line-strong p-12 text-center">
          <div className="font-display text-[28px] text-white">NOTHING IN THE VAULT MATCHES</div>
          <button
            type="button"
            onClick={() => {
              setQ("");
              setCat("All");
              setDiff("All");
            }}
            className="mt-3.5 inline-block cursor-pointer border border-blue px-4 py-[9px] text-[14px] font-semibold text-blue hover:bg-blue/10"
          >
            Clear search and filters
          </button>
        </div>
      )}
    </>
  );
}
