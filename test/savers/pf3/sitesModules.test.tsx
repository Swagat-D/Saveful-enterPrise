/** PF3 D07 Sites & modules (CONTRACT B.8, api/PB3, api/S16). */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SitesModulesScreen } from "@/components/savers/SitesModulesScreen";
import { D07, D07_DRAFT, MODULES_TABLE, S16 } from "@/lib/savers/modulesCopy";
import type { SaversModules, UpdateModulesRequest } from "@/lib/saversTypes";
import { API, server } from "@/test/msw/server";
import { apiError } from "@/test/savers/harness";
import { resetNav } from "@/test/savers/navMock";
import { D07_MODULES } from "./fixtures";

vi.mock("next/navigation", () => import("@/test/savers/navMock"));

const session = vi.hoisted(() => ({ role: "enterprise_super_admin" as string | undefined }));
vi.mock("@/lib/auth", () => ({
  useSession: () => ({ id: "1", name: "Jo Taylor", isHeadAdmin: false, enterpriseRole: session.role }),
}));

const excel = vi.hoisted(() => ({ download: vi.fn() }));
vi.mock("@/lib/saversExcel", () => ({ downloadSaversExcel: excel.download }));

beforeEach(() => {
  resetNav();
  session.role = "enterprise_super_admin";
  excel.download.mockReset();
});

function serve(data: SaversModules = D07_MODULES) {
  server.use(http.get(`${API}/savers/modules`, () => HttpResponse.json(data)));
}

const sw = (name: string) => screen.getByRole("switch", { name });

