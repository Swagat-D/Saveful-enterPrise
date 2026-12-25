"use client";

/** D08 "Fees & invoices": one month of fees, a failed charge with "Pay now", and every tax invoice. */
import { useEffect, useRef, useState } from "react";
import { Lock } from "lucide-react";
import { DashCell, DashTable, LINE, MUTED } from "@/components/savers/dashboard/kit";
import { ConfirmStep, focusRing, InfoRows, Loaded, Pager, SmButton, SmEmpty, SmLink, SmNotice, SmPill, SmSection, SmSelect, textLink, useDone, type SmTone } from "@/components/sell-more/kit";
import { FeeLines } from "@/components/sell-more/reports/OverviewReport";
import { useListQuery } from "@/components/sell-more/sell/parts";
import { useSellMore, type SellMoreWorkspaceValue } from "@/components/sell-more/SellMoreWorkspace";
import { useAction } from "@/components/sell-more/useAction";
import { useLoad } from "@/components/sell-more/useLoad";
import { browserToday } from "@/lib/savers/dashboard";
import { bpsToPercentText } from "@/lib/savers/modules";
import { can } from "@/lib/sell-more/actions";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { dayText, labelOf } from "@/lib/sell-more/format";
import { isMonth, monthText, recentMonths } from "@/lib/sell-more/reports";
import { getFees, listFeeCharges, payFeesNow } from "@/lib/sellMoreApi";
import type { FeeCharge, SellMoreFees } from "@/lib/sellMoreTypes";
import { formatMoney, formatMoneyShort } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.fees;
/** D08, verbatim. */
const D08 = { title: "Fees & invoices", month: "Fees this month" };

/** Head office and view-only roles see the money Saveful charged; a site admin doesn't (SPEC §2). */
export const seesFees = (ws: Pick<SellMoreWorkspaceValue, "headOffice" | "viewOnly">) => ws.headOffice || ws.viewOnly;

export function FeesReport() {
  const ws = useSellMore();
  if (!seesFees(ws)) {
    return (
      <SmEmpty icon={<Lock className="h-5 w-5" />} title={T.headOfficeTitle}>
        {T.headOfficeBody}
      </SmEmpty>
    );
  }
  return <Fees />;
}

function Fees() {
  const ws = useSellMore();
  const query = useListQuery("/fees");
  const thisMonth = browserToday().slice(0, 7);
  const asked = query.get("month");
  // A month to come has no fees yet.
  const month = isMonth(asked) && asked <= thisMonth ? asked : null;
  // Without a month the server picks this month in the business's own time zone.
  const fees = useLoad(`fees|${month ?? ""}`, () => getFees(month ? { month } : {}), { keepPrevious: true });
  const charges = useLoad(`charges|${query.page}`, () => listFeeCharges({ page: query.page }), { keepPrevious: true });
  const [paying, setPaying] = useState(false);
  const [refused, setRefused] = useState(false);
  const [done, setDone] = useDone(12000);
  const { run, busy, error, clearError } = useAction();

  const pay = () =>
    void run("pay", fees.data?.overdueMinor ?? null, payFeesNow, {
      onDone: (next) => {
        setPaying(false);
        // Refused again: the answer is a success, and the amount is still overdue.
        setRefused(next.overdueMinor > 0);
        if (next.overdueMinor === 0) setDone(T.paidDone);
        void fees.reload();
        void charges.reload();
        void ws.refresh();
      },
    });

  // "Invoices ↠" on the Overview links to #invoices, which is drawn only after loading.
  const invoices = useRef<HTMLDivElement>(null);
  const scrolled = useRef(false);
  const loaded = fees.data !== null && (charges.data !== null || charges.error !== null);
  useEffect(() => {
    if (!loaded || scrolled.current || window.location.hash !== "#invoices") return;
    scrolled.current = true;
    invoices.current?.scrollIntoView?.({ block: "start" });
  }, [loaded]);

  return (
    <div className="flex flex-col gap-2.5">
      {done ? <SmNotice tone="success" title={done} /> : null}
      <Loaded state={fees} rows={4}>
        {(data) => (
          <>
            <Overdue
              fees={data}
              refused={refused}
              onPay={() => {
                clearError();
                setPaying(true);
              }}
            />
            <SmSection
              title={month && month !== data.month ? monthText(month) : data.month === thisMonth ? D08.month : monthText(data.month)}
              action={
                <SmSelect
                  aria-label={T.month}
                  value={month ?? data.month}
                  onChange={(event) => query.set({ month: event.target.value === thisMonth ? null : event.target.value })}
                  className="h-7 w-auto rounded-[7px] text-[11.5px]"
                >
                  {monthOptions(thisMonth, month ?? data.month).map((value) => (
                    <option key={value} value={value}>
                      {monthText(value)}
                    </option>
                  ))}
                </SmSelect>
              }
            >
              <div className={cn("grid gap-x-8 gap-y-4 transition-opacity motion-reduce:transition-none md:grid-cols-2", fees.loading && "opacity-60")}>
                <FeeLines fees={data} rate={flatRate(ws.setup?.fees?.commission)} />
                <div className="flex flex-col gap-2">
                  <InfoRows rows={[typeof data.salesMinor === "number" && { label: T.sales, value: formatMoneyShort(data.salesMinor, data.currency) }]} />
                  {data.invoicedMonthly ? <p className={cn("font-saveful text-[12px] leading-[1.45]", MUTED)}>{T.invoiced}</p> : null}
                  {!data.card && !data.invoicedMonthly ? <p className="font-saveful text-[12px] leading-[1.45] text-[#9A4A00]">{T.noCard}</p> : null}
                  {can(data, "SAVE_CARD") ? (
                    <SmLink small variant="outline" href={ws.href("/setup")} className="self-start">
                      {data.card ? T.changeCard : T.openCard}
                    </SmLink>
                  ) : null}
                </div>
              </div>
            </SmSection>
            {paying ? (
              <ConfirmStep title={T.payTitle} confirmLabel={T.payNow} busy={busy !== null} error={error} onConfirm={pay} onClose={() => setPaying(false)}>
                {T.payBody(formatMoney(data.overdueMinor, data.currency), data.card?.last4 ?? null)}
              </ConfirmStep>
            ) : null}
          </>
        )}
      </Loaded>
      <div ref={invoices} id="invoices" className="scroll-mt-24">
        <Loaded state={charges} rows={5}>
          {(data) => (
            <SmSection
              title={T.invoices}
              footer={
                data.pagination.totalPages > 1 ? (
                  <div className={cn("border-t px-3.5 py-2.5", LINE)}>
                    <Pager pagination={data.pagination} onPage={(page) => query.set({ page: page > 1 ? page : null })} />
                  </div>
                ) : null
              }
            >
              {data.rows.length ? (
                <div className={cn("transition-opacity motion-reduce:transition-none", charges.loading && "opacity-60")}>
                  <p className={cn("mb-1.5 px-2 font-saveful text-[11px] leading-[1.4]", MUTED)}>{T.invoicesHint}</p>
                  <ChargesTable rows={data.rows} currency={fees.data?.currency ?? ws.currency} />
                </div>
              ) : (
                <SmEmpty inPanel title={T.emptyTitle}>
                  {T.emptyBody}
                </SmEmpty>
              )}
            </SmSection>
          )}
        </Loaded>
      </div>
    </div>
  );
}

