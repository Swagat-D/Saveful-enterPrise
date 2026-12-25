"use client";

/**
 * D02 Sales & payouts (PF1): totals strip, donation banner, payments table (TablePager, URL page/pageSize, row →
 * breakdown) and monthly statements (CONTRACT B.11, CSV per row). Every amount is an API value. Times are the site's
 * and the commission rate the order's own (SG1); a server from before SG1 sends neither, so those fall back to the
 * browser's zone and to no rate.
 */
import { useCallback, useState } from "react";
import { Modal } from "@/components/consolidated/Modal";
import { TablePager } from "@/components/admin/AdminChrome";
import { SaversLoading, type ChipTone } from "@/components/savers/ui";
import {
  DashCell,
  DashIcon,
  DashPill,
  DashSection,
  DashTable,
  GreenCard,
  INK,
  MUTED,
  capsLabel,
  card,
  greenLabel,
  stripAction,
} from "@/components/savers/dashboard/kit";
import {
  CsvButton,
  DashboardError,
  EmptyState,
  Panel,
  minusMoney,
  useDashboardData,
} from "@/components/savers/dashboard/shared";
import { getPayments, listStatements, statementExportPath } from "@/lib/saversApi";
import type { ActivationMarket, PaymentRow, PaymentStatus, PaymentsQuery, SaversStatement } from "@/lib/saversTypes";
import type { DashboardFilters, DashboardPageSize } from "@/lib/savers/dashboard";
import { DASHBOARD_COPY } from "@/lib/savers/dashboardCopy";
import { saversCopy } from "@/lib/savers/copy";
import { formatInZone, formatMoney, formatMoneyShort, percent } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

const STATUS_TONE: Record<PaymentStatus, ChipTone> = {
  PROCESSING: "verify",
  PAID: "done",
  REFUNDED: "danger",
  PARTIALLY_REFUNDED: "danger",
  FAILED: "danger",
  ADJUSTED: "todo",
};

const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "Australia/Melbourne";

const zoneOf = (row: PaymentRow) => row.siteTimezone || browserZone();

/**
 * The rate for the totals strip ("Saveful commission 20%"), in basis points: the one every payment was charged at. Null
 * when the payments don't share one, or when some are on another page and this page doesn't match the market's rate:
 * no rate is better than a wrong one. Without rates on the rows it is the market's, as before.
 */
export function commissionRate(rows: PaymentRow[], total: number, marketBps: number | null): number | null {
  const rates = new Set(rows.flatMap((row) => (row.commissionBps == null ? [] : [row.commissionBps])));
  if (rates.size === 0) return marketBps;
  const [rate] = rates;
  if (rates.size > 1) return null;
  return total <= rows.length || rate === marketBps ? rate : null;
}

/** "3 Dec 5:42pm", as D02 writes it (the shared formatter puts a space before am/pm). */
export const paymentDate = (iso: string, zone: string) => formatInZone(iso, zone, "dateTime").replace(/ (am|pm)$/, "$1");

/** "Bakery Saver Bag ×2, Lunch Saver Bag" */
export const foodText = (row: PaymentRow) =>
  row.lines.map((line) => (line.quantity > 1 ? `${line.name} ×${line.quantity}` : line.name)).join(", ");

