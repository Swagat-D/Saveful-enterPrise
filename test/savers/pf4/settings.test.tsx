/** PF4c: Commercial settings (D05) and Market settings (SPEC §3 groups), CONTRACT §E PB2 markets. */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CommercialSettingsTab } from "@/components/savers/admin/CommercialSettingsTab";
import { MarketSettingsTab } from "@/components/savers/admin/MarketSettingsTab";
import { ADMIN_COMMERCIAL, ADMIN_COMMON, ADMIN_MARKET_SETTINGS as M, D05 } from "@/components/savers/admin/copy";
import { minEffectiveDate } from "@/components/savers/admin/marketKit";
import type { AdminMarketRow, MarketHistory } from "@/lib/saversTypes";
import { API, server } from "@/test/msw/server";
import { resetNav } from "@/test/savers/navMock";
import { MARKET, MARKET_ROW, MARKET_SAVE } from "@/test/savers/pf4/fixtures";

vi.mock("next/navigation", () => import("@/test/savers/navMock"));

beforeEach(() => resetNav());

const INDIA: AdminMarketRow = {
  code: "IN",
  name: "India",
  currency: "INR",
  timezone: "Asia/Kolkata",
  status: "NOT_SET_UP",
  currentVersionId: null,
  currentEffectiveFrom: null,
  scheduledChanges: 0,
};

const HISTORY: MarketHistory = {
  code: "AU",
  rows: [
    {
      versionId: 2,
      effectiveFrom: "2026-12-12T13:00:00.000Z",
      changedAt: "2026-12-12T01:00:00.000Z",
      changedBy: { userId: 9, name: "Admin User" },
      reason: "Board decision",
      changes: { donationShareBps: { from: 0, to: 1000 } },
    },
  ],
};

const FUTURE = "2099-01-01";

function handlers(onSave?: (body: Record<string, unknown>) => void) {
  server.use(
    http.get(`${API}/admin/savers/markets`, () => HttpResponse.json({ rows: [MARKET_ROW, INDIA] })),
    http.get(`${API}/admin/savers/markets/AU`, () => HttpResponse.json(MARKET)),
    http.get(`${API}/admin/savers/markets/IN`, () => HttpResponse.json({ statusCode: 404 }, { status: 404 })),
    http.get(`${API}/admin/savers/markets/AU/history`, () => HttpResponse.json(HISTORY)),
    http.post(`${API}/admin/savers/markets/AU/settings`, async ({ request }) => {
      onSave?.((await request.json()) as Record<string, unknown>);
      return HttpResponse.json(MARKET_SAVE, { status: 201 });
    }),
  );
}

/** The real GET /admin/savers/markets/:code for a market with no settings version yet: 200 with `current: null`. */
function notSetUpHandlers() {
  handlers();
  server.use(
    http.get(`${API}/admin/savers/markets/IN`, () =>
      HttpResponse.json({ ...MARKET, code: "IN", name: "India", currency: "INR", status: "NOT_SET_UP", current: null, scheduled: [] }),
    ),
  );
}

