"use client";

/** The seller's steps of an order (M10): confirm, invoice, hand over, and what came back. */
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, Upload } from "lucide-react";
import { INK, MUTED } from "@/components/savers/dashboard/kit";
import { ActionError, ConfirmStep, InfoRows, SmButton, SmDialog, SmField, SmInput, SmLink, SmTextarea } from "@/components/sell-more/kit";
import { DocumentDrop } from "@/components/sell-more/sell/DocumentDrop";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import type { OrderActionProps } from "@/components/sell-more/trade/OrderScreen";
import { useUploads, type Uploads } from "@/components/sell-more/trade/useUploads";
import { useAction } from "@/components/sell-more/useAction";
import { can } from "@/lib/sell-more/actions";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { isStale } from "@/lib/sell-more/errors";
import { formatCount, formatWord, OUTCOME_LABEL, parseCount } from "@/lib/sell-more/format";
import {
  confirmOrder,
  declineOrder,
  markCollected,
  markDelivered,
  markDispatched,
  recordReturns,
  saveInvoice,
} from "@/lib/sellMoreApi";
import type { RecordOutcome, SellMoreOrder } from "@/lib/sellMoreTypes";
import { formatMoney, localDateInZone } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

/** M10, verbatim. */
export const M10 = {
  collected: "Mark as collected",
  invoice: "Upload invoice",
  recall: (batch: string) => `Flag a recall for batch ${batch}`,
};
const T = sellMoreCopy.sales;
type Step = "confirm" | "decline" | "invoice" | "collected" | "dispatched" | "delivered" | "returns";
type DialogProps = OrderActionProps & { onClose: () => void };
type InvoiceDraft = { number: string; terms: string };

export function SellerOrderActions({ order, onDone, reload }: OrderActionProps) {
  const ws = useSellMore();
  const params = useSearchParams();
  const asked = params.get("do");
  const [step, setStep] = useState<Step | null>(() =>
    asked === "confirm" && can(order, "CONFIRM")
      ? "confirm"
      : asked === "invoice" && can(order, "INVOICE")
        ? "invoice"
        : asked === "returns" && can(order, "RETURNS")
          ? "returns"
          : null,
  );
  // Kept here, so closing the dialog loses neither the typed text nor the uploaded file.
  const [invoice, setInvoice] = useState<InvoiceDraft>({ number: order.invoice?.number ?? "", terms: order.invoice?.terms ?? "" });
  const file = useUploads({ purpose: "INVOICE", max: 1 });
  const wide = "h-9 w-full";
  const props: DialogProps = {
    order,
    reload,
    onClose: () => setStep(null),
    onDone: (next, message) => {
      setStep(null);
      onDone(next, message);
    },
  };
  const handover = can(order, "COLLECTED") || can(order, "DISPATCHED") || can(order, "DELIVERED");
  const invoiceFirst = can(order, "INVOICE") && !order.invoice;
  return (
    <>
      {can(order, "CONFIRM") ? (
        <SmButton className={wide} onClick={() => setStep("confirm")}>
          {T.confirm}
        </SmButton>
      ) : null}
      {can(order, "DECLINE") ? (
        <SmButton variant="dangerOutline" className={wide} onClick={() => setStep("decline")}>
          {T.decline}
        </SmButton>
      ) : null}
      {can(order, "COLLECTED") ? (
        <SmButton className={wide} onClick={() => setStep("collected")}>
          {M10.collected}
        </SmButton>
      ) : null}
      {can(order, "DISPATCHED") ? (
        <SmButton className={wide} onClick={() => setStep("dispatched")}>
          {T.dispatch}
        </SmButton>
      ) : null}
      {can(order, "DELIVERED") ? (
        <SmButton variant={can(order, "DISPATCHED") ? "outline" : "primary"} className={wide} onClick={() => setStep("delivered")}>
          {T.delivered}
        </SmButton>
      ) : null}
      {can(order, "RETURNS") ? (
        <SmButton className={wide} onClick={() => setStep("returns")}>
          {T.returns}
        </SmButton>
      ) : null}
      {can(order, "INVOICE") ? (
        <SmButton
          variant={invoiceFirst && !handover ? "primary" : "outline"}
          className={wide}
          icon={<Upload className="h-4 w-4" aria-hidden />}
          onClick={() => setStep("invoice")}
        >
          {order.invoice ? T.invoiceReplace : M10.invoice}
        </SmButton>
      ) : null}
      {order.status === "DELIVERED" ? <p className={cn("text-center font-saveful-semibold text-[12.5px] leading-[1.45]", INK)}>{T.waitingBuyer}</p> : null}
      {order.commission?.text ? <p className={cn("rounded-[9px] bg-[#F7F5F0] px-3 py-2 font-saveful text-[12px] leading-[1.45]", MUTED)}>{order.commission.text}</p> : null}
      {can(order, "RECALL") && order.batchNumber ? <RecallLink order={order} batch={order.batchNumber} href={ws.href} /> : null}

      {step === "confirm" ? <ConfirmDialog {...props} /> : null}
      {step === "decline" ? <DeclineDialog {...props} /> : null}
      {step === "invoice" ? <InvoiceDialog {...props} draft={invoice} setDraft={setInvoice} file={file} /> : null}
      {step === "collected" ? <SimpleStep {...props} step="collected" /> : null}
      {step === "delivered" ? <SimpleStep {...props} step="delivered" /> : null}
      {step === "dispatched" ? <DispatchDialog {...props} /> : null}
      {step === "returns" ? <ReturnsDialog {...props} /> : null}
    </>
  );
}

