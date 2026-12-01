"use client";

import Link from "next/link";
import { useState } from "react";
import { browserClient } from "@/lib/supabase/browser";

export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [msg, setMsg] = useState("");

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    // Sent from the browser so the one-time code verifier is kept in this
    // browser; the link must be opened here to finish the reset.
    const { error } = await browserClient().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/admin/auth/callback?next=/admin/reset-password`,
    });
    if (error && (error.status === 429 || /rate limit/i.test(error.message))) {
      setState("error");
      setMsg("Too many reset emails were sent. Wait a few minutes and try again.");
      return;
    }
    // Same answer whether or not the email has an account, so the form can't be used to check emails.
    setState("sent");
  }

  if (state === "sent") {
    return (
      <div>
        <p className="border border-good/50 bg-good/10 px-3 py-3 text-[13.5px] leading-[1.6] text-good" role="status">
          If <b>{email.trim()}</b> has a staff account, a reset link is on its way. Open it in <b>this browser</b> to choose a new password.
        </p>
        <p className="mt-4 text-[12.5px] leading-[1.6] text-muted">Nothing after a few minutes? Check spam, or try again.</p>
        <div className="mt-5 flex justify-between font-mono text-[11px]">
          <button type="button" onClick={() => setState("idle")} className="cursor-pointer text-blue hover:text-blue-hover">
            SEND AGAIN
          </button>
          <Link href="/admin/login" className="text-muted hover:text-white">
            BACK TO SIGN IN
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={send} className="flex flex-col gap-4">
      <label className="block">
        <span className="mb-2 block font-mono text-[11px] tracking-[2px] text-[#8b8f99]">EMAIL</span>
        <input name="email" type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className="field" />
      </label>
      {state === "error" ? <p className="font-mono text-[11px] text-[#ff8a63]">{msg}</p> : null}
      <button
        type="submit"
        disabled={state === "sending"}
        className="mt-2 min-h-[50px] cursor-pointer rounded-[2px] bg-blue text-[15px] font-bold text-ink hover:bg-blue-hover disabled:opacity-60"
      >
        {state === "sending" ? "SENDING…" : "SEND RESET LINK"}
      </button>
      <Link href="/admin/login" className="text-center font-mono text-[11px] text-muted hover:text-white">
        BACK TO SIGN IN
      </Link>
    </form>
  );
}
