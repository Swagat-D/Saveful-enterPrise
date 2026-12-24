/** PF4b: Refunds & issues: propose / resolve, flag review (consumerRef only), Issue a recall (CONTRACT §E, S11c). */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { IssuesTab } from "@/components/savers/admin/IssuesTab";
import { ADMIN_COMMON, ADMIN_ISSUES as C } from "@/components/savers/admin/copy";
import type { AdminFlagRow } from "@/lib/saversTypes";
import { API, server } from "@/test/msw/server";
import { apiError } from "@/test/savers/harness";
import { resetNav } from "@/test/savers/navMock";
import { ACTIVE_BUSINESS, OPEN_ISSUE, PROPOSED_ISSUE, RECALL, page } from "@/test/savers/pf4/fixtures";

vi.mock("next/navigation", () => import("@/test/savers/navMock"));

beforeEach(() => resetNav());

const FLAG: AdminFlagRow = {
  id: 7,
  consumerRef: "cons_7f3k",
  reason: "NO_SHOWS",
  count: 3,
  status: "OPEN",
  note: null,
  reviewedAt: null,
  createdAt: "2026-12-01T03:00:00.000Z",
};

function handlers(flags: unknown[] = [FLAG]) {
  server.use(
    http.get(`${API}/admin/savers/issues`, () => HttpResponse.json(page([OPEN_ISSUE]))),
    http.get(`${API}/admin/savers/flags`, () => HttpResponse.json(page(flags))),
    http.get(`${API}/admin/savers/businesses`, () => HttpResponse.json(page([ACTIVE_BUSINESS]))),
  );
}

function issueRow() {
  return screen.getByText(OPEN_ISSUE.orderReference).closest("tr") as HTMLElement;
}

describe("Customer issues", () => {
  it("proposes a refund with { refundMinor, reason } once amount and reason are in (fixture admin/issue-propose.json)", async () => {
    handlers();
    const sent: unknown[] = [];
    server.use(
      http.post(`${API}/admin/savers/issues/${OPEN_ISSUE.id}/propose`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json(PROPOSED_ISSUE);
      }),
    );
    render(<IssuesTab />);
    await screen.findByText(OPEN_ISSUE.orderReference);
    expect(within(issueRow()).getByText(C.statuses.AWAITING_ADMIN)).toBeInTheDocument();
    fireEvent.click(within(issueRow()).getByRole("button", { name: C.propose }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(C.amountHint("$8.00"))).toBeInTheDocument();
    const submit = within(dialog).getByRole("button", { name: C.propose });
    fireEvent.change(within(dialog).getByLabelText(C.proposeAmount), { target: { value: "4" } });
    expect(submit).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText(ADMIN_COMMON.reasonLabel), { target: { value: "Half missing" } });
    fireEvent.click(submit);
    expect(await screen.findByText(C.proposed)).toBeInTheDocument();
    expect(sent).toEqual([{ refundMinor: 400, reason: "Half missing" }]);
    expect(within(issueRow()).getByText(C.statuses.AWAITING_BUSINESS)).toBeInTheDocument();
  });

  it("resolves NO_REFUND without refundMinor; 409 says it is already resolved", async () => {
    handlers();
    const sent: unknown[] = [];
    server.use(
      http.post(`${API}/admin/savers/issues/${OPEN_ISSUE.id}/resolve`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ statusCode: 409, message: "resolved" }, { status: 409 });
      }),
    );
    render(<IssuesTab />);
    await screen.findByText(OPEN_ISSUE.orderReference);
    fireEvent.click(within(issueRow()).getByRole("button", { name: C.resolve }));
    const dialog = await screen.findByRole("dialog");
    const submit = within(dialog).getByRole("button", { name: C.resolve });
    fireEvent.click(within(dialog).getByLabelText(C.resolutionNoRefund));
    expect(submit).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText(ADMIN_COMMON.reasonLabel), { target: { value: "Photo shows full bag" } });
    fireEvent.click(submit);
    expect(await within(dialog).findByText(C.alreadyResolved)).toBeInTheDocument();
    expect(sent).toEqual([{ resolution: "NO_REFUND", businessCaused: false, reason: "Photo shows full bag" }]);
  });

  it("resolves REFUND with the amount", async () => {
    handlers();
    const sent: unknown[] = [];
    server.use(
      http.post(`${API}/admin/savers/issues/${OPEN_ISSUE.id}/resolve`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ ...OPEN_ISSUE, status: "RESOLVED", resolution: "REFUND", refundMinor: 800 });
      }),
    );
    render(<IssuesTab />);
    await screen.findByText(OPEN_ISSUE.orderReference);
    fireEvent.click(within(issueRow()).getByRole("button", { name: C.resolve }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(C.refundAmount), { target: { value: "8.00" } });
    fireEvent.click(within(dialog).getByLabelText(new RegExp(ADMIN_COMMON.businessCaused)));
    fireEvent.change(within(dialog).getByLabelText(ADMIN_COMMON.reasonLabel), { target: { value: "Missing items" } });
    fireEvent.click(within(dialog).getByRole("button", { name: C.resolve }));
    expect(await screen.findByText(C.resolved)).toBeInTheDocument();
    expect(sent).toEqual([{ resolution: "REFUND", refundMinor: 800, businessCaused: true, reason: "Missing items" }]);
    expect(within(issueRow()).getByRole("button", { name: C.resolve })).toBeDisabled();
  });
});

