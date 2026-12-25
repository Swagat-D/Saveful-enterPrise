/**
 * PF1 Savers dashboard (D01–D03) over MSW with the E16 / PB1 fixtures: each tab renders the fixture, filters update
 * the URL and refetch, enterprise-only filters, single-site hides Sites, Excel = table, CSV endpoints with filters.
 */
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import overviewFx from "@/docs/savers/contracts/fixtures/business/insights-overview-prior.json";
import outcomesFx from "@/docs/savers/contracts/fixtures/business/insights-outcomes.json";
import activityFx from "@/docs/savers/contracts/fixtures/business/insights-sales-activity.json";
import typesFx from "@/docs/savers/contracts/fixtures/business/insights-types.json";
import topFx from "@/docs/savers/contracts/fixtures/business/insights-top-sellers.json";
import attentionFx from "@/docs/savers/contracts/fixtures/business/insights-needs-attention.json";
import sitesFx from "@/docs/savers/contracts/fixtures/business/insights-sites.json";
import customersFx from "@/docs/savers/contracts/fixtures/business/insights-customers.json";
import donationsFx from "@/docs/savers/contracts/fixtures/business/insights-donations.json";
import paymentsFx from "@/docs/savers/contracts/fixtures/business/payments.json";
import statementsFx from "@/docs/savers/contracts/fixtures/business/statements.json";
import listingsFx from "@/docs/savers/contracts/fixtures/business/listings-list.json";
import { SaversDashboard } from "@/components/savers/dashboard/SaversDashboard";
import { commissionRate } from "@/components/savers/dashboard/PaymentsTab";
import { siteCells } from "@/components/savers/dashboard/SitesTab";
import { DASHBOARD_COPY } from "@/lib/savers/dashboardCopy";
import { saversCopy } from "@/lib/savers/copy";
import { browserToday, periodRange, DEFAULT_FILTERS } from "@/lib/savers/dashboard";
import { replaceStructure } from "@/lib/orgStructure";
import { downloadSaversCsv } from "@/lib/saversCsv";
import { downloadSaversExcel } from "@/lib/saversExcel";
import type { PaymentRow } from "@/lib/saversTypes";
import { API, server } from "@/test/msw/server";
import { apiError, renderSavers, type RenderSaversOptions } from "@/test/savers/harness";
import { resetNav, router, setSearch } from "@/test/savers/navMock";

vi.mock("next/navigation", () => import("@/test/savers/navMock"));
vi.mock("@/lib/saversCsv", async (original) => ({
  ...(await original<typeof import("@/lib/saversCsv")>()),
  downloadSaversCsv: vi.fn(async () => "file.csv"),
}));
vi.mock("@/lib/saversExcel", async (original) => ({
  ...(await original<typeof import("@/lib/saversExcel")>()),
  downloadSaversExcel: vi.fn(),
}));

const C = DASHBOARD_COPY;
/** The API answers one kind per call: the fixture is the BAG answer, these are Saver Items. */
const ITEM_ROWS = [
  { rank: 1, name: "Chicken Sandwich", sold: 20, salesMinor: 9000, soldPct: 73 },
  { rank: 2, name: "Mixed salad bowl", sold: 4, salesMinor: 2000, soldPct: 40 },
];
/** SG1 answers (docs/savers/CONTRACT B.7). The handlers below are a server from before SG1 until `sg1()` is called. */
const WEEKS = {
  rows: [
    { week: "2026-11-09", salesMinor: 208000, sold: 260, listed: 330 },
    { week: "2026-11-16", salesMinor: 231000, sold: 290, listed: 350 },
  ],
};
const CATEGORIES = {
  rows: [
    { categoryKey: "BAKERY", listed: 100, sold: 91, soldPct: 91, salesMinor: 180000 },
    { categoryKey: "NEW_KEY", listed: 50, sold: 32, soldPct: 64, salesMinor: 90000 },
  ],
};
/** What a server from before SG1 answers: the recorded examples without the fields SG1 added. */
const without = <T extends object>(body: T, ...keys: string[]) => Object.fromEntries(Object.entries(body).filter(([key]) => !keys.includes(key)));
const OLD = {
  overview: without(overviewFx.response200, "collectedPct", "noShowOrders", "cancelledOrders"),
  sites: { ...sitesFx.response200, summary: without(sitesFx.response200.summary, "collectedPct") },
  top: { rows: topFx.response200.rows.map((row) => without(row, "kind")) },
};
const noRoute = () => HttpResponse.json({ statusCode: 404, message: "Cannot GET" }, { status: 404 });
const requests: URL[] = [];
const requestsTo = (path: string) => requests.filter((url) => url.pathname.endsWith(path));
const lastRequest = (path: string) => [...requests].reverse().find((url) => url.pathname.endsWith(path));

