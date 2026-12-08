import { saveSettings } from "@/app/admin/actions";
import { ActionForm } from "@/components/admin/forms";
import { AdminTitle, Area, Check, Field, Panel } from "@/components/admin/fields";
import { requireEditor } from "@/lib/admin";
import { DEFAULT_SETTINGS } from "@/lib/data";
import type { SiteSettings } from "@/lib/types";
import { Suspense } from "react";
import { MusicPanel } from "./MusicPanel";

export const metadata = { title: "Settings" };

export default async function SettingsAdmin({ searchParams }: PageProps<"/admin/settings">) {
  const sb = await requireEditor();
  const [{ data }, pricing] = await Promise.all([
    sb.from("site_settings").select("data").eq("id", "default").maybeSingle(),
    sb.rpc("site_public_pricing"),
  ]);
  const stored = (data?.data ?? {}) as Partial<SiteSettings>;
  const s: SiteSettings = {
    ...DEFAULT_SETTINGS,
    ...stored,
    links: { ...DEFAULT_SETTINGS.links, ...(stored.links ?? {}) },
    monthlyPass: { ...DEFAULT_SETTINGS.monthlyPass, ...(stored.monthlyPass ?? {}) },
    address: { ...DEFAULT_SETTINGS.address, ...(stored.address ?? {}) },
    meetup: { ...DEFAULT_SETTINGS.meetup, ...(stored.meetup ?? {}) },
  };
  const tiers = (pricing.data ?? []) as { name: string; price: number }[];

  return (
    <>
      <AdminTitle kicker="SITE-WIDE">SETTINGS</AdminTitle>
      <ActionForm action={saveSettings} submit="SAVE SETTINGS">
        <div className="grid gap-3.5 xl:grid-cols-2">
          <Panel>
            <div className="mb-4 font-mono text-[10px] tracking-[2px] text-blue">HOME + GENERAL</div>
            <Area label="Home page intro" name="tagline" defaultValue={s.tagline} rows={3} />
            <Check label="Show the blue first-timer strip at the top of every page" name="firstTimerStrip" defaultChecked={s.firstTimerStrip} />
            <Field label="Contact email" name="email" type="email" defaultValue={s.email} />
            <Area
              label="Weekly schedule (time | name | one-line description)"
              name="schedule"
              defaultValue={s.schedule.map((x) => `${x.time} | ${x.label} | ${x.blurb}`).join("\n")}
              rows={4}
            />
          </Panel>
          <Panel>
            <div className="mb-4 font-mono text-[10px] tracking-[2px] text-blue">LOCATION</div>
            <Field label="Venue name" name="locationName" defaultValue={s.locationName} />
            <div className="grid grid-cols-2 gap-x-4">
              <Field label="Street" name="street" defaultValue={s.address.street} />
              <Field label="Suite / unit" name="suite" defaultValue={s.address.suite} />
            </div>
            <div className="grid grid-cols-[2fr_1fr_1fr] gap-x-4">
              <Field label="City" name="city" defaultValue={s.address.city} />
              <Field label="State" name="state" defaultValue={s.address.state} />
              <Field label="ZIP" name="zip" defaultValue={s.address.zip} />
            </div>
            <Area label="Arrival tips (parking, which door)" name="locationNote" defaultValue={s.locationNote} rows={2} />
            <Field label="Custom directions link (optional)" name="mapUrl" type="url" defaultValue={s.mapUrl} hint="Leave blank to use Google Maps directions to the address above." />
          </Panel>
          <Panel>
            <div className="mb-4 font-mono text-[10px] tracking-[2px] text-blue">LINKS (BLANK = HIDDEN)</div>
            <Field label="Meetup" name="meetup" type="url" defaultValue={s.links.meetup} />
            <Field label="Instagram" name="instagram" type="url" defaultValue={s.links.instagram} />
            <Field label="Facebook" name="facebook" type="url" defaultValue={s.links.facebook} />
            <Field label="Discord invite" name="discord" type="url" defaultValue={s.links.discord} />
            <Field label="Waiver (door app signing page)" name="waiver" type="url" defaultValue={s.links.waiver} hint="Shown on /links so dancers can sign before they arrive." />
            <Area
              label="Extra buttons on /links"
              name="customLinks"
              rows={4}
              defaultValue={s.customLinks.map((l) => `${l.label} | ${l.url}`).join("\n")}
              placeholder={"Workshop tickets | https://...\nSpotify playlist | https://..."}
              hint="One per line: Label | https://link. They show in the MORE section, in this order."
            />
          </Panel>
          <Panel>
            <div className="mb-4 font-mono text-[10px] tracking-[2px] text-blue">PRICING</div>
            <p className="mb-4 text-[13px] leading-[1.6] text-body">
              Door and student prices come from the door app&apos;s pricing settings, so they always match what&apos;s charged:{" "}
              <span className="text-white">{tiers.map((t) => `${t.name} $${t.price}`).join(" · ") || "not set"}</span>. Change them in the door app.
            </p>
            <Check label="Show the monthly pass" name="passEnabled" defaultChecked={s.monthlyPass.enabled} />
            <div className="grid grid-cols-2 gap-x-4">
              <Field label="Monthly pass price ($)" name="passPrice" type="number" defaultValue={s.monthlyPass.price} />
              <Field label="Pass label" name="passLabel" defaultValue={s.monthlyPass.label} />
            </div>
          </Panel>
          <Panel className="xl:col-span-2">
            <div className="mb-2 font-mono text-[10px] tracking-[2px] text-blue">MEETUP &amp; FACEBOOK POSTS</div>
            <p className="mb-5 max-w-[820px] text-[13px] leading-[1.6] text-body">
              Default wording for the &quot;Post to Meetup &amp; Facebook&quot; panel on each night. The agenda comes from the weekly schedule above
              and each night&apos;s topic, teachers and description fill in on their own. Billing nights as &quot;Modern Swing&quot; there tells dancers
              it isn&apos;t East or West Coast Swing.
            </p>
            <div className="grid gap-x-4 sm:grid-cols-2">
              <Field label="Title, nights with a lesson" name="mu_titleLesson" defaultValue={s.meetup.titleLesson} hint="Names that already say Modern Swing are used as-is." />
              <Field label="Title, nights without a lesson" name="mu_titleNoLesson" defaultValue={s.meetup.titleNoLesson} hint="{name} is the night's name, e.g. Live Band Night." />
              <Field label="Lesson heading (no topic set)" name="mu_lessonHeading" defaultValue={s.meetup.lessonHeading} hint="With a topic, the heading is the topic, e.g. Aerials Lesson." />
              <Field label="Lesson text (no description set)" name="mu_lessonText" defaultValue={s.meetup.lessonText} />
              <Field label="Beginner lesson heading" name="mu_beginnerHeading" defaultValue={s.meetup.beginnerHeading} hint="Leave blank to leave the beginner section out." />
              <Field label="Beginner lesson text" name="mu_beginnerText" defaultValue={s.meetup.beginnerText} />
            </div>
            <Area
              label="Additional Info (one line each)"
              name="mu_additionalInfo"
              rows={6}
              defaultValue={s.meetup.additionalInfo}
              hint="Fill-ins: {price} door price, {waiver} waiver page link, {calendar} calendar link, {parking} arrival tips, {address} venue and address, {site} website. Leave blank to drop the section."
            />
          </Panel>
        </div>
      </ActionForm>
      <div className="mt-3.5">
        <Suspense fallback={null}>
          <MusicPanel searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}
