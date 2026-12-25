"use client";

/**
 * Saveful Savers dashboard (PF1, D01–D03): header (Export CSV, List food), the six tabs and the shared filters, all
 * in the URL (`/…/savers/<tab>?period=…&site=…`) so a link opens the same view. Used under /business/savers,
 * /site/savers (own site) and the enterprise /savers.
 */
import { useCallback, useMemo, type ReactNode } from "react";
import { notFound, useRouter, useSearchParams } from "next/navigation";
import { SaversLoading } from "@/components/savers/ui";
import { useSaversWorkspace } from "@/components/savers/SaversWorkspace";
import { useTaxonomy } from "@/components/savers/hooks";
import { SaversNav } from "@/components/savers/SaversNav";
import { SaversFilters } from "@/components/savers/dashboard/SaversFilters";
import { DashPage, DashTabs, card } from "@/components/savers/dashboard/kit";
import { CsvButton, DashboardError, ListFoodButton } from "@/components/savers/dashboard/shared";
import { OverviewTab, type OverviewLinks } from "@/components/savers/dashboard/OverviewTab";
import { PaymentsTab } from "@/components/savers/dashboard/PaymentsTab";
import { SitesTab } from "@/components/savers/dashboard/SitesTab";
import { CustomersTab, DonationsTab, ListingsTab } from "@/components/savers/dashboard/OtherTabs";
import {
  DEFAULT_FILTERS,
  browserToday,
  dashboardSearch,
  parseDashboardFilters,
  patchFilters,
  periodDays,
  periodRange,
  slugForTab,
  tabFromSlug,
  toInsightsQuery,
  visibleTabs,
  type DashboardFilters,
  type DashboardTab,
} from "@/lib/savers/dashboard";
import { DASHBOARD_COPY } from "@/lib/savers/dashboardCopy";
import { insightsExportPath, paymentsExportPath } from "@/lib/saversApi";
import type { InsightsExportSection, PaymentsQuery } from "@/lib/saversTypes";

const EXPORT_SECTION: Record<DashboardTab, InsightsExportSection | "payments"> = {
  overview: "overview",
  payments: "payments",
  sites: "sites",
  listings: "listings",
  customers: "customers",
  donated: "donations",
};

