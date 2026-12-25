/**
 * The stock lot form (M03) as plain data and pure functions, the same as in the business app. The "Calculated" box uses
 * `calculate` while someone is typing; a saved lot always shows the numbers the server sent.
 */
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { parseCount } from "@/lib/sell-more/format";
import type {
  Lot,
  LotCondition,
  LotDateType,
  LotRequest,
  PublicId,
  SellMoreDoc,
  SiteId,
  SurplusReason,
  UpdateLotRequest,
} from "@/lib/sellMoreTypes";
import type { SaversProduct } from "@/lib/saversTypes";

/** What the form needs to know about the product; from a saved lot or from `/savers/products/:id`. */
export type LotProduct = {
  id: PublicId;
  name: string;
  sku: string | null;
  imageUrl: string | null;
  storage: string | null;
  storageNotes: string | null;
  netWeightKg: number | null;
};

export type LotForm = {
  product: LotProduct | null;
  pallets: string;
  cartonsPerPallet: string;
  unitsPerCarton: string;
  /** Loose cartons and products on top of the full pallets (R-SM-INV-02). */
  cartons: string;
  units: string;
  batchNumber: string;
  foodDateType: LotDateType;
  /** `YYYY-MM-DD`, or empty. */
  foodDate: string;
  condition: LotCondition | null;
  conditionNote: string;
  surplusReason: SurplusReason | "";
  siteId: SiteId | null;
  locationNote: string;
  documents: SellMoreDoc[];
};
export type LotField = "product" | "site" | "packaging" | "batchNumber" | "foodDate" | "condition" | "conditionNote" | "surplusReason";
export type LotErrors = Partial<Record<LotField, string>>;

const text = (n: number | null | undefined) => (n ? String(n) : "");

export function emptyLotForm(siteId: SiteId | null): LotForm {
  return {
    product: null,
    pallets: "",
    cartonsPerPallet: "",
    unitsPerCarton: "",
    cartons: "",
    units: "",
    batchNumber: "",
    foodDateType: "BEST_BEFORE",
    foodDate: "",
    condition: null,
    conditionNote: "",
    surplusReason: "",
    siteId,
    locationNote: "",
    documents: [],
  };
}

/** Choosing a product fills in its packaging, which the lot then keeps for itself (R-SM-INV-01). */
export function withProduct(form: LotForm, p: SaversProduct): LotForm {
  return {
    ...form,
    product: {
      id: p.id,
      name: p.name,
      sku: p.sku,
      imageUrl: p.imageUrl,
      storage: p.storage,
      storageNotes: p.storageNotes,
      netWeightKg: p.netWeightKg,
    },
    unitsPerCarton: text(p.itemsPerCarton),
    cartonsPerPallet: text(p.cartonsPerPallet),
  };
}

/** The saved lot as text fields: 1,000 products at 12 × 40 read as 2 pallets, 3 cartons, 4 products. */
export function lotFormOf(lot: Lot): LotForm {
  const perCarton = lot.unitsPerCarton ?? 0;
  const perPallet = lot.cartonsPerPallet ?? 0;
  const pallets = lot.total.pallets ?? 0;
  const { id, name, sku, imageUrl, storage, storageNotes, netWeightKg } = lot.product;
  return {
    product: { id, name, sku, imageUrl, storage, storageNotes, netWeightKg },
    pallets: text(pallets),
    cartonsPerPallet: text(lot.cartonsPerPallet),
    unitsPerCarton: text(lot.unitsPerCarton),
    cartons: text((lot.total.cartons ?? 0) - pallets * perPallet),
    units: text(lot.total.units - (lot.total.cartons ?? 0) * perCarton),
    batchNumber: lot.batchNumber,
    foodDateType: lot.foodDateType,
    foodDate: lot.foodDate ?? "",
    condition: lot.condition,
    conditionNote: lot.conditionNote ?? "",
    surplusReason: lot.surplusReason,
    siteId: lot.siteId,
    locationNote: lot.locationNote ?? "",
    documents: lot.documents,
  };
}

export type Calculated = { units: number; cartons: number | null; pallets: number | null; weightKg: number | null };

