"use client";

/** Choosing a product, or one of its stock lots, from the whole inventory. */
import { useState } from "react";
import { Plus } from "lucide-react";
import { INK, LINE, MUTED } from "@/components/savers/dashboard/kit";
import { focusRing, Loaded, Pager, ProductImage, SmButton, SmDialog, SmEmpty, SmLink } from "@/components/sell-more/kit";
import { SearchField } from "@/components/sell-more/sell/parts";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { useLoad } from "@/components/sell-more/useLoad";
import { can } from "@/lib/sell-more/actions";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { foodDateText } from "@/lib/sell-more/format";
import { getInventory, listLots } from "@/lib/sellMoreApi";
import type { Lot, ProductSummary, SiteId } from "@/lib/sellMoreTypes";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.pickers;
const rowClass = cn(
  "flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-[#FCFBF8] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-white",
  focusRing,
);

export function ProductPicker({
  siteId,
  newHref,
  onPick,
  onClose,
}: {
  siteId: SiteId | undefined;
  /** Where "Add a new product" leads. */
  newHref: string;
  onPick: (product: ProductSummary) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const state = useLoad(`products|${siteId ?? ""}|${q}|${page}`, () => getInventory({ siteId, ...(q ? { q } : {}), page }), { keepPrevious: true });
  return (
    <SmDialog
      wide
      title={T.product}
      onClose={onClose}
      footer={
        <>
          <SmLink variant="outline" href={newHref} className="mr-auto" icon={<Plus className="h-3.5 w-3.5" aria-hidden />}>
            {T.newProduct}
          </SmLink>
          <SmButton variant="secondary" onClick={onClose}>
            {sellMoreCopy.cancel}
          </SmButton>
        </>
      }
    >
      <SearchField
        value={q}
        label={T.searchProduct}
        autoFocus
        onSearch={(next) => {
          setQ(next);
          setPage(1);
        }}
      />
      <Loaded state={state} inPanel rows={3}>
        {(data) =>
          data.rows.length === 0 ? (
            <SmEmpty inPanel title={q ? T.noMatch : T.noProducts} />
          ) : (
            <>
              <ul className={cn("max-h-[46vh] divide-y divide-[#E6E2DA] overflow-y-auto rounded-[10px] border", LINE, state.loading && "opacity-60")}>
                {data.rows.map((row) => (
                  <li key={row.product.id}>
                    <button type="button" className={rowClass} onClick={() => onPick(row.product)}>
                      <ProductImage url={row.product.imageUrl} className="h-10 w-10" />
                      <span className="min-w-0">
                        <span className={cn("block break-words font-saveful-semibold text-[13px]", INK)}>{row.product.name}</span>
                        <span className={cn("block break-words font-saveful text-[11.5px]", MUTED)}>
                          {[row.product.sku ? `${sellMoreCopy.product.sku} ${row.product.sku}` : "", row.packagingLabel ?? ""].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <Pager pagination={data.pagination} onPage={setPage} />
            </>
          )
        }
      </Loaded>
    </SmDialog>
  );
}

/** Lots that can't be listed stay visible with the reason, so nobody searches for a lot that seems to be missing. */
export function LotPicker({
  siteId,
  product,
  usable = (lot) => can(lot, "CREATE_LISTING"),
  mayAdd = true,
  onPick,
  onClose,
}: {
  siteId: SiteId | undefined;
  /** Only lots of this product. */
  product?: { id: string; name: string } | null;
  usable?: (lot: Lot) => boolean;
  /** Offers to add a stock lot; a recall is about stock that exists. */
  mayAdd?: boolean;
  onPick: (lot: Lot) => void;
  onClose: () => void;
}) {
  const ws = useSellMore();
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const productId = product?.id;
  const state = useLoad(
    `lots|${siteId ?? ""}|${productId ?? ""}|${q}|${page}`,
    () => listLots({ siteId, productId, ...(q ? { q } : {}), page }),
    { keepPrevious: true },
  );
  return (
    <SmDialog
      wide
      title={T.lot}
      subtitle={product?.name}
      onClose={onClose}
      footer={
        <>
          {mayAdd ? (
            <SmLink
              variant="outline"
              href={ws.href(`/inventory/lots/new${productId ? `?product=${encodeURIComponent(productId)}` : ""}`)}
              className="mr-auto"
              icon={<Plus className="h-3.5 w-3.5" aria-hidden />}
            >
              {T.newLot}
            </SmLink>
          ) : null}
          <SmButton variant="secondary" onClick={onClose}>
            {sellMoreCopy.cancel}
          </SmButton>
        </>
      }
    >
      <SearchField
        value={q}
        label={sellMoreCopy.searchPlaceholder}
        autoFocus
        onSearch={(next) => {
          setQ(next);
          setPage(1);
        }}
      />
      <Loaded state={state} inPanel rows={3}>
        {(data) =>
          data.rows.length === 0 ? (
            <SmEmpty inPanel title={q ? T.noMatch : product ? T.noLotsFor(product.name) : T.noLots} />
          ) : (
            <>
              <ul className={cn("max-h-[46vh] divide-y divide-[#E6E2DA] overflow-y-auto rounded-[10px] border", LINE, state.loading && "opacity-60")}>
                {data.rows.map((lot) => {
                  const ok = usable(lot);
                  return (
                    <li key={lot.id}>
                      <button type="button" disabled={!ok} className={rowClass} onClick={() => onPick(lot)}>
                        <ProductImage url={lot.product.imageUrl} className="h-10 w-10" />
                        <span className="min-w-0 flex-1">
                          <span className={cn("block break-words font-saveful-semibold text-[13px]", INK)}>{`${lot.product.name} · ${lot.batchNumber}`}</span>
                          <span className={cn("block break-words font-saveful text-[11.5px]", MUTED)}>
                            {[foodDateText(lot), ws.siteOnly ? "" : lot.siteName].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                        <span className={cn("shrink-0 text-right font-saveful-semibold text-[12px]", ok ? "text-saveful-green" : MUTED)}>
                          {ok
                            ? lot.available.units > 0
                              ? sellMoreCopy.inventory.available(lot.available.label)
                              : lot.total.label
                            : lot.openListingId
                              ? T.alreadyListed
                              : T.nothingLeft}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <Pager pagination={data.pagination} onPage={setPage} />
            </>
          )
        }
      </Loaded>
    </SmDialog>
  );
}
