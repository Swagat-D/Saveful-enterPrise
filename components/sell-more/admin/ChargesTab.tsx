"use client";

/** What Saveful charged: failed charges to retry, waive or credit. Each asks for a reason and then once more. */
import { useState } from "react";
import Link from "next/link";
import { CreditCard } from "lucide-react";
import { DashCell, DashTable, INK, MUTED } from "@/components/savers/dashboard/kit";
import { AdminPage, DecisionDialog, ListTools, toolSelect, useAdminQuery } from "@/components/sell-more/admin/adminKit";
import {
  focusRing,
  Loaded,
  MoneyInput,
  Pager,
  RadioChips,
  SmButton,
  SmEmpty,
  SmField,
  SmNotice,
  SmPill,
  SmSection,
  SmSelect,
  textLink,
  useDone,
} from "@/components/sell-more/kit";
import { chargeTone, invoiceLink } from "@/components/sell-more/reports/FeesReport";
import { SearchField } from "@/components/sell-more/sell/parts";
import { useLoad } from "@/components/sell-more/useLoad";
import { parseMoneyInput } from "@/lib/savers/listingForm";
import { can } from "@/lib/sell-more/actions";
import { adminHref } from "@/lib/sell-more/admin";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { dayText, labelOf } from "@/lib/sell-more/format";
import { decideSellMoreCharge, listSellMoreCharges, type ChargeDecision } from "@/lib/sellMoreApi";
import type { AdminCharge } from "@/lib/sellMoreTypes";
import { formatMoney } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.admin.charges;
const F = sellMoreCopy.fees;
const chargeName = (charge: AdminCharge) => charge.description || labelOf(F.kind, charge.kind);

