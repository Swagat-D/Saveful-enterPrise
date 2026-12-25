/**
 * The listing steps (M04–M06) as plain data and pure functions, the same as in the business app: what the server sent →
 * a form → a PATCH body. Money is never worked out here: "You keep about" and the saving come from the server's answer.
 */
import { parseMoneyInput } from "@/lib/savers/listingForm";
import { minorToInput } from "@/lib/savers/modules";
import { shiftLocalDate } from "@/lib/saversFormat";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { dateInputValue, FORMAT_ORDER, formatCount, numberText, parseCount, weightText } from "@/lib/sell-more/format";
import type {
  BuyerCan,
  ComparisonType,
  Day,
  DeliveryMethod,
  FormatKey,
  FreightPaidBy,
  Lot,
  PatchListingRequest,
  Quantity,
  ResaleLimit,
  SellerListing,
} from "@/lib/sellMoreTypes";

const C = sellMoreCopy.listing;

export type StepNumber = 1 | 2 | 3 | 4;
/** The step a draft was left at. */
export function stepOf(listing: Pick<SellerListing, "step">): StepNumber {
  const step = Number(listing.step);
  return step === 2 || step === 3 || step === 4 ? step : 1;
}

// ─── Step 1: stock (M04) ───────────────────────────────────────────────────────────────────────────

/** Units the quantity can be typed in. "Whole lot" is a way to sell, not a way to count. */
export type StockUnit = Exclude<FormatKey, "WHOLE_LOT">;
type Packaging = Pick<Lot, "unitsPerCarton" | "cartonsPerPallet">;

export function unitsPer(unit: StockUnit, p: Packaging): number | null {
  if (unit === "UNIT") return 1;
  if (!p.unitsPerCarton) return null;
  if (unit === "CARTON") return p.unitsPerCarton;
  return p.cartonsPerPallet ? p.unitsPerCarton * p.cartonsPerPallet : null;
}

/** Largest first; only the ones that fit into what is there. */
export function stockUnits(p: Packaging, availableUnits: number): StockUnit[] {
  return (["PALLET", "CARTON", "UNIT"] as const).filter((unit) => {
    const per = unitsPer(unit, p);
    return per !== null && (unit === "UNIT" || per <= availableUnits);
  });
}

/** 9,600 products → 20 pallets; 4 cartons over → everything in cartons. */
export function splitUnits(units: number, p: Packaging): { unit: StockUnit; amount: number } {
  for (const unit of stockUnits(p, units)) {
    const per = unitsPer(unit, p);
    if (per && units % per === 0) return { unit, amount: units / per };
  }
  return { unit: "UNIT", amount: units };
}

/** "= 800 cartons · 9,600 kg" while typing. */
export function stockSum(amount: number, unit: StockUnit, lot: Packaging & Pick<Lot, "product">): string {
  const per = unitsPer(unit, lot);
  if (!per) return "";
  const units = amount * per;
  const each = lot.product.netWeightKg;
  const parts = [
    unit === "PALLET" && lot.cartonsPerPallet ? formatCount("CARTON", amount * lot.cartonsPerPallet) : "",
    unit === "CARTON" ? formatCount("UNIT", units) : "",
    // Grams first, so 3 × 0.1 kg is 0.3 kg.
    each ? weightText(Math.round(units * Math.round(each * 1000)) / 1000) : "",
  ].filter(Boolean);
  return parts.length ? `= ${parts.join(" · ")}` : "";
}

export function validateQuantity(text: string, unit: StockUnit, p: Packaging, most: Quantity): string | null {
  const amount = parseCount(text);
  if (!amount) return C.quantityNeeded;
  return amount * (unitsPer(unit, p) ?? 1) > most.units ? C.onlyToList(most.label) : null;
}

// ─── Step 2: how to sell (M05) ─────────────────────────────────────────────────────────────────────

/** Prices are kept as typed, so "12." is never changed under someone's fingers. */
export type FormatForm = { on: boolean; price: string; min: string; multiple: string };
export type PricingForm = {
  formats: Partial<Record<FormatKey, FormatForm>>;
  buyersCan: BuyerCan[];
  minimumOrder: string;
  saving: { on: boolean; type: ComparisonType; format: FormatKey; price: string; genuine: boolean };
};
type Slot = "price" | "min" | "multiple";
export type PricingErrors = Partial<
  Record<`${Slot}:${FormatKey}` | "formats" | "buyersCan" | "minimumOrder" | "comparison" | "genuine", string>
