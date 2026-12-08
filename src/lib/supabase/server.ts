import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { appAdmin } from "@/lib/admin-api";
import { SUPABASE_KEY, SUPABASE_URL } from "./env";

async function cookieClient() {
  const store = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Called from a Server Component: the proxy refreshes the session instead.
        }
      },
    },
  });
}

/** Per-request client carrying the signed-in staff member's session. */
export async function serverClient(): ReturnType<typeof cookieClient> {
  // The app's admin API: act as the staff member whose token the phone sent.
  const app = appAdmin.getStore();
  if (app) {
    const bearer = createClient(SUPABASE_URL, SUPABASE_KEY, {
      global: { headers: { Authorization: `Bearer ${app.token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    return bearer as unknown as Awaited<ReturnType<typeof cookieClient>>;
  }
  return cookieClient();
}
