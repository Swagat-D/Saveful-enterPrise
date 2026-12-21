"use client";

/**
 * D02 Sales & payouts (PF1): totals strip, donation banner, payments table (TablePager, URL page/pageSize, row →
 * breakdown) and monthly statements (CONTRACT B.11, CSV per row). Every amount is an API value.
 */
import { useCallback, useState } from "react";
import { Modal } from "@/components/consolidated/Modal";
import { TablePager } from "@/components/admin/AdminChrome";
import { SaversLoading, SaversNotice, SaversSection, StatusPill, type ChipTone } from "@/components/savers/ui";
import {
  CsvButton,
  DashboardError,
  EmptyState,
  KpiCard,
  minusMoney,
  useDashboardData,
} from "@/components/savers/dashboard/shared";
import { getPayments, listStatements, statementExportPath } from "@/lib/saversApi";
import type { ActivationMarket, PaymentRow, PaymentStatus, PaymentsQuery, SaversStatement } from "@/lib/saversTypes";
import type { DashboardFilters, DashboardPageSize } from "@/lib/savers/dashboard";
import { DASHBOARD_COPY } from "@/lib/savers/dashboardCopy";
import { saversCopy } from "@/lib/savers/copy";
import { formatInZone, formatMoney, formatMoneyShort, percent } from "@/lib/saversFormat";

const STATUS_TONE: Record<PaymentStatus, ChipTone> = {
  PROCESSING: "verify",
  PAID: "done",
  REFUNDED: "danger",
  PARTIALLY_REFUNDED: "danger",
  FAILED: "danger",
  ADJUSTED: "todo",
};

