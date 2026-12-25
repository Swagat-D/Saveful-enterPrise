/** PM3: D08 seller reporting, its filters and files, the fees, and the links in emails (scenario 11 of TESTING.md). */
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ReportsScreen } from "@/components/sell-more/reports/ReportsScreen";
import { landingPath, SellMoreRouter } from "@/components/sell-more/SellMoreRouter";
import type { SellMoreWorkspaceValue } from "@/components/sell-more/SellMoreWorkspace";
import { SellerOrdersScreen } from "@/components/sell-more/sell/SellerOrdersScreen";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import {
  DEFAULT_REPORT_FILTERS,
  parseReportFilters,
  patchReport,
  rateLabel,
  recentMonths,
  reportSearch,
  toReportQuery,
} from "@/lib/sell-more/reports";
import type { ReportOrderRow, ReportOverview, SellMoreFees } from "@/lib/sellMoreTypes";
import { API, server } from "@/test/msw/server";
import { resetNav, router, setPathname, setSearch } from "@/test/savers/navMock";
import { cartons, OFFER, ORDER, paged, renderSellMore, SETUP } from "@/test/sell-more/harness";

vi.mock("next/navigation", () => import("@/test/savers/navMock"));
vi.mock("@/lib/sellMoreFlag", async (original) => ({
  ...(await original<typeof import("@/lib/sellMoreFlag")>()),
  SELL_MORE_MODE: "on",
  SELL_MORE_ENABLED: true,
  SELL_MORE_ADMIN_ONLY: false,
}));

const FEES: SellMoreFees = {
  month: "2026-12",
  commissionMinor: 96400,
  monthlyFeeMinor: 9900,
  covered: true,
  topUpMinor: 0,
  taxMinor: 0,
  totalChargedMinor: 96400,
  card: { last4: "4417" },
  invoicedMonthly: false,
  overdueMinor: 0,
  currency: "AUD",
  actions: ["SAVE_CARD"],
};
const ROW: ReportOrderRow = {
  id: "ord_1",
  reference: "SM-1042",
  buyer: "Green Leaf Catering",
  title: "Greek Yoghurt 1 kg",
  batchNumber: "L2391",
  siteName: "Port Melbourne",
  quantity: cartons(40),
  weightKg: 480,
  goodsMinor: 48000,
  commissionMinor: 4800,
  currency: "AUD",
  status: "INVOICED",
  statusLabel: "Invoiced",
  createdAt: "2026-12-12T01:00:00.000Z",
  completedAt: null,
};
/** The numbers of the D08 picture. */
const OVERVIEW: ReportOverview = {
  period: { from: "2026-11-14", to: "2026-12-13" },
  timezone: "Australia/Melbourne",
  currency: "AUD",
  salesMinor: 964000,
  salesChangeMinor: 312000,
  commissionMinor: 96400,
  youKeepMinor: 867600,
  commissionLabel: "10%",
  ordersCompleted: 14,
  partDeliveries: 2,
  foodSoldKg: 2480,
  unknownWeightUnits: 0,
  sellThroughPercent: 78,
  buyers: 9,
  repeatBuyers: 4,
  weeks: [
    { from: "2026-11-17", salesMinor: 118000 },
    { from: "2026-11-24", salesMinor: 204000 },
    { from: "2026-12-01", salesMinor: 316000 },
    { from: "2026-12-08", salesMinor: 326000 },
  ],
  outcomes: [
    { key: "BUSINESSES", label: "Sold to businesses", kg: 2480, unknownWeightUnits: 0 },
    { key: "SAVERS", label: "Sold to the public (Savers)", kg: 190, unknownWeightUnits: 0 },
    { key: "CONNECT", label: "Donated (Saveful Connect)", kg: 320, unknownWeightUnits: 0 },
    { key: "RECORDED", label: "Recorded (Make Food Count)", kg: 60, unknownWeightUnits: 0 },
  ],
  fees: FEES,
  recentOrders: [ROW, { ...ROW, id: "ord_2", reference: "SM-1027", goodsMinor: 54000, commissionMinor: null, status: "CANCELLED", statusLabel: "Cancelled" }],
  attention: [
    { key: "OFFERS", count: 2, target: null },
    { key: "ORDERS_TO_CONFIRM", count: 1, target: null },
    { key: "AWAITING_BUYER", count: 1, target: null },
    { key: "PRICE_NEEDED", count: 1, target: null },
    { key: "FEES_UNPAID", count: 0, target: null },
  ],
};
const ORDERS = {
  ...paged([ROW]),
  totals: { ordersCompleted: 14, salesMinor: 964000, commissionMinor: 96400, youKeepMinor: 867600, foodSoldKg: 2480 },
  period: OVERVIEW.period,
  timezone: OVERVIEW.timezone,
  currency: "AUD",
};
const BUYERS = {
  ...paged([
    { id: "41", name: "Harbour Wholesale", businessType: "WHOLESALER", businessTypeLabel: "Wholesaler", orders: 3, salesMinor: 760000, foodKg: 1200, repeat: true, lastOrderAt: "2026-12-10T01:00:00.000Z", currency: "AUD" },
  ]),
  totals: { buyers: 1, repeatBuyers: 1 },
  period: OVERVIEW.period,
  timezone: OVERVIEW.timezone,
  currency: "AUD",
};