/** The order knows its product (CONTRACT §G.2); an older server only gives the listing, which the recall page then reads. */
function RecallLink({ order, batch, href }: { order: SellMoreOrder; batch: string; href: (path: string) => string }) {
  const from = order.productId ? `product=${encodeURIComponent(order.productId)}&` : "";
  const listing = !order.productId && order.listingId ? `&listing=${encodeURIComponent(order.listingId)}` : "";
  return (
    <SmLink
      variant="quiet"
      className="h-9 w-full whitespace-normal text-[#B3261E] hover:bg-[#FCE8E6]"
      icon={<AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />}
      href={href(`/recalls/new?${from}batch=${encodeURIComponent(batch)}${listing}`)}
    >
      {M10.recall(batch)}
    </SmLink>
  );
}

const useStale = (reload: OrderActionProps["reload"]) => (e: Parameters<typeof isStale>[0]) => {
  if (isStale(e)) void reload();
};
const text = cn("font-saveful text-[13px] leading-[1.5]", INK);
const about = (order: SellMoreOrder) => `${order.reference} · ${order.title} · ${order.quantity.label}`;

function BackButton({ busy, onClose }: { busy: boolean; onClose: () => void }) {
  return (
    <SmButton variant="secondary" disabled={busy} onClick={onClose}>
      {sellMoreCopy.back}
    </SmButton>
  );
}