function dashboardHandlers() {
  const record = (body: object) => ({ request }: { request: Request }) => {
    requests.push(new URL(request.url));
    return HttpResponse.json(body as Record<string, unknown>);
  };
  server.use(
    http.get(`${API}/savers/insights/overview`, record(OLD.overview)),
    http.get(`${API}/savers/insights/outcomes`, record(outcomesFx.response200)),
    http.get(`${API}/savers/insights/sales-activity`, ({ request }) => {
      const url = new URL(request.url);
      requests.push(url);
      return HttpResponse.json(url.searchParams.get("view") === "WINDOW" ? activityFx.response200Window : activityFx.response200Day);
    }),
    http.get(`${API}/savers/insights/weeks`, noRoute),
    http.get(`${API}/savers/insights/categories`, noRoute),
    http.get(`${API}/savers/insights/types`, record(typesFx.response200)),
    http.get(`${API}/savers/insights/top-sellers`, ({ request }) => {
      const url = new URL(request.url);
      requests.push(url);
      return HttpResponse.json(url.searchParams.get("kind") === "ITEM" ? { rows: ITEM_ROWS } : OLD.top);
    }),
    http.get(`${API}/savers/insights/needs-attention`, record(attentionFx.response200)),
    http.get(`${API}/savers/insights/sites`, record(OLD.sites)),
    http.get(`${API}/savers/insights/customers`, record(customersFx.response200)),
    http.get(`${API}/savers/insights/donations`, record(donationsFx.response200)),
    http.get(`${API}/savers/payments`, record(paymentsFx.response200)),
    http.get(`${API}/savers/statements`, record(statementsFx.response200)),
    http.get(`${API}/savers/listings`, record(listingsFx.response200Active)),
  );
}

/** The same server after SG1. */
function sg1() {
  const record = (body: Record<string, unknown>) => ({ request }: { request: Request }) => {
    requests.push(new URL(request.url));
    return HttpResponse.json(body);
  };
  server.use(
    http.get(
      `${API}/savers/insights/overview`,
      record({ ...overviewFx.response200, collectedPct: 97, noShowOrders: 25, cancelledOrders: 12 }),
    ),
    http.get(`${API}/savers/insights/weeks`, record(WEEKS)),
    http.get(`${API}/savers/insights/categories`, record(CATEGORIES)),
    http.get(
      `${API}/savers/insights/top-sellers`,
      record({
        rows: [
          { ...topFx.response200.rows[0], rank: 1, kind: "BAG" },
          { ...ITEM_ROWS[0], rank: 2, kind: "ITEM" },
        ],
      }),
    ),
    http.get(
      `${API}/savers/insights/sites`,
      record({ ...sitesFx.response200, summary: { ...sitesFx.response200.summary, collectedPct: 97 } }),
    ),
  );
}

function renderDashboard(slug?: string, options: RenderSaversOptions = {}) {
  const view = renderSavers(<SaversDashboard slug={slug} />, { multiSite: true, ...options });
  dashboardHandlers();
  return view;
}

beforeEach(() => {
  resetNav();
  requests.length = 0;
  vi.mocked(downloadSaversCsv).mockClear();
  vi.mocked(downloadSaversExcel).mockClear();
  replaceStructure({ group: [], territory: [], cluster: [] });
});

