import { useSyncExternalStore } from "react";
import { subscribePortalSession } from "@/lib/portalSession";
import { isPlatformAdminSession, saversCallsAllowed } from "@/lib/saversAccess";
import { SELL_MORE_ADMIN_ONLY, SELL_MORE_ENABLED } from "@/lib/sellMoreFlag";

/**
 * Who may use Sell More right now, the same rules as `lib/saversAccess.ts` with Sell More's own switch. A browser
 * check: it decides what the portal shows. svforb's guards decide what is allowed.
 */
export function sellMoreCallsAllowed() {
  return SELL_MORE_ENABLED || (SELL_MORE_ADMIN_ONLY && isPlatformAdminSession());
}

/**
 * Routes that both marketplaces use (products, taxonomy, modules, organisation prices) open when either switch is on,
 * the same as `MarketplaceEnabledGuard` in svforb. With Sell More off this is exactly the Savers rule.
 */
export function marketplaceCallsAllowed() {
  return saversCallsAllowed() || sellMoreCallsAllowed();
}

const noop = () => () => undefined;

/** For the admin Sell More pages: see `useAdminSaversAccess`. */
export function useAdminSellMoreAccess(): "pending" | "allow" | "deny" {
  const isClient = useSyncExternalStore(noop, () => true, () => false);
  const admin = useSyncExternalStore(subscribePortalSession, isPlatformAdminSession, () => false);
  if (SELL_MORE_ENABLED) return "allow";
  if (!SELL_MORE_ADMIN_ONLY) return "deny";
  if (!isClient) return "pending";
  return admin ? "allow" : "deny";
}
