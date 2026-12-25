/**
 * Savers dashboard (PF1, D01–D03): the six tabs, and the filters shared by every tab, kept in the URL query string so
 * a link opens the same view. Pure functions: no React, no fetch. Dates are local `YYYY-MM-DD` (svforb reads them in
 * the organisation's timezone, PB1 "Common query"). No money maths here.
 */
import type {
  InsightsKind,
  InsightsQuery,
  InsightsSitesSort,
  PaymentStatus,
  SiteId,
  TopSellers,
} from "@/lib/saversTypes";
import { formatMoneyShort, shiftLocalDate } from "@/lib/saversFormat";

// ─── Tabs ──────────────────────────────────────────────────────────────────────────────────────────

export type DashboardTab = "overview" | "payments" | "sites" | "listings" | "customers" | "donated";

/**
 * Tab → URL segment under the Savers base path. The Listings tab cannot use `listings` (that is the PF2 My Listings
 * workflow route), so it is `listing-sales`.
 */
export const DASHBOARD_TABS: { key: DashboardTab; slug: string }[] = [
  { key: "overview", slug: "overview" },
  { key: "payments", slug: "payments" },
  { key: "sites", slug: "sites" },
  { key: "listings", slug: "listing-sales" },
  { key: "customers", slug: "customers" },
  { key: "donated", slug: "food-donated" },
];

export function tabFromSlug(slug: string | null | undefined): DashboardTab | null {
  if (!slug) return "overview";
  return DASHBOARD_TABS.find((tab) => tab.slug === slug)?.key ?? null;
}

export function slugForTab(tab: DashboardTab): string {
  return DASHBOARD_TABS.find((t) => t.key === tab)?.slug ?? "overview";
}

/** Tabs this user sees: Sites only for multi-site organisations (single-site → 403 SAVERS_MULTI_SITE_ONLY). */
export function visibleTabs(multiSite: boolean): DashboardTab[] {
  return DASHBOARD_TABS.map((t) => t.key).filter((key) => key !== "sites" || multiSite);
}

// ─── Filters ───────────────────────────────────────────────────────────────────────────────────────

export type DashboardPeriod = "today" | "7" | "30" | "90" | "custom";
export const DASHBOARD_PERIODS: DashboardPeriod[] = ["today", "7", "30", "90", "custom"];

export const PAYMENT_STATUSES: PaymentStatus[] = [
  "PROCESSING",
  "PAID",
  "REFUNDED",
  "PARTIALLY_REFUNDED",
  "FAILED",
  "ADJUSTED",
];
export const SITES_SORTS: InsightsSitesSort[] = ["SALES", "SELL_THROUGH", "FOOD_SAVED"];
export const DASHBOARD_PAGE_SIZES = [10, 25, 50] as const;
export type DashboardPageSize = (typeof DASHBOARD_PAGE_SIZES)[number];

export type DashboardFilters = {
  period: DashboardPeriod;
  /** Custom period only. */
  from: string | null;
  to: string | null;
  site: SiteId | "all";
  state: string | null;
  categoryKey: string | null;
  kind: InsightsKind;
  /** Enterprise organisations only (R-RPT-14). */
  groupId: number | null;
  clusterId: number | null;
  territoryId: number | null;
  /** Sales & payouts only. */
  status: PaymentStatus | null;
  /** Sites only. */
  sort: InsightsSitesSort;
  page: number;
  pageSize: DashboardPageSize;
};

export const DEFAULT_FILTERS: DashboardFilters = {
  period: "30",
  from: null,
  to: null,
  site: "all",
  state: null,
  categoryKey: null,
  kind: "ALL",
  groupId: null,
  clusterId: null,
  territoryId: null,
  status: null,
  sort: "SALES",
  page: 1,
  pageSize: 25,
};

const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;
const isLocalDate = (value: string | null): value is string => Boolean(value && LOCAL_DATE.test(value));

function positiveInt(value: string | null): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const n = Number(value);
  return n > 0 ? n : null;
}

