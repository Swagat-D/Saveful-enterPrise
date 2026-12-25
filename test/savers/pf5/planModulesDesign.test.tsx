/** D06 against the client's design, the organisation's currency, and a save where only the switches got through. */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminPlanModules, AdminPlanModulesPage } from "@/components/savers/AdminPlanModules";
import { D06, D06_DRAFT, D07_DRAFT } from "@/lib/savers/modulesCopy";
import { currencySymbol } from "@/lib/saversFormat";
import type { SaversModules } from "@/lib/saversTypes";
import { API, server } from "@/test/msw/server";
import { resetNav } from "@/test/savers/navMock";
import { D06_MODULES, D06_PREVIEW, D06_PRICES } from "./fixtures";

vi.mock("next/navigation", () => import("@/test/savers/navMock"));
vi.mock("@/components/layout/AdminPortalShell", () => ({
  AdminPortalShell: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

const ORG = 42;
const FITZROY = D07_DRAFT.switchLabel("Saveful Connect", "Fitzroy");

beforeEach(() => resetNav());

function serve(first: SaversModules = D06_MODULES) {
  const state = { modules: first, previews: 0 };
  server.use(
    http.get(`${API}/admin/organisations/${ORG}/modules`, () => HttpResponse.json(state.modules)),
    http.get(`${API}/admin/organisations/${ORG}/prices`, () => HttpResponse.json(D06_PRICES)),
    http.get(`${API}/admin/organisations/${ORG}/monthly-fee-preview`, () => {
      state.previews += 1;
      return HttpResponse.json({ ...D06_PREVIEW, currency: first.currency });
    }),
    http.get(`${API}/admin/billing/past-due`, () =>
      HttpResponse.json({ rows: [], pagination: { page: 1, pageSize: 100, total: 0, totalPages: 1 } }),
    ),
  );
  return state;
}

describe("D06 page", () => {
  it("puts Cancel and Save changes in the organisation's header card, with the design's breadcrumb and tabs", async () => {
    serve();
    const onTab = vi.fn();
    render(
      <AdminPlanModulesPage
        orgId={String(ORG)}
        orgName="The Coffee Co."
        orgType="Food Business / Surplus Provider"
        status="Active"
        organisationsHref="/admin/organisations"
        organisationHref="/admin/organisations/42"
        tabs={[
          { id: "overview", label: "Overview" },
          { id: "modules", label: "Plan & modules" },
        ]}
        tab="modules"
        onTab={onTab}
      />,
    );
    await screen.findByTestId("d06-next-total");
    expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toHaveTextContent(
      "Dashboard / Organisations / The Coffee Co. / Plan & modules",
    );
    const header = screen.getByRole("heading", { level: 1, name: "The Coffee Co." }).closest("header")!;
    expect(header).toHaveTextContent("Enterprise · 8 sites · Active");
    expect(within(header).getByRole("button", { name: D06.cancel })).toBeDisabled();
    expect(within(header).getByRole("button", { name: D06.save })).toBeDisabled();
    fireEvent.click(screen.getByRole("switch", { name: FITZROY }));
    expect(within(header).getByRole("button", { name: D06.save })).toBeEnabled();
    fireEvent.click(screen.getByRole("tab", { name: "Overview" }));
    expect(onTab).toHaveBeenCalledWith("overview");
  });
});

describe("D06 amounts and market rate (SG1)", () => {
  it("shows each line's amount, the market rate and what isn't priced yet", async () => {
    serve({ ...D06_MODULES, saversCommission: { rateBps: 1800, marketRateBps: 2000, agreed: true } });
    const unpriced = { ...D06_MODULES.sites[7], siteId: 109, name: "Geelong", monthlyFeeMinor: null };
    server.use(
      http.get(`${API}/admin/organisations/${ORG}/prices`, () =>
        HttpResponse.json({ ...D06_PRICES, saversCommission: { rateBps: 2000, marketRateBps: 2000, agreed: false } }),
      ),
      http.get(`${API}/admin/organisations/${ORG}/monthly-fee-preview`, () =>
        HttpResponse.json({
          ...D06_PREVIEW,
          next: {
            ...D06_PREVIEW.next,
            sites: [...D06_MODULES.sites, unpriced],
            sitesTotalMinor: 88200,
            feeLines: [
              { priceKey: "MFC_CONNECT", sites: 5, amountMinor: 12900, totalMinor: 64500 },
              { priceKey: "MFC", sites: 2, amountMinor: 7900, totalMinor: 15800 },
              { priceKey: "CONNECT", sites: 1, amountMinor: 7900, totalMinor: 7900 },
            ],
          },
        }),
      ),
    );
    render(<AdminPlanModules orgId={String(ORG)} />);
    await screen.findByTestId("d06-next-total");
    const line = (text: string) => screen.getByText(text).closest("li")!;
    expect(line("5 sites with both modules × $129")).toHaveTextContent("$645");
    expect(line("2 sites Make Food Count only × $79")).toHaveTextContent("$158");
    expect(line(D06.lineConnect(1, D06_DRAFT.priceNotSet))).toBeInTheDocument();
    expect(line("Savers at 7 sites")).toHaveTextContent("18% of sales");
    expect(screen.getByLabelText(D06.commission).parentElement).toHaveTextContent("% (market rate 20%)");
  });
});

describe("D06 currency", () => {
  it("shows the organisation's currency before each amount", async () => {
    serve({ ...D06_MODULES, currency: "GBP" });
    render(<AdminPlanModules orgId={String(ORG)} />);
    await screen.findByTestId("d06-next-total");
    expect(screen.getByLabelText(D06.connect).parentElement).toHaveTextContent(`GBP ${D06.perSite}`);
    expect(screen.getByLabelText(D06.connect).parentElement).not.toHaveTextContent("$");
    expect(currencySymbol("AUD")).toBe("$");
  });
});

describe("D06 partly failed save", () => {
  it("reloads the saved switches, keeps the typed price, and sends only the price on retry", async () => {
    const state = serve();
    const puts: unknown[] = [];
    const posts: Record<string, unknown>[] = [];
    const saved: SaversModules = {
      ...D06_MODULES,
      sites: D06_MODULES.sites.map((s) => (s.siteId === 104 ? { ...s, modules: { ...s.modules, CONNECT: true } } : s)),
    };
    server.use(
      http.put(`${API}/admin/organisations/${ORG}/modules`, async ({ request }) => {
        puts.push(await request.json());
        state.modules = saved;
        return HttpResponse.json(saved);
      }),
      http.post(`${API}/admin/organisations/${ORG}/prices`, async ({ request }) => {
        posts.push((await request.json()) as Record<string, unknown>);
        return posts.length === 1 ? HttpResponse.json({}, { status: 500 }) : HttpResponse.json(D06_PRICES, { status: 201 });
      }),
    );
    render(<AdminPlanModules orgId={String(ORG)} />);
    await screen.findByTestId("d06-next-total");
    fireEvent.click(screen.getByRole("switch", { name: FITZROY }));
    fireEvent.change(screen.getByLabelText(D06.connect), { target: { value: "85" } });
    fireEvent.click(screen.getByRole("button", { name: D06.save }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: "New agreement" } });
    fireEvent.click(within(dialog).getByRole("button", { name: D06_DRAFT.confirmSave }));

    expect(await within(dialog).findByText(D06_DRAFT.saveError)).toBeInTheDocument();
    expect(screen.getByText(D06_DRAFT.partlySaved)).toBeInTheDocument();
    expect(state.previews).toBe(2);
    expect(screen.getByLabelText(D06.connect)).toHaveValue("85");
    expect(document.querySelector(`[role="switch"][aria-label="${FITZROY}"]`)).toHaveAttribute("aria-checked", "true");

    fireEvent.click(within(dialog).getByRole("button", { name: D06_DRAFT.confirmSave }));
    expect(await screen.findByText(D06_DRAFT.saved)).toBeInTheDocument();
    await waitFor(() => expect(posts).toHaveLength(2));
    expect(puts).toHaveLength(1);
    expect(posts[1]).toMatchObject({ items: [{ priceKey: "CONNECT", amountMinor: 8500 }] });
    expect(screen.queryByText(D06_DRAFT.partlySaved)).not.toBeInTheDocument();
  });
});
