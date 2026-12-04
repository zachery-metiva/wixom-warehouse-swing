"use client";

import { useActionState, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import { newsletterAction, type FormState } from "@/app/admin/actions";
import { renderNewsletter, UNSUB } from "@/lib/newsletter";
import type { SiteEvent, SiteSettings } from "@/lib/types";
import { Label } from "./fields";

export type NewsletterRow = {
  id: string;
  subject: string;
  preview: string;
  body: string;
  include_events: boolean;
};

type Ctx = { settings: SiteSettings; events: SiteEvent[]; site: string; address: string };

/** Draft editor with a live preview of the finished email. */
export function NewsletterEditor({ row, ctx, active, editorEmail }: { row: NewsletterRow; ctx: Ctx; active: number; editorEmail: string }) {
  const [state, run] = useActionState<FormState, FormData>(newsletterAction, null);
  const [subject, setSubject] = useState(row.subject);
  const [preview, setPreview] = useState(row.preview);
  const [body, setBody] = useState(row.body);
  const [includeEvents, setIncludeEvents] = useState(row.include_events);

  const html = useMemo(
    () => renderNewsletter({ subject, preview, body, includeEvents }, ctx).html.replaceAll(UNSUB, "#"),
    [subject, preview, body, includeEvents, ctx],
  );

  return (
    <div className="grid gap-3.5 xl:grid-cols-[1fr_1fr]">
      <section className="border border-line bg-ink p-6">
        <form action={run}>
          <input type="hidden" name="id" value={row.id} />
          <div className="mb-4">
            <Label htmlFor="nl-subject">Subject</Label>
            <input id="nl-subject" name="subject" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} required className="field" />
          </div>
          <div className="mb-4">
            <Label htmlFor="nl-preview">Preview text</Label>
            <input
              id="nl-preview"
              name="preview"
              value={preview}
              onChange={(e) => setPreview(e.target.value)}
              maxLength={200}
              placeholder="The grey line inboxes show after the subject"
              className="field"
            />
          </div>
          <div className="mb-4">
            <Label htmlFor="nl-body">Message</Label>
            <textarea id="nl-body" name="body" rows={16} value={body} onChange={(e) => setBody(e.target.value)} className="field leading-[1.5]" />
            <p className="mt-1.5 font-mono text-[11px] leading-[1.6] text-muted">
              Blank line = new paragraph. <code className="text-blue"># Heading</code>, <code className="text-blue">- list item</code>,{" "}
              <code className="text-blue">**bold**</code>, <code className="text-blue">[link text](https://...)</code>. Web addresses become links.
            </p>
          </div>
          <label className="mb-2 flex cursor-pointer items-center gap-2.5 text-sm text-strong">
            <input type="checkbox" name="include_events" checked={includeEvents} onChange={(e) => setIncludeEvents(e.target.checked)} className="h-4 w-4 accent-[#2eb6f5]" />
            Add the next {ctx.events.length || 4} nights from the calendar
          </label>
          <p className="mb-4 font-mono text-[11px] leading-[1.6] text-muted">
            The footer adds the venue address and an unsubscribe link automatically.
          </p>

          <div className="mt-2 flex flex-wrap items-center gap-3 border-t border-line pt-4">
            <Submit intent="save" label="SAVE DRAFT" working="SAVING…" primary={false} />
            <Submit intent="test" label="SEND TEST TO ME" working="SENDING TEST…" primary={false} />
            <Submit
              intent="send"
              label={`SEND TO ${active} SUBSCRIBER${active === 1 ? "" : "S"}`}
              working="SENDING… KEEP THIS PAGE OPEN"
              primary
              confirm={`Send "${subject}" to ${active} subscriber${active === 1 ? "" : "s"} now? This can't be undone.`}
              disabled={active === 0}
            />
          </div>
          <p className="mt-2 font-mono text-[11px] text-muted">Tests go to {editorEmail || "your sign-in address"}.</p>
          {state ? (
            <p role="status" className={`mt-3 font-mono text-[12px] tracking-[1px] ${state.ok ? "text-good" : "text-[#ff8a63]"}`}>
              {state.ok ? "✓ " : ""}
              {state.message}
            </p>
          ) : null}
        </form>
      </section>
      <section className="border border-line bg-ink p-3">
        <div className="px-3 pt-2 pb-3 font-mono text-[11px] tracking-[2px] text-[#8b8f99]">PREVIEW</div>
        <iframe title="Email preview" sandbox="" srcDoc={html} className="h-[760px] w-full border-0 bg-[#101114]" />
      </section>
    </div>
  );
}

function Submit({
  intent,
  label,
  working,
  primary,
  confirm,
  disabled,
}: {
  intent: string;
  label: string;
  working: string;
  primary: boolean;
  confirm?: string;
  disabled?: boolean;
}) {
  const { pending, data } = useFormStatus();
  const mine = pending && data?.get("intent") === intent;
  return (
    <button
      type="submit"
      name="intent"
      value={intent}
      disabled={pending || disabled}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
      className={
        primary
          ? "cursor-pointer rounded-[2px] bg-blue px-5 py-2.5 text-[13px] font-bold text-ink hover:bg-blue-hover disabled:cursor-not-allowed disabled:opacity-60"
          : "cursor-pointer border border-line-strong px-4 py-2.5 font-mono text-[11px] tracking-[1px] text-body hover:border-blue hover:text-blue disabled:cursor-not-allowed disabled:opacity-60"
      }
    >
      {mine ? working : label}
    </button>
  );
}
