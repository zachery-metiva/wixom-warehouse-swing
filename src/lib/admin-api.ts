import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { refresh, revalidateTag, updateTag } from "next/cache";

/** Set while the app's admin API (/api/app/admin) runs an admin action for a
 *  staff member who signed in on their phone. The action then uses that
 *  person's Supabase token instead of the website's session cookie. */
export const appAdmin = new AsyncLocalStorage<{ token: string }>();

export const SITE_CACHE_TAG = "site";

/** After a save: the public site shows the change on its next request.
 *  Server Actions use updateTag; the app's API (a Route Handler) can't, so it
 *  expires the tag immediately with revalidateTag instead. */
export function siteChanged() {
  if (appAdmin.getStore()) revalidateTag(SITE_CACHE_TAG, { expire: 0 });
  else updateTag(SITE_CACHE_TAG);
}

/** Re-renders the admin page after an action; nothing to re-render for the app. */
export function refreshAdmin() {
  if (!appAdmin.getStore()) refresh();
}
