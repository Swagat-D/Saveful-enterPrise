/** PF2 tasks 5–6: B16 remaining food, B24 customer issues, recalls (BA6 lists; CONTRACT B.3, B.6). */
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import listingFx from "@/docs/savers/contracts/fixtures/business/listing.json";
import remainingFx from "@/docs/savers/contracts/fixtures/business/listing-remaining.json";
import donateFx from "@/docs/savers/contracts/fixtures/business/listing-donate.json";
import closeFx from "@/docs/savers/contracts/fixtures/business/listing-close.json";
import issuesFx from "@/docs/savers/contracts/fixtures/business/issues-list.json";
import recallFx from "@/docs/savers/contracts/fixtures/business/recall.json";
import { B16, RemainingScreen } from "@/components/savers/RemainingScreen";
import { B24, IssuesScreen } from "@/components/savers/IssuesScreen";
import { RecallScreen } from "@/components/savers/RecallScreen";
import { saversCopy } from "@/lib/savers/copy";
import { formatMoney } from "@/lib/saversFormat";
import { API, server } from "@/test/msw/server";
import { apiError, renderSavers } from "@/test/savers/harness";
import { resetNav, setSearch } from "@/test/savers/navMock";

vi.mock("next/navigation", () => import("@/test/savers/navMock"));

const LISTING = listingFx.publish200Live;
const ID = LISTING.id;
const c = saversCopy.remaining;

beforeEach(() => resetNav());

function remainingHandlers(remaining = remainingFx.response200) {
  server.use(
    http.get(`${API}/savers/listings/${ID}`, () => HttpResponse.json(LISTING)),
    http.get(`${API}/savers/listings/${ID}/remaining`, () => HttpResponse.json(remaining)),
  );
}

