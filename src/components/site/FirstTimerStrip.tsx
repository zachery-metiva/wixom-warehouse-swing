"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

export function FirstTimerStrip() {
  return (
    <Suspense fallback={<Strip />}>
      <StripWithPath />
    </Suspense>
  );
}

function StripWithPath() {
  return usePathname() === "/faq" ? null : <Strip />;
}

function Strip() {
  return (
    <Link
      href="/faq"
      className="group flex min-h-11 items-center justify-center gap-x-3.5 gap-y-1 bg-blue px-5 py-2.5 text-center text-ink hover:bg-blue-hover"
    >
      {/* Phones and tablets: one short, readable line. */}
      <span className="text-[14px] leading-snug font-semibold min-[360px]:text-[15px] lg:hidden">
        First time? Beginner lesson at 7:30
        <span aria-hidden="true" className="ml-1.5 inline-block transition-transform group-hover:translate-x-0.5">
          →
        </span>
      </span>
      {/* Laptops and up: the full message. */}
      <span className="hidden font-mono text-[12.5px] tracking-[1px] lg:inline">
        FIRST TUESDAY? THE 7:30 BEGINNER LESSON GETS YOU DANCE-READY. NO PARTNER NEEDED.
      </span>
      <span className="hidden text-[13px] font-bold whitespace-nowrap underline underline-offset-[3px] lg:inline">PLAN YOUR VISIT →</span>
    </Link>
  );
}
