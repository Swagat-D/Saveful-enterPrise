"use client";

/** Recall alerts a business received (M17B) or sent (M17A). An alert is never deleted, only updated. */
import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, CheckCircle2, Mail, MessageSquare, Phone, User } from "lucide-react";
import Link from "next/link";
import { card, INK, LINE, MUTED } from "@/components/savers/dashboard/kit";
import { SellMoreGate } from "@/components/sell-more/Gate";
import {
  ActionError,
  focusRing,
  InfoRows,
  Loaded,
  Progress,
  SmButton,
  SmEmpty,
  SmLink,
  SmNotice,
  SmPage,
  SmPill,
  SmSection,
  SubTabs,
  useDone,
} from "@/components/sell-more/kit";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { useAction } from "@/components/sell-more/useAction";
import { useLoad } from "@/components/sell-more/useLoad";
import { can } from "@/lib/sell-more/actions";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { isStale } from "@/lib/sell-more/errors";
import { momentText } from "@/lib/sell-more/format";
import { acknowledgeRecall, getOrder, getRecall, listRecalls } from "@/lib/sellMoreApi";
import type { SellMoreRecall, TradeRole } from "@/lib/sellMoreTypes";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.recalls;
/** M17B, verbatim. */
export const M17B = {
  title: "Recall alert",
  recall: "Recall",
  from: "From",
  reason: "Reason",
  sent: "Sent",
  todo: "What to do",
  purchase: "Your purchase",
  contact: "Seller’s recall contact",
  isolated: "I’ve isolated the stock",
  message: "Message the seller",
  foot: "Saveful passes on the seller’s alert. Any refund or credit is between you and the seller.",
};

export function RecallsScreen() {
  const ws = useSellMore();
  const router = useRouter();
  const params = useSearchParams();
  const both = ws.buys && ws.sells;
  const asked = params.get("tab");
  const role: TradeRole = asked === "sent" && ws.sells ? "SELLER" : asked === "received" || ws.buys ? "BUYER" : "SELLER";
  const state = useLoad(ws.setup ? role : null, () => listRecalls({ role }));
  return (
    <SmPage
      crumbs={[{ label: sellMoreCopy.dashboard, href: ws.homeHref }, { label: sellMoreCopy.nav.label, href: ws.href() }, { label: T.title }]}
      title={T.title}
      subtitle={T.subtitle}
    >
      <SellMoreGate need="trade">
        {both ? (
          <SubTabs
            label={T.title}
            tabs={[
              { key: "BUYER", label: T.received },
              { key: "SELLER", label: T.sent },
            ]}
            value={role}
            onChange={(next) => router.replace(ws.href(`/recalls${next === "SELLER" ? "?tab=sent" : ""}`), { scroll: false })}
          />
        ) : null}
        <Loaded state={state}>
          {(rows) =>
            rows.length === 0 ? (
              <SmEmpty icon={<AlertTriangle className="h-5 w-5" />} title={role === "BUYER" ? T.emptyReceived : T.emptySent}>
                {role === "BUYER" ? T.emptyReceivedBody : null}
              </SmEmpty>
            ) : (
              <ul className={cn(card, "divide-y divide-[#E6E2DA] overflow-hidden")}>
                {rows.map((recall) => (
                  <RecallRow key={recall.id} recall={recall} role={role} />
                ))}
              </ul>
            )
          }
        </Loaded>
      </SellMoreGate>
    </SmPage>
  );
}

function RecallRow({ recall, role }: { recall: SellMoreRecall; role: TradeRole }) {
  const ws = useSellMore();
  const isolated = role === "BUYER" ? isIsolated(recall, ws.viewOnly) : null;
  return (
    <li className="relative flex flex-wrap items-center gap-x-3.5 gap-y-2 px-3.5 py-3 hover:bg-[#FCFBF8]">
      <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#FCE8E6] text-[#B3261E]">
        <AlertTriangle className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1 basis-[220px]">
        <Link
          href={ws.href(`/recalls/${encodeURIComponent(recall.id)}`)}
          className={cn("break-words rounded-[4px] font-saveful-semibold text-[13.5px] leading-[1.35] before:absolute before:inset-0 before:content-['']", INK, focusRing)}
        >
          {`${recall.productName} · ${T.batch(recall.batchNumber)}`}
        </Link>
        <p className={cn("mt-0.5 break-words font-saveful text-[11.5px] leading-[1.4]", MUTED)}>
          {[role === "BUYER" ? recall.sellerName : "", recall.reason, momentText(recall.sentAt)].filter(Boolean).join(" · ")}
        </p>
      </div>
      {role === "SELLER" ? (
        <span className={cn("font-saveful text-[12px]", MUTED)}>{T.acknowledged(recall.acknowledged.done, recall.acknowledged.total)}</span>
      ) : isolated === null ? null : (
        <SmPill tone={isolated ? "green" : "red"}>{isolated ? T.isolated : T.notIsolated}</SmPill>
      )}
    </li>
  );
}

