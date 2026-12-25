/**
 * Seller reporting (D08): the six tabs, and the filters they share, kept in the address so a link, a reload and "back"
 * open the same view. The period, site and structure filters are the Savers dashboard's own. Pure functions; every
 * figure comes from the API.
 */
import {
  DEFAULT_FILTERS,
  dashboardSearch,
  parseDashboardFilters,
  patchFilters,
  periodRange,
  type DashboardFilters,
} from "@/lib/savers/dashboard";
import type { ReportQuery, ReportSection, SiteId } from "@/lib/sellMoreTypes";

export type ReportTab = "overview" | "listings" | "orders" | "buyers" | "fees" | "food";

/** `listings` and `orders` are the seller's own work lists, so the reports have longer names, as in Savers. */
export const REPORT_TABS: { key: ReportTab; slug: string }[] = [
  { key: "overview", slug: "overview" },
  { key: "listings", slug: "listing-sales" },
  { key: "orders", slug: "offers-orders" },
  { key: "buyers", slug: "buyers" },
  { key: "fees", slug: "fees" },
  { key: "food", slug: "food" },
];
export const slugOf = (tab: ReportTab) => REPORT_TABS.find((item) => item.key === tab)?.slug ?? "overview";

/** The report behind "Export CSV". The Overview has no file of its own in the contract: its sales are the orders. */
export const exportSection = (tab: ReportTab): ReportSection | null => (tab === "overview" ? "orders" : tab === "fees" ? null : tab);

export type ReportFilters = DashboardFilters & { buyer: string | null };
export const DEFAULT_REPORT_FILTERS: ReportFilters = { ...DEFAULT_FILTERS, buyer: null };

export function parseReportFilters(params: { get(name: string): string | null }): ReportFilters {
  return { ...parseDashboardFilters(params), buyer: params.get("buyer")?.slice(0, 64) || null };
}

export function reportSearch({ buyer, ...filters }: ReportFilters): string {
  const params = new URLSearchParams(dashboardSearch(filters));
  if (buyer) params.set("buyer", buyer);
  const text = params.toString();
  return text ? `?${text}` : "";
}

export function patchReport(current: ReportFilters, patch: Partial<ReportFilters>): ReportFilters {
  const { buyer, ...rest } = patch;
  const next = { ...patchFilters(current, rest), buyer: buyer === undefined ? current.buyer : buyer };
  if (buyer !== undefined) next.page = 1;
  return next;
}

/** Filters → the common query of CONTRACT B.9. Group, cluster and territory only exist for an enterprise. */
export function toReportQuery(
  filters: ReportFilters,
  options: { today: string; enterprise: boolean; lockedSiteId?: SiteId | null },
): ReportQuery {
  const range = periodRange(filters, options.today);
  const query: ReportQuery = { from: range.from, to: range.to };
  const siteId = options.lockedSiteId ?? (filters.site === "all" ? null : filters.site);
  if (siteId) query.siteId = siteId;
  if (filters.categoryKey) query.category = filters.categoryKey;
  if (filters.buyer) query.buyer = filters.buyer;
  if (options.enterprise) {
    if (filters.groupId) query.groupId = filters.groupId;
    if (filters.clusterId) query.clusterId = filters.clusterId;
    if (filters.territoryId) query.territoryId = filters.territoryId;
  }
  return query;
}

// ─── Text ──────────────────────────────────────────────────────────────────────────────────────────

/** "10%" out of "10%", "10% commission" or "After 10% commission"; null for brackets, which are too long for a label. */
export function rateLabel(label: string | null | undefined): string | null {
  const text = (label ?? "").replace(/^after\s+/i, "").replace(/\s*commission\.?$/i, "").trim();
  return /^\d+([.,]\d+)?\s?%$/.test(text) ? text : null;
}

/** Where a "Needs attention" row leads. An unknown key has no page of its own. */
export const ATTENTION_PATH: Record<string, string> = {
  OFFERS: "/enquiries?show=answer",
  ORDERS_TO_CONFIRM: "/orders?show=confirm",
  AWAITING_BUYER: "/orders?show=awaiting",
  PRICE_NEEDED: "/listings?show=price",
  FEES_UNPAID: "/fees#invoices",
};

// ─── Months (fees) ─────────────────────────────────────────────────────────────────────────────────

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
export const isMonth = (value: string | null | undefined): value is string => Boolean(value && MONTH.test(value));
export function shiftMonth(month: string, by: number): string {
  const [year, number] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, number - 1 + by, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}
/** "December 2026" */
export function monthText(month: string): string {
  if (!isMonth(month)) return month;
  return new Intl.DateTimeFormat("en-AU", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));
}
/** This month and the ones before it, newest first. */
export const recentMonths = (current: string, count = 13): string[] => Array.from({ length: count }, (_, index) => shiftMonth(current, -index));
