"use client";

/**
 * Buy Now, Make an offer (M13), Ask a question and "This saving looks wrong?". What was typed stays when an action is
 * refused, and a changed price or stock shows the new totals before anything can be sent again.
 */
import { useState } from "react";
import { INK, MUTED } from "@/components/savers/dashboard/kit";
import {
  buyableFormats,
  DeliveryChoice,
  deliveryChoices,
  firstQuantity,
  formatOptionLabel,
  isOnSale,
  QuoteMessages,
  ResaleTicks,
  useQuote,
} from "@/components/sell-more/buy/orderParts";
import {
  ActionError,
  InfoRows,
  MoneyInput,
  QuantityStepper,
  RadioChips,
  SmButton,
  SmDialog,
  SmField,
  SmNotice,
  SmTextarea,
} from "@/components/sell-more/kit";
import { useAction } from "@/components/sell-more/useAction";
import { parseMoneyInput } from "@/lib/savers/listingForm";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { isStale } from "@/lib/sell-more/errors";
import { FORMAT_LABEL, formatCount, formatWord, numberText, PER_FORMAT } from "@/lib/sell-more/format";
import { askQuestion, buyNow, flagSaving, makeOffer } from "@/lib/sellMoreApi";
import type { DeliveryMethod, FormatKey, MarketListing, PublicId, ResaleLimit, SiteId } from "@/lib/sellMoreTypes";
import { formatMoney, formatMoneyShort } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.buy;
export const MAX_TEXT = 1000;

const only = (methods: DeliveryMethod[]) => (methods.length === 1 ? (methods[0] ?? null) : null);

export function BuyNowDialog({
  listing,
  siteId,
  siteName,
  format,
  quantity,
  reload,
  onClose,
  onDone,
}: {
  listing: MarketListing;
  siteId: SiteId;
  siteName: string;
  format: FormatKey;
  quantity: number;
  reload: () => Promise<unknown>;
  onClose: () => void;
  onDone: (orderId: PublicId) => void;
}) {
  const [method, setMethod] = useState<DeliveryMethod | null>(only(deliveryChoices(listing)));
  const [accepted, setAccepted] = useState<ResaleLimit[]>([]);
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useAction();
  const quote = useQuote(listing.id, { siteId, format, quantity });
  const total = quote.quote;
  const complete = method !== null && listing.resaleLimits.every((limit) => accepted.includes(limit));

  const send = () => {
    setTried(true);
    if (!complete || !method || !total?.ok) return;
    const body = {
      siteId,
      format,
      quantity,
      ...(format === "WHOLE_LOT" ? { expectedUnits: total.units } : {}),
      expectedGoodsMinor: total.goodsMinor,
      deliveryMethod: method,
      acceptedResaleLimits: accepted,
      ...(note.trim() ? { note: note.trim() } : {}),
    };
    void run("buy", body, (key) => buyNow(listing.id, body, key), {
      onDone: (order) => onDone(order.id),
      onError: (e) => {
        if (!isStale(e)) return;
        quote.refresh();
        void reload();
      },
    });
  };

  return (
    <SmDialog
      title={T.buyTitle}
      subtitle={listing.title}
      busy={busy !== null}
      onClose={onClose}
      footer={
        <>
          <SmButton variant="secondary" onClick={onClose} disabled={busy !== null}>
            {sellMoreCopy.back}
          </SmButton>
          <SmButton busy={busy !== null} disabled={!total?.ok} onClick={send}>
            {total ? `Buy Now · ${formatMoneyShort(total.goodsMinor, total.currency)} + GST` : "Buy Now"}
          </SmButton>
        </>
      }
    >
      <InfoRows
        rows={[
          { label: T.quantity, value: format === "WHOLE_LOT" ? formatOptionLabel(format, 0, listing) : formatCount(format, quantity) },
          { label: T.goodsExcl, value: total ? formatMoney(total.goodsMinor, total.currency) : quote.loading ? "…" : "–" },
          siteName ? { label: T.deliverTo, value: siteName } : null,
        ]}
      />
      {total && !total.ok ? <QuoteMessages state={quote} /> : quote.error ? <QuoteMessages state={quote} /> : null}
      <DeliveryChoice listing={listing} value={method} onChange={setMethod} error={tried && !method ? sellMoreCopy.required : null} />
      <NoteField label={T.noteToSeller} value={note} onChange={setNote} />
      <ResaleTicks limits={listing.resaleLimits} accepted={accepted} onChange={setAccepted} invalid={tried} />
      <p className={cn("font-saveful text-[12px] leading-[1.5]", MUTED)}>
        {`The seller confirms within ${listing.sellerAnswersWithinHours} hours. You pay the seller directly on their invoice.`}
      </p>
      <ActionError error={error} />
    </SmDialog>
  );
}

