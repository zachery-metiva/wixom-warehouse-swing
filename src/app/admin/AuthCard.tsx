import type { ReactNode } from "react";
import { Wordmark } from "@/components/ui";

/** Shared frame for the signed-out admin pages (sign in, forgot, reset). */
export function AuthCard({ title, lead, children }: { title: string; lead: ReactNode; children: ReactNode }) {
  return (
    <main className="blueprint flex min-h-screen items-center justify-center px-6">
      <div className="w-full max-w-[400px] border border-line bg-card p-8">
        <Wordmark size={24} />
        <div className="mt-6 font-mono text-[11px] tracking-[3px] text-blue">WEBSITE ADMIN</div>
        <h1 className="display mt-2 text-[40px] leading-none">{title}</h1>
        <p className="mt-3 mb-6 text-[13.5px] leading-[1.6] text-body">{lead}</p>
        {children}
      </div>
    </main>
  );
}
