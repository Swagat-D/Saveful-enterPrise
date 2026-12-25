"use client";

/**
 * The other tabs of D08: one table each, with the server's totals above it. The totals and rows come from the same
 * query as the CSV file, so they always match.
 */
import type { ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { DashCell, DashTable, LINE, MUTED } from "@/components/savers/dashboard/kit";
import { count, KpiCard, kpiGrid } from "@/components/savers/dashboard/shared";
import { focusRing, Loaded, Pager, SmButton, SmEmpty, SmPill, SmSection } from "@/components/sell-more/kit";
import { FoodBars, OrdersTable } from "@/components/sell-more/reports/OverviewReport";
import type { ReportTabProps } from "@/components/sell-more/reports/ReportsScreen";
import { listingTone } from "@/components/sell-more/sell/ListingsScreen";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { useLoad } from "@/components/sell-more/useLoad";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { dayText, weightText } from "@/lib/sell-more/format";
import { DEFAULT_REPORT_FILTERS, parseReportFilters, reportSearch } from "@/lib/sell-more/reports";
import { getReport } from "@/lib/sellMoreApi";
import type { Pagination, ReportResponse, ReportSection } from "@/lib/sellMoreTypes";
import { formatMoneyShort, percent } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.reports;
/** D08, verbatim. */
const D08 = {
  listings: "Listings",
  orders: "Offers & orders",
  buyers: "Buyers",
  food: "Food",
  where: "Where your food went",
  gross: "Gross sales",
  keep: "You keep",
  completed: "Orders completed",
  sold: "Food sold",
  commission: "Commission",
  through: "Sell-through",
  throughSub: "Of stock listed",
  repeat: (n: number) => `${count(n)} repeat`,
};

/** Loads one page of a section and draws it: totals, table, pages, or why there is nothing. */
function Section<S extends ReportSection>({
  section,
  title,
  props,
  empty,
  totals,
  children,
}: {
  section: S;
  title: string;
  props: ReportTabProps;
  empty: { title: string; body: string };
  totals?: (data: ReportResponse<S>) => ReactNode;
  children: (data: ReportResponse<S>) => ReactNode;
}) {
  const { query, queryKey, page, onChange, onReset } = props;
  const filtered = reportSearch(parseReportFilters(useSearchParams())) !== reportSearch(DEFAULT_REPORT_FILTERS);
  const state = useLoad(`${section}|${queryKey}|${page}`, () => getReport(section, { ...query, page }), { keepPrevious: true });
  return (
    <Loaded state={state} rows={6}>
      {(data) => (
        <div className={cn("flex flex-col gap-2.5 transition-opacity motion-reduce:transition-none", state.loading && "opacity-60")} aria-busy={state.loading || undefined}>
          {totals && data.pagination.total > 0 ? totals(data) : null}
          <SmSection title={title} footer={<PageFooter pagination={data.pagination} onPage={(next) => onChange({ page: next })} />}>
            {data.rows.length ? (
              children(data)
            ) : data.pagination.total > 0 ? (
              // An old link to a page that no longer exists.
              <SmEmpty inPanel title={empty.title} action={<SmButton variant="outline" onClick={() => onChange({ page: 1 })}>{T.showAll}</SmButton>} />
            ) : (
              <SmEmpty inPanel title={empty.title} action={filtered ? <SmButton variant="outline" onClick={onReset}>{T.clearFilters}</SmButton> : null}>
                {empty.body}
              </SmEmpty>
            )}
          </SmSection>
        </div>
      )}
    </Loaded>
  );
}

function PageFooter({ pagination, onPage }: { pagination: Pagination; onPage: (page: number) => void }) {
  if (pagination.totalPages <= 1) return null;
  return (
    <div className={cn("border-t px-3.5 py-2.5", LINE)}>
      <Pager pagination={pagination} onPage={onPage} />
    </div>
  );
}

const link = cn("rounded-[4px] font-saveful-semibold text-sell-more hover:underline", focusRing);

export function OrdersReport(props: ReportTabProps) {
  const ws = useSellMore();
  return (
    <Section
      section="orders"
      title={D08.orders}
      props={props}
      empty={{ title: T.noOrdersTitle, body: T.noOrdersBody }}
      totals={({ totals, currency }) => (
        <>
          <div className={kpiGrid}>
            <KpiCard label={D08.completed} value={count(totals.ordersCompleted)} />
            <KpiCard label={D08.gross} value={formatMoneyShort(totals.salesMinor, currency)} />
            <KpiCard label={D08.commission} value={formatMoneyShort(totals.commissionMinor, currency)} />
            <KpiCard label={D08.keep} value={formatMoneyShort(totals.youKeepMinor, currency)} />
            <KpiCard label={D08.sold} value={weightText(totals.foodSoldKg)} />
          </div>
          <p className={cn("px-1 font-saveful text-[11px] leading-[1.4]", MUTED)}>{T.totalsNote}</p>
        </>
      )}
    >
      {(data) => <OrdersTable testId="orders-report" rows={data.rows} full={{ timezone: data.timezone, showSite: !props.query.siteId && ws.sites.length > 1 }} />}
    </Section>
  );
}

export function ListingsReport(props: ReportTabProps) {
  const ws = useSellMore();
  const showSite = !props.query.siteId && ws.sites.length > 1;
  return (
    <Section
      section="listings"
      title={D08.listings}
      props={props}
      empty={{ title: T.noListingsTitle, body: T.noListingsBody }}
      totals={({ totals }) => (
        <div className={kpiGrid}>
          <KpiCard label={T.listingsCount} value={count(totals.listings)} />
          <KpiCard label={D08.through} value={totals.sellThroughPercent === null ? "–" : percent(totals.sellThroughPercent)} sub={D08.throughSub} />
        </div>
      )}
    >
      {(data) => (
        <DashTable
          testId="listings-report"
          minWidth={showSite ? 1000 : 880}
          columns={[
            { label: "Product", width: "20%" },
            { label: T.batch, width: "9%" },
            ...(showSite ? [{ label: sellMoreCopy.site, width: "12%" }] : []),
            { label: T.listed, right: true },
            { label: T.sold, right: true },
            { label: D08.through, width: "10%", right: true },
            { label: T.ordersShort, width: "7%", right: true },
            { label: T.sales, width: "9%", right: true },
            { label: T.ends, width: "8%", right: true },
            { label: "Status", width: "11%", right: true },
          ]}
        >
          {data.rows.map((row) => (
            <tr key={row.id} className="hover:bg-[#FAF9F6]">
              <DashCell lead>
                {ws.sells ? (
                  <Link href={ws.href(`/listings/${encodeURIComponent(row.id)}`)} title={row.title} className={link}>
                    {row.title}
                  </Link>
                ) : (
                  row.title
                )}
              </DashCell>
              <DashCell>{row.batchNumber}</DashCell>
              {showSite ? <DashCell>{row.siteName}</DashCell> : null}
              <DashCell right>{row.listed.label}</DashCell>
              <DashCell right>{row.sold.label}</DashCell>
              <DashCell right>{row.sellThroughPercent === null ? "–" : percent(row.sellThroughPercent)}</DashCell>
              <DashCell right>{count(row.orders)}</DashCell>
              <DashCell right>{formatMoneyShort(row.salesMinor, row.currency)}</DashCell>
              <DashCell right>{dayText(row.endsAt, { zone: data.timezone })}</DashCell>
              <DashCell right>
                <SmPill tone={listingTone(row.status)}>{row.statusLabel}</SmPill>
              </DashCell>
            </tr>
          ))}
        </DashTable>
      )}
    </Section>
  );
}

export function BuyersReport(props: ReportTabProps) {
  return (
    <Section
      section="buyers"
      title={D08.buyers}
      props={props}
      empty={{ title: T.noBuyersTitle, body: T.noBuyersBody }}
      totals={({ totals }) => (
        <div className={kpiGrid}>
          <KpiCard label={D08.buyers} value={count(totals.buyers)} sub={D08.repeat(totals.repeatBuyers)} />
        </div>
      )}
    >
      {(data) => (
        <DashTable
          testId="buyers-report"
          minWidth={720}
          columns={[
            { label: "Buyer", width: "26%" },
            { label: T.type, width: "16%" },
            { label: T.ordersShort, right: true },
            { label: T.sales, right: true },
            { label: T.food, right: true },
            { label: T.lastOrder, right: true },
            { label: T.repeat, right: true, width: "12%" },
          ]}
        >
          {data.rows.map((row) => (
            <tr key={row.id} className="hover:bg-[#FAF9F6]">
              <DashCell lead>
                <Link href={props.tabHref("orders", { buyer: row.id })} title={row.name} aria-label={T.seeBuyerOrders(row.name)} className={link}>
                  {row.name}
                </Link>
              </DashCell>
              <DashCell>{row.businessTypeLabel}</DashCell>
              <DashCell right>{count(row.orders)}</DashCell>
              <DashCell right>{formatMoneyShort(row.salesMinor, row.currency)}</DashCell>
              <DashCell right>{weightText(row.foodKg)}</DashCell>
              <DashCell right>{dayText(row.lastOrderAt, { zone: data.timezone })}</DashCell>
              <DashCell right>{row.repeat ? <SmPill tone="green">{T.repeat}</SmPill> : <SmPill tone="grey">{T.first}</SmPill>}</DashCell>
            </tr>
          ))}
        </DashTable>
      )}
    </Section>
  );
}

export function FoodReport(props: ReportTabProps) {
  return (
    <Section
      section="food"
      title={D08.food}
      props={props}
      empty={{ title: T.noFoodTitle, body: T.noFoodBody }}
      totals={({ totals }) => (
        <SmSection title={D08.where}>
          <FoodBars outcomes={totals.outcomes} />
          <p className={cn("mt-3 flex items-baseline justify-between gap-3 border-t pt-2.5 font-saveful-semibold text-[12px]", LINE)}>
            <span>{T.total}</span>
            <span className="font-saveful-bold text-[14px] text-sell-more">{weightText(totals.kg)}</span>
          </p>
          {totals.unknownWeightUnits > 0 ? <p className={cn("mt-1.5 font-saveful text-[11px] leading-[1.4]", MUTED)}>{T.noWeight(count(totals.unknownWeightUnits))}</p> : null}
        </SmSection>
      )}
    >
      {(data) => (
        <DashTable
          testId="food-report"
          minWidth={780}
          columns={[
            { label: T.date, width: "9%" },
            { label: T.where, width: "23%" },
            { label: "Product", width: "23%" },
            { label: T.batch, width: "10%" },
            { label: T.to },
            { label: T.products, width: "9%", right: true },
            { label: T.weight, width: "10%", right: true },
          ]}
        >
          {data.rows.map((row, index) => (
            // Food rows have no id of their own.
            <tr key={`${row.at}-${row.key}-${index}`}>
              <DashCell>{dayText(row.at, { zone: data.timezone })}</DashCell>
              <DashCell>{row.label}</DashCell>
              <DashCell>{row.title}</DashCell>
              <DashCell>{row.batchNumber}</DashCell>
              <DashCell>{row.organisation ?? "–"}</DashCell>
              <DashCell right>{count(row.units)}</DashCell>
              <DashCell right>{row.weightKg === null ? "–" : weightText(row.weightKg)}</DashCell>
            </tr>
          ))}
        </DashTable>
      )}
    </Section>
  );
}
