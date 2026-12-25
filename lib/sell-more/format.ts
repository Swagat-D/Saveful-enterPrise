/**
 * Sell More display helpers: API values as text. No money, stock or date rules are worked out here.
 */
import { enumLabel } from "@/lib/savers/taxonomy";
import { formatInZone, formatLocalDate, formatLocalTimeRange, formatMoney, formatMoneyShort, localDateInZone, shiftLocalDate } from "@/lib/saversFormat";
import type {
  Day,
  DeliveryMethod,
  FormatKey,
  FreightPaidBy,
  LotCondition,
  LotDateType,
  Party,
  PickupTimes,
  RecordOutcome,
  ResaleLimit,
  SurplusReason,
} from "@/lib/sellMoreTypes";

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const numberFormat = new Intl.NumberFormat("en-AU");
const weightFormat = new Intl.NumberFormat("en-AU", { maximumFractionDigits: 1 });

/** The browser's time zone, for times the API sends without a site time zone. */
export function browserZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "Australia/Melbourne";
}

/** "10 Jan" or "10 Jan 2027", from a date or an instant. */
export function dayText(value: string | null | undefined, options: { year?: boolean; zone?: string } = {}): string {
  if (!value) return "–";
  if (YMD.test(value)) return formatLocalDate(value, options.year ?? false);
  try {
    return formatInZone(value, options.zone ?? browserZone(), options.year ? "dateYear" : "date");
  } catch {
    return "–";
  }
}

/** "10 Jan 3:40 pm". */
export function momentText(value: string | null | undefined, zone?: string): string {
  if (!value) return "–";
  if (YMD.test(value)) return formatLocalDate(value, true);
  try {
    return formatInZone(value, zone ?? browserZone(), "dateTime");
  } catch {
    return "–";
  }
}

/** "3:40 pm tomorrow", "3:40 pm today" or "3:40 pm on 19 Dec" (M14). */
export function untilText(value: string | null | undefined, zone?: string): string {
  if (!value) return "–";
  const tz = zone ?? browserZone();
  try {
    const day = formatInZone(value, tz, "isoDate");
    const today = localDateInZone(new Date(), tz);
    const time = formatInZone(value, tz, "time");
    if (day === today) return `${time} today`;
    if (day === shiftLocalDate(today, 1)) return `${time} tomorrow`;
    return `${time} on ${formatInZone(value, tz, "date")}`;
  } catch {
    return "–";
  }
}

/** The local "YYYY-MM-DD" of a date or an instant, for a date input. */
export function dateInputValue(value: string | null | undefined, zone?: string): string {
  if (!value) return "";
  if (YMD.test(value)) return value;
  try {
    return formatInZone(value, zone ?? browserZone(), "isoDate");
  } catch {
    return "";
  }
}

/** "18 h left", then "35 min left" (DESIGN §5: never a bare date for something urgent). */
export function timeLeftText(seconds: number): string {
  if (seconds <= 0) return "Time’s up";
  if (seconds < 3600) return `${Math.max(1, Math.floor(seconds / 60))} min left`;
  if (seconds < 48 * 3600) return `${Math.floor(seconds / 3600)} h left`;
  return `${Math.floor(seconds / 86400)} days left`;
}

export const numberText = (value: number) => numberFormat.format(value);
export const weightText = (kg: number) => `${weightFormat.format(kg)} kg`;
/** "61.4 t" and "0.4 t" (D11); small amounts stay in kilograms. */
export const bigWeightText = (kg: number) => (kg >= 100 ? `${weightFormat.format(kg / 1000)} t` : weightText(kg));

/** A price as the designs write it: "$12.00", "$9.60", but "$440" and "$6,400". */
export const priceText = (minor: number, currency: string) =>
  minor >= 10000 ? formatMoneyShort(minor, currency) : formatMoney(minor, currency);

/** "1,000" or "1000" → 1000; null for anything that isn't a whole number. */
export function parseCount(text: string): number | null {
  const t = text.replace(/[,\s]/g, "");
  return /^\d{1,9}$/.test(t) ? Number(t) : null;
}

/** M05: the order of the ways to sell. */
export const FORMAT_ORDER: readonly FormatKey[] = ["CARTON", "PALLET", "WHOLE_LOT", "UNIT"];

export const FORMAT_LABEL: Record<FormatKey, string> = {
  CARTON: "Carton",
  PALLET: "Pallet",
  WHOLE_LOT: "Whole lot",
  UNIT: "Individual product",
};
/** "a carton", as in "$12.00 a carton". */
export const PER_FORMAT: Record<FormatKey, string> = {
  CARTON: "a carton",
  PALLET: "a pallet",
  WHOLE_LOT: "for the whole lot",
  UNIT: "each",
};
const WORDS: Record<FormatKey, [one: string, many: string]> = {
  CARTON: ["carton", "cartons"],
  PALLET: ["pallet", "pallets"],
  WHOLE_LOT: ["whole lot", "whole lots"],
  UNIT: ["product", "products"],
};
export const formatWord = (format: FormatKey, n: number) => WORDS[format][n === 1 ? 0 : 1];
/** "40 cartons". */
export const formatCount = (format: FormatKey, n: number) => `${numberText(n)} ${formatWord(format, n)}`;

