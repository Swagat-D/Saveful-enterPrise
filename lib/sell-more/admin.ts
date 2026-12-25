/**
 * Saveful's Sell More pages (D09, D11): the tabs, the filters kept in the address, the settings in effect on a date and
 * the text of a change. Pure functions; every figure comes from the API.
 */
import { parseDashboardFilters, periodRange, type DashboardFilters } from "@/lib/savers/dashboard";
import { BUSINESS_TYPE_LABELS, sellMoreCopy } from "@/lib/sell-more/copy";
import { dayText, labelOf, numberText } from "@/lib/sell-more/format";
import { commissionShort } from "@/lib/sell-more/tiers";
import type {
  AdminOverviewQuery,
  Commission,
  LocalDate,
  MarketSettingsRequest,
  SellMoreMarket,
  SellMoreMarketValues,
  SettingsChange,
} from "@/lib/sellMoreTypes";
import { formatMoneyShort, localDateInZone, percent, shiftLocalDate } from "@/lib/saversFormat";

const T = sellMoreCopy.admin;

// ─── Tabs ──────────────────────────────────────────────────────────────────────────────────────────

/** The tab row of D11. `charges` has its own address, under "Fees & settings". */
export const ADMIN_TABS = ["marketplace", "businesses", "listings", "orders", "recalls", "fees-settings"] as const;
export type AdminTab = (typeof ADMIN_TABS)[number];
export type AdminSection = AdminTab | "charges";

export const isAdminSection = (value: string): value is AdminSection =>
  value === "charges" || (ADMIN_TABS as readonly string[]).includes(value);

export function adminHref(section: AdminSection = "marketplace", query: Record<string, string | number | null | undefined> = {}): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== null && value !== undefined && value !== "") params.set(key, String(value));
  }
  const text = params.toString();
  const path = section === "marketplace" ? "/admin/sell-more" : `/admin/sell-more/${section}`;
  return text ? `${path}?${text}` : path;
}

export const organisationHref = (organisationId: number) => `/admin/organisations/${organisationId}`;

/** Where a health check of D11 leads (svforb SM11). An unknown check has no page of its own. */
export const CHECK_HREF: Record<string, string> = {
  AWAITING_APPROVAL: adminHref("businesses", { status: "PENDING" }),
  DISPUTES: adminHref("orders", { check: "DISPUTES" }),
  RECALLS: adminHref("recalls"),
  SAVINGS_HIDDEN: adminHref("listings", { hidden: 1 }),
  // The API filters by one status; the page starts with the failed ones and has the other a click away.
  FAILED_CHARGES: adminHref("charges", { status: "FAILED" }),
  STUCK_ORDERS: adminHref("orders", { check: "STUCK_ORDERS" }),
};

// ─── D11 filters ───────────────────────────────────────────────────────────────────────────────────

export const DEFAULT_MARKET = "AU";

/** Category keys of svforb (`SAVERS_CATEGORIES`, plus food that is not for eating). An admin can't read the taxonomy. */
export const ADMIN_CATEGORIES = [
  { value: "SANDWICHES_WRAPS", label: "Sandwiches & Wraps" },
  { value: "BAKERY", label: "Bakery" },
  { value: "FRUIT_VEG", label: "Fruit & Vegetables" },
  { value: "DAIRY_EGGS", label: "Dairy & Eggs" },
  { value: "MEAT_SEAFOOD", label: "Meat & Seafood" },
  { value: "PREPARED_MEALS", label: "Prepared Meals" },
  { value: "PANTRY", label: "Pantry & Dry Goods" },
  { value: "DRINKS", label: "Drinks" },
  { value: "OTHER", label: "Other" },
  { value: "NOT_HUMAN", label: "Not for eating" },
];

export type OverviewFilters = Pick<DashboardFilters, "period" | "from" | "to"> & {
  market: string;
  category: string | null;
  businessType: string | null;
};

export function parseOverviewFilters(params: { get(name: string): string | null }): OverviewFilters {
  const { period, from, to } = parseDashboardFilters(params);
  const market = params.get("market") ?? "";
  const category = params.get("category");
  const businessType = params.get("type");
  return {
    period,
    from,
    to,
    market: /^[A-Z]{2}$/.test(market) ? market : DEFAULT_MARKET,
    category: ADMIN_CATEGORIES.some((item) => item.value === category) ? category : null,
    businessType: businessType && businessType in BUSINESS_TYPE_LABELS ? businessType : null,
  };
}

/** The filters as address parameters; defaults are left out. */
export function overviewParams(filters: OverviewFilters): Record<string, string | null> {
  const custom = filters.period === "custom";
  return {
    period: filters.period === "30" ? null : filters.period,
    from: custom ? filters.from : null,
    to: custom ? filters.to : null,
    market: filters.market === DEFAULT_MARKET ? null : filters.market,
    category: filters.category,
    type: filters.businessType,
  };
}

export function overviewRange(filters: OverviewFilters, today: string): { from: string; to: string } {
  return periodRange({ ...parseDashboardFilters(new URLSearchParams()), period: filters.period, from: filters.from, to: filters.to }, today);
}

export function toOverviewQuery(filters: OverviewFilters, today: string): AdminOverviewQuery {
  return {
    ...overviewRange(filters, today),
    market: filters.market,
    ...(filters.category ? { category: filters.category } : {}),
    ...(filters.businessType ? { businessType: filters.businessType } : {}),
  };
}

// ─── Reasons ───────────────────────────────────────────────────────────────────────────────────────

