/** Browser flows: List again, retries, quantity validation, confirming repeat listings, and the B04C–B24 copy fixes. */
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import listingFx from "@/docs/savers/contracts/fixtures/business/listing.json";
import remainingFx from "@/docs/savers/contracts/fixtures/business/listing-remaining.json";
import estimateFx from "@/docs/savers/contracts/fixtures/business/listings-estimate.json";
import confirmFx from "@/docs/savers/contracts/fixtures/business/recurring-confirm.json";
import productFx from "@/docs/savers/contracts/fixtures/business/product.json";
import issuesFx from "@/docs/savers/contracts/fixtures/business/issues-list.json";
import { B11 } from "@/components/savers/CollectionsScreen";
import { B24, IssuesScreen } from "@/components/savers/IssuesScreen";
import { LIST_FOOD, ListFoodScreen } from "@/components/savers/ListFoodScreen";
import { ListingsScreen } from "@/components/savers/ListingsScreen";
import { B10, ManageListingScreen } from "@/components/savers/ManageListingScreen";
import { B04C, ProductDetailScreen } from "@/components/savers/ProductDetailScreen";
import { RecurringRulesScreen } from "@/components/savers/RecurringScreens";
import { B16, RemainingScreen } from "@/components/savers/RemainingScreen";
import { saversCopy } from "@/lib/savers/copy";
import { API, server } from "@/test/msw/server";
import { ACTIVE, SETTINGS, apiError, renderSavers } from "@/test/savers/harness";
import { resetNav, setSearch } from "@/test/savers/navMock";

vi.mock("next/navigation", () => import("@/test/savers/navMock"));

const LISTING = listingFx.publish200Live;
const ID = LISTING.id;
const LEFT = remainingFx.response200; // 7 left + 1 no-show unit
const page = <Row,>(rows: Row[]) => ({ rows, pagination: { page: 1, pageSize: 25, total: rows.length, totalPages: 1 } });

beforeEach(() => resetNav());

function relistHandlers(sent: { body: Record<string, unknown>; key: string | null }[]) {
  server.use(
    http.get(`${API}/savers/listings/${ID}`, () => HttpResponse.json({ ...LISTING, status: "ENDED", quantityTotal: 40 })),
    http.get(`${API}/savers/listings/${ID}/remaining`, () => HttpResponse.json(LEFT)),
    http.post(`${API}/savers/listings/estimate`, () => HttpResponse.json(estimateFx.response200)),
    http.post(`${API}/savers/listings/${ID}/relist`, async ({ request }) => {
      sent.push({ body: (await request.json()) as Record<string, unknown>, key: request.headers.get("Idempotency-Key") });
      return HttpResponse.json(LISTING, { status: 201 });
    }),
  );
}

/** Fills what List again leaves empty (window and food date), then publishes. */
async function publishRelist() {
  fireEvent.change(screen.getByLabelText(saversCopy.listing.windowDate), { target: { value: "2099-01-02" } });
  fireEvent.change(screen.getByLabelText(saversCopy.listing.windowStart), { target: { value: "16:00" } });
  fireEvent.change(screen.getByLabelText(saversCopy.listing.windowEnd), { target: { value: "18:00" } });
  const foodDate = document.getElementById("foodDate");
  if (foodDate) fireEvent.change(foodDate, { target: { value: "2099-01-03" } });
  fireEvent.click(screen.getByRole("button", { name: LIST_FOOD.b06.continue }));
  fireEvent.click(await screen.findByLabelText(/I confirm this listing is accurate/));
  fireEvent.click(screen.getByRole("button", { name: LIST_FOOD.b07.publish }));
}

