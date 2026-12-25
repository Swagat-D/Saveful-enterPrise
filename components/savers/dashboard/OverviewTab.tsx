"use client";

/**
 * D01 Overview (PF1). Figures from PB1/S12: overview (+prior for the delta), outcomes, top sellers and needs
 * attention; from SG1: the Collected card, sales by week and sell-through by category. A server from before SG1 has
 * no weekly or per-category route (404), so those two panels then show sales activity (by day) and types (bags vs
 * items), and the Collected card is left out.
 */
import { useCallback } from "react";
import Link from "next/link";
import {
  getInsightsCategories,
  getInsightsOutcomes,
  getInsightsOverview,
  getInsightsTypes,
  getInsightsWeeks,
  getNeedsAttention,
  getSalesActivity,
} from "@/lib/saversApi";
import type {
  InsightsCategories,
  InsightsNeedsAttention,
  InsightsQuery,
  InsightsTypes,
  InsightsWeeks,
  SalesActivity,
  SaversTaxonomy,
} from "@/lib/saversTypes";
import { chartMoney } from "@/lib/savers/dashboard";
import { DASHBOARD_COPY } from "@/lib/savers/dashboardCopy";
import { getSaversError } from "@/lib/savers/errors";
import { categoryLabel } from "@/lib/savers/taxonomy";
import { formatLocalDate, formatMoneyShort, percent } from "@/lib/saversFormat";
import { SaversLoading } from "@/components/savers/ui";
import { ColumnChart, DashIcon, DashSection, INK, LINE, MUTED, SectionLink, card } from "@/components/savers/dashboard/kit";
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
  signedMoney,
  useDashboardData,
  type BarColour,
} from "@/components/savers/dashboard/shared";
import { TopSellersSection } from "@/components/savers/dashboard/TopSellers";
import { saversCopy } from "@/lib/savers/copy";
import { cn } from "@/lib/utils";

/** Rows on the Overview, beside the five Needs attention rows; "View" opens the full list. */
const TOP_SELLERS_SHOWN = 5;

const WEEKDAY_LABEL: Record<string, string> = {
  MON: "Mon",
  TUE: "Tue",
  WED: "Wed",
  THU: "Thu",
  FRI: "Fri",
  SAT: "Sat",
  SUN: "Sun",
};

/** Up to this many weeks the chart writes whole amounts ("$2,080"), as D01 does; more columns get "$2.1k". */
const WHOLE_AMOUNT_WEEKS = 6;

type SalesPanel = { by: "WEEK"; rows: InsightsWeeks["rows"] } | { by: "DAY"; activity: SalesActivity };
type SellThroughPanel = { by: "CATEGORY"; rows: InsightsCategories["rows"] } | { by: "TYPE"; types: InsightsTypes };

/** The SG1 route, or what the panel showed before it where the server doesn't have the route yet. */
async function newerOr<T, F>(newer: () => Promise<T>, older: () => Promise<F>): Promise<T | F> {
  try {
    return await newer();
  } catch (err) {
    if (getSaversError(err).kind !== "unavailable") throw err;
    return older();
  }
}

const loadSales = (query: InsightsQuery) =>
  newerOr<SalesPanel, SalesPanel>(
    async () => ({ by: "WEEK", rows: (await getInsightsWeeks(query)).rows }),
    async () => ({ by: "DAY", activity: await getSalesActivity({ ...query, view: "DAY" }) }),
  );