export function ChargesTab() {
  const query = useAdminQuery("charges");
  const { q, page } = query;
  const asked = query.get("status") ?? "";
  const status = asked in F.state ? asked : "";
  const state = useLoad(`admin-charges|${status}|${q}|${page}`, () => listSellMoreCharges({ page, ...(q ? { q } : {}), ...(status ? { status } : {}) }), {
    keepPrevious: true,
  });
  const [done, setDone] = useDone(9000);
  return (
    <AdminPage section="charges" title={T.title} subtitle={T.hint} crumbs={[{ label: T.title }]}>
      <ListTools>
        <SearchField className="basis-[240px]" value={q} label={T.search} onSearch={(next) => query.set({ q: next })} />
        <SmSelect aria-label={T.statusLabel} value={status} onChange={(event) => query.set({ status: event.target.value })} className={toolSelect}>
          <option value="">{T.allStatuses}</option>
          {Object.entries(F.state).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </SmSelect>
      </ListTools>
      <ChargeNotice message={done} />
      <Loaded state={state} rows={6}>
        {(data) =>
          data.rows.length === 0 ? (
            <SmEmpty
              icon={<CreditCard className="h-5 w-5" />}
              title={status === "FAILED" && !q ? T.emptyFailed : T.emptyTitle}
              action={
                status === "FAILED" && !q ? (
                  <SmButton variant="outline" onClick={() => query.set({ status: "RETRYING" })}>
                    {F.state.RETRYING}
                  </SmButton>
                ) : null
              }
            >
              {status === "FAILED" && !q ? T.emptyFailedBody : T.emptyBody}
            </SmEmpty>
          ) : (
            <div className={cn("flex flex-col gap-3 transition-opacity motion-reduce:transition-none", state.loading && "opacity-60")}>
              <SmSection title={T.title}>
                <AdminChargesTable
                  rows={data.rows}
                  onDone={(message) => {
                    setDone(message);
                    void state.reload();
                  }}
                  reload={() => void state.reload()}
                />
              </SmSection>
              <Pager pagination={data.pagination} onPage={(next) => query.set({ page: next })} />
            </div>
          )
        }
      </Loaded>
    </AdminPage>
  );
}

/** What the last decision led to. A card that was refused again is not good news. */
export function ChargeNotice({ message }: { message: string | null }) {
  if (!message) return null;
  return <SmNotice tone={message === T.retryFailed ? "danger" : message === T.retryWaits ? "info" : "success"} title={message} />;
}

/** Also on the admin order page, without the business column. */
export function AdminChargesTable({
  rows,
  oneOrder = false,
  onDone,
  reload,
}: {
  rows: AdminCharge[];
  oneOrder?: boolean;
  onDone: (message: string) => void;
  reload: () => void;
}) {
  const [target, setTarget] = useState<{ charge: AdminCharge; decision: ChargeDecision } | null>(null);
  const word: Record<ChargeDecision, string> = { retry: T.retry, waive: T.waive, credit: T.credit };
  return (
    <>
      <DashTable
        testId="admin-charges"
        minWidth={oneOrder ? 700 : 900}
        columns={[
          { label: T.date, width: "8%" },
          ...(oneOrder ? [] : [{ label: T.business, width: "17%" }]),
          { label: T.fee, width: oneOrder ? "34%" : "28%" },
          { label: T.amount, width: "10%", right: true },
          { label: T.total, width: "11%", right: true },
          { label: T.statusLabel, width: "14%" },
          { label: T.actions, width: "12%", right: true, hideLabel: true },
        ]}
      >
        {rows.map((row) => {
          const name = chargeName(row);
          const url = invoiceLink(row.invoiceUrl);
          return (
            <tr key={row.id} className="align-top hover:bg-[#FAF9F6]">
              <DashCell>{dayText(row.createdAt)}</DashCell>
              {oneOrder ? null : (
                <DashCell lead>
                  <Link href={adminHref("businesses", { business: row.organisationId })} title={row.businessName} className={cn("rounded-[4px] hover:underline", focusRing)}>
                    {row.businessName}
                  </Link>
                </DashCell>
              )}
              <DashCell className="whitespace-normal">
                <span className="block leading-[1.35]">{name}</span>
                {!oneOrder && row.orderId && row.orderReference ? (
                  <Link href={adminHref("orders", { order: row.orderId })} className={cn(textLink, "block text-[11px]")}>
                    {row.orderReference}
                  </Link>
                ) : null}
              </DashCell>
              <DashCell right>{formatMoney(row.amountMinor, row.currency)}</DashCell>
              <DashCell right bold>
                {url ? (
                  <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`${F.openInvoiceOf(name)} ${sellMoreCopy.newTab}`} className={cn("rounded-[4px] text-sell-more hover:underline", focusRing)}>
                    {formatMoney(row.totalMinor, row.currency)}
                  </a>
                ) : (
                  formatMoney(row.totalMinor, row.currency)
                )}
              </DashCell>
              <DashCell className="whitespace-normal">
                <SmPill tone={chargeTone(row.status)}>{labelOf(F.state, row.status)}</SmPill>
                <span className={cn("mt-0.5 block break-words text-[10.5px] leading-[1.35]", MUTED)}>
                  {[
                    (row.status === "RETRYING" || row.status === "FAILED") && row.attempts > 0 ? T.attempts(row.attempts) : null,
                    row.status === "RETRYING" && row.nextTryAt ? F.nextTry(dayText(row.nextTryAt)) : null,
                    row.creditedMinor > 0 ? T.credited(formatMoney(row.creditedMinor, row.currency)) : null,
                    row.status === "RETRYING" || row.status === "FAILED" ? row.failureReason : null,
                    row.note,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </DashCell>
              <DashCell right className="whitespace-normal">
                <span className="inline-flex flex-wrap justify-end gap-1.5">
                  {(["retry", "waive", "credit"] as const).map((decision) =>
                    can(row, decision === "retry" ? "RETRY" : decision === "waive" ? "WAIVE" : "CREDIT") ? (
                      <SmButton
                        key={decision}
                        small
                        variant={decision === "retry" ? "outline" : "secondary"}
                        className="h-7 px-2 text-[11.5px]"
                        aria-label={T.ofCharge(word[decision], row.businessName, name)}
                        onClick={() => setTarget({ charge: row, decision })}
                      >
                        {word[decision]}
                      </SmButton>
                    ) : null,
                  )}
                </span>
              </DashCell>
            </tr>
          );
        })}
      </DashTable>
      {target ? (
        <ChargeDialog
          key={`${target.charge.id}-${target.decision}`}
          {...target}
          onDone={(message) => {
            setTarget(null);
            onDone(message);
          }}
          reload={reload}
          onClose={() => setTarget(null)}
        />
      ) : null}
    </>
  );
}

function ChargeDialog({
  charge,
  decision,
  onDone,
  reload,
  onClose,
}: {
  charge: AdminCharge;
  decision: ChargeDecision;
  onDone: (message: string) => void;
  reload: () => void;
  onClose: () => void;
}) {
  const [how, setHow] = useState<"ALL" | "SOME">("ALL");
  const [amount, setAmount] = useState("");
  const [tried, setTried] = useState(false);
  const { businessName: name, currency } = charge;
  const total = formatMoney(charge.totalMinor, currency);
  const amountMinor = decision === "credit" && how === "SOME" ? parseMoneyInput(amount) : null;
  // The server has the last word (it refuses more than what is left); this only says so before sending.
  const wrong =
    decision !== "credit" || how === "ALL"
      ? null
      : amountMinor === null || amountMinor <= 0
        ? T.creditInvalid
        : amountMinor + charge.creditedMinor > charge.amountMinor
          ? T.creditTooMuch
          : null;
  const text = {
    retry: { title: T.retryTitle, body: T.retryBody, label: T.retry, tone: "primary" as const, sure: T.retrySure(total, name) },
    waive: { title: T.waiveTitle, body: T.waiveBody, label: T.waive, tone: "danger" as const, sure: T.waiveSure(total, name) },
    credit: {
      title: T.creditTitle,
      body: T.creditBody,
      label: T.credit,
      tone: "danger" as const,
      sure: amountMinor === null ? T.creditSureAll(name) : T.creditSure(formatMoney(amountMinor, currency), name),
    },
  }[decision];
  const message = (next: AdminCharge) => {
    if (decision === "waive") return T.waived;
    if (decision === "credit") return T.creditDone;
    return next.status === "PAID" ? T.retried : next.status === "RETRYING" || next.status === "FAILED" ? T.retryFailed : T.retryWaits;
  };
  return (
    <DecisionDialog
      title={text.title}
      label={text.label}
      tone={text.tone}
      sure={text.sure}
      ready={wrong === null}
      onBlocked={() => setTried(true)}
      body={{ id: charge.id, amountMinor }}
      send={(reason, key) => decideSellMoreCharge(charge.id, decision, { reason, ...(amountMinor === null ? {} : { amountMinor }) }, key)}
      onDone={(next) => onDone(message(next))}
      onStale={reload}
      onClose={onClose}
    >
      <p className={cn("font-saveful-semibold", INK)}>{`${chargeName(charge)} · ${name} · ${total}`}</p>
      <p>{text.body}</p>
      {decision === "credit" ? (
        <>
          <RadioChips
            label={T.creditHow}
            options={[
              { key: "ALL", label: T.creditAll },
              { key: "SOME", label: T.creditSome },
            ]}
            value={how}
            onChange={setHow}
          />
          {how === "SOME" ? (
            <SmField
              label={T.creditAmount}
              error={tried ? wrong : null}
              hint={T.creditLimit(formatMoney(charge.amountMinor, currency), charge.creditedMinor > 0 ? formatMoney(charge.creditedMinor, currency) : null)}
            >
              {(control) => <MoneyInput {...control} currency={currency} value={amount} onChange={(event) => setAmount(event.target.value)} />}
            </SmField>
          ) : null}
        </>
      ) : null}
    </DecisionDialog>
  );
}
