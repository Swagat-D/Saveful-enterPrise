"use client";

/**
 * One listing from the buyer's side (M12), laid out for a desktop: the stock on the left, "Your order" on the right.
 * Totals, minimums and problems are the server's quote. Buttons follow the server's `actions[]`.
 */
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { MessageSquare } from "lucide-react";
import { card, INK, LINE, MUTED } from "@/components/savers/dashboard/kit";
import { BuyNowDialog, FlagSavingDialog, OfferDialog, QuestionDialog } from "@/components/sell-more/buy/BuyDialogs";
import { buyableFormats, firstQuantity, formatOptionLabel, isOnSale, QuoteMessages, useQuote } from "@/components/sell-more/buy/orderParts";
import { SellMoreGate } from "@/components/sell-more/Gate";
import {
  focusRing,
  InfoRows,
  Loaded,
  PartyLine,
  ProductImage,
  QuantityStepper,
  SmButton,
  SmLink,
  SmNotice,
  SmPage,
  SmPill,
  SmSection,
  textLink,
  useDone,
} from "@/components/sell-more/kit";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { BuyingFor } from "@/components/sell-more/trade/BuyTabs";
import { DocumentList } from "@/components/sell-more/trade/Documents";
import { useLoad } from "@/components/sell-more/useLoad";
import { useTaxonomy } from "@/components/savers/hooks";
import { allergenLabel } from "@/lib/savers/taxonomy";
import { can } from "@/lib/sell-more/actions";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { dayText, formatWord, labelOf, numberText, pickupTimesText, priceText, RESALE_LABEL } from "@/lib/sell-more/format";
import { getMarketListing } from "@/lib/sellMoreApi";
import type { FormatKey, MarketListing, SaleComparison } from "@/lib/sellMoreTypes";
import { formatMoney, formatMoneyShort } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

/** M12, verbatim. */
export const M12 = {
  buyBy: "Buy by",
  min: (n: number) => `min. ${numberText(n)}`,
  below: (percent: number, what: string) => `${percent}% below ${what}`,
  wrong: "This saving looks wrong?",
  order: "Your order",
  pickup: "Pickup",
  freight: "Freight",
  storage: "Storage",
  until: "Available until",
  resale: "Resale",
  documents: "Spec sheet and documents",
  buy: "Buy Now",
  gst: "+ GST",
  offer: "Make an offer",
  ask: "Ask a question",
  foot: (hours: number) => `The seller confirms within ${hours} hours. You pay the seller directly on their invoice.`,
};
const T = sellMoreCopy.buy;

export function comparisonText(type: SaleComparison): string {
  return type === "LAST_INVOICE" ? "last invoice price" : type === "LIST_PRICE" ? "list price" : "normal wholesale price";
}

export function MarketListingScreen({ id }: { id: string }) {
  const ws = useSellMore();
  const siteId = ws.currentSite?.siteId;
  const ready = ws.setup !== null;
  const state = useLoad(ready ? `${id}|${siteId ?? ""}` : null, () => getMarketListing(id, { siteId }));
  const listing = state.data;
  return (
    <SmPage
      crumbs={[
        { label: sellMoreCopy.dashboard, href: ws.homeHref },
        { label: sellMoreCopy.nav.label, href: ws.href() },
        { label: sellMoreCopy.nav.market, href: ws.href("/market") },
        { label: listing?.title ?? T.listing },
      ]}
      title={listing?.title ?? T.listing}
      subtitle={listing ? <PartyLine party={listing.seller} distanceKm={listing.distanceKm} /> : null}
      actions={<BuyingFor />}
    >
      <SellMoreGate need="buy">
        <Loaded state={state} rows={6} back={{ href: ws.href("/market"), label: T.backToMarket }}>
          {(data) => <ListingView key={`${data.id}-${siteId ?? ""}`} listing={data} reload={state.reload} />}
        </Loaded>
      </SellMoreGate>
    </SmPage>
  );
}

type OpenDialog = "buy" | "offer" | "question" | "flag" | null;

