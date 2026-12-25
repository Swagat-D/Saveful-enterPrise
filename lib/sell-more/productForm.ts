/** The product form of Sell More, on the shared `/savers/products` routes (Savers CONTRACT B.2). */
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { parseCount } from "@/lib/sell-more/format";
import type { CreateProductRequest, FoodType, SaversProduct, SiteId, StorageKind, UpdateProductRequest } from "@/lib/saversTypes";

export type ProductForm = {
  name: string;
  sku: string;
  description: string;
  categoryKey: string;
  foodType: string;
  storage: string;
  storageNotes: string;
  allergens: string[];
  allergensNone: boolean;
  /** Kilograms as typed, "0.5". */
  weight: string;
  perCarton: string;
  perPallet: string;
  imageUrl: string | null;
  /** Shared with every site (head office). Only for a new product. */
  allSites: boolean;
};
export type ProductField = "name" | "description" | "categoryKey" | "foodType" | "storage" | "allergens" | "weight" | "perCarton" | "perPallet";
export type ProductErrors = Partial<Record<ProductField, string>>;

export const emptyProductForm = (): ProductForm => ({
  name: "",
  sku: "",
  description: "",
  categoryKey: "",
  foodType: "",
  storage: "",
  storageNotes: "",
  allergens: [],
  allergensNone: false,
  weight: "",
  perCarton: "",
  perPallet: "",
  imageUrl: null,
  allSites: false,
});

export function productFormOf(p: SaversProduct): ProductForm {
  const text = (n: number | null) => (n === null ? "" : String(n));
  return {
    name: p.name,
    sku: p.sku ?? "",
    description: p.description,
    categoryKey: p.categoryKey,
    foodType: p.foodType,
    storage: p.storage,
    storageNotes: p.storageNotes ?? "",
    allergens: p.allergens,
    allergensNone: p.allergens.length === 0,
    weight: text(p.netWeightKg),
    perCarton: text(p.itemsPerCarton),
    perPallet: text(p.cartonsPerPallet),
    imageUrl: p.imageUrl,
    allSites: p.scope === "ORG",
  };
}

/** "0.5" or "0,5" → 0.5; null when empty; "invalid" outside 0.001–10,000 kg or with more than 3 decimals. */
export function parseWeight(text: string): number | null | "invalid" {
  const t = text.trim().replace(",", ".");
  if (!t) return null;
  if (!/^\d{1,5}(\.\d{1,3})?$/.test(t)) return "invalid";
  const kg = Number(t);
  return kg >= 0.001 && kg <= 10_000 ? kg : "invalid";
}

function parsePack(text: string): number | null | "invalid" {
  if (!text.trim()) return null;
  return parseCount(text) || "invalid";
}

export function validateProduct(form: ProductForm): ProductErrors {
  const c = sellMoreCopy.product;
  const { required } = sellMoreCopy;
  const errors: ProductErrors = {};
  if (!form.name.trim()) errors.name = required;
  if (!form.description.trim()) errors.description = required;
  if (!form.categoryKey) errors.categoryKey = required;
  if (!form.foodType) errors.foodType = required;
  if (!form.storage) errors.storage = required;
  if (form.allergens.length === 0 && !form.allergensNone) errors.allergens = c.allergensRequired;
  if (parseWeight(form.weight) === "invalid") errors.weight = c.weightInvalid;
  const carton = parsePack(form.perCarton);
  const pallet = parsePack(form.perPallet);
  if (carton === "invalid") errors.perCarton = c.packInvalid;
  if (pallet === "invalid") errors.perPallet = c.packInvalid;
  else if (pallet !== null && carton === null) errors.perCarton = c.packNeedsCarton;
  return errors;
}

const numberOf = (value: number | null | "invalid") => (value === "invalid" ? null : value);

function fields(form: ProductForm) {
  return {
    name: form.name.trim(),
    description: form.description.trim(),
    categoryKey: form.categoryKey,
    foodType: form.foodType as FoodType,
    storage: form.storage as StorageKind,
    imageUrl: form.imageUrl,
    allergens: form.allergens,
    storageNotes: form.storageNotes.trim() || null,
    netWeightKg: numberOf(parseWeight(form.weight)),
    itemsPerCarton: numberOf(parsePack(form.perCarton)),
    cartonsPerPallet: numberOf(parsePack(form.perPallet)),
    sku: form.sku.trim() || null,
  };
}

/** Only after `validateProduct` found nothing. */
export function createProductBody(form: ProductForm, siteId: SiteId): CreateProductRequest {
  return { kind: "ITEM", ...(form.allSites ? { scope: "ORG" as const } : { scope: "SITE" as const, siteId }), ...fields(form) };
}

/** Only what changed. */
export function updateProductBody(form: ProductForm, saved: SaversProduct): UpdateProductRequest {
  const before: Record<string, unknown> = fields(productFormOf(saved));
  const changed = Object.entries(fields(form)).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(before[key]));
  return Object.fromEntries(changed) as UpdateProductRequest;
}
