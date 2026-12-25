/** PF2 tasks 1–2: activation payout link + Stripe return (CONTRACT B.1) and publishing once from List Food (BA3). */
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import activationFx from "@/docs/savers/contracts/fixtures/business/activation.json";
import payoutFx from "@/docs/savers/contracts/fixtures/business/activation-payout-link.json";
import listingFx from "@/docs/savers/contracts/fixtures/business/listing.json";
import estimateFx from "@/docs/savers/contracts/fixtures/business/listings-estimate.json";
import { ActivationScreen } from "@/components/savers/ActivationScreen";
import { LIST_FOOD, ListFoodScreen } from "@/components/savers/ListFoodScreen";
import { saversCopy } from "@/lib/savers/copy";
import { API, server } from "@/test/msw/server";
import { apiError, renderSavers } from "@/test/savers/harness";
import { resetNav, router, setSearch } from "@/test/savers/navMock";

vi.mock("next/navigation", () => import("@/test/savers/navMock"));

beforeEach(() => resetNav());
afterEach(() => vi.restoreAllMocks());

describe("Activation (B00) in the browser", () => {
  const notStarted = activationFx.response200NotStarted;

  it("asks for a PORTAL payout link and sends the browser to Stripe", async () => {
    const bodies: unknown[] = [];
    const assign = vi.fn();
    vi.spyOn(window, "location", "get").mockReturnValue({ ...window.location, assign } as Location);
    server.use(
      http.get(`${API}/savers/activation`, () => HttpResponse.json(notStarted)),
      http.post(`${API}/savers/activation/payout-link`, async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json(payoutFx.response200);
      }),
    );
    renderSavers(<ActivationScreen />);
    // override the harness's active activation
    server.use(http.get(`${API}/savers/activation`, () => HttpResponse.json(notStarted)));
    const payout = await screen.findByRole("button", { name: saversCopy.activation.payoutStart });
    fireEvent.click(payout);
    await waitFor(() => expect(assign).toHaveBeenCalledWith(payoutFx.response200.url));
    expect(bodies).toEqual([{ target: "PORTAL" }]);
  });

  it("?result=RETURN cleans the URL and refetches activation", async () => {
    let gets = 0;
    setSearch("result=RETURN");
    renderSavers(<ActivationScreen />);
    server.use(
      http.get(`${API}/savers/activation`, () => {
        gets += 1;
        return HttpResponse.json(activationFx.response200Active);
      }),
    );
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    await waitFor(() => expect(gets).toBeGreaterThanOrEqual(1));
  });

  it("a refused payout link (view-only) shows the view-only message", async () => {
    server.use(http.post(`${API}/savers/activation/payout-link`, () => apiError(403, "SAVERS_VIEW_ONLY")));
    renderSavers(<ActivationScreen />);
    server.use(http.get(`${API}/savers/activation`, () => HttpResponse.json(notStarted)));
    fireEvent.click(await screen.findByRole("button", { name: saversCopy.activation.payoutStart }));
    expect(await screen.findByText(saversCopy.activation.readOnly)).toBeInTheDocument();
  });

  it("a site admin is told at once to ask head office: no error, no card, nothing to press", async () => {
    renderSavers(<ActivationScreen />);
    server.use(http.get(`${API}/savers/activation`, () => HttpResponse.json(notStarted)));
    server.use(http.get(`${API}/savers/business-payment-method`, () => HttpResponse.json({ statusCode: 403, message: "Only head office can see the saved payment method." }, { status: 403 })));
    expect(await screen.findByText(saversCopy.activation.readOnly)).toBeInTheDocument();
    expect(screen.queryByText(saversCopy.genericError)).toBeNull();
    expect(screen.queryByText(saversCopy.backupCard.title)).toBeNull();
    expect(screen.queryByRole("button", { name: saversCopy.activation.payoutStart })?.hasAttribute("disabled") ?? true).toBe(true);
  });
});

describe("List Food: publish", () => {
  const draft = {
    ...listingFx.create201Draft,
    collectionStart: "2026-12-20T04:00:00.000Z",
    collectionEnd: "2026-12-20T06:00:00.000Z",
    foodDate: "2026-12-21",
  };

  it("a double click publishes once, with one idempotency key", async () => {
    setSearch(`draft=${draft.id}`);
    const keys: (string | null)[] = [];
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    server.use(
      http.get(`${API}/savers/listings/${draft.id}`, () => HttpResponse.json(draft)),
      http.post(`${API}/savers/listings/estimate`, () => HttpResponse.json(estimateFx.response200)),
      http.patch(`${API}/savers/listings/${draft.id}`, () => HttpResponse.json({ ...draft, version: 1 })),
      http.post(`${API}/savers/listings/${draft.id}/publish`, async ({ request }) => {
        keys.push(request.headers.get("Idempotency-Key"));
        await gate;
        return HttpResponse.json(listingFx.publish200Live);
      }),
    );
    renderSavers(<ListFoodScreen />);
    fireEvent.click(await screen.findByRole("button", { name: LIST_FOOD.b06.continue }));
    fireEvent.click(await screen.findByLabelText(/I confirm this listing is accurate/));
    const publish = screen.getByRole("button", { name: LIST_FOOD.b07.publish });
    fireEvent.click(publish);
    fireEvent.click(publish);
    await act(async () => {
      release();
    });
    await waitFor(() => expect(keys).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 30));
    expect(keys).toHaveLength(1);
  });

  it("a server code on publish shows its banner (SAVERS_PAYOUT_NOT_READY)", async () => {
    setSearch(`draft=${draft.id}`);
    server.use(
      http.get(`${API}/savers/listings/${draft.id}`, () => HttpResponse.json(draft)),
      http.post(`${API}/savers/listings/estimate`, () => HttpResponse.json(estimateFx.response200)),
      http.patch(`${API}/savers/listings/${draft.id}`, () => HttpResponse.json({ ...draft, version: 1 })),
      http.post(`${API}/savers/listings/${draft.id}/publish`, () => apiError(409, "SAVERS_PAYOUT_NOT_READY")),
    );
    renderSavers(<ListFoodScreen />);
    fireEvent.click(await screen.findByRole("button", { name: LIST_FOOD.b06.continue }));
    fireEvent.click(await screen.findByLabelText(/I confirm this listing is accurate/));
    fireEvent.click(screen.getByRole("button", { name: LIST_FOOD.b07.publish }));
    expect(await screen.findByText(saversCopy.listing.payoutNotReady)).toBeInTheDocument();
  });
});
