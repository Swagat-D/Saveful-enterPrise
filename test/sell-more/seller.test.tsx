/** PM2: listing stock, answering offers, orders, leftovers and recalls (scenarios 4–9 of TESTING.md). */
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EnquiriesScreen } from "@/components/sell-more/sell/EnquiriesScreen";
import { LeftoverScreen } from "@/components/sell-more/sell/LeftoverScreen";
import { ListingsScreen, M08 } from "@/components/sell-more/sell/ListingsScreen";
import { ListStockScreen } from "@/components/sell-more/sell/ListStockScreen";
import { NewRecallScreen } from "@/components/sell-more/sell/NewRecallScreen";
import { SellerListingScreen } from "@/components/sell-more/sell/SellerListingScreen";
import { SellerOrdersScreen } from "@/components/sell-more/sell/SellerOrdersScreen";
import { landingPath } from "@/components/sell-more/SellMoreRouter";
import type { SellMoreWorkspaceValue } from "@/components/sell-more/SellMoreWorkspace";
import { OrderScreen } from "@/components/sell-more/trade/OrderScreen";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import {
  deliveryBody,
  deliveryFormOf,
  pricingBody,
  pricingFormOf,
  splitUnits,
  validateDelivery,
  validatePricing,
  validateQuantity,
} from "@/lib/sell-more/listingSteps";
import { calculate, emptyLotForm, lotChanges, lotFormOf, lotRequest, validateLot } from "@/lib/sell-more/lotForm";
import type { ListingRow, SellMoreOrder } from "@/lib/sellMoreTypes";
import { API, server } from "@/test/msw/server";
import { resetNav, router, setPathname, setSearch } from "@/test/savers/navMock";
import { BUYER, LEFTOVER, LOT, OFFER, ORDER, OWN_LISTING, paged, renderSellMore, SETUP } from "@/test/sell-more/harness";

vi.mock("next/navigation", () => import("@/test/savers/navMock"));
vi.mock("@/lib/sellMoreFlag", async (original) => ({
  ...(await original<typeof import("@/lib/sellMoreFlag")>()),
  SELL_MORE_MODE: "on",
  SELL_MORE_ENABLED: true,
  SELL_MORE_ADMIN_ONLY: false,
}));

const SALE: SellMoreOrder = { ...ORDER, role: "SELLER", other: BUYER, status: "REQUESTED", statusLabel: "New request", invoice: null, actions: ["CONFIRM", "DECLINE", "MESSAGE"] };

beforeEach(() => {
  resetNav();
  setPathname("/business/sell-more");
});

describe("the stock lot form (M03)", () => {
  it("counts loose cartons and products on top of full pallets", () => {
    const form = { ...lotFormOf(LOT), pallets: "2", cartons: "3", units: "4" };
    expect(calculate(form)).toMatchObject({ units: 2 * 40 * 12 + 3 * 12 + 4, cartons: 83, pallets: 2 });
  });

  it("asks for a note when the stock has no date", () => {
    expect(Object.keys(validateLot(emptyLotForm(1)))).toEqual(expect.arrayContaining(["product", "packaging", "batchNumber", "foodDate", "condition", "surplusReason"]));
    const form = { ...lotFormOf(LOT), foodDateType: "NOT_APPLICABLE" as const, conditionNote: "" };
    expect(validateLot(form).conditionNote).toBe(sellMoreCopy.lot.noteNeeded);
    expect(lotRequest(form)?.foodDate).toBeNull();
  });

  it("sends only what changed", () => {
    expect(lotChanges({ ...lotFormOf(LOT), locationNote: "Bay 4" }, LOT)).toEqual({ version: 1, locationNote: "Bay 4" });
  });
});

