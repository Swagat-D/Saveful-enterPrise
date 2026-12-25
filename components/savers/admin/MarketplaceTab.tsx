"use client";

/** PF4 Marketplace: KPIs from `GET /admin/savers/overview` (CONTRACT §E PB2), money per currency, attention links. */
import { useCallback, useState } from "react";
import { DeskSection } from "@/components/savers/deskKit";
import { SaversError, SaversLoading, useLoadEffect } from "@/components/savers/ui";
import { ADMIN_MARKETPLACE as C } from "@/components/savers/admin/copy";
import { MarketFigures, MarketFilters, MarketRows, marketField } from "@/components/savers/admin/frame";
import { adminErrorMessage, rowButton } from "@/components/savers/admin/shared";
import { adminSaversHref } from "@/components/savers/admin/tabs";
import { getAdminOverview } from "@/lib/saversApi";
import { cn } from "@/lib/utils";
import { formatLocalDate, formatMoney, percent } from "@/lib/saversFormat";
import type { AdminOverview, AdminOverviewQuery } from "@/lib/saversTypes";

const kg = (value: number) => `${new Intl.NumberFormat("en-AU", { maximumFractionDigits: 1 }).format(value)} kg`;

export function MarketplaceTab() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [query, setQuery] = useState<AdminOverviewQuery>({});
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await getAdminOverview(query));
    } catch (err) {
      setError(err);
    }
  }, [query]);
  useLoadEffect(load);

  const attention = data?.attention;
  const attentionRows = attention
    ? [
        { label: C.issuesForSaveful, count: attention.issuesForSaveful, href: adminSaversHref("refunds-issues") },
        { label: C.openFlags, count: attention.openFlags, href: adminSaversHref("refunds-issues") },
        { label: C.failedPayouts, count: attention.failedPayouts, href: null },
        { label: C.deadOutbox, count: attention.deadOutboxEvents, href: adminSaversHref("orders") },
        {
          label: C.suspended,
          count: attention.suspendedBusinesses,
          href: adminSaversHref("businesses", "status=SUSPENDED"),
        },
      ]
    : [];

  return (
    <div className="space-y-3">
      <MarketFilters
        onSubmit={() => setQuery({ from: from || undefined, to: to || undefined })}
        end={data ? C.period(formatLocalDate(data.period.from), formatLocalDate(data.period.to), data.timezone) : null}
      >
        <label className="flex items-center gap-2 font-saveful text-xs text-[#77727A]">
          {C.from}
          <input type="date" className={cn(marketField, "px-2.5")} value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="flex items-center gap-2 font-saveful text-xs text-[#77727A]">
          {C.to}
          <input type="date" className={cn(marketField, "px-2.5")} value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <button type="submit" className={cn(rowButton(), "h-9")}>
          {C.apply}
        </button>
      </MarketFilters>

      {error ? (
        <SaversError message={adminErrorMessage(error)} onRetry={load} />
      ) : !data ? (
        <SaversLoading rows={4} />
      ) : (
        <>
          {data.currencies.length === 0 ? (
            <DeskSection title={C.money("–")}>
              <p className="px-3.5 py-6 font-saveful text-sm text-[#77727A]">{C.noCurrencies}</p>
            </DeskSection>
          ) : (
            data.currencies.map((row) => (
              <DeskSection key={row.currency} title={C.money(row.currency)}>
                <MarketFigures
                  items={[
                    { label: C.sales, value: formatMoney(row.salesMinor, row.currency), icon: "tag" },
                    { label: C.orders, value: String(row.orders), icon: "bag" },
                    { label: C.unitsSold, value: String(row.soldUnits), note: C.unitsSoldNote(row.listedUnits), icon: "box" },
                    { label: C.sellThrough, value: percent(row.sellThroughPct), icon: "chart" },
                    { label: C.uniqueBuyers, value: String(row.uniqueBuyers), icon: "users" },
                    { label: C.savefulNet, value: formatMoney(row.savefulNetMinor, row.currency), icon: "card" },
                  ]}
                />
                <div className="border-t border-[#E6E2DA]">
                  <MarketFigures
                    quiet
                    items={[
                      { label: C.gross, value: formatMoney(row.grossMinor, row.currency) },
                      { label: C.refunds, value: formatMoney(row.refundsMinor, row.currency) },
                      { label: C.fees, value: formatMoney(row.feesMinor, row.currency) },
                      { label: C.commission, value: formatMoney(row.commissionMinor, row.currency) },
                      { label: C.businessNet, value: formatMoney(row.businessNetMinor, row.currency) },
                      { label: C.donated, value: formatMoney(row.donatedBySavefulMinor, row.currency) },
                    ]}
                  />
                </div>
              </DeskSection>
            ))
          )}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            <DeskSection title={C.activity}>
              <MarketRows
                rows={[
                  { label: C.businesses, value: data.activity.businesses },
                  { label: C.sites, value: data.activity.sites },
                  { label: C.listings, value: data.activity.listings },
                  { label: C.unitsListed, value: data.activity.unitsListed },
                ]}
              />
            </DeskSection>
            <DeskSection title={C.food}>
              <MarketRows
                rows={[
                  { label: C.soldKg, value: kg(data.food.soldToCustomersKg) },
                  { label: C.donatedKg, value: kg(data.food.donatedKg) },
                  { label: C.mfcKg, value: kg(data.food.mfcRecordedKg) },
                ]}
              />
            </DeskSection>
            <DeskSection title={C.attention} className="md:col-span-2 xl:col-span-1">
              <MarketRows rows={attentionRows.map((row) => ({ label: row.label, value: row.count, href: row.href, alert: row.count > 0 }))} />
            </DeskSection>
          </div>
        </>
      )}
    </div>
  );
}