describe("markets without settings (current: null)", () => {
  it("D05 lists the market with no rates and opens on the live market", async () => {
    notSetUpHandlers();
    render(<CommercialSettingsTab />);
    const table = await screen.findByRole("table", { name: D05.markets });
    await within(table).findByRole("button", { name: ADMIN_COMMERCIAL.editMarket("Australia") });
    const india = within(table).getByText("India").closest("tr")!;
    expect(within(india).getAllByText(D05.none).length).toBe(2);
    expect(await screen.findByTestId("d05-example")).toBeInTheDocument();
  });

  it("its first settings send every setting: those typed here, the rest copied from a market that has them", async () => {
    notSetUpHandlers();
    const sent: Record<string, unknown>[] = [];
    server.use(
      http.get(`${API}/admin/savers/markets/IN/history`, () => HttpResponse.json({ code: "IN", rows: [] })),
      http.post(`${API}/admin/savers/markets/IN/settings`, async ({ request }) => {
        sent.push((await request.json()) as Record<string, unknown>);
        return HttpResponse.json(MARKET_SAVE, { status: 201 });
      }),
    );
    render(<CommercialSettingsTab />);
    fireEvent.click(await screen.findByRole("button", { name: ADMIN_COMMERCIAL.editMarket("India") }));
    const copied = screen.getByTestId("d05-first-settings");
    expect(copied).toHaveTextContent(ADMIN_COMMERCIAL.firstTitle("India"));
    expect(copied).toHaveTextContent(ADMIN_COMMERCIAL.firstBody("Australia"));
    expect(copied).toHaveTextContent(`${ADMIN_COMMERCIAL.setting.flagWindowDays}${MARKET.current.flagWindowDays}`);

    fireEvent.change(screen.getByLabelText(new RegExp(D05.commission)), { target: { value: "15" } });
    fireEvent.change(screen.getByLabelText(new RegExp(D05.appliesFrom)), { target: { value: FUTURE } });
    fireEvent.change(screen.getByLabelText(D05.reason), { target: { value: "Pilot launch" } });
    fireEvent.click(screen.getByRole("button", { name: D05.save }));
    await waitFor(() => expect(sent).toHaveLength(1));
    const { versionId, effectiveFrom, reason, createdAt, ...settings } = MARKET.current;
    void [versionId, effectiveFrom, reason, createdAt];
    expect(sent[0]).toEqual({ ...settings, commissionBps: 1500, effectiveFrom: FUTURE, reason: "Pilot launch" });
  });

  it("Market settings only offers markets that have settings", async () => {
    notSetUpHandlers();
    render(<MarketSettingsTab />);
    const select = (await screen.findByLabelText(M.market)) as HTMLSelectElement;
    expect(Array.from(select.options).map((o) => o.textContent)).toEqual(["Australia"]);
  });
});

describe("D05 Add market", () => {
  const NZ = { ...MARKET, code: "NZ", name: "New Zealand", currency: "NZD", timezone: "Pacific/Auckland", status: "DRAFT", current: null, scheduled: [], preview: null };
  /** Every field but the reason is marked required with a star. */
  const field = (d: HTMLElement, label: string) =>
    within(d).getByLabelText(label === ADMIN_COMMON.reasonLabel ? label : `${label} *`);
  const fill = (d: HTMLElement) => {
    const put = (label: string, value: string) => fireEvent.change(field(d, label), { target: { value } });
    put(ADMIN_COMMERCIAL.code, "nz");
    put(ADMIN_COMMERCIAL.name, "New Zealand");
    put(ADMIN_COMMERCIAL.currency, "nzd");
    put(ADMIN_COMMERCIAL.timezone, "Pacific/Auckland");
    put(ADMIN_COMMERCIAL.taxName, "GST");
    put(ADMIN_COMMERCIAL.taxRate, "15");
    put(ADMIN_COMMON.reasonLabel, "Pilot launch");
  };
  const open = async () => {
    render(<CommercialSettingsTab />);
    fireEvent.click(await screen.findByRole("button", { name: D05.addMarket }));
    return screen.getByRole("dialog");
  };

  it("adds a draft market, then opens its first settings", async () => {
    handlers();
    const sent: unknown[] = [];
    server.use(
      http.post(`${API}/admin/savers/markets`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json(NZ, { status: 201 });
      }),
    );
    const d = await open();
    const submit = within(d).getByRole("button", { name: D05.addMarket });
    expect(submit).toBeDisabled();
    fill(d);
    expect(submit).toBeEnabled();
    fireEvent.click(submit);
    expect(await screen.findByText(ADMIN_COMMERCIAL.added("New Zealand"))).toBeInTheDocument();
    expect(sent).toEqual([
      { code: "NZ", name: "New Zealand", currency: "NZD", taxName: "GST", taxRateBps: 1500, timezone: "Pacific/Auckland", reason: "Pilot launch" },
    ]);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByTestId("d05-first-settings")).toHaveTextContent(ADMIN_COMMERCIAL.firstTitle("New Zealand"));
    // No example before the first save: the API has none.
    expect(screen.queryByTestId("d05-example")).toBeNull();
    expect(screen.getByText(ADMIN_COMMERCIAL.exampleAfterSave)).toBeInTheDocument();
  });

  it("refuses a market already in the list and an unknown time zone, and keeps what was typed", async () => {
    handlers();
    let d = await open();
    fill(d);
    fireEvent.change(field(d, ADMIN_COMMERCIAL.code), { target: { value: "AU" } });
    expect(within(d).getByText(ADMIN_COMMERCIAL.codeTaken)).toBeInTheDocument();
    fireEvent.change(field(d, ADMIN_COMMERCIAL.timezone), { target: { value: "Pacific/Nowhere" } });
    expect(within(d).getByText(ADMIN_COMMERCIAL.timezoneInvalid)).toBeInTheDocument();
    expect(within(d).getByRole("button", { name: D05.addMarket })).toBeDisabled();
    fireEvent.click(within(d).getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: D05.addMarket }));
    d = screen.getByRole("dialog");
    expect(field(d, ADMIN_COMMERCIAL.name)).toHaveValue("New Zealand");
  });

  it("says so on a server that has no route for it yet", async () => {
    handlers();
    server.use(http.post(`${API}/admin/savers/markets`, () => HttpResponse.json({ statusCode: 404 }, { status: 404 })));
    const d = await open();
    fill(d);
    fireEvent.click(within(d).getByRole("button", { name: D05.addMarket }));
    expect(await within(d).findByText(ADMIN_COMMERCIAL.addUnavailable)).toBeInTheDocument();
  });
});

