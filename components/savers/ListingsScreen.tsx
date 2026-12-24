"use client";

/**
 * B09 My Listings in the browser (PF2 task 3; CONTRACT B.3 `GET /savers/listings?siteId&tab&page`). Five tabs, a page
 * of 25, each card opens B10. Copy from B09-My-Listings.html; states without design from lib/savers/copy.ts.
 */
import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { UnderlineTabs } from "@/components/business/kit";
import { RepeatListingsToConfirm } from "@/components/savers/ConfirmRepeatListing";
import { useSiteSettings, useTaxonomy } from "@/components/savers/hooks";
import { SaversNav } from "@/components/savers/SaversNav";
import { useSaversWorkspace } from "@/components/savers/SaversWorkspace";
import { SaversError, SaversLoading, SaversNotice, SaversPage, StatusPill, useLoadEffect } from "@/components/savers/ui";
import { saversCopy } from "@/lib/savers/copy";
import { saversErrorMessage } from "@/lib/savers/errors";
import { LISTING_TABS, listingStatusChip } from "@/lib/savers/listingStatus";
import { productImageUrl } from "@/lib/savers/taxonomy";
import { listListings } from "@/lib/saversApi";
import { formatMoney, formatWindow } from "@/lib/saversFormat";
import type { ListingTab, Paginated, SaversListingRow } from "@/lib/saversTypes";

/** Design text (B09). */
export const B09 = {
  title: "My Listings",
  subtitle: "Manage your Saveful Savers food.",
  siteActive: (site: string, n: number) => `${site} · ${n} active`,
  listFood: "List Food",
  kindLine: (row: SaversListingRow) =>
    row.kind === "BAG"
      ? `Saver Bag · Min. value ${formatMoney(row.referencePriceMinor, row.currency).replace(/\.00$/, "")}`
      : `Saver Item · Retail ${formatMoney(row.referencePriceMinor, row.currency).replace(/\.00$/, "")}`,
  saverPrice: "Saver price",
  soldRemaining: (sold: number, remaining: number) => `${sold} sold, ${remaining} remaining`,
};

/** [DRAFT] link to the repeating listings list (BA11 has the same entry on B09). */
export const B09_DRAFT = { repeating: "Repeating listings", previous: "Previous", next: "Next" };

const PAGE_SIZE = 25;

export function ListingsScreen() {
  const ws = useSaversWorkspace();
  const router = useRouter();
  const search = useSearchParams();
  const site = ws.currentSite;
  const taxonomy = useTaxonomy(site?.siteId);
  const { timeZone } = useSiteSettings(site?.siteId);
  const tab = (LISTING_TABS.find((t) => t.tab === search.get("tab"))?.tab ?? "ACTIVE") as ListingTab;
  const page = Math.max(1, Number(search.get("page")) || 1);

  const [data, setData] = useState<Paginated<SaversListingRow> | null>(null);
  const [activeCount, setActiveCount] = useState<number | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!site) return;
    setLoading(true);
    setError(null);
    try {
      const [rows, active] = await Promise.all([
        listListings({ siteId: site.siteId, tab, page, pageSize: PAGE_SIZE }),
        tab === "ACTIVE" ? Promise.resolve(null) : listListings({ siteId: site.siteId, tab: "ACTIVE", page: 1, pageSize: 1 }),
      ]);
      setData(rows);
      setActiveCount(tab === "ACTIVE" ? rows.pagination.total : (active?.pagination.total ?? null));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [site, tab, page]);

  useLoadEffect(load);

  const setQuery = (next: { tab?: ListingTab; page?: number }) => {
    const params = new URLSearchParams(search.toString());
    if (next.tab) {
      params.set("tab", next.tab);
      params.delete("page");
    }
    if (next.page) params.set("page", String(next.page));
    router.replace(`?${params.toString()}`);
  };

  return (
    <SaversPage
      title={B09.title}
      subtitle={site && activeCount !== null ? `${B09.subtitle} ${B09.siteActive(site.name, activeCount)}` : B09.subtitle}
      actions={
        <>
          <Button href={ws.href("/recurring")} variant="secondary">
            <Repeat className="mr-1.5 h-4 w-4" aria-hidden />
            {B09_DRAFT.repeating}
          </Button>
          {!ws.readOnly ? (
            <Button href={ws.href("/list")} className="!bg-savers-blue">
              <Plus className="mr-1.5 h-4 w-4" aria-hidden />
              {B09.listFood}
            </Button>
          ) : null}
        </>
      }
    >
      <SaversNav />
      <RepeatListingsToConfirm siteId={site?.siteId} timeZone={timeZone} />
      <UnderlineTabs
        tabs={LISTING_TABS.map((t) => ({ key: t.tab, label: t.label }))}
        value={tab}
        onChange={(key) => setQuery({ tab: key as ListingTab })}
        label={B09.title}
      />
      {!site ? (
        <SaversNotice tone="warning" title={saversCopy.activation.sitesNone} />
      ) : loading && !data ? (
        <SaversLoading rows={4} />
      ) : error ? (
        <SaversError message={saversErrorMessage(error)} onRetry={() => void load()} />
      ) : !data || data.rows.length === 0 ? (
        <SaversNotice tone="info" title={saversCopy.manage.emptyTab} />
      ) : (
        <>
          <ul className="grid gap-3 md:grid-cols-2" aria-busy={loading}>
            {data.rows.map((row) => {
              const chip = listingStatusChip(row.derivedStatus);
              const image = productImageUrl(row.imageUrl, row.categoryKey, taxonomy);
              return (
                <li key={row.id}>
                  <Link
                    href={ws.href(`/listings/${encodeURIComponent(row.id)}`)}
                    className="flex gap-3 rounded-2xl border border-savers-blue-mid bg-white p-4 transition hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-savers-blue"
                  >
                    <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-savers-blue-tint">
                      {image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={image} alt="" className="h-full w-full object-cover" />
                      ) : null}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate font-saveful-semibold text-[15px] text-[#1A1A1B]">{row.name}</p>
                        <StatusPill tone={chip.tone}>{chip.label}</StatusPill>
                      </div>
                      <p className="font-saveful text-xs text-[#6B6A65]">{B09.kindLine(row)}</p>
                      <div className="mt-2 flex items-end justify-between gap-2">
                        <div>
                          <p className="font-saveful text-[11px] text-[#6B6A65]">{B09.saverPrice}</p>
                          <p className="font-saveful-bold text-base text-savers-blue">{formatMoney(row.saverPriceMinor, row.currency)}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-saveful text-xs text-[#1A1A1B]">
                            {row.reserved > 0
                              ? saversCopy.manage.soldReservedRemaining(row.sold, row.reserved, row.remaining)
                              : B09.soldRemaining(row.sold, row.remaining)}
                          </p>
                          {timeZone ? <p className="font-saveful text-xs text-[#6B6A65]">{formatWindow(row.collectionStart, row.collectionEnd, timeZone)}</p> : null}
                        </div>
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
          {data.pagination.totalPages > 1 ? (
            <div className="flex items-center justify-end gap-2">
              <Button type="button" variant="secondary" size="sm" disabled={page <= 1} onClick={() => setQuery({ page: page - 1 })}>
                {B09_DRAFT.previous}
              </Button>
              <span className="font-saveful text-sm text-[#6B6A65]">
                {page} / {data.pagination.totalPages}
              </span>
              <Button type="button" variant="secondary" size="sm" disabled={page >= data.pagination.totalPages} onClick={() => setQuery({ page: page + 1 })}>
                {B09_DRAFT.next}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </SaversPage>
  );
}