function oneOf<T extends string>(value: string | null, allowed: readonly T[]): T | null {
  return value && (allowed as readonly string[]).includes(value) ? (value as T) : null;
}

type ReadableParams = { get(name: string): string | null };

/** URL query → filters. Unknown or malformed values fall back to the defaults. */
export function parseDashboardFilters(params: ReadableParams): DashboardFilters {
  const period = oneOf(params.get("period"), DASHBOARD_PERIODS) ?? DEFAULT_FILTERS.period;
  const from = params.get("from");
  const to = params.get("to");
  const customOk = period === "custom" && isLocalDate(from) && isLocalDate(to) && from <= to;
  const size = Number(params.get("pageSize"));
  return {
    period: period === "custom" && !customOk ? DEFAULT_FILTERS.period : period,
    from: customOk ? from : null,
    to: customOk ? to : null,
    site: positiveInt(params.get("site")) ?? "all",
    state: params.get("state") || null,
    categoryKey: params.get("category") || null,
    kind: oneOf(params.get("kind"), ["BAG", "ITEM", "ALL"] as const) ?? "ALL",
    groupId: positiveInt(params.get("group")),
    clusterId: positiveInt(params.get("cluster")),
    territoryId: positiveInt(params.get("territory")),
    status: oneOf(params.get("status"), PAYMENT_STATUSES),
    sort: oneOf(params.get("sort"), SITES_SORTS) ?? DEFAULT_FILTERS.sort,
    page: positiveInt(params.get("page")) ?? 1,
    pageSize: (DASHBOARD_PAGE_SIZES as readonly number[]).includes(size) ? (size as DashboardPageSize) : 25,
  };
}

/** Filters → `?…` (defaults left out, so the plain URL is the default view). Empty string when all defaults. */
export function dashboardSearch(filters: DashboardFilters): string {
  const p = new URLSearchParams();
  if (filters.period !== DEFAULT_FILTERS.period) p.set("period", filters.period);
  if (filters.period === "custom" && filters.from && filters.to) {
    p.set("from", filters.from);
    p.set("to", filters.to);
  }
  if (filters.site !== "all") p.set("site", String(filters.site));
  if (filters.state) p.set("state", filters.state);
  if (filters.groupId) p.set("group", String(filters.groupId));
  if (filters.clusterId) p.set("cluster", String(filters.clusterId));
  if (filters.territoryId) p.set("territory", String(filters.territoryId));
  if (filters.categoryKey) p.set("category", filters.categoryKey);
  if (filters.kind !== "ALL") p.set("kind", filters.kind);
  if (filters.status) p.set("status", filters.status);
  if (filters.sort !== DEFAULT_FILTERS.sort) p.set("sort", filters.sort);
  if (filters.page > 1) p.set("page", String(filters.page));
  if (filters.pageSize !== DEFAULT_FILTERS.pageSize) p.set("pageSize", String(filters.pageSize));
  const query = p.toString();
  return query ? `?${query}` : "";
}

/**
 * A filter change: any change other than the page itself goes back to page 1, so a narrower filter never lands on
 * an empty page.
 */
export function patchFilters(current: DashboardFilters, patch: Partial<DashboardFilters>): DashboardFilters {
  const next = { ...current, ...patch };
  const pageOnly = Object.keys(patch).every((key) => key === "page");
  if (!pageOnly) next.page = patch.page ?? 1;
  if (patch.period && patch.period !== "custom") {
    next.from = null;
    next.to = null;
  }
  return next;
}

/** The `from`/`to` local dates of the period, with `today` the organisation's (or the browser's) local date. */
export function periodRange(filters: DashboardFilters, today: string): { from: string; to: string } {
  switch (filters.period) {
    case "today":
      return { from: today, to: today };
    case "7":
      return { from: shiftLocalDate(today, -6), to: today };
    case "90":
      return { from: shiftLocalDate(today, -89), to: today };
    case "custom":
      if (filters.from && filters.to) return { from: filters.from, to: filters.to };
      return { from: shiftLocalDate(today, -29), to: today };
    case "30":
    default:
      return { from: shiftLocalDate(today, -29), to: today };
  }
}

