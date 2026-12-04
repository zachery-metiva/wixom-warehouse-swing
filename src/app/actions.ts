"use server";

import { publicClient } from "@/lib/supabase/public";
import { supabaseConfigured } from "@/lib/supabase/env";

export type SubscribeState = { ok: boolean; message: string } | null;

export async function subscribe(_prev: SubscribeState, form: FormData): Promise<SubscribeState> {
  const email = String(form.get("email") ?? "").trim();
  const raw = String(form.get("source") ?? "");
  const source = /^[a-z0-9-]{1,40}$/.test(raw) ? raw : "website";
  // Honeypot: bots fill every field.
  if (form.get("company")) return { ok: true, message: "You're on the list. See you Tuesday." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) {
    return { ok: false, message: "That email doesn't look right." };
  }
  if (!supabaseConfigured) return { ok: false, message: "Signup is not connected yet." };
  const { error } = await publicClient().rpc("site_subscribe", { p_email: email, p_source: source });
  if (error) {
    console.error("[subscribe]", error);
    return { ok: false, message: "Something went wrong. Try again in a minute." };
  }
  return { ok: true, message: "You're on the list. See you Tuesday." };
}

export type SubscriptionState = { ok: boolean; on: boolean; message: string } | null;

const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Unsubscribe (or undo it) from the personal link in a newsletter. */
export async function setSubscription(_prev: SubscriptionState, form: FormData): Promise<SubscriptionState> {
  const token = String(form.get("t") ?? "");
  const on = form.get("on") === "1";
  if (!TOKEN.test(token)) return { ok: false, on: !on, message: "This link isn't valid. Email us and we'll take care of it." };
  const { data, error } = await publicClient().rpc("site_set_subscription", { p_token: token, p_on: on });
  if (error || !data) {
    if (error) console.error("[unsubscribe]", error);
    return { ok: false, on: !on, message: "Something went wrong. Try again, or email us and we'll take care of it." };
  }
  return on
    ? { ok: true, on: true, message: "Welcome back. You'll get the Weekly Rundown again." }
    : { ok: true, on: false, message: "Done. You won't get the Weekly Rundown anymore." };
}
