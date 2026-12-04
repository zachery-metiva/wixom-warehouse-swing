import type { Metadata } from "next";
import { Suspense } from "react";
import { UnsubscribeForm } from "@/components/site/UnsubscribeForm";
import { PageHeader } from "@/components/ui";
import { publicClient } from "@/lib/supabase/public";

export const metadata: Metadata = {
  title: "Unsubscribe",
  robots: { index: false, follow: false },
};

const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function UnsubscribePage({ searchParams }: PageProps<"/unsubscribe">) {
  return (
    <div className="wrap fold-one pt-12 pb-[72px]">
      <PageHeader eyebrow="THE WEEKLY RUNDOWN" hi="EMAIL">
        YOUR
      </PageHeader>
      <div className="mt-9 max-w-[560px] border border-line bg-card p-[26px]">
        <Suspense fallback={<p className="font-mono text-xs tracking-[2px] text-muted">LOADING…</p>}>
          <Body searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function Body({ searchParams }: { searchParams: PageProps<"/unsubscribe">["searchParams"] }) {
  const sp = await searchParams;
  const t = typeof sp.t === "string" ? sp.t : "";
  if (t === "test") return <p className="text-body">This link is from a test email, so there&apos;s nothing to unsubscribe. Real newsletters have a personal link here.</p>;
  if (!TOKEN.test(t)) return <NotFound />;
  const { data } = await publicClient().rpc("site_unsubscribe_lookup", { p_token: t });
  const sub = data as { email: string; status: string } | null;
  if (!sub) return <NotFound />;
  return <UnsubscribeForm token={t} email={sub.email} subscribed={sub.status !== "unsubscribed"} />;
}

function NotFound() {
  return (
    <p className="text-body">
      We couldn&apos;t find that subscription. The link may be incomplete. Reply to any newsletter, or use the contact page, and we&apos;ll take you off the
      list.
    </p>
  );
}