describe("Customer flags", () => {
  it("shows only consumerRef (never other consumer fields) and reviews with { note }", async () => {
    // Even if a response carried personal fields, the screen must not render them.
    handlers([{ ...FLAG, email: "jane@example.com", name: "Jane Citizen", phone: "+61400000000" }]);
    const sent: unknown[] = [];
    server.use(
      http.post(`${API}/admin/savers/flags/7/review`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ ...FLAG, status: "REVIEWED", note: "Spoke to support" });
      }),
    );
    render(<IssuesTab />);
    expect(await screen.findByText("cons_7f3k")).toBeInTheDocument();
    const text = document.body.textContent ?? "";
    for (const pii of ["jane@example.com", "Jane Citizen", "+61400000000"]) expect(text).not.toContain(pii);

    fireEvent.click(screen.getByRole("button", { name: C.review }));
    const dialog = await screen.findByRole("dialog");
    const submit = within(dialog).getByRole("button", { name: C.review });
    expect(submit).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText(C.noteLabel), { target: { value: "Spoke to support" } });
    fireEvent.click(submit);
    expect(await screen.findByText(C.reviewed)).toBeInTheDocument();
    expect(sent).toEqual([{ note: "Spoke to support" }]);
    expect(screen.getByText(C.flagStatuses.REVIEWED, { selector: "span" })).toBeInTheDocument();
  });

  it("an anonymised consumer shows as Anonymised", async () => {
    handlers([{ ...FLAG, consumerRef: null }]);
    render(<IssuesTab />);
    expect(await screen.findByText(ADMIN_COMMON.anonymised)).toBeInTheDocument();
  });
});

describe("Issue a recall", () => {
  it("sends { organisationId, batchNumber, productId?, reason, instructions } (fixture admin/recall.json)", async () => {
    handlers();
    const sent: unknown[] = [];
    server.use(
      http.post(`${API}/admin/savers/recalls`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json(RECALL);
      }),
    );
    render(<IssuesTab />);
    fireEvent.click(await screen.findByRole("button", { name: C.recall }));
    const dialog = await screen.findByRole("dialog");
    const submit = within(dialog).getByRole("button", { name: C.recallSubmit });
    await within(dialog).findByRole("option", { name: ACTIVE_BUSINESS.name });
    fireEvent.change(within(dialog).getByLabelText(new RegExp(C.organisation)), { target: { value: "1" } });
    fireEvent.change(within(dialog).getByLabelText(new RegExp(C.batch)), { target: { value: " LOT-42 " } });
    fireEvent.change(within(dialog).getByLabelText(new RegExp(C.instructions)), { target: { value: "Do not eat" } });
    expect(submit).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText(C.recallReason), { target: { value: "Undeclared peanut" } });
    expect(submit).toBeEnabled();
    fireEvent.click(submit);
    expect(await screen.findByText(C.recalled(1, 0, 0))).toBeInTheDocument();
    expect(sent).toEqual([
      { organisationId: 1, batchNumber: "LOT-42", reason: "Undeclared peanut", instructions: "Do not eat" },
    ]);
  });

  it("404 says the organisation was not found", async () => {
    handlers();
    server.use(http.post(`${API}/admin/savers/recalls`, () => HttpResponse.json({ statusCode: 404 }, { status: 404 })));
    render(<IssuesTab />);
    fireEvent.click(await screen.findByRole("button", { name: C.recall }));
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByRole("option", { name: ACTIVE_BUSINESS.name });
    fireEvent.change(within(dialog).getByLabelText(new RegExp(C.organisation)), { target: { value: "1" } });
    fireEvent.change(within(dialog).getByLabelText(new RegExp(C.productId)), { target: { value: "prd_1" } });
    fireEvent.change(within(dialog).getByLabelText(new RegExp(C.batch)), { target: { value: "LOT-42" } });
    fireEvent.change(within(dialog).getByLabelText(new RegExp(C.instructions)), { target: { value: "Do not eat" } });
    fireEvent.change(within(dialog).getByLabelText(C.recallReason), { target: { value: "Undeclared peanut" } });
    fireEvent.click(within(dialog).getByRole("button", { name: C.recallSubmit }));
    expect(await within(dialog).findByText(C.unknownOrganisation)).toBeInTheDocument();
    await waitFor(() => expect(within(dialog).getByRole("button", { name: C.recallSubmit })).toBeEnabled());
  });

  it("maps SAVERS_REASON_REQUIRED from the API", async () => {
    handlers();
    server.use(http.post(`${API}/admin/savers/recalls`, () => apiError(400, "SAVERS_REASON_REQUIRED")));
    render(<IssuesTab />);
    fireEvent.click(await screen.findByRole("button", { name: C.recall }));
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByRole("option", { name: ACTIVE_BUSINESS.name });
    fireEvent.change(within(dialog).getByLabelText(new RegExp(C.organisation)), { target: { value: "1" } });
    fireEvent.change(within(dialog).getByLabelText(new RegExp(C.batch)), { target: { value: "LOT-42" } });
    fireEvent.change(within(dialog).getByLabelText(new RegExp(C.instructions)), { target: { value: "Do not eat" } });
    fireEvent.change(within(dialog).getByLabelText(C.recallReason), { target: { value: "abc" } });
    fireEvent.click(within(dialog).getByRole("button", { name: C.recallSubmit }));
    expect(await within(dialog).findByText(ADMIN_COMMON.reasonRequired)).toBeInTheDocument();
  });
});