function ConfirmDialog({ order, onDone, reload, onClose }: DialogProps) {
  const [day, setDay] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useAction();
  const onError = useStale(reload);
  const today = localDateInZone(new Date(), order.siteTimezone);
  const dayError = day ? (day < today ? T.dayPast : null) : from || to ? T.dayForTime : null;
  const timeError = (from || to) && !(from && to && from < to) ? T.timeWrong : null;
  const send = () => {
    setTried(true);
    if (dayError || timeError) return;
    const body = { version: order.version, ...(day ? { agreedFor: day } : {}), ...(from && to ? { agreedFrom: from, agreedTo: to } : {}) };
    void run("confirm", body, (key) => confirmOrder(order.id, body, key), { onDone: (next) => onDone(next, T.confirmed), onError });
  };
  return (
    <SmDialog
      title={T.confirmTitle}
      subtitle={about(order)}
      busy={busy !== null}
      onClose={onClose}
      footer={
        <>
          <BackButton busy={busy !== null} onClose={onClose} />
          <SmButton busy={busy !== null} disabled={!can(order, "CONFIRM")} onClick={send}>
            {T.confirm}
          </SmButton>
        </>
      }
    >
      <p className={text}>{T.confirmBody}</p>
      <InfoRows
        rows={[
          { label: sellMoreCopy.order.goods, value: formatMoney(order.money.goodsMinor, order.money.currency) },
          order.deliveryText ? { label: sellMoreCopy.order.delivery, value: order.deliveryText } : null,
          order.note ? { label: sellMoreCopy.order.buyerNote, value: order.note } : null,
        ]}
      />
      <SmField
        label={`${order.deliveryMethod === "BUYER_COLLECTS" ? T.dayCollect : T.dayDeliver} ${sellMoreCopy.optional}`}
        hint={T.dayHint}
        error={tried ? dayError : null}
      >
        {(control) => <SmInput {...control} type="date" min={today} value={day} onChange={(event) => setDay(event.target.value)} />}
      </SmField>
      <div className="grid grid-cols-2 gap-3">
        <SmField label={T.timeFrom} error={tried ? timeError : null}>
          {(control) => <SmInput {...control} type="time" value={from} onChange={(event) => setFrom(event.target.value)} />}
        </SmField>
        <SmField label={T.timeTo}>{(control) => <SmInput {...control} type="time" value={to} onChange={(event) => setTo(event.target.value)} />}</SmField>
      </div>
      <ActionError error={error} />
    </SmDialog>
  );
}

function DeclineDialog({ order, onDone, reload, onClose }: DialogProps) {
  const [reason, setReason] = useState("");
  const { run, busy, error } = useAction();
  const onError = useStale(reload);
  const send = () => {
    const body = { version: order.version, ...(reason.trim() ? { reason: reason.trim() } : {}) };
    void run("decline", body, (key) => declineOrder(order.id, body, key), { onDone: (next) => onDone(next, T.declined), onError });
  };
  return (
    <SmDialog
      title={T.declineTitle}
      subtitle={about(order)}
      busy={busy !== null}
      onClose={onClose}
      footer={
        <>
          <BackButton busy={busy !== null} onClose={onClose} />
          <SmButton variant="danger" busy={busy !== null} disabled={!can(order, "DECLINE")} onClick={send}>
            {T.decline}
          </SmButton>
        </>
      }
    >
      <p className={text}>{T.declineBody}</p>
      <SmField label={`${T.declineReason} ${sellMoreCopy.optional}`}>
        {(control) => <SmTextarea {...control} rows={2} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />}
      </SmField>
      <ActionError error={error} />
    </SmDialog>
  );
}

