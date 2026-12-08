import { linkSpotify, setSpotifyHideQueue, unlinkSpotify } from "@/app/admin/actions";
import { Panel } from "@/components/admin/fields";
import { ConfirmButton, PendingButton } from "@/components/admin/forms";
import { requireEditor } from "@/lib/admin";

type Status = { linked: boolean; displayName: string | null; linkedAt: string | null; hideQueue: boolean; lastError: string | null; lastPolledAt: string | null };

const BTN = "cursor-pointer border border-line-strong px-3 py-2 font-mono text-[11px] tracking-[1px] text-white hover:border-blue hover:text-blue";

const RESULT: Record<string, string> = {
  linked: "Spotify is linked. The app shows what's playing whenever a night is live.",
  cancelled: "Spotify wasn't linked: access was cancelled on Spotify.",
  failed: "Spotify couldn't be linked. Try again, and use the same browser you're signed in with here.",
  unavailable: "Spotify isn't set up yet: the Spotify app ID and secret still need adding in Supabase.",
};

/** Settings > Music: the Spotify account the app's Now playing card reads. */
export async function MusicPanel({ searchParams }: { searchParams: Promise<{ spotify?: string | string[] }> }) {
  const sb = await requireEditor();
  const raw = (await searchParams).spotify;
  const result = Array.isArray(raw) ? raw[0] : raw;
  const { data } = await sb.rpc("app_spotify_status");
  const s = (data ?? { linked: false }) as Status;

  return (
    <Panel className="xl:col-span-2">
      <div id="music" className="mb-2 font-mono text-[10px] tracking-[2px] text-blue">MUSIC (NOW PLAYING IN THE APP)</div>
      <p className="mb-4 max-w-[820px] text-[13px] leading-[1.6] text-body">
        On a live night the app shows the song playing now, the next three and what played earlier, from the Spotify account linked here.
        Dancers never sign in to Spotify. Link the account of whoever runs the music; the app only reads what&apos;s playing and can&apos;t change it.
      </p>
      {result && RESULT[result] && <p className="mb-4 text-[13px] text-white">{RESULT[result]}</p>}
      {s.linked ? (
        <div className="flex flex-col gap-3">
          <p className="text-[13px] text-body">
            Linked to <span className="text-white">{s.displayName}</span>
            {s.lastError === "relink_needed" && <span className="text-red-400"> · Spotify stopped accepting this link. Link it again.</span>}
            {s.lastError === "rate_limited" && <span> · Spotify asked us to slow down; songs resume on their own.</span>}
          </p>
          <form action={setSpotifyHideQueue} className="flex items-center gap-3">
            <input type="hidden" name="hide" value={s.hideQueue ? "0" : "1"} />
            <span className="text-[13px] text-body">Keep up next a surprise: {s.hideQueue ? "on" : "off"}</span>
            <PendingButton label={s.hideQueue ? "TURN OFF" : "TURN ON"} pending="SAVING..." className={BTN} />
          </form>
          <div className="flex gap-3">
            <form action={linkSpotify}><PendingButton label="LINK A DIFFERENT ACCOUNT" pending="OPENING SPOTIFY..." className={BTN} /></form>
            <form action={unlinkSpotify}><ConfirmButton label="UNLINK" confirm="Unlink Spotify? The app stops showing what's playing until someone links again." /></form>
          </div>
        </div>
      ) : (
        <form action={linkSpotify}><PendingButton label="LINK SPOTIFY" pending="OPENING SPOTIFY..." className={BTN} /></form>
      )}
    </Panel>
  );
}
