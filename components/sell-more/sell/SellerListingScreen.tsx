"use client";

/** One published listing of the seller: what is left, how it is sold, and the next step from the server's `actions[]`. */
import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { card, INK, LINE, MUTED } from "@/components/savers/dashboard/kit";
import { usePolling } from "@/components/savers/ui";
import { comparisonText } from "@/components/sell-more/buy/ListingScreen";
import { SellMoreGate } from "@/components/sell-more/Gate";
import {
  ActionError,
  ConfirmStep,
  InfoRows,
  Loaded,
  MoneyInput,
  ProductImage,
  SmButton,
  SmDialog,
  SmField,
  SmLink,
  SmLoading,
  SmNotice,
  SmPage,
  SmPill,
  SmSection,
  useDone,
} from "@/components/sell-more/kit";
import { BUYER_CAN } from "@/components/sell-more/sell/ListPricingStep";
import { listingTone, M08 } from "@/components/sell-more/sell/ListingsScreen";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { useAction } from "@/components/sell-more/useAction";
import { useLoad } from "@/components/sell-more/useLoad";
import { parseMoneyInput } from "@/lib/savers/listingForm";
import { can } from "@/lib/sell-more/actions";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { isStale } from "@/lib/sell-more/errors";
import {
  dayText,
  DELIVERY_LABEL,
  foodDateText,
  FORMAT_LABEL,
  FORMAT_ORDER,
  FREIGHT_LABEL,
  formatCount,
  labelOf,
  PER_FORMAT,
  pickupTimesText,
  priceText,
  RESALE_LABEL,
  STATE_NAME,
} from "@/lib/sell-more/format";
import { changeListingState, getSellerListing, setWholeLotPrice } from "@/lib/sellMoreApi";
import type { SellerListing } from "@/lib/sellMoreTypes";
import { formatMoneyShort, percent } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.listings;
const L = sellMoreCopy.listing;
type Step = "pause" | "end" | "price";
type Props = { listing: SellerListing; onDone: (listing: SellerListing, message: string) => void; reload: () => Promise<unknown> };

export function SellerListingScreen({ id }: { id: string }) {
  const ws = useSellMore();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const state = useLoad(ws.setup ? `listing-${id}` : null, () => getSellerListing(id));
  usePolling(() => void state.reload(), 30000, state.data !== null);
  const listing = state.data;
  const [done, setDone] = useDone(9000);
  const list = ws.href("/listings");
  const draft = listing?.status === "DRAFT";
  const draftHref = ws.href(`/list/${encodeURIComponent(id)}`);
  useEffect(() => {
    if (draft) router.replace(draftHref);
  }, [draft, draftHref, router]);

  const arrived = params.get("done");
  const title = listing ? listing.product.name : "";
  const scheduled = listing?.status === "SCHEDULED";
  const show = (next: SellerListing, message: string) => {
    state.setData(next);
    setDone(message);
    if (params.toString() && pathname) router.replace(pathname, { scroll: false });
  };

  return (
    <SmPage
      crumbs={[
        { label: sellMoreCopy.dashboard, href: ws.homeHref },
        { label: sellMoreCopy.nav.label, href: ws.href() },
        { label: M08.title, href: list },
        { label: listing?.product.name ?? sellMoreCopy.order.listing },
      ]}
      title={listing ? `${listing.product.name} · ${listing.lot.batchNumber}` : sellMoreCopy.order.listing}
      subtitle={listing && !draft ? listing.lot.siteName : null}
      actions={listing && !draft ? <SmPill tone={listingTone(listing.status)}>{listing.statusLabel ?? labelOf({}, listing.status)}</SmPill> : null}
    >
      <SellMoreGate need="sell">
        <Loaded state={state} rows={6} back={{ href: list, label: T.back }}>
          {(data) =>
            draft ? (
              <SmLoading rows={6} />
            ) : (
              <>
                {done ? <SmNotice tone="success" title={done} /> : null}
                {!done && arrived === "published" ? (
                  <SmNotice
                    tone="success"
                    title={scheduled ? L.scheduled : L.published}
                    action={
                      <SmLink small variant="outline" href={ws.href("/list")}>
                        {L.listMore}
                      </SmLink>
                    }
                  >
                    {scheduled ? L.scheduledBody(title) : L.publishedBody(title)}
                  </SmNotice>
                ) : null}
                {!done && arrived === "saved" ? <SmNotice tone="success" title={L.changesSaved} /> : null}
                {data.status === "PAUSED" && data.pauseReason ? (
                  <SmNotice
                    tone="warning"
                    title={T.pauseReason[data.pauseReason] ?? data.statusLabel ?? ""}
                    action={
                      data.pauseReason === "FEES_OVERDUE" && ws.headOffice ? (
                        <SmLink small variant="outline" href={ws.href("/fees")}>
                          {sellMoreCopy.nav.fees}
                        </SmLink>
                      ) : null
                    }
                  />
                ) : null}
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
                  <div className="flex min-w-0 flex-1 flex-col gap-3">
                    <Stock listing={data} />
                    <HowToSell listing={data} />
                    <Delivery listing={data} />
                  </div>
                  <Side listing={data} onDone={show} reload={state.reload} start={params.get("do") === "price" ? "price" : null} />
                </div>
              </>
            )
          }
        </Loaded>
      </SellMoreGate>
    </SmPage>
  );
}