export function SaversDashboard({ slug }: { slug?: string }) {
  const ws = useSaversWorkspace();
  const router = useRouter();
  const search = useSearchParams();
  const tab = tabFromSlug(slug);
  if (!tab) notFound();

  const filters = useMemo(() => parseDashboardFilters(search), [search]);
  const today = useMemo(() => browserToday(), []);
  const range = useMemo(() => periodRange(filters, today), [filters, today]);
  const days = periodDays(range);
  // The site workspace (and a multi-site location login) works on its own site only.
  const lockedSiteId = ws.sites.length === 1 && !ws.multiSite ? ws.sites[0].siteId : null;
  // Sites (D03) has no Listing type filter, so a type chosen on another tab must not narrow it unseen.
  const query = useMemo(
    () =>
      toInsightsQuery(tab === "sites" ? { ...filters, kind: "ALL" } : filters, {
        today,
        enterprise: ws.enterprise,
        lockedSiteId,
      }),
    [filters, today, ws.enterprise, lockedSiteId, tab],
  );
  const queryKey = JSON.stringify(query);
  const paymentsQuery = useMemo<PaymentsQuery>(() => {
    const { kind: _kind, ...rest } = query;
    void _kind;
    return { ...rest, page: filters.page, pageSize: filters.pageSize, ...(filters.status ? { status: filters.status } : {}) };
  }, [query, filters.page, filters.pageSize, filters.status]);
  const paymentsKey = JSON.stringify(paymentsQuery);

  const taxonomy = useTaxonomy(lockedSiteId ?? (filters.site === "all" ? null : filters.site));
  const currency = ws.activation?.market.currency ?? null;

  const base = ws.basePath;
  const go = useCallback(
    (nextTab: DashboardTab, next: DashboardFilters) => {
      router.replace(`${base}/${slugForTab(nextTab)}${dashboardSearch(next)}`, { scroll: false });
    },
    [base, router],
  );
  const update = useCallback(
    (patch: Partial<DashboardFilters>) => go(tab ?? "overview", patchFilters(filters, patch)),
    [go, tab, filters],
  );

  if (!tab) return null;
  const tabs = visibleTabs(ws.multiSite);
  if (!tabs.includes(tab)) notFound();

  const links: OverviewLinks = {
    tab: (slugName, extra) => {
      const next = extra ? patchFilters(filters, extra as Partial<DashboardFilters>) : { ...filters, page: 1 };
      return `${base}/${slugName}${dashboardSearch(next)}`;
    },
    workflow: ws.workflows ? (path) => ws.href(path) : null,
    activation: ws.workflows ? ws.href("/activation") : null,
  };

  const section = EXPORT_SECTION[tab];
  const exportPath =
    section === "payments"
      ? paymentsExportPath({ ...paymentsQuery, page: undefined, pageSize: undefined })
      : insightsExportPath(section, query);
  // Listings table: null = all sites (GET /savers/listings without siteId answers for every site in reach).
  const listingSiteId = lockedSiteId ?? (filters.site === "all" ? null : filters.site);

  const header = (
    <>
      <CsvButton path={exportPath} fallbackName={`saveful-savers-${section}-${range.from}-${range.to}.csv`} />
      {ws.workflows && tab === "overview" ? <ListFoodButton href={ws.href("/list")} /> : null}
    </>
  );

  const titleCopy =
    tab === "payments"
      ? { title: DASHBOARD_COPY.payments.title, subtitle: DASHBOARD_COPY.payments.subtitle }
      : tab === "sites"
        ? { title: DASHBOARD_COPY.sites.title, subtitle: DASHBOARD_COPY.sites.subtitle }
        : { title: DASHBOARD_COPY.title, subtitle: DASHBOARD_COPY.subtitle };

  let body: ReactNode;
  if (ws.loading && !ws.activation) body = <SaversLoading rows={4} className={card} />;
  else if (ws.error && !ws.activation) {
    body = <DashboardError error={ws.error} onRetry={() => void ws.refresh()} activationHref={links.activation} />;
  } else if (!currency) body = <SaversLoading rows={4} className={card} />;
  else {
    switch (tab) {
      case "overview":
        body = <OverviewTab query={query} queryKey={queryKey} currency={currency} days={days} taxonomy={taxonomy} links={links} />;
        break;
      case "payments":
        body = (
          <PaymentsTab
            query={paymentsQuery}
            queryKey={paymentsKey}
            filters={filters}
            onChange={update}
            currency={currency}
            market={ws.activation?.market ?? null}
            activationHref={links.activation}
          />
        );
        break;
      case "sites":
        body = <SitesTab query={query} queryKey={queryKey} sort={filters.sort} currency={currency} range={range} />;
        break;
      case "listings":
        body = (
          <ListingsTab
            query={query}
            queryKey={queryKey}
            currency={currency}
            siteId={listingSiteId}
            sites={ws.sites}
            activationHref={links.activation}
          />
        );
        break;
      case "customers":
        body = <CustomersTab query={query} queryKey={queryKey} currency={currency} activationHref={links.activation} />;
        break;
      case "donated":
        body = (
          <DonationsTab
            query={query}
            queryKey={queryKey}
            filters={filters}
            onChange={update}
            siteId={lockedSiteId ?? (filters.site === "all" ? null : filters.site)}
            activationHref={links.activation}
          />
        );
        break;
    }
  }

  return (
    <DashPage
      breadcrumb={DASHBOARD_COPY.breadcrumb(tab === "overview" ? undefined : DASHBOARD_COPY.tabs[tab])}
      title={titleCopy.title}
      subtitle={titleCopy.subtitle}
      actions={header}
    >
      {ws.workflows ? <SaversNav showSite={false} /> : null}
      <DashTabs
        label={DASHBOARD_COPY.tabsLabel}
        tabs={tabs.map((key) => ({ key, label: DASHBOARD_COPY.tabs[key] }))}
        value={tab}
        onChange={(next) => go(next, { ...filters, page: 1 })}
      />
      <SaversFilters
        tab={tab}
        filters={filters}
        range={range}
        onChange={update}
        onReset={() => go(tab, { ...DEFAULT_FILTERS })}
        sites={ws.sites}
        siteLocked={lockedSiteId !== null}
        enterprise={ws.enterprise}
        marketCode={ws.activation?.market.code ?? null}
        categories={taxonomy?.categories ?? []}
      />
      {body}
    </DashPage>
  );
}