describe("List again (B16 → B06)", () => {
  it("the link carries the no-show tick", async () => {
    relistHandlers([]);
    renderSavers(<RemainingScreen listingId={ID} />);
    const link = () => screen.getByRole("link", { name: new RegExp(B16.relist) });
    fireEvent.click(await screen.findByLabelText(saversCopy.remaining.noShowTick));
    expect(link()).toHaveAttribute("href", `/business/savers/list?relist=${ID}&noShow=1`);
    fireEvent.click(screen.getByLabelText(saversCopy.remaining.noShowTick));
    expect(link()).toHaveAttribute("href", `/business/savers/list?relist=${ID}`);
  });

  it("starts with what is left, not the original total, and does not claim the no-show units", async () => {
    const sent: { body: Record<string, unknown>; key: string | null }[] = [];
    relistHandlers(sent);
    setSearch(`relist=${ID}`);
    renderSavers(<ListFoodScreen />);
    expect(await screen.findByLabelText(LIST_FOOD.b06.quantity)).toHaveValue(String(LEFT.remaining));
    await publishRelist();
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].body.quantityTotal).toBe(LEFT.remaining);
    expect(sent[0].body).not.toHaveProperty("noShowUnitsConfirmed");
    expect(sent[0].key).toMatch(/[0-9a-f-]{36}/);
  });

  it("with the tick, counts the no-show units and sends noShowUnitsConfirmed", async () => {
    const sent: { body: Record<string, unknown>; key: string | null }[] = [];
    relistHandlers(sent);
    setSearch(`relist=${ID}&noShow=1`);
    renderSavers(<ListFoodScreen />);
    expect(await screen.findByLabelText(LIST_FOOD.b06.quantity)).toHaveValue(String(LEFT.remaining + LEFT.noShowUnits));
    await publishRelist();
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].body).toMatchObject({ quantityTotal: LEFT.remaining + LEFT.noShowUnits, noShowUnitsConfirmed: true });
    // B08: the food type under the name.
    expect(await screen.findByText(LIST_FOOD.b08.live)).toBeInTheDocument();
    expect(screen.getByText("Ready to eat")).toBeInTheDocument();
  });
});

describe("List food: loading problems", () => {
  it("Try again loads the same product again instead of going back to the first step", async () => {
    let gets = 0;
    setSearch("product=p1");
    server.use(
      http.get(`${API}/savers/products/p1`, () => {
        gets += 1;
        return gets === 1 ? HttpResponse.json({}, { status: 500 }) : HttpResponse.json(PRODUCT);
      }),
    );
    renderSavers(<ListFoodScreen />);
    fireEvent.click(await screen.findByRole("button", { name: saversCopy.retry }));
    expect(await screen.findByLabelText(LIST_FOOD.b06.quantity)).toBeInTheDocument();
    expect(gets).toBe(2);
    expect(screen.queryByText(LIST_FOOD.b03.title)).not.toBeInTheDocument();
  });

  it("site settings that fail to load show an error, and retry works", async () => {
    let gets = 0;
    renderSavers(<ListFoodScreen />);
    server.use(
      http.get(`${API}/savers/sites/:siteId/settings`, ({ params }) => {
        gets += 1;
        return gets === 1
          ? HttpResponse.json({}, { status: 500 })
          : HttpResponse.json({ ...SETTINGS, siteId: Number(params.siteId) });
      }),
    );
    fireEvent.click(await screen.findByRole("button", { name: saversCopy.retry }));
    expect(await screen.findByText(LIST_FOOD.b03.title)).toBeInTheDocument();
  });
});

const PRODUCT = productFx.response200;

describe("B10 Available quantity", () => {
  it("an empty box is an error, never 0; a typed 0 is still allowed", async () => {
    const bodies: Record<string, unknown>[] = [];
    server.use(
      http.get(`${API}/savers/listings/${ID}`, () => HttpResponse.json(LISTING)),
      http.patch(`${API}/savers/listings/${ID}`, async ({ request }) => {
        bodies.push((await request.json()) as Record<string, unknown>);
        return HttpResponse.json(LISTING);
      }),
    );
    renderSavers(<ManageListingScreen listingId={ID} />);
    const box = await screen.findByLabelText(B10.quantity);
    const save = screen.getByRole("button", { name: B10.save });
    fireEvent.change(box, { target: { value: "" } });
    // Even with another valid change, nothing is sent while the box is empty.
    fireEvent.change(screen.getByLabelText(new RegExp(B10.saverPrice)), { target: { value: "5.00" } });
    expect(screen.getByText(saversCopy.manage.quantityRequired)).toBeInTheDocument();
    expect(save).toBeDisabled();
    fireEvent.click(save);
    expect(bodies).toHaveLength(0);

    fireEvent.change(box, { target: { value: "0" } });
    fireEvent.click(save);
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ quantityTotal: LISTING.quantityTotal - LISTING.remaining, saverPriceMinor: 500 });
  });
});

