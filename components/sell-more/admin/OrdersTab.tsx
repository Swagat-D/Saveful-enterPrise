"use client";

/** Every order on the marketplace. Saveful looks and helps; the buyer and the seller move an order on. */
import Link from "next/link";
import { AlertTriangle, ClipboardList } from "lucide-react";
import { DashCell, DashTable, INK, LINE, MUTED } from "@/components/savers/dashboard/kit";
import { AdminPage, ListTools, toolSelect, useAdminQuery } from "@/components/sell-more/admin/adminKit";
import { AdminChargesTable, ChargeNotice } from "@/components/sell-more/admin/ChargesTab";
import { focusRing, InfoRows, Loaded, Pager, SmButton, SmEmpty, SmLink, SmNotice, SmPill, SmSection, SmSelect, useDone } from "@/components/sell-more/kit";
import { SearchField, ShowingOnly } from "@/components/sell-more/sell/parts";
import { OrderSteps, orderTone, reasonLabel } from "@/components/sell-more/trade/orderParts";
import { useLoad } from "@/components/sell-more/useLoad";
import { adminHref, recallHref } from "@/lib/sell-more/admin";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { dayText, momentText, numberText } from "@/lib/sell-more/format";
import { getSellMoreAdminOrder, listSellMoreAdminOrders } from "@/lib/sellMoreApi";
import type { AdminContact, AdminOrder, AdminOrderCheck } from "@/lib/sellMoreTypes";
import { formatMoney, formatMoneyShort } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.admin.orders;
const O = sellMoreCopy.order;

export function OrdersTab() {
  const id = useAdminQuery("orders").get("order");
  return id ? <Order id={id} /> : <Orders />;
}