/** Number of days in the period, inclusive ("vs prior 30 days"). Calendar arithmetic, not money. */
export function periodDays(range: { from: string; to: string }): number {
  const ms = Date.parse(`${range.to}T00:00:00Z`) - Date.parse(`${range.from}T00:00:00Z`);
  return Math.max(1, Math.round(ms / 86_400_000) + 1);
}

/**
 * Filters → the PB1 common query. `lockedSiteId` = the site workspace's own site (always sent). Group, cluster and
 * territory are sent only for enterprise organisations (else svforb answers 400 SAVERS_ENTERPRISE_ONLY).
 */
export function toInsightsQuery(
  filters: DashboardFilters,
  options: { today: string; enterprise: boolean; lockedSiteId?: SiteId | null },
): InsightsQuery {
  const range = periodRange(filters, options.today);
  const query: InsightsQuery = {
    siteId: options.lockedSiteId ?? filters.site,
    from: range.from,
    to: range.to,
  };
  if (filters.state) query.state = filters.state;
  if (filters.categoryKey) query.categoryKey = filters.categoryKey;
  if (filters.kind !== "ALL") query.kind = filters.kind;
  if (options.enterprise) {
    if (filters.groupId) query.groupId = filters.groupId;
    if (filters.clusterId) query.clusterId = filters.clusterId;
    if (filters.territoryId) query.territoryId = filters.territoryId;
  }
  return query;
}

/** The browser's local date as `YYYY-MM-DD` (the dashboard's "today"). */
export function browserToday(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** States and territories for the State filter, by market (CONTRACT `state` is the site's state code). */
export const MARKET_STATES: Record<string, string[]> = {
  AU: ["ACT", "NSW", "NT", "QLD", "SA", "TAS", "VIC", "WA"],
};

/**
 * An API from before SG1 answers one kind per call (`kind=BAG` when none is sent), so "Bags & items" needs both calls
 * there. Since SG1 it answers `kind=ALL` with the kind on each row.
 */
export type TopSellerKind = "BAG" | "ITEM";
export const topSellerKinds = (kind: InsightsKind | undefined): TopSellerKind[] =>
  kind === "BAG" || kind === "ITEM" ? [kind] : ["BAG", "ITEM"];

/** The common query for one top-sellers call. The kind is always sent. */
export function topSellersQuery(query: InsightsQuery, kind: TopSellerKind): Omit<InsightsQuery, "kind"> & { kind: TopSellerKind } {
  return { ...query, kind };
}

export type TopSellerRow = TopSellers["rows"][number] & { kind: TopSellerKind };

/** The rows of a `kind=ALL` answer, or null when they don't say their kind (an API from before SG1). */
export function rowsWithKind(rows: TopSellers["rows"]): TopSellerRow[] | null {
  const marked = rows.filter((row): row is TopSellerRow => row.kind === "BAG" || row.kind === "ITEM");
  return marked.length > 0 && marked.length === rows.length ? marked : null;
}

/**
 * The answers as one list, each row marked with the kind it was asked for, in the API's own order (sold, then sales).
 * The API ranks per kind, so its `rank` is not shown in the joined list. Values are not changed or added up.
 */
export function mergeTopSellers(parts: { kind: TopSellerKind; rows: TopSellers["rows"] }[]): TopSellerRow[] {
  return parts
    .flatMap(({ kind, rows }) => rows.map((row) => ({ ...row, kind })))
    .sort((a, b) => b.sold - a.sold || b.salesMinor - a.salesMinor);
}

/**
 * The short amount above a chart bar, as D03 writes it: "$1.9k", "$0.9k". Every bar of a chart uses the same unit, so
 * thousands are used only when the largest one reaches 1,000. Display only.
 */
export function chartMoney(minor: number, currency: string, largestMinor: number): string {
  if (minor === 0 || largestMinor < 100_000) return formatMoneyShort(minor, currency);
  const text = new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency,
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(minor / 100_000);
  return `${text}k`;
}
