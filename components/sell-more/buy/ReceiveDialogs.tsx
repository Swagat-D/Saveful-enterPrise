"use client";

/** M15 Confirm delivery: how much was accepted, what was wrong with the rest, photos, or the whole delivery rejected. */
import { useEffect, useState } from "react";
import { INK, MUTED } from "@/components/savers/dashboard/kit";
import {
  ActionError,
  InfoRows,
  QuantityStepper,
  RadioChips,
  SmButton,
  SmDialog,
  SmField,
  SmTextarea,
} from "@/components/sell-more/kit";
import { DELIVERY_REASONS } from "@/components/sell-more/trade/orderParts";
import { PhotoPicker } from "@/components/sell-more/trade/PhotoPicker";
import { useUploads, type Uploads } from "@/components/sell-more/trade/useUploads";
import { useAction } from "@/components/sell-more/useAction";
import { can } from "@/lib/sell-more/actions";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { isStale, sellMoreErrorMessage } from "@/lib/sell-more/errors";
import { formatCount, formatWord, momentText, PER_FORMAT } from "@/lib/sell-more/format";
import { previewReceive, receiveOrder, rejectDelivery } from "@/lib/sellMoreApi";
import type { DeliveryReason, FormatKey, ReceivePreview, RejectDeliveryRequest, SellMoreOrder } from "@/lib/sellMoreTypes";
import { formatMoney } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

/** M15, verbatim. */
export const M15 = {
  title: "Confirm delivery",
  ordered: "Ordered",
  price: "Price",
  delivered: "Delivered",
  what: "What did you receive?",
  wrong: (what: string) => `What was wrong with the ${what}?`,
  details: "Details",
  photos: "Photos help the seller sort out any credit.",
  goods: "Accepted goods",
  confirm: (accepted: string, rest: string) => `Confirm ${accepted} and report ${rest}`,
  all: (n: string) => `Accept all ${n}`,
  reject: "Reject delivery",
  foot: (what: string) => `Any credit for the ${what} is between you and the seller. Once you confirm, the sale is final.`,
};
const T = sellMoreCopy.receive;
const MAX_PHOTOS = 5;
const MAX_DETAILS = 1000;

/** What was typed, kept by the order page while this dialog is closed. */
export type ReceiveDraft = { accepted: string | null; reason: DeliveryReason | null; details: string };
export const emptyReceive: ReceiveDraft = { accepted: null, reason: null, details: "" };
export const useDeliveryPhotos = () => useUploads({ purpose: "DELIVERY_PHOTO", max: MAX_PHOTOS, photosOnly: true });

/** Counted in cartons when the order is in whole cartons (M15 counts cartons of a pallet order), else in products. */
export function countedIn(order: SellMoreOrder): { format: FormatKey; ordered: number } {
  const { cartons, units } = order.quantity;
  return order.format !== "UNIT" && cartons !== null ? { format: "CARTON", ordered: cartons } : { format: "UNIT", ordered: units };
}

