/** PM5: the Sell More switch on D07, tiered terms on D06 and "Ask Saveful to switch on Sell More". */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminPlanModules } from "@/components/savers/AdminPlanModules";
import { SitesModulesScreen } from "@/components/savers/SitesModulesScreen";
import { AskForSellMoreCard } from "@/components/sell-more/AskForSellMore";
import { SellMoreHomeCard } from "@/components/sell-more/SellMoreHomeCard";
import { TIER_EDITOR, TIER_EDITOR_DRAFT } from "@/components/sell-more/TierEditor";
import { D06, D06_DRAFT, D07, D07_DRAFT } from "@/lib/savers/modulesCopy";
import type { OrgPricesRequest, SaversModules, UpdateModulesRequest } from "@/lib/saversTypes";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { addTier, commissionDraft, commissionText, readCommission, removeTier } from "@/lib/sell-more/tiers";
import type { FeeTerms } from "@/lib/sellMoreTypes";
import { API, server } from "@/test/msw/server";
import { resetNav } from "@/test/savers/navMock";
import { D07_MODULES } from "@/test/savers/pf3/fixtures";
import { D06_MODULES, D06_PREVIEW, D06_PRICES } from "@/test/savers/pf5/fixtures";

vi.mock("next/navigation", () => import("@/test/savers/navMock"));
vi.mock("@/lib/sellMoreFlag", async (original) => ({
  ...(await original<typeof import("@/lib/sellMoreFlag")>()),
  SELL_MORE_MODE: "on",
  SELL_MORE_ENABLED: true,
  SELL_MORE_ADMIN_ONLY: false,
}));
const session = vi.hoisted(() => ({ role: "enterprise_super_admin" }));
vi.mock("@/lib/auth", () => ({
  useSession: () => ({ id: "1", name: "Jo Taylor", isHeadAdmin: false, enterpriseRole: session.role }),
}));

const TERMS: FeeTerms = {
  commission: { calc: "FLAT", rateBps: 1000, tiers: [] },
  monthlyFeeMinor: 9900,
  onboardingFeeMinor: 0,
  minimumOrderMinor: 25000,
  savingLimitPercent: 70,
  invoicedMonthly: false,
  currency: "AUD",
};
const withTerms = (on: boolean): SaversModules => ({
  ...D07_MODULES,
  org: { ...D07_MODULES.org, SELL_MORE: on },
  sellMore: { enabled: on, monthlyFeeMinor: on ? 9900 : 0, terms: TERMS, termsActive: true, startsOn: "2027-01-01" },
});

beforeEach(() => {
  resetNav();
  session.role = "enterprise_super_admin";
});