const range = (q = "") => periodRange({ ...DEFAULT_FILTERS, ...(q ? { period: q as "7" } : {}) }, browserToday());

describe("D01 Overview", () => {
  it("renders the fixture figures, the delta vs prior and Needs attention links", async () => {
    renderDashboard();
    expect(await screen.findByText("$480")).toBeInTheDocument();
    // 48000 − prior 20000, from the API values (PB1 handoff).
    expect(screen.getByText("+$280 vs prior 30 days ↗")).toBeInTheDocument();
    expect(screen.getByText("$368")).toBeInTheDocument();
    expect(screen.getByText("80% of 100 listed")).toBeInTheDocument();
    expect(screen.getByText("40% repeat")).toBeInTheDocument();
    expect(screen.getByText("+14 kg donated after")).toBeInTheDocument();
    expect(await screen.findByText(C.overview.outcomes.soldToCustomers)).toBeInTheDocument();
    expect(screen.getByText("3 kg")).toBeInTheDocument(); // Recorded (MFC)
    expect(await screen.findByText(topFx.response200.rows[0].name)).toBeInTheDocument();
    const failed = (await screen.findByText(C.overview.attention.failedPayouts)).closest("a");
    expect(failed).toHaveAttribute("href", "/business/savers/payments?status=FAILED");
    expect(screen.getByText(C.overview.attention.awaitingCollectionNow).closest("a")).toHaveAttribute(
      "href",
      "/business/savers/collections",
    );
    expect(lastRequest("/insights/overview")?.searchParams.get("prior")).toBe("true");
    expect(screen.getByText("Dashboard / Saveful Savers")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: C.listFood })).toHaveAttribute("href", "/business/savers/list");
  });

  const topRows = async () => {
    const table = await screen.findByTestId("top-sellers-table");
    return within(table)
      .getAllByRole("row")
      .slice(1)
      .map((tr) => within(tr).getAllByRole("cell").map((td) => td.textContent));
  };

  it("Top sellers: Bags & items asks for both kinds and shows them together, by sold, with their type", async () => {
    renderDashboard();
    expect(await topRows()).toEqual([
      ["Daily Fresh Bag", "Bag", "24", "$192", "96%"],
      ["Chicken Sandwich", "Item", "20", "$90", "73%"],
      ["Bakery Bag", "Bag", "16", "$128", "80%"],
      ["Mixed salad bowl", "Item", "4", "$20", "40%"],
    ]);
    // `ALL` first; this server doesn't mark the rows, so each kind is asked for.
    expect(requestsTo("/top-sellers").map((url) => url.searchParams.get("kind")).sort()).toEqual(["ALL", "BAG", "ITEM"]);
  });

  it("Top sellers: one request for both kinds when the server marks each row", async () => {
    renderDashboard();
    sg1();
    expect(await topRows()).toEqual([
      ["Daily Fresh Bag", "Bag", "24", "$192", "96%"],
      ["Chicken Sandwich", "Item", "20", "$90", "73%"],
    ]);
    expect(requestsTo("/top-sellers").map((url) => url.searchParams.get("kind"))).toEqual(["ALL"]);
  });

  it("shows Collected, sales by week and sell-through by category", async () => {
    renderDashboard();
    sg1();
    expect(await screen.findByText(C.overview.collected)).toBeInTheDocument();
    expect(screen.getByText("97%")).toBeInTheDocument();
    expect(screen.getByText("25 no-shows · 12 cancelled")).toBeInTheDocument();
    const weeks = await screen.findByTestId("sales-by-week-chart");
    expect(within(weeks).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["$2,0809 Nov", "$2,31016 Nov"]);
    expect(await screen.findByText("91%")).toBeInTheDocument();
    expect(screen.getByText(C.overview.sellThroughByCategory)).toBeInTheDocument();
    expect(screen.queryByText(C.overview.soldByDay)).toBeNull();
    expect(requestsTo("/sales-activity")).toHaveLength(0);
    expect(requestsTo("/insights/types")).toHaveLength(0);
  });

  it("a server from before SG1 keeps sold by day and sell-through by type, without a Collected card", async () => {
    renderDashboard();
    expect(await screen.findByTestId("sold-by-day-chart")).toBeInTheDocument();
    expect(screen.getByText(C.overview.soldByDay)).toBeInTheDocument();
    expect(await screen.findByText(C.overview.sellThroughByType)).toBeInTheDocument();
    expect(screen.queryByText(C.overview.collected)).toBeNull();
  });

  it("a failing weekly route shows its error, not the older chart", async () => {
    renderDashboard();
    sg1();
    server.use(http.get(`${API}/savers/insights/weeks`, () => new HttpResponse(null, { status: 500 })));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByTestId("sold-by-day-chart")).toBeNull();
    await topRows(); // the last requests are in, so none of them reach the next test
  });

  it("Top sellers: one listing type asks for that kind only", async () => {
    setSearch("kind=ITEM");
    renderDashboard();
    expect((await topRows()).map((row) => row[1])).toEqual(["Item", "Item"]);
    expect(requestsTo("/top-sellers").map((url) => url.searchParams.get("kind"))).toEqual(["ITEM"]);
  });

  it("filters update the URL, and a new URL refetches with the new period", async () => {
    renderDashboard();
    await screen.findByText("$480");
    fireEvent.change(screen.getByLabelText(C.filters.period), { target: { value: "7" } });
    expect(router.replace).toHaveBeenCalledWith("/business/savers/overview?period=7", { scroll: false });
    fireEvent.change(screen.getByLabelText(C.filters.site), { target: { value: "2" } });
    expect(router.replace).toHaveBeenLastCalledWith("/business/savers/overview?site=2", { scroll: false });

    requests.length = 0;
    setSearch("period=7&site=2&kind=BAG");
    renderDashboard();
    await waitFor(() => expect(lastRequest("/insights/overview")).toBeTruthy());
    const q = lastRequest("/insights/overview")!.searchParams;
    expect(q.get("from")).toBe(range("7").from);
    expect(q.get("siteId")).toBe("2");
    expect(q.get("kind")).toBe("BAG");
  });

  it("Group / Cluster / Territory show only for enterprise organisations and send the ids", async () => {
    const unit = (id: string, name: string) => ({ id, name, code: name, description: "", status: "active" as const });
    replaceStructure({ group: [unit("5", "North")], territory: [unit("9", "Victoria")], cluster: [unit("7", "CBD")] });

    const plain = renderDashboard();
    await screen.findByText("$480");
    expect(screen.queryByLabelText(C.filters.group)).toBeNull();
    plain.unmount();

    renderDashboard(undefined, { basePath: "/savers", enterprise: true, workflows: false });
    await screen.findByText("$480");
    fireEvent.change(screen.getByLabelText(C.filters.group), { target: { value: "5" } });
    expect(router.replace).toHaveBeenLastCalledWith("/savers/overview?group=5", { scroll: false });
    // No workflow pages on the enterprise dashboard: no List food, plain Needs attention rows.
    expect(screen.queryByText(C.listFood)).toBeNull();
    expect(screen.getByText(C.overview.attention.awaitingCollectionNow).closest("a")).toBeNull();

    requests.length = 0;
    setSearch("group=5&cluster=7&territory=9");
    renderDashboard(undefined, { basePath: "/savers", enterprise: true, workflows: false });
    await waitFor(() => expect(lastRequest("/insights/overview")).toBeTruthy());
    const q = lastRequest("/insights/overview")!.searchParams;
    expect([q.get("groupId"), q.get("clusterId"), q.get("territoryId")]).toEqual(["5", "7", "9"]);
  });

  it("Export CSV calls the overview export with the filters", async () => {
    setSearch("period=7&category=BAKERY");
    renderDashboard();
    await screen.findByText("$480");
    fireEvent.click(screen.getByRole("button", { name: C.exportCsv }));
    const r = range("7");
    await waitFor(() =>
      expect(downloadSaversCsv).toHaveBeenCalledWith(
        `/savers/insights/overview/export.csv?siteId=all&from=${r.from}&to=${r.to}&categoryKey=BAKERY`,
        `saveful-savers-overview-${r.from}-${r.to}.csv`,
      ),
    );
  });

  it("single-site organisations don't get the Sites tab", async () => {
    renderDashboard(undefined, { multiSite: false, allowedSiteIds: [1] });
    await screen.findByText("$480");
    const tabs = screen.getByRole("tablist", { name: C.tabsLabel });
    expect(within(tabs).queryByRole("tab", { name: C.tabs.sites })).toBeNull();
    expect(within(tabs).getAllByRole("tab")).toHaveLength(5);
    // Own site only: always sent, no Site filter.
    expect(screen.queryByLabelText(C.filters.site)).toBeNull();
    await waitFor(() => expect(lastRequest("/insights/overview")?.searchParams.get("siteId")).toBe("1"));
  });

  it("SAVERS_NOT_ACTIVATED → set-up link; SAVERS_MODULE_OFF → explanation", async () => {
    renderDashboard();
    server.use(http.get(`${API}/savers/insights/overview`, () => apiError(409, "SAVERS_NOT_ACTIVATED")));
    expect(await screen.findByText(C.states.notActivated)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: C.states.setUp })).toHaveAttribute("href", "/business/savers/activation");
  });

  it("SAVERS_MODULE_OFF shows the explanation", async () => {
    renderDashboard("customers");
    server.use(http.get(`${API}/savers/insights/customers`, () => apiError(403, "SAVERS_MODULE_OFF")));
    expect(await screen.findByText(C.states.moduleOff)).toBeInTheDocument();
  });
});