function InvoiceDialog({
  order,
  onDone,
  reload,
  onClose,
  draft,
  setDraft,
  file,
}: DialogProps & { draft: InvoiceDraft; setDraft: (draft: InvoiceDraft) => void; file: Uploads }) {
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useAction();
  const onError = useStale(reload);
  // Changing only the number or terms keeps the file that is already there.
  const documentId = file.ids[0] ?? order.invoice?.documentId ?? null;
  const number = draft.number.trim();
  const terms = draft.terms.trim();
  const send = () => {
    setTried(true);
    if (!number || !terms || !documentId || file.uploading) return;
    const body = { version: order.version, number, terms, documentId };
    void run("invoice", body, () => saveInvoice(order.id, body), {
      onDone: (next) => {
        file.items.forEach((item) => file.remove(item.key));
        onDone(next, T.invoiceDone);
      },
      onError,
    });
  };
  const current = order.invoice?.documentId && file.items.length === 0 ? order.invoice.documentId : null;
  return (
    <SmDialog
      title={order.invoice ? T.invoiceReplace : T.invoiceTitle}
      subtitle={about(order)}
      busy={busy !== null}
      onClose={onClose}
      footer={
        <>
          <BackButton busy={busy !== null} onClose={onClose} />
          <SmButton busy={busy !== null} disabled={!can(order, "INVOICE")} onClick={send}>
            {T.invoiceSave}
          </SmButton>
        </>
      }
    >
      <p className={text}>{T.invoiceBody}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <SmField label={T.invoiceNumber} required error={tried && !number ? sellMoreCopy.required : null}>
          {(control) => <SmInput {...control} maxLength={60} value={draft.number} onChange={(event) => setDraft({ ...draft, number: event.target.value })} />}
        </SmField>
        <SmField label={T.invoiceTerms} required hint={T.invoiceTermsHint} error={tried && !terms ? sellMoreCopy.required : null}>
          {(control) => <SmInput {...control} maxLength={100} value={draft.terms} onChange={(event) => setDraft({ ...draft, terms: event.target.value })} />}
        </SmField>
      </div>
      <div className="flex flex-col gap-1.5">
        <p className={cn("font-saveful-semibold text-[12.5px]", INK)}>
          {T.invoiceFile}
          <span aria-hidden>*</span>
        </p>
        <DocumentDrop
          single
          uploads={file}
          documents={current ? [{ id: current, kind: "INVOICE", label: order.invoice?.number || sellMoreCopy.order.invoice, available: true }] : []}
        />
        {tried && (file.uploading || !documentId) ? (
          <p role="alert" className="font-saveful text-[11.5px] text-[#B3261E]">
            {file.uploading ? sellMoreCopy.documents.wait : T.invoiceFileNeeded}
          </p>
        ) : null}
      </div>
      <ActionError error={error} />
    </SmDialog>
  );
}

function SimpleStep({ order, onDone, reload, onClose, step }: DialogProps & { step: "collected" | "delivered" }) {
  const { run, busy, error } = useAction();
  const onError = useStale(reload);
  const collected = step === "collected";
  const send = () => {
    const body = { version: order.version };
    void run(step, body, (key) => (collected ? markCollected : markDelivered)(order.id, body, key), {
      onDone: (next) => onDone(next, collected ? T.collectedDone : T.deliveredDone),
      onError,
    });
  };
  return (
    <ConfirmStep
      title={collected ? T.collectedTitle : T.deliveredTitle}
      confirmLabel={collected ? M10.collected : T.delivered}
      busy={busy !== null}
      error={error}
      canConfirm={can(order, collected ? "COLLECTED" : "DELIVERED")}
      onConfirm={send}
      onClose={onClose}
    >
      <p className="font-saveful-semibold">{about(order)}</p>
      <p className="mt-1">{collected ? T.collectedBody : T.deliveredBody}</p>
    </ConfirmStep>
  );
}