/** M13, verbatim. */
const M13 = {
  title: "Make an offer",
  by: "Buying by",
  asking: "Asking",
  yours: (per: string) => `Your offer ${per}`,
  total: "Your offer total",
  expires: "Offer expires",
  expiresValue: "24 hours after you send it",
  counters: "Counter-offers",
  countersValue: "Up to 3 rounds each",
  message: "Message to the seller",
  send: "Send offer",
  foot: "The stock is held while your offer is open. If the seller accepts, it becomes an order and they send you an invoice.",
};
const PER: Record<FormatKey, string> = { CARTON: "per carton", PALLET: "per pallet", WHOLE_LOT: "for the whole lot", UNIT: "per product" };

export function OfferDialog({
  listing,
  siteId,
  initialFormat,
  initialQuantity,
  reload,
  onClose,
  onDone,
}: {
  listing: MarketListing;
  siteId: SiteId;
  initialFormat: FormatKey | null;
  initialQuantity: string;
  reload: () => Promise<unknown>;
  onClose: () => void;
  onDone: (offerId: PublicId) => void;
}) {
  const formats = buyableFormats(listing).filter(isOnSale);
  const first = formats.find((item) => item.format === initialFormat) ?? formats[0];
  const [format, setFormat] = useState<FormatKey | null>(first?.format ?? null);
  const [quantity, setQuantity] = useState(first?.format === initialFormat ? initialQuantity : first ? String(firstQuantity(first)) : "");
  const [price, setPrice] = useState("");
  const [method, setMethod] = useState<DeliveryMethod | null>(only(deliveryChoices(listing)));
  const [accepted, setAccepted] = useState<ResaleLimit[]>([]);
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useAction();

  const selected = formats.find((item) => item.format === format);
  const whole = format === "WHOLE_LOT";
  const amount = whole ? 1 : Number(quantity);
  const priceMinor = parseMoneyInput(price);
  const priceOk = priceMinor !== null && priceMinor > 0;
  const quote = useQuote(
    listing.id,
    selected && amount > 0 ? { siteId, format: selected.format, quantity: amount, ...(priceOk ? { offerPriceMinor: priceMinor } : {}) } : null,
  );
  const total = quote.quote;
  const complete = priceOk && method !== null && listing.resaleLimits.every((limit) => accepted.includes(limit));

  const send = () => {
    setTried(true);
    if (!complete || !method || !selected || priceMinor === null || !total?.ok) return;
    const body = {
      siteId,
      format: selected.format,
      quantity: amount,
      ...(whole ? { expectedUnits: total.units } : {}),
      priceMinor,
      deliveryMethod: method,
      acceptedResaleLimits: accepted,
      ...(note.trim() ? { note: note.trim() } : {}),
    };
    void run("offer", body, (key) => makeOffer(listing.id, body, key), {
      onDone: (offer) => onDone(offer.id),
      onError: (e) => {
        if (!isStale(e)) return;
        quote.refresh();
        void reload();
      },
    });
  };

  if (!selected) {
    return (
      <SmDialog
        title={M13.title}
        subtitle={listing.title}
        onClose={onClose}
        footer={
          <SmButton variant="secondary" onClick={onClose}>
            {sellMoreCopy.close}
          </SmButton>
        }
      >
        <SmNotice tone="warning" title={T.nothingLeft} />
      </SmDialog>
    );
  }
  return (
    <SmDialog
      title={M13.title}
      subtitle={listing.title}
      busy={busy !== null}
      onClose={onClose}
      footer={
        <>
          <SmButton variant="secondary" onClick={onClose} disabled={busy !== null}>
            {sellMoreCopy.back}
          </SmButton>
          <SmButton busy={busy !== null} disabled={priceOk && !quote.loading && !total?.ok} onClick={send}>
            {M13.send}
          </SmButton>
        </>
      }
    >
      <RadioChips
        label={M13.by}
        required
        options={formats.map((item) => ({ key: item.format, label: FORMAT_LABEL[item.format] }))}
        value={format}
        onChange={(next) => {
          const item = formats.find((option) => option.format === next);
          setFormat(next);
          setPrice("");
          if (item) setQuantity(String(firstQuantity(item)));
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className={cn("font-saveful-semibold text-[13px] first-letter:uppercase", INK)}>{formatWord(selected.format, whole ? 1 : 2)}</span>
        {whole ? (
          <span className={cn("font-saveful-bold text-[13px]", INK)}>{listing.available.label}</span>
        ) : (
          <QuantityStepper
            label={T.quantityOf(formatWord(selected.format, 2))}
            value={quantity}
            onChange={setQuantity}
            min={firstQuantity(selected)}
            max={selected.availableQuantity}
            step={selected.multipleOf ?? 1}
          />
        )}
      </div>
      <InfoRows
        rows={[
          {
            label: M13.asking,
            value: total
              ? `${whole ? "" : `${numberText(amount)} × ${formatMoney(selected.priceMinor, total.currency)} = `}${formatMoney(total.askingMinor, total.currency)}`
              : quote.loading
                ? "…"
                : `${formatMoney(selected.priceMinor, listing.currency)} ${PER_FORMAT[selected.format]}`,
          },
        ]}
      />
      <SmField label={M13.yours(PER[selected.format])} required error={tried && !priceOk ? T.enterPrice : null}>
        {(control) => <MoneyInput {...control} currency={listing.currency} value={price} onChange={(event) => setPrice(event.target.value)} />}
      </SmField>
      <div className="flex items-baseline justify-between gap-3 rounded-[10px] bg-sell-more-tint px-3 py-2.5">
        <span className={cn("font-saveful-semibold text-[13px]", INK)}>{M13.total}</span>
        <span className="font-saveful-bold text-[18px] text-sell-more" aria-live="polite">
          {priceOk && total ? formatMoney(total.goodsMinor, total.currency) : priceOk && quote.loading ? "…" : "–"}
        </span>
      </div>
      {priceOk ? <QuoteMessages state={quote} /> : null}
      <DeliveryChoice listing={listing} value={method} onChange={setMethod} error={tried && !method ? sellMoreCopy.required : null} />
      <NoteField label={M13.message} value={note} onChange={setNote} />
      <InfoRows
        rows={[
          { label: M13.expires, value: M13.expiresValue },
          { label: M13.counters, value: M13.countersValue },
        ]}
      />
      <ResaleTicks limits={listing.resaleLimits} accepted={accepted} onChange={setAccepted} invalid={tried} />
      <p className={cn("font-saveful text-[12px] leading-[1.5]", MUTED)}>{M13.foot}</p>
      <ActionError error={error} />
    </SmDialog>
  );
}

export function NoteField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <SmField label={`${label} ${sellMoreCopy.optional}`} hint={T.noContact}>
      {(control) => <SmTextarea {...control} rows={2} maxLength={MAX_TEXT} value={value} onChange={(event) => onChange(event.target.value)} />}
    </SmField>
  );
}

