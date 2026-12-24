"use client";

/**
 * PF1 tabs without a desktop design: Listings (B19 sold by window, B20 bags vs items, B21 top sellers, and the
 * listings table from GET /savers/listings), Customers (B18, aggregate only, R-RPT-10) and Food donated (B23). Copy is
 * [DRAFT] in DASHBOARD_COPY.
 */
import { useCallback, useState } from "react";
import { TablePager } from "@/components/admin/AdminChrome";
import { SaversLoading } from "@/components/savers/ui";
import { DashCell, DashPill, DashSection, DashTable, DashTabs, INK, MUTED, card } from "@/components/savers/dashboard/kit";
import {
  BarList,
  BarRow,
  DashboardError,
  EmptyState,
  KpiCard,
  Panel,
  count,
  kg,
  kpiGrid,
  useDashboardData,
} from "@/components/savers/dashboard/shared";
import { TopSellersSection } from "@/components/savers/dashboard/TopSellers";
import {
  getInsightsCustomers,
  getInsightsDonations,
  getInsightsTypes,
  getSalesActivity,
  listListings,
} from "@/lib/saversApi";
import type { ActivationSelectedSite, InsightsQuery, ListingTab, SiteId } from "@/lib/saversTypes";
import type { DashboardFilters, DashboardPageSize } from "@/lib/savers/dashboard";
import { DASHBOARD_COPY } from "@/lib/savers/dashboardCopy";
import { LISTING_TABS, listingStatusChip } from "@/lib/savers/listingStatus";
import { saversCopy } from "@/lib/savers/copy";
import { useTaxonomy } from "@/components/savers/hooks";
import { formatInZone, formatLocalTimeRange, formatMoney, formatMoneyShort, percent } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "Australia/Melbourne";

// ─── Listings ──────────────────────────────────────────────────────────────────────────────────────