export function PaymentsTab({
  query,
  queryKey,
  filters,
  onChange,
  currency,
  market,
  activationHref,
}: {
  query: PaymentsQuery;
  queryKey: string;
  filters: DashboardFilters;
  onChange: (patch: Partial<DashboardFilters>) => void;
  currency: string;
  market: ActivationMarket | null;
  activationHref: string | null;
}) {
  const copy = DASHBOARD_COPY.payments;
  const payments = useDashboardData(
    queryKey,
    useCallback(() => getPayments({ ...query, prior: true }), [query]),
  );
  const [open, setOpen] = useState<PaymentRow | null>(null);

  if (payments.error) {
    return <DashboardError error={payments.error} onRetry={payments.reload} activationHref={activationHref} />;
  }
  if (payments.loading || !payments.data) return <SaversLoading rows={5} className={card} />;

  const p = payments.data;
  const t = p.totals;
  const rate = commissionRate(p.rows, p.pagination.total, market?.commissionBps ?? null);
  const totals = [
    { label: copy.grossSales, value: formatMoneyShort(t.grossMinor, currency) },
    { label: copy.processingFees, value: minusMoney(t.feesMinor, currency, formatMoneyShort) },
    {
      label: rate === null ? copy.columns.commission : copy.commission(percent(rate / 100)),
      value: minusMoney(t.commissionMinor, currency, formatMoneyShort),
    },
    { label: copy.refunds, value: minusMoney(t.refundsMinor, currency, formatMoneyShort) },
    { label: copy.netEarnings, value: formatMoneyShort(p.netEarningsMinor, currency), green: true },
  ];
  const recipient = p.donationRecipientName ?? market?.donationRecipientName ?? null;

  return (
    <div className="flex flex-col gap-3">
      <dl
        data-testid="payments-totals"
        className={cn(card, "grid grid-cols-[repeat(auto-fit,minmax(min(100%,130px),1fr))] gap-x-2.5 gap-y-3 px-4 py-[13px]")}
      >
        {totals.map((total) => (
          <div key={total.label} className="flex min-w-0 flex-col justify-between gap-1">
            <dt className={cn(capsLabel, MUTED)}>{total.label}</dt>
            <dd
              className={cn("font-saveful-bold text-[20px] leading-[1.3]", total.green ? "text-saveful-green" : INK)}
            >
              {total.value}
            </dd>
          </div>
        ))}
      </dl>

      <GreenCard className="flex flex-col gap-3.5 px-[18px] py-3.5 lg:flex-row lg:items-center">
        {p.donatedBySavefulMinor > 0 && recipient && market ? (
          <div className="flex min-w-0 flex-1 items-center gap-3.5" data-testid="donation-banner">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-white/15">
              <DashIcon name="heart" size={15} />
            </span>
            <div className="flex min-w-0 flex-col gap-[3px]">
              <p className={greenLabel}>{copy.donationLabel}</p>
              <p className="font-saveful text-[13px] leading-[1.3]">
                {copy.donation(
                  formatMoneyShort(p.donatedBySavefulMinor, currency),
                  recipient,
                  percent(market.donationShareBps / 100),
                )}
              </p>
            </div>
          </div>
        ) : null}
        <div className="flex shrink-0 flex-col gap-[3px] lg:w-[230px]">
          <p className={greenLabel}>{copy.payouts}</p>
          <p className="font-saveful text-[12px] leading-[1.3]">{copy.payoutsText}</p>
        </div>
      </GreenCard>

      <DashSection
        title={copy.table}
        action={<span className={stripAction}>{copy.tableHint}</span>}
        footer={
          <TablePager
            page={p.pagination.page}
            pageSize={filters.pageSize}
            total={p.pagination.total}
            noun={copy.noun}
            onPage={(page) => onChange({ page })}
            onPageSize={(pageSize) => onChange({ pageSize: pageSize as DashboardPageSize })}
          />
        }
      >
        {p.rows.length === 0 ? (
          <EmptyState>{saversCopy.insights.noRows}</EmptyState>
        ) : (
          <DashTable
            minWidth={960}
            columns={[
              { label: copy.columns.date, width: "12%" },
              { label: copy.columns.site, width: "12%" },
              { label: copy.columns.order, width: "9%" },
              { label: copy.columns.food, width: "19%" },
              { label: copy.columns.gross, width: "8%", right: true },
              { label: copy.columns.fees, width: "8%", right: true },
              { label: copy.columns.commission, width: "11%", right: true },
              { label: copy.columns.net, width: "9%", right: true },
              { label: copy.columns.status, width: "12%", right: true },
            ]}
          >
            {p.rows.map((row) => (
              <tr
                key={row.orderId}
                tabIndex={0}
                onClick={() => setOpen(row)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setOpen(row);
                  }
                }}
                className="cursor-pointer hover:bg-[#FAF9F6] focus:bg-savers-blue-tint focus:outline-none"
              >
                <DashCell lead>{paymentDate(row.date, zoneOf(row))}</DashCell>
                <DashCell>{row.siteName}</DashCell>
                <DashCell className="text-saveful-green">{row.reference}</DashCell>
                <DashCell>{foodText(row)}</DashCell>
                <DashCell right>{formatMoney(row.grossMinor, currency)}</DashCell>
                <DashCell right>{minusMoney(row.feeMinor, currency)}</DashCell>
                <DashCell right>{minusMoney(row.commissionMinor, currency)}</DashCell>
                <DashCell right>{formatMoney(row.netMinor, currency)}</DashCell>
                <DashCell right>
                  <DashPill tone={STATUS_TONE[row.status]}>{copy.status[row.status]}</DashPill>
                </DashCell>
              </tr>
            ))}
          </DashTable>
        )}
      </DashSection>

      <StatementsSection />

      {open ? <PaymentBreakdown row={open} currency={currency} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}