export const DELIVERY_LABEL: Record<DeliveryMethod, string> = {
  BUYER_COLLECTS: "Buyer collects",
  THIRD_PARTY_FREIGHT: "Third-party freight",
  SELLER_DELIVERS: "We deliver",
};
/** The same choices from the buyer's side (D10). */
export const DELIVERY_LABEL_BUYER: Record<DeliveryMethod, string> = {
  BUYER_COLLECTS: "I collect",
  SELLER_DELIVERS: "Seller delivers",
  THIRD_PARTY_FREIGHT: "Third-party freight",
};
export const FREIGHT_LABEL: Record<FreightPaidBy, string> = {
  BUYER: "Buyer",
  SELLER: "Us",
  AGREE_PER_ORDER: "Agree per order",
};
export const RESALE_LABEL: Record<ResaleLimit, string> = {
  NOT_FOR_RETAIL: "Not for retail sale",
  FOOD_SERVICE_ONLY: "Food service only",
};
export const CONDITION_LABEL: Record<LotCondition, string> = {
  GOOD: "Good",
  DAMAGED_PACKAGING: "Damaged packaging",
  OTHER: "Other",
};
export const SURPLUS_LABEL: Record<SurplusReason, string> = {
  PRODUCTION_OVERRUN: "Production overrun",
  SHORT_DATED: "Short dated",
  CANCELLED_ORDER: "Cancelled order",
  PACKAGING_CHANGE: "Packaging change",
  COSMETIC: "Cosmetic",
  SEASONAL: "Seasonal",
  OTHER: "Other",
};
export const DATE_TYPE_LABEL: Record<LotDateType, string> = {
  BEST_BEFORE: "Best-before",
  USE_BY: "Use-by",
  NOT_APPLICABLE: "No date",
};
export const OUTCOME_LABEL: Record<RecordOutcome, string> = {
  ANIMAL_FEED: "Animal feed",
  COMPOST: "Compost",
  LANDFILL: "Landfill",
  OTHER: "Other",
};
export const STATE_NAME: Record<string, string> = {
  VIC: "Victoria",
  NSW: "New South Wales",
  QLD: "Queensland",
  SA: "South Australia",
  WA: "Western Australia",
  TAS: "Tasmania",
  ACT: "Australian Capital Territory",
  NT: "Northern Territory",
};
export const AU_STATES = ["VIC", "NSW", "QLD", "SA", "WA", "TAS", "ACT", "NT"] as const;

/** Known keys get their label; an unknown one is shown as words, never as a raw key. */
export const labelOf = (labels: Record<string, string>, key: string | null | undefined) =>
  key ? (labels[key] ?? enumLabel(key)) : "–";

/** "Best-before 14 Jan 2027", or the condition note when there is no date. */
export function foodDateText(lot: { foodDateType: string; foodDate: string | null; conditionNote: string | null }): string {
  if (!lot.foodDate) return lot.conditionNote ?? DATE_TYPE_LABEL.NOT_APPLICABLE;
  return `${labelOf(DATE_TYPE_LABEL, lot.foodDateType)} ${dayText(lot.foodDate, { year: true })}`;
}

/** What to call the other business. A hidden name is never guessed: only the server's description is shown. */
export function partyName(party: Party | null | undefined): string {
  if (!party) return "–";
  return party.hidden ? party.description : (party.name ?? party.description);
}
export function partyPlace(party: Party | null | undefined): string {
  return [party?.suburb, party?.state].filter(Boolean).join(", ");
}

export const DAY_LABEL: Record<Day, string> = { MON: "Mon", TUE: "Tue", WED: "Wed", THU: "Thu", FRI: "Fri", SAT: "Sat", SUN: "Sun" };
export const DAYS: Day[] = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];

/** "Mon–Fri, 6:00 am to 2:00 pm". */
export function pickupTimesText(times: PickupTimes | string | null | undefined): string {
  if (!times) return "–";
  if (typeof times === "string") return times;
  const indexes = DAYS.map((day, index) => (times.days.includes(day) ? index : -1)).filter((index) => index >= 0);
  const groups: string[] = [];
  let start = 0;
  indexes.forEach((day, i) => {
    if (indexes[i + 1] === day + 1) return;
    const first = DAY_LABEL[DAYS[indexes[start] ?? 0] ?? "MON"];
    const last = DAY_LABEL[DAYS[day] ?? "MON"];
    groups.push(i === start ? last : i === start + 1 ? `${first}, ${last}` : `${first}–${last}`);
    start = i + 1;
  });
  return [groups.join(", "), formatLocalTimeRange(`${times.from}-${times.to}`)].filter(Boolean).join(", ");
}