describe("the listing steps (M04–M06)", () => {
  it("counts in the largest unit that fits and refuses more than there is", () => {
    expect(splitUnits(9600, LOT)).toEqual({ unit: "PALLET", amount: 20 });
    expect(validateQuantity("801", "CARTON", LOT, LOT.available)).toBe(sellMoreCopy.listing.onlyToList("800 cartons"));
    expect(validateQuantity("800", "CARTON", LOT, LOT.available)).toBeNull();
  });

  it("needs a price for every way to sell, the minimum, and a true comparison", () => {
    const form = pricingFormOf(OWN_LISTING);
    expect(validatePricing(form, 25000, "$250")).toEqual({});
    const wrong = {
      ...form,
      formats: { ...form.formats, CARTON: { on: true, price: "", min: "0", multiple: "" } },
      minimumOrder: "100",
      saving: { ...form.saving, genuine: false },
    };
    expect(Object.keys(validatePricing(wrong, 25000, "$250")).sort()).toEqual(["genuine", "min:CARTON", "minimumOrder", "price:CARTON"]);
    expect(pricingBody(form).comparison).toEqual(OWN_LISTING.comparison);
  });

  it("ends before the food date and within 180 days", () => {
    const form = deliveryFormOf(OWN_LISTING);
    expect(validateDelivery(form, LOT, "2026-12-13")).toEqual({});
    expect(validateDelivery({ ...form, until: "2027-01-14" }, LOT, "2026-12-13").until).toBe(sellMoreCopy.listing.foodDateFirst("best-before"));
    expect(validateDelivery({ ...form, until: "2027-12-01" }, { ...LOT, foodDate: null, foodDateType: "NOT_APPLICABLE" }, "2026-12-13").until).toBe(sellMoreCopy.listing.tooLong(180));
    expect(validateDelivery({ ...form, someStates: true, states: [] }, LOT, "2026-12-13").states).toBeTruthy();
    expect(deliveryBody({ ...form, someStates: false, states: ["VIC"] }).buyerStates).toEqual([]);
  });
});

describe("publishing (M07)", () => {
  const draft = { ...OWN_LISTING, status: "DRAFT" as const, statusLabel: "Draft", actions: ["EDIT", "DELETE", "PUBLISH"] };
  const check = { ok: true, checks: [{ key: "PRICES", ok: true, text: "Prices are complete" }], buyerPreview: null, commissionText: "10% commission", termsVersion: "2026-12" };

  it("publishes only after the tick, with the terms that were shown", async () => {
    setSearch("step=4");
    const sent: unknown[] = [];
    server.use(
      http.get(`${API}/sell-more/listings/own_1`, () => HttpResponse.json(draft)),
      http.post(`${API}/sell-more/listings/own_1/check`, () => HttpResponse.json(check)),
      http.post(`${API}/sell-more/listings/own_1/publish`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json(OWN_LISTING);
      }),
    );
    renderSellMore(<ListStockScreen id="own_1" />);
    const publish = await screen.findByRole("button", { name: "Publish listing" });
    expect(publish).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(publish);
    fireEvent.click(publish);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/business/sell-more/listings/own_1?done=published"));
    expect(sent).toEqual([{ version: 4, declarationAccepted: true, termsVersion: "2026-12" }]);
  });

  it("links a failed check to the step that fixes it", async () => {
    setSearch("step=4");
    server.use(
      http.get(`${API}/sell-more/listings/own_1`, () => HttpResponse.json(draft)),
      http.post(`${API}/sell-more/listings/own_1/check`, () =>
        HttpResponse.json({ ...check, ok: false, checks: [{ key: "PRICES", ok: false, text: "Add a price for Pallet" }] }),
      ),
    );
    renderSellMore(<ListStockScreen id="own_1" />);
    const fix = await screen.findByRole("link", { name: sellMoreCopy.listing.fixNamed("Add a price for Pallet") });
    expect(fix).toHaveAttribute("href", "/business/sell-more/list/own_1?step=2&fix=1");
    expect(screen.getByRole("button", { name: "Publish listing" })).toBeDisabled();
  });
});

describe("My listings (M08)", () => {
  const row: ListingRow = {
    id: "own_1",
    title: "Greek Yoghurt 1 kg",
    batchNumber: "L2391",
    imageUrl: null,
    status: "LIVE",
    statusLabel: "Live",
    progress: { percent: 70, label: "14 of 20 pallets sold or reserved" },
    badges: { orders: 2, offers: 3, questions: 1 },
    endsAt: "2027-01-09T13:00:00.000Z",
    leftover: null,
    actions: ["EDIT", "PAUSE", "END"],
    siteTimezone: "Australia/Melbourne",
  };

  it("shows progress, badges and the whole-lot price that is needed", async () => {
    server.use(
      http.get(`${API}/sell-more/listings`, () =>
        HttpResponse.json({
          ...paged([row, { ...row, id: "own_2", statusLabel: "Price needed", actions: ["WHOLE_LOT_PRICE"] }]),
          counts: { live: 2, drafts: 1, ended: 0 },
        }),
      ),
    );
    renderSellMore(<ListingsScreen />);
    expect(await screen.findByRole("tab", { name: "Live (2)" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getAllByText("14 of 20 pallets sold or reserved · ends 10 Jan")).toHaveLength(2);
    expect(screen.getAllByText("3 offers")).toHaveLength(2);
    expect(screen.getByRole("link", { name: M08.confirmPrice })).toHaveAttribute("href", "/business/sell-more/listings/own_2?do=price");
  });

  it("asks before it deletes a draft", async () => {
    setSearch("tab=drafts");
    const deleted = vi.fn();
    server.use(
      http.get(`${API}/sell-more/listings`, () =>
        HttpResponse.json({ ...paged([{ ...row, status: "DRAFT", statusLabel: "Draft", actions: ["EDIT", "DELETE"] }]), counts: { live: 0, drafts: 1, ended: 0 } }),
      ),
      http.delete(`${API}/sell-more/listings/own_1`, () => (deleted(), new HttpResponse(null, { status: 204 }))),
    );
    renderSellMore(<ListingsScreen />);
    fireEvent.click(await screen.findByRole("button", { name: /^Delete draft/ }));
    expect(deleted).not.toHaveBeenCalled();
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: sellMoreCopy.listings.deleteDraft }));
    expect(await screen.findByText(sellMoreCopy.listings.deleted)).toBeInTheDocument();
    expect(deleted).toHaveBeenCalledTimes(1);
  });

  it("offers only the steps the server allows on one listing", async () => {
    server.use(http.get(`${API}/sell-more/listings/own_1`, () => HttpResponse.json({ ...OWN_LISTING, actions: [] })));
    renderSellMore(<SellerListingScreen id="own_1" />);
    expect(await screen.findByText(sellMoreCopy.listings.howToSell)).toBeInTheDocument();
    for (const name of [sellMoreCopy.listings.pause, sellMoreCopy.listings.end]) expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: sellMoreCopy.listings.editPrices })).not.toBeInTheDocument();
  });
});