function PaymentBreakdown({
  row,
  currency,
  onClose,
}: {
  row: PaymentRow;
  currency: string;
  onClose: () => void;
}) {
  const copy = DASHBOARD_COPY.payments;
  const lines: { label: string; value: string; strong?: boolean }[] = [
    { label: copy.columns.gross, value: formatMoney(row.grossMinor, currency) },
    { label: copy.processingFees, value: minusMoney(row.feeMinor, currency) },
    {
      label: row.commissionBps == null ? copy.columns.commission : copy.commission(percent(row.commissionBps / 100)),
      value: minusMoney(row.commissionMinor, currency),
    },
    { label: copy.adjustments, value: minusMoney(row.adjustmentsMinor, currency) },
    { label: copy.columns.net, value: formatMoney(row.netMinor, currency), strong: true },
  ];
  return (
    <Modal visible onClose={onClose} title={copy.breakdownTitle(row.reference)} subtitle={`${row.siteName} · ${paymentDate(row.date, zoneOf(row))}`}>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <span className="font-saveful text-sm text-[#4F4E4A]">{foodText(row)}</span>
          <DashPill tone={STATUS_TONE[row.status]}>{copy.status[row.status]}</DashPill>
        </div>
        <dl className="divide-y divide-[#F1F0EB] rounded-xl border border-[#EFEDE7]">
          {lines.map((line) => (
            <div key={line.label} className="flex items-center justify-between px-4 py-2.5">
              <dt className="font-saveful text-sm text-[#4F4E4A]">{line.label}</dt>
              <dd className={line.strong ? "font-saveful-bold text-sm" : "font-saveful text-sm"}>
                {line.value}
              </dd>
            </div>
          ))}
        </dl>
        <p className="font-saveful text-xs text-[#6B6A65]">
          {copy.payoutRef}: {row.payoutRef ?? copy.noPayoutYet} · {row.shortRef}
        </p>
      </div>
    </Modal>
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-11" → "Nov 2026" */
export const monthLabel = (period: string) => {
  const [y, m] = period.split("-").map(Number);
  return MONTHS[m - 1] ? `${MONTHS[m - 1]} ${y}` : period;
};

function StatementsSection() {
  const copy = DASHBOARD_COPY.payments;
  // Statements are monthly and not narrowed by the dashboard filters: loaded once per visit to the tab.
  const statements = useDashboardData("statements", useCallback(() => listStatements({ page: 1, pageSize: 24 }), []));
  return (
    <DashSection title={copy.statements} action={<span className={cn("font-saveful text-[11px] leading-[1.3]", MUTED)}>{copy.statementsHint}</span>}>
      <Panel state={statements}>
        {(data) =>
          data.rows.length === 0 ? (
            <EmptyState>{copy.noStatements}</EmptyState>
          ) : (
            <DashTable
              minWidth={960}
              columns={[
                { label: copy.month },
                { label: copy.currency, width: "9%" },
                { label: copy.columns.gross, right: true },
                { label: copy.columns.fees, right: true },
                { label: copy.columns.commission, right: true },
                { label: copy.refunds, right: true },
                { label: copy.columns.net, right: true },
                { label: copy.donatedBySaveful, width: "16%", right: true },
                { label: copy.download, width: "12%", right: true, hideLabel: true },
              ]}
            >
              {data.rows.map((s: SaversStatement) => (
                <tr key={s.id}>
                  <DashCell lead>{monthLabel(s.period)}</DashCell>
                  <DashCell>{s.currency}</DashCell>
                  <DashCell right>{formatMoney(s.grossMinor, s.currency)}</DashCell>
                  <DashCell right>{minusMoney(s.feesMinor, s.currency)}</DashCell>
                  <DashCell right>{minusMoney(s.commissionMinor, s.currency)}</DashCell>
                  <DashCell right>{minusMoney(s.refundsMinor, s.currency)}</DashCell>
                  <DashCell right>{formatMoney(s.netMinor, s.currency)}</DashCell>
                  <DashCell right>{formatMoney(s.donatedBySavefulMinor, s.currency)}</DashCell>
                  <DashCell right className="overflow-visible">
                    <CsvButton
                      path={statementExportPath(s.id)}
                      fallbackName={`saveful-savers-statement-${s.period}-${s.currency}.csv`}
                      label={copy.download}
                      variant="link"
                    />
                  </DashCell>
                </tr>
              ))}
            </DashTable>
          )
        }
      </Panel>
    </DashSection>
  );
}