const loadSellThrough = (query: InsightsQuery) =>
  newerOr<SellThroughPanel, SellThroughPanel>(
    async () => ({ by: "CATEGORY", rows: (await getInsightsCategories(query)).rows }),
    async () => ({ by: "TYPE", types: await getInsightsTypes(query) }),
  );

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
  taxonomy,
  links,
}: {
  query: InsightsQuery;
  queryKey: string;
  currency: string;
  days: number;
  /** Category names; until it has loaded, the API's keys are shown. */
  taxonomy: SaversTaxonomy | null;
  links: OverviewLinks;
}) {
  const copy = DASHBOARD_COPY.overview;
  const overview = useDashboardData(
    queryKey,
    useCallback(() => getInsightsOverview({ ...query, prior: true }), [query]),
  );
  const outcomes = useDashboardData(queryKey, useCallback(() => getInsightsOutcomes(query), [query]));
  const sales = useDashboardData(queryKey, useCallback(() => loadSales(query), [query]));
  const sellThrough = useDashboardData(queryKey, useCallback(() => loadSellThrough(query), [query]));
  // Needs attention is "as of now": the period is ignored by svforb, the other filters apply.
  const attention = useDashboardData(queryKey, useCallback(() => getNeedsAttention(query), [query]));

  if (overview.error) {
    return <DashboardError error={overview.error} onRetry={overview.reload} activationHref={links.activation} />;
  }
  if (overview.loading || !overview.data) return <SaversLoading rows={4} className={card} />;

  const o = overview.data;
  const delta = o.prior ? o.salesMinor - o.prior.salesMinor : null;

  return (
    <div className="flex flex-col gap-3">
      <div className={kpiGrid}>
        <KpiCard
          icon="tag"
          label={copy.grossSales}
          value={formatMoneyShort(o.salesMinor, currency)}
          sub={delta === null ? undefined : copy.delta(signedMoney(delta, currency, formatMoneyShort), days, delta >= 0)}
          subTone={delta === null ? "muted" : delta >= 0 ? "up" : "down"}
        />
        <KpiCard
          icon="card"
          tone="green"
          label={copy.netEarnings}
          value={formatMoneyShort(o.netEarningsMinor, currency)}
          sub={copy.netEarningsSub}
        />
        <KpiCard
          icon="bag"
          label={copy.unitsSold}
          value={count(o.soldUnits)}
          sub={copy.unitsSoldSub(percent(o.sellThroughPct), count(o.listedUnits))}
        />
        {o.collectedPct == null ? null : (
          <KpiCard
            icon="check"
            tone="green"
            label={copy.collected}
            // 0% with nobody missing = no order has been due yet, not a bad result.
            value={o.collectedPct === 0 && !o.noShowOrders ? "—" : percent(o.collectedPct)}
            sub={copy.collectedSub(o.noShowOrders ?? 0, count(o.noShowOrders ?? 0), count(o.cancelledOrders ?? 0))}
          />
        )}
        <KpiCard icon="users" label={copy.uniqueBuyers} value={count(o.uniqueBuyers)} sub={copy.repeatSub(percent(o.repeatPct))} />
        <KpiCard
          icon="heart"
          tone="green"
          label={copy.foodSaved}
          value={outcomes.data ? kg(outcomes.data.soldToCustomersKg) : "—"}
          sub={copy.donatedAfter(kg(o.donatedKg))}
          subTone="up"
        />
      </div>

      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2 xl:grid-cols-3">
        <DashSection
          className="lg:col-span-2 xl:col-span-1"
          title={sales.data?.by === "DAY" ? copy.soldByDay : copy.salesByWeek}
          action={<SectionLink href={links.tab("listing-sales")}>{copy.insightsLink}</SectionLink>}
        >
          <Panel state={sales}>
            {(data) =>
              data.by === "WEEK" ? (
                <SalesByWeek rows={data.rows} currency={currency} />
              ) : data.activity.listed === 0 ? (
                <EmptyState>{saversCopy.insights.noBest}</EmptyState>
              ) : (
                <ColumnChart
                  testId="sold-by-day-chart"
                  label={copy.soldByDay}
                  height={143}
                  barHeight={105}
                  highlight="last"
                  columns={data.activity.rows.map((row) => ({
                    key: row.key,
                    label: WEEKDAY_LABEL[row.key] ?? row.key,
                    text: count(row.sold),
                    value: row.sold,
                  }))}
                />
              )
            }
          </Panel>
        </DashSection>

        <DashSection title={copy.foodByOutcome}>
          <Panel state={outcomes}>
            {(data) => {
              const rows: { label: string; value: number; colour: BarColour }[] = [
                { label: copy.outcomes.soldToCustomers, value: data.soldToCustomersKg, colour: "ribbon" },
                { label: copy.outcomes.soldToBusinesses, value: data.soldToBusinessesKg, colour: "violet" },
                { label: copy.outcomes.donated, value: data.donatedKg, colour: "green" },
                { label: copy.outcomes.recorded, value: data.mfcRecordedKg, colour: "purple" },
              ];
              const max = Math.max(...rows.map((r) => r.value), 0);
              return (
                <BarList>
                  {rows.map((row) => (
                    <BarRow
                      key={row.label}
                      label={row.label}
                      value={kg(row.value)}
                      share={max ? row.value / max : 0}
                      colour={row.colour}
                    />
                  ))}
                </BarList>
              );
            }}
          </Panel>
        </DashSection>

        <DashSection title={sellThrough.data?.by === "TYPE" ? copy.sellThroughByType : copy.sellThroughByCategory}>
          <Panel state={sellThrough}>
            {(data) => {
              const bars =
                data.by === "CATEGORY"
                  ? data.rows.map((row) => ({ key: row.categoryKey, label: categoryLabel(row.categoryKey, taxonomy), pct: row.soldPct }))
                  : [
                      { key: "BAG", label: copy.bags, pct: data.types.bags.soldPct },
                      { key: "ITEM", label: copy.items, pct: data.types.items.soldPct },
                    ];
              return bars.length === 0 ? (
                <EmptyState>{saversCopy.insights.noBest}</EmptyState>
              ) : (
                <BarList>
                  {bars.map((bar) => (
                    <BarRow key={bar.key} size="compact" label={bar.label} value={percent(bar.pct)} share={bar.pct / 100} />
                  ))}
                </BarList>
              );
            }}
          </Panel>
        </DashSection>
      </div>

      <div className="grid grid-cols-1 gap-2.5 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <TopSellersSection
          query={query}
          queryKey={queryKey}
          currency={currency}
          limit={TOP_SELLERS_SHOWN}
          viewHref={links.tab("listing-sales")}
        />
        <DashSection
          title={copy.needsAttention}
          marker="green"
          action={links.workflow ? <SectionLink href={links.workflow("/collections")}>{copy.view}</SectionLink> : undefined}
        >
          <Panel state={attention}>{(data) => <NeedsAttentionList data={data} links={links} />}</Panel>
        </DashSection>
      </div>
    </div>
  );
}

