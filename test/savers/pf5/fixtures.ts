/**
 * Temporary D06 mocks written from the CONTRACT B.8 / §E shapes (api/PB3 "D06 deck organisation": 8 sites, $882 from
 * 1 Jan 2027, now $1,032). Swap to svforb fixtures when they exist.
 */
import type { MonthlyFeePreview, OrgPrices, SaversModules } from "@/lib/saversTypes";
import { D07_MODULES } from "@/test/savers/pf3/fixtures";

export const D06_MODULES: SaversModules = {
  ...D07_MODULES,
  org: { SAVERS: true, CONNECT: true, MFC: true, SELL_MORE: false },
  sellMore: { enabled: false, monthlyFeeMinor: 0 },
  monthlyFeeMinor: 88200,
};

export const D06_PRICES: OrgPrices = {
  scope: "ENTERPRISE",
  timezone: "Australia/Melbourne",
  defaults: {},
  current: {
    items: [
      { priceKey: "CONNECT", siteId: null, amountMinor: 7900, currency: "AUD", effectiveFrom: "2027-01-01", reason: "Agreement" },
      { priceKey: "MFC", siteId: null, amountMinor: 7900, currency: "AUD", effectiveFrom: "2027-01-01", reason: "Agreement" },
      { priceKey: "MFC_CONNECT", siteId: null, amountMinor: 12900, currency: "AUD", effectiveFrom: "2027-01-01", reason: "Agreement" },
    ],
    saversCommissionBps: { rateBps: 1800, effectiveFrom: "2027-01-01", reason: "Agreement" },
    sellMoreAgreement: {
      monthlyFeeMinor: 9900,
      creditAgainstCommission: true,
      commissionBps: 1000,
      onboardingFeeMinor: 0,
      effectiveFrom: "2027-01-01",
      reason: "Agreement",
    },
  },
  scheduled: { items: [], saversCommissionBps: [], sellMoreAgreements: [] },
};

export const D06_PREVIEW: MonthlyFeePreview = {
  scope: "ENTERPRISE",
  currency: "AUD",
  timezone: "Australia/Melbourne",
  asOf: "2026-12-13",
  monthlyFeeFrom: "2027-01-01",
  current: {
    pricesAsOf: "2026-12-13",
    sites: D06_MODULES.sites.map((s) => ({ ...s, monthlyFeeMinor: s.priceKey === "MFC_CONNECT" ? 14700 : 9900 })),
    sellMore: D06_MODULES.sellMore,
    totalMinor: 103200,
    complete: true,
  },
  next: {
    pricesAsOf: "2027-01-01",
    sites: D06_MODULES.sites,
    sellMore: D06_MODULES.sellMore,
    totalMinor: 88200,
    complete: true,
  },
  changeMinor: -15000,
};