describe("offers (M09)", () => {
  it("accepts the total that was shown and opens the order", async () => {
    const sent: unknown[] = [];
    const offer = { ...OFFER, other: BUYER, turn: "SELLER" as const };
    server.use(
      http.get(`${API}/sell-more/offers`, () => HttpResponse.json(paged([offer]))),
      http.get(`${API}/sell-more/threads`, () => HttpResponse.json(paged([]))),
      http.post(`${API}/sell-more/offers/off_1/accept`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ ...SALE, status: "CONFIRMED" });
      }),
    );
    renderSellMore(<EnquiriesScreen />);
    expect(await screen.findByText("Verified business")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Accept $336" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Accept $336" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/business/sell-more/orders/ord_1?done=accepted"));
    expect(sent).toEqual([{ version: 2, expectedTotalMinor: 33600 }]);
  });
});

describe("orders (M10)", () => {
  it("lists only the site of a site workspace", async () => {
    let asked = new URLSearchParams();
    server.use(
      http.get(`${API}/sell-more/orders`, ({ request }) => {
        asked = new URL(request.url).searchParams;
        return HttpResponse.json({ ...paged([SALE]), counts: { active: 1, completed: 0 } });
      }),
    );
    setSearch("site=99");
    renderSellMore(<SellerOrdersScreen />, { siteOnly: true, allowedSiteIds: [1], basePath: "/site/sell-more" });
    expect(await screen.findByRole("tab", { name: "Active (1)" })).toBeInTheDocument();
    expect(asked.get("siteId")).toBe("1");
    expect(asked.get("role")).toBe("SELLER");
  });

  it("confirms with a day and times", async () => {
    setSearch("do=confirm");
    const sent: unknown[] = [];
    server.use(
      http.get(`${API}/sell-more/orders/ord_1`, () => HttpResponse.json(SALE)),
      http.post(`${API}/sell-more/orders/ord_1/confirm`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ ...SALE, status: "CONFIRMED", statusLabel: "Confirmed", actions: ["INVOICE"] });
      }),
    );
    renderSellMore(<OrderScreen id="ord_1" side="SELLER" />);
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(/^Collection day/), { target: { value: "2099-01-05" } });
    fireEvent.change(within(dialog).getByLabelText("From"), { target: { value: "10:00" } });
    fireEvent.change(within(dialog).getByLabelText("To"), { target: { value: "08:00" } });
    const confirm = within(dialog).getByRole("button", { name: sellMoreCopy.sales.confirm });
    fireEvent.click(confirm);
    expect(await within(dialog).findByText(sellMoreCopy.sales.timeWrong)).toBeInTheDocument();
    expect(sent).toEqual([]);
    fireEvent.change(within(dialog).getByLabelText("From"), { target: { value: "06:00" } });
    fireEvent.click(confirm);
    expect(await screen.findByText(sellMoreCopy.sales.confirmed)).toBeInTheDocument();
    expect(sent).toEqual([{ version: 3, agreedFor: "2099-01-05", agreedFrom: "06:00", agreedTo: "08:00" }]);
  });

  it("records returns only when the numbers add up", async () => {
    const sent: unknown[] = [];
    const sale = {
      ...SALE,
      status: "COMPLETED",
      statusLabel: "Completed",
      delivery: { acceptedUnits: 36 * 12, notAcceptedUnits: 48, reason: "DAMAGED", details: null, photos: [] },
      actions: ["RETURNS"],
    };
    server.use(
      http.get(`${API}/sell-more/orders/ord_1`, () => HttpResponse.json(sale)),
      http.post(`${API}/sell-more/orders/ord_1/returns`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ ...sale, actions: [] });
      }),
    );
    renderSellMore(<OrderScreen id="ord_1" side="SELLER" />);
    fireEvent.click(await screen.findByRole("button", { name: sellMoreCopy.sales.returns }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(/^Came back to you/), { target: { value: "3" } });
    fireEvent.click(within(dialog).getByRole("button", { name: sellMoreCopy.sales.returnsSave }));
    expect(await within(dialog).findByText(sellMoreCopy.sales.returnsLeft("1 carton"))).toBeInTheDocument();
    expect(sent).toEqual([]);
    fireEvent.change(within(dialog).getByLabelText("Compost"), { target: { value: "1" } });
    fireEvent.click(within(dialog).getByRole("button", { name: sellMoreCopy.sales.returnsSave }));
    expect(await screen.findByText(sellMoreCopy.sales.returnsDone)).toBeInTheDocument();
    expect(sent).toEqual([{ version: 3, returnedUnits: 36, notReturned: [{ reason: "COMPOST", units: 12 }] }]);
  });
});

