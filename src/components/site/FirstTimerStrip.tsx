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

// Phones and tablets only: on laptops the nav's "First time? Start here" button does this job.
function Strip() {
  return (
    <Link
      href="/faq"
      className="group flex min-h-11 items-center justify-center bg-blue px-5 py-2.5 text-center text-ink hover:bg-blue-hover min-[980px]:hidden"
    >
      <span className="text-[14px] leading-snug font-semibold min-[360px]:text-[15px]">
        First time? Beginner lesson at 7:30
        <span aria-hidden="true" className="ml-1.5 inline-block transition-transform group-hover:translate-x-0.5">
          →
        </span>
      </span>
    </Link>
  );
}