function ListingView({ listing, reload }: { listing: MarketListing; reload: () => Promise<MarketListing | null> }) {
  const ws = useSellMore();
  const router = useRouter();
  const params = useSearchParams();
  const taxonomy = useTaxonomy(ws.currentSite?.siteId ?? null);
  const formats = buyableFormats(listing);
  const firstOnSale = formats.find(isOnSale) ?? formats[0];
  const [format, setFormat] = useState<FormatKey | null>(firstOnSale?.format ?? null);
  const [quantity, setQuantity] = useState(firstOnSale ? String(firstQuantity(firstOnSale)) : "");
  const canOffer = can(listing, "OFFER");
  const [dialog, setDialog] = useState<OpenDialog>(params.get("do") === "offer" && canOffer ? "offer" : null);
  const [done, setDone] = useDone(10000);

  const selected = formats.find((item) => item.format === format);
  const amount = Number(quantity);
  const siteId = ws.currentSite?.siteId;
  const quote = useQuote(
    listing.id,
    siteId && selected && isOnSale(selected) && amount > 0 ? { siteId, format: selected.format, quantity: amount } : null,
  );
  const currency = listing.currency;
  const whole = selected?.format === "WHOLE_LOT";
  const canBuy = can(listing, "BUY_NOW");
  const goods = quote.quote ? formatMoneyShort(quote.quote.goodsMinor, currency) : null;

  const pick = (next: FormatKey) => {
    const item = formats.find((option) => option.format === next);
    setFormat(next);
    if (item) setQuantity(String(firstQuantity(item)));
  };

  return (
    <>
      {done ? <SmNotice tone="success" title={done} /> : null}
      {listing.myOpenOfferId ? (
        <SmNotice
          title={T.openOffer}
          action={
            <SmLink small variant="outline" href={ws.href(`/offers/${encodeURIComponent(listing.myOpenOfferId)}`)}>
              {T.seeOffer}
            </SmLink>
          }
        />
      ) : null}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <section className={cn(card, "flex flex-wrap items-start gap-4 p-4")}>
            <ProductImage url={listing.imageUrl ?? listing.product.imageUrl} className={cn("h-[132px] w-[132px] border bg-white", LINE)} />
            <div className="flex min-w-0 flex-1 basis-[220px] flex-col gap-2">
              <PartyLine party={listing.seller} distanceKm={listing.distanceKm} className="text-[12.5px]" />
              {listing.seller.hidden ? <p className={cn("font-saveful text-[11.5px] leading-[1.4]", MUTED)}>{sellMoreCopy.hiddenSeller}</p> : null}
              <div className="flex flex-wrap gap-1.5">
                <SmPill tone="purple">{listing.product.storageNotes ?? labelOf({}, listing.storage)}</SmPill>
                {listing.foodDateLabel ? <SmPill tone="grey">{listing.foodDateLabel}</SmPill> : null}
                {listing.conditionNote ? <SmPill tone="grey">{listing.conditionNote}</SmPill> : null}
                <SmPill tone="grey">{listing.available.label}</SmPill>
                {listing.product.allergens.length ? (
                  <SmPill tone="orange">{T.contains(listing.product.allergens.map((key) => allergenLabel(key, taxonomy).toLowerCase()).join(", "))}</SmPill>
                ) : null}
              </div>
              {can(listing, "QUESTION") ? (
                <div>
                  <SmButton small variant="secondary" icon={<MessageSquare className="h-3.5 w-3.5" aria-hidden />} onClick={() => setDialog("question")}>
                    {M12.ask}
                  </SmButton>
                </div>
              ) : null}
            </div>
          </section>

          <SmSection
            title={M12.buyBy}
            action={
              listing.saving.shown && listing.saving.percent ? (
                <SmPill tone="green">{M12.below(listing.saving.percent, comparisonText(listing.saving.comparisonType))}</SmPill>
              ) : null
            }
          >
            <fieldset>
              <legend className="sr-only">{M12.buyBy}</legend>
              <div className="flex flex-col gap-2">
                {formats.map((item) => {
                  const on = isOnSale(item);
                  const checked = item.format === format;
                  return (
                    <label
                      key={item.format}
                      className={cn(
                        "flex items-center gap-3 rounded-[10px] border px-3 py-2.5 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-sell-more/40 motion-reduce:transition-none",
                        checked ? "border-sell-more-border bg-sell-more-tint" : cn(LINE, "bg-white"),
                        on ? "cursor-pointer" : "cursor-not-allowed opacity-60",
                      )}
                    >
                      <input
                        type="radio"
                        name="buy-format"
                        checked={checked}
                        disabled={!on}
                        onChange={() => pick(item.format)}
                        className="h-4 w-4 shrink-0 accent-sell-more"
                      />
                      <span className={cn("min-w-0 flex-1 font-saveful-semibold text-[13px] leading-[1.35]", INK)}>
                        {formatOptionLabel(item.format, item.unitsPer, listing)}
                      </span>
                      <span className={cn("shrink-0 font-saveful text-[12px]", MUTED)}>
                        {on ? (item.format !== "WHOLE_LOT" && item.minQuantity ? M12.min(item.minQuantity) : null) : T.notNow}
                      </span>
                      <span className="min-w-[80px] shrink-0 text-right font-saveful-bold text-[14px] text-sell-more">
                        {item.status === "PRICE_NEEDED" || item.priceMinor === null ? "–" : priceText(item.priceMinor, currency)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
            {listing.saving.shown && can(listing, "FLAG_SAVING") && !listing.alreadyFlagged ? (
              <button type="button" onClick={() => setDialog("flag")} className={cn("mt-2.5 rounded-[4px] font-saveful-semibold text-[12px] text-[#5E5966] underline", focusRing)}>
                {M12.wrong}
              </button>
            ) : null}
            {listing.alreadyFlagged ? <p className={cn("mt-2.5 font-saveful text-[12px]", MUTED)}>{T.flagged}</p> : null}
          </SmSection>

          <SmSection title={T.details}>
            <InfoRows
              rows={[
                { label: M12.pickup, value: [listing.pickup?.suburb, pickupTimesText(listing.pickup?.times)].filter((text) => text && text !== "–").join(" · ") || "–" },
                { label: M12.freight, value: listing.freightText },
                { label: M12.storage, value: listing.storageText },
                listing.loadingNotes ? { label: T.loading, value: listing.loadingNotes } : null,
                { label: M12.until, value: dayText(listing.availableUntil, { year: true }) },
                listing.resaleLimits.length
                  ? { label: M12.resale, value: listing.resaleLimits.map((limit) => labelOf(RESALE_LABEL, limit)).join(", ") }
                  : null,
              ]}
            />
          </SmSection>

          {listing.documents.length ? (
            <SmSection title={M12.documents}>
              <DocumentList documents={listing.documents} />
            </SmSection>
          ) : null}
        </div>

        <aside className="w-full shrink-0 lg:sticky lg:top-[112px] xl:top-[72px] lg:w-[320px]">
          <SmSection title={M12.order}>
            {selected && isOnSale(selected) ? (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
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
                      invalid={Boolean(quote.quote && !quote.quote.ok)}
                    />
                  )}
                </div>
                <div className={cn("flex items-baseline justify-between gap-3 border-t pt-3", LINE)}>
                  <span className={cn("font-saveful text-[13px]", INK)}>
                    {whole ? formatOptionLabel("WHOLE_LOT", 0, listing) : `${numberText(amount || 0)} × ${formatMoney(selected.priceMinor, currency)}`}
                  </span>
                  <span className="font-saveful-bold text-[18px] text-sell-more" aria-live="polite" aria-busy={quote.loading || undefined}>
                    {quote.quote ? formatMoney(quote.quote.goodsMinor, currency) : quote.loading ? "…" : "–"}
                  </span>
                </div>
                {amount > 0 ? <QuoteMessages state={quote} /> : <p className="font-saveful text-[12px] text-[#9A4A00]">{T.enterQuantity}</p>}
                <div className="flex flex-col gap-2 pt-1">
                  {canBuy ? (
                    <SmButton className="h-10 w-full text-[13.5px]" disabled={!quote.quote?.ok} onClick={() => setDialog("buy")}>
                      {goods ? `${M12.buy} · ${goods} ${M12.gst}` : M12.buy}
                    </SmButton>
                  ) : null}
                  {canOffer ? (
                    <SmButton variant="outline" className="h-10 w-full text-[13.5px]" onClick={() => setDialog("offer")}>
                      {M12.offer}
                    </SmButton>
                  ) : null}
                  {!canBuy && !canOffer ? <p className={cn("font-saveful text-[12px] leading-[1.45]", MUTED)}>{ws.viewOnly ? sellMoreCopy.gate.viewOnly : T.cantBuy}</p> : null}
                </div>
                {canBuy ? <p className={cn("text-center font-saveful text-[11.5px] leading-[1.45]", MUTED)}>{M12.foot(listing.sellerAnswersWithinHours)}</p> : null}
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <p className={cn("font-saveful text-[12.5px] leading-[1.5]", MUTED)}>{T.nothingLeft}</p>
                <button type="button" onClick={() => void reload()} className={cn(textLink, "self-start")}>
                  {T.checkAgain}
                </button>
              </div>
            )}
          </SmSection>
        </aside>
      </div>

      {dialog === "buy" && selected && isOnSale(selected) && quote.quote && siteId ? (
        <BuyNowDialog
          listing={listing}
          siteId={siteId}
          siteName={ws.currentSite?.name ?? ""}
          format={selected.format}
          quantity={whole ? 1 : amount}
          reload={reload}
          onClose={() => setDialog(null)}
          onDone={(orderId) => router.push(ws.href(`/purchases/${encodeURIComponent(orderId)}?done=requested`))}
        />
      ) : null}
      {dialog === "offer" && siteId ? (
        <OfferDialog
          listing={listing}
          siteId={siteId}
          initialFormat={selected && isOnSale(selected) ? selected.format : null}
          initialQuantity={quantity}
          reload={reload}
          onClose={() => setDialog(null)}
          onDone={(offerId) => router.push(ws.href(`/offers/${encodeURIComponent(offerId)}?done=sent`))}
        />
      ) : null}
      {dialog === "question" && siteId ? (
        <QuestionDialog
          listingId={listing.id}
          title={listing.title}
          siteId={siteId}
          onClose={() => setDialog(null)}
          onDone={(threadId) => router.push(ws.href(`/threads/${encodeURIComponent(threadId)}?done=asked`))}
        />
      ) : null}
      {dialog === "flag" ? (
        <FlagSavingDialog
          listingId={listing.id}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            setDone(T.flagDone);
            void reload();
          }}
        />
      ) : null}
    </>
  );
}