export function ReceiveDialog({
  order,
  draft,
  setDraft,
  photos,
  reload,
  onReject,
  onClose,
  onDone,
}: {
  order: SellMoreOrder;
  draft: ReceiveDraft;
  setDraft: (draft: ReceiveDraft) => void;
  photos: Uploads;
  reload: () => Promise<unknown>;
  onReject: () => void;
  onClose: () => void;
  onDone: (order: SellMoreOrder) => void;
}) {
  const { format, ordered } = countedIn(order);
  const text = draft.accepted ?? String(ordered);
  const accepted = /^\d+$/.test(text) ? Number(text) : null;
  const usable = accepted !== null && accepted <= ordered;
  const rest = usable ? ordered - accepted : 0;
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useAction();
  const preview = useReceivePreview(order.id, usable && accepted > 0 ? accepted : null, format);

  const restText = preview.data?.notAcceptedLabel ?? formatCount(format, rest);
  const send = () => {
    setTried(true);
    if (!usable || accepted === 0 || (rest > 0 && !draft.reason) || photos.uploading) return;
    const body = {
      version: order.version,
      acceptedQuantity: accepted,
      format,
      ...(rest > 0 && draft.reason
        ? {
            reason: draft.reason,
            ...(draft.details.trim() ? { details: draft.details.trim() } : {}),
            ...(photos.ids.length ? { photoIds: photos.ids } : {}),
          }
        : {}),
    };
    void run("receive", body, (key) => receiveOrder(order.id, body, key), {
      onDone,
      onError: (e) => {
        if (isStale(e)) void reload();
      },
    });
  };

  return (
    <SmDialog
      wide
      title={M15.title}
      subtitle={`${order.reference} · ${order.title}`}
      busy={busy !== null}
      onClose={onClose}
      footer={
        <>
          <SmButton variant="danger" className="mr-auto" disabled={busy !== null} onClick={onReject}>
            {M15.reject}
          </SmButton>
          {rest > 0 || !usable ? (
            <SmButton
              variant="outline"
              disabled={busy !== null}
              onClick={() => setDraft({ ...draft, accepted: String(ordered) })}
            >
              {M15.all(formatCount(format, ordered))}
            </SmButton>
          ) : null}
          <SmButton busy={busy !== null} disabled={!usable || accepted === 0} onClick={send}>
            {rest > 0 && usable ? M15.confirm(formatCount(format, accepted), formatCount(format, rest)) : T.confirmAll(formatCount(format, ordered))}
          </SmButton>
        </>
      }
    >
      <InfoRows
        rows={[
          { label: M15.ordered, value: order.quantity.label },
          { label: M15.price, value: `${formatMoney(order.unitPriceMinor, order.currency)} ${PER_FORMAT[order.format]}` },
          deliveredAt(order) ? { label: M15.delivered, value: deliveredAt(order) } : null,
        ]}
      />
      <section aria-label={M15.what} className="flex flex-col gap-2.5 rounded-[12px] border border-[#E6E2DA] p-3.5">
        <h3 className={cn("font-saveful-bold text-[13.5px] leading-[1.35]", INK)}>{M15.what}</h3>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className={cn("font-saveful-semibold text-[13px] first-letter:uppercase", INK)}>{T.accepted(formatWord(format, 2))}</span>
          <QuantityStepper
            label={T.accepted(formatWord(format, 2))}
            value={text}
            onChange={(value) => setDraft({ ...draft, accepted: value })}
            min={1}
            max={ordered}
            invalid={!usable}
          />
        </div>
        {rest > 0 ? (
          <div className="flex items-center justify-between gap-3">
            <span className={cn("font-saveful-semibold text-[13px]", INK)}>{T.notAcceptedRow}</span>
            <span className="font-saveful-bold text-[13.5px] text-[#9A4A00]">{restText}</span>
          </div>
        ) : null}
        {!usable || accepted === 0 ? (
          <p role="alert" className="font-saveful text-[11.5px] text-[#B3261E]">
            {accepted !== null && accepted > ordered ? T.tooMany(formatCount(format, ordered)) : T.enter}
          </p>
        ) : null}
      </section>
      {rest > 0 ? (
        <Problem draft={draft} setDraft={setDraft} photos={photos} label={M15.wrong(formatCount(format, rest))} tried={tried} />
      ) : null}
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-[10px] border border-sell-more-border bg-sell-more-tint px-3.5 py-2.5">
        <span className={cn("font-saveful-semibold text-[13px]", INK)}>{M15.goods}</span>
        <span className="font-saveful-bold text-[16px] text-sell-more" aria-live="polite">
          {preview.data ? formatMoney(preview.data.acceptedMinor, order.currency) : preview.failed ? "–" : "…"}
        </span>
        {preview.data?.text ? <span className={cn("w-full font-saveful text-[11.5px] leading-[1.45]", MUTED)}>{preview.data.text}</span> : null}
        {preview.failed ? (
          <span role="alert" className="w-full font-saveful text-[11.5px] leading-[1.45] text-[#B3261E]">
            {preview.failed}
          </span>
        ) : null}
      </div>
      <p className={cn("font-saveful text-[12px] leading-[1.5]", MUTED)}>{rest > 0 ? M15.foot(restText) : T.acceptBody}</p>
      <ActionError error={error} />
    </SmDialog>
  );
}

function Problem({
  draft,
  setDraft,
  photos,
  label,
  tried,
}: {
  draft: ReceiveDraft;
  setDraft: (draft: ReceiveDraft) => void;
  photos: Uploads;
  label: string;
  tried: boolean;
}) {
  return (
    <>
      <RadioChips
        label={label}
        required
        options={DELIVERY_REASONS}
        value={draft.reason}
        onChange={(reason) => setDraft({ ...draft, reason })}
        error={tried && !draft.reason ? T.wrongMissing : null}
      />
      <SmField label={`${M15.details} ${sellMoreCopy.optional}`}>
        {(control) => (
          <SmTextarea {...control} rows={2} maxLength={MAX_DETAILS} value={draft.details} onChange={(event) => setDraft({ ...draft, details: event.target.value })} />
        )}
      </SmField>
      <PhotoPicker uploads={photos} max={MAX_PHOTOS} hint={M15.photos} />
      {tried && photos.uploading ? (
        <p role="alert" className="font-saveful text-[11.5px] text-[#B3261E]">
          {T.photoWait}
        </p>
      ) : null}
    </>
  );
}

