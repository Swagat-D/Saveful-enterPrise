"use client";

/** PF4 Marketplace: KPIs from `GET /admin/savers/overview` (CONTRACT §E PB2), money per currency, attention links. */
import { useCallback, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { AdminSection } from "@/components/admin/AdminChrome";
import { Button } from "@/components/ui/button";
import { SaversError, SaversLoading, inputClass, useLoadEffect } from "@/components/savers/ui";
import { ADMIN_MARKETPLACE as C } from "@/components/savers/admin/copy";
import { adminErrorMessage } from "@/components/savers/admin/shared";
import { adminSaversHref } from "@/components/savers/admin/tabs";
import { getAdminOverview } from "@/lib/saversApi";
import { formatLocalDate, formatMoney, percent } from "@/lib/saversFormat";
import type { AdminOverview, AdminOverviewQuery } from "@/lib/saversTypes";

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 bg-white px-4 py-3">
      <span className="font-saveful text-xs text-gray-500">{label}</span>
      <span className="font-saveful-bold text-xl tabular-nums text-gray-900">{value}</span>
      {note ? <span className="font-saveful text-xs text-gray-500">{note}</span> : null}
    </div>
  );
}

function StatGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-px bg-gray-100 sm:grid-cols-3 lg:grid-cols-4">{children}</div>;
}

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
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          setQuery({ from: from || undefined, to: to || undefined });
        }}
      >
        <label className="flex flex-col gap-1 font-saveful text-xs text-gray-500">
          {C.from}
          <input type="date" className={inputClass} value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 font-saveful text-xs text-gray-500">
          {C.to}
          <input type="date" className={inputClass} value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <Button type="submit" variant="secondary">
          {C.apply}
        </Button>
      </form>

      {error ? (
        <SaversError message={adminErrorMessage(error)} onRetry={load} />
      ) : !data ? (
        <SaversLoading rows={4} />
      ) : (
        <>
          <p className="font-saveful text-xs text-gray-500">
            {C.period(formatLocalDate(data.period.from), formatLocalDate(data.period.to), data.timezone)}
          </p>
          {data.currencies.length === 0 ? (
            <AdminSection title={C.money("–")}>
              <p className="px-4 py-6 font-saveful text-sm text-gray-500">{C.noCurrencies}</p>
            </AdminSection>
          ) : (
            data.currencies.map((row) => (
              <AdminSection key={row.currency} title={C.money(row.currency)}>
                <StatGrid>
                  <Stat label={C.sales} value={formatMoney(row.salesMinor, row.currency)} />
                  <Stat label={C.orders} value={String(row.orders)} />
                  <Stat label={C.unitsSold} value={String(row.soldUnits)} note={C.unitsSoldNote(row.listedUnits)} />
                  <Stat label={C.sellThrough} value={percent(row.sellThroughPct)} />
                  <Stat label={C.uniqueBuyers} value={String(row.uniqueBuyers)} />
                  <Stat label={C.gross} value={formatMoney(row.grossMinor, row.currency)} />
                  <Stat label={C.refunds} value={formatMoney(row.refundsMinor, row.currency)} />
                  <Stat label={C.fees} value={formatMoney(row.feesMinor, row.currency)} />
                  <Stat label={C.commission} value={formatMoney(row.commissionMinor, row.currency)} />
                  <Stat label={C.businessNet} value={formatMoney(row.businessNetMinor, row.currency)} />
                  <Stat label={C.donated} value={formatMoney(row.donatedBySavefulMinor, row.currency)} />
                  <Stat label={C.savefulNet} value={formatMoney(row.savefulNetMinor, row.currency)} />
                </StatGrid>
              </AdminSection>
            ))
          )}
          <div className="grid gap-3 lg:grid-cols-2">
            <AdminSection title={C.activity}>
              <StatGrid>
                <Stat label={C.businesses} value={String(data.activity.businesses)} />
                <Stat label={C.sites} value={String(data.activity.sites)} />
                <Stat label={C.listings} value={String(data.activity.listings)} />
                <Stat label={C.unitsListed} value={String(data.activity.unitsListed)} />
              </StatGrid>
            </AdminSection>
            <AdminSection title={C.food}>
              <StatGrid>
                <Stat label={C.soldKg} value={kg(data.food.soldToCustomersKg)} />
                <Stat label={C.donatedKg} value={kg(data.food.donatedKg)} />
                <Stat label={C.mfcKg} value={kg(data.food.mfcRecordedKg)} />
              </StatGrid>
            </AdminSection>
          </div>
          <AdminSection title={C.attention}>
            <ul className="divide-y divide-gray-100">
              {attentionRows.map((row) => {
                const inner = (
                  <>
                    <span className="flex-1 font-saveful text-sm text-gray-800">{row.label}</span>
                    <span className="font-saveful-bold text-sm tabular-nums text-gray-900">{row.count}</span>
                    {row.href ? <ChevronRight className="h-4 w-4 text-gray-400" aria-hidden /> : null}
                  </>
                );
                return (
                  <li key={row.label}>
                    {row.href ? (
                      <Link href={row.href} className="flex items-center gap-3 px-4 py-2.5 hover:bg-[#F7F6F2]">
                        {inner}
                      </Link>
                    ) : (
                      <div className="flex items-center gap-3 px-4 py-2.5">{inner}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </AdminSection>
        </>
      )}
    </div>
  );
}
