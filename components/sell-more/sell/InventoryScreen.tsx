"use client";

/** M02 My Inventory: products, and the surplus stock lots of each. */
import { Package, Plus } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { card, INK, MUTED } from "@/components/savers/dashboard/kit";
import { TradeRow } from "@/components/sell-more/buy/PurchasesScreen";
import { SellMoreGate } from "@/components/sell-more/Gate";
import { Loaded, Pager, SmButton, SmEmpty, SmLink, SmNotice, SmPage, SmPill, SubTabs } from "@/components/sell-more/kit";
import { SearchField, SiteFilter, useListQuery } from "@/components/sell-more/sell/parts";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { useLoad } from "@/components/sell-more/useLoad";
import { can } from "@/lib/sell-more/actions";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { foodDateText, numberText } from "@/lib/sell-more/format";
import { getInventory, listLots } from "@/lib/sellMoreApi";
import type { InventoryRow, Lot } from "@/lib/sellMoreTypes";
import { cn } from "@/lib/utils";

/** M02, verbatim. */
const M02 = {
  title: "My Inventory",
  subtitle: "Products you sell, and the surplus stock lots you have of each.",
  addProduct: "Add product",
  addLot: "Add stock lot",
  search: "Search products, SKU or batch",
  products: "Products",
  lots: "Stock lots",
  lotCount: (n: number) => (n === 0 ? "No stock lots" : n === 1 ? "1 stock lot" : `${numberText(n)} stock lots`),
  foot: "Products are saved once and reused. My Inventory doesn’t replace your warehouse system.",
};
const T = sellMoreCopy.inventory;

export function InventoryScreen() {
  const ws = useSellMore();
  const query = useListQuery("/inventory");
  const params = useSearchParams();
  const lots = query.get("tab") === "lots";
  const productId = query.get("product") ?? undefined;
  const { siteId, q, page } = query;
  const common = { siteId, ...(q ? { q } : {}), page };
  const key = `${siteId ?? ""}|${q}|${page}`;
  const products = useLoad(ws.setup && !lots ? key : null, () => getInventory(common), { keepPrevious: true });
  const lotList = useLoad(ws.setup && lots ? `${key}|${productId ?? ""}` : null, () => listLots({ ...common, productId }), { keepPrevious: true });
  // The numbers on both tabs come from the inventory answer; the lots tab asks for them once.
  const totals = useLoad(ws.setup && lots ? `totals|${siteId ?? ""}` : null, () => getInventory({ siteId, page: 1 }));
  const counts = lots ? totals.data?.totals : products.data?.totals;
  const label = (text: string, n: number | undefined) => (n === undefined ? text : `${text} (${numberText(n)})`);
  const mayAdd = Boolean(ws.setup?.canSell);
  const done = params.get("done");

  const nothing = q ? (
    <SmEmpty
      title={T.noMatch(q)}
      action={
        <SmButton variant="secondary" onClick={() => query.set({ q: null })}>
          {T.clearSearch}
        </SmButton>
      }
    >
      {T.noMatchBody}
    </SmEmpty>
  ) : lots ? (
    <SmEmpty title={T.noLots} action={mayAdd ? <SmLink href={ws.href(`/inventory/lots/new${productId ? `?product=${encodeURIComponent(productId)}` : ""}`)}>{M02.addLot}</SmLink> : null}>
      {T.noLotsBody}
    </SmEmpty>
  ) : (
    <SmEmpty title={T.noProducts} action={mayAdd ? <SmLink href={ws.href("/inventory/products/new")}>{M02.addProduct}</SmLink> : null}>
      {T.noProductsBody}
    </SmEmpty>
  );

  return (
    <SmPage
      crumbs={[{ label: sellMoreCopy.dashboard, href: ws.homeHref }, { label: sellMoreCopy.nav.label, href: ws.href() }, { label: M02.title }]}
      title={M02.title}
      subtitle={M02.subtitle}
      actions={
        mayAdd ? (
          <>
            <SmLink variant="outline" href={ws.href("/inventory/products/new")} icon={<Plus className="h-3.5 w-3.5" aria-hidden />}>
              {M02.addProduct}
            </SmLink>
            <SmLink href={ws.href("/inventory/lots/new")} icon={<Plus className="h-3.5 w-3.5" aria-hidden />}>
              {M02.addLot}
            </SmLink>
          </>
        ) : null
      }
    >
      <SellMoreGate need="sell">
        {done === "product" ? (
          <SmNotice tone="success" title={sellMoreCopy.product.saved} />
        ) : done === "removed" ? (
          <SmNotice tone="success" title={sellMoreCopy.lot.removed} />
        ) : null}
        <div className="flex flex-wrap items-center gap-2.5">
          <SubTabs
            label={M02.title}
            tabs={[
              { key: "products", label: label(M02.products, counts?.products) },
              { key: "lots", label: label(M02.lots, counts?.lots) },
            ]}
            value={lots ? "lots" : "products"}
            onChange={(next) => query.set({ tab: next === "lots" ? "lots" : null, product: null })}
          />
          <SearchField value={q} label={M02.search} onSearch={(next) => query.set({ q: next })} className="basis-[240px]" />
          <SiteFilter siteId={siteId} onChange={(next) => query.set({ site: next })} />
        </div>
        {lots ? (
          <Loaded state={lotList}>
            {(data) => (
              <div className={cn("flex flex-col gap-3 transition-opacity motion-reduce:transition-none", lotList.loading && "opacity-60")}>
                {productId ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className={cn("min-w-0 break-words font-saveful-semibold text-[13px]", INK)}>
                      {data.rows[0] ? T.ofProduct(data.rows[0].product.name) : M02.lots}
                    </h2>
                    <SmButton variant="quiet" small onClick={() => query.set({ product: null })}>
                      {T.showAll}
                    </SmButton>
                  </div>
                ) : null}
                {data.rows.length ? (
                  <ul className={cn(card, "divide-y divide-[#E6E2DA] overflow-hidden")}>
                    {data.rows.map((lot) => (
                      <LotRow key={lot.id} lot={lot} />
                    ))}
                  </ul>
                ) : (
                  nothing
                )}
                <Pager pagination={data.pagination} onPage={(next) => query.set({ page: next })} />
              </div>
            )}
          </Loaded>
        ) : (
          <Loaded state={products}>
            {(data) => (
              <div className={cn("flex flex-col gap-3 transition-opacity motion-reduce:transition-none", products.loading && "opacity-60")}>
                {data.rows.length ? (
                  <ul className={cn(card, "divide-y divide-[#E6E2DA] overflow-hidden")}>
                    {data.rows.map((row) => (
                      <ProductRow key={row.product.id} row={row} mayAdd={mayAdd} siteId={siteId} />
                    ))}
                  </ul>
                ) : (
                  nothing
                )}
                <Pager pagination={data.pagination} onPage={(next) => query.set({ page: next })} />
              </div>
            )}
          </Loaded>
        )}
        <p className={cn("text-center font-saveful text-[11.5px] leading-[1.45]", MUTED)}>{M02.foot}</p>
      </SellMoreGate>
    </SmPage>
  );
}

