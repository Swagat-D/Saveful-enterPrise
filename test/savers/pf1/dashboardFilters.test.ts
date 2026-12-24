/** PF1: dashboard filters in the URL, period ranges and the PB1 common query (pure). */
import { describe, expect, it } from "vitest";
import {
  DEFAULT_FILTERS,
  chartMoney,
  dashboardSearch,
  mergeTopSellers,
  parseDashboardFilters,
  patchFilters,
  periodDays,
  periodRange,
  slugForTab,
  tabFromSlug,
  toInsightsQuery,
  topSellerKinds,
  topSellersQuery,
  visibleTabs,
} from "@/lib/savers/dashboard";

const parse = (q: string) => parseDashboardFilters(new URLSearchParams(q));

describe("tabs", () => {
  it("maps slugs both ways; the Listings tab never takes the My Listings route", () => {
    expect(tabFromSlug(undefined)).toBe("overview");
    expect(tabFromSlug("payments")).toBe("payments");
    expect(tabFromSlug("listing-sales")).toBe("listings");
    expect(tabFromSlug("food-donated")).toBe("donated");
    expect(tabFromSlug("listings")).toBeNull();
    expect(slugForTab("listings")).toBe("listing-sales");
  });

  it("hides Sites for single-site organisations", () => {
    expect(visibleTabs(false)).not.toContain("sites");
    expect(visibleTabs(true)).toEqual(["overview", "payments", "sites", "listings", "customers", "donated"]);
  });
});

describe("URL filters", () => {
  it("the plain URL is the default view, and every filter round-trips", () => {
    expect(parse("")).toEqual(DEFAULT_FILTERS);
    expect(dashboardSearch(DEFAULT_FILTERS)).toBe("");
    const q =
      "period=custom&from=2026-11-01&to=2026-11-30&site=2&state=VIC&group=5&cluster=7&territory=9&category=BAKERY&kind=BAG&status=FAILED&sort=FOOD_SAVED&page=3&pageSize=50";
    const f = parse(q);
    expect(f).toMatchObject({
      period: "custom",
      from: "2026-11-01",
      to: "2026-11-30",
      site: 2,
      state: "VIC",
      groupId: 5,
      clusterId: 7,
      territoryId: 9,
      categoryKey: "BAKERY",
      kind: "BAG",
      status: "FAILED",
      sort: "FOOD_SAVED",
      page: 3,
      pageSize: 50,
    });
    expect(parse(dashboardSearch(f).slice(1))).toEqual(f);
  });

  it("drops malformed values instead of sending them", () => {
    const f = parse("period=custom&from=2026-12-01&to=2026-11-01&site=abc&kind=X&status=NOPE&pageSize=13&page=-1");
    expect(f.period).toBe("30");
    expect(f.from).toBeNull();
    expect(f.site).toBe("all");
    expect(f.kind).toBe("ALL");
    expect(f.status).toBeNull();
    expect(f.pageSize).toBe(25);
    expect(f.page).toBe(1);
  });

  it("a filter change goes back to page 1; a page change keeps the filters", () => {
    const f = { ...DEFAULT_FILTERS, page: 4 };
    expect(patchFilters(f, { site: 2 }).page).toBe(1);
    expect(patchFilters(f, { page: 5 })).toMatchObject({ page: 5, site: "all" });
    expect(patchFilters({ ...f, period: "custom", from: "2026-11-01", to: "2026-11-02" }, { period: "7" })).toMatchObject({
      from: null,
      to: null,
    });
  });
});

describe("periods and query", () => {
  const today = "2026-12-21";
  it("computes inclusive local ranges", () => {
    expect(periodRange({ ...DEFAULT_FILTERS, period: "today" }, today)).toEqual({ from: today, to: today });
    expect(periodRange({ ...DEFAULT_FILTERS, period: "7" }, today)).toEqual({ from: "2026-12-15", to: today });
    expect(periodRange(DEFAULT_FILTERS, today)).toEqual({ from: "2026-11-22", to: today });
    expect(periodRange({ ...DEFAULT_FILTERS, period: "90" }, today)).toEqual({ from: "2026-09-23", to: today });
    expect(periodDays(periodRange(DEFAULT_FILTERS, today))).toBe(30);
    expect(periodDays({ from: today, to: today })).toBe(1);
  });

  it("sends group / cluster / territory only for enterprise organisations", () => {
    const f = { ...DEFAULT_FILTERS, groupId: 5, clusterId: 7, territoryId: 9, kind: "ITEM" as const, state: "VIC" };
    expect(toInsightsQuery(f, { today, enterprise: true })).toEqual({
      siteId: "all",
      from: "2026-11-22",
      to: today,
      state: "VIC",
      kind: "ITEM",
      groupId: 5,
      clusterId: 7,
      territoryId: 9,
    });
    const plain = toInsightsQuery(f, { today, enterprise: false });
    expect(plain).not.toHaveProperty("groupId");
    expect(plain).not.toHaveProperty("clusterId");
    expect(plain).not.toHaveProperty("territoryId");
  });

  it("the site workspace always sends its own site", () => {
    expect(toInsightsQuery({ ...DEFAULT_FILTERS, site: 2 }, { today, enterprise: false, lockedSiteId: 1 }).siteId).toBe(1);
  });

  it("top sellers always send one kind; Bags & items needs both calls", () => {
    expect(topSellerKinds("ALL")).toEqual(["BAG", "ITEM"]);
    expect(topSellerKinds(undefined)).toEqual(["BAG", "ITEM"]);
    expect(topSellerKinds("ITEM")).toEqual(["ITEM"]);
    expect(topSellersQuery({ siteId: "all" }, "BAG")).toEqual({ siteId: "all", kind: "BAG" });
    expect(topSellersQuery({ siteId: "all", kind: "ALL" }, "ITEM")).toEqual({ siteId: "all", kind: "ITEM" });
  });

  it("joins the two answers by sold, then sales, with every value unchanged", () => {
    const row = (name: string, sold: number, salesMinor: number) => ({ rank: 1, name, sold, salesMinor, soldPct: 50 });
    const merged = mergeTopSellers([
      { kind: "BAG", rows: [row("A", 9, 100), row("B", 5, 100)] },
      { kind: "ITEM", rows: [row("C", 5, 300)] },
    ]);
    expect(merged.map((r) => [r.kind, r.name])).toEqual([
      ["BAG", "A"],
      ["ITEM", "C"],
      ["BAG", "B"],
    ]);
    expect(merged[1]).toEqual({ ...row("C", 5, 300), kind: "ITEM" });
  });

  it("chart amounts: thousands like D03, or whole amounts when every site is under $1,000", () => {
    expect(chartMoney(192_000, "AUD", 192_000)).toBe("$1.9k");
    expect(chartMoney(98_000, "AUD", 192_000)).toBe("$1.0k");
    expect(chartMoney(71_000, "AUD", 192_000)).toBe("$0.7k");
    expect(chartMoney(0, "AUD", 192_000)).toBe("$0");
    expect(chartMoney(48_000, "AUD", 48_000)).toBe("$480");
  });
});
