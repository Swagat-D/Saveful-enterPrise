"use client";

/**
 * One order (M10 for the seller, M14/M15 for the buyer): what was agreed, how far it is, the invoice, and the next step
 * from the server's `actions[]`. Refreshes by itself, because the other business moves it too.
 */
import { useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { FileText, MessageSquare } from "lucide-react";
import { card, INK, MUTED } from "@/components/savers/dashboard/kit";
import { usePolling } from "@/components/savers/ui";
import { BuyerOrderActions } from "@/components/sell-more/buy/BuyerOrderActions";
import { SellerOrderActions } from "@/components/sell-more/sell/SellerOrderActions";
import { SellMoreGate } from "@/components/sell-more/Gate";
import {
  ActionError,
  InfoRows,
  Loaded,
  PartyLine,
  ProductImage,
  SmButton,
  SmDialog,
  SmField,
  SmLink,
  SmNotice,
  SmPage,
  SmPill,
  SmSection,
  SmTextarea,
  useDone,
} from "@/components/sell-more/kit";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { DocumentList, useOpenDocument } from "@/components/sell-more/trade/Documents";
import { OrderSteps, orderTone, reasonLabel } from "@/components/sell-more/trade/orderParts";
import { useAction } from "@/components/sell-more/useAction";
import { useLoad } from "@/components/sell-more/useLoad";
import { can } from "@/lib/sell-more/actions";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { isStale } from "@/lib/sell-more/errors";
import { momentText, numberText, PER_FORMAT, untilText } from "@/lib/sell-more/format";
import { cancelOrder, getOrder } from "@/lib/sellMoreApi";
import type { SellMoreOrder, TradeRole } from "@/lib/sellMoreTypes";
import { formatMoney } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.order;
const P = sellMoreCopy.purchases;
const MAX_REASON = 500;

export type OrderActionProps = {
  order: SellMoreOrder;
  /** Shows the order a write returned, and what happened. */
  onDone: (order: SellMoreOrder, message: string) => void;
  reload: () => Promise<SellMoreOrder | null>;
};

export function OrderScreen({ id, side }: { id: string; side: TradeRole }) {
  const ws = useSellMore();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const buyer = side === "BUYER";
  const state = useLoad(ws.setup ? `order-${id}` : null, () => getOrder(id));
  usePolling(() => void state.reload(), 30000, state.data !== null);
  const order = state.data;
  const list = buyer ? ws.href("/purchases") : ws.href("/orders");
  const listLabel = buyer ? P.title : sellMoreCopy.nav.orders;
  const arrivedFrom = params.get("done");
  const [done, setDone] = useDone(9000);
  const [changed, setChanged] = useState(false);
  const arrival =
    arrivedFrom === "requested" && order?.status === "REQUESTED"
      ? order.deadline
        ? P.requestedUntil(untilText(order.deadline.at, order.siteTimezone))
        : P.requested
      : arrivedFrom === "accepted"
        ? sellMoreCopy.offers.accepted
        : null;
  const message = done ?? arrival;

  const show = (next: SellMoreOrder, text: string) => {
    state.setData(next);
    setDone(text);
    setChanged(false);
    // The "just sent" note and an open step belong to the visit before.
    if (params.toString()) router.replace(pathname ?? list, { scroll: false });
  };

  /** An action was refused because the order had moved on: show the latest, and say so. */
  const reloadChanged = () => {
    setChanged(true);
    return state.reload();
  };

  return (
    <SmPage
      crumbs={[
        { label: sellMoreCopy.dashboard, href: ws.homeHref },
        { label: sellMoreCopy.nav.label, href: ws.href() },
        { label: listLabel, href: list },
        { label: order?.reference ?? T.order },
      ]}
      title={order ? T.title(order.reference) : T.order}
      subtitle={order ? <PartyLine party={order.other} /> : null}
      actions={order ? <SmPill tone={orderTone(order.status)}>{order.statusLabel}</SmPill> : null}
    >
      <SellMoreGate need="trade">
        <Loaded state={state} rows={6} back={{ href: list, label: buyer ? P.back : sellMoreCopy.back }}>
          {(data) => (
            <>
              {message ? <SmNotice tone="success" title={message} /> : null}
              {changed ? <SmNotice tone="warning" title={T.updated} /> : null}
              {data.recallId ? (
                <SmNotice
                  tone="danger"
                  title={T.recall}
                  action={
                    <SmLink small variant="danger" href={ws.href(`/recalls/${encodeURIComponent(data.recallId)}`)}>
                      {T.seeRecall}
                    </SmLink>
                  }
                />
              ) : null}
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
                <div className="flex min-w-0 flex-1 flex-col gap-3">
                  <Facts order={data} buyer={buyer} />
                  <Handover order={data} />
                  {data.delivery ? <DeliveryReport order={data} /> : null}
                </div>
                <div className="flex w-full shrink-0 flex-col gap-3 lg:w-[340px]">
                  <SmSection title={T.progress}>
                    <OrderSteps steps={data.steps} />
                    <Deadlines order={data} buyer={buyer} />
                  </SmSection>
                  <SideActions order={data} buyer={buyer} onDone={show} reload={reloadChanged} />
                </div>
              </div>
            </>
          )}
        </Loaded>
      </SellMoreGate>
    </SmPage>
  );
}

function Facts({ order, buyer }: { order: SellMoreOrder; buyer: boolean }) {
  const { open, opening, error } = useOpenDocument();
  const invoice = order.invoice;
  const invoiceFile = invoice?.documentId ?? null;
  const money = (minor: number) => formatMoney(minor, order.money.currency);
  return (
    <SmSection title={T.details}>
      <div className="mb-2 flex items-center gap-3">
        <ProductImage url={order.imageUrl} className="h-14 w-14 border border-[#E6E2DA] bg-white" />
        <div className="min-w-0">
          <p className={cn("break-words font-saveful-bold text-[14px] leading-[1.35]", INK)}>{order.title}</p>
          {order.batchNumber ? <p className={cn("font-saveful text-[11.5px]", MUTED)}>{order.batchNumber}</p> : null}
        </div>
      </div>
      <InfoRows
        rows={[
          { label: T.quantity, value: order.quantity.label },
          { label: T.price, value: `${formatMoney(order.unitPriceMinor, order.currency)} ${PER_FORMAT[order.format]}` },
          { label: T.goods, value: money(order.money.goodsMinor) },
          order.money.taxMinor > 0 ? { label: T.gst, value: money(order.money.taxMinor) } : null,
          order.money.taxMinor > 0 ? { label: T.total, value: money(order.money.totalMinor) } : null,
          { label: T.freight, value: order.freightText },
          {
            label: order.deliveryMethod === "BUYER_COLLECTS" ? T.deliverySeller : T.deliveryBuyer,
            value: order.deliveryText || (order.agreedFor ? momentText(order.agreedFor, order.siteTimezone) : "–"),
          },
          order.carrier || order.tracking ? { label: T.carrier, value: [order.carrier, order.tracking].filter(Boolean).join(" · ") } : null,
          order.note ? { label: buyer ? T.yourNote : T.buyerNote, value: order.note } : null,
          order.closeReason ? { label: T.closeReason, value: order.closeReason } : null,
          {
            label: T.invoice,
            value: invoice ? (
              <span className="inline-flex flex-wrap items-center justify-end gap-x-2 gap-y-1">
                <span>{[invoice.number, invoice.terms].filter(Boolean).join(" · ")}</span>
                {invoiceFile ? (
                  <button
                    type="button"
                    disabled={opening !== null}
                    onClick={() => void open(invoiceFile)}
                    className="inline-flex items-center gap-1 rounded-[4px] font-saveful-semibold text-[12px] text-sell-more outline-none hover:underline focus-visible:ring-2 focus-visible:ring-sell-more/40 disabled:opacity-60"
                  >
                    <FileText className="h-3.5 w-3.5" aria-hidden />
                    {T.openInvoice}
                    <span className="sr-only">{sellMoreCopy.newTab}</span>
                  </button>
                ) : null}
              </span>
            ) : buyer ? (
              <span className={cn("font-saveful text-[12px]", MUTED)}>{T.noInvoice}</span>
            ) : (
              "–"
            ),
          },
        ]}
      />
      <ActionError error={error} />
    </SmSection>
  );
}

/** Who to call, where the stock is or goes, and its papers. The API sends these only once the order is confirmed. */
function Handover({ order }: { order: SellMoreOrder }) {
  const { contact, pickup, deliverTo, documents } = order;
  const person = contact && (contact.name || contact.phone || contact.email) ? contact : null;
  if (!person && !pickup && !deliverTo && !documents?.length) return null;
  const link = "min-w-0 break-all text-sell-more hover:underline";
  return (
    <SmSection title={T.handover}>
      <InfoRows
        rows={[
          person
            ? {
                label: T.contact,
                value: (
                  <span className="flex flex-col items-end gap-0.5">
                    {person.name ? <span>{person.name}</span> : null}
                    {person.phone ? (
                      <a className={link} href={`tel:${person.phone.replace(/[^\d+]/g, "")}`}>
                        {person.phone}
                      </a>
                    ) : null}
                    {person.email ? (
                      <a className={link} href={`mailto:${person.email}`}>
                        {person.email}
                      </a>
                    ) : null}
                  </span>
                ),
              }
            : null,
          pickup ? { label: T.pickupFrom, value: [pickup.siteName, pickup.address].filter(Boolean).join(", ") } : null,
          pickup?.times ? { label: T.pickupTimes, value: pickup.times } : null,
          pickup?.loadingNotes ? { label: sellMoreCopy.buy.loading, value: pickup.loadingNotes } : null,
          deliverTo ? { label: T.deliverTo, value: [deliverTo.siteName, deliverTo.address].filter(Boolean).join(", ") } : null,
        ]}
      />
      {documents?.length ? (
        <div className="mt-2">
          <DocumentList documents={documents} />
        </div>
      ) : null}
    </SmSection>
  );
}

function DeliveryReport({ order }: { order: SellMoreOrder }) {
  const { open, opening, error } = useOpenDocument();
  const delivery = order.delivery;
  if (!delivery) return null;
  // The server counts in single products; whole cartons read better when they fit.
  const { units, cartons } = order.quantity;
  const per = cartons && cartons > 0 && units % cartons === 0 ? units / cartons : null;
  const quantity = (n: number) => {
    if (per && n % per === 0) return `${numberText(n / per)} ${n / per === 1 ? "carton" : "cartons"}`;
    return `${numberText(n)} ${n === 1 ? "product" : "products"}`;
  };
  return (
    <SmSection title={T.delivery}>
      <InfoRows
        rows={[
          { label: T.accepted, value: delivery.accepted?.label ?? quantity(delivery.acceptedUnits) },
          delivery.notAcceptedUnits > 0
            ? { label: T.notAccepted, value: <span className="text-[#9A4A00]">{delivery.notAccepted?.label ?? quantity(delivery.notAcceptedUnits)}</span> }
            : null,
          delivery.reason ? { label: T.reason, value: reasonLabel(delivery.reason) } : null,
          delivery.details ? { label: T.moreDetails, value: delivery.details } : null,
          delivery.photos.length
            ? {
                label: T.photos,
                value: (
                  <span className="flex flex-wrap justify-end gap-x-3 gap-y-1">
                    {delivery.photos.map((photo, index) => {
                      const photoId = typeof photo === "string" ? photo : photo.id;
                      return (
                        <button
                          key={photoId}
                          type="button"
                          disabled={opening !== null}
                          onClick={() => void open(photoId)}
                          className="rounded-[4px] font-saveful-semibold text-[12px] text-sell-more outline-none hover:underline focus-visible:ring-2 focus-visible:ring-sell-more/40 disabled:opacity-60"
                        >
                          {T.photo(index + 1)}
                          <span className="sr-only"> {sellMoreCopy.newTab}</span>
                        </button>
                      );
                    })}
                  </span>
                ),
              }
            : null,
        ]}
      />
      <ActionError error={error} />
    </SmSection>
  );
}

function Deadlines({ order, buyer }: { order: SellMoreOrder; buyer: boolean }) {
  const zone = order.siteTimezone;
  const text =
    order.status === "REQUESTED" && order.deadline
      ? buyer
        ? P.sellerUntil(untilText(order.deadline.at, zone))
        : T.answerBy(untilText(order.deadline.at, zone))
      : order.autoConfirmsAt && order.status === "DELIVERED"
        ? T.unitsAuto(momentText(order.autoConfirmsAt, zone))
        : null;
  return text ? <p className="mt-2 rounded-[9px] bg-[#FFEBD6] px-3 py-2 font-saveful-semibold text-[12px] leading-[1.45] text-[#7A3B00]">{text}</p> : null;
}

function SideActions({ order, buyer, onDone, reload }: OrderActionProps & { buyer: boolean }) {
  const ws = useSellMore();
  const [cancelling, setCancelling] = useState(false);
  const thread = order.threadId;
  const both: ReactNode[] = [
    thread ? (
      <SmLink
        key="message"
        variant="outline"
        className="h-9 w-full"
        icon={<MessageSquare className="h-4 w-4" aria-hidden />}
        href={ws.href(`/threads/${encodeURIComponent(thread)}?side=${buyer ? "buyer" : "seller"}`)}
      >
        {buyer ? T.message : T.messageBuyer}
      </SmLink>
    ) : null,
    can(order, "CANCEL") ? (
      <SmButton key="cancel" variant="quiet" className="h-9 w-full text-[#B3261E] hover:bg-[#FCE8E6]" onClick={() => setCancelling(true)}>
        {order.status === "REQUESTED" && buyer ? T.cancelRequest : T.cancel}
      </SmButton>
    ) : null,
  ];
  return (
    <section aria-label={sellMoreCopy.nav.label} className={cn(card, "flex flex-col gap-2 p-3.5")}>
      {buyer ? <BuyerOrderActions order={order} onDone={onDone} reload={reload} /> : <SellerOrderActions order={order} onDone={onDone} reload={reload} />}
      {both}
      {buyer ? <p className={cn("pt-1 text-center font-saveful text-[11.5px] leading-[1.45]", MUTED)}>{T.payDirect}</p> : null}
      {cancelling ? <CancelDialog order={order} onDone={onDone} reload={reload} onClose={() => setCancelling(false)} /> : null}
    </section>
  );
}

function CancelDialog({ order, onDone, reload, onClose }: OrderActionProps & { onClose: () => void }) {
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useAction();
  const missing = !reason.trim();
  return (
    <SmDialog
      title={T.cancelTitle}
      subtitle={`${order.reference} · ${order.title}`}
      busy={busy !== null}
      onClose={onClose}
      footer={
        <>
          <SmButton variant="secondary" disabled={busy !== null} onClick={onClose}>
            {sellMoreCopy.back}
          </SmButton>
          <SmButton
            variant="danger"
            busy={busy !== null}
            onClick={() => {
              setTried(true);
              if (missing) return;
              const body = { version: order.version, reason: reason.trim() };
              void run("cancel", body, (key) => cancelOrder(order.id, body, key), {
                onDone: (next) => {
                  onClose();
                  onDone(next, T.cancelDone);
                },
                onError: (e) => {
                  if (isStale(e)) void reload();
                },
              });
            }}
          >
            {T.cancel}
          </SmButton>
        </>
      }
    >
      <p className={cn("font-saveful text-[13px] leading-[1.5]", INK)}>{T.cancelBody}</p>
      <SmField label={T.cancelReason} required error={tried && missing ? sellMoreCopy.errors.SELL_MORE_REASON_REQUIRED : null}>
        {(control) => <SmTextarea {...control} rows={2} maxLength={MAX_REASON} value={reason} onChange={(event) => setReason(event.target.value)} />}
      </SmField>
      <ActionError error={error} />
    </SmDialog>
  );
}
