import { Suspense } from "react";
import { AuthCard } from "../AuthCard";
import { ForgotForm } from "./ForgotForm";

export const metadata = { title: "Reset password" };

const PROBLEMS: Record<string, string> = {
  expired: "That reset link has expired or was already used. Send yourself a new one.",
  device: "Open the reset link in the same browser you requested it from, or send a new one from this device.",
  link: "That reset link didn't work. Send yourself a new one.",
};

async function Problem({ searchParams }: { searchParams: PageProps<"/admin/forgot">["searchParams"] }) {
  const { error } = await searchParams;
  const msg = typeof error === "string" ? PROBLEMS[error] : undefined;
  return msg ? <p className="mb-4 border border-advanced/50 px-3 py-2 font-mono text-[11px] leading-[1.6] text-[#ff8a63]">{msg}</p> : null;
}

export default function ForgotPage({ searchParams }: PageProps<"/admin/forgot">) {
  return (
    <AuthCard
      title="RESET PASSWORD"
      lead="Enter your staff email and we'll send a link to choose a new password. It's the same password you use for the door app."
    >
      <Suspense fallback={null}>
        <Problem searchParams={searchParams} />
      </Suspense>
      <ForgotForm />
    </AuthCard>
  );
}
