"use client";

/** Offers of one side: the buyer's "Offers" tab (D10) and, for the seller, part of "Offers & enquiries" (M09). */
import { useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { card } from "@/components/savers/dashboard/kit";
import { usePolling } from "@/components/savers/ui";
import { TradeRow } from "@/components/sell-more/buy/PurchasesScreen";
import { SellMoreGate } from "@/components/sell-more/Gate";
import { Loaded, Pager, SmEmpty, SmLink, SmPage, SmPill, SubTabs, TimeLeft, type SmTone } from "@/components/sell-more/kit";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { BuyTabs } from "@/components/sell-more/trade/BuyTabs";
import { ThreadList } from "@/components/sell-more/trade/ThreadScreen";
import { useLoad } from "@/components/sell-more/useLoad";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { labelOf, partyName, partyPlace } from "@/lib/sell-more/format";
import { listOffers } from "@/lib/sellMoreApi";
import type { Offer, OfferStatus } from "@/lib/sellMoreTypes";
import { formatMoneyShort } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.offers;

type OfferTab = "open" | "closed" | "questions";

export const offerTone = (status: OfferStatus): SmTone =>
  status === "ACCEPTED" ? "green" : status === "OPEN" ? "purple" : status === "DECLINED" ? "red" : "grey";
/** The total of the latest round, from the server. */
export const latestTotal = (offer: Offer): number | null => offer.rounds[offer.rounds.length - 1]?.totalMinor ?? offer.currentMinor ?? null;

export function BuyerOffersScreen() {
  const ws = useSellMore();
  const router = useRouter();
  const params = useSearchParams();
  const asked = params.get("tab");
  const tab: OfferTab = asked === "closed" || asked === "questions" ? asked : "open";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const siteId = ws.siteOnly ? ws.currentSite?.siteId : undefined;
  const load = useCallback(
    () => listOffers({ role: "BUYER", state: tab === "closed" ? "CLOSED" : "OPEN", siteId, page }),
    [tab, siteId, page],
  );
  const state = useLoad(ws.setup && tab !== "questions" ? `${tab}|${siteId ?? ""}|${page}` : null, load, { keepPrevious: true });
  usePolling(() => void state.reload(), 30000, state.data !== null);
  const go = (nextTab: OfferTab, nextPage = 1) => {
    const query = [nextTab === "open" ? "" : `tab=${nextTab}`, nextPage > 1 ? `page=${nextPage}` : ""].filter(Boolean).join("&");
    router.replace(ws.href(`/offers${query ? `?${query}` : ""}`), { scroll: false });
  };

  return (
    <SmPage
      crumbs={[{ label: sellMoreCopy.dashboard, href: ws.homeHref }, { label: sellMoreCopy.nav.label, href: ws.href() }, { label: T.buyerTitle }]}
      title={T.buyerTitle}
      subtitle={T.buyerSubtitle}
    >
      <BuyTabs value="offers" />
      <SellMoreGate need="trade">
        <SubTabs
          label={T.buyerTitle}
          tabs={[
            { key: "open", label: T.open },
            { key: "closed", label: T.closed },
            { key: "questions", label: T.questions },
          ]}
          value={tab}
          onChange={(next) => go(next)}
        />
        {tab === "questions" ? (
          <ThreadList side="BUYER" siteId={siteId} page={page} onPage={(next) => go(tab, next)} />
        ) : (
          <Loaded state={state}>
            {(data) => (
              <div className={cn("flex flex-col gap-3 transition-opacity motion-reduce:transition-none", state.loading && "opacity-60")}>
                {data.rows.length ? (
                  <ul className={cn(card, "divide-y divide-[#E6E2DA] overflow-hidden")}>
                    {data.rows.map((offer) => (
                      <OfferListRow key={offer.id} offer={offer} />
                    ))}
                  </ul>
                ) : (
                  <SmEmpty
                    title={tab === "open" ? T.emptyOpen : T.emptyClosed}
                    action={tab === "open" ? <SmLink href={ws.href("/market")}>{sellMoreCopy.purchases.find}</SmLink> : null}
                  >
                    {tab === "open" ? T.emptyOpenBuyer : null}
                  </SmEmpty>
                )}
                <Pager pagination={data.pagination} onPage={(next) => go(tab, next)} />
              </div>
            )}
          </Loaded>
        )}
      </SellMoreGate>
    </SmPage>
  );
}

function OfferListRow({ offer }: { offer: Offer }) {
  const ws = useSellMore();
  const total = latestTotal(offer);
  const open = offer.status === "OPEN";
  const mine = offer.turn === "BUYER";
  return (
    <TradeRow
      href={ws.href(`/offers/${encodeURIComponent(offer.id)}`)}
      imageUrl={offer.imageUrl}
      title={`${offer.title} · ${offer.quantity.label}`}
      meta={[partyName(offer.other), offer.other.hidden ? "" : partyPlace(offer.other)].filter(Boolean).join(" · ")}
      pill={
        <>
          <SmPill tone={open ? (mine ? "orange" : "purple") : offerTone(offer.status)}>
            {open ? (mine ? T.yourAnswer : T.theirAnswer) : labelOf(T.status, offer.status)}
          </SmPill>
          {open ? <TimeLeft deadline={offer.deadline} /> : null}
        </>
      }
      note={[total === null ? "" : formatMoneyShort(total, offer.currency), T.roundOf(offer.round, offer.maxRounds)].filter(Boolean).join(" · ")}
    />
  );
}