describe("D02 Sales & payouts", () => {
  it("renders totals, the donation banner, payment rows, the breakdown and statements", async () => {
    renderDashboard("payments");
    const p = paymentsFx.response200;
    expect(await screen.findByText(C.payments.commission("20%"))).toBeInTheDocument();
    expect(screen.getByText("−$8")).toBeInTheDocument(); // commission 800
    expect(
      screen.getByText(C.payments.donation("$0.80", p.donationRecipientName, "10%")),
    ).toBeInTheDocument();
    for (const row of p.rows) expect(screen.getByText(row.reference)).toBeInTheDocument();
    expect(screen.getAllByText(C.payments.status.ADJUSTED).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByText(p.rows[0].reference));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(C.payments.breakdownTitle(p.rows[0].reference))).toBeInTheDocument();
    expect(within(dialog).getByText("−$12.00")).toBeInTheDocument(); // adjustments −1200
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));

    const s = statementsFx.response200.rows[0];
    const downloads = await screen.findAllByRole("button", { name: C.payments.download });
    fireEvent.click(downloads[0]);
    await waitFor(() =>
      expect(downloadSaversCsv).toHaveBeenCalledWith(
        `/savers/statements/${s.id}/export.csv`,
        `saveful-savers-statement-${s.period}-${s.currency}.csv`,
      ),
    );
  });

  it("shows the site's time and the order's own commission rate", async () => {
    renderDashboard("payments");
    const [first, ...rest] = paymentsFx.response200.rows;
    const perth = { ...first, date: "2026-12-03T06:42:00.000Z", siteTimezone: "Australia/Perth", commissionBps: 1800 };
    server.use(
      http.get(`${API}/savers/payments`, () =>
        HttpResponse.json({ ...paymentsFx.response200, rows: [perth, ...rest.map((row) => ({ ...row, commissionBps: 2000 }))] }),
      ),
    );
    expect(await screen.findByText("3 Dec 2:42pm")).toBeInTheDocument();
    fireEvent.click(screen.getByText(first.reference));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(C.payments.commission("18%"))).toBeInTheDocument();
    // Two rates in the period: the totals strip names none.
    const strip = screen.getByTestId("payments-totals");
    expect(strip).toHaveTextContent(C.payments.columns.commission);
    expect(strip).not.toHaveTextContent("%");
  });

  it("names a commission rate in the totals only when every payment had it", () => {
    const row = (commissionBps?: number) => ({ ...paymentsFx.response200.rows[0], commissionBps }) as unknown as PaymentRow;
    expect(commissionRate([row(), row()], 2, 2000)).toBe(2000);
    expect(commissionRate([row(1800), row(1800)], 2, 2000)).toBe(1800);
    expect(commissionRate([row(1800), row(2000)], 2, 2000)).toBeNull();
    expect(commissionRate([row(1800), row(1800)], 60, 2000)).toBeNull();
    expect(commissionRate([row(2000), row(2000)], 60, 2000)).toBe(2000);
  });

  it("status filter and paging go in the URL; the CSV export sends status and no page", async () => {
    setSearch("status=FAILED&page=2");
    renderDashboard("payments");
    await screen.findByText(paymentsFx.response200.rows[0].reference);
    const q = lastRequest("/savers/payments")!.searchParams;
    expect(q.get("status")).toBe("FAILED");
    expect(q.get("page")).toBe("2");
    expect(q.has("kind")).toBe(false);

    fireEvent.change(screen.getByLabelText(C.filters.status), { target: { value: "PAID" } });
    expect(router.replace).toHaveBeenLastCalledWith("/business/savers/payments?status=PAID", { scroll: false });

    fireEvent.click(screen.getByRole("button", { name: C.exportCsv }));
    const r = range();
    await waitFor(() =>
      expect(downloadSaversCsv).toHaveBeenCalledWith(
        `/savers/payments/export.csv?siteId=all&from=${r.from}&to=${r.to}&status=FAILED`,
        `saveful-savers-payments-${r.from}-${r.to}.csv`,
      ),
    );
  });
});

