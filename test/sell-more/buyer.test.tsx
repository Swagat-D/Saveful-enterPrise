/** PM1: finding stock, buying, offers, questions and confirming delivery (scenarios 1–3 of TESTING.md). */
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MarketListingScreen, M12 } from "@/components/sell-more/buy/ListingScreen";
import { MarketScreen } from "@/components/sell-more/buy/MarketScreen";
import { PurchasesScreen } from "@/components/sell-more/buy/PurchasesScreen";
import { M15 } from "@/components/sell-more/buy/ReceiveDialogs";
import { landingPath } from "@/components/sell-more/SellMoreRouter";
import type { SellMoreWorkspaceValue } from "@/components/sell-more/SellMoreWorkspace";
import { OfferScreen } from "@/components/sell-more/trade/OfferScreen";
import { OrderScreen } from "@/components/sell-more/trade/OrderScreen";
import { ThreadScreen } from "@/components/sell-more/trade/ThreadScreen";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { fromSavedFilters, marketQueryString, parseMarketFilters, toSavedFilters } from "@/lib/sell-more/marketFilters";
import { API, server } from "@/test/msw/server";
import { apiError } from "@/test/savers/harness";
import { resetNav, router, setPathname, setSearch } from "@/test/savers/navMock";
import { CARD, LISTING, OFFER, ORDER, paged, renderSellMore, SETUP, THREAD } from "@/test/sell-more/harness";

vi.mock("next/navigation", () => import("@/test/savers/navMock"));
vi.mock("@/lib/sellMoreFlag", async (original) => ({
  ...(await original<typeof import("@/lib/sellMoreFlag")>()),
  SELL_MORE_MODE: "on",
  SELL_MORE_ENABLED: true,
  SELL_MORE_ADMIN_ONLY: false,
}));

const quote = (goodsMinor: number) => ({
  ok: true,
  problems: [],
  units: 120,
  goodsMinor,
  askingMinor: goodsMinor,
  meetsMinimum: true,
  messages: ["Meets the minimum of 10 cartons and $250"],
  currency: "AUD",
});

beforeEach(() => {
  resetNav();
  setPathname("/business/sell-more");
});

describe("market filters", () => {
  it("round-trips through the address and a saved search", () => {
    const filters = parseMarketFilters(new URLSearchParams("q=yoghurt&category=DAIRY&distance=100&format=CARTON&sort=NEWEST"));
    expect(filters).toMatchObject({ q: "yoghurt", category: ["DAIRY"], distanceKm: 100, format: ["CARTON"], sort: "NEWEST" });
    expect(parseMarketFilters(new URLSearchParams(marketQueryString(filters).slice(1)))).toEqual(filters);
    expect(fromSavedFilters(toSavedFilters(filters))).toEqual(filters);
  });

  it("ignores values it doesn’t know", () => {
    expect(marketQueryString(parseMarketFilters(new URLSearchParams("format=BARREL&sort=CHEAP&distance=-4")))).toBe("");
  });
});

describe("marketplace (D10)", () => {
  it("searches with the filters of the address and never shows a hidden seller’s name", async () => {
    setSearch("q=yoghurt&distance=100");
    let asked = new URLSearchParams();
    server.use(
      http.get(`${API}/sell-more/market`, ({ request }) => {
        asked = new URL(request.url).searchParams;
        return HttpResponse.json({ ...paged([{ ...CARD, seller: { ...CARD.seller, name: "Fresh Valley Dairy" } }]), facets: { categories: [] } });
      }),
    );
    renderSellMore(<MarketScreen />);
    expect(await screen.findByText("Greek Yoghurt 1 kg")).toBeInTheDocument();
    expect(asked.get("q")).toBe("yoghurt");
    expect(asked.get("distanceKm")).toBe("100");
    expect(asked.get("siteId")).toBe("1");
    expect(screen.getByText(/Victorian dairy manufacturer/)).toBeInTheDocument();
    // Even if a name slipped into the answer, a hidden one is not shown.
    expect(document.body).not.toHaveTextContent("Fresh Valley Dairy");
  });

  it("asks a business that hasn’t been approved to wait, without calling the marketplace", async () => {
    const market = vi.fn();
    server.use(http.get(`${API}/sell-more/market`, () => (market(), HttpResponse.json({ ...paged([]), facets: { categories: [] } }))));
    renderSellMore(<MarketScreen />, { setup: { ...SETUP, status: "PENDING", canBuy: false, canSell: false } });
    expect(await screen.findByText(sellMoreCopy.gate.pendingTitle)).toBeInTheDocument();
    expect(market).not.toHaveBeenCalled();
  });
});

