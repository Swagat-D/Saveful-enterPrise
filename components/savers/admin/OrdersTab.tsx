"use client";

/**
 * PF4 Orders: search by reference → detail with timeline, refunds and outbox delivery state; cancel, refund (amount,
 * business-caused, reason, Idempotency-Key) and Replay on DEAD outbox events (CONTRACT §E PB2, S6).
 * No consumer id, ref or contact is shown: svforb removes them, and timeline data is filtered again here.
 */
import { useCallback, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { AdminSection } from "@/components/admin/AdminChrome";
import {
  Checkbox,
  Field,
  SaversError,
  SaversLoading,
  SaversNotice,
  inputClass,
  useFlash,
  useLoadEffect,
} from "@/components/savers/ui";
import { ADMIN_COMMON, ADMIN_ORDERS as C } from "@/components/savers/admin/copy";
import {
  AdminTable,
  EmptyRow,
  Pill,
  ReasonDialog,
  Td,
  adminDateTime,
  adminErrorMessage,
  humanise,
  rowButton,
  searchInputClass,
} from "@/components/savers/admin/shared";
import { getSaversError } from "@/lib/savers/errors";
import { parseMoneyInput } from "@/lib/savers/listingForm";
import {
  cancelAdminOrder,
  createIdempotencyKey,
  getAdminOrder,
  listAdminOrders,
  refundAdminOrder,
  replayOutboxEvent,
} from "@/lib/saversApi";
import { formatMoney } from "@/lib/saversFormat";
import type { AdminOrderDetail, AdminOrderRow, AdminOutboxItem, AdminTimelineEvent, OutboxStatus } from "@/lib/saversTypes";

/** Keys that could identify a person: never rendered, whatever svforb sends. */
const PERSONAL_KEY = /name|email|phone|mobile|consumer|purchaser|recipient|collector|address|contact|user/i;

export function safeTimelineData(event: AdminTimelineEvent, currency: string): string {
  if (!event.data) return "";
  return Object.entries(event.data)
    .filter(([key, value]) => !PERSONAL_KEY.test(key) && value !== null && typeof value !== "object")
    .map(([key, value]) => {
      const text =
        typeof value === "number" && key.endsWith("Minor") ? formatMoney(value, currency) : String(value);
      return `${key}: ${text}`;
    })
    .join(" · ");
}

function outboxTone(status: OutboxStatus) {
  if (status === "DELIVERED") return "done" as const;
  if (status === "DEAD") return "danger" as const;
  if (status === "FAILED") return "verify" as const;
  return "todo" as const;
}

export function OrdersTab() {
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<AdminOrderRow[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!q) return;
    setError(null);
    setRows(null);
    try {
      const result = await listAdminOrders({ q, pageSize: 25 });
      setRows(result.rows);
      if (result.rows.length === 1) setOpenId(result.rows[0].orderId);
    } catch (err) {
      setError(err);
    }
  }, [q]);
  useLoadEffect(load);

  if (openId) {
    return <OrderDetail orderId={openId} onBack={() => setOpenId(null)} />;
  }

  return (
    <div className="space-y-3">
      <form
        className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          setQ(search.trim());
        }}
      >
        <label className="block">
          <span className="mb-1.5 block font-saveful text-[11px] uppercase tracking-[0.12em] text-gray-500">{C.searchLabel}</span>
          <input
            type="search"
            className={searchInputClass}
            placeholder={C.searchPlaceholder}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <button type="submit" className={rowButton()} disabled={!search.trim()}>
          {ADMIN_COMMON.search}
        </button>
      </form>
      {error ? (
        <SaversError message={adminErrorMessage(error)} onRetry={load} />
      ) : (
        <AdminSection title={C.section}>
          <AdminTable
            label={C.section}
            head={[C.colReference, C.colBusiness, C.colSite, C.colStatus, C.colGross, C.colRefunded, C.colCreated, ""]}
          >
            {!q ? (
              <EmptyRow span={8}>{C.searchPrompt}</EmptyRow>
            ) : !rows ? (
              <EmptyRow span={8}>…</EmptyRow>
            ) : rows.length === 0 ? (
              <EmptyRow span={8}>{C.noResults}</EmptyRow>
            ) : (
              rows.map((row) => (
                <tr key={row.orderId}>
                  <Td strong>
                    {row.reference}
                    <span className="block font-saveful text-[11px] text-gray-500">{row.shortRef}</span>
                  </Td>
                  <Td>{row.organisationName}</Td>
                  <Td>{row.siteName}</Td>
                  <Td>{humanise(row.status)}</Td>
                  <Td>{formatMoney(row.grossMinor, row.currency)}</Td>
                  <Td>{formatMoney(row.refundedMinor, row.currency)}</Td>
                  <Td>{adminDateTime(row.createdAt)}</Td>
                  <Td>
                    <button type="button" className={rowButton()} onClick={() => setOpenId(row.orderId)}>
                      {C.open}
                    </button>
                  </Td>
                </tr>
              ))
            )}
          </AdminTable>
        </AdminSection>
      )}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="font-saveful text-xs text-gray-500">{label}</dt>
      <dd className="font-saveful-semibold text-sm text-gray-900">{value}</dd>
    </div>
  );
}

