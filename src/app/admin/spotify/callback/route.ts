import { NextResponse, type NextRequest } from "next/server";
import { serverClient } from "@/lib/supabase/server";

/** Spotify sends the editor back here after they approve access. The one-time
 *  code goes straight to the app-spotify-link Edge Function, which checks the
 *  state belongs to this signed-in editor and keeps the token in Supabase. */
export async function GET(request: NextRequest) {
  const back = (result: string) => NextResponse.redirect(new URL(`/admin/settings?spotify=${result}#music`, request.url));
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  if (!code || !state) return back(request.nextUrl.searchParams.get("error") === "access_denied" ? "cancelled" : "failed");

  const sb = await serverClient();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return NextResponse.redirect(new URL("/admin/login", request.url));
  const { data, error } = await sb.functions.invoke("app-spotify-link", { body: { action: "finish", code, state } });
  return back(!error && data?.linked ? "linked" : "failed");
}
