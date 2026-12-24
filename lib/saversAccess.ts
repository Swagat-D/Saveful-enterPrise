import { useSyncExternalStore } from "react";
import { readAccessToken, readSessionUserRaw, subscribePortalSession } from "@/lib/portalSession";
import { SAVERS_ADMIN_ONLY, SAVERS_ENABLED } from "@/lib/saversFlag";

/**
 * Who may use Savers right now. With the flag on, everyone (each screen still applies its own role rules). In the
 * admin-only preview (`NEXT_PUBLIC_SAVERS_ENABLED=admin`), only a signed-in Saveful platform admin, the same test as
 * `isAdminSession` in lib/auth (kept separate so the Savers API does not pull in the whole auth module).
 *
 * This is a browser check, so it decides what the portal shows, not what svforb allows: svforb's admin endpoints
 * still check the admin token themselves.
 */
export function isPlatformAdminSession() {
  if (typeof window === "undefined") return false;
  const raw = readSessionUserRaw();
  if (!raw || !readAccessToken()) return false;
  try {
    const user = JSON.parse(raw) as { portal?: string; platformRole?: string };
    return user.portal === "admin" && user.platformRole === "PLATFORM_ADMIN";
  } catch {
    return false;
  }
}

/** May the browser call Savers endpoints? Used by the Savers API and CSV helpers. */
export function saversCallsAllowed() {
  return SAVERS_ENABLED || (SAVERS_ADMIN_ONLY && isPlatformAdminSession());
}

const noop = () => () => undefined;

/**
 * For the admin Savers pages: "pending" until the browser has read the session (show a neutral loader that does not
 * name Savers), then "allow" or "deny" (call `notFound()`, so a non-admin sees the normal 404 and no sign-in prompt).
 */
export function useAdminSaversAccess(): "pending" | "allow" | "deny" {
  const isClient = useSyncExternalStore(noop, () => true, () => false);
  const admin = useSyncExternalStore(subscribePortalSession, isPlatformAdminSession, () => false);
  if (SAVERS_ENABLED) return "allow";
  if (!SAVERS_ADMIN_ONLY) return "deny";
  if (!isClient) return "pending";
  return admin ? "allow" : "deny";
}
