"use client";

/** M08 My listings: live, drafts and ended, how much is sold, and what waits for the seller. */
import { useState } from "react";
import { Plus } from "lucide-react";
import { card } from "@/components/savers/dashboard/kit";
import { usePolling } from "@/components/savers/ui";
import { TradeRow } from "@/components/sell-more/buy/PurchasesScreen";
import { SellMoreGate } from "@/components/sell-more/Gate";
import {
  ConfirmStep,
  Loaded,
  Pager,
  Progress,
  SmButton,
  SmEmpty,
  SmLink,
  SmNotice,
  SmPage,
  SmPill,
  SubTabs,
  useDone,
  type SmTone,
} from "@/components/sell-more/kit";
import { pickRows, ShowingOnly, SiteFilter, useListQuery } from "@/components/sell-more/sell/parts";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { useAction } from "@/components/sell-more/useAction";
import { useLoad } from "@/components/sell-more/useLoad";
import { can } from "@/lib/sell-more/actions";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { dayText } from "@/lib/sell-more/format";
import { deleteSellerListing, listSellerListings } from "@/lib/sellMoreApi";
import type { ListingRow, ListingsResponse, ListingTab } from "@/lib/sellMoreTypes";
import { cn } from "@/lib/utils";

/** M08, verbatim. */
export const M08 = {
  title: "My listings",
  live: "Live",
  drafts: "Drafts",
  ended: "Ended",
  confirmPrice: "Confirm a new whole-lot price",
  left: "What’s left?",
  list: "List stock",
};
const T = sellMoreCopy.listings;

export const listingTone = (status: string): SmTone =>
  status === "LIVE" ? "green" : status === "SCHEDULED" ? "purple" : status === "PAUSED" ? "orange" : status === "REMOVED" ? "red" : "grey";

/** People who may only look get no action for it; svforb then says it in the label. */
const needsPrice = (row: ListingRow) => can(row, "WHOLE_LOT_PRICE") || /price/i.test(`${row.statusLabel} ${row.progress?.label ?? ""}`);

export function ListingsScreen() {
  const ws = useSellMore();
  const query = useListQuery("/listings");
  const asked = query.get("tab");
  const tab: ListingTab = asked === "drafts" ? "DRAFTS" : asked === "ended" ? "ENDED" : "LIVE";
  const { siteId, page } = query;
  // "Listings needing a new price" on D08.
  const onlyPrice = tab === "LIVE" && query.get("show") === "price";
  const state = useLoad(
    ws.setup ? `${tab}|${siteId ?? ""}|${page}|${onlyPrice ? "price" : ""}` : null,
    () =>
      onlyPrice
        ? pickRows<ListingRow, ListingsResponse>((paging) => listSellerListings({ tab, siteId, ...paging }), needsPrice)
        : listSellerListings({ tab, siteId, page }),
    { keepPrevious: true },
  );
  usePolling(() => void state.reload(), 60000, state.data !== null);
  const [removing, setRemoving] = useState<ListingRow | null>(null);
  const [done, setDone] = useDone();
  const { run, busy, error, clearError } = useAction();
  const counts = state.data?.counts;
  const label = (text: string, n: number | undefined) => (typeof n === "number" ? `${text} (${n})` : text);
  const listStock = ws.setup?.canSell && !ws.viewOnly;

  const remove = (row: ListingRow) =>
    void run("delete", row.id, () => deleteSellerListing(row.id), {
      onDone: () => {
        setRemoving(null);
        setDone(T.deleted);
        void state.reload();
      },
    });

  return (
    <SmPage
      crumbs={[{ label: sellMoreCopy.dashboard, href: ws.homeHref }, { label: sellMoreCopy.nav.label, href: ws.href() }, { label: M08.title }]}
      title={M08.title}
      actions={
        <>
          <SiteFilter siteId={siteId} onChange={(site) => query.set({ site })} />
          {listStock ? (
            <SmLink href={ws.href("/list")} icon={<Plus className="h-3.5 w-3.5" aria-hidden />}>
              {M08.list}
            </SmLink>
          ) : null}
        </>
      }
    >
      <SellMoreGate need="sell">
        <SubTabs
          label={M08.title}
          tabs={[
            { key: "LIVE", label: label(M08.live, counts?.live) },
            { key: "DRAFTS", label: label(M08.drafts, counts?.drafts) },
            { key: "ENDED", label: label(M08.ended, counts?.ended) },
          ]}
          value={tab}
          onChange={(next) => query.set({ tab: next === "LIVE" ? null : next.toLowerCase(), show: null })}
        />
        {onlyPrice ? <ShowingOnly label={sellMoreCopy.reports.showingPrice} onClear={() => query.set({ show: null })} /> : null}
        {done ? <SmNotice tone="success" title={done} /> : null}
        <Loaded state={state} rows={5}>
          {(data) => (
            <div className={cn("flex flex-col gap-3 transition-opacity motion-reduce:transition-none", state.loading && "opacity-60")}>
              {data.rows.length ? (
                <ul className={cn(card, "divide-y divide-[#E6E2DA] overflow-hidden")}>
                  {data.rows.map((row) => (
                    <ListingLine
                      key={row.id}
                      row={row}
                      showSite={!siteId && ws.sites.length > 1}
                      onDelete={() => {
                        clearError();
                        setRemoving(row);
                      }}
                    />
                  ))}
                </ul>
              ) : (
                <SmEmpty title={onlyPrice ? sellMoreCopy.reports.nothingWaiting : (T.empty[tab] ?? "")} action={listStock && !onlyPrice && tab !== "ENDED" ? <SmLink href={ws.href("/list")}>{M08.list}</SmLink> : null}>
                  {onlyPrice ? sellMoreCopy.reports.nothingWaitingBody : T.emptyBody[tab]}
                </SmEmpty>
              )}
              <Pager pagination={data.pagination} onPage={(next) => query.set({ page: next > 1 ? next : null })} />
            </div>
          )}
        </Loaded>
        {removing ? (
          <ConfirmStep
            title={T.deleteTitle}
            confirmLabel={T.deleteDraft}
            tone="danger"
            busy={busy !== null}
            error={error}
            onConfirm={() => remove(removing)}
            onClose={() => setRemoving(null)}
          >
            <p className="font-saveful-semibold">{removing.title}</p>
            <p>{T.deleteBody}</p>
          </ConfirmStep>
        ) : null}
      </SellMoreGate>
    </SmPage>
  );
}

