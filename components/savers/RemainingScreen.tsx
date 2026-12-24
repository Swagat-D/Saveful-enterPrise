"use client";

/**
 * B16 Remaining food in the browser (PF2 task 3; CONTRACT B.3 remaining / donate / close). Copy from
 * B16-Remaining-Food.html; the donate and close forms have no design and use lib/savers/copy.ts.
 * - List again → /list?relist=<id>[&noShow=1] (one relist call publishes there).
 * - Donate now → `POST …/donate`; if Saveful Connect is off for the site the existing upsell shows.
 * - No Longer Available → outcome → `POST …/close`.
 * No-show units join only with the tick "I have checked it is still available and safe".
 */
import { useCallback, useState } from "react";
import Link from "next/link";
import { Ban, Gift, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/consolidated/Modal";
import { ModuleUpsellNotice } from "@/components/business/ModuleUpsellNotice";
import { useSiteSettings } from "@/components/savers/hooks";
import { useSaversWorkspace } from "@/components/savers/SaversWorkspace";
import {
  Checkbox,
  ChipGroup,
  Field,
  SaversError,
  SaversLoading,
  SaversNotice,
  SaversPage,
  SaversSection,
  inputClass,
  useLoadEffect,
} from "@/components/savers/ui";
import { saversCopy } from "@/lib/savers/copy";
import {
  getSaversError,
  isWriteRefused,
  saversErrorCopy,
  saversErrorMessage,
} from "@/lib/savers/errors";
import {
  closeListing,
  createIdempotencyKey,
  donateListing,
  getListing,
  getListingRemaining,
} from "@/lib/saversApi";
import {
  formatWindow,
  localDateInZone,
  zonedTimeToUtc,
} from "@/lib/saversFormat";
import type {
  CloseOutcome,
  ListingRemaining,
  SaversListing,
} from "@/lib/saversTypes";
import { cn } from "@/lib/utils";

/** Design text (B16). */
export const B16 = {
  title: "Remaining Food",
  intro: "Collection has ended. What would you like to do with what’s left?",
  left: "left",
  relist: "List again on Savers",
  relistBody: "Set a new price, date and collection.",
  donate: "Donate now",
  donateBody: "Offer it to a local charity through Saveful Connect.",
  close: "No Longer Available",
  closeBody: "Close this listing.",
  safety:
    "Only relist or donate food that is safe to eat and not set aside for a paid order.",
};

const OUTCOMES: CloseOutcome[] = ["DISCARDED", "WITHDRAWN_TO_RETAIL", "OTHER"];

export function RemainingScreen({ listingId }: { listingId: string }) {
  const ws = useSaversWorkspace();
  const [listing, setListing] = useState<SaversListing | null>(null);
  const [remaining, setRemaining] = useState<ListingRemaining | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [noShowConfirmed, setNoShowConfirmed] = useState(false);
  const [sheet, setSheet] = useState<"donate" | "close" | null>(null);
  const [connectOff, setConnectOff] = useState(false);
  const [notice, setNotice] = useState<{
    tone: "success" | "danger";
    text: string;
  } | null>(null);
  const { timeZone } = useSiteSettings(listing?.siteId);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [l, r] = await Promise.all([
        getListing(listingId),
        getListingRemaining(listingId),
      ]);
      setListing(l);
      setRemaining(r);
    } catch (err) {
      setError(err);
    }
  }, [listingId]);

  useLoadEffect(load);

  const back = {
    href: ws.href(`/listings/${encodeURIComponent(listingId)}`),
    label: saversCopy.header.back,
  };

  if (error) {
    return (
      <SaversPage title={B16.title} back={back} width="narrow">
        <SaversError
          message={saversErrorMessage(error)}
          onRetry={() => void load()}
        />
      </SaversPage>
    );
  }
  if (!listing || !remaining) {
    return (
      <SaversPage title={B16.title} back={back} width="narrow">
        <SaversLoading rows={3} />
      </SaversPage>
    );
  }

  const available =
    remaining.remaining + (noShowConfirmed ? remaining.noShowUnits : 0);
  const canWrite = !ws.readOnly;

  /** Returns a message to show in the open form, or null when handled elsewhere. */
  const onFail = (e: unknown): string | null => {
    if (isWriteRefused(e)) {
      ws.setReadOnly(true);
      setSheet(null);
      setNotice({ tone: "danger", text: saversCopy.activation.readOnly });
      return null;
    }
    const err = getSaversError(e);
    if (err.code === "SAVERS_MODULE_OFF" && err.details.module === "CONNECT") {
      setSheet(null);
      setConnectOff(true);
      return null;
    }
    if (
      err.code === "SAVERS_INSUFFICIENT_STOCK" ||
      err.code === "SAVERS_REMAINING_NOT_ELIGIBLE"
    )
      void load();
    if (err.code === "SAVERS_REMAINING_NOT_ELIGIBLE") {
      setSheet(null);
      setNotice({
        tone: "danger",
        text: saversErrorCopy(err.code, err.details),
      });
      return null;
    }
    return err.code
      ? saversErrorCopy(err.code, err.details)
      : saversErrorMessage(e);
  };

  const onDone = async (text: string) => {
    setSheet(null);
    setNotice({ tone: "success", text });
    await load();
  };

  const startDonate = () => {
    // Not eligible with food left = Saveful Connect is off for the site: explain with the existing upsell.
    if (!remaining.eligibleForDonate) {
      setConnectOff(true);
      return;
    }
    setSheet("donate");
  };

  // The tick travels with the link: List food counts the no-show units and sends `noShowUnitsConfirmed` only then.
  const relistHref = ws.href(
    `/list?relist=${encodeURIComponent(listing.id)}${noShowConfirmed && remaining.noShowUnits > 0 ? "&noShow=1" : ""}`,
  );
  const relistOk = canWrite && remaining.eligibleForRelist && available > 0;

  return (
    <SaversPage
      title={B16.title}
      subtitle={B16.intro}
      back={back}
      width="narrow"
    >
      {notice ? <SaversNotice tone={notice.tone} title={notice.text} /> : null}
      {connectOff ? (
        <ModuleUpsellNotice module="CONNECT" canManage={ws.headOffice} />
      ) : null}

      <SaversSection>
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="font-saveful-bold text-lg text-[#1A1A1B]">
              {listing.name}
            </p>
            <p className="font-saveful text-sm text-[#6B6A65]">
              {timeZone
                ? formatWindow(
                    listing.collectionStart,
                    listing.collectionEnd,
                    timeZone,
                  )
                : null}
            </p>
          </div>
          <div className="text-right">
            <p className="font-saveful-bold text-3xl text-savers-blue">
              {remaining.remaining}
            </p>
            <p className="font-saveful text-sm text-[#6B6A65]">{B16.left}</p>
          </div>
        </div>
      </SaversSection>

      {remaining.noShowUnits > 0 ? (
        <SaversSection>
          <div className="flex flex-col gap-3">
            <p className="font-saveful-semibold text-[15px] text-[#1A1A1B]">
              {saversCopy.remaining.noShowUnits(remaining.noShowUnits)}
            </p>
            <Checkbox
              checked={noShowConfirmed}
              onChange={setNoShowConfirmed}
              label={saversCopy.remaining.noShowTick}
            />
          </div>
        </SaversSection>
      ) : null}

      <div className="flex flex-col gap-3">
        <Action
          icon={<RotateCcw className="h-5 w-5" aria-hidden />}
          title={B16.relist}
          body={B16.relistBody}
          href={relistOk ? relistHref : undefined}
          disabled={!relistOk}
        />
        <Action
          icon={<Gift className="h-5 w-5" aria-hidden />}
          title={B16.donate}
          body={B16.donateBody}
          tone="green"
          disabled={!canWrite || available < 1}
          onClick={startDonate}
        />
        <Action
          icon={<Ban className="h-5 w-5" aria-hidden />}
          title={B16.close}
          body={B16.closeBody}
          tone="danger"
          disabled={!canWrite}
          onClick={() => setSheet("close")}
        />
      </div>
      {!remaining.eligibleForRelist && remaining.remaining > 0 ? (
        <SaversNotice
          tone="info"
          title={saversCopy.errors.remainingNotEligible}
        />
      ) : null}
      <SaversNotice tone="warning" title={B16.safety} />

      {sheet === "donate" ? (
        <DonateDialog
          open
          listingId={listing.id}
          max={available}
          timeZone={timeZone}
          noShowConfirmed={noShowConfirmed}
          onClose={() => setSheet(null)}
          onDone={() => void onDone(saversCopy.remaining.donated)}
          onFail={onFail}
        />
      ) : null}
      {sheet === "close" ? (
        <CloseDialog
          open
          listingId={listing.id}
          noShowConfirmed={noShowConfirmed}
          onClose={() => setSheet(null)}
          onDone={() => void onDone(saversCopy.remaining.closed)}
          onFail={onFail}
        />
      ) : null}
    </SaversPage>
  );
}

