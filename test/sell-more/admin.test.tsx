/** PM4: Saveful's Sell More pages (D09, D11): figures, decisions with a reason, charges, recalls and market settings. */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminSellMorePanel } from "@/components/sell-more/admin/AdminSellMoreScreen";
import { D09 } from "@/components/sell-more/admin/FeesSettingsTab";
import { D11 } from "@/components/sell-more/admin/MarketplaceTab";
import { adminHref, changedValues, changeText, firstDay, isAdminSection, parseDates, plannedOn, valuesOn } from "@/lib/sell-more/admin";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import type { AdminBusiness, AdminCharge, AdminListing, AdminOrder, SellMoreAdminOverview, SellMoreMarket } from "@/lib/sellMoreTypes";
import { API, server } from "@/test/msw/server";
import { resetNav, router, setPathname, setSearch } from "@/test/savers/navMock";
import { BUYER, cartons, ORDER, paged } from "@/test/sell-more/harness";

vi.mock("next/navigation", () => import("@/test/savers/navMock"));
vi.mock("@/lib/sellMoreFlag", async (original) => ({
  ...(await original<typeof import("@/lib/sellMoreFlag")>()),
  SELL_MORE_MODE: "on",
  SELL_MORE_ENABLED: true,
  SELL_MORE_ADMIN_ONLY: false,
}));

const T = sellMoreCopy.admin;
const ADMIN_API = `${API}/admin/sell-more`;

/** The numbers of the D11 picture. */
const OVERVIEW: SellMoreAdminOverview = {
  salesMinor: 18240000,
  changePercent: 18,
  revenueMinor: 1912000,
  commissionMinor: 1793000,
  feesMinor: 119000,
  completedOrders: 214,
  partDeliveries: 11,
  foodSoldKg: 48200,
  sellers: 38,
  payingSellers: 21,
  buyers: 112,
  repeatBuyers: 64,
  weeks: [{ from: "2026-12-07", salesMinor: 4200000 }],
  categories: [{ key: "DAIRY_EGGS", label: "Dairy & Eggs", salesMinor: 6100000, percent: 33 }],
  checks: [
    { key: "AWAITING_APPROVAL", count: 6 },
    { key: "FAILED_CHARGES", count: 2 },
    { key: "STUCK_ORDERS", count: 1 },
  ],
  topSellers: [
    {
      organisationId: 7,
      name: "Harvest Fresh Group",
      businessType: "MANUFACTURER",
      businessTypeLabel: "Manufacturer",
      salesMinor: 2140000,
      orders: 26,
      foodSoldKg: 6200,
      commissionMinor: 171200,
      monthlyFeeMinor: 0,
      topUpMinor: 0,
      covered: true,
      monthlyFeeLabel: "$0 (agreed)",
    },
  ],
  period: { from: "2026-11-14", to: "2026-12-13" },
  timezone: "Australia/Melbourne",
  market: "AU",
  currency: "AUD",
  unknownWeightUnits: 0,
};

const BUSINESS: AdminBusiness = {
  organisationId: 7,
  name: "Fresh Valley Dairy",
  abn: "51824753556",
  abnValid: true,
  status: "PENDING",
  roles: { seller: true, buyer: false },
  businessType: "MANUFACTURER",
  submittedAt: "2026-12-10T01:00:00.000Z",
  reviewedAt: null,
  reason: null,
  actions: ["APPROVE", "REJECT"],
  organisationType: "SINGLE",
  gstRegistered: true,
  contactName: "Jo Taylor",
  contactPhone: "03 9555 0142",
  contactEmail: "jo@example.test",
  foodRegistrations: [{ state: "VIC", number: "R-100" }],
  sites: [{ siteId: 1, name: "Dandenong", state: "VIC", address: "1 Dairy Rd", active: true }],
  moduleOn: true,
  card: { last4: "4417" },
  termsVersion: "2026-12",
  termsAcceptedAt: "2026-12-10T01:00:00.000Z",
  createdAt: "2026-11-10T01:00:00.000Z",
  reviewedBy: null,
  feesOverdue: false,
  steps: [],
  liveListings: 0,
  openOrders: 0,
  cancelledOrders: 0,
};