function EditLink({ listing, step, children }: { listing: SellerListing; step: number; children: string }) {
  const ws = useSellMore();
  if (!can(listing, "EDIT")) return null;
  return (
    <SmLink small variant="quiet" className="-my-1" href={ws.href(`/list/${encodeURIComponent(listing.id)}?step=${step}`)}>
      {children}
    </SmLink>
  );
}

function Stock({ listing }: { listing: SellerListing }) {
  const numbers = [
    { label: T.listed, value: listing.total.label, tone: INK },
    { label: T.available, value: listing.available.label, tone: "text-saveful-green" },
    { label: T.held, value: listing.held.label, tone: listing.held.units > 0 ? "text-[#9A4A00]" : INK },
    { label: T.sold, value: listing.sold.label, tone: listing.sold.units > 0 ? "text-sell-more" : INK },
  ];
  return (
    <SmSection title={T.stock} action={<EditLink listing={listing} step={1}>{T.editStock}</EditLink>}>
      <div className="flex items-center gap-3">
        <ProductImage url={listing.product.imageUrl} className={cn("h-14 w-14 border bg-white", LINE)} />
        <div className="min-w-0">
          <p className={cn("break-words font-saveful-bold text-[14px] leading-[1.35]", INK)}>{listing.product.name}</p>
          <p className={cn("break-words font-saveful text-[12px] leading-[1.4]", MUTED)}>{foodDateText(listing.lot)}</p>
        </div>
      </div>
      <dl className={cn("mt-3 grid grid-cols-2 gap-3 border-t pt-3 sm:grid-cols-4", LINE)}>
        {numbers.map((item) => (
          <div key={item.label} className="flex min-w-0 flex-col gap-0.5">
            <dt className={cn("font-saveful text-[11.5px]", MUTED)}>{item.label}</dt>
            <dd className={cn("break-words font-saveful-bold text-[14px] leading-[1.35]", item.tone)}>{item.value}</dd>
          </div>
        ))}
      </dl>
    </SmSection>
  );
}

function HowToSell({ listing }: { listing: SellerListing }) {
  const { currency, comparison, saving } = listing;
  const formats = FORMAT_ORDER.flatMap((key) => listing.formats.filter((item) => item.format === key && item.enabled));
  return (
    <SmSection title={T.howToSell} action={<EditLink listing={listing} step={2}>{T.editPrices}</EditLink>}>
      <ul>
        {formats.map((item) => (
          <li key={item.format} className={cn("flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-t py-2 first:border-t-0 first:pt-0", LINE)}>
            <span className={cn("min-w-0 flex-1 font-saveful-semibold text-[13px]", INK)}>{FORMAT_LABEL[item.format]}</span>
            <span className={cn("font-saveful text-[12px]", MUTED)}>
              {item.format === "WHOLE_LOT" ? listing.available.label : `min. ${formatCount(item.format, item.minQuantity ?? 1)}`}
            </span>
            {item.status === "PRICE_NEEDED" ? (
              <SmPill tone="orange">{M08.confirmPrice}</SmPill>
            ) : (
              <span className="min-w-[110px] text-right font-saveful-bold text-[13.5px] text-sell-more">
                {item.priceMinor === null ? "–" : `${priceText(item.priceMinor, currency)}${item.format === "WHOLE_LOT" ? "" : ` ${PER_FORMAT[item.format]}`}`}
              </span>
            )}
          </li>
        ))}
      </ul>
      <div className={cn("mt-1 border-t", LINE)}>
        <InfoRows
          rows={[
            { label: T.buyersCan, value: BUYER_CAN.filter((item) => listing.buyersCan.includes(item.key)).map((item) => item.label).join(", ") || "–" },
            listing.minimumOrderMinor === null ? null : { label: T.minimum, value: formatMoneyShort(listing.minimumOrderMinor, currency) },
            {
              label: T.saving,
              value:
                saving?.shown && saving.percent !== null ? (
                  <SmPill tone="green">{`${percent(saving.percent)} below ${comparisonText(saving.comparisonType)}`}</SmPill>
                ) : comparison && saving?.reason === "HIDDEN_BY_SAVEFUL" ? (
                  L.savingHidden
                ) : comparison && saving?.reason === "OVER_LIMIT" ? (
                  L.savingOver
                ) : (
                  T.noSaving
                ),
            },
          ]}
        />
      </div>
    </SmSection>
  );
}

