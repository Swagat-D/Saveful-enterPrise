"use client";

/**
 * D03 Sites (PF1, multi-site and enterprise): summary from `summary`, Sales by site chart, By site table and
 * Download Excel. The "All sites" row is the overview totals (CONTRACT B.7: Σ rows = overview totals), never a sum
 * made here; its Collected is `summary.collectedPct` (SG1), and "—" from a server that doesn't send it.
 */
import { useCallback } from "react";
import { SaversLoading } from "@/components/savers/ui";
import {
  ColumnChart,
  DashCell,
  DashSection,
  DashTable,
  GreenCard,
  card,
  greenLabel,
  stripAction,
} from "@/components/savers/dashboard/kit";
import { DashboardError, EmptyState, count, kg, useDashboardData } from "@/components/savers/dashboard/shared";
import { getInsightsOutcomes, getInsightsOverview, getInsightsSites } from "@/lib/saversApi";
import type { InsightsOutcomes, InsightsOverview, InsightsQuery, InsightsSiteRow, InsightsSitesSort } from "@/lib/saversTypes";
import { DASHBOARD_COPY } from "@/lib/savers/dashboardCopy";
import { downloadSaversExcel, type ExcelSheet } from "@/lib/saversExcel";
import { chartMoney } from "@/lib/savers/dashboard";
import { formatMoneyShort, percent } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

const HEADER = () => {
  const c = DASHBOARD_COPY.sites.columns;
  return [c.site, c.sales, c.unitsSold, c.sellThrough, c.collected, c.foodSaved, c.donated, c.netEarnings];
};

/** One table row as the cells the screen shows (the Excel file uses the same strings). */
export function siteCells(row: InsightsSiteRow, currency: string): string[] {
  return [
    row.siteName,
    formatMoneyShort(row.salesMinor, currency),
    count(row.unitsSold),
    percent(row.sellThroughPct),
    percent(row.collectedPct),
    kg(row.foodSavedKg),
    kg(row.donatedKg),
    formatMoneyShort(row.netEarningsMinor, currency),
  ];
}

export function totalCells(
  overview: InsightsOverview,
  outcomes: InsightsOutcomes | null,
  currency: string,
  collectedPct?: number,
): string[] {
  return [
    DASHBOARD_COPY.sites.allSites,
    formatMoneyShort(overview.salesMinor, currency),
    count(overview.soldUnits),
    percent(overview.sellThroughPct),
    collectedPct == null ? "—" : percent(collectedPct),
    outcomes ? kg(outcomes.soldToCustomersKg) : "—",
    kg(overview.donatedKg),
    formatMoneyShort(overview.netEarningsMinor, currency),
  ];
}

/** The D03 Excel sheet: header, the site rows, then the All sites row: exactly the table. */
export function sitesSheet(rows: string[][], total: string[] | null): ExcelSheet {
  return { name: DASHBOARD_COPY.sites.excelSheet, header: HEADER(), rows: total ? [...rows, total] : rows };
}

export function SitesTab({
  query,
  queryKey,
  sort,
  currency,
  range,
}: {
  query: InsightsQuery;
  queryKey: string;
  sort: InsightsSitesSort;
  currency: string;
  range: { from: string; to: string };
}) {
  const copy = DASHBOARD_COPY.sites;
  const sites = useDashboardData(`${queryKey}|${sort}`, useCallback(() => getInsightsSites({ ...query, sort }), [query, sort]));
  const overview = useDashboardData(queryKey, useCallback(() => getInsightsOverview(query), [query]));
  const outcomes = useDashboardData(queryKey, useCallback(() => getInsightsOutcomes(query), [query]));

  if (sites.error) return <DashboardError error={sites.error} onRetry={sites.reload} activationHref={null} />;
  if (sites.loading || !sites.data) return <SaversLoading rows={5} className={card} />;

  const { rows, summary } = sites.data;
  const cells = rows.map((row) => siteCells(row, currency));
  const total = overview.data ? totalCells(overview.data, outcomes.data, currency, summary.collectedPct) : null;
  const tips = [
    summary.topSite ? copy.top(summary.topSite.name, formatMoneyShort(summary.topSite.salesMinor, currency)) : null,
    summary.lowestSellThroughSite
      ? copy.lowest(summary.lowestSellThroughSite.name, percent(summary.lowestSellThroughSite.sellThroughPct))
      : null,
  ].filter(Boolean);

  const largest = Math.max(...rows.map((row) => row.salesMinor), 0);

  return (
    <div className="flex flex-col gap-3">
      <GreenCard className="flex flex-col gap-[5px] px-4 py-[11px]">
        <p className={greenLabel}>{copy.summaryLabel}</p>
        <p className="font-saveful-semibold text-[16px] leading-[1.3]">
          {copy.summary(summary.sitesSold, rows.length, summary.sitesDonated)}
        </p>
        {tips.length ? <p className="font-saveful text-[12px] leading-[1.3] text-[#DDEBE2]">{tips.join(" ")}</p> : null}
      </GreenCard>

      <DashSection title={copy.chart}>
        {rows.length === 0 ? (
          <EmptyState>{DASHBOARD_COPY.listings.noListings}</EmptyState>
        ) : (
          <ColumnChart
            testId="sales-by-site-chart"
            label={copy.chart}
            height={88}
            barHeight={50}
            highlight="first"
            columns={rows.map((row) => ({
              key: String(row.siteId),
              label: row.siteName,
              text: chartMoney(row.salesMinor, currency, largest),
              value: row.salesMinor,
              title: `${row.siteName}: ${formatMoneyShort(row.salesMinor, currency)}`,
            }))}
          />
        )}
      </DashSection>

      <DashSection
        title={copy.table}
        action={
          <button
            type="button"
            disabled={rows.length === 0}
            onClick={() => downloadSaversExcel(`saveful-savers-sites-${range.from}-${range.to}`, [sitesSheet(cells, total)])}
            className={cn(stripAction, "hover:underline disabled:cursor-not-allowed disabled:opacity-60")}
          >
            {copy.downloadExcel}
          </button>
        }
      >
        <DashTable testId="sites-table" minWidth={860} columns={HEADER().map((label, index) => ({ label, right: index > 0 }))}>
          {cells.map((row, r) => (
            <tr key={rows[r].siteId}>
              {row.map((cell, index) => (
                <DashCell key={index} lead={index === 0} right={index > 0}>
                  {cell}
                </DashCell>
              ))}
            </tr>
          ))}
          {total ? (
            <tr>
              {total.map((cell, index) => (
                <DashCell key={index} bold lead={index === 0} right={index > 0}>
                  {cell}
                </DashCell>
              ))}
            </tr>
          ) : null}
        </DashTable>
      </DashSection>
    </div>
  );
}