function ProductRow({ row, mayAdd, siteId }: { row: InventoryRow; mayAdd: boolean; siteId: number | undefined }) {
  const ws = useSellMore();
  const { product, lotCount, stock } = row;
  const id = encodeURIComponent(product.id);
  return (
    <TradeRow
      href={ws.href(lotCount > 0 ? `/inventory?tab=lots&product=${id}${siteId && !ws.siteOnly ? `&site=${siteId}` : ""}` : `/inventory/products/${id}`)}
      imageUrl={product.imageUrl}
      title={product.name}
      meta={[product.sku ? `${T_SKU} ${product.sku}` : "", row.packagingLabel ?? ""].filter(Boolean).join(" · ")}
      pill={null}
      note={
        <span className={lotCount > 0 ? "font-saveful-semibold text-saveful-green" : "text-[#77727A]"}>
          {[M02.lotCount(lotCount), lotCount > 0 && stock ? (stock.units > 0 ? stock.label : T.allUsed) : ""].filter(Boolean).join(" · ")}
        </span>
      }
      action={
        <>
          <SmLink small variant="secondary" href={ws.href(`/inventory/products/${id}`)} label={`${T.editProduct}, ${product.name}`}>
            {ws.viewOnly ? sellMoreCopy.view : T.editProduct}
          </SmLink>
          {mayAdd ? (
            <SmLink small variant="outline" href={ws.href(`/inventory/lots/new?product=${id}`)} label={T.addLot(product.name)}>
              {M02.addLot}
            </SmLink>
          ) : null}
        </>
      }
    />
  );
}
const T_SKU = sellMoreCopy.product.sku;

function LotRow({ lot }: { lot: Lot }) {
  const ws = useSellMore();
  const id = encodeURIComponent(lot.id);
  const available = lot.available.units > 0;
  return (
    <TradeRow
      href={ws.href(`/inventory/lots/${id}`)}
      imageUrl={lot.product.imageUrl}
      title={`${lot.product.name} · ${lot.batchNumber}`}
      meta={[foodDateText(lot), ws.siteOnly ? "" : lot.siteName, lot.locationNote ?? ""].filter(Boolean).join(" · ")}
      pill={
        <>
          {available ? <SmPill tone="green">{T.available(lot.available.label)}</SmPill> : null}
          {lot.listed.units > 0 ? <SmPill tone="purple">{T.listedNow(lot.listed.label)}</SmPill> : null}
          {!available && lot.listed.units === 0 ? <SmPill tone="grey">{T.allUsed}</SmPill> : null}
        </>
      }
      action={
        lot.openListingId ? (
          <SmLink small variant="secondary" href={ws.href(`/listings/${encodeURIComponent(lot.openListingId)}`)} label={`${sellMoreCopy.lot.viewListing}, ${lot.product.name} ${lot.batchNumber}`}>
            {sellMoreCopy.lot.viewListing}
          </SmLink>
        ) : can(lot, "CREATE_LISTING") ? (
          <SmLink small variant="outline" href={ws.href(`/list?lot=${id}`)} icon={<Package className="h-3.5 w-3.5" aria-hidden />} label={`${LIST_STOCK}, ${lot.product.name} ${lot.batchNumber}`}>
            {LIST_STOCK}
          </SmLink>
        ) : null
      }
    />
  );
}
/** D08, verbatim. */
const LIST_STOCK = "List stock";
