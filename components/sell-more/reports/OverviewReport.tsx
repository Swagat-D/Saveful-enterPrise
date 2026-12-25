"use client";

/** D08 Overview: six figures, sales by week, where the food went, this month's fees, recent orders, needs attention. */
import type { ReactNode } from "react";
import Link from "next/link";
import { usePolling } from "@/components/savers/ui";
import { ColumnChart, DashCell, DashIcon, DashTable, INK, LINE, MUTED, SectionLink } from "@/components/savers/dashboard/kit";
import { count, EmptyState, KpiCard, kpiGrid, signedMoney } from "@/components/savers/dashboard/shared";
import { focusRing, Loaded, SmEmpty, SmLink, SmPill, SmSection, type SmTone } from "@/components/sell-more/kit";
import type { ReportTabProps } from "@/components/sell-more/reports/ReportsScreen";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { useLoad } from "@/components/sell-more/useLoad";
import { chartMoney } from "@/lib/savers/dashboard";
import { DASHBOARD_COPY } from "@/lib/savers/dashboardCopy";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { dayText, weightText } from "@/lib/sell-more/format";
import { ATTENTION_PATH, rateLabel } from "@/lib/sell-more/reports";
import { getReportOverview } from "@/lib/sellMoreApi";
import type { OutcomeKey, ReportOrderRow, ReportOverview, SellMoreFees, SiteId } from "@/lib/sellMoreTypes";
import { formatMoneyShort, percent } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.reports;
/** D08, verbatim. */
const D08 = {
  gross: "Gross sales",
  keep: "You keep",
  keepSub: (rate: string | null) => (rate ? `After ${rate} commission` : "After commission"),
  completed: "Orders completed",
  part: (n: number) => (n === 1 ? "1 part delivery" : `${count(n)} part deliveries`),
  food: "Food sold",
  foodSub: "Accepted by buyers",
  through: "Sell-through",
  throughSub: "Of stock listed",
  buyers: "Buyers",
  repeat: (n: number) => `${count(n)} repeat`,
  weeks: "Sales by week",
  where: "Where your food went",
  fees: "Fees this month",
  invoices: "Invoices ↠",
  commission: (rate: string | null) => (rate ? `Commission (${rate})` : "Commission"),
  monthly: "Monthly fee",
  covered: (fee: string) => `${fee} · covered`,
  topUp: "Top-up this month",
  charged: (last4: string) => `Charged to card ending ${last4}`,
  recent: "Recent orders",
  viewAll: "View all ↠",
  attention: "Needs attention",
  rows: {
    OFFERS: "Offers to answer",
    ORDERS_TO_CONFIRM: "Orders to confirm",
    AWAITING_BUYER: "Deliveries awaiting buyer",
    PRICE_NEEDED: "Listings needing a new price",
    FEES_UNPAID: "Unpaid fees",
  } as Record<string, string>,
  columns: { order: "Order", buyer: "Buyer", product: "Product", quantity: "Quantity", goods: "Goods", commission: "Commission", status: "Status" },
};

export function OverviewReport({ query, queryKey, days, tabHref }: ReportTabProps) {
  const state = useLoad(`overview|${queryKey}`, () => getReportOverview(query), { keepPrevious: true });
  usePolling(() => void state.reload(), 60000, state.data !== null);
  return (
    <Loaded state={state} rows={6}>
      {(data) => (
        <div className={cn("flex flex-col gap-2.5 transition-opacity motion-reduce:transition-none", state.loading && "opacity-60")} aria-busy={state.loading || undefined}>
          <Figures data={data} days={days} />
          <div className={cn("grid grid-cols-1 gap-2.5 md:grid-cols-2", data.fees ? "xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1.25fr)_minmax(0,.85fr)]" : "")}>
            <Weeks data={data} />
            <SmSection title={D08.where}>
              <FoodBars outcomes={data.outcomes} />
              {data.unknownWeightUnits > 0 ? <p className={cn("mt-3 font-saveful text-[11px] leading-[1.4]", MUTED)}>{T.noWeight(count(data.unknownWeightUnits))}</p> : null}
            </SmSection>
            {data.fees ? <FeesPanel fees={data.fees} rate={rateLabel(data.commissionLabel)} className="md:col-span-2 xl:col-span-1" /> : null}
          </div>
          <div className="grid grid-cols-1 gap-2.5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,.8fr)]">
            <SmSection title={D08.recent} action={<SectionLink href={tabHref("orders")}>{D08.viewAll}</SectionLink>}>
              {data.recentOrders.length ? <OrdersTable rows={data.recentOrders} testId="recent-orders" /> : <NoOrders />}
            </SmSection>
            <Attention rows={data.attention} siteId={query.siteId} />
          </div>
        </div>
      )}
    </Loaded>
  );
}

