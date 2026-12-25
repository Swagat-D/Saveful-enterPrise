"use client";

/** Recall alerts a business received (M17B) or sent (M17A). An alert is never deleted, only updated. */
import { useState, type ReactNode } from "react";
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
  Pager,
  Progress,
  SmButton,
  SmDialog,
  SmEmpty,
  SmField,
  SmLink,
  SmNotice,
  SmPage,
  SmPill,
  SmSection,
  SmTextarea,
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
import { acknowledgeRecall, addRecallUpdate, getOrder, getRecall, listRecalls } from "@/lib/sellMoreApi";
import type { SellMoreRecall, TradeRole } from "@/lib/sellMoreTypes";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.recalls;
const N = sellMoreCopy.newRecall;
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
  const page = Math.max(1, Number(params.get("page")) || 1);
  const state = useLoad(ws.setup ? `${role}|${page}` : null, () => listRecalls({ role, page }), { keepPrevious: true });
  const go = (next: TradeRole, nextPage = 1) => {
    const query = [next === "SELLER" ? "tab=sent" : both ? "tab=received" : "", nextPage > 1 ? `page=${nextPage}` : ""].filter(Boolean).join("&");
    router.replace(ws.href(`/recalls${query ? `?${query}` : ""}`), { scroll: false });
  };
  return (
    <SmPage
      crumbs={[{ label: sellMoreCopy.dashboard, href: ws.homeHref }, { label: sellMoreCopy.nav.label, href: ws.href() }, { label: T.title }]}
      title={T.title}
      subtitle={T.subtitle}
      actions={
        // Head office and site admins; the server refuses everyone else.
        ws.sells && ws.reports && !ws.viewOnly ? (
          <SmLink variant="dangerOutline" icon={<AlertTriangle className="h-3.5 w-3.5" aria-hidden />} href={ws.href("/recalls/new")}>
            {sellMoreCopy.newRecall.start}
          </SmLink>
        ) : null
      }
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
            onChange={(next) => go(next)}
          />
        ) : null}
        <Loaded state={state}>
          {(data) =>
            data.rows.length === 0 ? (
              <SmEmpty icon={<AlertTriangle className="h-5 w-5" />} title={role === "BUYER" ? T.emptyReceived : T.emptySent}>
                {role === "BUYER" ? T.emptyReceivedBody : null}
              </SmEmpty>
            ) : (
              <div className={cn("flex flex-col gap-3 transition-opacity motion-reduce:transition-none", state.loading && "opacity-60")}>
                <ul className={cn(card, "divide-y divide-[#E6E2DA] overflow-hidden")}>
                  {data.rows.map((recall) => (
                    <RecallRow key={recall.id} recall={recall} role={role} />
                  ))}
                </ul>
                <Pager pagination={data.pagination} onPage={(next) => go(role, next)} />
              </div>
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
  const message = done ?? (params.get("done") === "sent" && state.data ? (state.data.acknowledged.total > 0 ? T.sentDone : T.recordedDone) : null);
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
              <RecallView
                recall={recall}
                onDone={show}
                reload={state.reload}
                orderHref={(orderId) => ws.href(`/${recall.role === "BUYER" ? "purchases" : "orders"}/${encodeURIComponent(orderId)}`)}
              />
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
  orderHref: (orderId: string) => string;
  /** On Saveful's pages: how an update is sent there, and what goes under the recall contact. */
  admin?: { sendUpdate: (id: string, body: { text: string }, key: string) => Promise<SellMoreRecall>; aside: ReactNode };
};

export function RecallView(props: RecallViewProps) {
  const { recall, admin } = props;
  const buyer = recall.role === "BUYER" && !admin;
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
                  <PurchaseLine key={purchase.orderId} purchase={purchase} buyer={buyer} href={props.orderHref(purchase.orderId)} />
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
          {buyer ? <BuyerActions {...props} /> : <SellerSide {...props} />}
          {admin?.aside}
        </div>
      </div>
    </>
  );
}