function Action({
  icon,
  title,
  body,
  href,
  onClick,
  disabled,
  tone = "blue",
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
  tone?: "blue" | "green" | "danger";
}) {
  const iconTone =
    tone === "green"
      ? "bg-savers-green-tint text-savers-green"
      : tone === "danger"
        ? "bg-[#FBE9E7] text-savers-red"
        : "bg-savers-blue-tint text-savers-blue";
  const inner = (
    <>
      <span
        className={cn(
          "flex h-11 w-11 shrink-0 items-center justify-center rounded-full",
          iconTone,
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block font-saveful-semibold text-[15px] text-[#1A1A1B]">
          {title}
        </span>
        <span className="block font-saveful text-sm text-[#6B6A65]">
          {body}
        </span>
      </span>
    </>
  );
  const cls = cn(
    "flex w-full items-center gap-4 rounded-2xl border border-[#E7E4DC] bg-white p-4 transition",
    disabled ? "cursor-not-allowed opacity-50" : "hover:border-savers-blue",
  );
  if (href && !disabled) {
    return (
      <Link href={href} className={cls}>
        {inner}
      </Link>
    );
  }
  return (
    <button type="button" className={cls} disabled={disabled} onClick={onClick}>
      {inner}
    </button>
  );
}

function DonateDialog({
  open,
  listingId,
  max,
  timeZone,
  noShowConfirmed,
  onClose,
  onDone,
  onFail,
}: {
  open: boolean;
  listingId: string;
  max: number;
  timeZone: string | null;
  noShowConfirmed: boolean;
  onClose: () => void;
  onDone: () => void;
  onFail: (e: unknown) => string | null;
}) {
  const c = saversCopy.remaining;
  // Mounted only while open: fields start fresh, one idempotency key per opening (reused on retry).
  const [units, setUnits] = useState(() => String(Math.max(1, max)));
  const [weight, setWeight] = useState("");
  const [from, setFrom] = useState("");
  const [by, setBy] = useState("");
  const [declared, setDeclared] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [key] = useState(createIdempotencyKey);

  const unitsN = Number(units);
  const valid =
    Number.isInteger(unitsN) &&
    unitsN >= 1 &&
    unitsN <= Math.max(1, max) &&
    Boolean(from && by && declared && timeZone);

  const submit = async () => {
    if (!valid || busy || !timeZone) return;
    setBusy(true);
    setError(null);
    const today = localDateInZone(new Date(), timeZone);
    const weightKg = weight.trim()
      ? Number(weight.replace(",", "."))
      : undefined;
    try {
      await donateListing(
        listingId,
        {
          units: unitsN,
          ...(weightKg !== undefined && Number.isFinite(weightKg)
            ? { weightKg }
            : {}),
          pickupFrom: zonedTimeToUtc(today, from, timeZone).toISOString(),
          pickupBy: zonedTimeToUtc(today, by, timeZone).toISOString(),
          declarationAccepted: true,
          ...(noShowConfirmed ? { noShowUnitsConfirmed: true } : {}),
        },
        key,
      );
      onDone();
    } catch (e) {
      setError(onFail(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      visible={open}
      onClose={busy ? () => undefined : onClose}
      title={c.donateTitle}
    >
      <div className="flex flex-col gap-4">
        <Field label={c.units} required>
          <input
            className={inputClass}
            inputMode="numeric"
            value={units}
            onChange={(e) => setUnits(e.target.value.replace(/\D/g, ""))}
            aria-label={c.units}
          />
        </Field>
        <Field label={c.weight}>
          <input
            className={inputClass}
            inputMode="decimal"
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
            aria-label={c.weight}
          />
        </Field>
        <Field label={c.pickupWindow} required>
          <div className="flex items-center gap-2">
            <input
              type="time"
              className={inputClass}
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              aria-label={`${c.pickupWindow} from`}
            />
            <span className="font-saveful text-sm text-[#6B6A65]">–</span>
            <input
              type="time"
              className={inputClass}
              value={by}
              onChange={(e) => setBy(e.target.value)}
              aria-label={`${c.pickupWindow} by`}
            />
          </div>
        </Field>
        <Checkbox
          checked={declared}
          onChange={setDeclared}
          label={c.donateDeclaration}
        />
        {error ? <SaversNotice tone="danger" title={error} /> : null}
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={busy}
          >
            {c.cancel}
          </Button>
          <Button
            type="button"
            onClick={() => void submit()}
            disabled={!valid || busy}
          >
            {c.donateSubmit}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function CloseDialog({
  open,
  listingId,
  noShowConfirmed,
  onClose,
  onDone,
  onFail,
}: {
  open: boolean;
  listingId: string;
  noShowConfirmed: boolean;
  onClose: () => void;
  onDone: () => void;
  onFail: (e: unknown) => string | null;
}) {
  const c = saversCopy.remaining;
  const [outcome, setOutcome] = useState<CloseOutcome | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [key] = useState(createIdempotencyKey);

  const submit = async () => {
    if (!outcome || busy) return;
    setBusy(true);
    setError(null);
    try {
      await closeListing(
        listingId,
        {
          outcome,
          ...(note.trim() ? { note: note.trim() } : {}),
          ...(noShowConfirmed ? { noShowUnitsConfirmed: true } : {}),
        },
        key,
      );
      onDone();
    } catch (e) {
      setError(onFail(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      visible={open}
      onClose={busy ? () => undefined : onClose}
      title={c.closeTitle}
    >
      <div className="flex flex-col gap-4">
        <ChipGroup
          label={c.closeTitle}
          options={OUTCOMES.map((o) => ({ key: o, label: c.outcomes[o] }))}
          value={outcome ? [outcome] : []}
          onToggle={(o) => setOutcome((cur) => (cur === o ? null : o))}
        />
        <Field label={c.note}>
          <textarea
            className={cn(inputClass, "min-h-20")}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            aria-label={c.note}
          />
        </Field>
        {error ? <SaversNotice tone="danger" title={error} /> : null}
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={busy}
          >
            {c.cancel}
          </Button>
          <Button
            type="button"
            onClick={() => void submit()}
            disabled={!outcome || busy}
          >
            {c.closeSubmit}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
