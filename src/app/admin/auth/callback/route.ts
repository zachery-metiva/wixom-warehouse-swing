import { NextResponse, type NextRequest } from "next/server";
import { serverClient } from "@/lib/supabase/server";

/** Landing point for the password-reset email: trades the one-time code for a
 *  signed-in session, then continues to the choose-a-new-password page. */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const next = url.searchParams.get("next") ?? "/admin";
  const safeNext = next.startsWith("/admin") && !next.startsWith("//") ? next : "/admin";
  const to = (path: string) => NextResponse.redirect(new URL(path, url.origin));

  // Supabase reports expired or reused links as error params.
  const err = url.searchParams.get("error_code") ?? url.searchParams.get("error");
  if (err) return to(`/admin/forgot?error=${/expired|otp/i.test(err) ? "expired" : "link"}`);

  const code = url.searchParams.get("code");
  if (!code) return to("/admin/forgot?error=link");

  const sb = await serverClient();
  const { error } = await sb.auth.exchangeCodeForSession(code);
  if (error) {
    // The code verifier lives in the browser that asked for the email.
    const device = /verifier|pkce|code challenge/i.test(error.message);
    return to(`/admin/forgot?error=${device ? "device" : /expired|invalid/i.test(error.message) ? "expired" : "link"}`);
  }
  return to(safeNext);
}