/** The commission is only shown as a percent when it is one flat rate. */
function flatRate(commission: { calc: string; rateBps: number | null } | null | undefined): string | null {
  return commission?.calc === "FLAT" && commission.rateBps !== null ? `${bpsToPercentText(commission.rateBps)}%` : null;
}

function monthOptions(current: string, chosen: string): string[] {
  const months = recentMonths(current);
  return months.includes(chosen) ? months : [...months, chosen].sort().reverse();
}

function Overdue({ fees, refused, onPay }: { fees: SellMoreFees; refused: boolean; onPay: () => void }) {
  if (fees.overdueMinor <= 0) return null;
  return (
    <SmNotice
      tone="danger"
      title={T.overdueTitle(formatMoney(fees.overdueMinor, fees.currency))}
      action={
        can(fees, "PAY_NOW") ? (
          <SmButton variant="danger" onClick={onPay}>
            {T.payNow}
          </SmButton>
        ) : null
      }
    >
      <p>{refused ? T.refused : T.overdueBody}</p>
      {fees.blocked ? <p>{T.blockedBody}</p> : null}
    </SmNotice>
  );
}

export const chargeTone = (status: FeeCharge["status"] | string | undefined): SmTone =>
  status === "PAID" ? "green" : status === "FAILED" ? "red" : status === "RETRYING" ? "orange" : status === "INVOICED" ? "purple" : "grey";

/** Only an https address from the payment provider is ever a link. */
export const invoiceLink = (url: string | null | undefined) => (url && /^https:\/\//i.test(url) ? url : null);

function ChargesTable({ rows, currency }: { rows: FeeCharge[]; currency: string }) {
  return (
    <DashTable
      testId="fee-charges"
      minWidth={760}
      columns={[
        { label: sellMoreCopy.reports.date, width: "9%" },
        { label: T.fee, width: "30%" },
        { label: T.month, width: "14%" },
        { label: T.amount, right: true },
        { label: T.gst, right: true },
        { label: sellMoreCopy.reports.total, right: true },
        { label: T.status, width: "12%", right: true },
        { label: T.invoice, width: "8%", right: true },
      ]}
    >
      {rows.map((row) => {
        const unit = row.currency ?? currency;
        const kind = labelOf(T.kind, row.kind);
        const name = row.description ?? [kind, row.orderReference].filter(Boolean).join(" · ");
        const url = invoiceLink(row.invoiceUrl);
        return (
          <tr key={row.id}>
            <DashCell>{dayText(row.createdAt)}</DashCell>
            <DashCell>{name}</DashCell>
            <DashCell>{monthText(row.month)}</DashCell>
            <DashCell right>{formatMoney(row.amountMinor, unit)}</DashCell>
            <DashCell right>{formatMoney(row.taxMinor, unit)}</DashCell>
            <DashCell right bold>
              {formatMoney(row.totalMinor, unit)}
            </DashCell>
            <DashCell right className="whitespace-normal">
              <SmPill tone={chargeTone(row.status)}>{labelOf(T.state, row.status)}</SmPill>
              {row.status === "RETRYING" && row.nextTryAt ? <span className={cn("mt-0.5 block text-[10.5px]", MUTED)}>{T.nextTry(dayText(row.nextTryAt))}</span> : null}
            </DashCell>
            <DashCell right>
              {url ? (
                <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`${T.openInvoiceOf(name)} ${sellMoreCopy.newTab}`} className={cn(textLink, focusRing)}>
                  {T.openInvoice}
                </a>
              ) : (
                "–"
              )}
            </DashCell>
          </tr>
        );
      })}
    </DashTable>
  );
}
