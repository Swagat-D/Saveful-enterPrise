"use client";

/**
 * D01 Overview (PF1). Figures from PB1/S12: overview (+prior for the delta), outcomes, sales activity (by day),
 * types (bags vs items), top sellers and needs attention. Not shown (no svforb field, asked of Basir): the
 * "Collected %" card, weekly sales and per-category sell-through.
 */
import { useCallback, type ReactNode } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  getInsightsOutcomes,
  getInsightsOverview,
  getInsightsTypes,
  getNeedsAttention,
  getSalesActivity,
  getTopSellers,
} from "@/lib/saversApi";
import type { InsightsNeedsAttention, InsightsQuery } from "@/lib/saversTypes";
import { DASHBOARD_COPY } from "@/lib/savers/dashboardCopy";
import { topSellersQuery } from "@/lib/savers/dashboard";
import { formatMoney, formatMoneyShort, percent } from "@/lib/saversFormat";
import { saversPalette } from "@/lib/ui/palette";
import { SaversError, SaversLoading, SaversSection } from "@/components/savers/ui";
import {
  BarRow,
  DashboardError,
  EmptyState,
  KpiCard,
  SectionLink,
  count,
  kg,
  signedMoney,
  useDashboardData,
} from "@/components/savers/dashboard/shared";
import { saversCopy } from "@/lib/savers/copy";

const WEEKDAY_LABEL: Record<string, string> = {
  MON: "Mon",
  TUE: "Tue",
  WED: "Wed",
  THU: "Thu",
  FRI: "Fri",
  SAT: "Sat",
  SUN: "Sun",
};

export type OverviewLinks = {
  /** Dashboard tab with optional query, e.g. ("payments", { status: "FAILED" }). */
  tab: (slug: string, extra?: Record<string, string>) => string;
  /** PF2 workflow page, or null where it doesn't exist (enterprise dashboard). */
  workflow: ((path: string) => string) | null;
  activation: string | null;
};

