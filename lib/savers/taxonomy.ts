/** Taxonomy display helpers (CONTRACT B.2 `GET /savers/taxonomy`), as the Saveful-Business app shows them. */
import type { CategoryKey, SaversTaxonomy } from "@/lib/saversTypes";

/** Design text (B05A / B05C). */
export const FOOD_TYPE_LABELS: Record<string, string> = {
  READY_TO_EAT: "Ready to eat",
  INGREDIENT: "Ingredients",
  MIXED: "Mixed contents",
};

/** Design text (B06 "Food date" chips). */
export const FOOD_DATE_LABELS: Record<string, string> = {
  USE_BY: "Use-by",
  BEST_BEFORE: "Best-before",
  NOT_APPLICABLE: "Not applicable",
};

/** The product's own photo, else the category's standard image (S14b), else null. */
export function productImageUrl(
  imageUrl: string | null | undefined,
  categoryKey: CategoryKey | null | undefined,
  taxonomy: SaversTaxonomy | null,
): string | null {
  if (imageUrl) return imageUrl;
  if (!categoryKey) return null;
  return taxonomy?.standardImages.find((image) => image.categoryKey === categoryKey)?.url ?? null;
}

export function categoryLabel(categoryKey: CategoryKey | null | undefined, taxonomy: SaversTaxonomy | null): string {
  if (!categoryKey) return "";
  return taxonomy?.categories.find((category) => category.key === categoryKey)?.label ?? categoryKey;
}

/** Taxonomy enum keys have no labels in CONTRACT (`CHILLED`, `READY_TO_EAT`): show them as words. */
export function enumLabel(key: string): string {
  const words = key.toLowerCase().split("_").filter(Boolean);
  if (words.length === 0) return key;
  return [words[0][0].toUpperCase() + words[0].slice(1), ...words.slice(1)].join(" ");
}

export function foodTypeLabel(key: string) {
  return FOOD_TYPE_LABELS[key] ?? enumLabel(key);
}

export function allergenLabel(key: string, taxonomy: SaversTaxonomy | null) {
  return taxonomy?.allergens.find((allergen) => allergen.key === key)?.label ?? enumLabel(key);
}
