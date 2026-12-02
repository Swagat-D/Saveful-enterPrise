/* eslint-disable @next/next/no-img-element */
import type { FoodSource } from "@/lib/mfc/types";

/** The listing screens' own icon keys (the app's FoodIconKey). */
export type FoodIconKey =
  | "preparedMeals" | "bread" | "bakedGoods" | "fruitVeg" | "meat" | "dairy"
  | "sandwiches" | "salads" | "snacks" | "drinks" | "seafood" | "defaultMeal";

export type MfcArtKey =
  | "sourceOverproduction"
  | "sourceSpoilage"
  | "sourcePreparation"
  | "sourcePlateScraps"
  | "meal"
  | "produce"
  | "meat"
  | "chicken"
  | "beef"
  | "lamb"
  | "pork"
  | "bakery"
  | "bread"
  | "bakedGoods"
  | "salads"
  | "snacks"
  | "drinks"
  | "dairy"
  | "seafood"
  | "fish"
  | "shellfish"
  | "pantry"
  | "other"
  | "peels"
  | "bones"
  | "shells"
  | "coffee"
  /** "Other" inside Meat & poultry / Seafood, and Preparation"s "Preparation mistake": each has its own photo. */
  | "meatOther"
  | "seafoodOther"
  | "prepMistake";

// ─── Resolving a row to its picture ──────────────────────────────────────────

export const SOURCE_ART: Record<FoodSource, MfcArtKey> = {
  OVERPRODUCTION: "sourceOverproduction",
  SPOILAGE: "sourceSpoilage",
  PREPARATION: "sourcePreparation",
  PLATE_SCRAPS: "sourcePlateScraps",
};

/** Taxonomy category keys from GET /mfc/taxonomy. Keys are stable; labels are not. */
const CATEGORY_ART: Record<string, MfcArtKey> = {
  meat_poultry: "meat",
  seafood: "seafood",
  fruit_veg: "produce",
  dairy: "dairy",
  bread: "bread",
  baked_goods: "bakedGoods",
  bread_bakery: "bakedGoods",
  bakery: "bakery",
  salads: "salads",
  snacks: "snacks",
  drinks: "drinks",
  prepared_meals: "meal",
  pantry: "pantry",
  other: "other",
  peels_trimmings: "peels",
  meat_offcuts: "bones",
  bones: "bones",
  shells: "shells",
  coffee_grounds: "coffee",
  preparation_mistake: "prepMistake",
  plate_scraps: "sourcePlateScraps",
  mixed_plate_scraps: "sourcePlateScraps",
};

const SUBTYPE_ART: Record<string, MfcArtKey> = {
  chicken: "chicken",
  beef: "beef",
  lamb: "lamb",
  pork: "pork",
  fish: "fish",
  shellfish: "shellfish",
};

/** Listing icon keys the server sends, and the app"s own listing keys. */
const ICON_KEY_ART: Record<string, MfcArtKey> = {
  meat: "meat",
  chicken: "chicken",
  beef: "beef",
  lamb: "lamb",
  pork: "pork",
  fish: "fish",
  shellfish: "shellfish",
  produce: "produce",
  dairy: "dairy",
  bakery: "bakery",
  meal: "meal",
  coffee: "coffee",
  other: "other",
  preparedMeals: "meal",
  fruitVeg: "produce",
  bread: "bread",
  bakedGoods: "bakedGoods",
  salads: "salads",
  snacks: "snacks",
  drinks: "drinks",
  seafood: "seafood",
  defaultMeal: "meal",
};

export function resolveMfcArt(row: {
  category?: string | null;
  subtype?: string | null;
  iconKey?: string | null;
}): MfcArtKey {
  if (row.subtype && SUBTYPE_ART[row.subtype]) return SUBTYPE_ART[row.subtype];
  // "Other" is a subtype of more than one group: the group decides which photo it gets.
  if (row.subtype === "other" && row.category === "meat_poultry") return "meatOther";
  if (row.subtype === "other" && row.category === "seafood") return "seafoodOther";
  if (row.category && CATEGORY_ART[row.category]) return CATEGORY_ART[row.category];
  if (row.iconKey && ICON_KEY_ART[row.iconKey]) return ICON_KEY_ART[row.iconKey];
  return "other";
}

/** The closest of the listing screens" own icons, for carried-forward rows on the existing listing form. */
export function toListingIconKey(iconKey: string | null | undefined, category?: string | null): FoodIconKey {
  switch (resolveMfcArt({ iconKey, category })) {
    case "meat":
    case "chicken":
    case "beef":
    case "lamb":
    case "pork":
    case "bones":
    case "meatOther":
      return "meat";
    case "produce":
    case "peels":
      return "fruitVeg";
    case "dairy":
      return "dairy";
    case "bakery":
      return "bread";
    case "meal":
      return "preparedMeals";
    default:
      return "defaultMeal";
  }
}