/** svforb: 3 to 500 characters after trimming (CONTRACT §C "every write needs `reason`"). */
export const REASON_MAX = 500;
export const isReason = (text: string) => text.trim().length >= 3 && text.trim().length <= REASON_MAX;

// ─── D09 markets ───────────────────────────────────────────────────────────────────────────────────

/** The first day a change may start: tomorrow in the market's time zone. */
export const firstDay = (market: Pick<SellMoreMarket, "timezone">, now = new Date()): LocalDate =>
  shiftLocalDate(localDateInZone(now, market.timezone), 1);

const startOf = (version: SellMoreMarketValues, market: SellMoreMarket) => localDateInZone(new Date(version.effectiveFrom), market.timezone);

/**
 * The values in effect on a date: the last change planned up to that day, else today's. A new change is compared with
 * these, because the API keeps the value in effect *then* for everything left out.
 */
export function valuesOn(market: SellMoreMarket, date: LocalDate): SellMoreMarketValues | null {
  if (!date) return market.current;
  return market.scheduled
    .filter((version) => startOf(version, market) <= date)
    .reduce<SellMoreMarketValues | null>(
      (latest, version) => (latest === null || latest === market.current || version.effectiveFrom >= latest.effectiveFrom ? version : latest),
      market.current,
    );
}

/** One change per start date: svforb refuses a second one. */
export const plannedOn = (market: SellMoreMarket, date: LocalDate): boolean =>
  date !== "" && market.scheduled.some((version) => startOf(version, market) === date);

export type MarketValues = Omit<MarketSettingsRequest, "effectiveFrom" | "reason">;

const normal = (value: unknown): unknown => {
  if (Array.isArray(value)) return [...value].map(String).sort();
  if (value && typeof value === "object" && "calc" in value) {
    const { calc, rateBps, tiers } = value as Commission;
    return calc === "FLAT" ? { calc, rateBps } : { calc, tiers: tiers.map((tier) => [tier.upToMinor, tier.rateBps]) };
  }
  return value ?? null;
};
export const sameValue = (a: unknown, b: unknown) => JSON.stringify(normal(a)) === JSON.stringify(normal(b));

/** Only the values that differ from those in effect on the chosen date. */
export function changedValues(base: SellMoreMarketValues | null, next: MarketValues): MarketValues {
  const patch: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(next)) {
    if (value === undefined) continue;
    if (base === null || !sameValue((base as unknown as Record<string, unknown>)[key], value)) patch[key] = value;
  }
  return patch as MarketValues;
}

const isCommission = (value: unknown): value is Commission => Boolean(value && typeof value === "object" && "calc" in value);

/** One value as text: "$99", "10% flat", "24 hours", "On". */
export function valueText(key: string, value: unknown, currency: string): string {
  if (value === null || value === undefined) return T.notSet;
  if (isCommission(value)) return commissionShort(value).toLowerCase();
  if (typeof value === "boolean") return value ? T.on : T.off;
  if (typeof value === "number") {
    if (key.endsWith("Minor")) return formatMoneyShort(value, currency);
    if (key.endsWith("Percent")) return percent(value);
    const unit = T.units[key];
    return unit ? unit(value) : numberText(value);
  }
  if (Array.isArray(value)) {
    if (key === "holidays") return T.holidayCount(value.length);
    if (!value.length) return T.none;
    return value.map((item) => (key === "notHumanBusinessTypes" ? labelOf(BUSINESS_TYPE_LABELS, String(item)) : String(item))).join(", ");
  }
  return String(value);
}

/** The values D09 names. A market's first version lists only these, not every setting it started with. */
const MAIN_VALUES = ["onboardingFeeMinor", "monthlyFeeMinor", "freeMonths", "commission", "minimumOrderMinor", "savingLimitPercent"];

/** "Australia: monthly fee set to $99" (D09), one part per value that changed. */
export function changeText(row: SettingsChange, market: Pick<SellMoreMarket, "name" | "currency">): string {
  const all = Object.entries(row.changes);
  const first = all.every(([, change]) => change.from === null || change.from === undefined);
  const parts = (first && all.length > MAIN_VALUES.length ? all.filter(([key]) => MAIN_VALUES.includes(key)) : all).map(([key, change]) =>
    T.setTo(T.settings[key] ?? key, valueText(key, change.to, market.currency)),
  );
  return `${market.name}: ${parts.join("; ") || T.noChange}`;
}

/** "monthly fee $99 to $109", for the last question before saving. */
export function patchLines(base: SellMoreMarketValues | null, patch: MarketValues, currency: string): { key: string; label: string; from: string; to: string }[] {
  return Object.entries(patch).map(([key, value]) => ({
    key,
    label: T.settings[key] ?? key,
    from: valueText(key, base ? (base as unknown as Record<string, unknown>)[key] : null, currency),
    to: valueText(key, value, currency),
  }));
}

/** Typed dates, one per line or separated by commas. Null when one of them isn't a date. */
export function parseDates(text: string): LocalDate[] | null {
  const dates = text.split(/[\s,;]+/).filter(Boolean);
  const ok = dates.every((date) => /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(`${date}T00:00:00Z`)) && new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date);
  return ok ? [...new Set(dates)].sort() : null;
}

/** "1 Feb 2027" of an instant, in the market's own time zone. */
export const marketDay = (iso: string | null | undefined, zone: string) => dayText(iso, { year: true, zone });

/** Where a recall of this batch starts, with what is known filled in. */
export const recallHref = (record: { organisationId: number; batchNumber: string | null; productId?: string | null }) =>
  adminHref("recalls", { new: 1, org: record.organisationId, batch: record.batchNumber, product: record.productId });