function Figures({ data, days }: { data: ReportOverview; days: number }) {
  const { currency } = data;
  const change = data.salesChangeMinor;
  return (
    <div className={kpiGrid}>
      <KpiCard
        tone="purple"
        icon="tag"
        label={D08.gross}
        value={formatMoneyShort(data.salesMinor, currency)}
        sub={change === null ? undefined : DASHBOARD_COPY.overview.delta(signedMoney(change, currency, formatMoneyShort), days, change >= 0)}
        subTone={change === null || change === 0 ? "muted" : change > 0 ? "up" : "down"}
      />
      <KpiCard tone="green" icon="card" label={D08.keep} value={formatMoneyShort(data.youKeepMinor, currency)} sub={D08.keepSub(rateLabel(data.commissionLabel))} />
      <KpiCard tone="green" icon="check" label={D08.completed} value={count(data.ordersCompleted)} sub={D08.part(data.partDeliveries)} />
      <KpiCard tone="purple" icon="box" label={D08.food} value={weightText(data.foodSoldKg)} sub={D08.foodSub} />
      <KpiCard tone="purple" icon="chart" label={D08.through} value={data.sellThroughPercent === null ? "–" : percent(data.sellThroughPercent)} sub={D08.throughSub} />
      <KpiCard icon="users" label={D08.buyers} value={count(data.buyers)} sub={D08.repeat(data.repeatBuyers)} />
    </div>
  );
}

