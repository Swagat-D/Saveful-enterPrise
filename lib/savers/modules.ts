/**
 * D06/D07 module switches (CONTRACT B.8): unsaved switch changes on top of the API state, the PUT body that sends only
 * what changed, and counts for the summary cards. No money is computed here: every fee comes from the API.
 */
import type { ModuleFeeLine, ModuleKey, ModulePriceKey, ModulesSite, SaversModules, SiteId, UpdateModulesRequest } from "@/lib/saversTypes";

export type SiteModule = "SAVERS" | "CONNECT" | "MFC";
export const SITE_MODULES: SiteModule[] = ["SAVERS", "CONNECT", "MFC"];

/** Unsaved switches: org-wide (`org`) and per site (`"<siteId>:<module>"`). */
export type ModulesDraft = { org: Partial<Record<ModuleKey, boolean>>; sites: Record<string, boolean> };
export const EMPTY_DRAFT: ModulesDraft = { org: {}, sites: {} };

const siteKey = (siteId: SiteId, module: SiteModule) => `${siteId}:${module}`;

export function orgValue(data: SaversModules, draft: ModulesDraft, module: ModuleKey): boolean {
  return draft.org[module] ?? data.org[module];
}

export function siteValue(site: ModulesSite, draft: ModulesDraft, module: SiteModule): boolean {
  return draft.sites[siteKey(site.siteId, module)] ?? site.modules[module];
}

/** A new draft with this org switch set; going back to the saved value drops the change. */
export function setOrgSwitch(data: SaversModules, draft: ModulesDraft, module: ModuleKey, value: boolean): ModulesDraft {
  const org = { ...draft.org };
  if (data.org[module] === value) delete org[module];
  else org[module] = value;
  return { ...draft, org };
}

export function setSiteSwitch(site: ModulesSite, draft: ModulesDraft, module: SiteModule, value: boolean): ModulesDraft {
  const sites = { ...draft.sites };
  const key = siteKey(site.siteId, module);
  if (site.modules[module] === value) delete sites[key];
  else sites[key] = value;
  return { ...draft, sites };
}

/** The `PUT …/modules` body with only the switches that differ from the API state, or null when nothing changed. */
export function buildModulesUpdate(data: SaversModules, draft: ModulesDraft): UpdateModulesRequest | null {
  const org: Partial<Record<ModuleKey, boolean>> = {};
  for (const [key, value] of Object.entries(draft.org) as [ModuleKey, boolean][]) {
    if (data.org[key] !== value) org[key] = value;
  }
  const sites: NonNullable<UpdateModulesRequest["sites"]> = [];
  for (const site of data.sites) {
    for (const mod of SITE_MODULES) {
      const value = draft.sites[siteKey(site.siteId, mod)];
      if (value !== undefined && value !== site.modules[mod]) sites.push({ siteId: site.siteId, module: mod, enabled: value });
    }
  }
  const body: UpdateModulesRequest = {};
  if (Object.keys(org).length) body.org = org;
  if (sites.length) body.sites = sites;
  return body.org || body.sites ? body : null;
}

/** Sites whose Savers switch the draft turns off, and whether the org-wide Savers switch is being turned off. */
export function saversSwitchedOff(data: SaversModules, draft: ModulesDraft): { sites: number; org: boolean } {
  const sites = data.sites.filter((site) => site.modules.SAVERS && draft.sites[siteKey(site.siteId, "SAVERS")] === false);
  return { sites: sites.length, org: data.org.SAVERS && draft.org.SAVERS === false };
}

/** "7 of 8 sites": sites with the module on (as shown, unsaved changes included). */
export function countOn(data: SaversModules, draft: ModulesDraft, module: SiteModule): number {
  return data.sites.filter((site) => siteValue(site, draft, module)).length;
}

/**
 * D06 breakdown: sites grouped by the API's `priceKey` and line fee ("5 sites with both modules × $129"). Counting
 * only; the line amounts stay with the API.
 */
export function groupByPrice(sites: ModulesSite[]): { priceKey: ModulePriceKey; feeMinor: number | null; count: number }[] {
  const order: ModulePriceKey[] = ["MFC_CONNECT", "MFC", "CONNECT"];
  const groups = new Map<string, { priceKey: ModulePriceKey; feeMinor: number | null; count: number }>();
  for (const site of sites) {
    if (!site.priceKey) continue;
    const key = `${site.priceKey}|${site.monthlyFeeMinor}`;
    const group = groups.get(key) ?? { priceKey: site.priceKey, feeMinor: site.monthlyFeeMinor, count: 0 };
    group.count += 1;
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => order.indexOf(a.priceKey) - order.indexOf(b.priceKey));
}

/** One line under D06's monthly fee; `totalMinor` is null where the API didn't multiply it (before SG1, or no price). */
export type FeeLine = { priceKey: ModulePriceKey; feeMinor: number | null; count: number; totalMinor: number | null };

/**
 * D06 "5 sites with both modules × $129 … $645": the API's `feeLines` (SG1), then the sites it leaves out because they
 * have no price yet. An older server sends no lines; the sites are then grouped here, without totals.
 */
export function monthlyFeeLines(lines: { sites: ModulesSite[]; feeLines?: ModuleFeeLine[] }): FeeLine[] {
  const groups = groupByPrice(lines.sites).map((group) => ({ ...group, totalMinor: null }));
  if (!lines.feeLines) return groups;
  return [
    ...lines.feeLines.map((line) => ({
      priceKey: line.priceKey,
      feeMinor: line.amountMinor,
      count: line.sites,
      totalMinor: line.totalMinor,
    })),
    ...groups.filter((group) => group.feeMinor === null),
  ];
}

/** "18" / "18.5" % → basis points (1800 / 1850): reading the admin's input, not a calculation. Null when invalid. */
export function parsePercentToBps(text: string): number | null {
  const t = text.replace(/[%\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [whole, frac = ""] = t.split(".");
  const bps = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return bps <= 10000 ? bps : null;
}

/** Basis points as the input shows them (1800 → "18", 1850 → "18.5"). */
export function bpsToPercentText(bps: number): string {
  const whole = Math.trunc(bps / 100);
  const frac = String(bps % 100).padStart(2, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : String(whole);
}

/** Minor units as an amount input shows them (7900 → "79", 7950 → "79.50"). */
export function minorToInput(minor: number | null | undefined): string {
  if (minor == null) return "";
  const whole = Math.trunc(minor / 100);
  const cents = minor % 100;
  return cents ? `${whole}.${String(cents).padStart(2, "0")}` : String(whole);
}

/** The 1st of each of the next `count` months after `today` ("YYYY-MM-DD"): the only dates a price may start. */
export function futureFirstsOfMonth(today: string, count = 12): string[] {
  const [y, m] = today.split("-").map(Number);
  const out: string[] = [];
  for (let i = 1; i <= count; i += 1) {
    const index = m - 1 + i;
    const year = y + Math.floor(index / 12);
    const month = (index % 12) + 1;
    out.push(`${year}-${String(month).padStart(2, "0")}-01`);
  }
  return out;
}
