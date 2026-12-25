"use client";

/** One offer: what is asked and offered, whose turn it is, how long is left, and every round so far. */
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { card, INK, LINE, MUTED } from "@/components/savers/dashboard/kit";
import { usePolling } from "@/components/savers/ui";
import { SellMoreGate } from "@/components/sell-more/Gate";
import {
  InfoRows,
  Loaded,
  PartyLine,
  ProductImage,
  SmLink,
  SmNotice,
  SmPage,
  SmPill,
  SmSection,
  TimeLeft,
  useDone,
} from "@/components/sell-more/kit";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { OfferActions } from "@/components/sell-more/trade/OfferActions";
import { latestTotal, offerTone } from "@/components/sell-more/trade/OffersScreen";
import { useLoad } from "@/components/sell-more/useLoad";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { labelOf, momentText, PER_FORMAT } from "@/lib/sell-more/format";
import { getOffer } from "@/lib/sellMoreApi";
import type { Offer, TradeRole } from "@/lib/sellMoreTypes";
import { formatMoney } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.offers;

export function OfferScreen({ id, side }: { id: string; side: TradeRole }) {
  const ws = useSellMore();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const buyer = side === "BUYER";
  const state = useLoad(ws.setup ? `offer-${id}` : null, () => getOffer(id));
  usePolling(() => void state.reload(), 30000, state.data !== null);
  const offer = state.data;
  const list = ws.href(buyer ? "/offers" : "/enquiries");
  const listLabel = buyer ? T.buyerTitle : sellMoreCopy.nav.offers;
  const [done, setDone] = useDone(9000);
  const message = done ?? (params.get("done") === "sent" && offer?.status === "OPEN" ? T.sent : null);

  return (
    <SmPage
      crumbs={[
        { label: sellMoreCopy.dashboard, href: ws.homeHref },
        { label: sellMoreCopy.nav.label, href: ws.href() },
        { label: listLabel, href: list },
        { label: offer?.title ?? T.offer },
      ]}
      title={offer?.title ?? T.offer}
      subtitle={offer ? <PartyLine party={offer.other} /> : null}
      actions={
        offer ? (
          <>
            <SmPill tone={offerTone(offer.status)}>{labelOf(T.status, offer.status)}</SmPill>
            {offer.status === "OPEN" ? <TimeLeft deadline={offer.deadline} /> : null}
          </>
        ) : null
      }
    >
      <SellMoreGate need="trade">
        <Loaded state={state} back={{ href: list, label: T.back }}>
          {(data) => (
            <>
              {message ? <SmNotice tone="success" title={message} /> : null}
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
                <div className="flex min-w-0 flex-1 flex-col gap-3">
                  <Summary offer={data} />
                  <Rounds offer={data} side={side} />
                </div>
                <section aria-label={T.offer} className={cn(card, "flex w-full shrink-0 flex-col gap-2 p-3.5 lg:w-[300px]")}>
                  {data.status === "OPEN" ? (
                    <p className={cn("font-saveful-semibold text-[13px] leading-[1.4]", INK)}>{data.turn === side ? T.yourAnswer : T.theirAnswer}</p>
                  ) : null}
                  <OfferActions
                    offer={data}
                    side={side}
                    startWith={params.get("do") === "accept" ? "accept" : null}
                    reload={state.reload}
                    onOffer={(next, text) => {
                      state.setData(next);
                      setDone(text);
                      if (params.toString()) router.replace(pathname ?? list, { scroll: false });
                    }}
                    onOrder={(order) => router.push(ws.href(`/${buyer ? "purchases" : "orders"}/${encodeURIComponent(order.id)}?done=accepted`))}
                  />
                  {data.orderId ? (
                    <SmLink href={ws.href(`/${buyer ? "purchases" : "orders"}/${encodeURIComponent(data.orderId)}`)}>{T.seeOrder}</SmLink>
                  ) : null}
                  <SmLink variant="secondary" href={ws.href(`/${buyer ? "market" : "listings"}/${encodeURIComponent(data.listingId)}`)}>
                    {T.seeListing}
                  </SmLink>
                </section>
              </div>
            </>
          )}
        </Loaded>
      </SellMoreGate>
    </SmPage>
  );
}

function Summary({ offer }: { offer: Offer }) {
  const total = latestTotal(offer) ?? offer.currentMinor;
  const money = (minor: number) => formatMoney(minor, offer.currency);
  /** "$360.00 · $12.00 a carton": both numbers are the server's. */
  const withPrice = (totalMinor: number, priceMinor: number | undefined) =>
    priceMinor === undefined || offer.format === "WHOLE_LOT" ? money(totalMinor) : `${money(totalMinor)} · ${money(priceMinor)} ${PER_FORMAT[offer.format]}`;
  return (
    <SmSection title={T.offer} action={<span className={cn("font-saveful-semibold text-[11px]", MUTED)}>{T.roundOf(offer.round, offer.maxRounds)}</span>}>
      <div className="flex items-start gap-3">
        <ProductImage url={offer.imageUrl} className={cn("h-14 w-14 border bg-white", LINE)} />
        <div className="min-w-0 flex-1">
          <InfoRows
            rows={[
              { label: sellMoreCopy.order.quantity, value: offer.quantity.label },
              { label: T.asking, value: withPrice(offer.askingMinor, offer.askingPriceMinor) },
              { label: T.now, value: <span className="font-saveful-bold text-[15px] text-sell-more">{withPrice(total, offer.currentPriceMinor)}</span> },
            ]}
          />
        </div>
      </div>
    </SmSection>
  );
}

function Rounds({ offer, side }: { offer: Offer; side: TradeRole }) {
  return (
    <SmSection title={T.history}>
      <ol className="flex flex-col">
        {[...offer.rounds].reverse().map((round) => (
          <li key={`${round.at}-${round.by}`} className={cn("flex flex-col gap-1 border-t py-2.5 first:border-t-0", LINE)}>
            <span className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className={cn("font-saveful-semibold text-[13px]", INK)}>
                {round.by === side ? T.you : round.by === "SELLER" ? T.seller : T.buyer}
                <span className={cn("ml-2 font-saveful text-[11.5px]", MUTED)}>{momentText(round.at)}</span>
              </span>
              <span className={cn("font-saveful-bold text-[13px]", INK)}>
                {`${formatMoney(round.priceMinor, offer.currency)} ${PER_FORMAT[offer.format]} · ${formatMoney(round.totalMinor, offer.currency)}`}
              </span>
            </span>
            {round.note ? <p className={cn("whitespace-pre-wrap break-words font-saveful text-[12.5px] leading-[1.5]", INK)}>{round.note}</p> : null}
          </li>
        ))}
      </ol>
    </SmSection>
  );
}
