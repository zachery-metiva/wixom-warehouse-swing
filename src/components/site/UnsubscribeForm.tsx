"use client";

import { useActionState } from "react";
import { setSubscription, type SubscriptionState } from "@/app/actions";

export function UnsubscribeForm({ token, email, subscribed }: { token: string; email: string; subscribed: boolean }) {
  const [state, action, pending] = useActionState<SubscriptionState, FormData>(setSubscription, null);
  const on = state ? state.on : subscribed;
  return (
    <form action={action}>
      <input type="hidden" name="t" value={token} />
      <input type="hidden" name="on" value={on ? "0" : "1"} />
      <p className="text-body">
        {on ? (
          <>
            <span className="font-mono text-white">{email}</span> gets the Weekly Rundown: what&apos;s on each Tuesday, plus the occasional special night.
          </>
        ) : (
          <>
            <span className="font-mono text-white">{email}</span> is unsubscribed and won&apos;t get the Weekly Rundown.
          </>
        )}
      </p>
      <button
        type="submit"
        disabled={pending}
        className={`mt-5 cursor-pointer px-5 py-[13px] text-[13px] font-bold disabled:opacity-60 ${
          on ? "bg-blue text-ink hover:bg-blue-hover" : "border border-line-strong text-body hover:border-blue hover:text-blue"
        }`}
      >
        {pending ? "WORKING…" : on ? "UNSUBSCRIBE" : "SUBSCRIBE AGAIN"}
      </button>
      {state ? (
        <p role="status" className={`mt-4 font-mono text-[12px] tracking-[1px] ${state.ok ? "text-blue" : "text-[#ff8a63]"}`}>
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