describe("What’s left? (M16)", () => {
  it("says why a way isn’t possible, and records a part", async () => {
    const sent: unknown[] = [];
    server.use(
      http.get(`${API}/sell-more/listings/own_1/leftover`, () => HttpResponse.json(LEFTOVER)),
      http.post(`${API}/sell-more/listings/own_1/leftover/record`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json(LEFTOVER);
      }),
    );
    renderSellMore(<LeftoverScreen id="own_1" />);
    expect(await screen.findByText("Switch on Saveful Savers for a site first.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check and list on Savers" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Record" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Animal feed"), { target: { value: "9999" } });
    const save = within(dialog).getByRole("button", { name: "Record" });
    fireEvent.click(save);
    expect(sent).toEqual([]);
    fireEvent.change(within(dialog).getByLabelText("Animal feed"), { target: { value: "24" } });
    fireEvent.click(save);
    expect(await screen.findByText(sellMoreCopy.leftover.recorded)).toBeInTheDocument();
    expect(sent).toEqual([{ entries: [{ outcome: "ANIMAL_FEED", units: 24 }] }]);
  });
});

describe("Flag a recall (M17A)", () => {
  it("shows who is reached, asks twice and sends once", async () => {
    setSearch("product=lst_1&batch=L2391");
    const sent: unknown[] = [];
    server.use(
      http.post(`${API}/sell-more/recalls/preview`, () =>
        HttpResponse.json({
          buyers: 6,
          cartons: 560,
          units: 6720,
          openOrders: 1,
          listings: 1,
          saversAffected: 0,
          productName: "Greek Yoghurt 1 kg",
          contact: { name: "Sam Nguyen", phone: "03 9555 0142", email: "recalls@example.test" },
        }),
      ),
      http.post(`${API}/sell-more/recalls`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ id: "rec_1" }, { status: 201 });
      }),
    );
    renderSellMore(<NewRecallScreen />);
    const send = await screen.findByRole("button", { name: "Send recall alert to 6 buyers" });
    fireEvent.click(send);
    expect(await screen.findByText(sellMoreCopy.newRecall.legalNeeded)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^Reason/), { target: { value: "Possible undeclared allergen" } });
    fireEvent.change(screen.getByLabelText(/^What buyers should do/), { target: { value: "Stop using and isolate the stock." } });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(send);
    const yes = within(await screen.findByRole("dialog")).getByRole("button", { name: sellMoreCopy.newRecall.sure });
    fireEvent.click(yes);
    fireEvent.click(yes);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/business/sell-more/recalls/rec_1?done=sent"));
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ productId: "lst_1", batchNumber: "L2391", legalConfirmed: true, contact: { name: "Sam Nguyen" } });
  });
});

describe("where a seller starts", () => {
  const ws = (patch: Partial<SellMoreWorkspaceValue>) => ({ setup: SETUP, headOffice: false, viewOnly: false, sells: true, buys: true, reports: false, ...patch }) as SellMoreWorkspaceValue;
  it("opens the listings, or the orders while the business is suspended", () => {
    expect(landingPath(ws({}))).toBe("/listings");
    expect(landingPath(ws({ setup: { ...SETUP, status: "SUSPENDED" } }))).toBe("/orders");
  });
});
