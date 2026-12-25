"use client";

/** Accept, counter, decline and withdraw, for either side. Each asks once more, and shows the server's own total. */
import { useState } from "react";
import { INK } from "@/components/savers/dashboard/kit";
import { ActionError, MoneyInput, SmButton, SmDialog, SmField, SmTextarea } from "@/components/sell-more/kit";
import { latestTotal } from "@/components/sell-more/trade/OffersScreen";
import { useAction } from "@/components/sell-more/useAction";
import { parseMoneyInput } from "@/lib/savers/listingForm";
import { can } from "@/lib/sell-more/actions";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { isStale } from "@/lib/sell-more/errors";
import { PER_FORMAT } from "@/lib/sell-more/format";
import { acceptOffer, counterOffer, declineOffer, withdrawOffer } from "@/lib/sellMoreApi";
import type { Offer, SellMoreOrder, TradeRole } from "@/lib/sellMoreTypes";
import { formatMoney, formatMoneyShort } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.offers;
type Step = "accept" | "counter" | "decline" | "withdraw";

export function OfferActions({
  offer,
  side,
  startWith = null,
  small = false,
  onOffer,
  onOrder,
  reload,
}: {
  offer: Offer;
  side: TradeRole;
  startWith?: Step | null;
  small?: boolean;
  onOffer: (offer: Offer, message: string) => void;
  onOrder: (order: SellMoreOrder) => void;
  reload: () => Promise<unknown>;
}) {
  const total = latestTotal(offer);
  // Prices per format unit: the counter-offer is one too. The offer's own `askingMinor` and `currentMinor` are totals.
  const asking = offer.askingPriceMinor ?? null;
  const now = offer.currentPriceMinor ?? offer.rounds[offer.rounds.length - 1]?.priceMinor ?? null;
  const canAccept = can(offer, "ACCEPT") && total !== null;
  const [step, setStep] = useState<Step | null>(startWith === "accept" && !canAccept ? null : startWith);
  const [price, setPrice] = useState("");
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const { run, busy, error, clearError } = useAction();
  const open = (next: Step) => {
    clearError();
    setTried(false);
    setStep(next);
  };
  const close = () => setStep(null);
  const onError = (e: Parameters<typeof isStale>[0]) => {
    if (isStale(e)) void reload();
  };
  const finish = (message: string) => (next: Offer) => {
    close();
    onOffer(next, message);
  };
  const money = (minor: number) => formatMoneyShort(minor, offer.currency);
  const priceMinor = parseMoneyInput(price);
  const priceMissing = priceMinor === null || priceMinor <= 0;

  const accept = () => {
    if (total === null) return;
    const body = { version: offer.version, expectedTotalMinor: total };
    void run("accept", body, (key) => acceptOffer(offer.id, body, key), { onDone: onOrder, onError });
  };
  const counter = () => {
    setTried(true);
    if (priceMinor === null || priceMinor <= 0) return;
    const body = { version: offer.version, priceMinor, ...(note.trim() ? { note: note.trim() } : {}) };
    void run("counter", body, (key) => counterOffer(offer.id, body, key), { onDone: finish(T.countered), onError });
  };
  const decline = () => {
    const body = { version: offer.version, ...(reason.trim() ? { reason: reason.trim() } : {}) };
    void run("decline", body, (key) => declineOffer(offer.id, body, key), { onDone: finish(T.declined), onError });
  };
  const withdraw = () => {
    const body = { version: offer.version };
    void run("withdraw", body, (key) => withdrawOffer(offer.id, body, key), { onDone: finish(T.withdrawn), onError });
  };

  const back = (
    <SmButton variant="secondary" disabled={busy !== null} onClick={close}>
      {sellMoreCopy.back}
    </SmButton>
  );
  const subtitle = `${offer.title} · ${offer.quantity.label}`;
  const text = cn("font-saveful text-[13px] leading-[1.5]", INK);
  return (
    <>
      {canAccept ? (
        <SmButton small={small} onClick={() => open("accept")}>
          {T.accept(money(total))}
        </SmButton>
      ) : null}
      {can(offer, "COUNTER") ? (
        <SmButton small={small} variant="outline" onClick={() => open("counter")}>
          {T.counter}
        </SmButton>
      ) : null}
      {can(offer, "DECLINE") ? (
        <SmButton small={small} variant="dangerOutline" onClick={() => open("decline")}>
          {T.decline}
        </SmButton>
      ) : null}
      {can(offer, "WITHDRAW") ? (
        <SmButton small={small} variant="secondary" onClick={() => open("withdraw")}>
          {T.withdraw}
        </SmButton>
      ) : null}

      {step === "accept" && canAccept ? (
        <SmDialog
          title={T.acceptTitle(money(total))}
          subtitle={subtitle}
          busy={busy !== null}
          onClose={close}
          footer={
            <>
              {back}
              <SmButton busy={busy !== null} onClick={accept}>
                {T.accept(money(total))}
              </SmButton>
            </>
          }
        >
          <p className={text}>{side === "BUYER" ? T.acceptBuyer : T.acceptSeller}</p>
          <ActionError error={error} />
        </SmDialog>
      ) : null}
      {step === "counter" ? (
        <SmDialog
          title={T.counterTitle}
          subtitle={subtitle}
          busy={busy !== null}
          onClose={close}
          footer={
            <>
              {back}
              <SmButton busy={busy !== null} disabled={!can(offer, "COUNTER")} onClick={counter}>
                {T.counterSend}
              </SmButton>
            </>
          }
        >
          <SmField
            label={T.counterPrice(PER_FORMAT[offer.format])}
            required
            hint={
              offer.counterRange
                ? T.counterRange(formatMoney(offer.counterRange.fromMinor, offer.currency), formatMoney(offer.counterRange.toMinor, offer.currency))
                : asking !== null && now !== null
                  ? T.counterHint(formatMoney(now, offer.currency), formatMoney(asking, offer.currency))
                  : null
            }
            error={tried && priceMissing ? T.counterMissing : null}
          >
            {(control) => <MoneyInput {...control} currency={offer.currency} value={price} onChange={(event) => setPrice(event.target.value)} />}
          </SmField>
          <SmField label={`${T.note} ${sellMoreCopy.optional}`} hint={sellMoreCopy.buy.noContact}>
            {(control) => <SmTextarea {...control} rows={2} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} />}
          </SmField>
          <ActionError error={error} />
        </SmDialog>
      ) : null}
      {step === "decline" ? (
        <SmDialog
          title={T.declineTitle}
          subtitle={subtitle}
          busy={busy !== null}
          onClose={close}
          footer={
            <>
              {back}
              <SmButton variant="danger" busy={busy !== null} disabled={!can(offer, "DECLINE")} onClick={decline}>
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
      ) : null}
      {step === "withdraw" ? (
        <SmDialog
          title={T.withdrawTitle}
          subtitle={subtitle}
          busy={busy !== null}
          onClose={close}
          footer={
            <>
              {back}
              <SmButton variant="danger" busy={busy !== null} disabled={!can(offer, "WITHDRAW")} onClick={withdraw}>
                {T.withdraw}
              </SmButton>
            </>
          }
        >
          <p className={text}>{T.withdrawBody}</p>
          <ActionError error={error} />
        </SmDialog>
      ) : null}
    </>
  );
}