const LISTING: AdminListing = {
  id: "lst_1",
  title: "Greek Yoghurt 1 kg",
  organisationId: 7,
  organisationName: "Fresh Valley Dairy",
  sellerName: "Fresh Valley Dairy",
  nameHidden: true,
  batchNumber: "L2391",
  categoryKey: "DAIRY_EGGS",
  foodUse: "HUMAN",
  status: "LIVE",
  statusLabel: "Live",
  total: cartons(800),
  available: cartons(240),
  savingPercent: 33,
  savingHidden: false,
  flags: 0,
  currency: "AUD",
  publishedAt: "2026-12-12T01:00:00.000Z",
  endsAt: "2027-01-10T12:00:00.000Z",
  actions: ["REMOVE"],
};

const CHARGE: AdminCharge = {
  id: "chg_1",
  kind: "COMMISSION",
  description: "Commission on SM-1042",
  orderId: "ord_1",
  orderReference: "SM-1042",
  month: "2026-12",
  amountMinor: 4800,
  taxMinor: 480,
  totalMinor: 5280,
  currency: "AUD",
  status: "FAILED",
  nextTryAt: null,
  invoiceUrl: null,
  createdAt: "2026-12-12T01:00:00.000Z",
  paidAt: null,
  organisationId: 7,
  businessName: "Fresh Valley Dairy",
  attempts: 3,
  failureReason: "Your card was declined.",
  creditedMinor: 0,
  note: null,
  actions: ["RETRY", "WAIVE", "CREDIT"],
};

const VALUES: NonNullable<SellMoreMarket["current"]> = {
  onboardingFeeMinor: 0,
  monthlyFeeMinor: 9900,
  freeMonths: 0,
  commission: { calc: "FLAT", rateBps: 1000, tiers: [] },
  minimumOrderMinor: 25000,
  savingLimitPercent: 70,
  answerHours: 24,
  maxRounds: 3,
  confirmBusinessDays: 5,
  holidays: ["2027-01-26"],
  notHumanEnabled: false,
  effectiveFrom: "2026-11-30T13:00:00.000Z",
  reason: "Launch",
  openRequestLimit: 20,
  notHumanStates: [],
  notHumanBusinessTypes: [],
  termsVersion: "2026-12",
  termsUrl: null,
  exampleOrder: { goodsMinor: 800000, commissionMinor: 80000 },
};
const MARKET: SellMoreMarket = {
  code: "AU",
  name: "Australia",
  currency: "AUD",
  taxName: "GST",
  taxRateBps: 1000,
  timezone: "Australia/Melbourne",
  status: "LIVE",
  feesActive: true,
  current: VALUES,
  scheduled: [],
};
const NOT_SET_UP: SellMoreMarket = { ...MARKET, code: "UK", name: "UK", currency: "GBP", taxName: "VAT", timezone: "Europe/London", status: "DRAFT", feesActive: false, current: null };

const requests = vi.fn();
const posted = (path: string, answer: unknown) =>
  http.post(`${ADMIN_API}${path}`, async ({ request }) => {
    requests(new URL(request.url).pathname.split("/sell-more")[1], await request.json(), request.headers.get("Idempotency-Key"));
    return typeof answer === "function" ? (answer as () => Response)() : HttpResponse.json(answer as object);
  });

beforeEach(() => {
  resetNav();
  requests.mockClear();
  setPathname("/admin/sell-more");
  window.sessionStorage.clear();
});

const typeReason = (text = "Checked by phone") => fireEvent.change(screen.getByLabelText(T.decide.reason), { target: { value: text } });
const inDialog = () => within(screen.getByRole("dialog"));

describe("addresses", () => {
  it("knows its own tabs only", () => {
    for (const tab of ["marketplace", "businesses", "listings", "orders", "recalls", "fees-settings", "charges"]) expect(isAdminSection(tab)).toBe(true);
    expect(isAdminSection("anything")).toBe(false);
    expect(adminHref()).toBe("/admin/sell-more");
    expect(adminHref("orders", { check: "DISPUTES", q: "", page: null })).toBe("/admin/sell-more/orders?check=DISPUTES");
  });
});