function SellerSide({ recall, onDone, admin }: RecallViewProps) {
  const { done, total } = recall.acknowledged;
  const [open, setOpen] = useState(false);
  // Kept here, so closing the dialog doesn't lose the text.
  const [text, setText] = useState("");
  return (
    <section aria-label={T.title} className={cn(card, "flex flex-col gap-3 p-3.5")}>
      <Progress percent={total > 0 ? (done * 100) / total : 0} label={T.acknowledged(done, total)} />
      {can(recall, "ADD_UPDATE") ? (
        <SmButton variant="outline" className="h-9 w-full" onClick={() => setOpen(true)}>
          {N.updateTitle}
        </SmButton>
      ) : null}
      {open ? (
        <UpdateDialog
          recall={recall}
          send={admin?.sendUpdate ?? addRecallUpdate}
          text={text}
          setText={setText}
          onClose={() => setOpen(false)}
          onDone={(next) => {
            setOpen(false);
            setText("");
            onDone(next, N.updateDone);
          }}
        />
      ) : null}
    </section>
  );
}

function UpdateDialog({
  recall,
  send,
  text,
  setText,
  onClose,
  onDone,
}: {
  recall: SellMoreRecall;
  send: (id: string, body: { text: string }, key: string) => Promise<SellMoreRecall>;
  text: string;
  setText: (text: string) => void;
  onClose: () => void;
  onDone: (recall: SellMoreRecall) => void;
}) {
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useAction();
  const body = { text: text.trim() };
  const missing = body.text.length < 3;
  return (
    <SmDialog
      title={N.updateTitle}
      subtitle={`${recall.productName} · ${T.batch(recall.batchNumber)}`}
      busy={busy !== null}
      onClose={onClose}
      footer={
        <>
          <SmButton variant="secondary" disabled={busy !== null} onClick={onClose}>
            {sellMoreCopy.back}
          </SmButton>
          <SmButton
            busy={busy !== null}
            onClick={() => {
              setTried(true);
              if (!missing) void run("update", body, (key) => send(recall.id, body, key), { onDone });
            }}
          >
            {N.updateSend}
          </SmButton>
        </>
      }
    >
      <p className={cn("font-saveful text-[13px] leading-[1.5]", INK)}>{N.updateBody}</p>
      <SmField label={N.updateLabel} required error={tried && missing ? N.updateNeeded : null}>
        {(control) => <SmTextarea {...control} rows={4} maxLength={1000} value={text} onChange={(event) => setText(event.target.value)} />}
      </SmField>
      <ActionError error={error} />
    </SmDialog>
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

function PurchaseLine({ purchase, buyer, href }: { purchase: SellMoreRecall["purchases"][number]; buyer: boolean; href: string }) {
  const quantity = typeof purchase.quantity === "string" ? purchase.quantity : purchase.quantity.label;
  return (
    <li className={cn("border-t px-3.5 py-2.5 first:border-t-0", LINE)}>
      <Link
        href={href}
        className={cn("rounded-[4px] font-saveful-semibold text-[13px] hover:underline", INK, focusRing)}
      >
        {[purchase.reference, quantity, buyer ? null : purchase.buyerName].filter(Boolean).join(" · ")}
      </Link>
      {!buyer && purchase.acknowledgedAt !== undefined ? (
        <SmPill tone={purchase.acknowledgedAt ? "green" : "orange"} className="ml-2">
          {purchase.acknowledgedAt ? T.confirmed : T.notConfirmed}
        </SmPill>
      ) : null}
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
      {first?.threadId ? (
        <SmLink
          variant="outline"
          className="h-9 w-full"
          icon={<MessageSquare className="h-4 w-4" aria-hidden />}
          href={ws.href(`/threads/${encodeURIComponent(first.threadId)}?side=buyer`)}
        >
          {M17B.message}
        </SmLink>
      ) : first ? (
        <SmButton
          variant="outline"
          className="h-9 w-full"
          busy={messaging.busy !== null}
          icon={<MessageSquare className="h-4 w-4" aria-hidden />}
          onClick={() =>
            // Without a thread id in the answer, the conversation is the one of the order.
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
