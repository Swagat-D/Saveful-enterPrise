/** PF2 task 4: collections board, B11.1, B12, B13 → B14 → B15 (BA5 error lists; CONTRACT B.5). */
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import view from "@/docs/savers/contracts/fixtures/business/collections-view.json";
import verify from "@/docs/savers/contracts/fixtures/business/collections-verify-code.json";
import handover from "@/docs/savers/contracts/fixtures/business/collections-handover.json";
import prep from "@/docs/savers/contracts/fixtures/business/collections-preparation.json";
import {
  B11,
  B11_1,
  B13,
  B14,
  B15,
  CollectionsScreen,
  PreparationScreen,
  VerifyCodeScreen,
} from "@/components/savers/CollectionsScreen";
import { saversCopy } from "@/lib/savers/copy";
import { API, server } from "@/test/msw/server";
import { apiError, renderSavers } from "@/test/savers/harness";
import { resetNav, router, setSearch } from "@/test/savers/navMock";

vi.mock("next/navigation", () => import("@/test/savers/navMock"));

const VIEW = view.response200;
/** The examples get new order codes each time they are recorded. */
const FIRST_REF = VIEW.awaiting[0].orders[0].shortRef;
const VERIFIED_REF = verify.response200.shortRef;

beforeEach(() => resetNav());
afterEach(() => vi.useRealTimers());

describe("B11 Collections board", () => {
  it("groups awaiting orders by window with the server's counts, refs shown once", async () => {
    server.use(http.get(`${API}/savers/collections`, () => HttpResponse.json(VIEW)));
    renderSavers(<CollectionsScreen />);
    expect(await screen.findByText(B11.orders(3))).toBeInTheDocument();
    expect(screen.getByText("3:00 to 5:00 pm")).toBeInTheDocument();
    expect(screen.getByText("5:00 to 6:00 pm")).toBeInTheDocument();
    expect(screen.getByText(FIRST_REF)).toBeInTheDocument();
    expect(screen.queryByText(`#${FIRST_REF}`)).not.toBeInTheDocument();
    expect(screen.getAllByText(B11.paid)).toHaveLength(3);
    expect(screen.getByText(B11.prepLine(3, 6))).toBeInTheDocument();
  });

  it("asks svforb for the current site and the chosen date", async () => {
    const seen: string[] = [];
    server.use(
      http.get(`${API}/savers/collections`, ({ request }) => {
        seen.push(new URL(request.url).search);
        return HttpResponse.json(VIEW);
      }),
    );
    setSearch("date=2026-11-30");
    renderSavers(<CollectionsScreen />);
    await screen.findByText(B11.orders(3));
    expect(seen[0]).toContain("siteId=1");
    expect(seen[0]).toContain("date=2026-11-30");
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-12-01" } });
    expect(router.replace).toHaveBeenCalledWith("/business/savers/collections?date=2026-12-01");
  });

  it("shows the error with a retry when the board can't load", async () => {
    server.use(http.get(`${API}/savers/collections`, () => apiError(500, "INTERNAL")));
    renderSavers(<CollectionsScreen />);
    expect(await screen.findByText(saversCopy.genericError)).toBeInTheDocument();
  });

  it("shows the empty state when there are no orders", async () => {
    server.use(
      http.get(`${API}/savers/collections`, () =>
        HttpResponse.json({ ...VIEW, awaiting: [], counts: { awaitingOrders: 0, itemsToPrepare: 0 } }),
      ),
    );
    renderSavers(<CollectionsScreen />);
    expect(await screen.findByText(saversCopy.collections.noOrders)).toBeInTheDocument();
    expect(screen.getByText(saversCopy.collections.nothingAfterWindow)).toBeInTheDocument();
  });
});

describe("B11.1 After the window", () => {
  it("counts down the grace period and allows late collection (15/30/60)", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-30T06:12:00Z"));
    const bodies: unknown[] = [];
    server.use(
      http.get(`${API}/savers/collections`, () =>
        HttpResponse.json({
          ...VIEW,
          afterWindow: {
            inGrace: [{ orderId: "o1", shortRef: "#C3K8", lines: [{ name: "Chicken Sandwich", quantity: 2 }], graceEndsAt: "2026-11-30T06:30:00Z" }],
            noShows: [{ orderId: "o2", shortRef: "#A7D4", lines: [{ name: "Chicken Sandwich", quantity: 1 }] }],
          },
        }),
      ),
      http.post(`${API}/savers/orders/o1/allow-late`, async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json({ orderId: "o1", lateUntil: "2026-11-30T06:45:00Z" });
      }),
    );
    renderSavers(<CollectionsScreen />);
    expect(await screen.findByTestId("savers-grace-left")).toHaveTextContent(B11_1.minLeft(18));
    expect(screen.getByText(B11_1.relist(1))).toBeInTheDocument();
    expect(screen.getByText(B11_1.noShowLine)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: B11_1.allowLate }));
    fireEvent.click(screen.getByRole("button", { name: saversCopy.collections.minutes(15) }));
    expect(await screen.findByText(saversCopy.collections.lateUntil("5:45 pm"))).toBeInTheDocument();
    expect(bodies).toEqual([{ minutes: 15 }]);

    await act(async () => {
      vi.setSystemTime(new Date("2026-11-30T06:31:00Z"));
      vi.advanceTimersByTime(30_000);
    });
    expect(screen.getByTestId("savers-grace-left")).toHaveTextContent(saversCopy.collections.graceOver);
  });
});