describe("D07: the Sell More switch", () => {
  const name = D07_DRAFT.orgSwitchLabel(D07.sellMoreTitle);

  it("shows the agreed terms and the split of the monthly fee when the API sends it", async () => {
    server.use(http.get(`${API}/savers/modules`, () => HttpResponse.json({ ...withTerms(true), sitesTotalMinor: 88200 })));
    render(<SitesModulesScreen />);
    expect(await screen.findByTestId("d07-monthly-fee")).toHaveTextContent("$981");
    expect(screen.getByText("$882 sites + $99 Sell More")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Organisation-wide: any site can list stock or buy. $99 a month, credited against 10% commission on sales. Buyers pay nothing.",
      ),
    ).toBeInTheDocument();
  });

  it("says what switching on costs, and sends only that switch", async () => {
    const sent: UpdateModulesRequest[] = [];
    server.use(
      http.get(`${API}/savers/modules`, () => HttpResponse.json(withTerms(false))),
      http.put(`${API}/savers/modules`, async ({ request }) => {
        sent.push((await request.json()) as UpdateModulesRequest);
        return HttpResponse.json(withTerms(true));
      }),
    );
    render(<SitesModulesScreen />);
    fireEvent.click(await screen.findByRole("switch", { name }));
    const notice = screen.getByText(sellMoreCopy.modules.onTitle).closest("[role=status]") as HTMLElement;
    expect(notice).toHaveTextContent("Nothing is charged today.");
    expect(notice).toHaveTextContent("The $99 monthly fee can start on 1 Jan 2027");
    expect(notice).toHaveTextContent("Commission is 10%");
    fireEvent.click(screen.getByRole("button", { name: new RegExp(D07.save) }));
    await waitFor(() => expect(sent).toEqual([{ org: { SELL_MORE: true } }]));
  });

  it("lists the live listings that switching off will pause", async () => {
    server.use(
      http.get(`${API}/savers/modules`, () => HttpResponse.json(withTerms(true))),
      http.get(`${API}/sell-more/listings`, () =>
        HttpResponse.json({
          rows: [{ id: "l1", title: "Greek Yoghurt 1 kg", status: "LIVE", statusLabel: "Live", badges: {}, actions: [] }],
          pagination: { page: 1, pageSize: 20, total: 3, totalPages: 1 },
          counts: { live: 3, drafts: 0, ended: 0 },
        }),
      ),
    );
    render(<SitesModulesScreen />);
    fireEvent.click(await screen.findByRole("switch", { name }));
    expect(await screen.findByText("Greek Yoghurt 1 kg")).toBeInTheDocument();
    expect(screen.getByText(sellMoreCopy.modules.offCount(3))).toBeInTheDocument();
    expect(screen.getByText(sellMoreCopy.modules.offMore(2))).toBeInTheDocument();
  });

  it("stays read-only for an Enterprise Admin", async () => {
    session.role = "enterprise_admin";
    server.use(http.get(`${API}/savers/modules`, () => HttpResponse.json(withTerms(true))));
    render(<SitesModulesScreen />);
    await screen.findByTestId("d07-monthly-fee");
    expect(screen.queryByRole("switch", { name })).not.toBeInTheDocument();
    expect(screen.getByRole("switch", { name: /Sell More/ })).toBeDisabled();
  });
});

describe("commission brackets", () => {
  it("never leave a gap: a bracket starts where the one before ends", () => {
    const draft = { tiered: true, rate: "", tiers: [{ upTo: "5,000", rate: "10" }, { upTo: "20000", rate: "7.5" }, { upTo: "", rate: "5" }] };
    const { commission } = readCommission(draft);
    expect(commission).toEqual({
      calc: "TIERED",
      rateBps: null,
      tiers: [
        { upToMinor: 500000, rateBps: 1000 },
        { upToMinor: 2000000, rateBps: 750 },
        { upToMinor: null, rateBps: 500 },
      ],
    });
    expect(commissionText(commission!, "AUD")).toBe("10% up to $5,000, 7.5% to $20,000, then 5%");
    expect(commissionDraft(commission).tiers).toHaveLength(3);
  });

  it("refuses a bracket that isn't higher than the one before, and a rate over 100", () => {
    const { commission, errors } = readCommission({
      tiered: true,
      rate: "",
      tiers: [{ upTo: "5000", rate: "10" }, { upTo: "4000", rate: "101" }, { upTo: "", rate: "5" }],
    });
    expect(commission).toBeNull();
    expect(errors.rows[1]?.upTo).toBeTruthy();
    expect(errors.rows[1]?.rate).toBeTruthy();
  });

  it("keeps the last bracket open-ended when one is added or removed", () => {
    const added = addTier([{ upTo: "", rate: "10" }]);
    expect(added).toEqual([{ upTo: "", rate: "10" }, { upTo: "", rate: "" }]);
    expect(removeTier([{ upTo: "5000", rate: "10" }, { upTo: "", rate: "5" }], 1)).toEqual([{ upTo: "", rate: "10" }]);
  });
});

