/** D05 against the client's design, and scheduling changes on top of scheduled ones (CONTRACT §E PB2 markets). */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminSaversScreen } from "@/components/savers/admin/AdminSaversScreen";
import { CommercialSettingsTab } from "@/components/savers/admin/CommercialSettingsTab";
import { ADMIN_COMMERCIAL as X, D05 } from "@/components/savers/admin/copy";
import { describeChanges, settingsInEffectOn } from "@/components/savers/admin/marketKit";
import type { AdminMarket, MarketHistoryRow, MarketSettingVersion } from "@/lib/saversTypes";
import { API, server } from "@/test/msw/server";
import { resetNav } from "@/test/savers/navMock";
import { MARKET, MARKET_ROW, MARKET_SAVE } from "@/test/savers/pf4/fixtures";

vi.mock("next/navigation", () => import("@/test/savers/navMock"));
vi.mock("@/components/layout/AdminPortalShell", () => ({
  AdminPortalShell: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

beforeEach(() => resetNav());

/** 25% from 1 Jan 2099 in Melbourne; today's rate is 20%. */
const SCHEDULED: MarketSettingVersion = {
  ...MARKET.current,
  versionId: 2,
  effectiveFrom: "2098-12-31T13:00:00.000Z",
  commissionBps: 2500,
};
const NZ: AdminMarket = { ...MARKET, code: "NZ", name: "New Zealand", currency: "NZD", timezone: "Pacific/Auckland" };

const historyRow = (row: Partial<MarketHistoryRow>): MarketHistoryRow => ({
  versionId: 1,
  effectiveFrom: "2026-12-01T00:00:00.000Z",
  changedAt: "2026-12-01T00:00:00.000Z",
  changedBy: { userId: 9, name: "Admin User" },
  reason: "Launch rate",
  changes: {},
  ...row,
});

function serve(au: AdminMarket = MARKET) {
  const sent: Record<string, unknown>[] = [];
  const state = { au };
  server.use(
    http.get(`${API}/admin/savers/markets`, () =>
      HttpResponse.json({ rows: [MARKET_ROW, { ...MARKET_ROW, code: "NZ", name: "New Zealand", currency: "NZD", status: "DRAFT" }] }),
    ),
    http.get(`${API}/admin/savers/markets/AU`, () => HttpResponse.json(state.au)),
    http.get(`${API}/admin/savers/markets/NZ`, () => HttpResponse.json(NZ)),
    http.get(`${API}/admin/savers/markets/AU/history`, () =>
      HttpResponse.json({
        code: "AU",
        rows: [
          historyRow({ versionId: 3, changedAt: "2026-12-12T01:00:00.000Z", changes: { donationShareBps: { from: 0, to: 1000 } } }),
          historyRow({ versionId: 1, changedAt: "2026-11-14T01:00:00.000Z" , changes: { commissionBps: { from: null, to: 2000 } } }),
        ],
      }),
    ),
    http.get(`${API}/admin/savers/markets/NZ/history`, () =>
      HttpResponse.json({
        code: "NZ",
        rows: [historyRow({ changedAt: "2026-12-01T01:00:00.000Z", changes: { commissionBps: { from: null, to: 2000 } } })],
      }),
    ),
    http.post(`${API}/admin/savers/markets/AU/settings`, async ({ request }) => {
      sent.push((await request.json()) as Record<string, unknown>);
      state.au = { ...MARKET, scheduled: [SCHEDULED] };
      return HttpResponse.json({ ...MARKET_SAVE, version: SCHEDULED }, { status: 201 });
    }),
  );
  return sent;
}

const commission = () => screen.getByLabelText(new RegExp(D05.commission));
const from = () => screen.getByLabelText(new RegExp(D05.appliesFrom));
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });

describe("D05 layout", () => {
  it("has the design's breadcrumb, title and filled tab", async () => {
    serve();
    render(<AdminSaversScreen tab="commercial-settings" />);
    expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toHaveTextContent(
      "Dashboard / Saveful Savers / Commercial settings",
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(D05.title);
    expect(screen.getByRole("tab", { name: "Commercial settings" })).toHaveClass("bg-saveful-green", "text-white");
    expect(screen.getByRole("tab", { name: "Orders" })).not.toHaveClass("bg-saveful-green");
    await screen.findByTestId("d05-example");
  });

  it("fits the markets table in its card, with every column after Market on the right", async () => {
    serve();
    render(<CommercialSettingsTab />);
    const table = await screen.findByRole("table", { name: D05.markets });
    expect(table).toHaveClass("table-fixed");
    expect(table.className).not.toMatch(/min-w/);
    const heads = within(table).getAllByRole("columnheader");
    expect(heads.map((head) => head.style.width)).toEqual(["27%", "15%", "17%", "20%", "21%"]);
    expect(heads[0]).toHaveClass("text-left");
    heads.slice(1).forEach((head) => expect(head).toHaveClass("text-right"));
  });

  it("lists every market's changes, newest first, with the design's wording for a first version", async () => {
    serve();
    render(<CommercialSettingsTab />);
    await screen.findByText("Australia: donated share 0% → 10%");
    const rows = within(screen.getByRole("table", { name: D05.history })).getAllByRole("row").slice(1);
    expect(rows.map((row) => within(row).getAllByRole("cell")[2].textContent)).toEqual([
      "Australia: donated share 0% → 10%",
      "New Zealand set up at 20%",
      "Australia set up at 20%",
    ]);
    expect(describeChanges(historyRow({ changes: { commissionBps: { from: 2000, to: 2500 } } }), "Australia", "AUD")).toBe(
      "Australia: commission 20% → 25%",
    );
  });
});

describe("D05 example hint", () => {
  it("shows whenever the form differs from the last preview, also after a save", async () => {
    serve();
    render(<CommercialSettingsTab />);
    await screen.findByTestId("d05-example");
    expect(screen.queryByText(X.exampleIsCurrent)).not.toBeInTheDocument();
    type(commission(), "25");
    expect(screen.getByText(X.exampleIsCurrent)).toBeInTheDocument();
    type(from(), "2099-01-01");
    type(screen.getByLabelText(D05.reason), "New rate");
    fireEvent.click(screen.getByRole("button", { name: D05.save }));
    expect(await screen.findByText(X.saved("1 Jan 2099"))).toBeInTheDocument();
    // The preview is now the saved 25%, and so is the form: no hint.
    await waitFor(() => expect(commission()).toHaveValue("25"));
    expect(screen.queryByText(X.exampleIsCurrent)).not.toBeInTheDocument();
    expect(screen.queryByText(X.exampleIsSaved)).not.toBeInTheDocument();
    type(commission(), "30");
    expect(screen.getByText(X.exampleIsSaved)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: D05.cancel }));
    expect(commission()).toHaveValue("20");
    expect(screen.queryByText(X.exampleIsSaved)).not.toBeInTheDocument();
  });

  it("shows for a value that cannot be read", async () => {
    serve();
    render(<CommercialSettingsTab />);
    await screen.findByTestId("d05-example");
    type(commission(), "abc");
    expect(screen.getByText(X.exampleIsCurrent)).toBeInTheDocument();
  });
});