const asked = vi.fn();
function mockReports(overview: ReportOverview = OVERVIEW) {
  server.use(
    http.get(`${API}/sell-more/reports/overview`, ({ request }) => {
      asked(new URL(request.url).searchParams);
      return HttpResponse.json(overview);
    }),
    http.get(`${API}/sell-more/reports/buyers`, () => HttpResponse.json(BUYERS)),
    http.get(`${API}/sell-more/reports/orders`, ({ request }) => {
      asked(new URL(request.url).searchParams);
      return HttpResponse.json(ORDERS);
    }),
  );
}

beforeEach(() => {
  resetNav();
  setPathname("/business/sell-more/overview");
  asked.mockReset();
  mockReports();
});

describe("the filters", () => {
  it("live in the address, and come back out of it", () => {
    const filters = patchReport({ ...DEFAULT_REPORT_FILTERS, page: 3 }, { buyer: "41", categoryKey: "DAIRY" });
    expect(filters.page).toBe(1);
    const search = reportSearch(filters);
    expect(parseReportFilters(new URLSearchParams(search))).toEqual(filters);
    expect(reportSearch(DEFAULT_REPORT_FILTERS)).toBe("");
  });

  it("send structure filters only for an enterprise, and always a site user's own site", () => {
    const filters = { ...DEFAULT_REPORT_FILTERS, groupId: 5, site: 9 as const };
    expect(toReportQuery(filters, { today: "2026-12-13", enterprise: false, lockedSiteId: 1 })).toEqual({ from: "2026-11-14", to: "2026-12-13", siteId: 1 });
    expect(toReportQuery(filters, { today: "2026-12-13", enterprise: true })).toMatchObject({ siteId: 9, groupId: 5 });
  });

  it("read a flat rate, and leave brackets out of the labels", () => {
    expect(rateLabel("10%")).toBe("10%");
    expect(rateLabel("10% up to $5,000, then 5%")).toBeNull();
    expect(recentMonths("2026-01", 3)).toEqual(["2026-01", "2025-12", "2025-11"]);
  });
});

