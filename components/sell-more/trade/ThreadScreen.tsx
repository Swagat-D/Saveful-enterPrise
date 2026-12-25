"use client";

/**
 * A conversation: a question about a listing, or the messages of an order. The text is never lost when a send is
 * refused (contact details before an order is confirmed) or fails; a retry can't send it twice.
 */
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { MessageSquare } from "lucide-react";
import { card, INK, LINE, MUTED } from "@/components/savers/dashboard/kit";
import { usePolling } from "@/components/savers/ui";
import { SellMoreGate } from "@/components/sell-more/Gate";
import {
  ActionError,
  Loaded,
  Pager,
  PartyLine,
  SmButton,
  SmEmpty,
  SmField,
  SmLink,
  SmNotice,
  SmPage,
  SmPill,
  SmTextarea,
  textLink,
} from "@/components/sell-more/kit";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { TradeRow } from "@/components/sell-more/buy/PurchasesScreen";
import { useAction } from "@/components/sell-more/useAction";
import { useLoad } from "@/components/sell-more/useLoad";
import { can } from "@/lib/sell-more/actions";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { momentText, partyName, partyPlace } from "@/lib/sell-more/format";
import { getThread, listThreads, markThreadRead, sendMessage } from "@/lib/sellMoreApi";
import type { SiteId, Thread, ThreadMessage, TradeRole } from "@/lib/sellMoreTypes";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.threads;
const PAGE = 20;

export function ThreadScreen({ id }: { id: string }) {
  const ws = useSellMore();
  const params = useSearchParams();
  const state = useLoad(ws.setup ? `thread-${id}` : null, () => getThread(id));
  usePolling(() => void state.reload(), 15000, state.data !== null);
  const thread = state.data;
  // The server says which side this business is on; until it answers, the address or the workspace does.
  const asked = params.get("side");
  const seller = thread?.role ? thread.role === "SELLER" : asked === "seller" || (!asked && ws.sells && !ws.buys);
  const list = ws.href(seller ? "/enquiries?tab=questions" : "/offers?tab=questions");

  // Reading it is what marks it read. A failure changes nothing the reader can see, so it isn't shown.
  const unread = Boolean(thread?.unread);
  const viewOnly = ws.viewOnly;
  useEffect(() => {
    if (unread && !viewOnly) markThreadRead(id).catch(() => undefined);
  }, [unread, viewOnly, id]);

  return (
    <SmPage
      crumbs={[
        { label: sellMoreCopy.dashboard, href: ws.homeHref },
        { label: sellMoreCopy.nav.label, href: ws.href() },
        { label: seller ? sellMoreCopy.nav.offers : T.list, href: list },
        { label: thread?.title ?? T.title },
      ]}
      title={thread?.title ?? T.title}
      subtitle={thread ? <PartyLine party={thread.other} /> : null}
      actions={
        thread ? (
          <>
            <SmPill tone="grey">{thread.kind === "ORDER" ? T.orderMessages : T.question}</SmPill>
            {thread.orderId ? (
              <SmLink small variant="outline" href={ws.href(`/${seller ? "orders" : "purchases"}/${encodeURIComponent(thread.orderId)}`)}>
                {sellMoreCopy.offers.seeOrder}
              </SmLink>
            ) : thread.listingId ? (
              <SmLink small variant="outline" href={ws.href(`/${seller ? "listings" : "market"}/${encodeURIComponent(thread.listingId)}`)}>
                {sellMoreCopy.offers.seeListing}
              </SmLink>
            ) : null}
          </>
        ) : null
      }
    >
      <SellMoreGate need="trade">
        <Loaded state={state} back={{ href: list, label: sellMoreCopy.back }}>
          {(data) => (
            <>
              {params.get("done") === "asked" ? <SmNotice tone="success" title={T.asked} /> : null}
              <Conversation key={data.id} thread={data} reload={state.reload} />
            </>
          )}
        </Loaded>
      </SellMoreGate>
    </SmPage>
  );
}