describe("Repeat listings to confirm", () => {
  const confirmed = confirmFx.response200;
  const draft = { ...confirmed, id: "rep1", status: "DRAFT", derivedStatus: "DRAFT", awaitingConfirmation: true, version: 0 };
  const c = saversCopy.recurring;

  it("are listed on Repeating listings and My Listings; ordinary drafts are not", async () => {
    server.use(
      http.get(`${API}/savers/recurring-rules`, () => HttpResponse.json(page([]))),
      http.get(`${API}/savers/listings`, ({ request }) =>
        HttpResponse.json(
          new URL(request.url).searchParams.get("tab") === "DRAFT"
            ? page([draft, { ...draft, id: "plain", name: "Plain draft", awaitingConfirmation: false }])
            : page([]),
        ),
      ),
    );
    for (const ui of [<RecurringRulesScreen key="r" />, <ListingsScreen key="l" />]) {
      const { unmount } = renderSavers(ui);
      const box = await screen.findByTestId("repeat-to-confirm");
      expect(within(box).getAllByRole("link", { name: c.confirm })).toHaveLength(1);
      expect(within(box).getByRole("link", { name: c.confirm })).toHaveAttribute("href", "/business/savers/listings/rep1");
      expect(within(box).queryByText(/Plain draft/)).not.toBeInTheDocument();
      unmount();
    }
  });

  it("confirm needs the declaration, saves a changed quantity first, then goes live", async () => {
    const calls: { path: string; body: unknown; key: string | null }[] = [];
    const record = async (request: Request, path: string) =>
      calls.push({ path, body: await request.json(), key: request.headers.get("Idempotency-Key") });
    server.use(
      http.get(`${API}/savers/listings/rep1`, () => HttpResponse.json(draft)),
      http.patch(`${API}/savers/listings/rep1`, async ({ request }) => {
        await record(request, "patch");
        return HttpResponse.json({ ...draft, quantityTotal: 4, remaining: 4, version: 1 });
      }),
      http.post(`${API}/savers/listings/rep1/confirm`, async ({ request }) => {
        await record(request, "confirm");
        return HttpResponse.json({ ...confirmed, id: "rep1", quantityTotal: 4, remaining: 4 });
      }),
    );
    renderSavers(<ManageListingScreen listingId="rep1" />);
    const button = await screen.findByRole("button", { name: c.confirm });
    // A draft has nothing to pause, donate or recall yet.
    expect(screen.queryByText(B10.donate)).not.toBeInTheDocument();
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText(new RegExp(`^${saversCopy.bulk.quantity}`)), { target: { value: "4" } });
    fireEvent.click(screen.getByLabelText(c.declaration));
    fireEvent.click(button);
    expect(await screen.findByText(`${LIST_FOOD.b08.title("BAG")} ${LIST_FOOD.b08.live}`)).toBeInTheDocument();
    expect(calls.map((call) => call.path)).toEqual(["patch", "confirm"]);
    expect(calls[0].body).toEqual({ quantityTotal: 4, version: 0 });
    expect(calls[1].body).toEqual({ declarationAccepted: true, termsVersion: ACTIVE.termsVersion });
    expect(calls[1].key).toMatch(/[0-9a-f-]{36}/);
    expect(screen.queryByRole("button", { name: c.confirm })).not.toBeInTheDocument();
  });

  it("a draft that was skipped meanwhile (404) says so", async () => {
    server.use(
      http.get(`${API}/savers/listings/rep1`, () => HttpResponse.json(draft)),
      http.post(`${API}/savers/listings/rep1/confirm`, () => HttpResponse.json({ statusCode: 404 }, { status: 404 })),
    );
    renderSavers(<ManageListingScreen listingId="rep1" />);
    fireEvent.click(await screen.findByLabelText(c.declaration));
    fireEvent.click(screen.getByRole("button", { name: c.confirm }));
    expect(await screen.findByText(c.skipped)).toBeInTheDocument();
  });

  it("a server rule code is explained and the draft can be tried again", async () => {
    server.use(
      http.get(`${API}/savers/listings/rep1`, () => HttpResponse.json(draft)),
      http.post(`${API}/savers/listings/rep1/confirm`, () => apiError(409, "SAVERS_PAYOUT_NOT_READY")),
    );
    renderSavers(<ManageListingScreen listingId="rep1" />);
    fireEvent.click(await screen.findByLabelText(c.declaration));
    fireEvent.click(screen.getByRole("button", { name: c.confirm }));
    expect(await screen.findByText(saversCopy.listing.payoutNotReady)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: c.confirm })).toBeEnabled();
  });
});

