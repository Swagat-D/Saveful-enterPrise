"use client";

/** The seller's orders: what to do next on each, and the ones that are finished. */
import { card } from "@/components/savers/dashboard/kit";
import { usePolling } from "@/components/savers/ui";
import { TradeRow } from "@/components/sell-more/buy/PurchasesScreen";
import { SellMoreGate } from "@/components/sell-more/Gate";
import { Loaded, Pager, SmEmpty, SmLink, SmPage, SmPill, SubTabs, TimeLeft } from "@/components/sell-more/kit";
import { pickRows, ShowingOnly, SiteFilter, useListQuery } from "@/components/sell-more/sell/parts";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { orderTone } from "@/components/sell-more/trade/orderParts";
import { useLoad } from "@/components/sell-more/useLoad";
import { can } from "@/lib/sell-more/actions";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { partyName, partyPlace } from "@/lib/sell-more/format";
import { listOrders } from "@/lib/sellMoreApi";
import type { OrderRow, OrdersResponse } from "@/lib/sellMoreTypes";
import { formatMoneyShort } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.sales;
type Tab = "ACTIVE" | "COMPLETED";
/** `?show=` of the "Needs attention" rows (D08). */
const SHOW: Partial<Record<string, { status: string; label: string }>> = {
  confirm: { status: "REQUESTED", label: sellMoreCopy.reports.showingConfirm },
  awaiting: { status: "DELIVERED", label: sellMoreCopy.reports.showingAwaiting },
};

export function SellerOrdersScreen() {
  const ws = useSellMore();
  const query = useListQuery("/orders");
  const tab: Tab = query.get("tab") === "completed" ? "COMPLETED" : "ACTIVE";
  const { siteId, page } = query;
  const showKey = tab === "ACTIVE" ? (query.get("show") ?? "") : "";
  const show = SHOW[showKey];
  /** "See orders" of one listing. */
  const listing = query.get("listing");
  const filter = { siteId, ...(listing ? { listingId: listing } : {}) };
  const state = useLoad(
    ws.setup ? `${tab}|${siteId ?? ""}|${listing ?? ""}|${page}|${show ? showKey : ""}` : null,
    () =>
      show
        ? pickRows<OrderRow, OrdersResponse>((paging) => listOrders({ role: "SELLER", tab, ...filter, ...paging }), (order) => order.status === show.status)
        : listOrders({ role: "SELLER", tab, ...filter, page }),
    { keepPrevious: true },
  );
  usePolling(() => void state.reload(), 30000, state.data !== null);
  const counts = state.data?.counts;
  const label = (text: string, key: string) => {
    const n = counts?.[key] ?? counts?.[key.toUpperCase()];
    return typeof n === "number" ? `${text} (${n})` : text;
  };
  return (
    <SmPage
      crumbs={[{ label: sellMoreCopy.dashboard, href: ws.homeHref }, { label: sellMoreCopy.nav.label, href: ws.href() }, { label: T.title }]}
      title={T.title}
      subtitle={T.subtitle}
      actions={<SiteFilter siteId={siteId} onChange={(site) => query.set({ site })} />}
    >
      <SellMoreGate need="trade">
        <SubTabs
          label={T.title}
          tabs={[
            { key: "ACTIVE", label: label(T.active, "active") },
            { key: "COMPLETED", label: label(T.completed, "completed") },
          ]}
          value={tab}
          onChange={(next) => query.set({ tab: next === "COMPLETED" ? "completed" : null, show: null })}
        />
        {show ? <ShowingOnly label={show.label} onClear={() => query.set({ show: null })} /> : null}
        {listing ? <ShowingOnly label={T.ofListing} onClear={() => query.set({ listing: null })} /> : null}
        <Loaded state={state} rows={5}>
          {(data) => (
            <div className={cn("flex flex-col gap-3 transition-opacity motion-reduce:transition-none", state.loading && "opacity-60")}>
              {data.rows.length ? (
                <ul className={cn(card, "divide-y divide-[#E6E2DA] overflow-hidden")}>
                  {data.rows.map((order) => (
                    <SaleRow key={order.id} order={order} />
                  ))}
                </ul>
              ) : (
                <SmEmpty
                  title={show ? sellMoreCopy.reports.nothingWaiting : tab === "ACTIVE" ? T.emptyActive : T.emptyCompleted}
                  action={tab === "ACTIVE" && ws.sells ? <SmLink href={ws.href("/listings")}>{T.seeListings}</SmLink> : null}
                >
                  {show ? sellMoreCopy.reports.nothingWaitingBody : tab === "ACTIVE" ? T.emptyActiveBody : T.emptyCompletedBody}
                </SmEmpty>
              )}
              <Pager pagination={data.pagination} onPage={(next) => query.set({ page: next > 1 ? next : null })} />
            </div>
          )}
        </Loaded>
      </SellMoreGate>
    </SmPage>
  );
}

function SaleRow({ order }: { order: OrderRow }) {
  const ws = useSellMore();
  const href = ws.href(`/orders/${encodeURIComponent(order.id)}`);
  const buyer = order.other ? [partyName(order.other), order.other.hidden ? "" : partyPlace(order.other)].filter(Boolean).join(", ") : "";
  const goods = order.money ? formatMoneyShort(order.money.goodsMinor, order.money.currency) : "";
  return (
    <TradeRow
      href={href}
      imageUrl={order.imageUrl}
      title={`${order.title} · ${order.quantity.label}`}
      meta={[order.reference, buyer].filter(Boolean).join(" · ")}
      pill={
        <>
          <SmPill tone={orderTone(order.status)}>{order.statusLabel}</SmPill>
          {order.status === "REQUESTED" ? <TimeLeft deadline={order.deadline} /> : null}
        </>
      }
      note={[goods, order.deliveryText].filter(Boolean).join(" · ")}
      action={
        can(order, "CONFIRM") ? (
          <SmLink small href={`${href}?do=confirm`} label={`${T.confirm} ${order.reference}`}>
            {T.confirm}
          </SmLink>
        ) : can(order, "INVOICE") && order.status === "CONFIRMED" ? (
          <SmLink small variant="outline" href={`${href}?do=invoice`} label={`${T.invoiceTitle} ${order.reference}`}>
            {T.invoiceTitle}
          </SmLink>
        ) : can(order, "RETURNS") ? (
          <SmLink small variant="outline" href={`${href}?do=returns`} label={`${T.returns} ${order.reference}`}>
            {T.returns}
          </SmLink>
        ) : null
      }
    />
  );
}