describe("D05 Commercial settings", () => {
  it("renders the markets table, the example line from the API preview and the change history", async () => {
    handlers();
    render(<CommercialSettingsTab />);
    const example = await screen.findByTestId("d05-example");
    // market.json preview: 1000 / 48 / 762 / 190 / 19 (PB2 handoff: $7.62 / $1.90 / $0.19).
    expect(example).toHaveTextContent("A $10.00 Saver Bag at these rates");
    expect(example).toHaveTextContent(
      "Processing fee −$0.48 (example) · business gets $7.62 · Saveful $1.90, of which $0.19 is donated",
    );

    const table = screen.getByRole("table", { name: D05.markets });
    const au = within(table).getByRole("button", { name: ADMIN_COMMERCIAL.editMarket("Australia") }).closest("tr")!;
    expect(within(au).getByText("AUD")).toBeInTheDocument();
    expect(within(au).getByText("20%")).toBeInTheDocument();
    expect(within(au).getByText("10%")).toBeInTheDocument();
    expect(within(au).getByText(D05.statusLive)).toBeInTheDocument();
    const india = within(table).getByText("India").closest("tr")!;
    expect(within(india).getAllByText(D05.none)).toHaveLength(2);
    expect(within(india).getByText(D05.statusNotSetUp)).toBeInTheDocument();

    expect(screen.getByText(D05.donateToggle)).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: D05.donateToggle })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByDisplayValue("Thankful for Farmers (Thankful Foundation)")).toBeInTheDocument();
    expect(screen.getByText(D05.appliesNote)).toBeInTheDocument();

    expect(await screen.findByText("Australia: donated share 0% → 10%")).toBeInTheDocument();
    expect(screen.getByText("Admin User")).toBeInTheDocument();
    expect(screen.getByText("Board decision")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: D05.auditLink })).toHaveAttribute("href", "/admin/audit");
  });

  it("Save changes stays disabled until a change, a future date and a reason; sends only the change", async () => {
    const sent: Record<string, unknown>[] = [];
    handlers((body) => sent.push(body));
    render(<CommercialSettingsTab />);
    await screen.findByTestId("d05-example");
    const save = screen.getByRole("button", { name: D05.save });
    expect(save).toBeDisabled();

    fireEvent.change(screen.getByLabelText(new RegExp(D05.commission)), { target: { value: "25" } });
    expect(screen.getByText(ADMIN_COMMERCIAL.exampleIsCurrent)).toBeInTheDocument();
    expect(save).toBeDisabled();
    const date = screen.getByLabelText(new RegExp(D05.appliesFrom));
    expect(date).toHaveAttribute("min", minEffectiveDate("Australia/Melbourne"));
    fireEvent.change(date, { target: { value: "2020-01-01" } });
    expect(screen.getByText(ADMIN_COMMERCIAL.pickDate)).toBeInTheDocument();
    fireEvent.change(date, { target: { value: FUTURE } });
    expect(save).toBeDisabled();
    fireEvent.change(screen.getByLabelText(D05.reason), { target: { value: "Launch rate" } });
    expect(save).toBeEnabled();
    fireEvent.click(save);

    expect(await screen.findByText(ADMIN_COMMERCIAL.saved("1 Jan 2099"))).toBeInTheDocument();
    expect(sent).toEqual([{ commissionBps: 2500, effectiveFrom: FUTURE, reason: "Launch rate" }]);
    // The example now comes from the POST response preview (market-settings.json: 48 / 714 / 238 / 24).
    expect(screen.getByTestId("d05-example")).toHaveTextContent(
      "Processing fee −$0.48 (example) · business gets $7.14 · Saveful $2.38, of which $0.24 is donated",
    );
  });

  it("donations on without a recipient blocks saving", async () => {
    handlers();
    render(<CommercialSettingsTab />);
    await screen.findByTestId("d05-example");
    fireEvent.change(screen.getByLabelText(new RegExp(D05.recipient)), { target: { value: "  " } });
    expect(screen.getByText(ADMIN_COMMERCIAL.recipientRequired)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(new RegExp(D05.appliesFrom)), { target: { value: FUTURE } });
    fireEvent.change(screen.getByLabelText(D05.reason), { target: { value: "Change recipient" } });
    expect(screen.getByRole("button", { name: D05.save })).toBeDisabled();
  });
});