function Conversation({ thread, reload }: { thread: Thread; reload: () => Promise<Thread | null> }) {
  const [older, setOlder] = useState<ThreadMessage[]>([]);
  const [noMore, setNoMore] = useState(false);
  const [text, setText] = useState("");
  const { run, busy, error, clearError } = useAction();
  const history = useAction();
  const end = useRef<HTMLDivElement>(null);
  const known = new Set(thread.messages.map((message) => message.id));
  const messages = [...older.filter((message) => !known.has(message.id)), ...thread.messages].sort((a, b) => a.at.localeCompare(b.at));
  const newest = messages[messages.length - 1]?.id;

  useEffect(() => {
    // `nearest`: the page itself never jumps when the newest message is already in view.
    if (newest) end.current?.scrollIntoView?.({ block: "nearest" });
  }, [newest]);

  const send = () => {
    const body = { text: text.trim() };
    if (!body.text) return;
    void run("send", body, (key) => sendMessage(thread.id, body, key), {
      onDone: () => {
        setText("");
        void reload();
      },
    });
  };
  const earlier = () => {
    const first = messages[0];
    if (!first) return;
    void history.run("earlier", first.id, () => getThread(thread.id, { before: first.id }), {
      onDone: (page) => {
        if (page.messages.length === 0 || page.hasMore === false) setNoMore(true);
        setOlder((list) => {
          const ids = new Set(list.map((message) => message.id));
          return [...page.messages.filter((message) => !ids.has(message.id)), ...list];
        });
      },
    });
  };

  return (
    <section aria-label={T.title} className={cn(card, "flex flex-col overflow-hidden")}>
      <div className="flex max-h-[min(60vh,620px)] min-h-[220px] flex-col gap-3 overflow-y-auto px-4 py-4" tabIndex={0} role="log" aria-label={T.title}>
        {!noMore && (thread.hasMore ?? thread.messages.length >= PAGE) ? (
          <div className="flex flex-col items-center gap-1">
            <button type="button" disabled={history.busy !== null} onClick={earlier} className={textLink}>
              {T.earlier}
            </button>
            <ActionError error={history.error} />
          </div>
        ) : null}
        {messages.length === 0 ? <p className={cn("m-auto text-center font-saveful text-[12.5px]", MUTED)}>{T.empty}</p> : null}
        {messages.map((message) => (
          <div key={message.id} className={cn("flex max-w-[78%] flex-col gap-1", message.mine ? "items-end self-end" : "items-start self-start")}>
            <p className={cn("font-saveful text-[11px] leading-[1.3]", MUTED)}>{`${message.senderLabel} · ${momentText(message.at)}`}</p>
            <p
              className={cn(
                "whitespace-pre-wrap break-words rounded-[12px] px-3.5 py-2 font-saveful text-[13px] leading-[1.5]",
                message.mine ? "bg-sell-more text-white" : cn("border bg-[#F7F5F0]", LINE, INK),
              )}
            >
              {message.text}
            </p>
          </div>
        ))}
        <div ref={end} />
      </div>
      <div className={cn("border-t bg-white p-3.5", LINE)}>
        {can(thread, "REPLY") ? (
          <form
            className="flex flex-col gap-2.5"
            onSubmit={(event) => {
              event.preventDefault();
              send();
            }}
          >
            <SmField label={T.placeholder} hint={thread.kind === "LISTING" ? T.noContact : null}>
              {(control) => (
                <SmTextarea
                  {...control}
                  rows={2}
                  maxLength={1000}
                  value={text}
                  onChange={(event) => {
                    setText(event.target.value);
                    if (error) clearError();
                  }}
                />
              )}
            </SmField>
            <ActionError error={error} />
            <div className="flex justify-end">
              <SmButton type="submit" busy={busy !== null} disabled={!text.trim()}>
                {T.send}
              </SmButton>
            </div>
          </form>
        ) : (
          <p className={cn("text-center font-saveful text-[12.5px]", MUTED)}>{T.closed}</p>
        )}
      </div>
    </section>
  );
}

/** Conversations of one side, newest first. */
export function ThreadList({ side, siteId, page, onPage }: { side: TradeRole; siteId?: SiteId; page: number; onPage: (page: number) => void }) {
  const ws = useSellMore();
  const state = useLoad(ws.setup ? `${side}|${siteId ?? ""}|${page}` : null, () => listThreads({ role: side, siteId, page }), { keepPrevious: true });
  usePolling(() => void state.reload(), 30000, state.data !== null);
  return (
    <Loaded state={state}>
      {(data) => (
        <div className={cn("flex flex-col gap-3", state.loading && "opacity-60")}>
          {data.rows.length ? (
            <ul className={cn(card, "divide-y divide-[#E6E2DA] overflow-hidden")}>
              {data.rows.map((thread) => {
                const last = thread.lastMessage;
                const place = thread.other.hidden ? "" : partyPlace(thread.other);
                return (
                  <TradeRow
                    key={thread.id}
                    href={ws.href(`/threads/${encodeURIComponent(thread.id)}?side=${side === "SELLER" ? "seller" : "buyer"}`)}
                    imageUrl={null}
                    title={thread.title}
                    meta={[partyName(thread.other), place, thread.kind === "ORDER" ? T.orderMessages : T.question].filter(Boolean).join(" · ")}
                    pill={thread.unread ? <SmPill tone="orange">{T.unread}</SmPill> : null}
                    note={typeof last === "string" ? last : last ? <span className="line-clamp-2">{last.text}</span> : null}
                  />
                );
              })}
            </ul>
          ) : (
            <SmEmpty icon={<MessageSquare className="h-5 w-5" />} title={T.emptyList} />
          )}
          <Pager pagination={data.pagination} onPage={onPage} />
        </div>
      )}
    </Loaded>
  );
}