export function QuestionDialog({
  listingId,
  title,
  siteId,
  onClose,
  onDone,
}: {
  listingId: PublicId;
  title: string;
  siteId: SiteId;
  onClose: () => void;
  onDone: (threadId: PublicId) => void;
}) {
  const [text, setText] = useState("");
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useAction();
  const send = () => {
    setTried(true);
    if (!text.trim()) return;
    const body = { siteId, text: text.trim() };
    void run("ask", body, (key) => askQuestion(listingId, body, key), { onDone: (thread) => onDone(thread.id) });
  };
  return (
    <SmDialog
      title={T.askTitle}
      subtitle={title}
      busy={busy !== null}
      onClose={onClose}
      footer={
        <>
          <SmButton variant="secondary" onClick={onClose} disabled={busy !== null}>
            {sellMoreCopy.cancel}
          </SmButton>
          <SmButton busy={busy !== null} onClick={send}>
            {T.askSend}
          </SmButton>
        </>
      }
    >
      <SmField label={T.askLabel} required hint={T.noContact} error={tried && !text.trim() ? T.askEmpty : null}>
        {(control) => <SmTextarea {...control} rows={4} maxLength={MAX_TEXT} value={text} onChange={(event) => setText(event.target.value)} />}
      </SmField>
      <ActionError error={error} />
    </SmDialog>
  );
}

export function FlagSavingDialog({ listingId, onClose, onDone }: { listingId: PublicId; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState("");
  const { run, busy, error } = useAction();
  const send = () => {
    const body = note.trim() ? { note: note.trim() } : {};
    void run("flag", body, () => flagSaving(listingId, body), { onDone });
  };
  return (
    <SmDialog
      title={T.flagTitle}
      subtitle={T.flagBody}
      busy={busy !== null}
      onClose={onClose}
      footer={
        <>
          <SmButton variant="secondary" onClick={onClose} disabled={busy !== null}>
            {sellMoreCopy.cancel}
          </SmButton>
          <SmButton busy={busy !== null} onClick={send}>
            {T.flagSend}
          </SmButton>
        </>
      }
    >
      <SmField label={`${T.flagNote} ${sellMoreCopy.optional}`}>
        {(control) => <SmTextarea {...control} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />}
      </SmField>
      <ActionError error={error} />
    </SmDialog>
  );
}