/** Rejecting everything needs a reason and a second yes (R-SM-ORD). */
export function RejectDialog({
  order,
  draft,
  setDraft,
  photos,
  reload,
  onClose,
  onDone,
}: {
  order: SellMoreOrder;
  draft: ReceiveDraft;
  setDraft: (draft: ReceiveDraft) => void;
  photos: Uploads;
  reload: () => Promise<unknown>;
  onClose: () => void;
  onDone: (order: SellMoreOrder) => void;
}) {
  const [step, setStep] = useState<"reason" | "sure">("reason");
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useAction();
  const reason = draft.reason;
  // Before the seller marks it delivered there is no REJECT action; accepting 0 is then the same thing (R-SM-ORD-08).
  const send = (body: RejectDeliveryRequest, key: string) =>
    can(order, "REJECT")
      ? rejectDelivery(order.id, body, key)
      : receiveOrder(order.id, { ...body, acceptedQuantity: 0, format: countedIn(order).format }, key);

  if (step === "sure" && reason) {
    const body = {
      version: order.version,
      reason,
      ...(draft.details.trim() ? { details: draft.details.trim() } : {}),
      ...(photos.ids.length ? { photoIds: photos.ids } : {}),
    };
    return (
      <SmDialog
        title={T.rejectTitle}
        subtitle={`${order.reference} · ${order.title} · ${order.quantity.label}`}
        busy={busy !== null}
        onClose={onClose}
        footer={
          <>
            <SmButton variant="secondary" disabled={busy !== null} onClick={() => setStep("reason")}>
              {sellMoreCopy.back}
            </SmButton>
            <SmButton
              variant="danger"
              busy={busy !== null}
              onClick={() =>
                void run("reject", body, (key) => send(body, key), {
                  onDone,
                  onError: (e) => {
                    if (isStale(e)) void reload();
                  },
                })
              }
            >
              {T.rejectConfirm}
            </SmButton>
          </>
        }
      >
        <p className={cn("font-saveful text-[13px] leading-[1.5]", INK)}>{T.rejectBody}</p>
        <ActionError error={error} />
      </SmDialog>
    );
  }
  return (
    <SmDialog
      title={T.reject}
      subtitle={`${order.reference} · ${order.title}`}
      onClose={onClose}
      footer={
        <>
          <SmButton variant="secondary" onClick={onClose}>
            {sellMoreCopy.back}
          </SmButton>
          <SmButton
            variant="danger"
            onClick={() => {
              setTried(true);
              if (reason && !photos.uploading) setStep("sure");
            }}
          >
            {T.reject}
          </SmButton>
        </>
      }
    >
      <Problem draft={draft} setDraft={setDraft} photos={photos} label={T.rejectReason} tried={tried} />
    </SmDialog>
  );
}

const deliveredAt = (order: SellMoreOrder): string | null => {
  const step = order.steps.find((item) => item.key === "DELIVERED" && item.state === "DONE");
  return step ? (step.detail ?? (order.agreedFor ? momentText(order.agreedFor, order.siteTimezone) : null)) : null;
};

function useReceivePreview(orderId: string, accepted: number | null, format: FormatKey) {
  const key = accepted === null ? null : `${accepted}|${format}`;
  const [answer, setAnswer] = useState<{ key: string; data: ReceivePreview | null; failed: string | null } | null>(null);
  useEffect(() => {
    if (key === null || accepted === null) return;
    let live = true;
    const id = window.setTimeout(() => {
      previewReceive(orderId, { acceptedQuantity: accepted, format }).then(
        (data) => live && setAnswer({ key, data, failed: null }),
        (err: unknown) => live && setAnswer({ key, data: null, failed: sellMoreErrorMessage(err) }),
      );
    }, 250);
    return () => {
      live = false;
      window.clearTimeout(id);
    };
  }, [key, accepted, format, orderId]);
  const current = answer !== null && answer.key === key ? answer : null;
  return { data: current?.data ?? null, failed: current?.failed ?? null };
}