describe("D03 Sites", () => {
  it("renders summary, the table with the All sites row, and Excel has the same rows", async () => {
    renderDashboard("sites");
    const s = sitesFx.response200;
    expect(
      await screen.findByText((text) => text.startsWith(C.sites.summary(s.summary.sitesSold, s.rows.length, s.summary.sitesDonated))),
    ).toBeInTheDocument();
    const table = screen.getByTestId("sites-table");
    await within(table).findByText(C.sites.allSites);
    const domRows = within(table)
      .getAllByRole("row")
      .slice(1)
      .map((tr) => within(tr).getAllByRole("cell").map((td) => td.textContent));
    expect(domRows.slice(0, s.rows.length)).toEqual(s.rows.map((row) => siteCells(row, "AUD")));

    fireEvent.click(screen.getByRole("button", { name: C.sites.downloadExcel }));
    const [, sheets] = vi.mocked(downloadSaversExcel).mock.calls[0];
    expect(sheets[0].rows).toEqual(domRows);
    expect(sheets[0].header).toEqual(
      within(table).getAllByRole("columnheader").map((th) => th.textContent),
    );
  });

  it("All sites shows the API's collected rate, and a dash from a server that has none", async () => {
    const total = async () => {
      const table = await screen.findByTestId("sites-table");
      const row = (await within(table).findByText(C.sites.allSites)).closest("tr")!;
      return within(row).getAllByRole("cell")[4].textContent;
    };
    const before = renderDashboard("sites");
    expect(await total()).toBe("—");
    before.unmount();
    renderDashboard("sites");
    sg1();
    expect(await total()).toBe("97%");
  });

  it("has no Listing type filter, and a type left in the URL never narrows it", async () => {
    setSearch("kind=BAG");
    renderDashboard("sites");
    await screen.findByTestId("sites-table");
    expect(screen.queryByLabelText(C.filters.listingType)).toBeNull();
    expect(lastRequest("/insights/sites")!.searchParams.has("kind")).toBe(false);
    expect(screen.queryByRole("link", { name: C.listFood })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: C.exportCsv }));
    await waitFor(() => expect(downloadSaversCsv).toHaveBeenCalled());
    expect(vi.mocked(downloadSaversCsv).mock.calls[0][0]).not.toContain("kind=");
  });

  it("sort goes in the URL and is sent", async () => {
    setSearch("sort=SELL_THROUGH");
    renderDashboard("sites");
    await waitFor(() => expect(lastRequest("/insights/sites")?.searchParams.get("sort")).toBe("SELL_THROUGH"));
  });

  it("SAVERS_MULTI_SITE_ONLY shows the multi-site message", async () => {
    renderDashboard("sites");
    server.use(http.get(`${API}/savers/insights/sites`, () => apiError(403, "SAVERS_MULTI_SITE_ONLY")));
    expect(await screen.findByText(/more than one site/)).toBeInTheDocument();
  });
});