describe("D07 Sites & modules", () => {
  it("shows the API's monthly fee, module counts, prices and Sell More as returned", async () => {
    serve();
    render(<SitesModulesScreen />);
    expect(await screen.findByTestId("d07-monthly-fee")).toHaveTextContent("$981");
    expect(screen.getByText(D07.bannerTitle)).toBeInTheDocument();
    expect(screen.getByText(D07.bannerBody)).toBeInTheDocument();
    expect(screen.getAllByText("7 of 8 sites")).toHaveLength(2);
    expect(screen.getByText("6 of 8 sites")).toBeInTheDocument();
    expect(screen.getByText("$79 per site, $129 with MFC")).toBeInTheDocument();
    expect(screen.getByText("$79 per site")).toBeInTheDocument();
    expect(screen.getByTestId("sell-more-state")).toHaveTextContent("On");
    expect(screen.getByText(MODULES_TABLE.allSites(8))).toBeInTheDocument();
    expect(screen.getAllByText("7 on")).toHaveLength(2);
    expect(screen.getByText("6 on")).toBeInTheDocument();
  });

  it("shows the agreed commission and the sites' own total (SG1)", async () => {
    serve({ ...D07_MODULES, sitesTotalMinor: 88200, saversCommission: { rateBps: 1800, marketRateBps: 2000, agreed: true } });
    render(<SitesModulesScreen />);
    expect(await screen.findByTestId("d07-monthly-fee")).toHaveTextContent("$981");
    expect(screen.getByText("$882 sites + $99 Sell More")).toBeInTheDocument();
    expect(screen.getByText("18% commission agreed")).toBeInTheDocument();
    const total = screen.getByText(MODULES_TABLE.allSites(8)).closest("tr")!;
    expect(within(total).getByText("$882")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: D07.downloadExcel }));
    expect(excel.download.mock.calls[0][1][0].rows.at(-1).at(-1)).toBe("$882");
  });

  it("doesn't call the market's rate an agreed one", async () => {
    serve({ ...D07_MODULES, saversCommission: { rateBps: 2000, marketRateBps: 2000, agreed: false } });
    render(<SitesModulesScreen />);
    expect(await screen.findByText(D07_DRAFT.commissionMarket("20%"))).toBeInTheDocument();
    expect(screen.queryByText(D07.commissionAgreed("20%"))).toBeNull();
  });

  it("uses the design's breadcrumb and card icons, and a plain Download Excel link", async () => {
    serve();
    const { container } = render(<SitesModulesScreen />);
    await screen.findByTestId("d07-monthly-fee");
    expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toHaveTextContent("Dashboard / Sites / Modules");
    const icons = Array.from(container.querySelectorAll("svg[data-icon]")).map((svg) => svg.getAttribute("data-icon"));
    expect(icons).toEqual(["check", "info", "card", "bag", "heart", "chart", "box"]);
    expect(screen.getByRole("button", { name: D07.downloadExcel }).querySelector("svg")).toBeNull();
  });

  it("warns when Saveful Savers is switched off at a site", async () => {
    serve();
    render(<SitesModulesScreen />);
    await screen.findByTestId("d07-monthly-fee");
    expect(screen.queryByText(D07_DRAFT.saversOffTitle(1))).not.toBeInTheDocument();
    fireEvent.click(sw(D07_DRAFT.switchLabel("Saveful Savers", "Melbourne CBD")));
    expect(screen.getByText(D07_DRAFT.saversOffTitle(1))).toBeInTheDocument();
    expect(screen.getByText(D07_DRAFT.saversOffBody)).toBeInTheDocument();
    fireEvent.click(sw(D07_DRAFT.orgSwitchLabel(MODULES_TABLE.orgSavers)));
    expect(screen.getByText(D07_DRAFT.saversOffOrgTitle)).toBeInTheDocument();
  });

  it("saves only the changed switches and shows the recalculated preview", async () => {
    serve();
    const sent: UpdateModulesRequest[] = [];
    server.use(
      http.put(`${API}/savers/modules`, async ({ request }) => {
        sent.push((await request.json()) as UpdateModulesRequest);
        return HttpResponse.json({
          ...D07_MODULES,
          sites: D07_MODULES.sites.map((s) =>
            s.siteId === 101 ? { ...s, modules: { ...s.modules, SAVERS: false } } : s,
          ),
          monthlyFeeMinor: 88200,
          sellMore: { enabled: false, monthlyFeeMinor: 0 },
        });
      }),
    );
    render(<SitesModulesScreen />);
    await screen.findByTestId("d07-monthly-fee");
    const save = screen.getByRole("button", { name: new RegExp(D07.save) });
    expect(save).toBeDisabled();
    fireEvent.click(sw(D07_DRAFT.switchLabel("Saveful Savers", "Melbourne CBD")));
    // Toggled on and back off: not a change.
    fireEvent.click(sw(D07_DRAFT.switchLabel("Saveful Connect", "Fitzroy")));
    fireEvent.click(sw(D07_DRAFT.switchLabel("Saveful Connect", "Fitzroy")));
    expect(screen.getByText(D07_DRAFT.unsaved)).toBeInTheDocument();
    fireEvent.click(save);
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toEqual({ sites: [{ siteId: 101, module: "SAVERS", enabled: false }] });
    expect(await screen.findByText(D07_DRAFT.saved)).toBeInTheDocument();
    expect(screen.getByTestId("d07-monthly-fee")).toHaveTextContent("$882");
    expect(screen.getAllByText("6 of 8 sites")).toHaveLength(2); // Savers 7 → 6, Connect stays 6
    expect(screen.queryByText(D07_DRAFT.unsaved)).not.toBeInTheDocument();
  });

  it("sends org-wide switches as org", async () => {
    serve();
    const sent: UpdateModulesRequest[] = [];
    server.use(
      http.put(`${API}/savers/modules`, async ({ request }) => {
        sent.push((await request.json()) as UpdateModulesRequest);
        return HttpResponse.json(D07_MODULES);
      }),
    );
    render(<SitesModulesScreen />);
    await screen.findByTestId("d07-monthly-fee");
    fireEvent.click(sw(D07_DRAFT.orgSwitchLabel(MODULES_TABLE.orgConnect)));
    fireEvent.click(screen.getByRole("button", { name: new RegExp(D07.save) }));
    await waitFor(() => expect(sent).toEqual([{ org: { CONNECT: false } }]));
  });

  it("hides switches and Save for a view-only Enterprise Admin", async () => {
    session.role = "enterprise_admin";
    serve();
    render(<SitesModulesScreen />);
    await screen.findByTestId("d07-monthly-fee");
    expect(screen.getByText(D07_DRAFT.viewOnly)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: new RegExp(D07.save) })).not.toBeInTheDocument();
    // Only the read-only Sell More indicator remains, and it is disabled.
    const switches = screen.queryAllByRole("switch");
    expect(switches.every((el) => (el as HTMLButtonElement).disabled)).toBe(true);
    expect(switches).toHaveLength(1);
    const melbourne = screen.getByText("Melbourne CBD").closest("tr")!;
    expect(within(melbourne).getAllByText("On")).toHaveLength(3);
  });

  it("turns read-only when the server refuses the write (403 SAVERS_VIEW_ONLY)", async () => {
    serve();
    server.use(http.put(`${API}/savers/modules`, () => apiError(403, "SAVERS_VIEW_ONLY")));
    render(<SitesModulesScreen />);
    await screen.findByTestId("d07-monthly-fee");
    fireEvent.click(sw(D07_DRAFT.switchLabel("Make Food Count", "Richmond")));
    fireEvent.click(screen.getByRole("button", { name: new RegExp(D07.save) }));
    expect(await screen.findAllByText(D07_DRAFT.viewOnly)).not.toHaveLength(0);
    expect(screen.queryByRole("button", { name: new RegExp(D07.save) })).not.toBeInTheDocument();
  });

  it("shows nothing but a notice to other roles and never calls the API", async () => {
    session.role = "site_admin";
    const calls = vi.fn();
    server.use(
      http.get(`${API}/savers/modules`, () => {
        calls();
        return HttpResponse.json(D07_MODULES);
      }),
    );
    render(<SitesModulesScreen />);
    expect(screen.getByText(D07_DRAFT.noAccess)).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 20));
    expect(calls).not.toHaveBeenCalled();
  });

  it("Download Excel writes one row per table row", async () => {
    serve();
    render(<SitesModulesScreen />);
    await screen.findByTestId("d07-monthly-fee");
    fireEvent.click(sw(D07_DRAFT.switchLabel("Saveful Savers", "Brunswick")));
    fireEvent.click(screen.getByRole("button", { name: new RegExp(D07.downloadExcel) }));
    expect(excel.download).toHaveBeenCalledTimes(1);
    const [, sheets] = excel.download.mock.calls[0] as [string, { header: string[]; rows: string[][] }[]];
    const tableRows = screen.getAllByTestId("modules-row");
    expect(sheets[0].rows).toHaveLength(tableRows.length);
    expect(sheets[0].header).toEqual(["Site", "Saveful Savers", "Saveful Connect", "Make Food Count", "Monthly fee"]);
    expect(sheets[0].rows[0]).toEqual(["Melbourne CBD", "On", "On", "On", "$129"]);
    expect(sheets[0].rows[7]).toEqual(["Brunswick", "On", "On", "Off", "$79"]);
    expect(sheets[0].rows[8][0]).toBe("All sites (8)");
  });

  it("shows 'Price not set' for unpriced lines, never $0", async () => {
    serve({
      ...D07_MODULES,
      sites: D07_MODULES.sites.map((s) => (s.siteId === 101 ? { ...s, monthlyFeeMinor: null } : s)),
      prices: { ...D07_MODULES.prices, MFC: null },
      monthlyFeeMinor: null,
      complete: false,
    });
    render(<SitesModulesScreen />);
    expect(await screen.findByTestId("d07-monthly-fee")).toHaveTextContent(D07_DRAFT.priceNotSet);
    const melbourne = screen.getByText("Melbourne CBD").closest("tr")!;
    expect(within(melbourne).getByText(D07_DRAFT.priceNotSet)).toBeInTheDocument();
    expect(screen.queryByText("$0")).not.toBeInTheDocument();
  });

  it("under module billing shows the charge now, the scheduled switch-off and Keep it", async () => {
    const offAt = "2027-01-31T13:00:00.000Z"; // 1 Feb 2027 00:00 in Melbourne
    serve({
      ...D07_MODULES,
      billingModel: "MODULES",
      sites: D07_MODULES.sites.map((s) => (s.siteId === 104 ? { ...s, offFrom: { MFC: offAt } } : s)),
    });
    const sent: UpdateModulesRequest[] = [];
    server.use(
      http.put(`${API}/savers/modules`, async ({ request }) => {
        sent.push((await request.json()) as UpdateModulesRequest);
        return HttpResponse.json({ ...D07_MODULES, billingModel: "MODULES", chargedNowMinor: 0 });
      }),
    );
    render(<SitesModulesScreen />);
    expect(await screen.findByText(S16.offOn("Make Food Count", "1 Feb"))).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: D07_DRAFT.keepIt }));
    await waitFor(() => expect(sent).toEqual([{ sites: [{ siteId: 104, module: "MFC", enabled: true }] }]));
    expect(screen.queryByText(/Charged/)).not.toBeInTheDocument();

    server.use(
      http.put(`${API}/savers/modules`, () =>
        HttpResponse.json({ ...D07_MODULES, billingModel: "MODULES", chargedNowMinor: 4245 }),
      ),
    );
    fireEvent.click(sw(D07_DRAFT.switchLabel("Saveful Connect", "Fitzroy")));
    fireEvent.click(screen.getByRole("button", { name: new RegExp(D07.save) }));
    expect(await screen.findByText(S16.chargedNow("$42.45"))).toBeInTheDocument();
  });
});