>;
/** The error key of one field on a format card. */
export const slot = (field: Slot, format: FormatKey): `${Slot}:${FormatKey}` => `${field}:${format}`;

/** "Multiples of" is for cartons and single products only (R-SM-LST-04). */
export const hasMultiples = (format: FormatKey) => format === "CARTON" || format === "UNIT";
/** Every way this lot can be sold, in the design's order. */
export const formatsOf = (listing: Pick<SellerListing, "formats">): FormatKey[] =>
  FORMAT_ORDER.filter((key) => listing.formats.some((item) => item.format === key));

const price = (text: string) => parseMoneyInput(text) || null;

export function pricingFormOf(l: SellerListing): PricingForm {
  const draft = l.status === "DRAFT";
  const untouched = draft && l.formats.every((f) => !f.enabled && !f.priceMinor);
  const keys = formatsOf(l);
  const formats: PricingForm["formats"] = {};
  keys.forEach((key, index) => {
    const f = l.formats.find((item) => item.format === key);
    formats[key] = {
      // A new draft opens with the first card, so the page never starts with everything shut.
      on: untouched ? index === 0 : Boolean(f?.enabled),
      price: minorToInput(f?.priceMinor || null),
      min: String(f?.minQuantity ?? 1),
      multiple: f?.multipleOf && f.multipleOf > 1 ? String(f.multipleOf) : "",
    };
  });
  const c = l.comparison;
  return {
    formats,
    buyersCan: draft && l.buyersCan.length === 0 ? ["BUY_NOW", "OFFER", "QUESTION"] : l.buyersCan,
    minimumOrder: minorToInput(l.minimumOrderMinor ?? l.platformMinimumMinor ?? null),
    saving: {
      on: c !== null,
      type: c?.type ?? "NORMAL_WHOLESALE",
      format: c?.format ?? keys[0] ?? "CARTON",
      price: minorToInput(c?.priceMinor ?? null),
      genuine: c?.genuineConfirmed ?? false,
    },
  };
}

const formatEntries = (form: PricingForm) =>
  FORMAT_ORDER.flatMap((key) => {
    const value = form.formats[key];
    return value ? [[key, value] as const] : [];
  });

export function validatePricing(form: PricingForm, platformMinimum: number, minimumText: string): PricingErrors {
  const errors: PricingErrors = {};
  const on = formatEntries(form).filter(([, value]) => value.on);
  if (on.length === 0) errors.formats = C.oneFormat;
  for (const [key, value] of on) {
    if (!price(value.price)) errors[slot("price", key)] = C.priceNeeded;
    if (key !== "WHOLE_LOT" && !parseCount(value.min)) errors[slot("min", key)] = C.wholeNumber;
    if (hasMultiples(key) && value.multiple.trim() && !parseCount(value.multiple)) errors[slot("multiple", key)] = C.wholeNumber;
  }
  if (!form.buyersCan.includes("BUY_NOW") && !form.buyersCan.includes("OFFER")) errors.buyersCan = C.buyersCanNeeded;
  const minimum = parseMoneyInput(form.minimumOrder);
  if (minimum === null || minimum < platformMinimum) errors.minimumOrder = platformMinimum > 0 ? C.minimumLow(minimumText) : C.priceNeeded;
  if (form.saving.on) {
    if (!price(form.saving.price)) errors.comparison = C.comparisonNeeded;
    if (!form.saving.genuine) errors.genuine = C.genuineNeeded;
  }
  return errors;
}

export function pricingBody(form: PricingForm): Omit<PatchListingRequest, "version"> {
  const s = form.saving;
  const compared = s.on ? price(s.price) : null;
  const minimum = parseMoneyInput(form.minimumOrder);
  return {
    formats: formatEntries(form).map(([format, value]) => {
      const amount = price(value.price);
      const multiple = parseCount(value.multiple) ?? 0;
      return {
        format,
        enabled: value.on,
        ...(amount ? { priceMinor: amount } : {}),
        ...(format === "WHOLE_LOT" ? {} : { minQuantity: parseCount(value.min) || 1 }),
        ...(hasMultiples(format) ? { multipleOf: multiple > 1 ? multiple : null } : {}),
      };
    }),
    buyersCan: form.buyersCan,
    ...(minimum === null ? {} : { minimumOrderMinor: minimum }),
    comparison: compared ? { type: s.type, format: s.format, priceMinor: compared, genuineConfirmed: s.genuine } : null,
  };
}

