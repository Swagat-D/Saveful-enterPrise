/** PF5 D06 Plan & modules (CONTRACT B.8, §E; api/PB3, api/S16). */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminPlanModules } from "@/components/savers/AdminPlanModules";
import { AdminSiteBillingCode } from "@/components/savers/AdminSiteBillingCode";
import { D06, D06_DRAFT, D07_DRAFT } from "@/lib/savers/modulesCopy";
import type { PastDueRow } from "@/lib/saversTypes";
import { API, server } from "@/test/msw/server";
import { apiError } from "@/test/savers/harness";
import { resetNav } from "@/test/savers/navMock";
import { D06_MODULES, D06_PREVIEW, D06_PRICES } from "./fixtures";

vi.mock("next/navigation", () => import("@/test/savers/navMock"));

const ORG = 42;
const REASON = "Agreement signed 12 Dec";

beforeEach(() => resetNav());

function serve(pastDue: PastDueRow[] = []) {
  server.use(
    http.get(`${API}/admin/organisations/${ORG}/modules`, () => HttpResponse.json(D06_MODULES)),
    http.get(`${API}/admin/organisations/${ORG}/prices`, () => HttpResponse.json(D06_PRICES)),
    http.get(`${API}/admin/organisations/${ORG}/monthly-fee-preview`, () => HttpResponse.json(D06_PREVIEW)),
    http.get(`${API}/admin/billing/past-due`, () =>
      HttpResponse.json({ rows: pastDue, pagination: { page: 1, pageSize: 100, total: pastDue.length, totalPages: 1 } }),
    ),
  );
}

async function renderTab() {
  render(<AdminPlanModules orgId={String(ORG)} />);
  await screen.findByTestId("d06-next-total");
}

function dialog() {
  return screen.getByRole("dialog");
}