describe("D05 with a change already scheduled", () => {
  it("can go back to today's rate from a later date", async () => {
    const sent = serve({ ...MARKET, scheduled: [SCHEDULED] });
    render(<CommercialSettingsTab />);
    await screen.findByTestId("d05-example");
    expect(commission()).toHaveValue("20");
    type(from(), "2099-02-01");
    // On that date the scheduled 25% applies, so the form shows it.
    expect(commission()).toHaveValue("25");
    expect(screen.getByText(X.includesScheduled("1 Jan 2099"))).toBeInTheDocument();
    type(screen.getByLabelText(D05.reason), "Back to launch rate");
    const save = screen.getByRole("button", { name: D05.save });
    expect(save).toBeDisabled();
    type(commission(), "20");
    fireEvent.click(save);
    await waitFor(() =>
      expect(sent).toEqual([{ commissionBps: 2000, effectiveFrom: "2099-02-01", reason: "Back to launch rate" }]),
    );
  });

  it("changing something else does not undo the scheduled rate", async () => {
    const sent = serve({ ...MARKET, scheduled: [SCHEDULED] });
    render(<CommercialSettingsTab />);
    await screen.findByTestId("d05-example");
    type(screen.getByLabelText(new RegExp(D05.donatedShare)), "15");
    type(from(), "2099-02-01");
    type(screen.getByLabelText(D05.reason), "Board decision");
    fireEvent.click(screen.getByRole("button", { name: D05.save }));
    await waitFor(() =>
      expect(sent).toEqual([{ donationShareBps: 1500, effectiveFrom: "2099-02-01", reason: "Board decision" }]),
    );
  });

  it("uses the last change up to the date, in the market's own time zone", () => {
    const later = { ...SCHEDULED, versionId: 3, effectiveFrom: "2099-01-31T13:00:00.000Z", commissionBps: 3000 };
    const market = { ...MARKET, scheduled: [later, SCHEDULED] };
    expect(settingsInEffectOn(market, "").commissionBps).toBe(2000);
    expect(settingsInEffectOn(market, "2098-12-31").commissionBps).toBe(2000);
    expect(settingsInEffectOn(market, "2099-01-01").commissionBps).toBe(2500);
    expect(settingsInEffectOn(market, "2099-02-01").commissionBps).toBe(3000);
  });
});
