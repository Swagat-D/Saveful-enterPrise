/**
 * Temporary D07 mock written from the CONTRACT B.8 shape (api/PB3 example, D07 deck figures). svforb has no module
 * fixture yet; swap to `docs/savers/contracts/fixtures/business/modules.json` when it exists.
 */
import type { ModulesSite, SaversModules } from "@/lib/saversTypes";

const site = (
  siteId: number,
  name: string,
  modules: ModulesSite["modules"],
  priceKey: ModulesSite["priceKey"],
  monthlyFeeMinor: number | null,
): ModulesSite => ({ siteId, name, billingCode: null, modules, priceKey, monthlyFeeMinor });

/** D07: 8 sites, Sell More on → $981 ($882 sites + $99 Sell More). */
export const D07_MODULES: SaversModules = {
  billingModel: "PLAN",
  scope: "ENTERPRISE",
  currency: "AUD",
  timezone: "Australia/Melbourne",
  org: { SAVERS: true, CONNECT: true, MFC: true, SELL_MORE: true },
  sites: [
    site(101, "Melbourne CBD", { MFC: true, CONNECT: true, SAVERS: true }, "MFC_CONNECT", 12900),
    site(102, "South Yarra", { MFC: true, CONNECT: true, SAVERS: true }, "MFC_CONNECT", 12900),
    site(103, "Richmond", { MFC: true, CONNECT: true, SAVERS: true }, "MFC_CONNECT", 12900),
    site(104, "Fitzroy", { MFC: true, CONNECT: false, SAVERS: true }, "MFC", 7900),
    site(105, "St Kilda", { MFC: true, CONNECT: true, SAVERS: true }, "MFC_CONNECT", 12900),
    site(106, "Docklands", { MFC: true, CONNECT: true, SAVERS: true }, "MFC_CONNECT", 12900),
    site(107, "Carlton", { MFC: true, CONNECT: false, SAVERS: true }, "MFC", 7900),
    site(108, "Brunswick", { MFC: false, CONNECT: true, SAVERS: false }, "CONNECT", 7900),
  ],
  sellMore: { enabled: true, monthlyFeeMinor: 9900 },
  prices: { MFC: 7900, CONNECT: 7900, MFC_CONNECT: 12900, SELL_MORE: 9900 },
  monthlyFeeMinor: 98100,
  monthlyFeeFrom: "2027-01-01",
  complete: true,
};
