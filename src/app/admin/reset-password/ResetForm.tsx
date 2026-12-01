"use client";

import { useActionState } from "react";
import { setNewPassword, type FormState } from "../actions";

export function ResetForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(setNewPassword, null);
  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="block">
        <span className="mb-2 block font-mono text-[11px] tracking-[2px] text-[#8b8f99]">NEW PASSWORD</span>
        <input name="password" type="password" required minLength={10} autoComplete="new-password" className="field" />
      </label>
      <label className="block">
        <span className="mb-2 block font-mono text-[11px] tracking-[2px] text-[#8b8f99]">TYPE IT AGAIN</span>
        <input name="confirm" type="password" required minLength={10} autoComplete="new-password" className="field" />
      </label>
      <p className="font-mono text-[10.5px] leading-[1.6] text-muted">At least 10 characters. A short phrase is easier to remember than random characters.</p>
      {state && !state.ok ? <p className="font-mono text-[11px] text-[#ff8a63]">{state.message}</p> : null}
      <button
        type="submit"
        disabled={pending}
        className="mt-2 min-h-[50px] cursor-pointer rounded-[2px] bg-blue text-[15px] font-bold text-ink hover:bg-blue-hover disabled:opacity-60"
      >
        {pending ? "SAVING…" : "SAVE PASSWORD"}
      </button>
    </form>
  );
}
