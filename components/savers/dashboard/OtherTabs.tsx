"use client";

/**
 * PF1 tabs without a desktop design: Listings (B19 sold by window, B20 bags vs items, B21 top sellers, and the
 * listings table from GET /savers/listings), Customers (B18, aggregate only, R-RPT-10) and Food donated (B23). Copy is
 * [DRAFT] in DASHBOARD_COPY.
 */
import { useCallback, useState } from "react";
import { TablePager } from "@/components/admin/AdminChrome";
import { UnderlineTabs } from "@/components/business/kit";
import { SaversLoading, SaversSection, StatusPill } from "@/components/savers/ui";
import { BarRow, DashboardError, EmptyState, KpiCard, count, kg, useDashboardData } from "@/components/savers/dashboard/shared";
import {
  getInsightsCustomers,
  getInsightsDonations,
  getInsightsTypes,
  getSalesActivity,
  getTopSellers,
  listListings,
} from "@/lib/saversApi";
import type { InsightsQuery, ListingTab, SiteId } from "@/lib/saversTypes";
import type { DashboardFilters, DashboardPageSize } from "@/lib/savers/dashboard";
import { DASHBOARD_COPY } from "@/lib/savers/dashboardCopy";
import { topSellersQuery } from "@/lib/savers/dashboard";
import { LISTING_TABS, listingStatusChip } from "@/lib/savers/listingStatus";
import { saversCopy } from "@/lib/savers/copy";
import { useTaxonomy } from "@/components/savers/hooks";
import { formatInZone, formatLocalTimeRange, formatMoney, formatMoneyShort, percent } from "@/lib/saversFormat";

const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "Australia/Melbourne";

// ─── Listings ──────────────────────────────────────────────────────────────────────────────────────

