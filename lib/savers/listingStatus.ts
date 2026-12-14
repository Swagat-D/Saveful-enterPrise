/** Status chip for a listing (`derivedStatus`, api/S5 "Status chips"). Labels: design tabs + copy.ts drafts. */

import { saversCopy } from "@/lib/savers/copy";
import type { ListingDerivedStatus, ListingTab } from "@/lib/saversTypes";

/** Pill tones used by the Savers web UI (components/savers/ui.tsx `StatusPill`). */
export type ChipTone = "done" | "todo" | "verify" | "danger";

/** Design B09 tab labels. */
export const LISTING_TABS: { tab: ListingTab; label: string }[] = [
  { tab: "ACTIVE", label: "Active" },
  { tab: "SCHEDULED", label: "Scheduled" },
  { tab: "PAUSED", label: "Paused" },
  { tab: "SOLD_OUT", label: "Sold out" },
  { tab: "ENDED", label: "Ended" },
];

export function listingStatusChip(status: ListingDerivedStatus): { label: string; tone: ChipTone } {
  switch (status) {
    case "LIVE":
    case "PARTIALLY_SOLD":
      return { label: "Live", tone: "done" };
    case "SCHEDULED":
      return { label: "Scheduled", tone: "todo" };
    case "PAUSED":
      return { label: "Paused", tone: "verify" };
    case "SOLD_OUT":
      return { label: "Sold out", tone: "todo" };
    case "ENDED":
      return { label: "Ended", tone: "todo" };
    case "REMOVED":
      return { label: saversCopy.manage.status.REMOVED, tone: "danger" };
    default:
      return { label: saversCopy.manage.status[status] ?? status, tone: "todo" };
  }
}