describe("Buy Now (scenario 1)", () => {
  it("sends the server’s total and the same key again after a lost answer", async () => {
    const sent: { key: string | null; body: unknown }[] = [];
    server.use(
      http.get(`${API}/sell-more/market/lst_1`, () => HttpResponse.json(LISTING)),
      http.post(`${API}/sell-more/market/lst_1/quote`, () => HttpResponse.json(quote(12000 * 10))),
      http.post(`${API}/sell-more/market/lst_1/buy`, async ({ request }) => {
        sent.push({ key: request.headers.get("Idempotency-Key"), body: await request.json() });
        return sent.length === 1 ? HttpResponse.error() : HttpResponse.json({ ...ORDER, status: "REQUESTED" }, { status: 201 });
      }),
    );
    renderSellMore(<MarketListingScreen id="lst_1" />);
    fireEvent.click(await screen.findByRole("button", { name: /^Buy Now · / }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("radio", { name: "I collect" }));
    fireEvent.click(within(dialog).getByRole("checkbox", { name: /not for retail sale/ }));
    const buy = await within(dialog).findByRole("button", { name: /^Buy Now · \$1,200/ });
    fireEvent.click(buy);
    fireEvent.click(buy);
    expect(await within(dialog).findByText(sellMoreCopy.offline)).toBeInTheDocument();
    expect(sent).toHaveLength(1);
    fireEvent.click(buy);
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/business/sell-more/purchases/ord_1?done=requested"));
    expect(sent[1]).toEqual(sent[0]);
    expect(sent[0]?.key).toBeTruthy();
    expect(sent[0]?.body).toEqual({
      siteId: 1,
      format: "CARTON",
      quantity: 10,
      expectedGoodsMinor: 120000,
      deliveryMethod: "BUYER_COLLECTS",
      acceptedResaleLimits: ["NOT_FOR_RETAIL"],
    });
  });

  it("doesn’t buy until the resale restriction is accepted", async () => {
    const bought = vi.fn();
    server.use(
      http.get(`${API}/sell-more/market/lst_1`, () => HttpResponse.json(LISTING)),
      http.post(`${API}/sell-more/market/lst_1/quote`, () => HttpResponse.json(quote(120000))),
      http.post(`${API}/sell-more/market/lst_1/buy`, () => (bought(), HttpResponse.json(ORDER))),
    );
    renderSellMore(<MarketListingScreen id="lst_1" />);
    fireEvent.click(await screen.findByRole("button", { name: /^Buy Now · / }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("radio", { name: "I collect" }));
    fireEvent.click(await within(dialog).findByRole("button", { name: /^Buy Now · / }));
    expect(await within(dialog).findByText(sellMoreCopy.errors.SELL_MORE_RESALE_LIMIT_REQUIRED)).toBeInTheDocument();
    expect(bought).not.toHaveBeenCalled();
  });

  it("offers only what the server allows", async () => {
    server.use(
      http.get(`${API}/sell-more/market/lst_1`, () => HttpResponse.json({ ...LISTING, actions: [] })),
      http.post(`${API}/sell-more/market/lst_1/quote`, () => HttpResponse.json(quote(120000))),
    );
    renderSellMore(<MarketListingScreen id="lst_1" />);
    expect(await screen.findByText(M12.order)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Buy Now/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: M12.offer })).not.toBeInTheDocument();
  });
});