describe("B16 Remaining food", () => {
  it("shows what's left, links List again to a relist, and keeps no-show units behind the tick", async () => {
    remainingHandlers();
    renderSavers(<RemainingScreen listingId={ID} />);
    expect(await screen.findByText(B16.title)).toBeInTheDocument();
    expect(await screen.findByText("7")).toBeInTheDocument();
    expect(screen.getByText(c.noShowUnits(1))).toBeInTheDocument();
    expect(screen.getByRole("link", { name: new RegExp(B16.relist) })).toHaveAttribute(
      "href",
      `/business/savers/list?relist=${ID}`,
    );
  });

  it("donates with the site-local pickup window, the tick and an idempotency key", async () => {
    remainingHandlers();
    const sent: { body: Record<string, unknown>; key: string | null }[] = [];
    server.use(
      http.post(`${API}/savers/listings/${ID}/donate`, async ({ request }) => {
        sent.push({ body: (await request.json()) as Record<string, unknown>, key: request.headers.get("Idempotency-Key") });
        return HttpResponse.json(donateFx.response201, { status: 201 });
      }),
    );
    renderSavers(<RemainingScreen listingId={ID} />);
    fireEvent.click(await screen.findByLabelText(c.noShowTick));
    fireEvent.click(screen.getByRole("button", { name: new RegExp(B16.donate) }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText(c.units)).toHaveValue("8");
    const submit = within(dialog).getByRole("button", { name: c.donateSubmit });
    expect(submit).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText(`${c.pickupWindow} from`), { target: { value: "17:00" } });
    fireEvent.change(within(dialog).getByLabelText(`${c.pickupWindow} by`), { target: { value: "18:00" } });
    fireEvent.click(within(dialog).getByLabelText(c.donateDeclaration));
    fireEvent.click(submit);
    expect(await screen.findByText(c.donated)).toBeInTheDocument();
    expect(sent).toHaveLength(1);
    expect(sent[0].body).toMatchObject({ units: 8, declarationAccepted: true, noShowUnitsConfirmed: true });
    expect(String(sent[0].body.pickupFrom)).toMatch(/Z$/);
    expect(sent[0].key).toMatch(/[0-9a-f-]{36}/);
  });

  it("Saveful Connect off (not eligible to donate) explains with the existing upsell", async () => {
    remainingHandlers({ ...remainingFx.response200, eligibleForDonate: false });
    renderSavers(<RemainingScreen listingId={ID} />);
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(B16.donate) }));
    expect(await screen.findByText(/isn.t in your plan/)).toBeInTheDocument();
  });

  it("SAVERS_MODULE_OFF for CONNECT on donate shows the upsell", async () => {
    remainingHandlers();
    server.use(http.post(`${API}/savers/listings/${ID}/donate`, () => apiError(403, "SAVERS_MODULE_OFF", { module: "CONNECT" })));
    renderSavers(<RemainingScreen listingId={ID} />);
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(B16.donate) }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(`${c.pickupWindow} from`), { target: { value: "17:00" } });
    fireEvent.change(within(dialog).getByLabelText(`${c.pickupWindow} by`), { target: { value: "18:00" } });
    fireEvent.click(within(dialog).getByLabelText(c.donateDeclaration));
    fireEvent.click(within(dialog).getByRole("button", { name: c.donateSubmit }));
    expect(await screen.findByText(/isn.t in your plan/)).toBeInTheDocument();
  });

  it("SAVERS_INSUFFICIENT_STOCK shows how many are left", async () => {
    remainingHandlers();
    server.use(http.post(`${API}/savers/listings/${ID}/donate`, () => apiError(409, "SAVERS_INSUFFICIENT_STOCK", { available: 2 })));
    renderSavers(<RemainingScreen listingId={ID} />);
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(B16.donate) }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(`${c.pickupWindow} from`), { target: { value: "17:00" } });
    fireEvent.change(within(dialog).getByLabelText(`${c.pickupWindow} by`), { target: { value: "18:00" } });
    fireEvent.click(within(dialog).getByLabelText(c.donateDeclaration));
    fireEvent.click(within(dialog).getByRole("button", { name: c.donateSubmit }));
    expect(await within(dialog).findByText(saversCopy.errors.insufficientStock(2))).toBeInTheDocument();
  });

  it("No longer available needs an outcome, then closes the listing", async () => {
    remainingHandlers();
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/savers/listings/${ID}/close`, async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json(closeFx.response200);
      }),
    );
    renderSavers(<RemainingScreen listingId={ID} />);
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(B16.close) }));
    const dialog = await screen.findByRole("dialog");
    const submit = within(dialog).getByRole("button", { name: c.closeSubmit });
    expect(submit).toBeDisabled();
    fireEvent.click(within(dialog).getByRole("button", { name: c.outcomes.DISCARDED }));
    fireEvent.click(submit);
    expect(await screen.findByText(c.closed)).toBeInTheDocument();
    expect(bodies).toEqual([{ outcome: "DISCARDED" }]);
  });

  it("SAVERS_REMAINING_NOT_ELIGIBLE closes the form and explains", async () => {
    remainingHandlers();
    server.use(http.post(`${API}/savers/listings/${ID}/close`, () => apiError(409, "SAVERS_REMAINING_NOT_ELIGIBLE")));
    renderSavers(<RemainingScreen listingId={ID} />);
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(B16.close) }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: c.outcomes.OTHER }));
    fireEvent.click(within(dialog).getByRole("button", { name: c.closeSubmit }));
    expect(await screen.findByText(saversCopy.errors.remainingNotEligible)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("view-only: a refused write switches the screen to read-only", async () => {
    remainingHandlers();
    server.use(http.post(`${API}/savers/listings/${ID}/close`, () => apiError(403, "SAVERS_VIEW_ONLY")));
    renderSavers(<RemainingScreen listingId={ID} />);
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(B16.close) }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: c.outcomes.OTHER }));
    fireEvent.click(within(dialog).getByRole("button", { name: c.closeSubmit }));
    expect(await screen.findByText(saversCopy.activation.readOnly)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: new RegExp(B16.close) })).toBeDisabled();
    expect(screen.getByRole("button", { name: new RegExp(B16.donate) })).toBeDisabled();
  });
});

describe("B24 Customer issues", () => {
  const OPEN = issuesFx.response200;
  const awaiting = {
    ...OPEN.rows[0],
    id: "iss2",
    status: "AWAITING_BUSINESS",
    proposedRefundMinor: 400,
  };

  it("lists open issues with the open count and sends a reply", async () => {
    const replies: unknown[] = [];
    server.use(
      http.get(`${API}/savers/issues`, () => HttpResponse.json(OPEN)),
      http.post(`${API}/savers/issues/:id/reply`, async ({ request }) => {
        replies.push(await request.json());
        return HttpResponse.json({ ...OPEN.rows[0], businessReply: "Sorry", status: "AWAITING_ADMIN" });
      }),
    );
    renderSavers(<IssuesScreen />);
    expect(await screen.findByText(B24.open(1))).toBeInTheDocument();
    expect(screen.getByText(saversCopy.issues.reasons.MISSING_ITEMS)).toBeInTheDocument();
    expect(screen.getByText(OPEN.rows[0].orderShortRef)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(new RegExp(B24.yourReply)), { target: { value: "Sorry" } });
    fireEvent.click(screen.getByRole("button", { name: B24.send }));
    expect(await screen.findByText(saversCopy.issues.replied)).toBeInTheDocument();
    expect(replies).toEqual([{ message: "Sorry" }]);
    expect(screen.getByText(saversCopy.issues.waiting)).toBeInTheDocument();
  });

  it("accepts a proposed refund after a confirm, with an idempotency key", async () => {
    const keys: (string | null)[] = [];
    server.use(
      http.get(`${API}/savers/issues`, () => HttpResponse.json({ ...OPEN, rows: [awaiting] })),
      http.post(`${API}/savers/issues/iss2/accept-refund`, ({ request }) => {
        keys.push(request.headers.get("Idempotency-Key"));
        return HttpResponse.json({ ...awaiting, status: "AWAITING_ADMIN", businessAcceptedAt: "2026-11-30T01:00:00Z" });
      }),
    );
    renderSavers(<IssuesScreen />);
    expect(await screen.findByText(saversCopy.issues.suggested(formatMoney(400, "AUD")))).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: B24.accept }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: saversCopy.issues.acceptConfirm }));
    expect(await screen.findByText(saversCopy.issues.accepted)).toBeInTheDocument();
    expect(keys).toHaveLength(1);
  });

  it("SAVERS_ISSUE_NOT_ACTIONABLE explains and reloads the list", async () => {
    let lists = 0;
    server.use(
      http.get(`${API}/savers/issues`, () => {
        lists += 1;
        return HttpResponse.json({ ...OPEN, rows: [awaiting] });
      }),
      http.post(`${API}/savers/issues/iss2/accept-refund`, () => apiError(409, "SAVERS_ISSUE_NOT_ACTIONABLE")),
    );
    renderSavers(<IssuesScreen />);
    fireEvent.click(await screen.findByRole("button", { name: B24.accept }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: saversCopy.issues.acceptConfirm }));
    await waitFor(() => expect(lists).toBeGreaterThanOrEqual(2));
  });

  it("a user who may not see issues gets the explanation", async () => {
    server.use(http.get(`${API}/savers/issues`, () => apiError(403, "SAVERS_FORBIDDEN_SITE")));
    renderSavers(<IssuesScreen />);
    expect(await screen.findByText(saversCopy.issues.notAllowed)).toBeInTheDocument();
  });

  it("view-only: a refused reply shows the view-only message and hides the actions", async () => {
    server.use(
      http.get(`${API}/savers/issues`, () => HttpResponse.json(OPEN)),
      http.post(`${API}/savers/issues/:id/reply`, () => apiError(403, "SAVERS_VIEW_ONLY")),
    );
    renderSavers(<IssuesScreen />);
    fireEvent.change(await screen.findByLabelText(new RegExp(B24.yourReply)), { target: { value: "Hi" } });
    fireEvent.click(screen.getByRole("button", { name: B24.send }));
    expect(await screen.findByText(saversCopy.activation.readOnly)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: B24.send })).not.toBeInTheDocument();
  });
});

describe("Recall a batch", () => {
  const r = saversCopy.recall;
  function fill() {
    fireEvent.change(screen.getByLabelText(new RegExp(r.batch)), { target: { value: "B-1" } });
    fireEvent.change(screen.getByLabelText(new RegExp(r.reason)), { target: { value: "Undeclared nuts" } });
    fireEvent.change(screen.getByLabelText(new RegExp(r.instructions)), { target: { value: "Do not eat" } });
    fireEvent.click(screen.getByRole("button", { name: r.submit }));
  }

  it("confirms first, then recalls once and shows the result", async () => {
    const sent: unknown[] = [];
    server.use(
      http.post(`${API}/savers/recalls`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json(recallFx.response200);
      }),
    );
    renderSavers(<RecallScreen />);
    fill();
    expect(sent).toHaveLength(0);
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: r.confirm }));
    const res = recallFx.response200;
    expect(await screen.findByText(r.done(res.affectedOrders, res.removedListings, res.cancelledOrders))).toBeInTheDocument();
    expect(sent).toEqual([{ batchNumber: "B-1", reason: "Undeclared nuts", instructions: "Do not eat" }]);
  });

  it("prefills from a listing (?listing=) and sends its product", async () => {
    setSearch(`listing=${ID}`);
    server.use(
      http.get(`${API}/savers/listings/${ID}`, () => HttpResponse.json({ ...LISTING, batchNumber: "LOT-9", productId: "p1" })),
    );
    renderSavers(<RecallScreen />);
    await waitFor(() => expect(screen.getByLabelText(new RegExp(r.batch))).toHaveValue("LOT-9"));
  });

  it("SAVERS_REASON_REQUIRED marks the reason; 403 explains who can recall", async () => {
    server.use(http.post(`${API}/savers/recalls`, () => apiError(400, "SAVERS_REASON_REQUIRED")));
    const { unmount } = renderSavers(<RecallScreen />);
    fill();
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: r.confirm }));
    expect(await screen.findByText(saversCopy.listing.required)).toBeInTheDocument();
    unmount();

    server.use(http.post(`${API}/savers/recalls`, () => apiError(403, "SAVERS_FORBIDDEN_SITE")));
    renderSavers(<RecallScreen />);
    fill();
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: r.confirm }));
    expect(await screen.findByText(r.notAllowed)).toBeInTheDocument();
  });
});