const PHOTOS: Partial<Record<MfcArtKey, string>> = {
  sourceOverproduction: "/mfc/mfc-source-overproduction.png",
  sourceSpoilage: "/mfc/mfc-source-spoilage.png",
  sourcePreparation: "/mfc/mfc-source-preparation.png",
  sourcePlateScraps: "/mfc/mfc-source-plate-scraps.png",
  meat: "/mfc/mfc-meat-poultry.png",
  chicken: "/mfc/mfc-chicken.png",
  beef: "/mfc/mfc-beef.png",
  lamb: "/mfc/mfc-lamb.png",
  pork: "/mfc/mfc-pork.png",
  meatOther: "/mfc/mfc-meat-other.png",
  seafood: "/mfc/mfc-seafood.png",
  fish: "/mfc/mfc-fish.png",
  shellfish: "/mfc/mfc-shellfish.png",
  seafoodOther: "/mfc/mfc-seafood-other.png",
  peels: "/mfc/mfc-prep-peels.png",
  bones: "/mfc/mfc-prep-offcuts.png",
  shells: "/mfc/mfc-prep-shells.png",
  coffee: "/mfc/mfc-prep-coffee.png",
  prepMistake: "/mfc/mfc-prep-mistake.png",
  produce: "/mfc/fruit_veg_icon.png",
  dairy: "/mfc/milk_icon.png",
  bakery: "/mfc/bread_icon.png",
  bread: "/mfc/bread_icon.png",
  bakedGoods: "/mfc/baked_goods_icon.png",
  salads: "/mfc/salad.png",
  snacks: "/mfc/snacks_icon.png",
  drinks: "/mfc/drinks_icon.png",
  meal: "/mfc/meal_icon.png",
};

export function mfcArtSrc(art: MfcArtKey): string | null {
  return PHOTOS[art] ?? null;
}

/**
 * A food picture on a white rounded tile. `size` is the width in px;
 * `aspect` is width / height.
 */
export function MfcArt({
  art,
  size = 40,
  aspect = 1,
  radius = 8,
  tile = true,
  className,
  label,
}: {
  art: MfcArtKey;
  size?: number;
  aspect?: number;
  radius?: number;
  tile?: boolean;
  className?: string;
  label?: string;
}) {
  const width = size;
  const height = width / aspect;
  const drawn = Math.min(width, height) * (tile ? 0.92 : 1);
  const photo = PHOTOS[art];
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden ${tile ? "bg-white" : ""} ${className ?? ""}`}
      style={{ width, height, borderRadius: radius }}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {photo ? (
        <img src={photo} alt="" style={{ width: drawn, height: drawn, objectFit: "contain" }} />
      ) : (
        <svg width={drawn} height={drawn} viewBox="0 0 64 64">
          {art === "pantry" ? <Pantry /> : <Other />}
        </svg>
      )}
    </span>
  );
}

function Shadow({ cx = 32, cy = 56, rx = 24, ry = 4 }: { cx?: number; cy?: number; rx?: number; ry?: number }) {
  return <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#000" opacity={0.08} />;
}

function Parsley({ x, y, s = 1, rotate = 0 }: { x: number; y: number; s?: number; rotate?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${s})`}>
      <path d="M0 0 C-3 -2 -3 -6 0 -6 C1 -9 5 -9 5 -5 C9 -5 9 -1 5 0 C5 3 1 3 0 0 Z" fill="#3E8E3A" />
      <path d="M0 0 C1 -2 2 -4 4 -5" stroke="#2D6B2A" strokeWidth={0.8} fill="none" />
    </g>
  );
}

function Penne({ x, y, r = 0, c = "#F2B54A" }: { x: number; y: number; r?: number; c?: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r})`}>
      <path d="M-5 -1.8 L4 -2.6 L5 1.8 L-4 2.6 Z" fill={c} />
      <path d="M-3 -2 L-2 2.4 M0 -2.3 L1 2.2 M3 -2.5 L3.8 2" stroke="#D99530" strokeWidth={0.6} />
      <ellipse cx={4.5} cy={-0.4} rx={0.9} ry={2.2} fill="#C9832A" />
    </g>
  );
}

function Pantry() {
  return (
    <g>
      <Shadow cy={57} rx={28} ry={3} />
      <rect x={4} y={24} width={18} height={32} rx={2} fill="#B9C0C7" />
      <rect x={4} y={30} width={18} height={18} fill="#D8423A" />
      <rect x={4} y={36} width={18} height={4} fill="#F4F0E6" />
      <ellipse cx={13} cy={24} rx={9} ry={2.2} fill="#DDE2E6" />
      <rect x={22} y={18} width={18} height={38} rx={3} fill="#C98B4A" opacity={0.92} />
      <rect x={22} y={14} width={18} height={6} rx={1.5} fill="#7A4A2D" />
      <path d="M25 26 L25 52" stroke="#FFFFFF" strokeWidth={2} opacity={0.4} strokeLinecap="round" />
      <rect x={40} y={20} width={20} height={36} rx={3} fill="#F7D57E" opacity={0.95} />
      <rect x={40} y={16} width={20} height={6} rx={1.5} fill="#D8423A" />
      <Penne x={46} y={30} r={60} />
      <Penne x={54} y={36} r={-50} />
      <Penne x={47} y={44} r={30} />
      <Penne x={54} y={50} r={-20} />
    </g>
  );
}

function Other() {
  return (
    <g>
      <Shadow cy={56} rx={22} ry={3.5} />
      <path d="M8 30 L56 30 Q54 50 32 52 Q10 50 8 30 Z" fill="#E4E6EA" />
      <ellipse cx={32} cy={30} rx={24} ry={7} fill="#F2F3F5" />
      <path d="M11 30 Q20 19 32 20 Q46 19 53 30 Q32 35 11 30 Z" fill="#D9B47A" />
      <circle cx={18} cy={26} r={2.6} fill="#5AA34B" />
      <circle cx={24} cy={23} r={2.2} fill="#F07B22" />
      <circle cx={31} cy={26} r={2.4} fill="#D2402F" />
      <circle cx={38} cy={22} r={2.2} fill="#5AA34B" />
      <circle cx={44} cy={26} r={2.4} fill="#F6C543" />
      <circle cx={36} cy={28} r={1.8} fill="#F07B22" />
      <circle cx={27} cy={29} r={1.6} fill="#5AA34B" />
      <Parsley x={40} y={21} s={0.9} rotate={20} />
    </g>
  );
}
