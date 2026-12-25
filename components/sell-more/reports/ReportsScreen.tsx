"use client";

/**
 * D08 Seller reporting: the header with Export CSV and List stock, the six tabs and the filter row. The tab is the path
 * and the filters are the query, so a link, a reload and "back" open the same figures.
 */
import { useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, Plus } from "lucide-react";
import { DashTabs } from "@/components/savers/dashboard/kit";
import { CsvButton } from "@/components/savers/dashboard/shared";
import { SellMoreGate } from "@/components/sell-more/Gate";
import { SmEmpty, SmLink, SmPage } from "@/components/sell-more/kit";
import { FeesReport, seesFees } from "@/components/sell-more/reports/FeesReport";
import { OverviewReport } from "@/components/sell-more/reports/OverviewReport";
import { ReportFilters } from "@/components/sell-more/reports/ReportFilters";
import { BuyersReport, FoodReport, ListingsReport, OrdersReport } from "@/components/sell-more/reports/ReportTables";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { browserToday, periodDays, periodRange } from "@/lib/savers/dashboard";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { sellMoreExportError } from "@/lib/sell-more/errors";
import {
  DEFAULT_REPORT_FILTERS,
  exportSection,
  parseReportFilters,
  patchReport,
  REPORT_TABS,
  reportSearch,
  slugOf,
  toReportQuery,
  type ReportFilters as Filters,
  type ReportTab,
} from "@/lib/sell-more/reports";
import { reportExportPath } from "@/lib/sellMoreApi";
import { downloadSellMoreCsv } from "@/lib/sellMoreCsv";
import type { ReportQuery } from "@/lib/sellMoreTypes";

const T = sellMoreCopy.reports;
/** D08, verbatim. */
export const D08 = {
  title: "Sell More",
  subtitle: "Business-to-business sales of your surplus stock.",
  exportCsv: "Export CSV",
  list: "List stock",
  tabs: {
    overview: "Overview",
    listings: "Listings",
    orders: "Offers & orders",
    buyers: "Buyers",
    fees: "Fees & invoices",
    food: "Food",
  } satisfies Record<ReportTab, string>,
};

/** What a tab gets: the query of its figures, and ways to change the view. */
export type ReportTabProps = {
  query: ReportQuery;
  /** Changes with the query; `page` is not part of it. */
  queryKey: string;
  page: number;
  days: number;
  onChange: (patch: Partial<Filters>) => void;
  onReset: () => void;
  /** Another tab with the same filters, and changes to them. */
  tabHref: (tab: ReportTab, patch?: Partial<Filters>) => string;
};

export function ReportsScreen({ tab }: { tab: ReportTab }) {
  const ws = useSellMore();
  const crumbs = [
    { label: sellMoreCopy.dashboard, href: ws.homeHref },
    ...(tab === "overview" ? [{ label: D08.title }] : [{ label: D08.title, href: ws.href() }, { label: D08.tabs[tab] }]),
  ];
  // A site workspace without a site has nothing to report on.
  const ready = ws.setup !== null && ws.reports && (!ws.siteOnly || ws.currentSite !== null);
  if (!ready) {
    return (
      <SmPage crumbs={crumbs} title={D08.title} subtitle={D08.subtitle}>
        <SellMoreGate need="trade">
          <SmEmpty icon={<Lock className="h-5 w-5" />} title={T.noAccessTitle}>
            {T.noAccessBody}
          </SmEmpty>
        </SellMoreGate>
      </SmPage>
    );
  }
  return <Reports tab={tab} crumbs={crumbs} />;
}

function Reports({ tab, crumbs }: { tab: ReportTab; crumbs: { label: string; href?: string }[] }) {
  const ws = useSellMore();
  const router = useRouter();
  const search = useSearchParams();
  const filters = useMemo(() => parseReportFilters(search), [search]);
  const today = useMemo(() => browserToday(), []);
  const range = useMemo(() => periodRange(filters, today), [filters, today]);
  const lockedSiteId = ws.siteOnly ? (ws.currentSite?.siteId ?? null) : null;
  const query = useMemo(() => toReportQuery(filters, { today, enterprise: ws.enterprise, lockedSiteId }), [filters, today, ws.enterprise, lockedSiteId]);

  const tabHref = (next: ReportTab, patch: Partial<Filters> = {}) => ws.href(`/${slugOf(next)}${reportSearch(patchReport({ ...filters, page: 1 }, patch))}`);
  const onChange = (patch: Partial<Filters>) => router.replace(ws.href(`/${slugOf(tab)}${reportSearch(patchReport(filters, patch))}`), { scroll: false });
  const onReset = () => router.replace(ws.href(`/${slugOf(tab)}${reportSearch(DEFAULT_REPORT_FILTERS)}`), { scroll: false });

  const section = exportSection(tab);
  const canList = ws.setup?.canSell && !ws.viewOnly;
  const props: ReportTabProps = { query, queryKey: JSON.stringify(query), page: filters.page, days: periodDays(range), onChange, onReset, tabHref };

  return (
    <SmPage
      crumbs={crumbs}
      title={D08.title}
      subtitle={D08.subtitle}
      actions={
        <>
          {section ? (
            <CsvButton
              tone="sellMore"
              path={reportExportPath(section, query)}
              fallbackName={`saveful-sell-more-${section}-${range.from}-${range.to}.csv`}
              download={downloadSellMoreCsv}
              errorText={sellMoreExportError}
            />
          ) : null}
          {canList ? (
            <SmLink href={ws.href("/list")} icon={<Plus className="h-3.5 w-3.5" aria-hidden />}>
              {D08.list}
            </SmLink>
          ) : null}
        </>
      }
    >
      <SellMoreGate need={ws.sells ? "sell" : "trade"}>
        <DashTabs
          tone="sellMore"
          label={D08.title}
          tabs={REPORT_TABS.filter((item) => item.key !== "fees" || seesFees(ws)).map(({ key }) => ({ key, label: D08.tabs[key] }))}
          value={tab}
          onChange={(next) => router.push(tabHref(next), { scroll: false })}
        />
        {tab !== "fees" ? <ReportFilters filters={filters} range={range} query={query} onChange={onChange} onReset={onReset} /> : null}
        {tab === "overview" ? <OverviewReport {...props} /> : null}
        {tab === "listings" ? <ListingsReport {...props} /> : null}
        {tab === "orders" ? <OrdersReport {...props} /> : null}
        {tab === "buyers" ? <BuyersReport {...props} /> : null}
        {tab === "food" ? <FoodReport {...props} /> : null}
        {tab === "fees" ? <FeesReport /> : null}
      </SellMoreGate>
    </SmPage>
  );
}
