/** PF4b: Orders search → detail, outbox Replay on DEAD events (S6), cancel, refund (CONTRACT §E PB2). No PII. */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OrderDetail, OrdersTab } from "@/components/savers/admin/OrdersTab";
import { ADMIN_COMMON, ADMIN_ORDERS as C } from "@/components/savers/admin/copy";
import type { AdminOrderDetail } from "@/lib/saversTypes";
import { API, server } from "@/test/msw/server";
import { apiError } from "@/test/savers/harness";
import { resetNav } from "@/test/savers/navMock";
import { ORDER, REPLAY, REPLAY_RESPONSE, page } from "@/test/savers/pf4/fixtures";

vi.mock("next/navigation", () => import("@/test/savers/navMock"));

beforeEach(() => resetNav());

const DEAD_ID = REPLAY_RESPONSE.id;
const DEAD_ORDER: AdminOrderDetail = {
  ...ORDER,
  status: "PAID",
  refundedMinor: 0,
  refunds: [],
  outbox: [
    ...ORDER.outbox,
    { id: DEAD_ID, type: REPLAY_RESPONSE.type, status: "DEAD", attempts: 8, lastError: "sv1 503" },
  ],
};

function detailHandler(order: AdminOrderDetail = DEAD_ORDER) {
  return http.get(`${API}/admin/savers/orders/${order.orderId}`, () => HttpResponse.json(order));
}

function typeReason(dialog: HTMLElement, value: string) {
  fireEvent.change(within(dialog).getByLabelText(ADMIN_COMMON.reasonLabel), { target: { value } });
}

describe("Orders search", () => {
  it("searches by reference and opens the single match", async () => {
    const queries: string[] = [];
    server.use(
      http.get(`${API}/admin/savers/orders`, ({ request }) => {
        queries.push(new URL(request.url).searchParams.get("q") ?? "");
        return HttpResponse.json(page([ORDER]));
      }),
      detailHandler(ORDER),
    );
    render(<OrdersTab />);
    expect(screen.getByText(C.searchPrompt)).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(C.searchPlaceholder), { target: { value: " SV-000004 " } });
    fireEvent.click(screen.getByRole("button", { name: ADMIN_COMMON.search }));
    expect(await screen.findByText(C.detail("SV-000004"))).toBeInTheDocument();
    expect(queries).toEqual(["SV-000004"]);
    expect(screen.getAllByText("$12.00").length).toBeGreaterThan(0);
    expect(screen.getByText("savers.order.cancelled")).toBeInTheDocument();
  });
});

