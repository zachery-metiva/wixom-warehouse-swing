import { fmt12, longLabel } from "./dates";
import type { SiteEvent, SiteSettings } from "./types";

/** Placeholder the sender replaces with each subscriber's own unsubscribe link. */
export const UNSUB = "{{unsubscribe_url}}";

export type NewsletterDraft = {
  subject: string;
  preview: string;
  body: string;
  includeEvents: boolean;
};

type Ctx = { settings: SiteSettings; events: SiteEvent[]; site: string; address: string };

const C = {
  page: "#101114",
  card: "#15161a",
  line: "#2a2c33",
  text: "#c9ccd3",
  hi: "#ffffff",
  muted: "#8b8f99",
  blue: "#2eb6f5",
  font: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif",
  mono: "'SFMono-Regular', Menlo, Consolas, monospace",
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function safeUrl(u: string): string | null {
  if (/^mailto:[^\s"<>]+$/i.test(u)) return u;
  try {
    const url = new URL(u);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Inline markup: **bold**, [text](url) and bare https:// links. Input is plain text. */
function inline(raw: string): string {
  const out: string[] = [];
  const re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>()]+[^\s<>().,!?;:'"])/g;
  let last = 0;
  for (let m = re.exec(raw); m; m = re.exec(raw)) {
    out.push(esc(raw.slice(last, m.index)));
    if (m[1] !== undefined) out.push(`<strong style="color:${C.hi};font-weight:700">${inline(m[1])}</strong>`);
    else {
      const label = m[2] ?? m[4];
      const href = safeUrl(m[3] ?? m[4]);
      out.push(href ? `<a href="${esc(href)}" style="color:${C.blue};text-decoration:underline">${esc(label)}</a>` : esc(m[0]));
    }
    last = m.index + m[0].length;
  }
  out.push(esc(raw.slice(last)));
  return out.join("");
}

function inlineText(raw: string): string {
  return raw.replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, "$1 ($2)");
}

type Block = { kind: "h" | "p" | "ul"; lines: string[] };

/** Blank lines split paragraphs; "# " starts a heading; "- " lines make a list. */
function blocks(body: string): Block[] {
  const out: Block[] = [];
  for (const chunk of body.replace(/\r\n?/g, "\n").split(/\n\s*\n/)) {
    const lines = chunk.split("\n").map((l) => l.trimEnd()).filter((l) => l.trim());
    let para: string[] = [];
    let list: string[] = [];
    const flush = () => {
      if (para.length) out.push({ kind: "p", lines: para });
      if (list.length) out.push({ kind: "ul", lines: list });
      para = [];
      list = [];
    };
    for (const l of lines) {
      const t = l.trim();
      if (/^#{1,3}\s+/.test(t)) {
        flush();
        out.push({ kind: "h", lines: [t.replace(/^#{1,3}\s+/, "")] });
      } else if (/^[-*]\s+/.test(t)) {
        if (para.length) flush();
        list.push(t.replace(/^[-*]\s+/, ""));
      } else {
        if (list.length) flush();
        para.push(t);
      }
    }
    flush();
  }
  return out;
}

function bodyHtml(body: string): string {
  return blocks(body)
    .map((b) => {
      if (b.kind === "h")
        return `<h2 style="margin:28px 0 10px;font-family:${C.font};font-size:20px;line-height:1.25;color:${C.hi};font-weight:800">${inline(b.lines[0])}</h2>`;
      if (b.kind === "ul")
        return `<ul style="margin:0 0 16px;padding-left:22px">${b.lines
          .map((l) => `<li style="margin:0 0 6px;font-family:${C.font};font-size:16px;line-height:1.6;color:${C.text}">${inline(l)}</li>`)
          .join("")}</ul>`;
      return `<p style="margin:0 0 16px;font-family:${C.font};font-size:16px;line-height:1.6;color:${C.text}">${b.lines.map(inline).join("<br>")}</p>`;
    })
    .join("\n");
}

function bodyText(body: string): string {
  return blocks(body)
    .map((b) => (b.kind === "h" ? inlineText(b.lines[0]).toUpperCase() : b.kind === "ul" ? b.lines.map((l) => `- ${inlineText(l)}`).join("\n") : b.lines.map(inlineText).join("\n")))
    .join("\n\n");
}

function nightLine(e: SiteEvent) {
  const teachers = e.teachers.replace(/,\s*([^,]+)$/, " and $1");
  const detail = [e.topic, teachers ? `with ${teachers}` : ""].filter(Boolean).join(" ");
  return { date: longLabel(e.date), name: e.name, time: `${fmt12(e.start)}`, detail };
}

function eventsHtml(ctx: Ctx): string {
  if (!ctx.events.length) return "";
  const rows = ctx.events
    .map(nightLine)
    .map(
      (n) => `<tr><td style="padding:14px 0;border-top:1px solid ${C.line}">
  <div style="font-family:${C.mono};font-size:12px;letter-spacing:2px;color:${C.blue};text-transform:uppercase">${esc(n.date)} · ${esc(n.time)}</div>
  <div style="margin-top:4px;font-family:${C.font};font-size:16px;font-weight:700;color:${C.hi}">${esc(n.name)}</div>
  ${n.detail ? `<div style="margin-top:2px;font-family:${C.font};font-size:14px;line-height:1.5;color:${C.text}">${esc(n.detail)}</div>` : ""}
</td></tr>`,
    )
    .join("");
  return `<h2 style="margin:28px 0 6px;font-family:${C.font};font-size:20px;color:${C.hi};font-weight:800">Coming up</h2>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table>
<p style="margin:14px 0 0;font-family:${C.font};font-size:15px"><a href="${esc(ctx.site)}/calendar" style="color:${C.blue};font-weight:700;text-decoration:none">See the full calendar &rarr;</a></p>`;
}

function eventsText(ctx: Ctx): string {
  if (!ctx.events.length) return "";
  const lines = ctx.events.map(nightLine).map((n) => `${n.date}, ${n.time}: ${n.name}${n.detail ? `. ${n.detail}` : ""}`);
  return `COMING UP\n\n${lines.join("\n")}\n\nFull calendar: ${ctx.site}/calendar`;
}

/** The finished email. Every subscriber gets the same copy apart from UNSUB. */
export function renderNewsletter(d: NewsletterDraft, ctx: Ctx): { html: string; text: string } {
  const events = d.includeEvents ? ctx : { ...ctx, events: [] };
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark">
<title>${esc(d.subject)}</title></head>
<body style="margin:0;padding:0;background:${C.page}" bgcolor="${C.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.page}">${esc(d.preview)}${"&#847; &zwnj; &nbsp; ".repeat(30)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.page}" style="background:${C.page}">
<tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px">
<tr><td style="padding:0 4px 18px">
  <a href="${esc(ctx.site)}" style="text-decoration:none;font-family:${C.font};font-size:20px;font-weight:900;letter-spacing:1px;color:${C.hi}">WAREHOUSE <span style="color:${C.blue}">SWING</span></a>
  <div style="margin-top:4px;font-family:${C.mono};font-size:11px;letter-spacing:3px;color:${C.muted}">THE WEEKLY RUNDOWN</div>
</td></tr>
<tr><td bgcolor="${C.card}" style="background:${C.card};border:1px solid ${C.line};padding:32px 28px">
${bodyHtml(d.body)}
${eventsHtml(events)}
</td></tr>
<tr><td style="padding:22px 4px;font-family:${C.font};font-size:12px;line-height:1.6;color:${C.muted}">
  ${esc(ctx.settings.locationName)} · ${esc(ctx.address)}<br>
  You're getting this because you signed up for the Weekly Rundown at <a href="${esc(ctx.site)}" style="color:${C.muted}">${esc(ctx.site.replace(/^https?:\/\//, ""))}</a>.
  Reply to this email to reach us.<br>
  <a href="${UNSUB}" style="color:${C.blue}">Unsubscribe</a>
</td></tr>
</table></td></tr></table>
</body></html>`;

  const text = [
    "WAREHOUSE SWING: THE WEEKLY RUNDOWN",
    bodyText(d.body),
    eventsText(events),
    "--",
    `${ctx.settings.locationName}, ${ctx.address}`,
    `You're getting this because you signed up at ${ctx.site.replace(/^https?:\/\//, "")}. Reply to reach us.`,
    `Unsubscribe: ${UNSUB}`,
  ]
    .filter(Boolean)
    .join("\n\n");
  return { html, text };
}
