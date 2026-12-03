import type { MfcListingRouteParams } from "@/lib/mfc/types";
import { bizPath } from "@/lib/businessPaths";

/**
 * The app passes `{ mfc }` as a navigation param from the Food summary to the listing form.
 * On the web the listing page is its own URL, so the prefill travels in sessionStorage
 * (this tab only) and the URL carries `?mfc=<recordId>` to say it is expected.
 */
const KEY = "mfc-listing-handoff-v1";

export function saveMfcListingHandoff(params: MfcListingRouteParams) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(params));
  } catch {
    // Private mode / storage full: the listing opens without the prefill.
  }
}

export function readMfcListingHandoff(recordId: number): MfcListingRouteParams | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MfcListingRouteParams;
    if (!parsed || parsed.recordId !== recordId || !Array.isArray(parsed.items)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearMfcListingHandoff() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}

export function mfcListingHref(params: MfcListingRouteParams) {
  const base = params.kind === "EDIBLE" ? bizPath("/business/listings/new/people") : bizPath("/business/listings/new/farm");
  return `${base}?mfc=${params.recordId}`;
}