/** D01 "Sales by week": one column per week with its Monday, the latest one dark. */
function SalesByWeek({ rows, currency }: { rows: InsightsWeeks["rows"]; currency: string }) {
  const copy = DASHBOARD_COPY.overview;
  if (rows.every((row) => row.listed === 0 && row.sold === 0)) return <EmptyState>{saversCopy.insights.noBest}</EmptyState>;
  const largest = Math.max(...rows.map((row) => row.salesMinor), 0);
  return (
    <ColumnChart
      testId="sales-by-week-chart"
      label={copy.salesByWeek}
      height={143}
      barHeight={105}
      highlight="last"
      columns={rows.map((row) => {
        const amount = formatMoneyShort(row.salesMinor, currency);
        return {
          key: row.week,
          label: formatLocalDate(row.week, false),
          text: rows.length > WHOLE_AMOUNT_WEEKS ? chartMoney(row.salesMinor, currency, largest) : amount,
          value: row.salesMinor,
          title: `${formatLocalDate(row.week)}: ${amount}`,
        };
      })}
    />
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
  const rowClass = cn("flex items-center gap-2 border-b py-[7px] text-[12px] leading-[1.3]", LINE);
  return (
    <ul>
      {rows.map((row) => {
        const value = data[row.key];
        const body = (
          <>
            <span className={cn("min-w-0 flex-1 font-saveful", INK)}>{copy[row.key]}</span>
            <span className={cn("font-saveful-bold", value > 0 ? "text-savers-red" : MUTED)}>{count(value)}</span>
            {row.href ? <DashIcon name="chevronRight" size={13} className={MUTED} /> : null}
          </>
        );
        return (
          <li key={row.key}>
            {row.href ? (
              <Link href={row.href} className={cn(rowClass, "hover:bg-[#FAF9F6]")}>
                {body}
              </Link>
            ) : (
              <div className={rowClass}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
