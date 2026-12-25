"use client";

/** D11 Sell More marketplace: sales, revenue and health of one market, the checks to act on, and the top sellers. */
import { useMemo } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { marketCard, MarketFigures } from "@/components/savers/admin/frame";
import { usePolling } from "@/components/savers/ui";
import { ColumnChart, DashCell, DashIcon, DashTable, INK, LINE, MUTED, SectionLink } from "@/components/savers/dashboard/kit";
import { count, CsvButton, EmptyState } from "@/components/savers/dashboard/shared";
import { ADMIN, AdminPage } from "@/components/sell-more/admin/adminKit";
import { focusRing, Loaded, SmEmpty, SmSection } from "@/components/sell-more/kit";
import { FilterRow, FilterSelect, PeriodFields } from "@/components/sell-more/reports/ReportFilters";
import { useLoad } from "@/components/sell-more/useLoad";
import { browserToday, chartMoney, periodDays } from "@/lib/savers/dashboard";
import { DASHBOARD_COPY } from "@/lib/savers/dashboardCopy";
import {
  ADMIN_CATEGORIES,
  adminHref,
  CHECK_HREF,
  overviewParams,
  overviewRange,
  parseOverviewFilters,
  toOverviewQuery,
  type OverviewFilters,
} from "@/lib/sell-more/admin";
import { BUSINESS_TYPE_LABELS, sellMoreCopy } from "@/lib/sell-more/copy";
import { sellMoreExportError } from "@/lib/sell-more/errors";
import { bigWeightText, dayText } from "@/lib/sell-more/format";
import { adminOverviewExportPath, adminTopSellersExportPath, getSellMoreAdminOverview, listSellMoreMarkets } from "@/lib/sellMoreApi";
import { downloadSellMoreCsv } from "@/lib/sellMoreCsv";
import type { AdminTopSeller, SellMoreAdminOverview } from "@/lib/sellMoreTypes";
import { formatMoneyShort, percent } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.admin.overview;
/** D11, verbatim. */
export const D11 = {
  subtitle: "Sales, revenue and marketplace health across all markets.",
  exportCsv: "Export CSV",
  market: "Market",
  australia: "Australia",
  category: "Category",
  businessType: "Business type",
  all: "All",
  sales: "Marketplace sales",
  revenue: "Saveful revenue",
  revenueSub: (commission: string, fees: string) => `${commission} commission + ${fees} fees`,
  completed: "Completed orders",
  part: (n: number) => (n === 1 ? "1 part delivery" : `${count(n)} part deliveries`),
  food: "Food sold",
  foodSub: "Accepted by buyers",
  sellers: "Sellers",
  paying: (n: number) => `${count(n)} paying monthly fee`,
  buyers: "Buyers",
  repeat: (n: number) => `${count(n)} repeat`,
  weeks: "Sales by week",
  categories: "Sales by category",
  checks: "Health checks",
  review: "Review ↠",
  rows: {
    AWAITING_APPROVAL: "Businesses awaiting approval",
    DISPUTES: "Open disputes and rejections",
    RECALLS: "Active recalls",
    SAVINGS_HIDDEN: "Savings claims hidden by flags",
    FAILED_CHARGES: "Failed commission charges",
  } as Record<string, string>,
  top: "Top sellers",
  columns: { seller: "Seller", type: "Type", sales: "Sales", orders: "Orders", food: "Food sold", commission: "Commission", monthly: "Monthly fee" },
};
const checkLabel = (key: string) => D11.rows[key] ?? (key === "STUCK_ORDERS" ? T.stuck : null);
/** Recalls and failed money in red, the rest in orange (D11). */
const URGENT = new Set(["RECALLS", "FAILED_CHARGES"]);