describe("B12 Preparation summary", () => {
  it("shows the server's totals per window", async () => {
    server.use(
      http.get(`${API}/savers/collections/preparation`, () => HttpResponse.json(prep.response200)),
      http.get(`${API}/savers/collections`, () => HttpResponse.json(VIEW)),
    );
    renderSavers(<PreparationScreen />);
    const p = prep.response200;
    expect(await screen.findByText(String(p.orders))).toBeInTheDocument();
    expect(screen.getByText(String(p.items))).toBeInTheDocument();
    expect(screen.getByText(p.windows[0].products[0].name)).toBeInTheDocument();
  });
});

describe("B13 → B14 → B15 code entry and handover", () => {
  function enter(code: string) {
    fireEvent.change(screen.getByLabelText(B13.helper), { target: { value: code } });
    fireEvent.click(screen.getByRole("button", { name: B13.verify }));
  }

  it("verifies, confirms handover once with an idempotency key, then shows complete", async () => {
    const keys: (string | null)[] = [];
    const verifyBodies: unknown[] = [];
    server.use(
      http.get(`${API}/savers/collections`, () => HttpResponse.json(VIEW)),
      http.post(`${API}/savers/collections/verify-code`, async ({ request }) => {
        verifyBodies.push(await request.json());
        return HttpResponse.json(verify.response200);
      }),
      http.post(`${API}/savers/orders/:id/handover`, ({ request }) => {
        keys.push(request.headers.get("Idempotency-Key"));
        return HttpResponse.json(handover.response200);
      }),
    );
    renderSavers(<VerifyCodeScreen />);
    await waitFor(() => expect(screen.getByRole("button", { name: B13.verify })).toBeDisabled());
    enter("12a3456");
    expect(screen.getByLabelText(B13.helper)).toHaveValue("123456");
    expect(await screen.findByText(B14.verified)).toBeInTheDocument();
    expect(verifyBodies).toEqual([{ siteId: 1, code: "123456" }]);
    expect(screen.getByText(B14.order(VERIFIED_REF))).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: B14.confirm }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: B14.confirm }));
    expect(await screen.findByText(B15.title)).toBeInTheDocument();
    expect(screen.getByText(B15.done(VERIFIED_REF))).toBeInTheDocument();
    expect(keys).toHaveLength(1);
    expect(keys[0]).toMatch(/[0-9a-f-]{36}/);
  });

  const cases: [string, number, Record<string, unknown>, string][] = [
    ["SAVERS_CODE_INVALID", 400, {}, saversCopy.collections.codeInvalid],
    ["SAVERS_CODE_WRONG_SITE", 400, {}, saversCopy.collections.codeWrongSite],
    ["SAVERS_CODE_LOCKED", 429, verify.response429Locked.details, saversCopy.collections.codeLocked("3:45 pm")],
    ["SAVERS_ALREADY_COLLECTED", 409, {}, saversCopy.collections.alreadyCollected],
    ["SAVERS_ORDER_CANCELLED", 409, {}, saversCopy.collections.orderCancelled],
    ["SAVERS_ORDER_REFUNDED", 409, {}, saversCopy.collections.orderRefunded],
    ["SAVERS_NO_SHOW_FINAL", 409, {}, saversCopy.collections.noShowFinal],
    ["SAVERS_NOT_IN_WINDOW", 409, {}, saversCopy.collections.notInWindow],
  ];
  it.each(cases)("%s → its own message", async (code, status, details, message) => {
    server.use(
      http.get(`${API}/savers/collections`, () => HttpResponse.json(VIEW)),
      http.post(`${API}/savers/collections/verify-code`, () => apiError(status, code, details)),
    );
    renderSavers(<VerifyCodeScreen />);
    // wait for the site timezone (used by the lock message)
    await waitFor(() => expect(screen.getByLabelText(B13.helper)).toBeInTheDocument());
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    enter("123456");
    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it("view-only: a refused verify shows the view-only message and disables the button", async () => {
    server.use(
      http.get(`${API}/savers/collections`, () => HttpResponse.json(VIEW)),
      http.post(`${API}/savers/collections/verify-code`, () => apiError(403, "SAVERS_VIEW_ONLY")),
    );
    renderSavers(<VerifyCodeScreen />);
    await waitFor(() => expect(screen.getByLabelText(B13.helper)).toBeInTheDocument());
    enter("123456");
    expect(await screen.findByText(saversCopy.activation.readOnly)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: B13.verify })).toBeDisabled();
  });

  it("handover conflict (already collected) shows its message", async () => {
    server.use(
      http.get(`${API}/savers/collections`, () => HttpResponse.json(VIEW)),
      http.post(`${API}/savers/collections/verify-code`, () => HttpResponse.json(verify.response200)),
      http.post(`${API}/savers/orders/:id/handover`, () => apiError(409, "SAVERS_ALREADY_COLLECTED")),
    );
    renderSavers(<VerifyCodeScreen />);
    await waitFor(() => expect(screen.getByLabelText(B13.helper)).toBeInTheDocument());
    enter("123456");
    fireEvent.click(await screen.findByRole("button", { name: B14.confirm }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: B14.confirm }));
    expect(await screen.findByText(saversCopy.collections.alreadyCollected)).toBeInTheDocument();
  });
});
