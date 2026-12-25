/**
 * D10 filters, kept in the address so a search can be shared or saved. Pure reading and writing of the query string: the
 * API does the searching, the sorting and the counting.
 */
import { AU_STATES } from "@/lib/sell-more/format";
import type { DeliveryMethod, FormatKey, MarketQuery, MarketSort, SavedSearchFilters, SiteId } from "@/lib/sellMoreTypes";

export type MarketView = "list" | "map";
export type MarketFilters = {
  q: string;
  category: string[];
  distanceKm: number | null;
  state: string | null;
  format: FormatKey[];
  storage: string[];
  delivery: DeliveryMethod[];
  sort: MarketSort;
  view: MarketView;
  page: number;
};

export const NO_FILTERS: MarketFilters = {
  q: "",
  category: [],
  distanceKm: null,
  state: null,
  format: [],
  storage: [],
  delivery: [],
  sort: "NEAREST",
  view: "list",
  page: 1,
};

export const DISTANCES = [50, 100] as const;
export const FORMATS: FormatKey[] = ["CARTON", "PALLET", "WHOLE_LOT"];
/** Offered only when a listing or link already uses it: D10 shows three. */
const ALL_FORMATS: FormatKey[] = [...FORMATS, "UNIT"];
export const STORAGE = ["CHILLED", "FROZEN", "AMBIENT"] as const;
export const DELIVERIES: DeliveryMethod[] = ["BUYER_COLLECTS", "SELLER_DELIVERS", "THIRD_PARTY_FREIGHT"];
export const SORTS: MarketSort[] = ["NEAREST", "PRICE_PER_KG", "NEWEST", "ENDING"];

type ReadableParams = { get(name: string): string | null };

const list = (value: string | null) => (value ? [...new Set(value.split(",").filter(Boolean))] : []);
function known<V extends string>(values: string[], allowed: readonly V[]): V[] {
  return values.filter((value): value is V => (allowed as readonly string[]).includes(value));
}
const positive = (value: string | null) => (value && /^\d{1,6}$/.test(value) && Number(value) > 0 ? Number(value) : null);

/** Address → filters. Anything unknown is ignored, so an old or edited link still opens. */
export function parseMarketFilters(params: ReadableParams): MarketFilters {
  const state = params.get("state");
  return {
    q: (params.get("q") ?? "").slice(0, 100),
    category: list(params.get("category")).slice(0, 20),
    distanceKm: positive(params.get("distance")),
    state: state && (AU_STATES as readonly string[]).includes(state) ? state : null,
    format: known(list(params.get("format")), ALL_FORMATS),
    storage: known(list(params.get("storage")), STORAGE),
    delivery: known(list(params.get("delivery")), DELIVERIES),
    sort: known(list(params.get("sort")), SORTS)[0] ?? "NEAREST",
    view: params.get("view") === "map" ? "map" : "list",
    page: positive(params.get("page")) ?? 1,
  };
}

/** Filters → address. Defaults are left out, so a plain page has a plain address. */
export function marketQueryString(filters: MarketFilters): string {
  const params = new URLSearchParams();
  if (filters.q.trim()) params.set("q", filters.q.trim());
  if (filters.category.length) params.set("category", filters.category.join(","));
  if (filters.distanceKm) params.set("distance", String(filters.distanceKm));
  if (filters.state) params.set("state", filters.state);
  if (filters.format.length) params.set("format", filters.format.join(","));
  if (filters.storage.length) params.set("storage", filters.storage.join(","));
  if (filters.delivery.length) params.set("delivery", filters.delivery.join(","));
  if (filters.sort !== "NEAREST") params.set("sort", filters.sort);
  if (filters.view !== "list") params.set("view", filters.view);
  if (filters.page > 1) params.set("page", String(filters.page));
  const text = params.toString();
  return text ? `?${text}` : "";
}

/** The `GET /sell-more/market` query. */
export function toMarketQuery(filters: MarketFilters, siteId: SiteId | undefined): MarketQuery {
  return { ...toSavedFilters(filters), siteId, page: filters.page };
}

/** What a saved search keeps: everything but the site, the page and the view. */
export function toSavedFilters(filters: MarketFilters): SavedSearchFilters {
  return {
    ...(filters.q.trim() ? { q: filters.q.trim() } : {}),
    ...(filters.category.length ? { category: filters.category } : {}),
    ...(filters.distanceKm ? { distanceKm: filters.distanceKm } : {}),
    ...(filters.state ? { state: filters.state } : {}),
    ...(filters.format.length ? { format: filters.format } : {}),
    ...(filters.storage.length ? { storage: filters.storage } : {}),
    ...(filters.delivery.length ? { delivery: filters.delivery } : {}),
    sort: filters.sort,
  };
}

export function fromSavedFilters(saved: SavedSearchFilters | null | undefined): MarketFilters {
  return {
    ...NO_FILTERS,
    q: saved?.q ?? "",
    category: saved?.category ?? [],
    distanceKm: saved?.distanceKm ?? null,
    state: saved?.state ?? null,
    format: saved?.format ?? [],
    storage: saved?.storage ?? [],
    delivery: saved?.delivery ?? [],
    sort: saved?.sort ?? "NEAREST",
  };
}

export const hasFilters = (filters: MarketFilters) =>
  Boolean(
    filters.q.trim() ||
      filters.category.length ||
      filters.distanceKm ||
      filters.state ||
      filters.format.length ||
      filters.storage.length ||
      filters.delivery.length,
  );
