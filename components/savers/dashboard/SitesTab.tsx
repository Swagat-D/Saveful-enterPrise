"use client";

/**
 * D03 Sites (PF1, multi-site and enterprise): summary from `summary`, Sales by site chart, By site table and
 * Download Excel. The "All sites" row is the overview totals (CONTRACT B.7: Σ rows = overview totals), never a sum
 * made here; Collected has no organisation-wide field, so that cell shows "—".
 */
import { useCallback } from "react";
import { FileSpreadsheet } from "lucide-react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { SaversLoading, SaversNotice, SaversSection } from "@/components/savers/ui";
import { DashboardError, EmptyState, count, kg, useDashboardData } from "@/components/savers/dashboard/shared";
import { getInsightsOutcomes, getInsightsOverview, getInsightsSites } from "@/lib/saversApi";
import type { InsightsOutcomes, InsightsOverview, InsightsQuery, InsightsSiteRow, InsightsSitesSort } from "@/lib/saversTypes";
import { DASHBOARD_COPY } from "@/lib/savers/dashboardCopy";
import { downloadSaversExcel, type ExcelSheet } from "@/lib/saversExcel";
import { formatMoneyShort, percent } from "@/lib/saversFormat";
import { saversPalette } from "@/lib/ui/palette";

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

export function totalCells(overview: InsightsOverview, outcomes: InsightsOutcomes | null, currency: string): string[] {
  return [
    DASHBOARD_COPY.sites.allSites,
    formatMoneyShort(overview.salesMinor, currency),
    count(overview.soldUnits),
    percent(overview.sellThroughPct),
    "—",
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
  if (sites.loading || !sites.data) return <SaversLoading rows={5} />;

  const { rows, summary } = sites.data;
  const cells = rows.map((row) => siteCells(row, currency));
  const total = overview.data ? totalCells(overview.data, outcomes.data, currency) : null;
  const tips = [
    summary.topSite ? copy.top(summary.topSite.name, formatMoneyShort(summary.topSite.salesMinor, currency)) : null,
    summary.lowestSellThroughSite
      ? copy.lowest(summary.lowestSellThroughSite.name, percent(summary.lowestSellThroughSite.sellThroughPct))
      : null,
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-5">
      <SaversNotice
        tone="info"
        title={copy.summaryLabel}
        body={
          <>
            {copy.summary(summary.sitesSold, rows.length, summary.sitesDonated)}
            {tips.length ? <> {tips.join(" ")}</> : null}
          </>
        }
      />

      <SaversSection title={copy.chart}>
        {rows.length === 0 ? (
          <EmptyState>{DASHBOARD_COPY.listings.noListings}</EmptyState>
        ) : (
          <div className="h-64" data-testid="sales-by-site-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows.map((row) => ({ label: row.siteName, sales: row.salesMinor }))}>
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#6B6A65" }} axisLine={false} tickLine={false} interval={0} />
                <YAxis
                  tick={{ fontSize: 11, fill: "#6B6A65" }}
                  axisLine={false}
                  tickLine={false}
                  width={64}
                  tickFormatter={(value) => formatMoneyShort(Number(value), currency)}
                />
                <Tooltip
                  cursor={{ fill: saversPalette.blueTint }}
                  formatter={(value) => [formatMoneyShort(Number(value), currency), copy.columns.sales]}
                />
                <Bar dataKey="sales" fill={saversPalette.ribbon} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </SaversSection>

      <SaversSection
        title={copy.table}
        flush
        action={
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={rows.length === 0}
            onClick={() => downloadSaversExcel(`saveful-savers-sites-${range.from}-${range.to}`, [sitesSheet(cells, total)])}
          >
            <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" aria-hidden />
            {copy.downloadExcel}
          </Button>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left font-saveful text-sm" data-testid="sites-table">
            <thead>
              <tr className="text-[11px] uppercase tracking-[0.1em] text-[#8A877F]">
                {HEADER().map((title, index) => (
                  <th key={title} className={`py-2 font-saveful-semibold ${index === 0 ? "px-5" : "px-3 text-right"}`}>
                    {title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cells.map((row, r) => (
                <tr key={rows[r].siteId} className="border-t border-[#F1F0EB]">
                  {row.map((cell, index) => (
                    <td key={index} className={`py-2.5 ${index === 0 ? "px-5 text-[#1A1A1B]" : "px-3 text-right tabular-nums"}`}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
              {total ? (
                <tr className="border-t-2 border-[#E7E4DC] bg-[#FAF9F6] font-saveful-semibold">
                  {total.map((cell, index) => (
                    <td key={index} className={`py-2.5 ${index === 0 ? "px-5" : "px-3 text-right tabular-nums"}`}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </SaversSection>
    </div>
  );
}
