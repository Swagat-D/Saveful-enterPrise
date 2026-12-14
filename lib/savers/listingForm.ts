/**
 * Create-listing form (B05–B07) as plain data + pure functions, so the rules are unit-tested.
 * The client only mirrors the server's static checks for instant feedback (BA3 task 2); the server is the
 * authority and its `code` is shown on the matching field (publishErrorTarget).
 */
import { saversCopy } from "@/lib/savers/copy";
import type {
  CreateListingRequest,
  CreateProductRequest,
  EstimateResponse,
  RelistRequest,
  FoodDateType,
  ProductKind,
  SaversErrorCode,
  SaversListing,
  SaversProduct,
  SaversProductRow,
  SiteId,
  UpdateListingRequest,
} from "@/lib/saversTypes";
import { localDateInZone, localTimeInZone, zonedTimeToUtc } from "@/lib/saversFormat";

export type ListingField =
  | "categoryKey"
  | "foodType"
  | "name"
  | "description"
  | "storage"
  | "allergens"
  | "referencePrice"
  | "saverPrice"
  | "quantity"
  | "window"
  | "foodDate";

export type ListingForm = {
  kind: ProductKind;
  siteId: SiteId;
  productId: string | null;
  name: string;
  description: string;
  categoryKey: string | null;
  foodType: string | null;
  storage: string | null;
  imageUrl: string | null;
  typicalContents: string[];
  allergens: string[];
  /** Items: "None" chosen (allergens `[]` on purpose). */
  allergensNone: boolean;
  mayContainAllergens: boolean;
  saveAsProduct: boolean;
  /**
   * Head office of a multi-site organisation: save the product to the shared library (`scope: "ORG"`, R-PRD-04)
   * instead of this site only. Applies only with `saveAsProduct` to a new product.
   */
  shareWithAllSites: boolean;
  /** Text as typed, e.g. "18.00". */
  referencePrice: string;
  saverPrice: string;
  quantity: number;
  maxPerCustomer: string;
  /** Site-local "YYYY-MM-DD" and "HH:mm"; an end at or before the start ends the next day. */
  windowDate: string | null;
  windowStart: string | null;
  windowEnd: string | null;
  /** Site-local "YYYY-MM-DD" + "HH:mm", or null = now. */
  availableFromDate: string | null;
  availableFromTime: string | null;
  foodDateType: FoodDateType | null;
  foodDate: string | null;
  foodDateTime: string | null;
  instructions: string;
  /** Server draft, once created (re-used on retry so a double tap never makes two). */
  draftId: string | null;
  draftVersion: number | null;
  /** Last `POST /savers/listings/estimate` answer for the current prices (shown as returned). */
  estimate: EstimateResponse | null;
  /** Field errors from the server (publish / create), shown on B05/B06 until the field changes. */
  serverErrors: FieldErrors;
  /** B16 "List again on Savers": the ended listing to relist (food details are copied server side). */
  relistOf: string | null;
  /** B16: include no-show units ("I have checked it is still available and safe"). */
  noShowUnitsConfirmed: boolean;
};

export const MAX_QUANTITY = 999;

export function emptyListingForm(kind: ProductKind, siteId: SiteId): ListingForm {
  return {
    kind,
    siteId,
    productId: null,
    name: "",
    description: "",
    categoryKey: null,
    foodType: null,
    storage: null,
    imageUrl: null,
    typicalContents: [],
    allergens: [],
    allergensNone: false,
    mayContainAllergens: false,
    saveAsProduct: true,
    shareWithAllSites: false,
    referencePrice: "",
    saverPrice: "",
    quantity: 1,
    maxPerCustomer: "",
    windowDate: null,
    windowStart: null,
    windowEnd: null,
    availableFromDate: null,
    availableFromTime: null,
    foodDateType: null,
    foodDate: null,
    foodDateTime: null,
    instructions: "",
    draftId: null,
    draftVersion: null,
    estimate: null,
    serverErrors: {},
    relistOf: null,
    noShowUnitsConfirmed: false,
  };
}

function minorToText(minor: number | null): string {
  return minor === null ? "" : (minor / 100).toFixed(2);
}