describe("offers (scenario 2)", () => {
  it("accepts the counter-offer at the total the server sent", async () => {
    let body: unknown;
    server.use(
      http.get(`${API}/sell-more/offers/off_1`, () => HttpResponse.json(OFFER)),
      http.post(`${API}/sell-more/offers/off_1/accept`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ ...ORDER, id: "ord_2", status: "CONFIRMED" });
      }),
    );
    renderSellMore(<OfferScreen id="off_1" side="BUYER" />);
    fireEvent.click(await screen.findByRole("button", { name: "Accept $336" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Accept $336" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/business/sell-more/purchases/ord_2?done=accepted"));
    expect(body).toEqual({ version: 2, expectedTotalMinor: 33600 });
  });

  it("keeps the typed price when the counter-offer is refused", async () => {
    server.use(
      http.get(`${API}/sell-more/offers/off_1`, () => HttpResponse.json(OFFER)),
      http.post(`${API}/sell-more/offers/off_1/counter`, () => apiError(409, "SELL_MORE_INVALID_PRICE")),
    );
    renderSellMore(<OfferScreen id="off_1" side="BUYER" />);
    fireEvent.click(await screen.findByRole("button", { name: "Counter" }));
    const dialog = await screen.findByRole("dialog");
    const price = within(dialog).getByLabelText(/Your price a carton/);
    fireEvent.change(price, { target: { value: "11.10" } });
    fireEvent.click(within(dialog).getByRole("button", { name: sellMoreCopy.offers.counterSend }));
    expect(await within(dialog).findByText(sellMoreCopy.errors.SELL_MORE_INVALID_PRICE)).toBeInTheDocument();
    expect(price).toHaveValue("11.10");
  });

  it("lists open offers among the purchases", async () => {
    server.use(
      http.get(`${API}/sell-more/orders`, () => HttpResponse.json({ ...paged([ORDER]), counts: { active: 2, completed: 9 } })),
      http.get(`${API}/sell-more/offers`, () => HttpResponse.json(paged([OFFER]))),
    );
    renderSellMore(<PurchasesScreen />);
    expect(await screen.findByRole("tab", { name: "Active (2)" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Accept $336" })).toHaveAttribute("href", "/business/sell-more/offers/off_1?do=accept");
    expect(screen.getByRole("link", { name: M15.title })).toHaveAttribute("href", "/business/sell-more/purchases/ord_1?do=receive");
  });
});

describe("questions", () => {
  it("keeps the text when contact details are refused", async () => {
    server.use(
      http.get(`${API}/sell-more/threads/thr_1`, () => HttpResponse.json(THREAD)),
      http.post(`${API}/sell-more/threads/thr_1/messages`, () => apiError(400, "SELL_MORE_CONTACT_IN_TEXT")),
    );
    renderSellMore(<ThreadScreen id="thr_1" />);
    const box = await screen.findByLabelText(sellMoreCopy.threads.placeholder);
    fireEvent.change(box, { target: { value: "Call me on 0400 000 000" } });
    fireEvent.click(screen.getByRole("button", { name: sellMoreCopy.threads.send }));
    expect(await screen.findByText(sellMoreCopy.errors.SELL_MORE_CONTACT_IN_TEXT)).toBeInTheDocument();
    expect(box).toHaveValue("Call me on 0400 000 000");
  });
});

describe("confirm delivery (scenario 3, M15)", () => {
  const install = () => {
    const received: unknown[] = [];
    server.use(
      http.get(`${API}/sell-more/orders/ord_1`, () => HttpResponse.json(ORDER)),
      http.post(`${API}/sell-more/orders/ord_1/receive/preview`, async ({ request }) => {
        const { acceptedQuantity } = (await request.json()) as { acceptedQuantity: number };
        return HttpResponse.json({
          acceptedMinor: acceptedQuantity * 1200,
          notAcceptedLabel: acceptedQuantity < 40 ? `${40 - acceptedQuantity} cartons` : null,
          text: `${acceptedQuantity} × $12.00`,
        });
      }),
      http.post(`${API}/sell-more/orders/ord_1/receive`, async ({ request }) => {
        received.push(await request.json());
        return HttpResponse.json({ ...ORDER, status: "COMPLETED", statusLabel: "Completed", actions: [] });
      }),
    );
    return received;
  };

  it("needs a reason for what isn’t accepted, and says what happened", async () => {
    setSearch("do=receive");
    const received = install();
    renderSellMore(<OrderScreen id="ord_1" side="BUYER" />);
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByRole("textbox", { name: "cartons accepted" }), { target: { value: "34" } });
    const confirm = within(dialog).getByRole("button", { name: "Confirm 34 cartons and report 6 cartons" });
    fireEvent.click(confirm);
    expect(await within(dialog).findByText(sellMoreCopy.receive.wrongMissing)).toBeInTheDocument();
    expect(received).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole("radio", { name: "Damaged" }));
    fireEvent.click(confirm);
    expect(await screen.findByText(sellMoreCopy.receive.done)).toBeInTheDocument();
    expect(received).toEqual([{ version: 3, acceptedQuantity: 34, format: "CARTON", reason: "DAMAGED" }]);
  });

  it("rejects everything only after a second yes", async () => {
    setSearch("do=receive");
    install();
    const rejected = vi.fn();
    server.use(
      http.post(`${API}/sell-more/orders/ord_1/reject`, async ({ request }) => {
        rejected(await request.json());
        return HttpResponse.json({ ...ORDER, status: "REJECTED", statusLabel: "Rejected", actions: [] });
      }),
    );
    renderSellMore(<OrderScreen id="ord_1" side="BUYER" />);
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: M15.reject }));
    fireEvent.click(await screen.findByRole("radio", { name: "Quality" }));
    fireEvent.click(screen.getByRole("button", { name: sellMoreCopy.receive.reject }));
    expect(rejected).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: sellMoreCopy.receive.rejectConfirm }));
    expect(await screen.findByText(sellMoreCopy.receive.rejected)).toBeInTheDocument();
    expect(rejected).toHaveBeenCalledWith({ version: 3, reason: "QUALITY" });
  });
});

describe("where Sell More opens", () => {
  const ws = (patch: Partial<SellMoreWorkspaceValue>) => ({ setup: SETUP, headOffice: true, viewOnly: false, buys: true, ...patch }) as SellMoreWorkspaceValue;
  it("goes to the setup until the business is approved, then to its own side", () => {
    expect(landingPath(ws({ setup: null }))).toBeNull();
    expect(landingPath(ws({ setup: { ...SETUP, status: "NONE" } }))).toBe("/setup");
    expect(landingPath(ws({ setup: { ...SETUP, status: "PENDING" }, headOffice: false }))).toBeNull();
    expect(landingPath(ws({ sells: false }))).toBe("/market");
  });
});
