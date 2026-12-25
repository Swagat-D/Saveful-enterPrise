"use client";

/** M14 My purchases: orders with the open offers among them, and what was bought this month. */
import { useCallback, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { card, INK, LINE, MUTED } from "@/components/savers/dashboard/kit";
import { usePolling } from "@/components/savers/ui";
import { SellMoreGate } from "@/components/sell-more/Gate";
import { focusRing, Loaded, Pager, ProductImage, SmEmpty, SmLink, SmPage, SmPill, SmSection, SubTabs, useSecondsLeft } from "@/components/sell-more/kit";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { BuyTabs } from "@/components/sell-more/trade/BuyTabs";
import { orderTone } from "@/components/sell-more/trade/orderParts";
import { useLoad } from "@/components/sell-more/useLoad";
import { can } from "@/lib/sell-more/actions";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { dayText, partyName, partyPlace, timeLeftText, untilText, weightText } from "@/lib/sell-more/format";
import { listOffers, listOrders } from "@/lib/sellMoreApi";
import type { Offer, OrderRow, OrdersResponse } from "@/lib/sellMoreTypes";
import { formatMoneyShort } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

/** M14, verbatim. */
const M14 = {
  title: "My purchases",
  confirm: "Confirm delivery",
  month: "This month",
  spent: "Spent",
  food: "Food bought",
  saved: "Saved",
  accept: (price: string) => `Accept ${price}`,
  reply: "Reply",
};
const T = sellMoreCopy.purchases;
type Tab = "active" | "completed";
type Page = { orders: OrdersResponse; offers: Offer[] };

export function PurchasesScreen() {
  const ws = useSellMore();
  const router = useRouter();
  const params = useSearchParams();
  const tab: Tab = params.get("tab") === "completed" ? "completed" : "active";
  const page = Math.max(1, Number(params.get("page")) || 1);
  // A site user buys for one site; head office sees the purchases of every site it may open.
  const siteId = ws.siteOnly ? ws.currentSite?.siteId : undefined;

  const load = useCallback(async (): Promise<Page> => {
    const [orders, offers] = await Promise.all([
      listOrders({ role: "BUYER", tab: tab === "completed" ? "COMPLETED" : "ACTIVE", siteId, page }),
      // Offers are not paged with the orders, so they stand on the first page only.
      tab === "active" && page === 1 ? listOffers({ role: "BUYER", state: "OPEN", siteId }) : Promise.resolve(null),
    ]);
    return { orders, offers: offers?.rows ?? [] };
  }, [tab, siteId, page]);
  const state = useLoad(ws.setup ? `${tab}|${siteId ?? ""}|${page}` : null, load, { keepPrevious: true });
  usePolling(() => void state.reload(), 30000, state.data !== null);

  const go = (next: { tab?: Tab; page?: number }) => {
    const query = new URLSearchParams();
    if ((next.tab ?? tab) === "completed") query.set("tab", "completed");
    if (next.page && next.page > 1) query.set("page", String(next.page));
    const text = query.toString();
    router.replace(ws.href(`/purchases${text ? `?${text}` : ""}`), { scroll: false });
  };
  const counts = state.data?.orders.counts;
  // The server counts under its own keys; a tab whose number isn't there shows none.
  const count = (...keys: string[]) => {
    const found = keys.map((key) => counts?.[key]).find((value) => typeof value === "number");
    return found === undefined ? null : found;
  };
  const active = count("active", "ACTIVE");
  const completed = count("completed", "COMPLETED");
  const label = (text: string, n: number | null) => (n === null ? text : `${text} (${n})`);

  return (
    <SmPage
      crumbs={[{ label: sellMoreCopy.dashboard, href: ws.homeHref }, { label: sellMoreCopy.nav.label, href: ws.href() }, { label: M14.title }]}
      title={M14.title}
    >
      <BuyTabs value="purchases" />
      <SellMoreGate need="trade">
        <SubTabs
          label={M14.title}
          tabs={[
            { key: "active", label: label(T.active, active) },
            { key: "completed", label: label(T.completed, completed) },
          ]}
          value={tab}
          onChange={(next) => go({ tab: next })}
        />
        <Loaded state={state}>
          {(data) => {
            const nothing = data.orders.rows.length === 0 && data.offers.length === 0;
            return (
              <div className={cn("flex flex-col gap-3 transition-opacity motion-reduce:transition-none", state.loading && "opacity-60")}>
                {nothing ? (
                  <SmEmpty
                    title={tab === "active" ? T.emptyActive : T.emptyCompleted}
                    action={tab === "active" ? <SmLink href={ws.href("/market")}>{T.find}</SmLink> : null}
                  >
                    {tab === "active" ? T.emptyActiveBody : T.emptyCompletedBody}
                  </SmEmpty>
                ) : (
                  <ul className={cn(card, "divide-y divide-[#E6E2DA] overflow-hidden")}>
                    {data.offers.map((offer) => (
                      <OfferRow key={`offer-${offer.id}`} offer={offer} />
                    ))}
                    {data.orders.rows.map((order) => (
                      <PurchaseRow key={order.id} order={order} />
                    ))}
                  </ul>
                )}
                <Pager pagination={data.orders.pagination} onPage={(next) => go({ page: next })} />
                {data.orders.month ? <Month month={data.orders.month} fallback={ws.currency} /> : null}
              </div>
            );
          }}
        </Loaded>
      </SellMoreGate>
    </SmPage>
  );
}

/** One line of the list: picture, what and from whom, the next step in words, and its button. */
export function TradeRow({
  href,
  imageUrl,
  title,
  meta,
  pill,
  note,
  action,
}: {
  href: string;
  imageUrl: string | null | undefined;
  title: string;
  meta: string;
  pill: ReactNode;
  note?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <li className="relative flex flex-wrap items-center gap-x-3.5 gap-y-2.5 px-3.5 py-3 transition hover:bg-[#FCFBF8] motion-reduce:transition-none">
      <ProductImage url={imageUrl} className={cn("h-11 w-11 border bg-white", LINE)} />
      <div className="min-w-0 flex-1 basis-[220px]">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {/* The whole row opens the record; buttons stay on top of the link. */}
          <Link href={href} className={cn("break-words rounded-[4px] font-saveful-semibold text-[13.5px] leading-[1.35] before:absolute before:inset-0 before:content-['']", INK, focusRing)}>
            {title}
          </Link>
          {pill}
        </div>
        <p className={cn("mt-0.5 break-words font-saveful text-[11.5px] leading-[1.4]", MUTED)}>{meta}</p>
        {note ? <div className={cn("mt-0.5 break-words font-saveful text-[12px] leading-[1.45]", INK)}>{note}</div> : null}
      </div>
      {action ? <div className="relative flex shrink-0 flex-wrap gap-2">{action}</div> : null}
    </li>
  );
}

function PurchaseRow({ order }: { order: OrderRow }) {
  const ws = useSellMore();
  const href = ws.href(`/purchases/${encodeURIComponent(order.id)}`);
  const zone = order.siteTimezone;
  const requested = order.status === "REQUESTED";
  const note =
    requested && order.deadline
      ? T.sellerUntil(untilText(order.deadline.at, zone))
      : order.status === "DELIVERED" && order.autoConfirmsAt
        ? T.confirmBy(dayText(order.autoConfirmsAt, { zone }))
        : (order.deliveryText ?? null);
  const place = order.other?.hidden ? partyName(order.other) : [partyName(order.other), partyPlace(order.other)].filter((text) => text && text !== "–").join(", ");
  return (
    <TradeRow
      href={href}
      imageUrl={order.imageUrl}
      title={`${order.title} · ${order.quantity.label}`}
      meta={requested ? T.request : [order.reference, place].filter(Boolean).join(" · ")}
      pill={<SmPill tone={requested ? "grey" : orderTone(order.status)}>{requested ? T.awaitingSeller : order.statusLabel}</SmPill>}
      note={note}
      action={can(order, "RECEIVE") ? <SmLink small href={`${href}?do=receive`}>{M14.confirm}</SmLink> : null}
    />
  );
}

function OfferRow({ offer }: { offer: Offer }) {
  const ws = useSellMore();
  const seconds = useSecondsLeft(offer.deadline);
  const left = seconds === null ? "" : timeLeftText(seconds);
  const href = ws.href(`/offers/${encodeURIComponent(offer.id)}`);
  const countered = offer.turn === "BUYER";
  const mine = [...offer.rounds].reverse().find((round) => round.by === "BUYER");
  const total = (minor: number) => formatMoneyShort(minor, offer.currency);
  // `currentMinor` is the price now; the total of the latest round is the server's.
  const latest = offer.rounds[offer.rounds.length - 1]?.totalMinor ?? null;
  return (
    <TradeRow
      href={href}
      imageUrl={offer.imageUrl}
      title={`${offer.title} · ${offer.quantity.label}`}
      meta={mine ? T.offerFor(total(mine.totalMinor), offer.quantity.label) : partyName(offer.other)}
      pill={<SmPill tone={countered ? "purple" : "grey"}>{countered ? T.yourTurn : T.awaitingSeller}</SmPill>}
      note={countered && latest !== null ? T.counteredAt(total(latest), left) : left ? T.waitingOffer(left) : null}
      action={
        countered && can(offer, "ACCEPT") && latest !== null ? (
          <>
            <SmLink small href={`${href}?do=accept`}>
              {M14.accept(total(latest))}
            </SmLink>
            <SmLink small variant="outline" href={href}>
              {M14.reply}
            </SmLink>
          </>
        ) : null
      }
    />
  );
}

function Month({ month, fallback }: { month: NonNullable<OrdersResponse["month"]>; fallback: string }) {
  const currency = month.currency ?? fallback;
  const items = [
    { label: M14.spent, value: formatMoneyShort(month.spentMinor, currency), className: "text-sell-more" },
    { label: M14.food, value: weightText(month.foodBoughtKg), className: "text-saveful-green" },
    { label: M14.saved, value: formatMoneyShort(month.savedMinor, currency), className: "text-saveful-green" },
  ];
  return (
    <SmSection title={M14.month}>
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-0">
        {items.map((item, index) => (
          <div key={item.label} className={cn("flex flex-col-reverse text-center", index > 0 && cn("sm:border-l", LINE))}>
            <dt className={cn("font-saveful text-[12px] leading-[1.4]", MUTED)}>{item.label}</dt>
            <dd className={cn("font-saveful-bold text-[21px] leading-[1.3]", item.className)}>{item.value}</dd>
          </div>
        ))}
      </dl>
    </SmSection>
  );
}