/** "List it" on a saved product: food details from the product, step 1 skipped. */
export function listingFormFromProduct(
  product: SaversProduct | SaversProductRow,
  siteId: SiteId,
): ListingForm {
  return {
    ...emptyListingForm(product.kind, siteId),
    productId: product.id,
    name: product.name,
    description: product.description,
    categoryKey: product.categoryKey,
    foodType: product.foodType,
    storage: product.storage,
    imageUrl: product.imageUrl,
    typicalContents: product.typicalContents,
    allergens: product.allergens,
    allergensNone: product.kind === "ITEM" && product.allergens.length === 0,
    mayContainAllergens: product.mayContainAllergens,
    // A saved product is already saved; the box stays as the user leaves it (updates the product on publish).
    saveAsProduct: false,
    referencePrice: minorToText(product.referencePriceMinor),
    saverPrice: minorToText(product.saverPriceMinor),
  };
}

/**
 * A server draft (e.g. from Duplicate) as the form, so it opens on step 2 with everything filled in and is
 * PATCHed and published like a new one. Times come back in the site's local time.
 */
export function listingFormFromListing(listing: SaversListing, timeZone: string): ListingForm {
  return {
    ...emptyListingForm(listing.kind, listing.siteId),
    productId: listing.productId,
    name: listing.name,
    description: listing.description,
    categoryKey: listing.categoryKey,
    foodType: listing.foodType,
    storage: listing.storage,
    imageUrl: listing.imageUrl,
    typicalContents: listing.typicalContents,
    allergens: listing.allergens,
    allergensNone: listing.kind === "ITEM" && listing.allergens.length === 0,
    mayContainAllergens: listing.mayContainAllergens,
    saveAsProduct: listing.saveAsProduct,
    referencePrice: minorToText(listing.referencePriceMinor),
    saverPrice: minorToText(listing.saverPriceMinor),
    quantity: listing.quantityTotal,
    maxPerCustomer: listing.maxPerCustomer === null ? "" : String(listing.maxPerCustomer),
    windowDate: localDateInZone(new Date(listing.collectionStart), timeZone),
    windowStart: localTimeInZone(listing.collectionStart, timeZone),
    windowEnd: localTimeInZone(listing.collectionEnd, timeZone),
    foodDateType: listing.foodDateType,
    foodDate: listing.foodDate,
    foodDateTime: listing.foodDateTime,
    instructions: listing.instructions ?? "",
    draftId: listing.id,
    draftVersion: listing.version,
  };
}

/**
 * Parses a typed amount ("18", "18.5", "$18.50") into minor units. This converts the user's input for the
 * API; it is not a price calculation. Returns null for anything that isn't a positive amount with ≤ 2 decimals.
 */