export function OrderDetail({ orderId, onBack }: { orderId: string; onBack?: () => void }) {
  const [order, setOrder] = useState<AdminOrderDetail | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [dialog, setDialog] = useState<"cancel" | "refund" | AdminOutboxItem | null>(null);
  const [flash, setFlash] = useFlash();
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setOrder(await getAdminOrder(orderId));
    } catch (err) {
      setError(err);
    }
  }, [orderId]);
  useLoadEffect(load);

  const done = (next: AdminOrderDetail, message: string) => {
    setOrder(next);
    setDialog(null);
    setNotice(null);
    setFlash(message);
  };

  const back = onBack ? (
    <button type="button" onClick={onBack} className="inline-flex items-center gap-1 font-saveful text-sm text-gray-600 hover:text-gray-900">
      <ChevronLeft className="h-4 w-4" aria-hidden />
      {C.back}
    </button>
  ) : null;

  if (error) {
    return (
      <div className="space-y-3">
        {back}
        <SaversError message={adminErrorMessage(error)} onRetry={load} />
      </div>
    );
  }
  if (!order) {
    return (
      <div className="space-y-3">
        {back}
        <SaversLoading rows={4} />
      </div>
    );
  }

  const money = (minor: number) => formatMoney(minor, order.currency);

  return (
    <div className="space-y-3">
      {back}
      {flash ? <SaversNotice tone="success" title={flash} /> : null}
      {notice ? <SaversNotice tone="warning" title={notice} /> : null}
      <AdminSection
        title={C.detail(order.reference)}
        action={
          <div className="flex gap-2">
            <button type="button" className={rowButton()} onClick={() => setDialog("refund")}>
              {C.refund}
            </button>
            <button type="button" className={rowButton(true)} onClick={() => setDialog("cancel")}>
              {C.cancel}
            </button>
          </div>
        }
      >
        <dl className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-4">
          <Fact label={C.colStatus} value={humanise(order.status)} />
          <Fact label={C.colBusiness} value={order.organisationName} />
          <Fact label={C.colSite} value={order.siteName} />
          <Fact label={C.fulfilment} value={humanise(order.fulfilmentType)} />
          <Fact label={C.paid} value={money(order.grossMinor)} />
          <Fact label={C.refunded} value={money(order.refundedMinor)} />
          <Fact label={C.refundState} value={humanise(order.refundState)} />
          <Fact label={C.payoutState} value={humanise(order.payoutState)} />
          <Fact label={C.issueState} value={humanise(order.issueState)} />
          <Fact label={C.window} value={`${adminDateTime(order.collectionStart)} – ${adminDateTime(order.collectionEnd)}`} />
          <Fact label={C.createdAt} value={adminDateTime(order.createdAt)} />
          {order.cancelledAt ? <Fact label={C.cancelledAt} value={adminDateTime(order.cancelledAt)} /> : null}
          {order.collectedAt ? <Fact label={C.collectedAt} value={adminDateTime(order.collectedAt)} /> : null}
          {order.noShowAt ? <Fact label={C.noShowAt} value={adminDateTime(order.noShowAt)} /> : null}
        </dl>
      </AdminSection>

      <AdminSection title={C.lines}>
        <AdminTable label={C.lines} head={[C.colItem, C.colKind, C.colQty, C.colUnit, C.colRef]}>
          {order.lines.map((line, index) => (
            <tr key={`${line.name}-${index}`}>
              <Td strong>{line.name}</Td>
              <Td>{humanise(line.kind)}</Td>
              <Td>{line.quantity}</Td>
              <Td>{money(line.unitPriceMinor)}</Td>
              <Td>{line.referencePriceMinor === null ? "–" : money(line.referencePriceMinor)}</Td>
            </tr>
          ))}
        </AdminTable>
      </AdminSection>

      <AdminSection title={C.refunds}>
        <AdminTable label={C.refunds} head={[C.colAmount, C.colStatus, C.colReason, C.colBusinessCaused, C.colWhen]}>
          {order.refunds.length === 0 ? (
            <EmptyRow span={5}>{C.noRefunds}</EmptyRow>
          ) : (
            order.refunds.map((refund) => (
              <tr key={refund.id}>
                <Td strong>{money(refund.amountMinor)}</Td>
                <Td>{humanise(refund.status)}</Td>
                <Td>{humanise(refund.reason)}</Td>
                <Td>{refund.businessCaused ? ADMIN_COMMON.yes : ADMIN_COMMON.no}</Td>
                <Td>{adminDateTime(refund.createdAt)}</Td>
              </tr>
            ))
          )}
        </AdminTable>
      </AdminSection>

      <AdminSection title={C.timeline}>
        <AdminTable label={C.timeline} head={[C.colWhen, C.colEvent, C.colActor, C.colDetails]}>
          {order.timeline.map((event, index) => (
            <tr key={`${event.type}-${event.at}-${index}`}>
              <Td>{adminDateTime(event.at)}</Td>
              <Td strong>{humanise(event.type)}</Td>
              <Td>{humanise(event.actorType)}</Td>
              <Td className="break-words">{safeTimelineData(event, order.currency) || "–"}</Td>
            </tr>
          ))}
        </AdminTable>
      </AdminSection>

      <AdminSection title={C.outbox}>
        <AdminTable label={C.outbox} head={[C.colEventId, C.colType, C.colStatus, C.colAttempts, C.colLastError, ""]}>
          {order.outbox.length === 0 ? (
            <EmptyRow span={6}>{C.noOutbox}</EmptyRow>
          ) : (
            order.outbox.map((item) => (
              <tr key={item.id}>
                <Td className="font-mono text-[11px]">{item.id}</Td>
                <Td>{item.type}</Td>
                <Td>
                  <Pill tone={outboxTone(item.status)}>{C.outboxStatus[item.status] ?? item.status}</Pill>
                </Td>
                <Td>{item.attempts}</Td>
                <Td className="break-words">{item.lastError ?? "–"}</Td>
                <Td>
                  {item.status === "DEAD" ? (
                    <button type="button" className={rowButton()} onClick={() => setDialog(item)}>
                      {C.replay}
                    </button>
                  ) : null}
                </Td>
              </tr>
            ))
          )}
        </AdminTable>
      </AdminSection>

      {dialog === "cancel" ? (
        <CancelDialog order={order} onClose={() => setDialog(null)} onDone={(next) => done(next, C.cancelled)} />
      ) : null}
      {dialog === "refund" ? (
        <RefundDialog order={order} onClose={() => setDialog(null)} onDone={(next) => done(next, C.refundRequested)} />
      ) : null}
      {dialog && typeof dialog === "object" ? (
        <ReplayDialog
          item={dialog}
          onClose={() => setDialog(null)}
          onDone={(item) => {
            setOrder((prev) =>
              prev ? { ...prev, outbox: prev.outbox.map((row) => (row.id === item.id ? item : row)) } : prev,
            );
            setDialog(null);
            setFlash(C.replayed);
          }}
          onStale={() => {
            setDialog(null);
            setNotice(C.replayStale);
            void load();
          }}
        />
      ) : null}
    </div>
  );
}