function Weeks({ data }: { data: ReportOverview }) {
  const largest = Math.max(0, ...data.weeks.map((week) => week.salesMinor));
  // Full amounts as drawn; "$1.2k" once there are too many weeks to fit them.
  const text = (minor: number) => (data.weeks.length > 6 ? chartMoney(minor, data.currency, largest) : formatMoneyShort(minor, data.currency));
  return (
    <SmSection title={D08.weeks}>
      {largest === 0 ? (
        <EmptyState>{T.noSales}</EmptyState>
      ) : (
        <ColumnChart
          tone="sellMore"
          testId="sales-by-week"
          label={D08.weeks}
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

const OUTCOME_BAR: Record<OutcomeKey, string> = {
  BUSINESSES: "bg-sell-more",
  SAVERS: "bg-savers-blue",
  CONNECT: "bg-saveful-green",
  RECORDED: "bg-[#4B2176]",
};

/** Label 150px, an 8px bar, and the weight. The bars compare with the largest one. */
export function FoodBars({ outcomes }: { outcomes: { key: OutcomeKey; label: string; kg: number }[] }) {
  const max = Math.max(0, ...outcomes.map((outcome) => outcome.kg));
  return (
    <ul className="flex flex-col gap-3.5 pt-1.5">
      {outcomes.map((outcome) => (
        <li key={outcome.key} className={cn("flex items-center gap-2 text-[11.5px] leading-[1.3]", INK)}>
          <span className="w-[128px] shrink-0 font-saveful sm:w-[150px]">{outcome.label}</span>
          <span className="h-2 min-w-0 flex-1 rounded-[4px] bg-[#F5F3EE]" aria-hidden>
            <span
              className={cn("block h-full rounded-[4px]", OUTCOME_BAR[outcome.key] ?? "bg-sell-more")}
              style={{ width: max > 0 && outcome.kg > 0 ? `${Math.max(2, (outcome.kg / max) * 100)}%` : 0 }}
            />
          </span>
          <span className="min-w-[62px] shrink-0 whitespace-nowrap text-right font-saveful-semibold">{weightText(outcome.kg)}</span>
        </li>
      ))}
    </ul>
  );
}

/** "Fees this month" of D08, also on the Fees tab for any month. */
export function FeeLines({ fees, rate }: { fees: SellMoreFees; rate: string | null }) {
  const F = sellMoreCopy.fees;
  const money = (minor: number) => formatMoneyShort(minor, fees.currency);
  const covered = fees.covered && fees.monthlyFeeMinor > 0;
  const line = (label: string, value: ReactNode, className?: string) => (
    <div className="flex items-baseline justify-between gap-3">
      <dt className={cn("min-w-0 font-saveful text-[12px] leading-[1.3]", INK)}>{label}</dt>
      <dd className={cn("shrink-0 font-saveful-semibold text-[12.5px] leading-[1.3]", INK, className)}>{value}</dd>
    </div>
  );
  return (
    <dl className="flex flex-col gap-[9px] pt-1">
      {line(D08.commission(rate), money(fees.commissionMinor), "font-saveful-bold")}
      {line(D08.monthly, covered ? D08.covered(money(fees.monthlyFeeMinor)) : money(fees.monthlyFeeMinor), covered ? "text-saveful-green" : undefined)}
      {line(D08.topUp, money(fees.topUpMinor))}
      {fees.taxMinor > 0 ? line(F.tax, money(fees.taxMinor)) : null}
      <div className={cn("flex items-baseline justify-between gap-3 border-t pt-[9px]", LINE)}>
        <dt className={cn("min-w-0 font-saveful-semibold text-[12px] leading-[1.3]", INK)}>
          {fees.card && !fees.invoicedMonthly ? D08.charged(fees.card.last4) : F.paid}
        </dt>
        <dd className="shrink-0 font-saveful-bold text-[14px] leading-[1.3] text-sell-more">{money(fees.totalChargedMinor)}</dd>
      </div>
    </dl>
  );
}

function FeesPanel({ fees, rate, className }: { fees: SellMoreFees; rate: string | null; className?: string }) {
  const ws = useSellMore();
  return (
    <SmSection title={D08.fees} className={className} action={<SectionLink href={ws.href("/fees#invoices")}>{D08.invoices}</SectionLink>}>
      <FeeLines fees={fees} rate={rate} />
    </SmSection>
  );
}

/** D08 pills: Invoiced purple, Completed green, Delivered and Part delivery orange, Cancelled red. */
function rowTone(row: Pick<ReportOrderRow, "status" | "statusLabel">): SmTone {
  switch (row.status) {
    case "COMPLETED":
      // The label tells a part delivery apart ("Part delivery"); the status is the same.
      return /part/i.test(row.statusLabel) ? "orange" : "green";
    case "REQUESTED":
    case "DELIVERED":
      return "orange";
    case "CANCELLED":
    case "REJECTED":
      return "red";
    case "DECLINED":
    case "EXPIRED":
      return "grey";
    default:
      return "purple";
  }
}

/** The orders table of D08, with the date and site in the full list. */
export function OrdersTable({ rows, full, testId }: { rows: ReportOrderRow[]; full?: { timezone: string; showSite: boolean }; testId?: string }) {
  const ws = useSellMore();
  const C = D08.columns;
  const site = full?.showSite ?? false;
  return (
    <DashTable
      testId={testId}
      minWidth={full ? (site ? 960 : 840) : 680}
      columns={[
        { label: C.order, width: full ? "9%" : "11%" },
        ...(full ? [{ label: T.date, width: "8%" }] : []),
        { label: C.buyer, width: full ? undefined : "18%" },
        { label: C.product, width: full ? undefined : "18%" },
        ...(site ? [{ label: sellMoreCopy.site, width: "13%" }] : []),
        { label: C.quantity, width: "14%", right: true },
        { label: C.goods, width: "9%", right: true },
        { label: C.commission, width: "13%", right: true },
        { label: C.status, width: full ? "14%" : "17%", right: true },
      ]}
    >
      {rows.map((row) => (
        <tr key={row.id} className="hover:bg-[#FAF9F6]">
          <DashCell lead>
            {/* A site admin who doesn't sell has no order pages. */}
            {ws.sells ? (
              <Link href={ws.href(`/orders/${encodeURIComponent(row.id)}`)} className={cn("rounded-[4px] text-sell-more hover:underline", focusRing)}>
                {row.reference}
              </Link>
            ) : (
              <span className="text-sell-more">{row.reference}</span>
            )}
          </DashCell>
          {full ? <DashCell>{dayText(row.createdAt, { zone: full.timezone })}</DashCell> : null}
          <DashCell>{row.buyer}</DashCell>
          <DashCell>{row.title}</DashCell>
          {site ? <DashCell>{row.siteName}</DashCell> : null}
          <DashCell right className="!whitespace-normal">{row.quantity.label}</DashCell>
          <DashCell right>{formatMoneyShort(row.goodsMinor, row.currency)}</DashCell>
          <DashCell right>{row.commissionMinor === null ? "–" : formatMoneyShort(row.commissionMinor, row.currency)}</DashCell>
          <DashCell right>
            <SmPill tone={rowTone(row)}>{row.statusLabel}</SmPill>
          </DashCell>
        </tr>
      ))}
    </DashTable>
  );
}

function NoOrders() {
  const ws = useSellMore();
  const canList = ws.setup?.canSell && !ws.viewOnly;
  return (
    <SmEmpty inPanel title={T.noOrdersTitle} action={canList ? <SmLink href={ws.href("/list")}>List stock</SmLink> : null}>
      {T.noOrdersBody}
    </SmEmpty>
  );
}

/** Always how things stand now. Each row opens the list with only the records that wait. */
function Attention({ rows, siteId }: { rows: ReportOverview["attention"]; siteId: SiteId | undefined }) {
  const ws = useSellMore();
  const line = cn("flex items-center gap-2 border-b py-2 text-[12px] leading-[1.3]", LINE);
  const href = (key: string) => {
    const path = ATTENTION_PATH[key];
    if (!path || (!ws.sells && key !== "FEES_UNPAID")) return null;
    return ws.href(siteId && !ws.siteOnly && path.includes("?") ? `${path}&site=${siteId}` : path);
  };
  return (
    <SmSection title={D08.attention}>
      <ul>
        {rows
          .filter((row) => D08.rows[row.key])
          .map((row) => {
            const link = href(row.key);
            const body = (
              <>
                <span className={cn("min-w-0 flex-1 font-saveful", INK)}>{D08.rows[row.key]}</span>
                <span className={cn("font-saveful-bold", row.count > 0 ? "text-[#9A4A00]" : MUTED)}>{count(row.count)}</span>
                {link ? <DashIcon name="chevronRight" size={13} className={MUTED} /> : null}
              </>
            );
            return (
              <li key={row.key}>
                {link ? (
                  <Link href={link} className={cn(line, focusRing, "hover:bg-[#FAF9F6]")}>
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