function ListingLine({ row, showSite, onDelete }: { row: ListingRow; showSite: boolean; onDelete: () => void }) {
  const ws = useSellMore();
  const draft = row.status === "DRAFT";
  const over = row.status === "ENDED" || row.status === "REMOVED";
  const page = ws.href(`/${draft ? "list" : "listings"}/${encodeURIComponent(row.id)}`);
  const day = row.endsAt ? dayText(row.endsAt, { zone: row.siteTimezone }) : null;
  const { orders, offers, questions } = row.badges;
  const priceNeeded = can(row, "WHOLE_LOT_PRICE");
  const leftover = row.leftover && row.leftover.units > 0 ? row.leftover : null;
  return (
    <TradeRow
      href={page}
      imageUrl={row.imageUrl}
      title={[row.title, row.batchNumber].filter(Boolean).join(" · ")}
      meta={[showSite ? row.siteName : null, over && day ? T.ended(day) : null].filter(Boolean).join(" · ")}
      pill={
        <>
          <SmPill tone={priceNeeded ? "orange" : listingTone(row.status)}>{row.statusLabel}</SmPill>
          {orders > 0 ? <SmPill tone="purple">{T.orders(orders)}</SmPill> : null}
          {offers > 0 ? <SmPill tone="orange">{T.offers(offers)}</SmPill> : null}
          {questions > 0 ? <SmPill tone="purple">{T.questions(questions)}</SmPill> : null}
        </>
      }
      note={
        over ? (
          leftover ? (
            <span className="font-saveful-semibold text-[#9A4A00]">{T.left(leftover.label)}</span>
          ) : null
        ) : row.progress && !draft ? (
          <span className="mt-1.5 block max-w-[420px]">
            <Progress percent={row.progress.percent} label={[row.progress.label, day ? T.ends(day) : null].filter(Boolean).join(" · ")} />
          </span>
        ) : null
      }
      action={
        draft ? (
          <>
            {can(row, "EDIT") ? (
              <SmLink small variant="outline" href={page} label={`${T.continueDraft}: ${row.title}`}>
                {T.continueDraft}
              </SmLink>
            ) : null}
            {can(row, "DELETE") ? (
              <SmButton small variant="quiet" onClick={onDelete} aria-label={`${T.deleteDraft}: ${row.title}`}>
                {T.deleteDraft}
              </SmButton>
            ) : null}
          </>
        ) : priceNeeded ? (
          <SmLink small href={`${page}?do=price`}>
            {M08.confirmPrice}
          </SmLink>
        ) : can(row, "LEFTOVER") || leftover ? (
          <SmLink small variant="outline" href={`${page}/leftover`} label={`${M08.left} ${row.title}`}>
            {M08.left}
          </SmLink>
        ) : null
      }
    />
  );
}
