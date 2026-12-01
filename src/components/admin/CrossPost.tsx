"use client";

import { useActionState, useState } from "react";
import { setMeetupLink, type FormState } from "@/app/admin/actions";
import { FACEBOOK_CREATE_URL, longDate, meetupGroupUrl, postDetails, postTitle, type PostNight, type PostVenue } from "@/lib/crosspost";

function CopyBox({ label, text, html, rows = 1 }: { label: string; text: string; html?: string; rows?: number }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      // With html, paste keeps the bold headings in Meetup's and Facebook's editors.
      if (html && typeof ClipboardItem !== "undefined") {
        await navigator.clipboard.write([
          new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([text], { type: "text/plain" }) }),
        ]);
      } else {
        await navigator.clipboard.writeText(text);
      }
    } catch {
      // Older browsers: select the text so Cmd/Ctrl+C works.
      const el = document.getElementById(`cp-${label}`) as HTMLInputElement | HTMLTextAreaElement | null;
      el?.select();
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <span className="font-mono text-[10.5px] tracking-[1.8px] text-[#8b8f99] uppercase">{label}</span>
        <button type="button" onClick={copy} className="cursor-pointer font-mono text-[10.5px] tracking-[1px] text-blue hover:text-blue-hover">
          {copied ? "COPIED ✓" : "COPY"}
        </button>
      </div>
      {rows > 1 ? (
        <textarea id={`cp-${label}`} readOnly value={text} rows={rows} onFocus={(e) => e.currentTarget.select()} className="field resize-none text-[13px] leading-[1.5]" />
      ) : (
        <input id={`cp-${label}`} readOnly value={text} onFocus={(e) => e.currentTarget.select()} className="field text-[13px]" />
      )}
    </div>
  );
}

/** Copy-and-open helper for posting a night on Meetup and Facebook, plus a box to
 *  save the Meetup event link back so the site's RSVP buttons point to it. */
export function CrossPost({
  night,
  venue,
  kind,
  id,
  meetupUrl,
}: {
  night: PostNight;
  venue: PostVenue;
  kind: "planned" | "event";
  id: string;
  meetupUrl: string | null;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(setMeetupLink, null);
  const title = postTitle(night, venue.meetup);
  const details = postDetails(night, venue);
  const when = `${longDate(night.date)}, ${night.doors} to ${night.end}`;
  const btn = "inline-flex items-center gap-2 border px-4 py-2.5 font-mono text-[11px] tracking-[1px]";

  return (
    <section className="border border-line bg-card">
      <div className="px-5 pt-5">
        <h2 className="font-display text-[22px] leading-none tracking-[.5px] text-white uppercase">Post to Meetup &amp; Facebook</h2>
        <p className="mt-1.5 text-[13px] leading-[1.5] text-body">
          Neither site lets the website create events for you, so everything is ready to copy. Open the site, paste the title and details, set the
          date and place, and publish.
        </p>
      </div>
      <div className="grid gap-4 px-5 pt-4 pb-5">
        <div className="flex flex-wrap gap-2.5">
          <a href={meetupGroupUrl(venue.meetupGroup)} target="_blank" rel="noopener noreferrer" className={`${btn} border-blue bg-blue font-bold text-ink hover:bg-blue-hover`}>
            OPEN MEETUP GROUP ↗
          </a>
          <a href={FACEBOOK_CREATE_URL} target="_blank" rel="noopener noreferrer" className={`${btn} border-line-strong text-white hover:border-blue hover:text-blue`}>
            OPEN FACEBOOK ↗
          </a>
        </div>
        <CopyBox label="Title (Meetup & Facebook)" text={title} />
        <div className="grid gap-4 sm:grid-cols-2">
          <CopyBox label="Date and time" text={when} />
          <CopyBox label="Location" text={`${venue.name}, ${venue.address}`} />
        </div>
        <CopyBox label="Details" text={details.text} html={details.html} rows={Math.min(18, details.text.split("\n").length + 1)} />
        <p className="text-[12px] leading-[1.5] text-muted">
          Meetup: on the group page click <b className="text-strong">Create event</b>, then <b className="text-strong">New event</b>. Facebook: choose the
          Warehouse Swing page as the host. Either site&apos;s address search may need the street address typed in.
        </p>

        <form action={action} className="border-t border-line pt-4">
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="id" value={id} />
          <label className="block">
            <span className="mb-1.5 block font-mono text-[10.5px] tracking-[1.8px] text-[#8b8f99] uppercase">Meetup event link</span>
            <span className="flex gap-2">
              <input name="meetup_url" type="url" defaultValue={meetupUrl ?? ""} placeholder="Paste it here after publishing on Meetup" className="field flex-1" />
              <button type="submit" disabled={pending} className="cursor-pointer border border-blue px-4 font-mono text-[11px] text-blue hover:bg-blue/10 disabled:opacity-60">
                {pending ? "SAVING…" : "SAVE"}
              </button>
            </span>
          </label>
          <p className={`mt-1.5 font-mono text-[10.5px] ${state ? (state.ok ? "text-good" : "text-[#ff8a63]") : "text-muted"}`}>
            {state?.message ?? "The website's RSVP button for this night will open it."}
          </p>
        </form>
      </div>
    </section>
  );
}