export function ListingsTab({
  query,
  queryKey,
  currency,
  siteId,
  activationHref,
}: {
  query: InsightsQuery;
  queryKey: string;
  currency: string;
  /** The listings list is per site (B09): the chosen site, else every site the user may see. */
  siteId: SiteId | null;
  activationHref: string | null;
}) {
  const copy = DASHBOARD_COPY.listings;
  const windows = useDashboardData(queryKey, useCallback(() => getSalesActivity({ ...query, view: "WINDOW" }), [query]));
  const types = useDashboardData(queryKey, useCallback(() => getInsightsTypes(query), [query]));
  const top = useDashboardData(queryKey, useCallback(() => getTopSellers(topSellersQuery(query)), [query]));
  const [tab, setTab] = useState<ListingTab>("ACTIVE");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<DashboardPageSize>(25);
  const listings = useDashboardData(
    `${siteId ?? "all"}|${tab}|${page}|${pageSize}`,
    useCallback(() => listListings({ ...(siteId ? { siteId } : {}), tab, page, pageSize }), [siteId, tab, page, pageSize]),
  );

  if (windows.error) return <DashboardError error={windows.error} onRetry={windows.reload} activationHref={activationHref} />;
  if (windows.loading || !windows.data) return <SaversLoading rows={4} />;
  const zone = browserZone();

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <SaversSection title={copy.soldByWindow}>
          {windows.data.rows.length === 0 ? (
            <EmptyState>{saversCopy.insights.noBest}</EmptyState>
          ) : (
            <div className="flex flex-col gap-3">
              {windows.data.best ? (
                <p className="font-saveful text-sm text-[#4F4E4A]">
                  {saversCopy.insights.bestWindow(formatLocalTimeRange(windows.data.best.key), percent(windows.data.best.soldPct))}
                </p>
              ) : null}
              {windows.data.rows.map((row) => (
                <BarRow
                  key={row.key}
                  label={formatLocalTimeRange(row.key)}
                  value={`${count(row.sold)} / ${count(row.listed)}`}
                  share={row.soldPct / 100}
                />
              ))}
            </div>
          )}
        </SaversSection>
        <SaversSection title={DASHBOARD_COPY.overview.sellThroughByType}>
          {types.error ? (
            <DashboardError error={types.error} onRetry={types.reload} activationHref={null} />
          ) : !types.data ? (
            <span className="block h-20 animate-pulse rounded-lg bg-[#F6F5F1]" aria-busy="true" />
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {(["bags", "items"] as const).map((key) => {
                const t = types.data![key];
                return (
                  <KpiCard
                    key={key}
                    label={key === "bags" ? DASHBOARD_COPY.overview.bags : DASHBOARD_COPY.overview.items}
                    value={percent(t.soldPct)}
                    sub={`${count(t.sold)} / ${count(t.listed)} · ${formatMoneyShort(t.salesMinor, currency)}`}
                  />
                );
              })}
            </div>
          )}
        </SaversSection>
      </div>

      <SaversSection title={DASHBOARD_COPY.overview.topSellers} flush>
        {!top.data ? (
          <div className="p-5">
            <span className="block h-16 animate-pulse rounded-lg bg-[#F6F5F1]" aria-busy="true" />
          </div>
        ) : top.data.rows.length === 0 ? (
          <div className="px-5">
            <EmptyState>{saversCopy.insights.noRows}</EmptyState>
          </div>
        ) : (
          <table className="w-full text-left font-saveful text-sm">
            <thead>
              <tr className="text-[11px] uppercase tracking-[0.1em] text-[#8A877F]">
                <th className="px-5 py-2 font-saveful-semibold">#</th>
                <th className="px-3 py-2 font-saveful-semibold">{DASHBOARD_COPY.overview.item}</th>
                <th className="px-3 py-2 text-right font-saveful-semibold">{DASHBOARD_COPY.overview.sold}</th>
                <th className="px-3 py-2 text-right font-saveful-semibold">{DASHBOARD_COPY.overview.sales}</th>
                <th className="px-5 py-2 text-right font-saveful-semibold">{DASHBOARD_COPY.overview.sellThrough}</th>
              </tr>
            </thead>
            <tbody>
              {top.data.rows.map((row) => (
                <tr key={`${row.rank}-${row.name}`} className="border-t border-[#F1F0EB]">
                  <td className="px-5 py-2.5 tabular-nums text-[#8A877F]">{row.rank}</td>
                  <td className="px-3 py-2.5">{row.name}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{count(row.sold)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{formatMoney(row.salesMinor, currency)}</td>
                  <td className="px-5 py-2.5 text-right tabular-nums">{percent(row.soldPct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </SaversSection>

      <SaversSection title={copy.listingsTable} flush>
        <div className="px-5 pt-2">
          <UnderlineTabs
            label={copy.listingsTable}
            tabs={LISTING_TABS.map((t) => ({ key: t.tab, label: t.label }))}
            value={tab}
            onChange={(next) => {
              setTab(next);
              setPage(1);
            }}
          />
        </div>
        {listings.error ? (
          <div className="p-5">
            <DashboardError error={listings.error} onRetry={listings.reload} activationHref={activationHref} />
          </div>
        ) : !listings.data ? (
          <div className="p-5">
            <span className="block h-16 animate-pulse rounded-lg bg-[#F6F5F1]" aria-busy="true" />
          </div>
        ) : listings.data.rows.length === 0 ? (
          <div className="px-5">
            <EmptyState>{copy.noListings}</EmptyState>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left font-saveful text-sm" data-testid="listings-table">
              <thead>
                <tr className="text-[11px] uppercase tracking-[0.1em] text-[#8A877F]">
                  <th className="px-5 py-2 font-saveful-semibold">{copy.name}</th>
                  <th className="px-3 py-2 font-saveful-semibold">{copy.window}</th>
                  <th className="px-3 py-2 text-right font-saveful-semibold">{copy.price}</th>
                  <th className="px-3 py-2 text-right font-saveful-semibold">{copy.soldOfTotal}</th>
                  <th className="px-5 py-2 font-saveful-semibold">{copy.status}</th>
                </tr>
              </thead>
              <tbody>
                {listings.data.rows.map((row) => {
                  const chip = listingStatusChip(row.derivedStatus);
                  return (
                    <tr key={row.id} className="border-t border-[#F1F0EB]">
                      <td className="px-5 py-2.5">{row.name}</td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        {formatInZone(row.collectionStart, zone, "dateTime")}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{formatMoney(row.saverPriceMinor, row.currency)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {count(row.sold)} / {count(row.quantityTotal)}
                      </td>
                      <td className="px-5 py-2.5">
                        <StatusPill tone={chip.tone}>{chip.label}</StatusPill>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {listings.data ? (
          <TablePager
            page={listings.data.pagination.page}
            pageSize={pageSize}
            total={listings.data.pagination.total}
            noun={copy.listingsTable.toLowerCase()}
            onPage={setPage}
            onPageSize={(size) => {
              setPageSize(size as DashboardPageSize);
              setPage(1);
            }}
          />
        ) : null}
      </SaversSection>
    </div>
  );
}

// ─── Customers ─────────────────────────────────────────────────────────────────────────────────────

export function CustomersTab({
  query,
  queryKey,
  currency,
  activationHref,
}: {
  query: InsightsQuery;
  queryKey: string;
  currency: string;
  activationHref: string | null;
}) {
  const copy = DASHBOARD_COPY.customers;
  const customers = useDashboardData(queryKey, useCallback(() => getInsightsCustomers(query), [query]));
  if (customers.error) return <DashboardError error={customers.error} onRetry={customers.reload} activationHref={activationHref} />;
  if (customers.loading || !customers.data) return <SaversLoading rows={3} />;
  const c = customers.data;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <KpiCard label={copy.uniqueBuyers} value={count(c.uniqueBuyers)} />
        <KpiCard label={copy.firstTime} value={count(c.firstTime.count)} sub={copy.ofBuyers(percent(c.firstTime.pct))} />
        <KpiCard label={copy.repeat} value={count(c.repeat.count)} sub={copy.ofBuyers(percent(c.repeat.pct))} />
        <KpiCard label={copy.avgPurchases} value={new Intl.NumberFormat("en-AU", { maximumFractionDigits: 1 }).format(c.avgPurchasesPerBuyer)} />
        <KpiCard label={copy.avgSpend} value={formatMoney(c.avgSpendPerBuyerMinor, currency)} />
      </div>
      <p className="font-saveful text-xs text-[#6B6A65]">{copy.privacy}</p>
    </div>
  );
}

// ─── Food donated ──────────────────────────────────────────────────────────────────────────────────

export function DonationsTab({
  query,
  queryKey,
  filters,
  onChange,
  siteId,
  activationHref,
}: {
  query: InsightsQuery;
  queryKey: string;
  filters: DashboardFilters;
  onChange: (patch: Partial<DashboardFilters>) => void;
  siteId: SiteId | null;
  activationHref: string | null;
}) {
  const copy = DASHBOARD_COPY.donated;
  const taxonomy = useTaxonomy(siteId);
  const donations = useDashboardData(
    `${queryKey}|${filters.page}|${filters.pageSize}`,
    useCallback(
      () => getInsightsDonations({ ...query, prior: true, page: filters.page, pageSize: filters.pageSize }),
      [query, filters.page, filters.pageSize],
    ),
  );
  if (donations.error) return <DashboardError error={donations.error} onRetry={donations.reload} activationHref={activationHref} />;
  if (donations.loading || !donations.data) return <SaversLoading rows={4} />;
  const d = donations.data;
  const label = (key: string) => taxonomy?.categories.find((c) => c.key === key)?.label ?? key;
  const zone = browserZone();
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <KpiCard label={copy.totalKg} value={kg(d.totalKg)} />
        <KpiCard label={copy.completed} value={count(d.completedCount)} />
      </div>
      <SaversSection title={DASHBOARD_COPY.tabs.donated} flush>
        {d.rows.length === 0 ? (
          <div className="px-5">
            <EmptyState>{saversCopy.insights.noRows}</EmptyState>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left font-saveful text-sm" data-testid="donations-table">
              <thead>
                <tr className="text-[11px] uppercase tracking-[0.1em] text-[#8A877F]">
                  <th className="px-5 py-2 font-saveful-semibold">{copy.collectedAt}</th>
                  <th className="px-3 py-2 font-saveful-semibold">{copy.recipient}</th>
                  <th className="px-3 py-2 font-saveful-semibold">{copy.foodType}</th>
                  <th className="px-3 py-2 text-right font-saveful-semibold">{copy.units}</th>
                  <th className="px-5 py-2 text-right font-saveful-semibold">{copy.weight}</th>
                </tr>
              </thead>
              <tbody>
                {d.rows.map((row, index) => (
                  <tr key={`${row.collectedAt}-${index}`} className="border-t border-[#F1F0EB]">
                    <td className="whitespace-nowrap px-5 py-2.5">{formatInZone(row.collectedAt, zone, "date")}</td>
                    <td className="px-3 py-2.5">{row.recipientName}</td>
                    <td className="px-3 py-2.5">{label(row.foodType)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{count(row.units)}</td>
                    <td className="px-5 py-2.5 text-right tabular-nums">{kg(row.weightKg)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <TablePager
          page={d.pagination.page}
          pageSize={filters.pageSize}
          total={d.pagination.total}
          noun={copy.noun}
          onPage={(page) => onChange({ page })}
          onPageSize={(pageSize) => onChange({ pageSize: pageSize as DashboardPageSize })}
        />
      </SaversSection>
    </div>
  );
}
