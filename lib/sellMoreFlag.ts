/**
 * Sell More switch, `NEXT_PUBLIC_SELL_MORE_ENABLED` (read at build time, NEXT_PUBLIC_*). Same three modes as Savers
 * (`lib/saversFlag.ts`), but its own switch: either can be on without the other.
 * - "1" / "true": on for everyone, with its menu links.
 * - "admin": admin-only preview. No links anywhere, and only `/admin/sell-more…` opens, for a signed-in platform admin.
 * - anything else (unset, "0"): off. Every Sell More URL answers 404 and nothing in the portal mentions it.
 * svforb answers 404 on every Sell More route while its own SELL_MORE_ENABLED is off.
 */
export type SellMoreMode = "off" | "admin" | "on";

export function sellMoreMode(value: string | undefined): SellMoreMode {
  const text = String(value ?? "").trim().toLowerCase();
  if (text === "1" || text === "true") return "on";
  if (text === "admin") return "admin";
  return "off";
}

export const SELL_MORE_MODE: SellMoreMode = sellMoreMode(process.env.NEXT_PUBLIC_SELL_MORE_ENABLED);

/** Sell More fully on: links, sections and pages for every user. */
export const SELL_MORE_ENABLED = SELL_MORE_MODE === "on";

/** Admin-only preview: admin Sell More pages by direct URL for platform admins; no links; everything else 404. */
export const SELL_MORE_ADMIN_ONLY = SELL_MORE_MODE === "admin";