export function RecallScreen({ id }: { id: string }) {
  const ws = useSellMore();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const state = useLoad(ws.setup ? `recall-${id}` : null, () => getRecall(id));
  const [done, setDone] = useDone(9000);
  const message = done ?? (params.get("done") === "sent" ? T.sentDone : null);
  const show = (next: SellMoreRecall, text: string) => {
    state.setData(next);
    setDone(text);
    if (params.toString() && pathname) router.replace(pathname, { scroll: false });
  };
  return (
    <SmPage
      crumbs={[
        { label: sellMoreCopy.dashboard, href: ws.homeHref },
        { label: sellMoreCopy.nav.label, href: ws.href() },
        { label: T.title, href: ws.href("/recalls") },
        { label: state.data?.productName ?? M17B.title },
      ]}
      title={M17B.title}
    >
      <SellMoreGate need="trade">
        <Loaded state={state} back={{ href: ws.href("/recalls"), label: T.back }}>
          {(recall) => (
            <>
              {message ? <SmNotice tone="success" title={message} /> : null}
              <RecallView recall={recall} onDone={show} reload={state.reload} />
            </>
          )}
        </Loaded>
      </SellMoreGate>
    </SmPage>
  );
}

export type RecallViewProps = {
  recall: SellMoreRecall;
  onDone: (recall: SellMoreRecall, message: string) => void;
  reload: () => Promise<unknown>;
};