describe("D06 Plan & modules", () => {
  it("renders $882 and 'now $1,032' from the API preview", async () => {
    serve();
    await renderTab();
    expect(screen.getByTestId("d06-next-total")).toHaveTextContent("$882");
    expect(
      screen.getByText("per month from 1 Jan 2027, ex GST (now $1,032). No part-month charges."),
    ).toBeInTheDocument();
    expect(screen.getByText("5 sites with both modules × $129")).toBeInTheDocument();
    expect(screen.getByText("2 sites Make Food Count only × $79")).toBeInTheDocument();
    expect(screen.getByText("1 site Saveful Connect only × $79")).toBeInTheDocument();
    expect(screen.getByText("Savers at 7 sites")).toBeInTheDocument();
    expect(screen.getByText("18% of sales")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Organisation-wide. Agreed: $99 a month credited against commission; commission 10%; onboarding fee $0.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(D06.connect)).toHaveValue("79");
    expect(screen.getByLabelText(D06.both)).toHaveValue("129");
    expect(screen.getByLabelText(D06.commission)).toHaveValue("18");
    expect(screen.getByText(D06.auditNote)).toBeInTheDocument();
  });

  it("billing code save needs a reason", async () => {
    serve();
    const sent: unknown[] = [];
    server.use(
      http.put(`${API}/admin/sites/101/billing-code`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ siteId: 101, organisationId: ORG, billingCode: "VIC-001" });
      }),
    );
    await renderTab();
    fireEvent.click(screen.getByRole("button", { name: `${D06_DRAFT.editCode} ${D06_DRAFT.billingCode}: Melbourne CBD` }));
    const d = dialog();
    fireEvent.change(within(d).getByLabelText(D06_DRAFT.billingCode), { target: { value: "VIC-001" } });
    const confirm = within(d).getByRole("button", { name: D06_DRAFT.codeSave });
    expect(confirm).toBeDisabled();
    fireEvent.change(within(d).getByLabelText(/Reason/), { target: { value: "ab" } });
    expect(confirm).toBeDisabled();
    fireEvent.change(within(d).getByLabelText(/Reason/), { target: { value: REASON } });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);
    await waitFor(() => expect(sent).toEqual([{ billingCode: "VIC-001", reason: REASON }]));
    expect(await screen.findByText(D06_DRAFT.codeSaved)).toBeInTheDocument();
  });

  it("an empty billing code clears it (null) and over 40 characters is refused", async () => {
    serve();
    const sent: unknown[] = [];
    server.use(
      http.put(`${API}/admin/sites/102/billing-code`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ siteId: 102, organisationId: ORG, billingCode: null });
      }),
    );
    await renderTab();
    fireEvent.click(screen.getByRole("button", { name: `${D06_DRAFT.editCode} ${D06_DRAFT.billingCode}: South Yarra` }));
    const d = dialog();
    fireEvent.change(within(d).getByLabelText(/Reason/), { target: { value: REASON } });
    fireEvent.change(within(d).getByLabelText(D06_DRAFT.billingCode), { target: { value: "x".repeat(41) } });
    expect(within(d).getByText(D06_DRAFT.codeTooLong)).toBeInTheDocument();
    expect(within(d).getByRole("button", { name: D06_DRAFT.codeSave })).toBeDisabled();
    fireEvent.change(within(d).getByLabelText(D06_DRAFT.billingCode), { target: { value: "  " } });
    fireEvent.click(within(d).getByRole("button", { name: D06_DRAFT.codeSave }));
    await waitFor(() => expect(sent).toEqual([{ billingCode: null, reason: REASON }]));
  });

  it("move to module billing needs a reason", async () => {
    serve();
    const sent: unknown[] = [];
    server.use(
      http.post(`${API}/admin/organisations/${ORG}/billing/modules-switch`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ type: "SWITCHED", billingModel: "MODULES", startsOn: "2027-01-01" });
      }),
    );
    await renderTab();
    expect(screen.getByText(D06_DRAFT.modelPlan)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: D06_DRAFT.moveToModules }));
    const d = dialog();
    const confirm = within(d).getByRole("button", { name: D06_DRAFT.moveToModules });
    expect(confirm).toBeDisabled();
    fireEvent.change(within(d).getByLabelText(/Reason/), { target: { value: REASON } });
    fireEvent.click(confirm);
    await waitFor(() => expect(sent).toEqual([{ reason: REASON, confirm: true }]));
    expect(await screen.findByText(D06_DRAFT.moved("1 Jan 2027"))).toBeInTheDocument();
  });

  it("explains why module billing is unavailable (details.reason)", async () => {
    serve();
    server.use(
      http.post(`${API}/admin/organisations/${ORG}/billing/modules-switch`, () =>
        apiError(409, "SAVERS_MODULE_BILLING_UNAVAILABLE", { reason: "NOT_CARD_BILLED" }),
      ),
    );
    await renderTab();
    fireEvent.click(screen.getByRole("button", { name: D06_DRAFT.moveToModules }));
    fireEvent.change(within(dialog()).getByLabelText(/Reason/), { target: { value: REASON } });
    fireEvent.click(within(dialog()).getByRole("button", { name: D06_DRAFT.moveToModules }));
    expect(await within(dialog()).findByText(D06_DRAFT.unavailable.NOT_CARD_BILLED)).toBeInTheDocument();
  });

  it("Save changes sends only what changed, with the reason, then refetches the preview", async () => {
    serve();
    const modulePuts: unknown[] = [];
    const pricePosts: unknown[] = [];
    let previews = 0;
    server.use(
      http.put(`${API}/admin/organisations/${ORG}/modules`, async ({ request }) => {
        modulePuts.push(await request.json());
        return HttpResponse.json(D06_MODULES);
      }),
      http.post(`${API}/admin/organisations/${ORG}/prices`, async ({ request }) => {
        pricePosts.push(await request.json());
        return HttpResponse.json(D06_PRICES, { status: 201 });
      }),
      http.get(`${API}/admin/organisations/${ORG}/monthly-fee-preview`, () => {
        previews += 1;
        return HttpResponse.json(D06_PREVIEW);
      }),
    );
    await renderTab();
    const save = screen.getByRole("button", { name: new RegExp(`^${D06.save}$`) });
    expect(save).toBeDisabled();
    fireEvent.click(screen.getByRole("switch", { name: D07_DRAFT.switchLabel("Saveful Connect", "Fitzroy") }));
    fireEvent.change(screen.getByLabelText(D06.connect), { target: { value: "85" } });
    const from = (screen.getByLabelText(D06.appliesFrom) as HTMLSelectElement).value;
    expect(from).toMatch(/^\d{4}-\d{2}-01$/);
    fireEvent.click(save);
    const confirm = within(dialog()).getByRole("button", { name: D06_DRAFT.confirmSave });
    expect(confirm).toBeDisabled();
    fireEvent.change(within(dialog()).getByLabelText(/Reason/), { target: { value: REASON } });
    fireEvent.click(confirm);
    await waitFor(() => expect(pricePosts).toHaveLength(1));
    expect(modulePuts).toEqual([{ sites: [{ siteId: 104, module: "CONNECT", enabled: true }], reason: REASON }]);
    expect(pricePosts).toEqual([{ effectiveFrom: from, items: [{ priceKey: "CONNECT", amountMinor: 8500 }], reason: REASON }]);
    expect(await screen.findByText(D06_DRAFT.saved)).toBeInTheDocument();
    expect(previews).toBe(2);
  });

  it("highlights the reason on SAVERS_REASON_REQUIRED and shows SAVERS_INVALID_PRICE's message", async () => {
    serve();
    server.use(
      http.post(`${API}/admin/organisations/${ORG}/prices`, () =>
        HttpResponse.json(
          { statusCode: 400, code: "SAVERS_INVALID_PRICE", message: "effectiveFrom must be the 1st of a future month", details: {} },
          { status: 400 },
        ),
      ),
    );
    await renderTab();
    fireEvent.change(screen.getByLabelText(D06.mfc), { target: { value: "80" } });
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${D06.save}$`) }));
    fireEvent.change(within(dialog()).getByLabelText(/Reason/), { target: { value: REASON } });
    fireEvent.click(within(dialog()).getByRole("button", { name: D06_DRAFT.confirmSave }));
    expect(await within(dialog()).findByText("effectiveFrom must be the 1st of a future month")).toBeInTheDocument();

    server.use(http.post(`${API}/admin/organisations/${ORG}/prices`, () => apiError(400, "SAVERS_REASON_REQUIRED")));
    fireEvent.click(within(dialog()).getByRole("button", { name: D06_DRAFT.confirmSave }));
    await waitFor(() => expect(within(dialog()).getByLabelText(/Reason/)).toHaveAttribute("aria-invalid", "true"));
  });

  it("shows past-due status from the admin list", async () => {
    serve([
      {
        orgId: ORG,
        orgName: "The Coffee Co.",
        amountMinor: 88200,
        currency: "AUD",
        since: "2027-01-02T00:00:00.000Z",
        attempts: 2,
        billingModel: "MODULES",
        plan: null,
        stripeInvoiceId: "in_1",
      },
    ]);
    await renderTab();
    expect(await screen.findByText(D06_DRAFT.pastDue)).toBeInTheDocument();
    expect(screen.getByText(D06_DRAFT.pastDueBody("$882", "2 Jan 2027", 2))).toBeInTheDocument();
  });

  it("an invalid amount blocks Save", async () => {
    serve();
    await renderTab();
    fireEvent.change(screen.getByLabelText(D06.both), { target: { value: "12x" } });
    expect(screen.getByText(D06_DRAFT.invalidAmount)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: new RegExp(`^${D06.save}$`) })).toBeDisabled();
  });
});

describe("Admin site form: Billing code", () => {
  it("shows the current code and saves a new one with a reason", async () => {
    server.use(
      http.get(`${API}/admin/organisations/${ORG}/modules`, () =>
        HttpResponse.json({
          ...D06_MODULES,
          sites: D06_MODULES.sites.map((s) => (s.siteId === 103 ? { ...s, billingCode: "VIC-RICH" } : s)),
        }),
      ),
    );
    const sent: unknown[] = [];
    server.use(
      http.put(`${API}/admin/sites/103/billing-code`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ siteId: 103, organisationId: ORG, billingCode: "VIC-03" });
      }),
    );
    render(<AdminSiteBillingCode siteId={103} organisationId={String(ORG)} siteName="Richmond" />);
    expect(await screen.findByText("VIC-RICH")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: D06_DRAFT.editCode }));
    fireEvent.change(within(dialog()).getByLabelText(D06_DRAFT.billingCode), { target: { value: "VIC-03" } });
    expect(within(dialog()).getByRole("button", { name: D06_DRAFT.codeSave })).toBeDisabled();
    fireEvent.change(within(dialog()).getByLabelText(/Reason/), { target: { value: REASON } });
    fireEvent.click(within(dialog()).getByRole("button", { name: D06_DRAFT.codeSave }));
    await waitFor(() => expect(sent).toEqual([{ billingCode: "VIC-03", reason: REASON }]));
    expect(await screen.findByTestId("site-billing-code")).toHaveTextContent("VIC-03");
  });
});
