"use client";

/** Parts shared by the order box, Buy Now and Make an offer (M12, M13): the live quote, delivery and resale terms. */
import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { RadioChips, SmCheckbox } from "@/components/sell-more/kit";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { getSellMoreError, sellMoreErrorMessage, type SellMoreError } from "@/lib/sell-more/errors";
import { DELIVERY_LABEL_BUYER, labelOf, RESALE_LABEL } from "@/lib/sell-more/format";
import { quoteListing } from "@/lib/sellMoreApi";
import type { DeliveryMethod, FormatKey, ListingFormat, MarketListing, Quote, QuoteRequest, ResaleLimit } from "@/lib/sellMoreTypes";

export type QuoteState = { quote: Quote | null; loading: boolean; error: SellMoreError | null; refresh: () => void };

/** The server's totals for what is typed now. An answer for an older quantity is never shown as this one's. */
export function useQuote(listingId: string, body: QuoteRequest | null): QuoteState {
  const [nonce, setNonce] = useState(0);
  const key = body ? `${JSON.stringify(body)}#${nonce}` : null;
  const [answer, setAnswer] = useState<{ key: string; quote: Quote | null; error: SellMoreError | null } | null>(null);
  useEffect(() => {
    if (!key) return;
    let live = true;
    const request = JSON.parse(key.slice(0, key.lastIndexOf("#"))) as QuoteRequest;
    const id = window.setTimeout(() => {
      quoteListing(listingId, request).then(
        (quote) => live && setAnswer({ key, quote, error: null }),
        (err: unknown) => live && setAnswer({ key, quote: null, error: getSellMoreError(err) }),
      );
    }, 300);
    return () => {
      live = false;
      window.clearTimeout(id);
    };
  }, [key, listingId]);
  const current = answer && answer.key === key ? answer : null;
  return {
    quote: current?.quote ?? null,
    error: current?.error ?? null,
    loading: key !== null && current === null,
    refresh: () => setNonce((n) => n + 1),
  };
}

/** What can be bought now. */
export const buyableFormats = (listing: MarketListing): ListingFormat[] =>
  listing.formats.filter((format) => format.enabled && format.priceMinor !== null);
export const isOnSale = (format: ListingFormat | undefined): format is ListingFormat & { priceMinor: number } =>
  Boolean(format && format.status === "ACTIVE" && format.priceMinor !== null && format.availableQuantity > 0);

/** The first quantity to show: the seller's minimum, on the seller's "multiples of". The quote says if it is enough. */
export function firstQuantity(format: ListingFormat): number {
  if (format.format === "WHOLE_LOT") return 1;
  const step = Math.max(1, format.multipleOf ?? 1);
  return Math.max(step, Math.ceil(Math.max(1, format.minQuantity ?? 1) / step) * step);
}

/** "Meets the minimum of 10 cartons and $250", or what is wrong with this quantity. */
export function QuoteMessages({ state }: { state: QuoteState }) {
  const { quote, error } = state;
  if (error) {
    return (
      <p role="alert" className="flex items-start gap-1.5 font-saveful text-[12px] leading-[1.4] text-[#B3261E]">
        <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>
          {sellMoreErrorMessage(error)}{" "}
          {error.kind === "network" ? (
            <button type="button" onClick={state.refresh} className="font-saveful-semibold underline">
              {sellMoreCopy.retry}
            </button>
          ) : null}
        </span>
      </p>
    );
  }
  if (!quote) return null;
  return (
    <ul className="flex flex-col gap-1" aria-live="polite">
      {quote.problems.map((problem, index) => (
        <li key={`${problem.code}-${index}`} className="flex items-start gap-1.5 font-saveful text-[12px] leading-[1.4] text-[#9A4A00]">
          <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
          {problem.text}
        </li>
      ))}
      {quote.messages.map((message) => (
        <li key={message} className="flex items-start gap-1.5 font-saveful text-[12px] leading-[1.4] text-saveful-green">
          <CheckCircle2 className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
          {message}
        </li>
      ))}
    </ul>
  );
}

const ALL_METHODS: DeliveryMethod[] = ["BUYER_COLLECTS", "THIRD_PARTY_FREIGHT", "SELLER_DELIVERS"];
/**
 * The delivery choices of a listing. The contract's answer has only texts, but svforb also sends `deliveryMethods`.
 * Without them every choice is offered beside the seller's own words, and the server refuses one that isn't there.
 */
export const deliveryChoices = (listing: MarketListing): DeliveryMethod[] =>
  listing.deliveryMethods?.length ? listing.deliveryMethods : ALL_METHODS;

export function DeliveryChoice({
  listing,
  value,
  onChange,
  error,
}: {
  listing: MarketListing;
  value: DeliveryMethod | null;
  onChange: (method: DeliveryMethod) => void;
  error?: string | null;
}) {
  return (
    <div>
      <RadioChips
        label={sellMoreCopy.buy.delivery}
        required
        options={deliveryChoices(listing).map((key) => ({ key, label: DELIVERY_LABEL_BUYER[key] }))}
        value={value}
        onChange={onChange}
        error={error}
      />
      <p className="mt-1.5 font-saveful text-[11.5px] leading-[1.4] text-[#77727A]">{listing.freightText}</p>
    </div>
  );
}

/** "I accept the resale restriction: not for retail sale" (M13). Every limit must be ticked. */
export function ResaleTicks({
  limits,
  accepted,
  onChange,
  invalid,
}: {
  limits: ResaleLimit[];
  accepted: ResaleLimit[];
  onChange: (accepted: ResaleLimit[]) => void;
  invalid: boolean;
}) {
  if (limits.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      {limits.map((limit) => (
        <SmCheckbox
          key={limit}
          checked={accepted.includes(limit)}
          invalid={invalid && !accepted.includes(limit)}
          onChange={(on) => onChange(on ? [...accepted, limit] : accepted.filter((item) => item !== limit))}
        >
          {`I accept the resale restriction: ${labelOf(RESALE_LABEL, limit).toLowerCase()}`}
        </SmCheckbox>
      ))}
      {invalid && accepted.length < limits.length ? (
        <p role="alert" className="font-saveful text-[11.5px] leading-[1.4] text-[#B3261E]">
          {sellMoreCopy.errors.SELL_MORE_RESALE_LIMIT_REQUIRED}
        </p>
      ) : null}
    </div>
  );
}

export const formatOptionLabel = (format: FormatKey, unitsPer: number, listing: MarketListing): string => {
  switch (format) {
    case "CARTON":
      return unitsPer > 1 ? `Carton (${unitsPer})` : "Carton";
    case "PALLET": {
      const carton = listing.formats.find((item) => item.format === "CARTON");
      const cartons = carton && carton.unitsPer > 0 && unitsPer % carton.unitsPer === 0 ? unitsPer / carton.unitsPer : null;
      return cartons ? `Pallet (${cartons} cartons)` : "Pallet";
    }
    case "WHOLE_LOT":
      return `Whole lot (${listing.available.label})`;
    default:
      return "Individual product";
  }
};