describe("D11 marketplace", () => {
  it("shows the server's figures and leads every check to its list", async () => {
    server.use(
      http.get(`${ADMIN_API}/overview`, () => HttpResponse.json(OVERVIEW)),
      http.get(`${ADMIN_API}/markets`, () => HttpResponse.json([MARKET])),
    );
    render(<AdminSellMorePanel section="marketplace" />);
    expect(await screen.findByText("$182,400")).toBeInTheDocument();
    expect(screen.getByText("$17,930 commission + $1,190 fees")).toBeInTheDocument();
    expect(screen.getByText("$0 (agreed)")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: new RegExp(D11.rows.AWAITING_APPROVAL ?? "") })).toHaveAttribute("href", "/admin/sell-more/businesses?status=PENDING");
    expect(screen.getByRole("link", { name: new RegExp(T.overview.stuck) })).toHaveAttribute("href", "/admin/sell-more/orders?check=STUCK_ORDERS");
  });
});

describe("businesses", () => {
  beforeEach(() => {
    setPathname("/admin/sell-more/businesses");
    setSearch("business=7");
    server.use(
      http.get(`${ADMIN_API}/markets/AU/settings`, () => HttpResponse.json(MARKET)),
      http.get(`${ADMIN_API}/overrides`, () => HttpResponse.json([])),
    );
  });

  it("approves only with a reason, and once", async () => {
    server.use(
      http.get(`${ADMIN_API}/businesses/7`, () => HttpResponse.json(BUSINESS)),
      posted("/businesses/7/approve", { ...BUSINESS, status: "APPROVED", actions: ["SUSPEND"] }),
    );
    render(<AdminSellMorePanel section="businesses" />);
    fireEvent.click(await screen.findByRole("button", { name: T.businesses.approve }));
    const approve = inDialog().getByRole("button", { name: T.businesses.approve });
    fireEvent.click(approve);
    expect(await screen.findByText(T.decide.reasonNeeded)).toBeInTheDocument();
    expect(requests).not.toHaveBeenCalled();
    typeReason();
    fireEvent.click(approve);
    fireEvent.click(approve);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(requests).toHaveBeenCalledTimes(1);
    expect(requests.mock.calls[0]?.slice(0, 2)).toEqual(["/businesses/7/approve", { reason: "Checked by phone" }]);
    expect(await screen.findByRole("button", { name: T.businesses.suspend })).toBeInTheDocument();
  });

  it("moves a seller to a monthly invoice from tomorrow, so it can sell without a card", async () => {
    const terms = vi.fn();
    server.use(
      http.get(`${ADMIN_API}/businesses/7`, () => HttpResponse.json({ ...BUSINESS, card: null, status: "APPROVED", actions: ["SUSPEND"] })),
      http.post(`${API}/admin/organisations/7/sell-more-terms`, async ({ request }) => {
        terms(await request.json());
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    render(<AdminSellMorePanel section="businesses" />);
    expect(await screen.findByText(T.businesses.byCard)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: T.businesses.toInvoice }));
    typeReason("Test seller");
    fireEvent.click(inDialog().getByRole("button", { name: T.businesses.toInvoice }));
    await waitFor(() => expect(terms).toHaveBeenCalledTimes(1));
    expect(terms).toHaveBeenCalledWith({ invoicedMonthly: true, effectiveFrom: firstDay(MARKET), reason: "Test seller" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("has no fee choice for a business that only buys", async () => {
    server.use(http.get(`${ADMIN_API}/businesses/7`, () => HttpResponse.json({ ...BUSINESS, roles: { seller: false, buyer: true } })));
    render(<AdminSellMorePanel section="businesses" />);
    expect(await screen.findByRole("button", { name: T.businesses.approve })).toBeInTheDocument();
    expect(screen.queryByText(T.businesses.paysBy)).not.toBeInTheDocument();
  });

  it("asks twice before suspending and keeps the reason when going back", async () => {
    server.use(
      http.get(`${ADMIN_API}/businesses/7`, () => HttpResponse.json({ ...BUSINESS, status: "APPROVED", actions: ["SUSPEND"] })),
      posted("/businesses/7/suspend", { ...BUSINESS, status: "SUSPENDED", actions: ["UNSUSPEND"] }),
    );
    render(<AdminSellMorePanel section="businesses" />);
    fireEvent.click(await screen.findByRole("button", { name: T.businesses.suspend }));
    typeReason("Unsafe food");
    fireEvent.click(inDialog().getByRole("button", { name: T.decide.next }));
    expect(await screen.findByText(T.decide.sureTitle)).toBeInTheDocument();
    expect(requests).not.toHaveBeenCalled();
    fireEvent.click(inDialog().getByRole("button", { name: sellMoreCopy.back }));
    expect(screen.getByLabelText(T.decide.reason)).toHaveValue("Unsafe food");
    fireEvent.click(inDialog().getByRole("button", { name: T.decide.next }));
    fireEvent.click(inDialog().getByRole("button", { name: T.businesses.suspend }));
    await waitFor(() => expect(requests).toHaveBeenCalledTimes(1));
  });
});

describe("listings", () => {
  it("removes a listing with a reason and a second question", async () => {
    setPathname("/admin/sell-more/listings");
    server.use(
      http.get(`${ADMIN_API}/listings`, () => HttpResponse.json(paged([LISTING]))),
      posted("/listings/lst_1/remove", { ...LISTING, status: "REMOVED", statusLabel: "Removed", actions: [] }),
    );
    render(<AdminSellMorePanel section="listings" />);
    fireEvent.click(await screen.findByRole("button", { name: T.listings.removeOf(LISTING.title) }));
    typeReason("Wrong allergens");
    fireEvent.click(inDialog().getByRole("button", { name: T.decide.next }));
    fireEvent.click(inDialog().getByRole("button", { name: T.listings.remove }));
    await waitFor(() => expect(requests).toHaveBeenCalledWith("/listings/lst_1/remove", { reason: "Wrong allergens" }, null));
  });
});

describe("orders", () => {
  const order: AdminOrder = {
    ...ORDER,
    role: "SELLER",
    other: BUYER,
    productId: "prd_1",
    commission: { amountMinor: 4800, state: "FAILED", text: "$48 (10%)" },
    sellerOrganisationId: 7,
    sellerName: "Fresh Valley Dairy",
    sellerContact: { name: "Jo Taylor", phone: "03 9555 0142", email: "jo@example.test" },
    buyerOrganisationId: 9,
    buyerName: "Harbour Wholesale",
    buyerContact: null,
    timeline: [{ at: "2026-12-12T01:00:00.000Z", type: "CONFIRMED", title: "Order confirmed", actor: "Automatic", detail: null }],
    charges: [CHARGE],
    // Even if the server offered the seller's buttons, this page has none.
    actions: ["CONFIRM", "DISPATCH"],
  };

  it("shows one order read-only, with its history, both contacts and a recall to start", async () => {
    setPathname("/admin/sell-more/orders");
    setSearch("order=ord_1");
    server.use(http.get(`${ADMIN_API}/orders/ord_1`, () => HttpResponse.json(order)));
    render(<AdminSellMorePanel section="orders" />);
    expect(await screen.findByText(T.orders.readOnly)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "03 9555 0142" })).toHaveAttribute("href", "tel:0395550142");
    expect(screen.getByText(T.orders.noContact)).toBeInTheDocument();
    expect(screen.getByText(/Automatic/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: T.orders.startRecall })).toHaveAttribute("href", "/admin/sell-more/recalls?new=1&org=7&batch=L2391&product=prd_1");
    expect(screen.queryByRole("button", { name: /confirm|dispatch/i })).not.toBeInTheDocument();
  });

  it("sends the health check's filter", async () => {
    setPathname("/admin/sell-more/orders");
    setSearch("check=DISPUTES");
    const seen = vi.fn();
    server.use(
      http.get(`${ADMIN_API}/orders`, ({ request }) => {
        seen(new URL(request.url).searchParams.get("check"));
        return HttpResponse.json(paged([]));
      }),
    );
    render(<AdminSellMorePanel section="orders" />);
    expect(await screen.findByText(T.orders.emptyCheck)).toBeInTheDocument();
    expect(seen).toHaveBeenCalledWith("DISPUTES");
  });
});

describe("charges", () => {
  beforeEach(() => {
    setPathname("/admin/sell-more/charges");
    server.use(http.get(`${ADMIN_API}/charges`, () => HttpResponse.json(paged([CHARGE]))));
  });
  const open = async (word: string) => {
    render(<AdminSellMorePanel section="charges" />);
    fireEvent.click(await screen.findByRole("button", { name: T.charges.ofCharge(word, CHARGE.businessName, CHARGE.description) }));
  };

  it("repeats a waive with the same key after the connection failed", async () => {
    let calls = 0;
    server.use(
      http.post(`${ADMIN_API}/charges/chg_1/waive`, ({ request }) => {
        requests(request.headers.get("Idempotency-Key"));
        calls += 1;
        return calls === 1 ? HttpResponse.error() : HttpResponse.json({ ...CHARGE, status: "WAIVED", actions: [] });
      }),
    );
    await open(T.charges.waive);
    typeReason("Pilot");
    fireEvent.click(inDialog().getByRole("button", { name: T.decide.next }));
    const waive = inDialog().getByRole("button", { name: T.charges.waive });
    fireEvent.click(waive);
    expect(await screen.findByText(sellMoreCopy.offline)).toBeInTheDocument();
    fireEvent.click(waive);
    expect(await screen.findByText(T.charges.waived)).toBeInTheDocument();
    expect(requests).toHaveBeenCalledTimes(2);
    expect(requests.mock.calls[0]?.[0]).toBeTruthy();
    expect(requests.mock.calls[1]?.[0]).toBe(requests.mock.calls[0]?.[0]);
  });

  it("credits part of a fee, but never more than was charged", async () => {
    server.use(posted("/charges/chg_1/credit", { ...CHARGE, creditedMinor: 1000 }));
    await open(T.charges.credit);
    fireEvent.click(inDialog().getByRole("radio", { name: T.charges.creditSome }));
    typeReason("Goodwill");
    const amount = inDialog().getByLabelText(T.charges.creditAmount);
    fireEvent.change(amount, { target: { value: "60" } });
    fireEvent.click(inDialog().getByRole("button", { name: T.decide.next }));
    expect(await screen.findByText(T.charges.creditTooMuch)).toBeInTheDocument();
    fireEvent.change(amount, { target: { value: "10" } });
    fireEvent.click(inDialog().getByRole("button", { name: T.decide.next }));
    fireEvent.click(inDialog().getByRole("button", { name: T.charges.credit }));
    await waitFor(() => expect(requests).toHaveBeenCalledWith("/charges/chg_1/credit", { reason: "Goodwill", amountMinor: 1000 }, expect.any(String)));
  });
});

describe("recalls for a business", () => {
  it("shows the business from the API and says when the batch isn't found", async () => {
    setPathname("/admin/sell-more/recalls");
    setSearch("new=1&org=7&batch=L2391&product=prd_1");
    server.use(
      http.get(`${ADMIN_API}/businesses/7`, () => HttpResponse.json(BUSINESS)),
      http.post(`${ADMIN_API}/recalls/preview`, () => HttpResponse.json({ code: "SELL_MORE_NOT_FOUND", message: "" }, { status: 404 })),
    );
    render(<AdminSellMorePanel section="recalls" />);
    expect(await screen.findByText("Fresh Valley Dairy")).toBeInTheDocument();
    expect(await screen.findByText(T.recalls.notFound)).toBeInTheDocument();
    expect(screen.getByLabelText(new RegExp(T.recalls.batch))).toHaveValue("L2391");
  });
});

describe("D09 fees & settings", () => {
  const mock = (markets: SellMoreMarket[] = [MARKET, NOT_SET_UP]) =>
    server.use(
      http.get(`${ADMIN_API}/markets`, () => HttpResponse.json(markets)),
      http.get(`${ADMIN_API}/markets/:code/history`, ({ params }) =>
        HttpResponse.json(
          params.code === "AU"
            ? [
                {
                  effectiveFrom: "2026-11-30T13:00:00.000Z",
                  changedAt: "2026-12-12T01:00:00.000Z",
                  changedBy: { userId: 1, name: "Admin User" },
                  reason: "Board decision",
                  changes: { monthlyFeeMinor: { from: 7900, to: 9900 } },
                },
              ]
            : [],
        ),
      ),
      http.get(`${ADMIN_API}/overrides`, () => HttpResponse.json([])),
    );

  it("shows markets, history and what isn't set up", async () => {
    setPathname("/admin/sell-more/fees-settings");
    mock();
    render(<AdminSellMorePanel section="fees-settings" />);
    const table = within(await screen.findByTestId("sell-more-markets"));
    expect(table.getByText("10% flat")).toBeInTheDocument();
    expect(table.getByText("Not set up")).toBeInTheDocument();
    expect(await screen.findByText("Australia: monthly fee set to $99")).toBeInTheDocument();
    expect(await screen.findByText(T.fees.noOverrides)).toBeInTheDocument();
  });

  it("sends only what changed, after showing it once more", async () => {
    setPathname("/admin/sell-more/fees-settings");
    mock();
    server.use(posted("/markets/AU/settings", MARKET));
    render(<AdminSellMorePanel section="fees-settings" />);
    fireEvent.change(await screen.findByLabelText(D09.monthlyFee), { target: { value: "109" } });
    fireEvent.click(screen.getByRole("button", { name: D09.save }));
    expect(await screen.findByText(T.decide.reasonNeeded)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(D09.reason), { target: { value: "Board decision" } });
    fireEvent.click(screen.getByRole("button", { name: D09.save }));
    expect(await screen.findByText(T.fees.change("$99", "$109"))).toBeInTheDocument();
    fireEvent.click(inDialog().getByRole("button", { name: D09.save }));
    await waitFor(() => expect(requests).toHaveBeenCalledTimes(1));
    expect(requests.mock.calls[0]?.[1]).toEqual({ monthlyFeeMinor: 10900, effectiveFrom: expect.stringMatching(/-01$/), reason: "Board decision" });
  });

  it("asks for the terms version and the minimum order of a new market", async () => {
    setPathname("/admin/sell-more/fees-settings");
    setSearch("market=UK");
    mock();
    render(<AdminSellMorePanel section="fees-settings" />);
    expect(await screen.findByText(T.fees.notSetUp)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: D09.save }));
    expect(await screen.findByText(T.fees.required)).toBeInTheDocument();
    expect(screen.getByText(T.fees.money)).toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("compares with the values in effect on the chosen date", () => {
    const later = { ...VALUES, monthlyFeeMinor: 10900, effectiveFrom: "2027-01-31T13:00:00.000Z" };
    const market = { ...MARKET, scheduled: [later] };
    expect(valuesOn(market, "2027-01-31")).toBe(VALUES);
    expect(valuesOn(market, "2027-02-01")).toBe(later);
    expect(plannedOn(market, "2027-02-01")).toBe(true);
    expect(changedValues(later, { monthlyFeeMinor: 10900, freeMonths: 1 })).toEqual({ freeMonths: 1 });
    expect(changedValues(VALUES, { commission: { calc: "FLAT", rateBps: 1000, tiers: [] }, holidays: ["2027-01-26"] })).toEqual({});
  });

  it("writes changes in words and reads typed dates", () => {
    const change = { from: { calc: "FLAT", rateBps: 1200, tiers: [] }, to: { calc: "FLAT", rateBps: 1000, tiers: [] } };
    expect(changeText({ effectiveFrom: "", changedAt: "", changedBy: null, reason: null, changes: { commission: change } }, MARKET)).toBe("Australia: commission set to 10% flat");
    expect(parseDates("2027-04-02\n2027-01-26, 2027-01-26")).toEqual(["2027-01-26", "2027-04-02"]);
    expect(parseDates("2027-02-30")).toBeNull();
  });
});