/** The same arithmetic as svforb `packaging.ts`, for the box that moves while typing. Null while it can't be known. */
export function calculate(form: LotForm): Calculated | null {
  const perCarton = parseCount(form.unitsPerCarton) || null;
  const perPallet = parseCount(form.cartonsPerPallet) || null;
  const pallets = parseCount(form.pallets) ?? 0;
  const cartons = parseCount(form.cartons) ?? 0;
  const loose = parseCount(form.units) ?? 0;
  if ((cartons > 0 && !perCarton) || (pallets > 0 && !(perCarton && perPallet))) return null;
  const units = pallets * (perPallet ?? 0) * (perCarton ?? 0) + cartons * (perCarton ?? 0) + loose;
  if (units < 1) return null;
  const net = form.product?.netWeightKg ?? null;
  const allCartons = perCarton ? Math.floor(units / perCarton) : null;
  return {
    units,
    cartons: allCartons,
    pallets: allCartons !== null && perPallet ? Math.floor(allCartons / perPallet) : null,
    // To the gram: 3 × 0.1 kg is 0.3 kg.
    weightKg: net === null ? null : Math.round(units * net * 1000) / 1000,
  };
}

export function validateLot(form: LotForm): LotErrors {
  const errors: LotErrors = {};
  const c = sellMoreCopy.lot;
  const { required } = sellMoreCopy;
  if (!form.product) errors.product = c.productNeeded;
  if (form.siteId === null) errors.site = required;
  const typed = [form.pallets, form.cartons, form.units].some((t) => (parseCount(t) ?? 0) > 0);
  if (!typed) errors.packaging = c.howMuch;
  else if (!calculate(form)) errors.packaging = sellMoreCopy.errors.SELL_MORE_PACKAGING_REQUIRED;
  if (!form.batchNumber.trim()) errors.batchNumber = c.batchNeeded;
  if (form.foodDateType !== "NOT_APPLICABLE" && !form.foodDate) errors.foodDate = c.dateNeeded;
  if (!form.condition) errors.condition = required;
  // R-SM-INV-04: without a date, buyers need a few words about the condition.
  if (form.foodDateType === "NOT_APPLICABLE" && form.conditionNote.trim().length < 3) errors.conditionNote = c.noteNeeded;
  if (!form.surplusReason) errors.surplusReason = c.chooseReason;
  return errors;
}

const words = (t: string) => t.trim() || null;

function quantityBody(form: LotForm) {
  return {
    pallets: parseCount(form.pallets) ?? 0,
    cartons: parseCount(form.cartons) ?? 0,
    units: parseCount(form.units) ?? 0,
    unitsPerCarton: parseCount(form.unitsPerCarton) || null,
    cartonsPerPallet: parseCount(form.cartonsPerPallet) || null,
  };
}

/** Null while something required is missing (`validateLot` says what). */
export function lotRequest(form: LotForm): LotRequest | null {
  if (!form.product || form.siteId === null || !form.condition || !form.surplusReason) return null;
  return {
    productId: form.product.id,
    siteId: form.siteId,
    ...quantityBody(form),
    batchNumber: form.batchNumber.trim(),
    foodDateType: form.foodDateType,
    foodDate: form.foodDateType === "NOT_APPLICABLE" ? null : form.foodDate,
    condition: form.condition,
    conditionNote: words(form.conditionNote),
    surplusReason: form.surplusReason,
    locationNote: words(form.locationNote),
    documentIds: form.documents.map((d) => d.id),
  };
}

/** Only what changed, so saving a note never fails because the stock is already listed. */
export function lotChanges(form: LotForm, lot: Lot): UpdateLotRequest | null {
  const next = lotRequest(form);
  if (!next) return null;
  const before = lotFormOf(lot);
  const same = (key: keyof LotForm) => JSON.stringify(before[key]) === JSON.stringify(form[key]);
  const body: UpdateLotRequest = { version: lot.version };
  if (!(["pallets", "cartons", "units", "unitsPerCarton", "cartonsPerPallet"] as const).every(same)) {
    Object.assign(body, quantityBody(form));
  }
  if (!same("batchNumber")) body.batchNumber = next.batchNumber;
  if (!same("foodDateType") || !same("foodDate")) {
    body.foodDateType = next.foodDateType;
    body.foodDate = next.foodDate;
  }
  if (!same("condition")) body.condition = next.condition;
  if (!same("conditionNote")) body.conditionNote = next.conditionNote;
  if (!same("surplusReason")) body.surplusReason = next.surplusReason;
  if (!same("locationNote")) body.locationNote = next.locationNote;
  if (!same("documents")) body.documentIds = next.documentIds;
  return body;
}