// ─── Step 3: availability and delivery (M06) ───────────────────────────────────────────────────────

export type DeliveryForm = {
  from: string;
  until: string;
  days: Day[];
  /** "HH:mm" */
  opens: string;
  closes: string;
  methods: DeliveryMethod[];
  freightPaidBy: FreightPaidBy | null;
  notes: string;
  /** False = everywhere in the market. */
  someStates: boolean;
  states: string[];
  hideName: boolean;
  limits: ResaleLimit[];
};
export type DeliveryErrors = Partial<Record<"from" | "until" | "times" | "methods" | "freightPaidBy" | "states" | "notes", string>>;

export const MAX_DAYS = 180;

export const deliveryFormOf = (l: SellerListing): DeliveryForm => ({
  from: dateInputValue(l.availableFrom, l.siteTimezone),
  until: dateInputValue(l.availableUntil, l.siteTimezone),
  days: l.pickupTimes?.days ?? [],
  opens: l.pickupTimes?.from ?? "",
  closes: l.pickupTimes?.to ?? "",
  methods: l.deliveryMethods,
  freightPaidBy: l.freightPaidBy,
  notes: l.loadingNotes ?? "",
  someStates: l.buyerStates.length > 0,
  states: l.buyerStates,
  hideName: l.hideSellerName,
  limits: l.resaleLimits,
});

export function timesProblem(form: Pick<DeliveryForm, "days" | "opens" | "closes">): string | null {
  if (form.days.length === 0 && !form.opens && !form.closes) return C.timesNeeded;
  if (form.days.length === 0) return C.daysNeeded;
  if (!form.opens || !form.closes) return C.timesNeeded;
  return form.opens < form.closes ? null : C.timesOrder;
}

export function validateDelivery(form: DeliveryForm, lot: Pick<Lot, "foodDate" | "foodDateType">, today: string): DeliveryErrors {
  const errors: DeliveryErrors = {};
  if (!form.from) errors.from = C.dateNeeded;
  if (!form.until) errors.until = C.dateNeeded;
  else if (form.from && form.until < form.from) errors.until = C.untilBeforeFrom;
  else if (form.until < today) errors.until = C.untilPast;
  else if (form.until > shiftLocalDate(form.from > today ? form.from : today, MAX_DAYS)) errors.until = C.tooLong(MAX_DAYS);
  else if (lot.foodDateType !== "NOT_APPLICABLE" && lot.foodDate && form.until >= lot.foodDate) {
    errors.until = C.foodDateFirst(lot.foodDateType === "USE_BY" ? "use-by" : "best-before");
  }
  const times = timesProblem(form);
  if (times) errors.times = times;
  if (form.methods.length === 0) errors.methods = C.methodNeeded;
  if (!form.freightPaidBy) errors.freightPaidBy = sellMoreCopy.required;
  if (form.someStates && form.states.length === 0) errors.states = C.statesNeeded;
  return errors;
}

/** Leaves out what isn't filled in yet, so a half-finished draft can be saved too. */
export const deliveryBody = (form: DeliveryForm): Omit<PatchListingRequest, "version"> => ({
  ...(form.from ? { availableFrom: form.from } : {}),
  ...(form.until ? { availableUntil: form.until } : {}),
  ...(timesProblem(form) ? {} : { pickupTimes: { days: form.days, from: form.opens, to: form.closes } }),
  deliveryMethods: form.methods,
  ...(form.freightPaidBy ? { freightPaidBy: form.freightPaidBy } : {}),
  loadingNotes: form.notes.trim() || null,
  buyerStates: form.someStates ? form.states : [],
  hideSellerName: form.hideName,
  resaleLimits: form.limits,
});

/** "12 products", "40 cartons": the grey text on a format card. */
export function formatHolds(format: FormatKey, p: Packaging): string {
  if (format === "CARTON" && p.unitsPerCarton) return `${numberText(p.unitsPerCarton)} ${p.unitsPerCarton === 1 ? "product" : "products"}`;
  if (format === "PALLET" && p.cartonsPerPallet) return `${numberText(p.cartonsPerPallet)} ${p.cartonsPerPallet === 1 ? "carton" : "cartons"}`;
  return "";
}

/** The step where a failed check of M07 is fixed. */
export const CHECK_STEP: Record<string, StepNumber> = { QUANTITY: 1, PRICES: 2, DATES: 3, DELIVERY: 3 };
