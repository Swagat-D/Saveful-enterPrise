/**
 * Saveful Savers switch, `NEXT_PUBLIC_SAVERS_ENABLED` (read at build time, NEXT_PUBLIC_*):
 * - "1" / "true": Savers is on for everyone, with its menu links.
 * - "admin": for Saveful's own admins only. Their menu shows Savers, and the admin Savers pages (`/admin/savers…`, the
 *   organisation's Plan & modules tab) open for them. Businesses, sites and enterprises see no link, and every Savers
 *   page of theirs answers 404. See `lib/saversAccess.ts`.
 * - anything else (unset, "0"): off. Every Savers URL answers 404.
 * svforb answers 404 on every Savers route while its own flag is off.
 */
export type SaversMode = "off" | "admin" | "on";

export function saversMode(value: string | undefined): SaversMode {
  const text = String(value ?? "").trim().toLowerCase();
  if (text === "1" || text === "true") return "on";
  if (text === "admin") return "admin";
  return "off";
}

export function isSaversEnabled(value: string | undefined) {
  return saversMode(value) === "on";
}

export const SAVERS_MODE = saversMode(process.env.NEXT_PUBLIC_SAVERS_ENABLED);

/** Savers fully on: links, sections and pages for every user. */
export const SAVERS_ENABLED = SAVERS_MODE === "on";

/** Admins only: menu links and admin Savers pages for platform admins; everything else 404. */
export const SAVERS_ADMIN_ONLY = SAVERS_MODE === "admin";