function Orders() {
  const query = useAdminQuery("orders");
  const { q, page } = query;
  const asked = query.get("status") ?? "";
  const status = asked in T.status ? asked : "";
  const wanted = query.get("check");
  const check: AdminOrderCheck | null = wanted === "DISPUTES" || wanted === "STUCK_ORDERS" ? wanted : null;
  const state = useLoad(
    `admin-orders|${status}|${check ?? ""}|${q}|${page}`,
    () => listSellMoreAdminOrders({ page, ...(q ? { q } : {}), ...(status ? { status } : {}), ...(check ? { check } : {}) }),
    { keepPrevious: true },
  );
  const filtered = Boolean(q || status);
  return (
    <AdminPage section="orders">
      <ListTools>
        <SearchField className="basis-[260px]" value={q} label={T.search} onSearch={(next) => query.set({ q: next })} />
        <SmSelect aria-label={T.statusLabel} value={status} onChange={(event) => query.set({ status: event.target.value })} className={toolSelect}>
          <option value="">{T.allStatuses}</option>
          {Object.entries(T.status).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </SmSelect>
      </ListTools>
      {check ? <ShowingOnly label={T.showing[check] ?? ""} onClear={() => query.set({ check: null })} /> : null}
      <Loaded state={state} rows={6}>
        {(data) =>
          data.rows.length === 0 ? (
            <SmEmpty
              icon={<ClipboardList className="h-5 w-5" />}
              title={check && !filtered ? T.emptyCheck : T.emptyTitle}
              action={
                filtered ? (
                  <SmButton variant="outline" onClick={() => query.set({ q: null, status: null })}>
                    {sellMoreCopy.admin.listings.clear}
                  </SmButton>
                ) : null
              }
            >
              {check && !filtered ? T.emptyCheckBody : filtered ? T.emptyBody : null}
            </SmEmpty>
          ) : (
            <div className={cn("flex flex-col gap-3 transition-opacity motion-reduce:transition-none", state.loading && "opacity-60")}>
              <SmSection title={sellMoreCopy.nav.orders}>
                <DashTable
                  testId="admin-orders"
                  minWidth={960}
                  columns={[
                    { label: T.order, width: "9%" },
                    { label: T.product, width: "18%" },
                    { label: T.seller, width: "16%" },
                    { label: T.buyer, width: "16%" },
                    { label: T.quantity, width: "11%", right: true },
                    { label: T.goods, width: "9%", right: true },
                    { label: T.commission, width: "9%", right: true },
                    { label: T.statusLabel, width: "12%", right: true },
                  ]}
                >
                  {data.rows.map((row) => (
                    <tr key={row.id} title={`${T.placed} ${momentText(row.createdAt)}`} className="hover:bg-[#FAF9F6]">
                      <DashCell lead>
                        <Link href={query.href({ order: row.id })} className={cn("rounded-[4px] text-sell-more hover:underline", focusRing)}>
                          {row.reference}
                        </Link>
                        <span className={cn("block font-saveful text-[10.5px]", MUTED)}>{dayText(row.createdAt)}</span>
                      </DashCell>
                      <DashCell>
                        <span title={row.title}>{row.title}</span>
                        {row.batchNumber ? <span className={cn("block truncate text-[10.5px]", MUTED)}>{sellMoreCopy.admin.listings.batch(row.batchNumber)}</span> : null}
                      </DashCell>
                      <DashCell>{row.sellerName}</DashCell>
                      <DashCell>{row.buyerName}</DashCell>
                      <DashCell right>{row.quantity.label}</DashCell>
                      <DashCell right>{formatMoneyShort(row.goodsMinor, row.currency)}</DashCell>
                      <DashCell right>{row.commissionMinor === null ? "–" : formatMoneyShort(row.commissionMinor, row.currency)}</DashCell>
                      <DashCell right>
                        <SmPill tone={orderTone(row.status)}>{row.statusLabel}</SmPill>
                      </DashCell>
                    </tr>
                  ))}
                </DashTable>
              </SmSection>
              <Pager pagination={data.pagination} onPage={(next) => query.set({ page: next })} />
            </div>
          )
        }
      </Loaded>
    </AdminPage>
  );
}

function Order({ id }: { id: string }) {
  const query = useAdminQuery("orders");
  const state = useLoad(`admin-order|${id}`, () => getSellMoreAdminOrder(id));
  const [done, setDone] = useDone(9000);
  const back = { href: query.href({ order: null }), label: T.back };
  const order = state.data;
  const title = order ? O.title(order.reference) : O.order;
  return (
    <AdminPage
      section="orders"
      title={title}
      subtitle={order ? order.title : undefined}
      crumbs={[{ label: order?.reference ?? O.order }]}
      actions={
        <>
          <SmLink variant="secondary" href={back.href}>
            {T.back}
          </SmLink>
          {order?.batchNumber && !order.recallId ? (
            <SmLink
              variant="dangerOutline"
              icon={<AlertTriangle className="h-3.5 w-3.5" aria-hidden />}
              href={recallHref({ organisationId: order.sellerOrganisationId, batchNumber: order.batchNumber, productId: order.productId })}
            >
              {T.startRecall}
            </SmLink>
          ) : null}
        </>
      }
    >
      <ChargeNotice message={done} />
      <Loaded state={state} rows={6} back={back}>
        {(data) => (
          <>
            {data.recallId ? (
              <SmNotice
                tone="danger"
                title={T.recalled}
                action={
                  <SmLink small variant="dangerOutline" href={adminHref("recalls", { recall: data.recallId })}>
                    {O.seeRecall}
                  </SmLink>
                }
              />
            ) : null}
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
              <div className="flex min-w-0 flex-1 flex-col gap-3">
                <Details order={data} />
                {data.delivery ? <DeliveryReport order={data} /> : null}
                <SmSection title={T.charges}>
                  {data.charges.length ? (
                    <AdminChargesTable
                      oneOrder
                      rows={data.charges}
                      onDone={(message) => {
                        setDone(message);
                        void state.reload();
                      }}
                      reload={() => void state.reload()}
                    />
                  ) : (
                    <p className={cn("font-saveful text-[12px]", MUTED)}>{T.noCharges}</p>
                  )}
                </SmSection>
              </div>
              <div className="flex w-full shrink-0 flex-col gap-3 lg:w-[340px]">
                <SmSection title={O.progress} action={<SmPill tone={orderTone(data.status)}>{data.statusLabel}</SmPill>}>
                  <OrderSteps steps={data.steps} />
                  <p className={cn("mt-1 border-t pt-2.5 font-saveful text-[11.5px] leading-[1.45]", LINE, MUTED)}>{T.readOnly}</p>
                </SmSection>
                <PartyCard title={T.seller} name={data.sellerName} organisationId={data.sellerOrganisationId} contact={data.sellerContact} />
                <PartyCard title={T.buyer} name={data.buyerName} organisationId={data.buyerOrganisationId} contact={data.buyerContact} />
                <Timeline order={data} />
              </div>
            </div>
          </>
        )}
      </Loaded>
    </AdminPage>
  );
}

function Details({ order }: { order: AdminOrder }) {
  const { money } = order;
  const amount = (minor: number) => formatMoney(minor, money.currency);
  return (
    <SmSection title={O.details}>
      <InfoRows
        rows={[
          { label: O.product, value: [order.title, order.batchNumber ? sellMoreCopy.admin.listings.batch(order.batchNumber) : null].filter(Boolean).join(" · ") },
          { label: O.quantity, value: order.quantity.label },
          { label: O.goods, value: amount(money.goodsMinor) },
          { label: O.gst, value: amount(money.taxMinor) },
          { label: O.total, value: amount(money.totalMinor) },
          order.commission ? { label: T.commission, value: order.commission.text || formatMoney(order.commission.amountMinor, order.currency) } : null,
          { label: order.deliveryMethod === "BUYER_COLLECTS" ? O.deliverySeller : O.deliveryBuyer, value: order.deliveryText || "–" },
          order.freightText ? { label: O.freight, value: order.freightText } : null,
          order.pickup ? { label: O.pickupFrom, value: [order.pickup.siteName, order.pickup.address].filter(Boolean).join(", ") } : null,
          order.deliverTo ? { label: O.deliverTo, value: [order.deliverTo.siteName, order.deliverTo.address].filter(Boolean).join(", ") } : null,
          order.carrier ? { label: O.carrier, value: [order.carrier, order.tracking].filter(Boolean).join(", ") } : null,
          order.invoice ? { label: O.invoice, value: [order.invoice.number, order.invoice.terms].filter(Boolean).join(", ") } : null,
          order.note ? { label: O.buyerNote, value: order.note } : null,
          order.closeReason ? { label: O.closeReason, value: order.closeReason } : null,
        ]}
      />
    </SmSection>
  );
}

/** What the buyer reported. The API has no route for an admin to open the photos, so only their number is shown. */
function DeliveryReport({ order }: { order: AdminOrder }) {
  const { delivery } = order;
  if (!delivery) return null;
  const products = (units: number) => `${numberText(units)} ${units === 1 ? "product" : "products"}`;
  return (
    <SmSection title={O.delivery}>
      <InfoRows
        rows={[
          { label: O.accepted, value: delivery.accepted?.label ?? products(delivery.acceptedUnits) },
          delivery.notAcceptedUnits > 0
            ? { label: O.notAccepted, value: <span className="text-[#9A4A00]">{delivery.notAccepted?.label ?? products(delivery.notAcceptedUnits)}</span> }
            : null,
          delivery.reason ? { label: O.reason, value: reasonLabel(delivery.reason) } : null,
          delivery.details ? { label: O.moreDetails, value: delivery.details } : null,
          delivery.photos.length ? { label: O.photos, value: T.photos(delivery.photos.length) } : null,
        ]}
      />
    </SmSection>
  );
}

function PartyCard({ title, name, organisationId, contact }: { title: string; name: string; organisationId: number; contact: AdminContact | null }) {
  const link = cn("rounded-[4px] text-sell-more hover:underline", focusRing);
  return (
    <SmSection title={title}>
      <Link href={adminHref("businesses", { business: organisationId })} className={cn("break-words rounded-[4px] font-saveful-semibold text-[13px] text-saveful-green hover:underline", focusRing)}>
        {name}
      </Link>
      {contact && (contact.name || contact.phone || contact.email) ? (
        <ul className={cn("mt-1.5 flex flex-col gap-1 font-saveful text-[12.5px] leading-[1.4]", INK)}>
          {contact.name ? <li className="break-words">{contact.name}</li> : null}
          {contact.phone ? (
            <li>
              <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`} className={link}>
                {contact.phone}
              </a>
            </li>
          ) : null}
          {contact.email ? (
            <li>
              <a href={`mailto:${contact.email}`} className={cn(link, "break-all")}>
                {contact.email}
              </a>
            </li>
          ) : null}
        </ul>
      ) : (
        <p className={cn("mt-1 font-saveful text-[12px]", MUTED)}>{T.noContact}</p>
      )}
    </SmSection>
  );
}

function Timeline({ order }: { order: AdminOrder }) {
  return (
    <SmSection title={T.timeline}>
      {order.timeline.length === 0 ? (
        <p className={cn("font-saveful text-[12px]", MUTED)}>{T.noTimeline}</p>
      ) : (
        <ol className="flex flex-col">
          {order.timeline.map((event, index) => (
            <li key={`${event.at}-${index}`} className="relative flex gap-3 pb-3.5 last:pb-0">
              {index < order.timeline.length - 1 ? <span aria-hidden className="absolute bottom-0 left-[3.5px] top-4 w-px bg-[#E6E2DA]" /> : null}
              <span aria-hidden className="mt-[5px] h-2 w-2 shrink-0 rounded-full bg-sell-more" />
              <span className="min-w-0 flex-1">
                <span className={cn("block break-words font-saveful-semibold text-[12.5px] leading-[1.4]", INK)}>{event.title}</span>
                <span className={cn("block break-words font-saveful text-[11.5px] leading-[1.4]", MUTED)}>
                  {[momentText(event.at, order.siteTimezone), event.actor].filter(Boolean).join(" · ")}
                </span>
                {event.detail ? <span className={cn("mt-0.5 block break-words font-saveful text-[12px] leading-[1.45]", INK)}>{event.detail}</span> : null}
              </span>
            </li>
          ))}
        </ol>
      )}
    </SmSection>
  );
}