describe("D06: tiered terms", () => {
  it("sends the brackets with the chosen start date and a reason, and nothing else", async () => {
    const sent: OrgPricesRequest[] = [];
    server.use(
      http.get(`${API}/admin/organisations/42/modules`, () => HttpResponse.json(D06_MODULES)),
      http.get(`${API}/admin/organisations/42/prices`, () => HttpResponse.json(D06_PRICES)),
      http.get(`${API}/admin/organisations/42/monthly-fee-preview`, () => HttpResponse.json(D06_PREVIEW)),
      http.get(`${API}/admin/billing/past-due`, () =>
        HttpResponse.json({ rows: [], pagination: { page: 1, pageSize: 100, total: 0, totalPages: 1 } }),
      ),
      http.post(`${API}/admin/organisations/42/prices`, async ({ request }) => {
        sent.push((await request.json()) as OrgPricesRequest);
        return HttpResponse.json(D06_PRICES);
      }),
    );
    render(<AdminPlanModules orgId="42" />);
    await screen.findByTestId("d06-next-total");
    fireEvent.click(screen.getByRole("button", { name: D06_DRAFT.editTerms }));
    fireEvent.click(screen.getByRole("switch", { name: TIER_EDITOR.title }));
    fireEvent.click(screen.getByRole("button", { name: TIER_EDITOR_DRAFT.add }));
    fireEvent.change(screen.getByLabelText(TIER_EDITOR_DRAFT.toLabel(1)), { target: { value: "5000" } });
    fireEvent.change(screen.getByLabelText(TIER_EDITOR_DRAFT.rateLabel(2)), { target: { value: "7.5" } });
    const from = screen.getByLabelText(sellMoreCopy.modules.termsFrom) as HTMLSelectElement;
    fireEvent.click(screen.getByRole("button", { name: new RegExp(D06.save) }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: "Agreement signed" } });
    fireEvent.click(within(dialog).getByRole("button", { name: D06_DRAFT.confirmSave }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toEqual({
      effectiveFrom: from.value,
      reason: "Agreement signed",
      sellMoreAgreement: {
        monthlyFeeMinor: 9900,
        creditAgainstCommission: true,
        commissionBps: 1000,
        onboardingFeeMinor: 0,
        tiers: [
          { upToMinor: 500000, rateBps: 1000 },
          { upToMinor: null, rateBps: 750 },
        ],
      },
    });
  });
});

describe("Ask Saveful to switch on Sell More", () => {
  it("is hidden while the module is on", async () => {
    const asked = vi.fn();
    server.use(
      http.get(`${API}/sell-more/setup`, () => {
        asked();
        return HttpResponse.json({ moduleOn: true });
      }),
    );
    render(<AskForSellMoreCard sites={1} />);
    await waitFor(() => expect(asked).toHaveBeenCalled());
    expect(screen.queryByText(sellMoreCopy.ask.title)).not.toBeInTheDocument();
  });

  it("sends the request with the real number of sites", async () => {
    const sent: Record<string, string>[] = [];
    server.use(
      http.get(`${API}/sell-more/setup`, () => HttpResponse.json({ moduleOn: false })),
      http.post(`${API}/billing/enterprise-enquiry`, async ({ request }) => {
        sent.push((await request.json()) as Record<string, string>);
        return HttpResponse.json({ message: "ok" });
      }),
    );
    render(<AskForSellMoreCard sites={1} />);
    fireEvent.click(await screen.findByRole("button", { name: sellMoreCopy.ask.button }));
    fireEvent.click(screen.getByRole("button", { name: sellMoreCopy.ask.send }));
    expect(screen.getByRole("alert")).toHaveTextContent(sellMoreCopy.ask.mobileMissing);
    fireEvent.change(screen.getByLabelText(sellMoreCopy.ask.mobile), { target: { value: "+61 400 000 000" } });
    fireEvent.click(screen.getByRole("button", { name: sellMoreCopy.ask.send }));
    expect(await screen.findByText(sellMoreCopy.ask.sentBody)).toBeInTheDocument();
    expect(sent[0]?.message).toContain("Number of sites: 1");
  });
});

describe("Home: the Sell More card", () => {
  const T = sellMoreCopy.homeCard;
  const answer = (status: string) => server.use(http.get(`${API}/sell-more/setup`, () => HttpResponse.json({ status })));

  it.each([
    ["NONE", T.setUp],
    ["APPROVED", T.open],
  ])("leads to Sell More, with the button for a business that is %s", async (status, label) => {
    answer(status);
    render(<SellMoreHomeCard />);
    expect(await screen.findByRole("link", { name: label })).toHaveAttribute("href", "/business/sell-more");
  });

  it("draws nothing when Sell More is not available to the business", async () => {
    let asked = false;
    server.use(
      http.get(`${API}/sell-more/setup`, () => {
        asked = true;
        return HttpResponse.json({ code: "SELL_MORE_NOT_AVAILABLE" }, { status: 403 });
      }),
    );
    const { container } = render(<SellMoreHomeCard />);
    await waitFor(() => expect(asked).toBe(true));
    expect(container).toBeEmptyDOMElement();
  });
});