describe("D08 Overview", () => {
  it("shows the design's figures as the server sent them", async () => {
    renderSellMore(<ReportsScreen tab="overview" />);
    expect(await screen.findByText("$9,640")).toBeInTheDocument();
    expect(screen.getByText("$8,676")).toBeInTheDocument();
    expect(screen.getByText("After 10% commission")).toBeInTheDocument();
    expect(screen.getByText("+$3,120 vs prior 30 days ↗")).toBeInTheDocument();
    expect(screen.getByText("2 part deliveries")).toBeInTheDocument();
    expect(screen.getByText("78%")).toBeInTheDocument();
    expect(screen.getByText("4 repeat")).toBeInTheDocument();
    expect(screen.getByText("$99 · covered")).toBeInTheDocument();
    expect(screen.getByText("Charged to card ending 4417")).toBeInTheDocument();
    expect(within(screen.getByTestId("sales-by-week")).getByText("$3,260")).toBeInTheDocument();
    // No commission on a cancelled order.
    const cancelled = within(screen.getByTestId("recent-orders")).getByText("SM-1027").closest("tr");
    expect(within(cancelled as HTMLElement).getByText("–")).toBeInTheDocument();
  });

  it("opens the matching list from every row that needs attention", async () => {
    renderSellMore(<ReportsScreen tab="overview" />);
    const link = async (name: RegExp) => (await screen.findByRole("link", { name })).getAttribute("href");
    expect(await link(/Offers to answer/)).toBe("/business/sell-more/enquiries?show=answer");
    expect(await link(/Orders to confirm/)).toBe("/business/sell-more/orders?show=confirm");
    expect(await link(/Deliveries awaiting buyer/)).toBe("/business/sell-more/orders?show=awaiting");
    expect(await link(/Listings needing a new price/)).toBe("/business/sell-more/listings?show=price");
    expect(await link(/Unpaid fees/)).toBe("/business/sell-more/fees#invoices");
  });

  it("hides fees from a site admin and keeps them to their own site", async () => {
    mockReports({ ...OVERVIEW, fees: null });
    renderSellMore(<ReportsScreen tab="overview" />, { siteOnly: true, allowedSiteIds: [1], setup: { ...SETUP, actions: [] } });
    expect(await screen.findByText("$9,640")).toBeInTheDocument();
    expect(screen.queryByText("Fees this month")).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Fees & invoices" })).not.toBeInTheDocument();
    expect((asked.mock.calls[0]?.[0] as URLSearchParams).get("siteId")).toBe("1");
  });

  it("explains itself to a person without reports", async () => {
    renderSellMore(<ReportsScreen tab="overview" />, { reports: false });
    expect(await screen.findByText(sellMoreCopy.reports.noAccessTitle)).toBeInTheDocument();
    expect(asked).not.toHaveBeenCalled();
  });
});

describe("the other tabs", () => {
  it("show the server's totals above the rows, and send the chosen buyer", async () => {
    setSearch("buyer=41&page=2");
    renderSellMore(<ReportsScreen tab="orders" />);
    expect(await screen.findByText("$9,640")).toBeInTheDocument();
    expect(within(screen.getByTestId("orders-report")).getByText("Green Leaf Catering")).toBeInTheDocument();
    const params = asked.mock.calls[0]?.[0] as URLSearchParams;
    expect(params.get("buyer")).toBe("41");
    expect(params.get("page")).toBe("2");
  });

  it("keep the filters when a buyer's orders are opened", async () => {
    setSearch("period=90");
    renderSellMore(<ReportsScreen tab="buyers" />);
    const link = await screen.findByRole("link", { name: sellMoreCopy.reports.seeBuyerOrders("Harbour Wholesale") });
    expect(link).toHaveAttribute("href", "/business/sell-more/offers-orders?period=90&buyer=41");
  });
});