export function OverviewTab({
  query,
  queryKey,
  currency,
  days,
  links,
}: {
  query: InsightsQuery;
  queryKey: string;
  currency: string;
  days: number;
  links: OverviewLinks;
}) {
  const copy = DASHBOARD_COPY.overview;
  const overview = useDashboardData(
    queryKey,
    useCallback(() => getInsightsOverview({ ...query, prior: true }), [query]),
  );
  const outcomes = useDashboardData(queryKey, useCallback(() => getInsightsOutcomes(query), [query]));
  const activity = useDashboardData(
    queryKey,
    useCallback(() => getSalesActivity({ ...query, view: "DAY" }), [query]),
  );
  const types = useDashboardData(queryKey, useCallback(() => getInsightsTypes(query), [query]));
  const top = useDashboardData(queryKey, useCallback(() => getTopSellers(topSellersQuery(query)), [query]));
  // Needs attention is "as of now": the period is ignored by svforb, the other filters apply.
  const attention = useDashboardData(queryKey, useCallback(() => getNeedsAttention(query), [query]));

  if (overview.error) {
    return <DashboardError error={overview.error} onRetry={overview.reload} activationHref={links.activation} />;
  }
  if (overview.loading || !overview.data) return <SaversLoading rows={4} />;

  const o = overview.data;
  const delta = o.prior ? o.salesMinor - o.prior.salesMinor : null;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <KpiCard
          label={copy.grossSales}
          value={formatMoneyShort(o.salesMinor, currency)}
          sub={delta === null ? undefined : copy.delta(signedMoney(delta, currency, formatMoneyShort), days, delta >= 0)}
          subTone={delta === null ? "muted" : delta >= 0 ? "up" : "down"}
        />
        <KpiCard label={copy.netEarnings} value={formatMoneyShort(o.netEarningsMinor, currency)} sub={copy.netEarningsSub} />
        <KpiCard
          label={copy.unitsSold}
          value={count(o.soldUnits)}
          sub={copy.unitsSoldSub(percent(o.sellThroughPct), count(o.listedUnits))}
        />
        <KpiCard label={copy.uniqueBuyers} value={count(o.uniqueBuyers)} sub={copy.repeatSub(percent(o.repeatPct))} />
        <KpiCard
          label={copy.foodSaved}
          value={outcomes.data ? kg(outcomes.data.soldToCustomersKg) : "—"}
          sub={copy.donatedAfter(kg(o.donatedKg))}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.4fr_1fr]">
        <SaversSection title={copy.soldByDay} action={<SectionLink href={links.tab("listing-sales")}>{copy.insightsLink}</SectionLink>}>
          <Panel state={activity}>
            {(data) =>
              data.listed === 0 ? (
                <EmptyState>{saversCopy.insights.noBest}</EmptyState>
              ) : (
                <div className="h-56" data-testid="sold-by-day-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.rows.map((row) => ({ label: WEEKDAY_LABEL[row.key] ?? row.key, sold: row.sold }))}>
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#6B6A65" }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: "#6B6A65" }} axisLine={false} tickLine={false} width={36} allowDecimals={false} />
                      <Tooltip cursor={{ fill: saversPalette.blueTint }} />
                      <Bar dataKey="sold" name={copy.sold} fill={saversPalette.ribbon} radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )
            }
          </Panel>
        </SaversSection>

        <SaversSection title={copy.foodByOutcome}>
          <Panel state={outcomes}>
            {(data) => {
              const rows = [
                { label: copy.outcomes.soldToCustomers, value: data.soldToCustomersKg },
                { label: copy.outcomes.soldToBusinesses, value: data.soldToBusinessesKg },
                { label: copy.outcomes.donated, value: data.donatedKg },
                { label: copy.outcomes.recorded, value: data.mfcRecordedKg },
              ];
              const max = Math.max(...rows.map((r) => r.value), 0);
              return (
                <div className="flex flex-col gap-3">
                  {rows.map((row) => (
                    <BarRow key={row.label} label={row.label} value={kg(row.value)} share={max ? row.value / max : 0} />
                  ))}
                </div>
              );
            }}
          </Panel>
        </SaversSection>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_1.4fr]">
        <SaversSection title={copy.sellThroughByType}>
          <Panel state={types}>
            {(data) => (
              <div className="flex flex-col gap-3">
                <BarRow label={copy.bags} value={percent(data.bags.soldPct)} share={data.bags.soldPct / 100} />
                <BarRow label={copy.items} value={percent(data.items.soldPct)} share={data.items.soldPct / 100} />
              </div>
            )}
          </Panel>
        </SaversSection>

        <SaversSection
          title={copy.topSellers}
          flush
          action={<SectionLink href={links.tab("listing-sales")}>{copy.view}</SectionLink>}
        >
          <Panel state={top} padded>
            {(data) =>
              data.rows.length === 0 ? (
                <div className="px-5">
                  <EmptyState>{saversCopy.insights.noRows}</EmptyState>
                </div>
              ) : (
                <table className="w-full text-left font-saveful text-sm">
                  <thead>
                    <tr className="text-[11px] uppercase tracking-[0.1em] text-[#8A877F]">
                      <th className="px-5 py-2 font-saveful-semibold">{copy.item}</th>
                      <th className="px-3 py-2 text-right font-saveful-semibold">{copy.sold}</th>
                      <th className="px-3 py-2 text-right font-saveful-semibold">{copy.sales}</th>
                      <th className="px-5 py-2 text-right font-saveful-semibold">{copy.sellThrough}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((row) => (
                      <tr key={`${row.rank}-${row.name}`} className="border-t border-[#F1F0EB]">
                        <td className="px-5 py-2.5 text-[#1A1A1B]">{row.name}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{count(row.sold)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{formatMoney(row.salesMinor, currency)}</td>
                        <td className="px-5 py-2.5 text-right tabular-nums">{percent(row.soldPct)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            }
          </Panel>
        </SaversSection>
      </div>

      <SaversSection
        title={copy.needsAttention}
        flush
        action={links.workflow ? <SectionLink href={links.workflow("/collections")}>{copy.view}</SectionLink> : undefined}
      >
        <Panel state={attention} padded>
          {(data) => <NeedsAttentionList data={data} links={links} />}
        </Panel>
      </SaversSection>
    </div>
  );
}

function NeedsAttentionList({ data, links }: { data: InsightsNeedsAttention; links: OverviewLinks }) {
  const copy = DASHBOARD_COPY.overview.attention;
  const w = links.workflow;
  const rows: { key: keyof InsightsNeedsAttention; href: string | null }[] = [
    { key: "awaitingCollectionNow", href: w ? w("/collections") : null },
    { key: "listingsEndingWithStock", href: w ? w("/listings") : null },
    { key: "leftoverNotDonated", href: w ? w("/listings?tab=ENDED") : null },
    { key: "failedPayouts", href: links.tab("payments", { status: "FAILED" }) },
    { key: "issuesToReply", href: w ? w("/issues") : null },
  ];
  return (
    <ul className="divide-y divide-[#F1F0EB]">
      {rows.map((row) => {
        const value = data[row.key];
        const body = (
          <>
            <span className="font-saveful text-sm text-[#1A1A1B]">{copy[row.key]}</span>
            <span className="flex items-center gap-2">
              <span
                className={
                  value > 0
                    ? "min-w-7 rounded-full bg-savers-blue-tint px-2 py-0.5 text-center font-saveful-semibold text-sm tabular-nums text-savers-blue"
                    : "min-w-7 px-2 py-0.5 text-center font-saveful text-sm tabular-nums text-[#8A877F]"
                }
              >
                {count(value)}
              </span>
              {row.href ? <ChevronRight className="h-4 w-4 text-[#8A877F]" aria-hidden /> : null}
            </span>
          </>
        );
        return (
          <li key={row.key}>
            {row.href ? (
              <Link href={row.href} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-[#FAF9F6]">
                {body}
              </Link>
            ) : (
              <div className="flex items-center justify-between gap-3 px-5 py-3">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** A panel's own loading / error, so one failing panel never blanks the whole overview. */
function Panel<T>({
  state,
  padded = false,
  children,
}: {
  state: { data: T | null; error: unknown; loading: boolean; reload: () => void };
  padded?: boolean;
  children: (data: T) => ReactNode;
}) {
  if (state.error) {
    return (
      <div className={padded ? "p-5" : undefined}>
        <SaversError message={saversCopy.genericError} onRetry={state.reload} />
      </div>
    );
  }
  if (state.loading || !state.data) {
    return (
      <div className={padded ? "p-5" : undefined} aria-busy="true">
        <span className="block h-24 animate-pulse rounded-lg bg-[#F6F5F1]" />
      </div>
    );
  }
  return <div className={padded ? "py-1" : undefined}>{children(state.data)}</div>;
}