describe("Order detail", () => {
  it("shows Replay only on DEAD events and replays with { reason } (fixture admin/outbox-replay.json)", async () => {
    const sent: unknown[] = [];
    server.use(
      detailHandler(),
      http.post(`${API}/admin/savers/outbox/${DEAD_ID}/replay`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json(REPLAY_RESPONSE);
      }),
    );
    render(<OrderDetail orderId={DEAD_ORDER.orderId} />);
    const replay = await screen.findAllByRole("button", { name: C.replay });
    expect(replay).toHaveLength(1);
    expect(screen.getByText(C.outboxStatus.DEAD)).toBeInTheDocument();
    fireEvent.click(replay[0]);
    const dialog = await screen.findByRole("dialog");
    const submit = within(dialog).getByRole("button", { name: C.replay });
    expect(submit).toBeDisabled();
    typeReason(dialog, REPLAY.request.reason);
    fireEvent.click(submit);
    expect(await screen.findByText(C.replayed)).toBeInTheDocument();
    expect(sent).toEqual([REPLAY.request]);
    expect(screen.queryByRole("button", { name: C.replay })).not.toBeInTheDocument();
    expect(screen.getAllByText(C.outboxStatus.PENDING)).toHaveLength(2);
  });

  it("409 on replay (no longer DEAD) refreshes the timeline", async () => {
    let loads = 0;
    server.use(
      http.get(`${API}/admin/savers/orders/${DEAD_ORDER.orderId}`, () => {
        loads += 1;
        return HttpResponse.json(loads === 1 ? DEAD_ORDER : ORDER);
      }),
      http.post(`${API}/admin/savers/outbox/${DEAD_ID}/replay`, () =>
        HttpResponse.json({ statusCode: 409, message: "not dead" }, { status: 409 }),
      ),
    );
    render(<OrderDetail orderId={DEAD_ORDER.orderId} />);
    fireEvent.click(await screen.findByRole("button", { name: C.replay }));
    const dialog = await screen.findByRole("dialog");
    typeReason(dialog, "sv1 outage fixed");
    fireEvent.click(within(dialog).getByRole("button", { name: C.replay }));
    expect(await screen.findByText(C.replayStale)).toBeInTheDocument();
    await waitFor(() => expect(loads).toBe(2));
  });

  it("refunds with { amountMinor, businessCaused, reason } and one Idempotency-Key reused on retry", async () => {
    const sent: { body: unknown; key: string | null }[] = [];
    server.use(
      detailHandler(),
      http.post(`${API}/admin/savers/orders/${DEAD_ORDER.orderId}/refund`, async ({ request }) => {
        sent.push({ body: await request.json(), key: request.headers.get("Idempotency-Key") });
        if (sent.length === 1) return apiError(400, "SAVERS_REFUND_EXCEEDS_REMAINING");
        return HttpResponse.json({ ...DEAD_ORDER, refundedMinor: 450 });
      }),
    );
    render(<OrderDetail orderId={DEAD_ORDER.orderId} />);
    fireEvent.click(await screen.findByRole("button", { name: C.refund }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(C.refundAmountHint("$12.00", "$0.00"))).toBeInTheDocument();
    const submit = within(dialog).getByRole("button", { name: C.refund });
    fireEvent.change(within(dialog).getByLabelText(C.refundAmount), { target: { value: "4.50" } });
    fireEvent.click(within(dialog).getByLabelText(new RegExp(ADMIN_COMMON.businessCaused)));
    expect(submit).toBeDisabled();
    typeReason(dialog, "Wrong item packed");
    expect(submit).toBeEnabled();
    fireEvent.click(submit);
    expect(await within(dialog).findByText(ADMIN_COMMON.refundExceeds)).toBeInTheDocument();
    fireEvent.click(submit);
    expect(await screen.findByText(C.refundRequested)).toBeInTheDocument();
    expect(sent).toHaveLength(2);
    expect(sent[0].body).toEqual({ amountMinor: 450, businessCaused: true, reason: "Wrong item packed" });
    expect(sent[0].key).toMatch(/^[0-9a-f-]{36}$/);
    expect(sent[1].key).toBe(sent[0].key);
  });

  it("cancel needs a reason; 409 says only awaiting-collection orders can be cancelled", async () => {
    const sent: unknown[] = [];
    server.use(
      detailHandler(),
      http.post(`${API}/admin/savers/orders/${DEAD_ORDER.orderId}/cancel`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ statusCode: 409, message: "x" }, { status: 409 });
      }),
    );
    render(<OrderDetail orderId={DEAD_ORDER.orderId} />);
    fireEvent.click(await screen.findByRole("button", { name: C.cancel }));
    const dialog = await screen.findByRole("dialog");
    const submit = within(dialog).getByRole("button", { name: C.cancel });
    expect(submit).toBeDisabled();
    typeReason(dialog, "Store closed early");
    fireEvent.click(submit);
    expect(await within(dialog).findByText(C.cancelConflict)).toBeInTheDocument();
    expect(sent).toEqual([{ reason: "Store closed early", businessCaused: false }]);
  });

  it("never renders consumer details, even if the timeline data carries them", async () => {
    const leaky: AdminOrderDetail = {
      ...DEAD_ORDER,
      timeline: [
        {
          type: "PAID",
          actorType: "CONSUMER",
          at: "2026-12-01T03:00:00.000Z",
          data: {
            purchaserName: "Jane Citizen",
            email: "jane@example.com",
            phone: "+61400000000",
            consumerRef: "cons_abc",
            totalMinor: 1200,
          },
        },
        ...DEAD_ORDER.timeline,
      ],
    };
    server.use(detailHandler(leaky));
    render(<OrderDetail orderId={leaky.orderId} />);
    expect(await screen.findByText(/totalMinor: \$12\.00/)).toBeInTheDocument();
    const text = document.body.textContent ?? "";
    for (const pii of ["Jane Citizen", "jane@example.com", "+61400000000", "cons_abc"]) {
      expect(text).not.toContain(pii);
    }
    expect(screen.getByText(/reason: Confirmed with the business/)).toBeInTheDocument();
  });
});