describe("Fees & invoices", () => {
  const overdue: SellMoreFees = { ...FEES, overdueMinor: 5280, actions: ["PAY_NOW", "SAVE_CARD"] };
  const charge = { id: "chg_1", kind: "COMMISSION", orderReference: "SM-1042", month: "2026-12", amountMinor: 4800, taxMinor: 480, totalMinor: 5280, status: "RETRYING", nextTryAt: "2026-12-16T01:00:00.000Z", invoiceUrl: "https://pay.example.test/i/1", currency: "AUD", createdAt: "2026-12-13T01:00:00.000Z" };

  it("pays an overdue fee once, and says when the card is refused again", async () => {
    const keys: (string | null)[] = [];
    server.use(
      http.get(`${API}/sell-more/fees`, () => HttpResponse.json(overdue)),
      http.get(`${API}/sell-more/fees/charges`, () => HttpResponse.json(paged([charge]))),
      http.post(`${API}/sell-more/fees/pay-now`, ({ request }) => {
        keys.push(request.headers.get("Idempotency-Key"));
        return HttpResponse.json(overdue);
      }),
    );
    renderSellMore(<ReportsScreen tab="fees" />);
    expect(await screen.findByText(sellMoreCopy.fees.overdueTitle("$52.80"))).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: /Open the invoice/ })).toHaveAttribute("href", charge.invoiceUrl);
    fireEvent.click(screen.getByRole("button", { name: sellMoreCopy.fees.payNow }));
    const confirm = within(await screen.findByRole("dialog")).getByRole("button", { name: sellMoreCopy.fees.payNow });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    expect(await screen.findByText(sellMoreCopy.fees.refused)).toBeInTheDocument();
    expect(keys).toHaveLength(1);
    expect(keys[0]).toBeTruthy();
  });

  it("offers no payment to a person who may only look", async () => {
    server.use(
      http.get(`${API}/sell-more/fees`, () => HttpResponse.json({ ...overdue, actions: [] })),
      http.get(`${API}/sell-more/fees/charges`, () => HttpResponse.json(paged([]))),
    );
    renderSellMore(<ReportsScreen tab="fees" />, { viewOnly: true, setup: { ...SETUP, actions: [] } });
    expect(await screen.findByText(sellMoreCopy.fees.emptyTitle)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: sellMoreCopy.fees.payNow })).not.toBeInTheDocument();
  });
});

describe("lists narrowed to what waits", () => {
  it("shows only the orders to confirm, and the way back to all", async () => {
    setSearch("show=confirm");
    server.use(
      http.get(`${API}/sell-more/orders`, () =>
        HttpResponse.json({
          ...paged([
            { ...ORDER, id: "a", reference: "SM-1", role: "SELLER", status: "REQUESTED", statusLabel: "New request" },
            { ...ORDER, id: "b", reference: "SM-2", role: "SELLER", status: "CONFIRMED", statusLabel: "Confirmed" },
          ]),
          counts: { active: 2, completed: 0 },
        }),
      ),
    );
    renderSellMore(<SellerOrdersScreen />);
    expect(await screen.findByText(/SM-1 ·/)).toBeInTheDocument();
    expect(screen.queryByText(/SM-2 ·/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: sellMoreCopy.reports.showAll }));
    expect(router.replace).toHaveBeenCalledWith("/business/sell-more/orders", { scroll: false });
  });
});

describe("where links lead", () => {
  const ws = (patch: Partial<SellMoreWorkspaceValue>) =>
    ({ setup: SETUP, headOffice: false, viewOnly: false, sells: true, buys: true, reports: true, ...patch }) as SellMoreWorkspaceValue;

  it("starts with the reports for a person who may see them", () => {
    expect(landingPath(ws({}))).toBe("/overview");
    expect(landingPath(ws({ reports: false }))).toBe("/listings");
    expect(landingPath(ws({ sells: false }))).toBe("/market");
    expect(landingPath(ws({ sells: false, buys: false }))).toBe("/overview");
  });

  it.each([
    ["orders", "order=ord_9", "/orders/ord_9"],
    ["purchases", "order=ord_9", "/purchases/ord_9"],
    ["offers", "thread=thr_9", "/threads/thr_9"],
    ["inventory", "listing=lst_9", "/listings/lst_9"],
    ["recalls", "recall=rec_9", "/recalls/rec_9"],
  ])("opens the record an email links to: %s?%s", async (section, query, path) => {
    setSearch(query);
    renderSellMore(<SellMoreRouter path={[section]} />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(`/business/sell-more${path}`));
  });

  it("opens an offer on the side this business is on", async () => {
    setSearch("offer=off_1");
    server.use(http.get(`${API}/sell-more/offers/off_1`, () => HttpResponse.json({ ...OFFER, role: "SELLER", turn: "BUYER" })));
    renderSellMore(<SellMoreRouter path={["offers"]} />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/business/sell-more/enquiries/off_1"));
  });
});
