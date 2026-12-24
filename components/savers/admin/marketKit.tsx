"use client";

/**
 * Shared pieces of the D05 editor, used by Commercial settings and Market settings: market loading, the
 * "applies from" date (tomorrow or later in the market timezone), the patch of changed settings, change-history text
 * and the save call (`POST /admin/savers/markets/:code/settings`, CONTRACT §E PB2).
 */
import { useCallback, useState } from "react";
import { useLoadEffect } from "@/components/savers/ui";
import { ADMIN_COMMERCIAL, D05 } from "@/components/savers/admin/copy";
import { getMarket, listMarkets } from "@/lib/saversApi";
import { formatMoney, localDateInZone, percent, shiftLocalDate } from "@/lib/saversFormat";
import type {
  AdminMarket,
  AdminMarketRow,
  MarketHistoryRow,
  MarketSettingVersion,
  MarketSettings,
} from "@/lib/saversTypes";

export type MarketEntry = { row: AdminMarketRow; market: AdminMarket | null };

/** A market with a settings version in effect: the only kind the editors can change (a new market has `current: null`). */
export type ConfiguredMarket = AdminMarket & { current: MarketSettingVersion };

export function isConfigured(market: AdminMarket | null | undefined): market is ConfiguredMarket {
  return Boolean(market?.current);
}

/** Markets list plus each market's detail (the list has no rates; see the PF4 report question). */
export function useMarkets() {
  const [entries, setEntries] = useState<MarketEntry[] | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const { rows } = await listMarkets();
      const details = await Promise.allSettled(rows.map((row) => getMarket(row.code)));
      setEntries(rows.map((row, index) => {
        const detail = details[index];
        return { row, market: detail.status === "fulfilled" ? detail.value : null };
      }));
    } catch (err) {
      setError(err);
    }
  }, []);
  useLoadEffect(load);

  const replaceMarket = (market: AdminMarket) =>
    setEntries((prev) => prev?.map((entry) => (entry.row.code === market.code ? { ...entry, market } : entry)) ?? prev);

  return { entries, error, reload: load, replaceMarket };
}

/** First date an admin may choose: tomorrow in the market timezone (CONTRACT §E: ≥ tomorrow, midnight local). */
export function minEffectiveDate(timeZone: string, now = new Date()) {
  return shiftLocalDate(localDateInZone(now, timeZone), 1);
}

/**
 * The settings in effect on a local date: the last change scheduled up to that date, else today's. A new change is
 * compared with these, because the API keeps the value in effect *then* for every setting left out.
 */
export function settingsInEffectOn(market: ConfiguredMarket, localDate: string): MarketSettingVersion {
  if (!localDate) return market.current;
  return market.scheduled
    .filter((version) => localDateInZone(new Date(version.effectiveFrom), market.timezone) <= localDate)
    .reduce<MarketSettingVersion>(
      (latest, version) =>
        latest === market.current || version.effectiveFrom >= latest.effectiveFrom ? version : latest,
      market.current,
    );
}

export function statusLabel(status: string) {
  if (status === "LIVE") return { text: D05.statusLive, tone: "done" as const };
  if (status === "DRAFT") return { text: D05.statusDraft, tone: "verify" as const };
  if (status === "NOT_SET_UP") return { text: D05.statusNotSetUp, tone: "todo" as const };
  return { text: status, tone: "todo" as const };
}

/** Only the settings whose value differs from `current` (omitted settings keep the value in effect). */
export function changedSettings(current: MarketSettings, next: Partial<MarketSettings>): Partial<MarketSettings> {
  const patch: Partial<MarketSettings> = {};
  for (const [key, value] of Object.entries(next) as [keyof MarketSettings, unknown][]) {
    if (JSON.stringify(current[key]) !== JSON.stringify(value)) {
      (patch as Record<string, unknown>)[key] = value;
    }
  }
  return patch;
}

function formatSettingValue(key: string, value: unknown, currency: string): string {
  if (value === null || value === undefined) return ADMIN_COMMERCIAL.notSet;
  if (typeof value === "boolean") return value ? ADMIN_COMMERCIAL.on : ADMIN_COMMERCIAL.off;
  if (typeof value === "number") {
    if (key.endsWith("Bps")) return percent(value / 100);
    if (key.endsWith("Minor")) return formatMoney(value, currency);
    return String(value);
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => (item && typeof item === "object" && "label" in item ? String((item as { label: unknown }).label) : String(item)))
      .join(", ");
  }
  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => `${k} ${String(v)}`)
      .join(", ");
  }
  return String(value);
}

/**
 * "Australia: donated share 0% → 10%" for every change in a history row; a first version, whose commission had no
 * earlier value, reads "New Zealand set up at 20%" (D05).
 */
export function describeChanges(row: MarketHistoryRow, marketName: string, currency: string): string {
  const commission = row.changes.commissionBps;
  if (commission && commission.from == null && typeof commission.to === "number") {
    return D05.setUpAt(marketName, percent(commission.to / 100));
  }
  const parts = Object.entries(row.changes).map(([key, change]) => {
    const label = ADMIN_COMMERCIAL.setting[key] ?? key;
    return `${label} ${formatSettingValue(key, change.from, currency)} → ${formatSettingValue(key, change.to, currency)}`;
  });
  return `${marketName}: ${parts.join("; ")}`;
}