export function ListingsTab({
  query,
  queryKey,
  currency,
  siteId,
  sites,
  activationHref,
}: {
  query: InsightsQuery;
  queryKey: string;
  currency: string;
  /** The chosen site; null = every site the user may see (the API's answer when no `siteId` is sent). */
  siteId: SiteId | null;
  /** Names for the Site column and the "Showing" line. */
  sites: ActivationSelectedSite[];
  activationHref: string | null;
}) {
  const copy = DASHBOARD_COPY.listings;
  const windows = useDashboardData(queryKey, useCallback(() => getSalesActivity({ ...query, view: "WINDOW" }), [query]));
  const types = useDashboardData(queryKey, useCallback(() => getInsightsTypes(query), [query]));
  const [tab, setTab] = useState<ListingTab>("ACTIVE");
  // The page belongs to one site choice, so another site always starts on its first page.
  const [paging, setPaging] = useState({ siteId, page: 1 });
  const page = paging.siteId === siteId ? paging.page : 1;
  const setPage = (next: number) => setPaging({ siteId, page: next });
  const [pageSize, setPageSize] = useState<DashboardPageSize>(25);
  const listings = useDashboardData(
    `${siteId ?? "all"}|${tab}|${page}|${pageSize}`,
    useCallback(() => listListings({ ...(siteId ? { siteId } : {}), tab, page, pageSize }), [siteId, tab, page, pageSize]),
  );

  if (windows.error) return <DashboardError error={windows.error} onRetry={windows.reload} activationHref={activationHref} />;
  if (windows.loading || !windows.data) return <SaversLoading rows={4} className={card} />;
  const zone = browserZone();
  const siteName = (id: SiteId) => sites.find((site) => site.siteId === id)?.name ?? "—";
  const showSite = siteId === null && sites.length > 1;
  const w = windows.data;

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
        <DashSection title={copy.soldByWindow}>
          {w.rows.length === 0 ? (
            <EmptyState>{saversCopy.insights.noBest}</EmptyState>
          ) : (
            <>
              {w.best ? (
                <p className={cn("mb-2 font-saveful text-[12px] leading-[1.3]", INK)}>
                  {saversCopy.insights.bestWindow(formatLocalTimeRange(w.best.key), percent(w.best.soldPct))}
                </p>
              ) : null}
              <BarList>
                {w.rows.map((row) => (
                  <BarRow
                    key={row.key}
                    label={formatLocalTimeRange(row.key)}
                    value={`${count(row.sold)} / ${count(row.listed)}`}
                    share={row.soldPct / 100}
                  />
                ))}
              </BarList>
            </>
          )}
        </DashSection>
        <DashSection title={DASHBOARD_COPY.overview.sellThroughByType}>
          <Panel state={types}>
            {(data) => (
              <div className={kpiGrid}>
                {(["bags", "items"] as const).map((key) => {
                  const t = data[key];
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
          </Panel>
        </DashSection>
      </div>

      <TopSellersSection query={query} queryKey={queryKey} currency={currency} />

      <DashSection
        title={copy.listingsTable}
        action={
          <span className={cn("font-saveful text-[11px] leading-[1.3]", MUTED)} data-testid="listings-scope">
            {copy.scope(siteId === null ? copy.allSites : siteName(siteId))}
          </span>
        }
        footer={
          listings.data ? (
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
          ) : null
        }
      >
        <div className="mb-2">
          <DashTabs
            label={copy.listingsTable}
            tabs={LISTING_TABS.map((t) => ({ key: t.tab, label: t.label }))}
            value={tab}
            onChange={(next) => {
              setTab(next);
              setPage(1);
            }}
          />
        </div>
        <Panel state={listings}>
          {(data) =>
            data.rows.length === 0 ? (
              <EmptyState>{copy.noListings}</EmptyState>
            ) : (
              <DashTable
                testId="listings-table"
                minWidth={720}
                columns={[
                  { label: copy.name, width: "30%" },
                  ...(showSite ? [{ label: copy.site }] : []),
                  { label: copy.window },
                  { label: copy.price, right: true },
                  { label: copy.soldOfTotal, right: true },
                  { label: copy.status, right: true },
                ]}
              >
                {data.rows.map((row) => {
                  const chip = listingStatusChip(row.derivedStatus);
                  return (
                    <tr key={row.id}>
                      <DashCell lead>{row.name}</DashCell>
                      {showSite ? <DashCell>{siteName(row.siteId)}</DashCell> : null}
                      <DashCell>{formatInZone(row.collectionStart, zone, "dateTime")}</DashCell>
                      <DashCell right>{formatMoney(row.saverPriceMinor, row.currency)}</DashCell>
                      <DashCell right>{`${count(row.sold)} / ${count(row.quantityTotal)}`}</DashCell>
                      <DashCell right>
                        <DashPill tone={chip.tone}>{chip.label}</DashPill>
                      </DashCell>
                    </tr>
                  );
                })}
              </DashTable>
            )
          }
        </Panel>
      </DashSection>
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
  if (customers.loading || !customers.data) return <SaversLoading rows={3} className={card} />;
  const c = customers.data;
  return (
    <div className="flex flex-col gap-3">
      <div className={kpiGrid}>
        <KpiCard icon="users" label={copy.uniqueBuyers} value={count(c.uniqueBuyers)} />
        <KpiCard icon="users" label={copy.firstTime} value={count(c.firstTime.count)} sub={copy.ofBuyers(percent(c.firstTime.pct))} />
        <KpiCard icon="check" tone="green" label={copy.repeat} value={count(c.repeat.count)} sub={copy.ofBuyers(percent(c.repeat.pct))} />
        <KpiCard
          icon="bag"
          label={copy.avgPurchases}
          value={new Intl.NumberFormat("en-AU", { maximumFractionDigits: 1 }).format(c.avgPurchasesPerBuyer)}
        />
        <KpiCard icon="tag" label={copy.avgSpend} value={formatMoney(c.avgSpendPerBuyerMinor, currency)} />
      </div>
      <p className={cn("font-saveful text-[11px] leading-[1.3]", MUTED)}>{copy.privacy}</p>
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
  if (donations.loading || !donations.data) return <SaversLoading rows={4} className={card} />;
  const d = donations.data;
  const label = (key: string) => taxonomy?.categories.find((c) => c.key === key)?.label ?? key;
  const zone = browserZone();
  return (
    <div className="flex flex-col gap-3">
      <div className={kpiGrid}>
        <KpiCard icon="heart" tone="green" label={copy.totalKg} value={kg(d.totalKg)} />
        <KpiCard icon="check" tone="green" label={copy.completed} value={count(d.completedCount)} />
      </div>
      <DashSection
        title={DASHBOARD_COPY.tabs.donated}
        footer={
          <TablePager
            page={d.pagination.page}
            pageSize={filters.pageSize}
            total={d.pagination.total}
            noun={copy.noun}
            onPage={(page) => onChange({ page })}
            onPageSize={(pageSize) => onChange({ pageSize: pageSize as DashboardPageSize })}
          />
        }
      >
        {d.rows.length === 0 ? (
          <EmptyState>{saversCopy.insights.noRows}</EmptyState>
        ) : (
          <DashTable
            testId="donations-table"
            minWidth={640}
            columns={[
              { label: copy.collectedAt, width: "16%" },
              { label: copy.recipient, width: "34%" },
              { label: copy.foodType },
              { label: copy.units, width: "12%", right: true },
              { label: copy.weight, width: "14%", right: true },
            ]}
          >
            {d.rows.map((row, index) => (
              <tr key={`${row.collectedAt}-${index}`}>
                <DashCell lead>{formatInZone(row.collectedAt, zone, "date")}</DashCell>
                <DashCell>{row.recipientName}</DashCell>
                <DashCell>{label(row.foodType)}</DashCell>
                <DashCell right>{count(row.units)}</DashCell>
                <DashCell right>{kg(row.weightKg)}</DashCell>
              </tr>
            ))}
          </DashTable>
        )}
      </DashSection>
    </div>
  );
}
