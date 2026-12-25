"use client";

/** M09 Offers & enquiries: buyers' prices to answer, with the time left, and their questions. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ShieldCheck, Store } from "lucide-react";
import { card, INK, MUTED } from "@/components/savers/dashboard/kit";
import { usePolling } from "@/components/savers/ui";
import { SellMoreGate } from "@/components/sell-more/Gate";
import { focusRing, Loaded, Pager, SmEmpty, SmNotice, SmPage, SmPill, SubTabs, textLink, TimeLeft, useDone } from "@/components/sell-more/kit";
import { pickRows, ShowingOnly, SiteFilter, useListQuery } from "@/components/sell-more/sell/parts";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { OfferActions } from "@/components/sell-more/trade/OfferActions";
import { latestTotal, offerTone } from "@/components/sell-more/trade/OffersScreen";
import { ThreadList } from "@/components/sell-more/trade/ThreadScreen";
import { useLoad } from "@/components/sell-more/useLoad";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { FORMAT_LABEL, labelOf, partyName, partyPlace } from "@/lib/sell-more/format";
import { listOffers, listThreads } from "@/lib/sellMoreApi";
import type { Offer, Paginated, SellMoreOrder } from "@/lib/sellMoreTypes";
import { formatMoneyShort } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

/** M09, verbatim. */
const M09 = {
  title: "Offers & enquiries",
  offers: "Offers",
  questions: "Questions",
  verified: "Verified business",
  asking: "Asking",
  offer: "Offer",
  foot: "Offers expire after 24 hours unless you change this. Stock in an open offer is held until it expires.",
};
const T = sellMoreCopy.enquiries;
const O = sellMoreCopy.offers;
type Tab = "offers" | "questions" | "closed";

export function EnquiriesScreen() {
  const ws = useSellMore();
  const router = useRouter();
  const query = useListQuery("/enquiries");
  const asked = query.get("tab");
  const tab: Tab = asked === "questions" || asked === "closed" ? asked : "offers";
  const { siteId, page } = query;
  // "See offers" of one listing.
  const listing = query.get("listing");
  const filter = { siteId, ...(listing ? { listingId: listing } : {}) };
  // "Offers to answer" on D08: without the ones that wait for the buyer.
  const onlyMine = tab === "offers" && query.get("show") === "answer";
  const open = useLoad(
    ws.setup && tab === "offers" ? `open|${siteId ?? ""}|${listing ?? ""}|${page}|${onlyMine ? "answer" : ""}` : null,
    () =>
      onlyMine
        ? pickRows<Offer, Paginated<Offer>>((paging) => listOffers({ role: "SELLER", state: "OPEN", ...filter, ...paging }), (offer) => offer.turn === "SELLER")
        : listOffers({ role: "SELLER", state: "OPEN", ...filter, page }),
    { keepPrevious: true },
  );
  const closed = useLoad(ws.setup && tab === "closed" ? `closed|${siteId ?? ""}|${listing ?? ""}|${page}` : null, () => listOffers({ role: "SELLER", state: "CLOSED", ...filter, page }), { keepPrevious: true });
  // The number on "Questions" (M09); a failure only leaves the number out.
  const questions = useLoad(ws.setup ? `questions|${siteId ?? ""}` : null, () => listThreads({ role: "SELLER", siteId, page: 1 }), { keepPrevious: true });
  usePolling(() => void open.reload(), 30000, open.data !== null);
  const [done, setDone] = useDone(9000);
  const count = (text: string, n: number | undefined) => (typeof n === "number" ? `${text} (${n})` : text);
  const pageTo = (next: number) => query.set({ page: next > 1 ? next : null });

  return (
    <SmPage
      crumbs={[{ label: sellMoreCopy.dashboard, href: ws.homeHref }, { label: sellMoreCopy.nav.label, href: ws.href() }, { label: M09.title }]}
      title={M09.title}
      actions={<SiteFilter siteId={siteId} onChange={(site) => query.set({ site })} />}
    >
      <SellMoreGate need="trade">
        <SubTabs
          label={M09.title}
          tabs={[
            { key: "offers", label: count(M09.offers, open.data?.pagination.total) },
            { key: "questions", label: count(M09.questions, questions.data?.pagination.total) },
            { key: "closed", label: T.closed },
          ]}
          value={tab}
          onChange={(next) => query.set({ tab: next === "offers" ? null : next, show: null })}
        />
        {onlyMine ? <ShowingOnly label={sellMoreCopy.reports.showingAnswer} onClear={() => query.set({ show: null })} /> : null}
        {listing && tab !== "questions" ? <ShowingOnly label={T.ofListing} onClear={() => query.set({ listing: null })} /> : null}
        {done ? <SmNotice tone="success" title={done} /> : null}
        {tab === "questions" ? <ThreadList side="SELLER" siteId={siteId} page={page} onPage={pageTo} /> : null}
        {tab === "offers" ? (
          <Loaded state={open}>
            {(data) => (
              <div className={cn("flex flex-col gap-3 transition-opacity motion-reduce:transition-none", open.loading && "opacity-60")}>
                {data.rows.length ? (
                  <ul className="grid gap-3 lg:grid-cols-2">
                    {data.rows.map((offer) => (
                      <OfferCard
                        key={offer.id}
                        offer={offer}
                        reload={open.reload}
                        onOffer={(message) => {
                          setDone(message);
                          void open.reload();
                        }}
                        onOrder={(order) => router.push(ws.href(`/orders/${encodeURIComponent(order.id)}?done=accepted`))}
                      />
                    ))}
                  </ul>
                ) : (
                  <SmEmpty title={T.emptyOffers}>{T.emptyOffersBody}</SmEmpty>
                )}
                <Pager pagination={data.pagination} onPage={pageTo} />
                <p className={cn("text-center font-saveful text-[11.5px] leading-[1.45]", MUTED)}>{M09.foot}</p>
              </div>
            )}
          </Loaded>
        ) : null}
        {tab === "closed" ? (
          <Loaded state={closed}>
            {(data) => (
              <div className={cn("flex flex-col gap-3 transition-opacity motion-reduce:transition-none", closed.loading && "opacity-60")}>
                {data.rows.length ? (
                  <ul className="grid gap-3 lg:grid-cols-2">
                    {data.rows.map((offer) => (
                      <OfferCard key={offer.id} offer={offer} reload={closed.reload} onOffer={setDone} onOrder={() => undefined} />
                    ))}
                  </ul>
                ) : (
                  <SmEmpty title={T.emptyClosed} />
                )}
                <Pager pagination={data.pagination} onPage={pageTo} />
              </div>
            )}
          </Loaded>
        ) : null}
      </SellMoreGate>
    </SmPage>
  );
}

