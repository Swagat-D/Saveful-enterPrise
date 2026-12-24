/**
 * BA9 pure helpers: site defaults prefill (never over a user's edit) and bulk-list rows → request + per-row
 * errors. Kept free of React so the rules are unit-tested.
 */
import { saversCopy } from "@/lib/savers/copy";
import { saversErrorCopy } from "@/lib/savers/errors";
import { parseMoneyInput, type ListingForm } from "@/lib/savers/listingForm";
import type { BulkListingItem, BulkListingResponse, FoodDateType, SaversErrorCode, SiteSettings } from "@/lib/saversTypes";
import { isSaversErrorCode } from "@/lib/savers/errors";

/**
 * Fill the collection window (today at the site) and instructions from the site's Savers defaults — only the
 * fields the user hasn't set. Returns the patch to apply (empty when nothing changes).
 */
export function siteDefaultsPatch(form: ListingForm, settings: SiteSettings | null, today: string): Partial<ListingForm> {
  if (!settings) return {};
  const patch: Partial<ListingForm> = {};
  const noWindow = !form.windowDate && !form.windowStart && !form.windowEnd;
  if (noWindow && settings.defaultWindowStartLocal && settings.defaultWindowEndLocal) {
    patch.windowDate = today;
    patch.windowStart = settings.defaultWindowStartLocal;
    patch.windowEnd = settings.defaultWindowEndLocal;
  }
  if (!form.instructions.trim() && settings.collectionInstructions) patch.instructions = settings.collectionInstructions;
  return patch;
}

export type BulkRow = {
  productId: string;
  name: string;
  referencePrice: string;
  saverPrice: string;
  quantity: string;
  /** Set after a publish: the listing id, or the row's error text. */
  listedId?: string;
  error?: string;
};

export function bulkItems(rows: BulkRow[], foodDateType: FoodDateType, foodDate: string | null): BulkListingItem[] {
  return rows.map((r) => ({
    productId: r.productId,
    referencePriceMinor: parseMoneyInput(r.referencePrice) ?? 0,
    saverPriceMinor: parseMoneyInput(r.saverPrice) ?? 0,
    quantityTotal: Number(r.quantity) || 0,
    foodDateType,
    foodDate: foodDateType === "NOT_APPLICABLE" ? null : foodDate,
  }));
}

function rowErrorText(code: string): string {
  if (code === "NOT_FOUND") return saversCopy.notFound;
  if (code === "INVALID") return saversCopy.genericError;
  return isSaversErrorCode(code) ? saversErrorCopy(code as SaversErrorCode) : saversCopy.genericError;
}

/**
 * Applies a bulk answer to the rows that were sent: `errors[].index` is the position in `items`; rows without an
 * error were created in request order (CONTRACT B.3 bulk details). Published rows keep their listing id.
 */
export function applyBulkResult(sent: BulkRow[], res: BulkListingResponse): BulkRow[] {
  const failed = new Map(res.errors.map((e) => [e.index, e.code]));
  let created = 0;
  return sent.map((row, index) => {
    const code = failed.get(index);
    if (code !== undefined) return { ...row, listedId: undefined, error: rowErrorText(code) };
    const listing = res.created[created++];
    return { ...row, error: undefined, listedId: listing?.id };
  });
}