describe("Listings, Customers, Food donated", () => {
  it("Listings: windows, top sellers and the listings table", async () => {
    renderDashboard("listing-sales");
    expect(await screen.findByText(C.listings.soldByWindow)).toBeInTheDocument();
    const table = await screen.findByTestId("listings-table");
    expect(within(table).getByText(listingsFx.response200Active.rows[0].name)).toBeInTheDocument();
    expect(lastRequest("/savers/listings")?.searchParams.get("tab")).toBe("ACTIVE");
  });

  it("Listings: All sites asks for every site and names each row's site", async () => {
    // A site picked earlier in the workflow pages must not narrow the dashboard.
    window.localStorage.setItem("saveful_savers_site_1", "2");
    renderDashboard("listing-sales");
    const table = await screen.findByTestId("listings-table");
    expect(lastRequest("/savers/listings")!.searchParams.has("siteId")).toBe(false);
    expect(screen.getByTestId("listings-scope")).toHaveTextContent(C.listings.scope("All sites"));
    expect(within(table).getByRole("columnheader", { name: C.listings.site })).toBeInTheDocument();
    expect(within(table).getAllByText("Melbourne").length).toBeGreaterThan(0);
  });

  it("Listings: one site is sent and named", async () => {
    setSearch("site=2");
    renderDashboard("listing-sales");
    const table = await screen.findByTestId("listings-table");
    expect(lastRequest("/savers/listings")!.searchParams.get("siteId")).toBe("2");
    expect(screen.getByTestId("listings-scope")).toHaveTextContent(C.listings.scope("Sydney"));
    expect(within(table).queryByRole("columnheader", { name: C.listings.site })).toBeNull();
  });

  it("Listings: a failed Top sellers request shows an error, and retry loads it", async () => {
    renderDashboard("listing-sales");
    // One of the two kinds failing is enough: half a list would look complete.
    server.use(
      http.get(`${API}/savers/insights/top-sellers`, ({ request }) =>
        new URL(request.url).searchParams.get("kind") === "ITEM"
          ? new HttpResponse(null, { status: 500 })
          : HttpResponse.json(OLD.top),
      ),
    );
    const alert = await screen.findByRole("alert");
    expect(screen.queryByTestId("top-sellers-table")).toBeNull();
    server.use(http.get(`${API}/savers/insights/top-sellers`, () => HttpResponse.json(topFx.response200)));
    fireEvent.click(within(alert).getByRole("button", { name: saversCopy.retry }));
    expect(await screen.findByTestId("top-sellers-table")).toBeInTheDocument();
  });

  it("Customers: aggregate figures only", async () => {
    renderDashboard("customers");
    const c = customersFx.response200;
    expect(await screen.findByText(C.customers.ofBuyers(`${c.firstTime.pct}%`))).toBeInTheDocument();
    expect(screen.getByText("$8.00")).toBeInTheDocument();
    expect(screen.getByText(C.customers.privacy)).toBeInTheDocument();
  });

  it("Food donated: totals and rows with the category label", async () => {
    renderDashboard("food-donated");
    const table = await screen.findByTestId("donations-table");
    for (const row of donationsFx.response200.rows) expect(within(table).getByText(row.recipientName)).toBeInTheDocument();
    expect(screen.getByText("14 kg")).toBeInTheDocument();
  });

  it("an unknown tab is not found", () => {
    expect(() => renderSavers(<SaversDashboard slug="nope" />)).toThrow("notFound");
  });
});