function OfferCard({
  offer,
  reload,
  onOffer,
  onOrder,
}: {
  offer: Offer;
  reload: () => Promise<unknown>;
  onOffer: (message: string) => void;
  onOrder: (order: SellMoreOrder) => void;
}) {
  const ws = useSellMore();
  const open = offer.status === "OPEN";
  const mine = open && offer.turn === "SELLER";
  const total = latestTotal(offer);
  const money = (minor: number) => formatMoneyShort(minor, offer.currency);
  const note = offer.rounds[offer.rounds.length - 1]?.note;
  const place = offer.other.hidden ? "" : partyPlace(offer.other);
  const href = ws.href(`/enquiries/${encodeURIComponent(offer.id)}`);
  const what = offer.format === "WHOLE_LOT" ? `${FORMAT_LABEL.WHOLE_LOT} · ${offer.quantity.label} ${offer.title}` : `${offer.quantity.label} ${offer.title}`;
  return (
    <li className={cn(card, "flex min-w-0 flex-col gap-2.5 p-3.5", mine && "border-sell-more-border bg-sell-more-tint")}>
      <div className="flex items-start gap-2.5">
        <span aria-hidden className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-sell-more", mine ? "bg-white" : "bg-sell-more-tint")}>
          <Store className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className={cn("break-words font-saveful-bold text-[13.5px] leading-[1.35]", INK)}>{[partyName(offer.other), place].filter(Boolean).join(" · ")}</p>
          {offer.other.verified ? (
            <p className="flex items-center gap-1 font-saveful-semibold text-[11.5px] text-saveful-green">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
              {M09.verified}
            </p>
          ) : null}
        </div>
        {open ? <TimeLeft deadline={offer.deadline} /> : <SmPill tone={offerTone(offer.status)}>{labelOf(O.status, offer.status)}</SmPill>}
      </div>
      <Link href={href} className={cn("break-words rounded-[4px] font-saveful-semibold text-[13px] leading-[1.4] hover:underline", INK, focusRing)}>
        {what}
      </Link>
      <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
        <p className="flex flex-col">
          <span className={cn("font-saveful text-[11.5px]", MUTED)}>{M09.asking}</span>
          <s className={cn("font-saveful-semibold text-[14px]", MUTED)}>{money(offer.askingMinor)}</s>
        </p>
        <ArrowRight className={cn("mb-1 h-4 w-4", MUTED)} aria-hidden />
        <p className="flex flex-col">
          <span className={cn("font-saveful text-[11.5px]", MUTED)}>{M09.offer}</span>
          <span className="font-saveful-bold text-[19px] leading-[1.2] text-sell-more">{total === null ? "–" : money(total)}</span>
        </p>
        <span className={cn("ml-auto font-saveful text-[11.5px]", MUTED)}>{O.roundOf(offer.round, offer.maxRounds)}</span>
      </div>
      {note ? <p className={cn("line-clamp-3 break-words font-saveful text-[12.5px] leading-[1.45]", INK)}>{`“${note}”`}</p> : null}
      {open && !mine ? <p className={cn("font-saveful-semibold text-[12px]", MUTED)}>{O.theirAnswer}</p> : null}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        <OfferActions offer={offer} side="SELLER" small reload={reload} onOffer={(_, message) => onOffer(message)} onOrder={onOrder} />
        <Link href={href} className={cn(textLink, "ml-auto")} aria-label={`${T.see}: ${what}`}>
          {T.see}
        </Link>
      </div>
    </li>
  );
}