describe("Market settings", () => {
  function group(name: string) {
    return screen.getByRole("region", { name });
  }

  it("each group needs a change, a future effectiveFrom and a reason; Timers sends only what changed", async () => {
    const sent: Record<string, unknown>[] = [];
    handlers((body) => sent.push(body));
    render(<MarketSettingsTab />);
    await screen.findByRole("region", { name: M.groups.timers });
    for (const name of Object.values(M.groups)) {
      expect(within(group(name)).getByRole("button", { name: D05.save })).toBeDisabled();
    }
    const timers = group(M.groups.timers);
    fireEvent.change(within(timers).getByLabelText(M.cancellationCutoffMinutes), { target: { value: "90" } });
    fireEvent.change(within(timers).getByLabelText(D05.appliesFrom), { target: { value: FUTURE } });
    const save = within(timers).getByRole("button", { name: D05.save });
    expect(save).toBeDisabled();
    fireEvent.change(within(timers).getByLabelText(D05.reason), { target: { value: "Pilot feedback" } });
    expect(save).toBeEnabled();
    fireEvent.click(save);
    expect(await screen.findByText(M.saved(M.groups.timers, "1 Jan 2099"))).toBeInTheDocument();
    expect(sent).toEqual([{ cancellationCutoffMinutes: 90, effectiveFrom: FUTURE, reason: "Pilot feedback" }]);
  });

  it("Limits turns percentages into bps and empty into null; invalid values block saving", async () => {
    const sent: Record<string, unknown>[] = [];
    handlers((body) => sent.push(body));
    render(<MarketSettingsTab />);
    const limits = await screen.findByRole("region", { name: M.groups.limits });
    fireEvent.change(within(limits).getByLabelText(M.minBagDiscount), { target: { value: "50" } });
    fireEvent.change(within(limits).getByLabelText(M.defaultMaxPerCustomer), { target: { value: "0" } });
    fireEvent.change(within(limits).getByLabelText(D05.appliesFrom), { target: { value: FUTURE } });
    fireEvent.change(within(limits).getByLabelText(D05.reason), { target: { value: "Open decision closed" } });
    const save = within(limits).getByRole("button", { name: D05.save });
    expect(within(limits).getByText(M.invalidWhole)).toBeInTheDocument();
    expect(save).toBeDisabled();
    fireEvent.change(within(limits).getByLabelText(M.defaultMaxPerCustomer), { target: { value: "" } });
    fireEvent.click(within(limits).getByLabelText(M.purchaseLimitsEnabled));
    fireEvent.click(save);
    expect(await screen.findByText(M.saved(M.groups.limits, "1 Jan 2099"))).toBeInTheDocument();
    expect(sent).toEqual([
      { purchaseLimitsEnabled: true, minBagDiscountBps: 5000, effectiveFrom: FUTURE, reason: "Open decision closed" },
    ]);
  });

  it("Allergens sends the whole edited label list", async () => {
    const sent: Record<string, unknown>[] = [];
    handlers((body) => sent.push(body));
    render(<MarketSettingsTab />);
    const allergens = await screen.findByRole("region", { name: M.groups.allergens });
    fireEvent.click(within(allergens).getByRole("button", { name: M.removeAllergen("Sulphites") }));
    fireEvent.change(within(allergens).getByLabelText(D05.appliesFrom), { target: { value: FUTURE } });
    fireEvent.change(within(allergens).getByLabelText(D05.reason), { target: { value: "FSANZ wording" } });
    fireEvent.click(within(allergens).getByRole("button", { name: D05.save }));
    expect(await screen.findByText(M.saved(M.groups.allergens, "1 Jan 2099"))).toBeInTheDocument();
    const labels = sent[0].allergenLabels as { key: string }[];
    expect(labels).toHaveLength(MARKET.current.allergenLabels.length - 1);
    expect(labels.map((l) => l.key)).not.toContain("sulphites");
    expect(sent[0]).toMatchObject({ effectiveFrom: FUTURE, reason: "FSANZ wording" });
  });

  it("Date rules keep the other rule keys and Fee estimate converts % and amount", async () => {
    const sent: Record<string, unknown>[] = [];
    handlers((body) => sent.push(body));
    render(<MarketSettingsTab />);
    const rules = await screen.findByRole("region", { name: M.groups.dateRules });
    fireEvent.change(within(rules).getByLabelText(M.noTimeUseByMeans), { target: { value: "23:00" } });
    fireEvent.change(within(rules).getByLabelText(D05.appliesFrom), { target: { value: FUTURE } });
    fireEvent.change(within(rules).getByLabelText(D05.reason), { target: { value: "Food safety" } });
    fireEvent.click(within(rules).getByRole("button", { name: D05.save }));
    expect(await screen.findByText(M.saved(M.groups.dateRules, "1 Jan 2099"))).toBeInTheDocument();
    expect(sent[0]).toEqual({ dateRules: { noTimeUseByMeans: "23:00" }, effectiveFrom: FUTURE, reason: "Food safety" });

    const fee = screen.getByRole("region", { name: M.groups.fee });
    expect(within(fee).getByLabelText(M.estimatedFeePercent)).toHaveValue("1.75");
    expect(within(fee).getByLabelText(M.estimatedFeeFixed)).toHaveValue("0.30");
    fireEvent.change(within(fee).getByLabelText(M.estimatedFeePercent), { target: { value: "1.9" } });
    fireEvent.change(within(fee).getByLabelText(M.estimatedFeeFixed), { target: { value: "0.25" } });
    fireEvent.change(within(fee).getByLabelText(D05.appliesFrom), { target: { value: FUTURE } });
    fireEvent.change(within(fee).getByLabelText(D05.reason), { target: { value: "Stripe rate" } });
    fireEvent.click(within(fee).getByRole("button", { name: D05.save }));
    expect(await screen.findByText(M.saved(M.groups.fee, "1 Jan 2099"))).toBeInTheDocument();
    expect(sent[1]).toEqual({ estimatedFeeBps: 190, estimatedFeeFixedMinor: 25, effectiveFrom: FUTURE, reason: "Stripe rate" });
  });
});
