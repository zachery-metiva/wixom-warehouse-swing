import { NextResponse, type NextRequest } from "next/server";
import { publicClient } from "@/lib/supabase/public";

const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** RFC 8058 one-click unsubscribe: mail apps POST here from their own
 *  "Unsubscribe" button (List-Unsubscribe-Post header in every newsletter). */
export async function POST(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("t") ?? "";
  if (!TOKEN.test(token)) return new NextResponse("Invalid link", { status: 400 });
  const { error } = await publicClient().rpc("site_set_subscription", { p_token: token, p_on: false });
  if (error) {
    console.error("[one-click unsubscribe]", error);
    return new NextResponse("Try again later", { status: 500 });
  }
  return new NextResponse("Unsubscribed", { status: 200 });
}

/** Someone opened the link in a browser: show the normal page (GET must not unsubscribe). */
export async function GET(request: NextRequest) {
  const url = request.nextUrl.clone();
  url.pathname = "/unsubscribe";
  return NextResponse.redirect(url);
}