export function parseMoneyInput(text: string): number | null {
  const t = text.replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [whole, frac = ""] = t.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

export type FieldErrors = Partial<Record<ListingField, string>>;

export function validateFoodDetails(form: ListingForm): FieldErrors {
  const errors: FieldErrors = {};
  const req = saversCopy.listing.required;
  if (!form.categoryKey) errors.categoryKey = req;
  if (!form.foodType) errors.foodType = req;
  if (!form.name.trim()) errors.name = req;
  if (!form.description.trim()) errors.description = req;
  if (!form.storage) errors.storage = req;
  if (form.kind === "ITEM" && form.allergens.length === 0 && !form.allergensNone) {
    errors.allergens = saversCopy.listing.allergensRequired;
  }
  return errors;
}

/** Collection window as UTC ISO strings (end ≤ start → next day). Null until date and both times are set. */
export function windowInstants(
  form: Pick<ListingForm, "windowDate" | "windowStart" | "windowEnd">,
  timeZone: string,
): { start: string; end: string } | null {
  if (!form.windowDate || !form.windowStart || !form.windowEnd) return null;
  const start = zonedTimeToUtc(form.windowDate, form.windowStart, timeZone);
  let end = zonedTimeToUtc(form.windowDate, form.windowEnd, timeZone);
  if (end.getTime() <= start.getTime()) {
    const next = new Date(`${form.windowDate}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    end = zonedTimeToUtc(next.toISOString().slice(0, 10), form.windowEnd, timeZone);
  }
  return { start: start.toISOString(), end: end.toISOString() };
}

export function validatePriceCollection(form: ListingForm): FieldErrors {
  const errors: FieldErrors = {};
  const ref = parseMoneyInput(form.referencePrice);
  const saver = parseMoneyInput(form.saverPrice);
  if (ref === null || ref <= 0) errors.referencePrice = saversCopy.listing.priceRequired;
  if (saver === null || saver <= 0) errors.saverPrice = saversCopy.listing.priceRequired;
  else if (ref !== null && saver >= ref) errors.saverPrice = saversCopy.listing.saverBelowReference;
  if (!Number.isInteger(form.quantity) || form.quantity < 1 || form.quantity > MAX_QUANTITY) {
    errors.quantity = saversCopy.listing.invalidQuantity;
  }
  if (!form.windowDate || !form.windowStart || !form.windowEnd) errors.window = saversCopy.listing.chooseWindow;
  if (!form.foodDateType) errors.foodDate = saversCopy.listing.required;
  else if (form.foodDateType !== "NOT_APPLICABLE" && !form.foodDate) errors.foodDate = saversCopy.listing.chooseDate;
  return errors;
}

function optionalInt(text: string): number | null {
  const t = text.trim();
  return /^\d+$/.test(t) ? Number(t) : null;
}

/** The B.3 create body. Fields the product supplies are still sent (the user may have edited them). */
export function toCreateRequest(form: ListingForm, timeZone: string): CreateListingRequest {
  const window = windowInstants(form, timeZone);
  if (!window) throw new Error("Collection window not set");
  const availableFrom =
    form.availableFromDate && form.availableFromTime
      ? zonedTimeToUtc(form.availableFromDate, form.availableFromTime, timeZone).toISOString()
      : null;
  return {
    siteId: form.siteId,
    productId: form.productId,
    saveAsProduct: form.saveAsProduct,
    kind: form.kind,
    name: form.name.trim(),
    description: form.description.trim(),
    categoryKey: form.categoryKey ?? undefined,
    foodType: form.foodType ?? undefined,
    imageUrl: form.imageUrl,
    allergens: form.allergens,
    mayContainAllergens: form.mayContainAllergens,
    typicalContents: form.kind === "BAG" ? form.typicalContents : [],
    storage: form.storage ?? undefined,
    instructions: form.instructions.trim() || null,
    referencePriceMinor: parseMoneyInput(form.referencePrice) ?? undefined,
    saverPriceMinor: parseMoneyInput(form.saverPrice) ?? undefined,
    quantityTotal: form.quantity,
    maxPerCustomer: optionalInt(form.maxPerCustomer),
    availableFrom,
    collectionStart: window.start,
    collectionEnd: window.end,
    foodDateType: form.foodDateType ?? "NOT_APPLICABLE",
    foodDate: form.foodDateType === "NOT_APPLICABLE" ? null : form.foodDate,
    foodDateTime: form.foodDateType === "USE_BY" ? form.foodDateTime : null,
  };
}

/**
 * True when publishing must first create a shared library product (R-PRD-04): the listing's create body has no
 * scope, so `saveAsProduct` alone always makes a SITE product (CONTRACT B.3). Not for a listing already made from a
 * product, a server draft or a relist.
 */
export function needsSharedProduct(form: ListingForm): boolean {
  return form.saveAsProduct && form.shareWithAllSites && !form.productId && !form.draftId && !form.relistOf;
}

/**
 * The shared library product (`POST /savers/products`, `scope: "ORG"`, no `siteId`) from step 1 and the prices.
 * The listing is then created from it with `productId` and `saveAsProduct: false`.
 */
export function toSharedProductRequest(form: ListingForm): CreateProductRequest {
  return {
    kind: form.kind,
    scope: "ORG",
    name: form.name.trim(),
    description: form.description.trim(),
    categoryKey: form.categoryKey ?? "",
    foodType: form.foodType ?? "",
    storage: form.storage ?? "",
    imageUrl: form.imageUrl,
    typicalContents: form.kind === "BAG" ? form.typicalContents : [],
    allergens: form.allergens,
    mayContainAllergens: form.mayContainAllergens,
    referencePriceMinor: parseMoneyInput(form.referencePrice),
    saverPriceMinor: parseMoneyInput(form.saverPrice),
  };
}

/** B16 relist body: new price, quantity, window and dates + a fresh declaration (CONTRACT B.3 relist). */
export function toRelistRequest(form: ListingForm, timeZone: string, termsVersion: string): RelistRequest {
  const c = toCreateRequest(form, timeZone);
  return {
    referencePriceMinor: c.referencePriceMinor ?? 0,
    saverPriceMinor: c.saverPriceMinor ?? 0,
    quantityTotal: c.quantityTotal,
    availableFrom: c.availableFrom ?? null,
    collectionStart: c.collectionStart,
    collectionEnd: c.collectionEnd,
    foodDateType: c.foodDateType,
    foodDate: c.foodDate ?? null,
    foodDateTime: c.foodDateTime ?? null,
    declarationAccepted: true,
    termsVersion,
    ...(form.noShowUnitsConfirmed ? { noShowUnitsConfirmed: true } : {}),
  };
}

/** Drafts accept every create field except siteId, productId, kind (CONTRACT B.3 PATCH). */
export function toDraftPatch(form: ListingForm, timeZone: string, version: number): UpdateListingRequest {
  const rest: Partial<CreateListingRequest> = { ...toCreateRequest(form, timeZone) };
  delete rest.siteId;
  delete rest.productId;
  delete rest.kind;
  return { ...(rest as UpdateListingRequest), version };
}

export type PublishErrorTarget = {
  /** Field to mark on B05/B06, if any. */
  field?: ListingField;
  /** Text for the field or the banner. */
  message: string;
  /** Show the banner on B07. */
  banner: boolean;
  /** Offer "Review setup" (B00). */
  toActivation?: boolean;
  /** The user may not publish: hide write actions. */
  readOnly?: boolean;
};

/** Every server error code on create / publish → the field or banner that shows it (BA3 accept). */
export function publishErrorTarget(
  code: SaversErrorCode | null,
  details: Record<string, unknown> = {},
): PublishErrorTarget {
  const num = (k: string) => (typeof details[k] === "number" ? (details[k] as number) : null);
  switch (code) {
    case "SAVERS_DISCOUNT_TOO_LOW": {
      const bps = num("minDiscountBps");
      return {
        field: "saverPrice",
        message: bps === null ? saversCopy.listing.invalidPrice : saversCopy.errors.discountTooLow(`${bps / 100}%`),
        banner: true,
      };
    }
    case "SAVERS_INVALID_PRICE":
      return { field: "saverPrice", message: saversCopy.listing.invalidPrice, banner: true };
    case "SAVERS_INVALID_QUANTITY":
      return { field: "quantity", message: saversCopy.listing.invalidQuantity, banner: true };
    case "SAVERS_INSUFFICIENT_STOCK": {
      const available = num("available");
      return {
        field: "quantity",
        message: available === null ? saversCopy.listing.invalidQuantity : saversCopy.errors.insufficientStock(available),
        banner: true,
      };
    }
    case "SAVERS_INVALID_WINDOW":
      return { field: "window", message: saversCopy.listing.invalidWindow, banner: true };
    case "SAVERS_WINDOW_AFTER_USE_BY":
      return { field: "window", message: saversCopy.listing.windowAfterUseBy, banner: true };
    case "SAVERS_DECLARATION_REQUIRED":
      return { message: saversCopy.listing.declarationRequired, banner: true };
    case "SAVERS_PAYOUT_NOT_READY":
      return { message: saversCopy.listing.payoutNotReady, banner: true, toActivation: true };
    case "SAVERS_NOT_ACTIVATED":
      return { message: saversCopy.listing.notActivated, banner: true, toActivation: true };
    case "SAVERS_TERMS_REQUIRED":
      return { message: saversCopy.home.termsChanged, banner: true, toActivation: true };
    case "SAVERS_MARKET_NOT_LIVE":
      return { message: saversCopy.errors.marketNotLive, banner: true };
    case "SAVERS_MODULE_OFF":
      return { message: saversCopy.errors.moduleOff, banner: true };
    case "SAVERS_VIEW_ONLY":
      return { message: saversCopy.activation.readOnly, banner: true, readOnly: true };
    case "SAVERS_REMAINING_NOT_ELIGIBLE":
      return { message: saversCopy.errors.remainingNotEligible, banner: true };
    case "SAVERS_FORBIDDEN_SITE":
      return { message: saversCopy.notFound, banner: true };
    default:
      return { message: saversCopy.genericError, banner: true };
  }
}