export function MarketplaceTab() {
  const router = useRouter();
  const search = useSearchParams();
  const filters = useMemo(() => parseOverviewFilters(search), [search]);
  const today = useMemo(() => browserToday(), []);
  const range = overviewRange(filters, today);
  const query = toOverviewQuery(filters, today);
  const state = useLoad(`admin-overview|${JSON.stringify(query)}`, () => getSellMoreAdminOverview(query), { keepPrevious: true });
  usePolling(() => void state.reload(), 60000, state.data !== null);
  const markets = useLoad("admin-markets", listSellMoreMarkets);
  const change = (patch: Partial<OverviewFilters>) => {
    const next = { ...filters, ...patch };
    router.replace(adminHref("marketplace", overviewParams(next)), { scroll: false });
  };
  const marketOptions = (markets.data ?? []).map((market) => ({ value: market.code, label: market.name }));
  if (!marketOptions.some((option) => option.value === filters.market)) {
    marketOptions.unshift({ value: filters.market, label: filters.market === "AU" ? D11.australia : filters.market });
  }
  const file = (name: string) => `saveful-sell-more-${name}-${filters.market}-${range.from}-${range.to}.csv`;

  return (
    <AdminPage
      section="marketplace"
      title={ADMIN.title}
      subtitle={D11.subtitle}
      actions={
        <CsvButton
          tone="sellMore"
          label={D11.exportCsv}
          path={adminOverviewExportPath(query)}
          fallbackName={file("marketplace")}
          download={downloadSellMoreCsv}
          errorText={sellMoreExportError}
        />
      }
    >
      <div className="[&_input]:h-8 [&_input]:text-[13px] [&_section>button]:h-8 [&_section>button]:w-8 [&_select]:h-8 [&_select]:text-[13px]">
        <FilterRow label={sellMoreCopy.admin.filters} onReset={() => router.replace(adminHref(), { scroll: false })}>
          <PeriodFields period={filters.period} range={range} onChange={change} />
          <FilterSelect label={D11.market} value={filters.market} options={marketOptions} onChange={(market) => change({ market })} />
          <FilterSelect
            label={D11.category}
            value={filters.category ?? "all"}
            options={[{ value: "all", label: D11.all }, ...ADMIN_CATEGORIES]}
            onChange={(value) => change({ category: value === "all" ? null : value })}
          />
          <FilterSelect
            label={D11.businessType}
            value={filters.businessType ?? "all"}
            options={[{ value: "all", label: D11.all }, ...Object.entries(BUSINESS_TYPE_LABELS).map(([value, label]) => ({ value, label }))]}
            onChange={(value) => change({ businessType: value === "all" ? null : value })}
          />
        </FilterRow>
      </div>
      <Loaded state={state} rows={6}>
        {(data) => (
          <div className={cn("flex flex-col gap-3 transition-opacity motion-reduce:transition-none", state.loading && "opacity-60")} aria-busy={state.loading || undefined}>
            <Figures data={data} period={periodLabel(filters, periodDays(range))} />
            {filters.category ? <p className={cn("font-saveful text-xs leading-[1.4]", MUTED)}>{T.categoryNote}</p> : null}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              <Weeks data={data} />
              <Categories data={data} />
              <Checks rows={data.checks} />
            </div>
            <SmSection
              title={D11.top}
              action={
                <CsvButton
                  variant="link"
                  label={D11.exportCsv}
                  path={adminTopSellersExportPath(query)}
                  fallbackName={file("top-sellers")}
                  download={downloadSellMoreCsv}
                  errorText={sellMoreExportError}
                />
              }
            >
              {data.topSellers.length ? (
                <TopSellers rows={data.topSellers} currency={data.currency} />
              ) : (
                <SmEmpty inPanel title={T.noSellersTitle}>
                  {T.noSellersBody}
                </SmEmpty>
              )}
            </SmSection>
            {data.unknownWeightUnits > 0 ? <p className={cn("font-saveful text-xs leading-[1.4]", MUTED)}>{T.noWeight(count(data.unknownWeightUnits))}</p> : null}
          </div>
        )}
      </Loaded>
    </AdminPage>
  );
}

/** "Last 30 days", or the number of days for custom dates. */
function periodLabel(filters: OverviewFilters, days: number): string {
  return filters.period === "custom" ? `${count(days)} ${days === 1 ? "day" : "days"}` : DASHBOARD_COPY.filters.periods[filters.period];
}

function Figures({ data, period }: { data: SellMoreAdminOverview; period: string }) {
  const money = (minor: number) => formatMoneyShort(minor, data.currency);
  const change = data.changePercent;
  return (
    <div className={cn(marketCard, "overflow-hidden")}>
      <MarketFigures
        tone="sellMore"
        items={[
          {
            icon: "tag",
            label: D11.sales,
            value: money(data.salesMinor),
            note: change === null ? period : `${period} · ${change < 0 ? "−" : "+"}${percent(Math.abs(change))}`,
            noteTone: change === null || change === 0 ? "muted" : change > 0 ? "up" : "down",
          },
          { icon: "card", label: D11.revenue, value: money(data.revenueMinor), note: D11.revenueSub(money(data.commissionMinor), money(data.feesMinor)) },
          { icon: "check", label: D11.completed, value: count(data.completedOrders), note: D11.part(data.partDeliveries) },
          { icon: "box", label: D11.food, value: bigWeightText(data.foodSoldKg), note: D11.foodSub },
          { icon: "store", label: D11.sellers, value: count(data.sellers), note: D11.paying(data.payingSellers) },
          { icon: "users", label: D11.buyers, value: count(data.buyers), note: D11.repeat(data.repeatBuyers) },
        ]}
      />
    </div>
  );
}

