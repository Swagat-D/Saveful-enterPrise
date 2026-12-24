"use client";

/**
 * B10 Manage listing and B10.1 Close Savers for today in the browser (PF2 task 3; CONTRACT B.3, B.4). Copy from
 * B10-Manage-Listing.html and B10-1-Close-For-Today.html; actions without design use lib/savers/copy.ts. Price and
 * quantity save with the listing `version` (409 SAVERS_VERSION_CONFLICT → reload). No money maths: figures as returned.
 */
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import {
  Ban,
  CalendarX,
  Copy,
  Gift,
  Pause,
  Play,
  Repeat,
  ShieldAlert,
  Utensils,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/consolidated/Modal";
import { ConfirmRepeatListing } from "@/components/savers/ConfirmRepeatListing";
import { LIST_FOOD } from "@/components/savers/ListFoodScreen";
import { useSiteSettings } from "@/components/savers/hooks";
import { SaversNav } from "@/components/savers/SaversNav";
import { useSaversWorkspace } from "@/components/savers/SaversWorkspace";
import {
  ConfirmDialog,
  Field,
  SaversError,
  SaversLoading,
  SaversNotice,
  SaversPage,
  SaversSection,
  StatusPill,
  inputClass,
  useFlash,
  useLoadEffect,
} from "@/components/savers/ui";
import { saversCopy } from "@/lib/savers/copy";
import {
  getSaversError,
  isWriteRefused,
  saversErrorMessage,
} from "@/lib/savers/errors";
import { parseMoneyInput } from "@/lib/savers/listingForm";
import { listingStatusChip } from "@/lib/savers/listingStatus";
import { FOOD_DATE_LABELS } from "@/lib/savers/taxonomy";
import {
  closeToday,
  createIdempotencyKey,
  duplicateListing,
  getClosePreview,
  getListing,
  pauseListing,
  resumeListing,
  updateListing,
  withdrawUnsold,
} from "@/lib/saversApi";
import {
  currencySymbol,
  formatInZone,
  formatLocalDate,
  formatMoney,
  formatWindow,
  percent,
} from "@/lib/saversFormat";
import type {
  ClosePreview,
  CloseTodayReason,
  SaversListing,
  UpdateListingRequest,
} from "@/lib/saversTypes";
import { cn } from "@/lib/utils";

/** Design text (B10). */
export const B10 = {
  title: "Manage Listing",
  kind: { BAG: "Saver Bag", ITEM: "Saver Item" },
  sold: "Sold",
  remaining: "Remaining",
  discount: "Discount",
  update: "Update unsold food",
  saverPrice: "Saver price",
  quantity: "Available quantity",
  paidKeep: "Paid orders keep their original price.",
  save: "Save Changes",
  pause: "Pause listing",
  pauseBody: "Hide from customers. Paid orders stay.",
  withdraw: "Withdraw unsold food",
  withdrawBody: (n: number, unit: string) =>
    `Remove the ${n} remaining ${unit}.`,
  donate: "Donate remaining food",
  donateBody: "List it on Saveful Connect.",
  cantSupply: "Can’t supply today?",
  cantSupplyBody: "Close Savers for today and refund paid orders.",
};

/** Design text (B10.1). */
export const B10_1 = {
  title: "Close Savers for today",
  intro:
    "Use this if you can’t supply food you’ve sold, for example if you’re closing early.",
  orders: (n: number) =>
    `${n} paid orders will be cancelled and fully refunded. Customers are told straight away.`,
  ordersToRefund: "Orders to refund",
  listings: (n: number) => `${n} live listings will be paused`,
  listingsBody: (names: string) =>
    `${names}. Restart them tomorrow from My Listings.`,
  reason: "Reason",
  closingEarly: "Closing early",
  feeNote:
    "When your business cancels, the payment processing fee on each refund is charged to you.",
  close: (n: number) => `Close and refund ${n} orders`,
  keep: "Keep selling",
};

type Busy = "save" | "pause" | "resume" | "withdraw" | "duplicate" | null;

export function ManageListingScreen({ listingId }: { listingId: string }) {
  const ws = useSaversWorkspace();
  const router = useRouter();
  const [listing, setListing] = useState<SaversListing | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [flash, setFlash] = useFlash();
  const [price, setPrice] = useState("");
  const [available, setAvailable] = useState("");
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const { timeZone } = useSiteSettings(listing?.siteId);

  const apply = (next: SaversListing) => {
    setListing(next);
    setPrice((next.saverPriceMinor / 100).toFixed(2));
    setAvailable(String(next.remaining));
  };

  const load = useCallback(async () => {
    setError(null);
    try {
      apply(await getListing(listingId));
    } catch (err) {
      setError(err);
    }
  }, [listingId]);

  useLoadEffect(load);

  const run = async (
    kind: Exclude<Busy, null>,
    action: () => Promise<SaversListing>,
    success?: string,
  ) => {
    if (busy) return;
    setBusy(kind);
    setProblem(null);
    try {
      apply(await action());
      if (success) setFlash(success);
    } catch (err) {
      const e = getSaversError(err);
      if (isWriteRefused(err)) ws.setReadOnly(true);
      if (e.code === "SAVERS_VERSION_CONFLICT") void load();
      setProblem(
        isWriteRefused(err)
          ? saversCopy.activation.readOnly
          : saversErrorMessage(err),
      );
    } finally {
      setBusy(null);
    }
  };

  if (error) {
    return (
      <SaversPage
        title={B10.title}
        back={{ href: ws.href("/listings"), label: saversCopy.header.back }}
      >
        <SaversError
          message={saversErrorMessage(error)}
          onRetry={() => void load()}
        />
      </SaversPage>
    );
  }
  if (!listing) {
    return (
      <SaversPage
        title={B10.title}
        back={{ href: ws.href("/listings"), label: saversCopy.header.back }}
      >
        <SaversLoading rows={4} />
      </SaversPage>
    );
  }

  const l = listing;
  const chip = listingStatusChip(l.derivedStatus);
  const canWrite = !ws.readOnly;
  const editable = ["LIVE", "SCHEDULED", "PAUSED", "SOLD_OUT"].includes(
    l.status,
  );
  // An empty box is not 0: only a typed number changes the quantity.
  const availableUnits = /^\d+$/.test(available) ? Number(available) : null;
  const priceMinor = parseMoneyInput(price);
  const quantityError =
    availableUnits === null ? saversCopy.manage.quantityRequired : null;
  const priceError =
    priceMinor === null || priceMinor <= 0
      ? saversCopy.listing.priceRequired
      : null;
  const delta = availableUnits === null ? 0 : availableUnits - l.remaining;
  const valid = !quantityError && !priceError;
  const changed =
    valid && (priceMinor !== l.saverPriceMinor || delta !== 0);

  const save = () => {
    if (!valid) return;
    const body: UpdateListingRequest = { version: l.version };
    if (priceMinor !== null && priceMinor !== l.saverPriceMinor)
      body.saverPriceMinor = priceMinor;
    // "Available quantity" moves the total by the same number of units (as the business app does).
    if (delta !== 0)
      body.quantityTotal = l.quantityTotal + delta;
    if (Object.keys(body).length === 1) return;
    void run("save", () => updateListing(l.id, body), saversCopy.manage.saved);
  };

  const duplicate = async () => {
    if (busy) return;
    setBusy("duplicate");
    setProblem(null);
    try {
      const draft = await duplicateListing(l.id);
      router.push(ws.href(`/list?draft=${encodeURIComponent(draft.id)}`));
    } catch (err) {
      setProblem(saversErrorMessage(err));
      setBusy(null);
    }
  };

  const pausedNote =
    l.pausedReason === "MODULE_OFF"
      ? saversCopy.manage.pausedByModule
      : l.pausedReason === "ADMIN_SUSPENDED"
        ? saversCopy.manage.pausedBySaveful
        : l.pausedReason === "STORE_CLOSED"
          ? saversCopy.manage.pausedStoreClosed
          : null;

  return (
    <SaversPage
      title={B10.title}
      back={{ href: ws.href("/listings"), label: saversCopy.header.back }}
    >
      <SaversNav />
      {flash ? <SaversNotice tone="success" title={flash} /> : null}
      {problem ? <SaversNotice tone="danger" title={problem} /> : null}
      {pausedNote ? <SaversNotice tone="warning" title={pausedNote} /> : null}

      <SaversSection>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <StatusPill tone={chip.tone}>{chip.label}</StatusPill>
            <h2 className="mt-2 font-saveful-bold text-xl text-[#1A1A1B]">
              {l.name}
            </h2>
            {timeZone ? (
              <p className="font-saveful text-sm text-[#4F4E4A]">
                {formatWindow(l.collectionStart, l.collectionEnd, timeZone)}
              </p>
            ) : null}
            {l.foodDateType !== "NOT_APPLICABLE" && l.foodDate ? (
              <p className="font-saveful text-sm text-[#6B6A65]">
                {FOOD_DATE_LABELS[l.foodDateType]} {formatLocalDate(l.foodDate)}
              </p>
            ) : null}
            <p className="mt-1 font-saveful text-xs text-savers-blue">
              {B10.kind[l.kind]}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-4 text-center">
            <Figure value={String(l.sold)} label={B10.sold} />
            <Figure value={String(l.remaining)} label={B10.remaining} />
            <Figure value={percent(l.savingPct)} label={B10.discount} />
          </div>
        </div>
      </SaversSection>

      {l.awaitingConfirmation ? (
        <ConfirmRepeatListing
          listing={l}
          onChanged={apply}
          onConfirmed={(next) => {
            apply(next);
            const kind = B10.kind[next.kind];
            setFlash(
              next.status === "SCHEDULED"
                ? `${saversCopy.listing.scheduledTitle(kind)}${timeZone ? `. ${saversCopy.listing.scheduledBody(formatInZone(next.availableFrom, timeZone, "dateTime"))}` : ""}`
                : `${LIST_FOOD.b08.title(next.kind)} ${LIST_FOOD.b08.live}`,
            );
          }}
        />
      ) : null}

      {editable ? (
        <SaversSection title={B10.update}>
          <div className="grid gap-4 md:grid-cols-2">
            <Field
              label={B10.saverPrice}
              required
              htmlFor="price"
              error={priceError}
            >
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-saveful text-sm text-[#6B6A65]">
                  {currencySymbol(l.currency)}
                </span>
                <input
                  id="price"
                  className={cn(
                    inputClass,
                    currencySymbol(l.currency).length > 1 ? "pl-12" : "pl-7",
                  )}
                  inputMode="decimal"
                  value={price}
                  disabled={!canWrite}
                  aria-invalid={!!priceError}
                  onChange={(event) => setPrice(event.target.value)}
                />
              </div>
            </Field>
            <Field
              label={B10.quantity}
              htmlFor="available"
              error={quantityError}
            >
              <input
                id="available"
                className={inputClass}
                inputMode="numeric"
                value={available}
                disabled={!canWrite}
                aria-invalid={!!quantityError}
                onChange={(event) =>
                  setAvailable(event.target.value.replace(/\D/g, ""))
                }
              />
            </Field>
          </div>
          <p className="mt-3 font-saveful text-xs text-[#6B6A65]">
            {B10.paidKeep}
          </p>
          {canWrite ? (
            <div className="mt-4 flex justify-end">
              <Button
                type="button"
                className="!bg-savers-blue"
                disabled={!changed || busy !== null}
                onClick={save}
              >
                {B10.save}
              </Button>
            </div>
          ) : null}
        </SaversSection>
      ) : null}

      {canWrite && !l.awaitingConfirmation ? (
        <SaversSection flush>
          <ul className="divide-y divide-[#EFEDE7]">
            {l.status === "PAUSED" ? (
              <ActionRow
                icon={<Play className="h-4 w-4" />}
                title={saversCopy.manage.resume}
                body={saversCopy.manage.resumeBody}
                disabled={busy !== null || l.pausedReason === "ADMIN_SUSPENDED"}
                onClick={() => void run("resume", () => resumeListing(l.id))}
              />
            ) : l.status === "LIVE" ||
              l.status === "SCHEDULED" ||
              l.status === "SOLD_OUT" ? (
              <ActionRow
                icon={<Pause className="h-4 w-4" />}
                title={B10.pause}
                body={B10.pauseBody}
                disabled={busy !== null}
                onClick={() => void run("pause", () => pauseListing(l.id))}
              />
            ) : null}
            {editable && l.remaining > 0 ? (
              <ActionRow
                icon={<Ban className="h-4 w-4" />}
                title={B10.withdraw}
                body={B10.withdrawBody(
                  l.remaining,
                  saversCopy.manage.unit(l.kind, l.remaining),
                )}
                danger
                disabled={busy !== null}
                onClick={() => setConfirmWithdraw(true)}
              />
            ) : null}
            <ActionRow
              icon={<Gift className="h-4 w-4" />}
              title={B10.donate}
              body={B10.donateBody}
              tone="green"
              href={ws.href(`/listings/${encodeURIComponent(l.id)}/remaining`)}
            />
            <ActionRow
              icon={<Utensils className="h-4 w-4" />}
              title={saversCopy.manage.remaining}
              body={saversCopy.manage.remainingBody}
              href={ws.href(`/listings/${encodeURIComponent(l.id)}/remaining`)}
            />
            <ActionRow
              icon={<Copy className="h-4 w-4" />}
              title={saversCopy.manage.duplicate}
              body={saversCopy.manage.duplicateBody}
              disabled={busy !== null}
              onClick={() => void duplicate()}
            />
            <ActionRow
              icon={<Repeat className="h-4 w-4" />}
              title={
                l.recurringRuleId
                  ? saversCopy.recurring.editLink
                  : saversCopy.recurring.link
              }
              body={saversCopy.recurring.intro}
              href={ws.href(
                l.recurringRuleId
                  ? `/recurring/${encodeURIComponent(l.recurringRuleId)}`
                  : `/recurring/new?listing=${encodeURIComponent(l.id)}`,
              )}
            />
            <ActionRow
              icon={<ShieldAlert className="h-4 w-4" />}
              title={saversCopy.manage.recall}
              body={saversCopy.manage.recallBody}
              danger
              href={ws.href(`/recalls?listing=${encodeURIComponent(l.id)}`)}
            />
            <ActionRow
              icon={<CalendarX className="h-4 w-4" />}
              title={B10.cantSupply}
              body={B10.cantSupplyBody}
              danger
              onClick={() => setCloseOpen(true)}
            />
          </ul>
        </SaversSection>
      ) : null}

      <ConfirmDialog
        open={confirmWithdraw}
        title={saversCopy.manage.withdrawTitle}
        body={saversCopy.manage.withdrawBody}
        confirmLabel={saversCopy.manage.withdrawConfirm}
        cancelLabel={saversCopy.manage.cancel}
        danger
        busy={busy === "withdraw"}
        onClose={() => setConfirmWithdraw(false)}
        onConfirm={() => {
          setConfirmWithdraw(false);
          void run("withdraw", () =>
            withdrawUnsold(l.id, createIdempotencyKey()),
          );
        }}
      />
      {closeOpen ? (
        <CloseTodayDialog
          open
          siteId={l.siteId}
          onClose={() => setCloseOpen(false)}
          onDone={() => {
            setCloseOpen(false);
            void load();
          }}
        />
      ) : null}
    </SaversPage>
  );
}

function Figure({ value, label }: { value: string; label: string }) {
  return (
    <div className="min-w-16 rounded-xl bg-savers-blue-tint px-3 py-2">
      <p className="font-saveful-bold text-lg text-savers-blue">{value}</p>
      <p className="font-saveful text-xs text-[#4F4E4A]">{label}</p>
    </div>
  );
}

function ActionRow({
  icon,
  title,
  body,
  onClick,
  href,
  disabled,
  danger,
  tone,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  onClick?: () => void;
  href?: string;
  disabled?: boolean;
  danger?: boolean;
  tone?: "green";
}) {
  const iconTone = danger
    ? "bg-[#FDF0EE] text-savers-red"
    : tone === "green"
      ? "bg-savers-green-tint text-savers-green"
      : "bg-savers-blue-tint text-savers-blue";
  const inner = (
    <>
      <span
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
          iconTone,
        )}
        aria-hidden
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span
          className={cn(
            "block font-saveful-semibold text-sm",
            danger ? "text-savers-red" : "text-[#1A1A1B]",
          )}
        >
          {title}
        </span>
        <span className="block font-saveful text-sm text-[#6B6A65]">
          {body}
        </span>
      </span>
    </>
  );
  const cls =
    "flex w-full items-center gap-3 px-5 py-3.5 transition hover:bg-black/[0.02] disabled:cursor-not-allowed disabled:opacity-50";
  return (
    <li>
      {href ? (
        <a href={href} className={cls}>
          {inner}
        </a>
      ) : (
        <button
          type="button"
          className={cls}
          disabled={disabled}
          onClick={onClick}
        >
          {inner}
        </button>
      )}
    </li>
  );
}