describe("Copy from the design", () => {
  it("B05C shows six allergens, More and None; More shows the rest", async () => {
    setSearch("kind=ITEM");
    renderSavers(<ListFoodScreen />);
    const group = await screen.findByRole("group", { name: LIST_FOOD.b05.contains });
    await within(group).findByRole("button", { name: "Gluten" });
    expect(within(group).getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Gluten",
      "Egg",
      "Milk/Dairy",
      "Soy",
      "Sesame",
      "Peanut",
      "More",
      "None",
    ]);
    fireEvent.click(within(group).getByRole("button", { name: "More" }));
    expect(within(group).getByRole("button", { name: "Fish" })).toBeInTheDocument();
    expect(within(group).queryByRole("button", { name: "More" })).not.toBeInTheDocument();
  });

  it("B04C has the Packaging heading with Optional once", async () => {
    server.use(http.get(`${API}/savers/products/p1`, () => HttpResponse.json(PRODUCT)));
    renderSavers(<ProductDetailScreen productId="p1" />);
    expect(await screen.findByText(B04C.packaging)).toBeInTheDocument();
    expect(screen.getAllByText(B04C.optional)).toHaveLength(1);
  });

  it("B04C shows nothing of Sell More on a Saver Bag", async () => {
    server.use(http.get(`${API}/savers/products/p1`, () => HttpResponse.json({ ...PRODUCT, kind: "BAG" })));
    renderSavers(<ProductDetailScreen productId="p1" />);
    expect(await screen.findByText(B04C.bagSubtitle)).toBeInTheDocument();
    for (const text of ["Sell More", B04C.packaging, B04C.cartonHint, B04C.listedSellMore]) expect(screen.queryByText(text)).toBeNull();
    expect(screen.getByText(B04C.listedSavers)).toBeInTheDocument();
  });

  it("B11 uses the singular for one order and one item", () => {
    expect(B11.prepLine(1, 1)).toBe("1 order, 1 item to prepare");
    expect(B11.prepLine(7, 11)).toBe("7 orders, 11 items to prepare");
  });

  it("B24 lists recently resolved issues under the open ones", async () => {
    const open = issuesFx.response200;
    const resolved = { ...open.rows[0], id: "iss9", orderShortRef: "#K2T6", status: "RESOLVED" };
    server.use(
      http.get(`${API}/savers/issues`, ({ request }) =>
        HttpResponse.json(new URL(request.url).searchParams.get("status") === "RESOLVED" ? page([resolved]) : open),
      ),
    );
    renderSavers(<IssuesScreen />);
    expect(await screen.findByText(B24.recentlyResolved)).toBeInTheDocument();
    expect(screen.getByText("#K2T6")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: B24.send })).toBeInTheDocument();
  });
});