function Delivery({ listing }: { listing: SellerListing }) {
  const zone = listing.siteTimezone;
  return (
    <SmSection title={T.delivery} action={<EditLink listing={listing} step={3}>{T.editDelivery}</EditLink>}>
      <InfoRows
        rows={[
          { label: T.runs, value: `${dayText(listing.availableFrom, { zone })} – ${dayText(listing.availableUntil, { zone, year: true })}` },
          { label: sellMoreCopy.order.pickupTimes, value: pickupTimesText(listing.pickupTimes) },
          { label: sellMoreCopy.order.delivery, value: listing.deliveryMethods.map((key) => labelOf(DELIVERY_LABEL, key)).join(", ") || "–" },
          { label: "Freight paid by", value: labelOf(FREIGHT_LABEL, listing.freightPaidBy) },
          listing.loadingNotes ? { label: sellMoreCopy.buy.loading, value: listing.loadingNotes } : null,
          { label: T.who, value: listing.buyerStates.length ? listing.buyerStates.map((state) => STATE_NAME[state] ?? state).join(", ") : T.everywhere },
          listing.resaleLimits.length ? { label: "Resale restrictions", value: listing.resaleLimits.map((key) => labelOf(RESALE_LABEL, key)).join(", ") } : null,
        ]}
      />
      {listing.hideSellerName ? (
        <p className={cn("mt-1 border-t pt-2 font-saveful text-[12px] leading-[1.45]", LINE, MUTED)}>
          {T.nameHidden}
          {listing.hiddenDescription ? `: “${listing.hiddenDescription}”.` : "."}
        </p>
      ) : null}
    </SmSection>
  );
}