/** B10.1: preview → reason → close (refunds paid orders, pauses live listings). One Idempotency-Key per dialog. */
export function CloseTodayDialog({
  open,
  siteId,
  onClose,
  onDone,
}: {
  open: boolean;
  siteId: number;
  onClose: () => void;
  onDone: () => void;
}) {
  const ws = useSaversWorkspace();
  const [preview, setPreview] = useState<ClosePreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState<CloseTodayReason>("CLOSING_EARLY");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ orders: number; listings: number } | null>(
    null,
  );
  // Mounted only while open: one idempotency key per opening, reused if the same submit is retried.
  const [closeKey] = useState(createIdempotencyKey);
  const key = useRef<string | null>(closeKey);
  const currency = ws.activation?.market.currency ?? "AUD";

  useEffect(() => {
    if (!open) return;
    getClosePreview(siteId)
      .then(setPreview)
      .catch((err) =>
        setError(
          isWriteRefused(err)
            ? saversCopy.closeToday.notAllowed
            : saversErrorMessage(err),
        ),
      );
  }, [open, siteId]);

  const submit = async () => {
    if (busy || !key.current) return;
    setBusy(true);
    setError(null);
    try {
      const result = await closeToday(
        siteId,
        { reason, ...(note.trim() ? { note: note.trim() } : {}) },
        key.current,
      );
      setDone({
        orders: result.refundedOrders,
        listings: result.pausedListings,
      });
    } catch (err) {
      setError(
        isWriteRefused(err)
          ? saversCopy.closeToday.notAllowed
          : saversErrorMessage(err),
      );
    } finally {
      setBusy(false);
    }
  };

  const n = preview?.ordersToRefund.length ?? 0;
  const m = preview?.listingsToPause.length ?? 0;
  const reasons: { key: CloseTodayReason; label: string }[] = [
    { key: "CLOSING_EARLY", label: B10_1.closingEarly },
    ...(["RAN_OUT", "EMERGENCY", "OTHER"] as const).map((k) => ({
      key: k,
      label: saversCopy.closeToday.reasons[k],
    })),
  ];

  return (
    <Modal
      visible={open}
      onClose={busy ? () => undefined : done ? onDone : onClose}
      title={done ? saversCopy.closeToday.doneTitle : B10_1.title}
      subtitle={done ? null : B10_1.intro}
      wide
    >
      {done ? (
        <>
          <p className="font-saveful text-sm text-[#4F4E4A]">
            {saversCopy.closeToday.doneBody(done.orders, done.listings)}
          </p>
          <div className="mt-6 flex justify-end">
            <Button type="button" onClick={onDone}>
              {saversCopy.closeToday.backToSavers}
            </Button>
          </div>
        </>
      ) : error && !preview ? (
        <SaversNotice tone="danger" title={error} />
      ) : !preview ? (
        <SaversLoading rows={3} />
      ) : (
        <div className="flex flex-col gap-4">
          <SaversNotice
            tone="danger"
            title={
              n === 0
                ? saversCopy.closeToday.noOrders
                : n === 1
                  ? saversCopy.closeToday.oneOrder
                  : B10_1.orders(n)
            }
          />
          {n > 0 ? (
            <div>
              <p className="mb-2 font-saveful-semibold text-sm text-[#1A1A1B]">
                {B10_1.ordersToRefund}
              </p>
              <ul className="divide-y divide-[#EFEDE7] rounded-xl border border-[#EFEDE7]">
                {preview.ordersToRefund.map((order) => (
                  <li
                    key={order.orderId}
                    className="flex items-center justify-between gap-3 px-4 py-2.5"
                  >
                    <span className="font-saveful-semibold text-sm text-[#1A1A1B]">
                      {order.shortRef}
                    </span>
                    <span className="flex-1 truncate font-saveful text-sm text-[#4F4E4A]">
                      {order.lines
                        .map((line) => `${line.name} × ${line.quantity}`)
                        .join(", ")}
                    </span>
                    <span className="font-saveful-semibold text-sm text-[#1A1A1B]">
                      {formatMoney(order.grossMinor, currency)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {m > 0 ? (
            <div className="rounded-xl bg-[#F1EAF8] px-4 py-3">
              <p className="font-saveful-semibold text-sm text-[#1A1A1B]">
                {m === 1 ? saversCopy.closeToday.oneListing : B10_1.listings(m)}
              </p>
              <p className="font-saveful text-sm text-[#4F4E4A]">
                {B10_1.listingsBody(
                  joinNames(preview.listingsToPause.map((x) => x.name)),
                )}
              </p>
            </div>
          ) : null}
          <Field label={B10_1.reason} required htmlFor="close-reason">
            <select
              id="close-reason"
              className={inputClass}
              value={reason}
              onChange={(event) =>
                setReason(event.target.value as CloseTodayReason)
              }
            >
              {reasons.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.label}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label={saversCopy.closeToday.note}
            optional={LIST_OPTIONAL}
            htmlFor="close-note"
          >
            <textarea
              id="close-note"
              className={cn(inputClass, "h-20 py-2")}
              maxLength={500}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </Field>
          {n > 0 ? (
            <div className="flex items-center justify-between rounded-xl bg-[#FDF0EE] px-4 py-3">
              <span className="font-saveful text-sm text-savers-red">
                {saversCopy.closeToday.feeEstimate}
              </span>
              <span className="font-saveful-bold text-sm text-savers-red">
                {formatMoney(
                  preview.feeChargedToBusinessMinorEstimate,
                  currency,
                )}
              </span>
            </div>
          ) : null}
          <p className="font-saveful text-xs text-[#6B6A65]">{B10_1.feeNote}</p>
          {error ? <SaversNotice tone="danger" title={error} /> : null}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={busy}
            >
              {B10_1.keep}
            </Button>
            <Button
              type="button"
              className="!bg-savers-red"
              disabled={busy}
              onClick={() => void submit()}
            >
              {n === 0
                ? saversCopy.closeToday.closeNoOrders
                : n === 1
                  ? saversCopy.closeToday.closeOneOrder
                  : B10_1.close(n)}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

const LIST_OPTIONAL = "(optional)";

function joinNames(names: string[]) {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