function CancelDialog({
  order,
  onClose,
  onDone,
}: {
  order: AdminOrderDetail;
  onClose: () => void;
  onDone: (order: AdminOrderDetail) => void;
}) {
  const [reason, setReason] = useState("");
  const [businessCaused, setBusinessCaused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      onDone(await cancelAdminOrder(order.orderId, { reason: reason.trim(), businessCaused }));
    } catch (err) {
      setError(adminErrorMessage(err, C.cancelConflict));
      setBusy(false);
    }
  };

  return (
    <ReasonDialog
      title={C.cancelTitle}
      body={C.cancelBody}
      submitLabel={C.cancel}
      danger
      reason={reason}
      onReason={setReason}
      busy={busy}
      error={error}
      onSubmit={submit}
      onClose={onClose}
    >
      <Checkbox
        checked={businessCaused}
        onChange={setBusinessCaused}
        label={ADMIN_COMMON.businessCaused}
        hint={ADMIN_COMMON.businessCausedHint}
      />
    </ReasonDialog>
  );
}

function RefundDialog({
  order,
  onClose,
  onDone,
}: {
  order: AdminOrderDetail;
  onClose: () => void;
  onDone: (order: AdminOrderDetail) => void;
}) {
  const [amount, setAmount] = useState("");
  const [businessCaused, setBusinessCaused] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One key for this refund; a retry of the same submit reuses it.
  const [key] = useState(createIdempotencyKey);
  const amountMinor = parseMoneyInput(amount);
  const amountOk = amountMinor !== null && amountMinor > 0;

  const submit = async () => {
    if (!amountOk) return;
    setBusy(true);
    setError(null);
    try {
      onDone(await refundAdminOrder(order.orderId, { amountMinor, businessCaused, reason: reason.trim() }, key));
    } catch (err) {
      setError(adminErrorMessage(err));
      setBusy(false);
    }
  };

  return (
    <ReasonDialog
      title={C.refundTitle}
      submitLabel={C.refund}
      reason={reason}
      onReason={setReason}
      canSubmit={amountOk}
      busy={busy}
      error={error}
      onSubmit={submit}
      onClose={onClose}
    >
      <Field
        label={C.refundAmount}
        htmlFor="admin-refund-amount"
        hint={C.refundAmountHint(formatMoney(order.grossMinor, order.currency), formatMoney(order.refundedMinor, order.currency))}
        error={amount && !amountOk ? C.refundAmountInvalid : null}
      >
        <input
          id="admin-refund-amount"
          inputMode="decimal"
          className={inputClass}
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
        />
      </Field>
      <Checkbox
        checked={businessCaused}
        onChange={setBusinessCaused}
        label={ADMIN_COMMON.businessCaused}
        hint={ADMIN_COMMON.businessCausedHint}
      />
    </ReasonDialog>
  );
}

function ReplayDialog({
  item,
  onClose,
  onDone,
  onStale,
}: {
  item: AdminOutboxItem;
  onClose: () => void;
  onDone: (item: AdminOutboxItem) => void;
  onStale: () => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      onDone(await replayOutboxEvent(item.id, { reason: reason.trim() }));
    } catch (err) {
      const e = getSaversError(err);
      // S6: 404 unknown / 409 not DEAD → refresh the timeline.
      if (!e.code && (e.status === 404 || e.status === 409)) {
        onStale();
        return;
      }
      setError(adminErrorMessage(err));
      setBusy(false);
    }
  };

  return (
    <ReasonDialog
      title={C.replayTitle}
      body={
        <>
          {C.replayBody}
          <span className="mt-1 block font-mono text-xs text-gray-500">{item.type}</span>
        </>
      }
      submitLabel={C.replay}
      reason={reason}
      onReason={setReason}
      busy={busy}
      error={error}
      onSubmit={submit}
      onClose={onClose}
    />
  );
}