function Weeks({ data }: { data: SellMoreAdminOverview }) {
  const largest = Math.max(0, ...data.weeks.map((week) => week.salesMinor));
  const text = (minor: number) => (data.weeks.length > 5 ? chartMoney(minor, data.currency, largest) : formatMoneyShort(minor, data.currency));
  return (
    <SmSection title={D11.weeks}>
      {largest === 0 ? (
        <EmptyState>{T.noSales}</EmptyState>
      ) : (
        <ColumnChart
          tone="sellMore"
          testId="admin-weeks"
          label={D11.weeks}
          height={138}
          barHeight={100}
          highlight="last"
          columns={data.weeks.map((week) => ({
            key: week.from,
            label: dayText(week.from),
            text: text(week.salesMinor),
            value: week.salesMinor,
            title: T.weekFrom(dayText(week.from), formatMoneyShort(week.salesMinor, data.currency)),
          }))}
        />
      )}
    </SmSection>
  );
}

/** Label 110px, an 8px light purple bar as wide as the share, and the percentage. */
function Categories({ data }: { data: SellMoreAdminOverview }) {
  const rows = data.categories.filter((category) => category.salesMinor > 0);
  return (
    <SmSection title={D11.categories}>
      {rows.length === 0 ? (
        <EmptyState>{T.noSales}</EmptyState>
      ) : (
        <ul className="flex flex-col gap-3.5 pt-1.5">
          {rows.map((category) => (
            <li key={category.key} title={formatMoneyShort(category.salesMinor, data.currency)} className={cn("flex items-center gap-2 text-[12.5px] leading-[1.3]", INK)}>
              <span className="w-[110px] shrink-0 font-saveful">{category.label}</span>
              <span className="h-2 min-w-0 flex-1 rounded-[4px] bg-[#F5F3EE]" aria-hidden>
                <span className="block h-full rounded-[4px] bg-sell-more-light" style={{ width: `${Math.max(1, Math.min(100, category.percent))}%` }} />
              </span>
              <span className="w-[34px] shrink-0 text-right font-saveful-semibold">{percent(category.percent)}</span>
            </li>
          ))}
        </ul>
      )}
    </SmSection>
  );
}

/** Always how things stand now. Each row opens the matching list. */
function Checks({ rows }: { rows: SellMoreAdminOverview["checks"] }) {
  const shown = rows.flatMap((row) => {
    const label = checkLabel(row.key);
    return label ? [{ ...row, label }] : [];
  });
  const first = shown.find((row) => row.count > 0 && CHECK_HREF[row.key]);
  return (
    <SmSection
      title={D11.checks}
      className="md:col-span-2 xl:col-span-1"
      action={<SectionLink href={(first && CHECK_HREF[first.key]) ?? adminHref("businesses")}>{D11.review}</SectionLink>}
    >
      <ul title={T.checksNow}>
        {shown.map((row) => {
          const href = CHECK_HREF[row.key];
          const line = cn("flex items-center gap-2 border-b py-2 text-[13px] leading-[1.3]", LINE);
          const body = (
            <>
              <span className={cn("min-w-0 flex-1 font-saveful", INK)}>{row.label}</span>
              <span className={cn("font-saveful-bold", row.count === 0 ? MUTED : URGENT.has(row.key) ? "text-[#B3261E]" : "text-[#9A4A00]")}>{count(row.count)}</span>
              {href ? <DashIcon name="chevronRight" size={13} className={MUTED} /> : null}
            </>
          );
          return (
            <li key={row.key}>
              {href ? (
                <Link href={href} className={cn(line, focusRing, "hover:bg-[#FAF9F6]")}>
                  {body}
                </Link>
              ) : (
                <div className={line}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </SmSection>
  );
}

function TopSellers({ rows, currency }: { rows: AdminTopSeller[]; currency: string }) {
  const C = D11.columns;
  const money = (minor: number) => formatMoneyShort(minor, currency);
  return (
    <DashTable
      testId="top-sellers"
      minWidth={760}
      columns={[
        { label: C.seller, width: "24%" },
        { label: C.type, width: "15%" },
        { label: C.sales, width: "12%", right: true },
        { label: C.orders, width: "10%", right: true },
        { label: C.food, width: "12%", right: true },
        { label: C.commission, width: "13%", right: true },
        { label: C.monthly, width: "14%", right: true },
      ]}
    >
      {rows.map((row) => (
        <tr key={row.organisationId} className="hover:bg-[#FAF9F6]">
          <DashCell lead>
            <Link href={adminHref("businesses", { business: row.organisationId })} title={row.name} className={cn("rounded-[4px] hover:underline", focusRing)}>
              {row.name}
            </Link>
          </DashCell>
          <DashCell>{row.businessTypeLabel ?? "–"}</DashCell>
          <DashCell right>{money(row.salesMinor)}</DashCell>
          <DashCell right>{count(row.orders)}</DashCell>
          <DashCell right>{bigWeightText(row.foodSoldKg)}</DashCell>
          <DashCell right>{money(row.commissionMinor)}</DashCell>
          <DashCell right>{row.monthlyFeeLabel}</DashCell>
        </tr>
      ))}
    </DashTable>
  );
}