const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "Australia/Melbourne";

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
  if (payments.loading || !payments.data) return <SaversLoading rows={5} />;

  const p = payments.data;
  const t = p.totals;
  const zone = browserZone();
  const commissionPct = market ? percent(market.commissionBps / 100) : null;
  const recipient = p.donationRecipientName ?? market?.donationRecipientName ?? null;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5" data-testid="payments-totals">
        <KpiCard label={copy.grossSales} value={formatMoneyShort(t.grossMinor, currency)} />
        <KpiCard label={copy.processingFees} value={minusMoney(t.feesMinor, currency, formatMoneyShort)} />
        <KpiCard
          label={commissionPct ? copy.commission(commissionPct) : copy.columns.commission}
          value={minusMoney(t.commissionMinor, currency, formatMoneyShort)}
        />
        <KpiCard label={copy.refunds} value={minusMoney(t.refundsMinor, currency, formatMoneyShort)} />
        <KpiCard label={copy.netEarnings} value={formatMoneyShort(p.netEarningsMinor, currency)} />
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1.6fr_1fr]">
        {p.donatedBySavefulMinor > 0 && recipient && market ? (
          <SaversNotice
            tone="success"
            title={copy.donationLabel}
            body={copy.donation(
              formatMoneyShort(p.donatedBySavefulMinor, currency),
              recipient,
              percent(market.donationShareBps / 100),
            )}
          />
        ) : (
          <span className="hidden lg:block" />
        )}
        <SaversNotice tone="info" title={copy.payouts} body={copy.payoutsText} />
      </div>

      <SaversSection title={copy.table} action={<span className="font-saveful text-xs text-[#6B6A65]">{copy.tableHint}</span>} flush>
        {p.rows.length === 0 ? (
          <div className="px-5">
            <EmptyState>{saversCopy.insights.noRows}</EmptyState>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left font-saveful text-sm">
              <thead>
                <tr className="text-[11px] uppercase tracking-[0.1em] text-[#8A877F]">
                  <th className="px-5 py-2 font-saveful-semibold">{copy.columns.date}</th>
                  <th className="px-3 py-2 font-saveful-semibold">{copy.columns.site}</th>
                  <th className="px-3 py-2 font-saveful-semibold">{copy.columns.order}</th>
                  <th className="px-3 py-2 font-saveful-semibold">{copy.columns.food}</th>
                  <th className="px-3 py-2 text-right font-saveful-semibold">{copy.columns.gross}</th>
                  <th className="px-3 py-2 text-right font-saveful-semibold">{copy.columns.fees}</th>
                  <th className="px-3 py-2 text-right font-saveful-semibold">{copy.columns.commission}</th>
                  <th className="px-3 py-2 text-right font-saveful-semibold">{copy.columns.net}</th>
                  <th className="px-5 py-2 font-saveful-semibold">{copy.columns.status}</th>
                </tr>
              </thead>
              <tbody>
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
                    className="cursor-pointer border-t border-[#F1F0EB] hover:bg-[#FAF9F6] focus:bg-savers-blue-tint focus:outline-none"
                  >
                    <td className="whitespace-nowrap px-5 py-2.5">{formatInZone(row.date, zone, "dateTime")}</td>
                    <td className="px-3 py-2.5">{row.siteName}</td>
                    <td className="whitespace-nowrap px-3 py-2.5">{row.reference}</td>
                    <td className="px-3 py-2.5">{foodText(row)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{formatMoney(row.grossMinor, currency)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{minusMoney(row.feeMinor, currency)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{minusMoney(row.commissionMinor, currency)}</td>
                    <td className="px-3 py-2.5 text-right font-saveful-semibold tabular-nums">{formatMoney(row.netMinor, currency)}</td>
                    <td className="px-5 py-2.5">
                      <StatusPill tone={STATUS_TONE[row.status]}>{copy.status[row.status]}</StatusPill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <TablePager
          page={p.pagination.page}
          pageSize={filters.pageSize}
          total={p.pagination.total}
          noun={copy.noun}
          onPage={(page) => onChange({ page })}
          onPageSize={(pageSize) => onChange({ pageSize: pageSize as DashboardPageSize })}
        />
      </SaversSection>

      <StatementsSection />

      {open ? <PaymentBreakdown row={open} currency={currency} zone={zone} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}

function PaymentBreakdown({
  row,
  currency,
  zone,
  onClose,
}: {
  row: PaymentRow;
  currency: string;
  zone: string;
  onClose: () => void;
}) {
  const copy = DASHBOARD_COPY.payments;
  const lines: { label: string; value: string; strong?: boolean }[] = [
    { label: copy.columns.gross, value: formatMoney(row.grossMinor, currency) },
    { label: copy.processingFees, value: minusMoney(row.feeMinor, currency) },
    { label: copy.columns.commission, value: minusMoney(row.commissionMinor, currency) },
    { label: copy.adjustments, value: minusMoney(row.adjustmentsMinor, currency) },
    { label: copy.columns.net, value: formatMoney(row.netMinor, currency), strong: true },
  ];
  return (
    <Modal visible onClose={onClose} title={copy.breakdownTitle(row.reference)} subtitle={`${row.siteName} · ${formatInZone(row.date, zone, "dateTime")}`}>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <span className="font-saveful text-sm text-[#4F4E4A]">{foodText(row)}</span>
          <StatusPill tone={STATUS_TONE[row.status]}>{copy.status[row.status]}</StatusPill>
        </div>
        <dl className="divide-y divide-[#F1F0EB] rounded-xl border border-[#EFEDE7]">
          {lines.map((line) => (
            <div key={line.label} className="flex items-center justify-between px-4 py-2.5">
              <dt className="font-saveful text-sm text-[#4F4E4A]">{line.label}</dt>
              <dd className={line.strong ? "font-saveful-bold text-sm tabular-nums" : "font-saveful text-sm tabular-nums"}>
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
    <SaversSection title={copy.statements} action={<span className="font-saveful text-xs text-[#6B6A65]">{copy.statementsHint}</span>} flush>
      {statements.error ? (
        <div className="p-5">
          <DashboardError error={statements.error} onRetry={statements.reload} activationHref={null} />
        </div>
      ) : statements.loading || !statements.data ? (
        <div className="p-5" aria-busy="true">
          <span className="block h-16 animate-pulse rounded-lg bg-[#F6F5F1]" />
        </div>
      ) : statements.data.rows.length === 0 ? (
        <div className="px-5">
          <EmptyState>{copy.noStatements}</EmptyState>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left font-saveful text-sm">
            <thead>
              <tr className="text-[11px] uppercase tracking-[0.1em] text-[#8A877F]">
                <th className="px-5 py-2 font-saveful-semibold">{copy.month}</th>
                <th className="px-3 py-2 font-saveful-semibold">{copy.currency}</th>
                <th className="px-3 py-2 text-right font-saveful-semibold">{copy.columns.gross}</th>
                <th className="px-3 py-2 text-right font-saveful-semibold">{copy.columns.fees}</th>
                <th className="px-3 py-2 text-right font-saveful-semibold">{copy.columns.commission}</th>
                <th className="px-3 py-2 text-right font-saveful-semibold">{copy.refunds}</th>
                <th className="px-3 py-2 text-right font-saveful-semibold">{copy.columns.net}</th>
                <th className="px-3 py-2 text-right font-saveful-semibold">{copy.donatedBySaveful}</th>
                <th className="px-5 py-2" aria-label={copy.download} />
              </tr>
            </thead>
            <tbody>
              {statements.data.rows.map((s: SaversStatement) => (
                <tr key={s.id} className="border-t border-[#F1F0EB]">
                  <td className="px-5 py-2.5">{monthLabel(s.period)}</td>
                  <td className="px-3 py-2.5">{s.currency}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{formatMoney(s.grossMinor, s.currency)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{minusMoney(s.feesMinor, s.currency)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{minusMoney(s.commissionMinor, s.currency)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{minusMoney(s.refundsMinor, s.currency)}</td>
                  <td className="px-3 py-2.5 text-right font-saveful-semibold tabular-nums">{formatMoney(s.netMinor, s.currency)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{formatMoney(s.donatedBySavefulMinor, s.currency)}</td>
                  <td className="px-5 py-2 text-right">
                    <CsvButton
                      path={statementExportPath(s.id)}
                      fallbackName={`saveful-savers-statement-${s.period}-${s.currency}.csv`}
                      label={copy.download}
                      variant="ghost"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </SaversSection>
  );
}
