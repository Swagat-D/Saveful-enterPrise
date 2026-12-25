/**
 * Sell More links in emails and pushes always start with `/business/sell-more` (svforb `notice-copy.ts`), but the reader
 * may work in the enterprise portal or the site workspace, or may not be signed in. This keeps the record they came for:
 * the same page in their own workspace, and `?next=` through the sign-in pages. Only Sell More paths of this site are
 * accepted, so `next` can't send anyone elsewhere. With the switch off nothing here answers.
 */
import type { SessionUser } from "@/lib/auth";
import { SELL_MORE_ENABLED } from "@/lib/sellMoreFlag";

export type SellMoreWorkspaceKind = "business" | "enterprise" | "site";
const ROOTS: Record<SellMoreWorkspaceKind, string> = {
  business: "/business/sell-more",
  site: "/site/sell-more",
  enterprise: "/sell-more",
};
const RETURN_PARAM = "next";
const MAX_LENGTH = 1000;

const rootOf = (pathname: string) => Object.values(ROOTS).find((root) => pathname === root || pathname.startsWith(`${root}/`)) ?? null;

/** The value when it is a Sell More page of this portal, else null. */
export function safeSellMorePath(value: string | null | undefined): string | null {
  if (!SELL_MORE_ENABLED || !value || value.length > MAX_LENGTH) return null;
  // One leading slash, printable characters only, and nothing a browser could read as another host.
  if (!/^\/[^/\\]/.test(value) || !/^[\x21-\x7e]+$/.test(value) || value.includes("//") || value.includes("\\") || value.includes("#")) return null;
  const pathname = value.split("?")[0] ?? "";
  // No dots, colons or encoded slashes in the path: record ids don't have them, and "/sell-more/../x" would leave the section.
  if (!/^[A-Za-z0-9/_~%-]+$/.test(pathname) || /%(2e|2f|5c)/i.test(pathname)) return null;
  return rootOf(pathname) ? value : null;
}

/** The same page and query under another workspace. */
export function sellMorePathIn(workspace: SellMoreWorkspaceKind, path: string): string {
  const root = rootOf(path.split("?")[0] ?? "");
  return root === null ? ROOTS[workspace] : `${ROOTS[workspace]}${path.slice(root.length)}`;
}

/** Where this enterprise login works: a site admin in the site workspace, everyone else in the enterprise portal. */
export function enterpriseWorkspaceOf(session: SessionUser | null): SellMoreWorkspaceKind | null {
  if (session?.portal !== "enterprise") return null;
  return session.enterpriseRole === "site_admin" ? "site" : "enterprise";
}

let leftAt = 0;
/** Someone chose "Log out": the next person to sign in here must not land on their page. */
export function leaveSellMore() {
  leftAt = Date.now();
}

/** The Sell More page that is open now, to come back to; null on every other page and right after logging out. */
export function currentSellMorePath(): string | null {
  if (typeof window === "undefined" || Date.now() - leftAt < 3000) return null;
  return safeSellMorePath(window.location.pathname + window.location.search);
}

/** Adds the page to come back to; without one the address stays as it is. */
export function withReturnPath(href: string, path: string | null): string {
  return path ? `${href}${href.includes("?") ? "&" : "?"}${RETURN_PARAM}=${encodeURIComponent(path)}` : href;
}

export const readReturnPath = (params: { get(name: string): string | null }) => safeSellMorePath(params.get(RETURN_PARAM));