function RecallView(props: RecallViewProps) {
  const { recall } = props;
  const buyer = recall.role === "BUYER";
  const { contact } = recall;
  return (
    <>
      <div className="flex items-center gap-3 rounded-[12px] bg-[#B3261E] px-4 py-3.5 text-white">
        <AlertTriangle className="h-6 w-6 shrink-0" aria-hidden />
        <div className="min-w-0">
          <p className="font-saveful-bold text-[11.5px] leading-[1.3]">{M17B.recall}</p>
          <p className="break-words font-saveful-bold text-[16px] leading-[1.35]">{`${recall.productName} · ${T.batch(recall.batchNumber)}`}</p>
        </div>
      </div>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <section className={cn(card, "px-3.5 py-1.5")}>
            <InfoRows
              rows={[
                { label: M17B.from, value: recall.sellerName },
                { label: M17B.reason, value: recall.reason },
                { label: M17B.sent, value: momentText(recall.sentAt) },
              ]}
            />
          </section>
          <section className="rounded-[12px] border border-[#EBB5B0] bg-[#FCE8E6] px-4 py-3.5">
            <h2 className="font-saveful-bold text-[14px] leading-[1.35] text-[#B3261E]">{M17B.todo}</h2>
            <p className={cn("mt-1 whitespace-pre-wrap break-words font-saveful text-[13px] leading-[1.55]", INK)}>{recall.instructions}</p>
          </section>
          <Updates recall={recall} />
          {recall.purchases.length ? (
            <SmSection title={buyer ? (recall.purchases.length === 1 ? M17B.purchase : T.purchases) : T.buyers} flush>
              <ul>
                {recall.purchases.map((purchase) => (
                  <PurchaseLine key={purchase.orderId} purchase={purchase} buyer={buyer} />
                ))}
              </ul>
            </SmSection>
          ) : null}
        </div>
        <div className="flex w-full shrink-0 flex-col gap-3 lg:w-[320px]">
          <SmSection title={M17B.contact}>
            <ul className={cn("flex flex-col gap-2 font-saveful-semibold text-[13px]", INK)}>
              <li className="flex items-center gap-2">
                <User className="h-4 w-4 shrink-0 text-sell-more" aria-hidden />
                <span className="min-w-0 break-words">{contact.name}</span>
              </li>
              <li className="flex items-center gap-2">
                <Phone className="h-4 w-4 shrink-0 text-sell-more" aria-hidden />
                <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`} className="text-sell-more hover:underline">
                  {contact.phone}
                </a>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="h-4 w-4 shrink-0 text-sell-more" aria-hidden />
                <a href={`mailto:${contact.email}`} className="min-w-0 break-all text-sell-more hover:underline">
                  {contact.email}
                </a>
              </li>
            </ul>
          </SmSection>
          {buyer ? <BuyerActions {...props} /> : <SellerSide recall={recall} />}
        </div>
      </div>
    </>
  );
}

function SellerSide({ recall }: { recall: SellMoreRecall }) {
  const { done, total } = recall.acknowledged;
  return (
    <section aria-label={T.title} className={cn(card, "p-3.5")}>
      <Progress percent={total > 0 ? (done * 100) / total : 0} label={T.acknowledged(done, total)} />
    </section>
  );
}

/**
 * Has this buyer isolated the stock? While the action is offered: no. Someone who may only look can't tell from the
 * actions, so they are told only when every answer is in.
 */
function isIsolated(recall: SellMoreRecall, viewOnly: boolean): boolean | null {
  if (can(recall, "ACKNOWLEDGE")) return false;
  const { done, total } = recall.acknowledged;
  if (total > 0 && done >= total) return true;
  return viewOnly ? null : true;
}

function Updates({ recall }: { recall: SellMoreRecall }) {
  if (!recall.updates.length) return null;
  return (
    <SmSection title={T.updates}>
      <ul className="flex flex-col">
        {recall.updates.map((update, index) => {
          const text = typeof update === "string" ? update : update.text;
          const at = typeof update === "string" ? null : (update.at ?? null);
          return (
            <li key={`${index}-${at ?? ""}`} className={cn("border-t py-2.5 first:border-t-0 first:pt-0", LINE)}>
              {at ? <p className={cn("font-saveful text-[11px]", MUTED)}>{momentText(at)}</p> : null}
              <p className={cn("whitespace-pre-wrap break-words font-saveful text-[13px] leading-[1.5]", INK)}>{text}</p>
            </li>
          );
        })}
      </ul>
    </SmSection>
  );
}

function PurchaseLine({ purchase, buyer }: { purchase: SellMoreRecall["purchases"][number]; buyer: boolean }) {
  const ws = useSellMore();
  const quantity = typeof purchase.quantity === "string" ? purchase.quantity : purchase.quantity.label;
  return (
    <li className={cn("border-t px-3.5 py-2.5 first:border-t-0", LINE)}>
      <Link
        href={ws.href(`/${buyer ? "purchases" : "orders"}/${encodeURIComponent(purchase.orderId)}`)}
        className={cn("rounded-[4px] font-saveful-semibold text-[13px] hover:underline", INK, focusRing)}
      >
        {`${purchase.reference} · ${quantity}`}
      </Link>
      <p className={cn("break-words font-saveful text-[11.5px] leading-[1.4]", MUTED)}>{purchase.detail}</p>
    </li>
  );
}

function BuyerActions({ recall, onDone, reload }: RecallViewProps) {
  const ws = useSellMore();
  const router = useRouter();
  const { run, busy, error } = useAction();
  const messaging = useAction();
  const [noThread, setNoThread] = useState(false);
  const acknowledge = can(recall, "ACKNOWLEDGE");
  const first = recall.purchases[0];
  return (
    <section aria-label={M17B.title} className={cn(card, "flex flex-col gap-2 p-3.5")}>
      {acknowledge ? (
        <SmButton
          className="h-9 w-full"
          busy={busy !== null}
          icon={<CheckCircle2 className="h-4 w-4" aria-hidden />}
          onClick={() =>
            void run("acknowledge", recall.id, (key) => acknowledgeRecall(recall.id, key), {
              onDone: (next) => onDone(next, T.acknowledgeDone),
              onError: (e) => {
                if (isStale(e)) void reload();
              },
            })
          }
        >
          {M17B.isolated}
        </SmButton>
      ) : isIsolated(recall, ws.viewOnly) ? (
        <p className="flex items-center gap-2 font-saveful-semibold text-[13px] text-saveful-green">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
          {T.isolated}
        </p>
      ) : null}
      {first ? (
        <SmButton
          variant="outline"
          className="h-9 w-full"
          busy={messaging.busy !== null}
          icon={<MessageSquare className="h-4 w-4" aria-hidden />}
          onClick={() =>
            // The conversation belongs to the order; the recall answer has no thread id of its own.
            void messaging.run("message", first.orderId, () => getOrder(first.orderId), {
              onDone: (order) =>
                order.threadId ? router.push(ws.href(`/threads/${encodeURIComponent(order.threadId)}?side=buyer`)) : setNoThread(true),
            })
          }
        >
          {M17B.message}
        </SmButton>
      ) : null}
      {noThread && first ? (
        <SmLink variant="secondary" href={ws.href(`/purchases/${encodeURIComponent(first.orderId)}`)}>
          {sellMoreCopy.offers.seeOrder}
        </SmLink>
      ) : null}
      <ActionError error={error ?? messaging.error} />
      <p className={cn("text-center font-saveful text-[11.5px] leading-[1.45]", MUTED)}>{M17B.foot}</p>
    </section>
  );
}