function Side({ listing, onDone, reload, start }: Props & { start: Step | null }) {
  const ws = useSellMore();
  const priceNeeded = can(listing, "WHOLE_LOT_PRICE");
  const [step, setStep] = useState<Step | null>(start === "price" && !priceNeeded ? null : start);
  const { run, busy, error, clearError } = useAction();
  const wide = "h-9 w-full";
  const change = (action: "pause" | "resume" | "end", message: string) => {
    const body = { version: listing.version };
    void run(action, body, (key) => changeListingState(listing.id, action, body, key), {
      onDone: (next) => {
        setStep(null);
        onDone(next, message);
      },
      onError: (e) => {
        if (isStale(e)) void reload();
      },
    });
  };
  const open = (next: Step) => {
    clearError();
    setStep(next);
  };
  const over = listing.status === "ENDED" || listing.status === "REMOVED";
  const site = ws.siteOnly ? "" : `?site=${listing.lot.siteId}`;
  return (
    <section aria-label={sellMoreCopy.nav.label} className={cn(card, "flex w-full shrink-0 flex-col gap-2 p-3.5 lg:w-[300px]")}>
      {priceNeeded ? (
        <SmButton className={wide} onClick={() => open("price")}>
          {M08.confirmPrice}
        </SmButton>
      ) : null}
      {can(listing, "LEFTOVER") ? (
        <SmLink className={wide} href={ws.href(`/listings/${encodeURIComponent(listing.id)}/leftover`)}>
          {M08.left}
        </SmLink>
      ) : null}
      {can(listing, "RESUME") ? (
        <SmButton className={wide} busy={busy === "resume"} disabled={busy !== null} onClick={() => change("resume", T.resumed)}>
          {T.resume}
        </SmButton>
      ) : null}
      {over ? null : (
        <SmLink variant="outline" className={wide} href={ws.href(`/enquiries${site}`)}>
          {T.seeOffers}
        </SmLink>
      )}
      <SmLink variant="outline" className={wide} href={ws.href(`/orders${site}`)}>
        {T.seeOrders}
      </SmLink>
      <SmLink variant="secondary" className={wide} href={ws.href(`/inventory/lots/${encodeURIComponent(listing.lot.id)}`)}>
        {T.seeLot}
      </SmLink>
      {can(listing, "PAUSE") ? (
        <SmButton variant="secondary" className={wide} disabled={busy !== null} onClick={() => open("pause")}>
          {T.pause}
        </SmButton>
      ) : null}
      {can(listing, "END") ? (
        <SmButton variant="dangerOutline" className={wide} disabled={busy !== null} onClick={() => open("end")}>
          {T.end}
        </SmButton>
      ) : null}
      {can(listing, "RECALL") ? (
        <SmLink
          variant="quiet"
          className={cn(wide, "text-[#B3261E] hover:bg-[#FCE8E6]")}
          icon={<AlertTriangle className="h-3.5 w-3.5" aria-hidden />}
          href={ws.href(`/recalls/new?product=${encodeURIComponent(listing.product.id)}&batch=${encodeURIComponent(listing.lot.batchNumber)}`)}
        >
          {sellMoreCopy.newRecall.start}
        </SmLink>
      ) : null}
      {step === null ? <ActionError error={error} /> : null}
      {step === "pause" || step === "end" ? (
        <ConfirmStep
          title={step === "pause" ? T.pauseTitle : T.endTitle}
          confirmLabel={step === "pause" ? T.pause : T.end}
          tone={step === "pause" ? "primary" : "danger"}
          busy={busy !== null}
          error={error}
          canConfirm={can(listing, step === "pause" ? "PAUSE" : "END")}
          onConfirm={() => change(step, step === "pause" ? T.paused : T.endDone)}
          onClose={() => setStep(null)}
        >
          {step === "pause" ? T.pauseBody : T.endBody}
        </ConfirmStep>
      ) : null}
      {step === "price" ? <WholeLotPrice listing={listing} onDone={onDone} reload={reload} onClose={() => setStep(null)} /> : null}
    </section>
  );
}

/** After part of the stock is sold, the old whole-lot price no longer fits: a new one, or no whole lot any more (M08). */
function WholeLotPrice({ listing, onDone, reload, onClose }: Props & { onClose: () => void }) {
  const [price, setPrice] = useState("");
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useAction();
  const priceMinor = parseMoneyInput(price);
  const missing = priceMinor === null || priceMinor <= 0;
  const allowed = can(listing, "WHOLE_LOT_PRICE");
  const send = (name: "price" | "off") => {
    setTried(name === "price");
    if (name === "price" && (priceMinor === null || missing)) return;
    const body = name === "price" && priceMinor !== null ? { version: listing.version, priceMinor } : { version: listing.version, turnOff: true as const };
    void run(name, body, (key) => setWholeLotPrice(listing.id, body, key), {
      onDone: (next) => {
        onClose();
        onDone(next, name === "price" ? T.priceDone : T.priceTurnedOff);
      },
      onError: (e) => {
        if (isStale(e)) void reload();
      },
    });
  };
  return (
    <SmDialog
      title={T.priceTitle}
      subtitle={`${listing.product.name} · ${listing.lot.batchNumber}`}
      busy={busy !== null}
      onClose={onClose}
      footer={
        <>
          <SmButton variant="secondary" disabled={!allowed || busy !== null} busy={busy === "off"} onClick={() => send("off")}>
            {T.priceOff}
          </SmButton>
          <SmButton busy={busy === "price"} disabled={!allowed || busy !== null} onClick={() => send("price")}>
            {T.priceSave}
          </SmButton>
        </>
      }
    >
      <p className={cn("font-saveful text-[13px] leading-[1.5]", INK)}>{T.priceBody(listing.available.label)}</p>
      <SmField label={T.priceLabel} required error={tried && missing ? L.priceNeeded : null}>
        {(control) => <MoneyInput {...control} currency={listing.currency} value={price} onChange={(event) => setPrice(event.target.value)} />}
      </SmField>
      <ActionError error={error} />
    </SmDialog>
  );
}