function DispatchDialog({ order, onDone, reload, onClose }: DialogProps) {
  const [carrier, setCarrier] = useState(order.carrier ?? "");
  const [tracking, setTracking] = useState(order.tracking ?? "");
  const { run, busy, error } = useAction();
  const onError = useStale(reload);
  const send = () => {
    const body = {
      version: order.version,
      ...(carrier.trim() ? { carrier: carrier.trim() } : {}),
      ...(tracking.trim() ? { tracking: tracking.trim() } : {}),
    };
    void run("dispatched", body, (key) => markDispatched(order.id, body, key), { onDone: (next) => onDone(next, T.dispatchDone), onError });
  };
  return (
    <SmDialog
      title={T.dispatchTitle}
      subtitle={about(order)}
      busy={busy !== null}
      onClose={onClose}
      footer={
        <>
          <BackButton busy={busy !== null} onClose={onClose} />
          <SmButton busy={busy !== null} disabled={!can(order, "DISPATCHED")} onClick={send}>
            {T.dispatch}
          </SmButton>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <SmField label={`${T.carrier} ${sellMoreCopy.optional}`}>
          {(control) => <SmInput {...control} maxLength={100} value={carrier} onChange={(event) => setCarrier(event.target.value)} />}
        </SmField>
        <SmField label={`${T.tracking} ${sellMoreCopy.optional}`}>
          {(control) => <SmInput {...control} maxLength={100} value={tracking} onChange={(event) => setTracking(event.target.value)} />}
        </SmField>
      </div>
      <ActionError error={error} />
    </SmDialog>
  );
}

const OUTCOMES: RecordOutcome[] = ["ANIMAL_FEED", "COMPOST", "LANDFILL", "OTHER"];

/** Everything that wasn't accepted is either back with the seller or gone somewhere; the numbers must add up. */
function ReturnsDialog({ order, onDone, reload, onClose }: DialogProps) {
  const total = order.delivery?.notAcceptedUnits ?? 0;
  const { units, cartons } = order.quantity;
  // Counted in cartons when they come out whole, else in single products.
  const perCarton = cartons && cartons > 0 && units % cartons === 0 ? units / cartons : null;
  const each = perCarton && total % perCarton === 0 ? perCarton : 1;
  const word = each > 1 ? "CARTON" : "UNIT";
  const count = total / each;
  const [returned, setReturned] = useState("");
  const [gone, setGone] = useState<Record<RecordOutcome, string>>({ ANIMAL_FEED: "", COMPOST: "", LANDFILL: "", OTHER: "" });
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useAction();
  const onError = useStale(reload);
  const back = parseCount(returned) ?? 0;
  const entries = OUTCOMES.map((reason) => ({ reason, amount: parseCount(gone[reason]) ?? 0 })).filter((item) => item.amount > 0);
  const left = count - back - entries.reduce((sum, item) => sum + item.amount, 0);
  const send = () => {
    setTried(true);
    if (left !== 0 || count === 0) return;
    const body = {
      version: order.version,
      returnedUnits: back * each,
      notReturned: entries.map(({ reason, amount }) => ({ reason, units: amount * each })),
    };
    void run("returns", body, (key) => recordReturns(order.id, body, key), { onDone: (next) => onDone(next, T.returnsDone), onError });
  };
  const digits = (value: string) => value.replace(/\D/g, "").slice(0, 9);
  const label = order.delivery?.notAccepted?.label ?? formatCount(word, count);
  return (
    <SmDialog
      title={T.returnsTitle}
      subtitle={about(order)}
      busy={busy !== null}
      onClose={onClose}
      footer={
        <>
          <BackButton busy={busy !== null} onClose={onClose} />
          <SmButton busy={busy !== null} disabled={!can(order, "RETURNS")} onClick={send}>
            {T.returnsSave}
          </SmButton>
        </>
      }
    >
      <p className={text}>{T.returnsBody(label)}</p>
      <SmField label={`${T.returned} (${formatWord(word, 2)})`}>
        {(control) => <SmInput {...control} inputMode="numeric" placeholder="0" value={returned} onChange={(event) => setReturned(digits(event.target.value))} />}
      </SmField>
      <fieldset className="min-w-0">
        <legend className={cn("mb-1.5 font-saveful-semibold text-[12.5px]", INK)}>{`${T.notReturned} (${formatWord(word, 2)})`}</legend>
        <div className="grid grid-cols-2 gap-3">
          {OUTCOMES.map((reason) => (
            <SmField key={reason} label={OUTCOME_LABEL[reason]}>
              {(control) => (
                <SmInput {...control} inputMode="numeric" placeholder="0" value={gone[reason]} onChange={(event) => setGone({ ...gone, [reason]: digits(event.target.value) })} />
              )}
            </SmField>
          ))}
        </div>
      </fieldset>
      {left !== 0 ? (
        <p role={tried ? "alert" : "status"} className={cn("font-saveful-semibold text-[12.5px]", tried || left < 0 ? "text-[#B3261E]" : "text-[#9A4A00]")}>
          {left > 0 ? T.returnsLeft(formatCount(word, left)) : T.returnsOver(formatCount(word, -left))}
        </p>
      ) : null}
      <ActionError error={error} />
    </SmDialog>
  );
}
