"use client";

/**
 * My Products in the browser (PF2 task 3; B04A Saver Bags / B04B Saver Items; CONTRACT B.2): kind tabs, search
 * (300 ms), pages of 25, "Edit details" → B04C, "List it" → List food with step 1 skipped, head-office shared (ORG)
 * products badged "All sites". Product CSV import (PB1) with the per-row error table; "List several" (task 9).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FileUp, ListPlus, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { UnderlineTabs } from "@/components/business/kit";
import { useTaxonomy } from "@/components/savers/hooks";
import { SaversNav } from "@/components/savers/SaversNav";
import { useSaversWorkspace } from "@/components/savers/SaversWorkspace";
import { SaversError, SaversLoading, SaversNotice, SaversPage, SaversSection, inputClass, useLoadEffect } from "@/components/savers/ui";
import { saversCopy } from "@/lib/savers/copy";
import { isWriteRefused, saversErrorMessage } from "@/lib/savers/errors";
import { productImageUrl } from "@/lib/savers/taxonomy";
import { createIdempotencyKey, getProductImport, importProducts, listProducts } from "@/lib/saversApi";
import { formatMoney } from "@/lib/saversFormat";
import type { Paginated, ProductImportStatus, ProductKind, SaversProductRow } from "@/lib/saversTypes";

/** Design text (B04A / B04B). */
export const B04 = {
  BAG: { title: "Saver Bags", create: "Create New Saver Bag", saved: "Your saved bags" },
  ITEM: { title: "Saver Items", create: "Create New Saver Item", saved: "Your saved items", recent: "Recently used" },
  searchItems: "Search your saved items",
  minValue: (amount: string) => `Min. value ${amount}`,
  saverPriceShort: (amount: string) => `Saver price ${amount}`,
  retail: (amount: string) => `Retail ${amount}`,
  saverPrice: "Saver price",
  edit: "Edit details",
  listIt: "List it",
};

/** [DRAFT] strings for the portal-only parts (CSV import, bulk entry); listed for sign-off. */
export const PRODUCTS_WEB_COPY = {
  importTitle: "Import products from a CSV file",
  importBody:
    "Columns: kind, name, description, category, foodType, referencePrice, saverPrice, netWeightKg, storage, allergens, dietary, sku, gtin, scope. Up to 2,000 rows, 2 MB.",
  chooseFile: "Choose CSV file",
  importing: "Importing…",
  importDone: (ok: number, failed: number) => `${ok} imported, ${failed} with errors.`,
  importFailed: "The import failed. Check the file and try again.",
  errorsTitle: "Rows with errors",
  row: "Row",
  field: "Column",
  code: "Problem",
  listSeveral: "List several",
  previous: "Previous",
  next: "Next",
};

const PAGE_SIZE = 25;

export function ProductsScreen() {
  const ws = useSaversWorkspace();
  const router = useRouter();
  const search = useSearchParams();
  const site = ws.currentSite;
  const taxonomy = useTaxonomy(site?.siteId);
  const kind: ProductKind = search.get("kind") === "ITEM" ? "ITEM" : "BAG";
  const page = Math.max(1, Number(search.get("page")) || 1);
  const [q, setQ] = useState(search.get("q") ?? "");
  const [debounced, setDebounced] = useState(q);
  const [data, setData] = useState<Paginated<SaversProductRow> | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(q.trim()), 300);
    return () => window.clearTimeout(id);
  }, [q]);

  const load = useCallback(async () => {
    if (!site) return;
    setLoading(true);
    setError(null);
    try {
      setData(await listProducts({ kind, siteId: site.siteId, q: debounced || undefined, page, pageSize: PAGE_SIZE }));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [site, kind, debounced, page]);

  useLoadEffect(load);

  const setQuery = (patch: Record<string, string | null>) => {
    const params = new URLSearchParams(search.toString());
    for (const [key, value] of Object.entries(patch)) {
      if (value === null) params.delete(key);
      else params.set(key, value);
    }
    router.replace(`?${params.toString()}`);
  };

  const t = B04[kind];

  return (
    <SaversPage
      title={t.title}
      actions={
        !ws.readOnly ? (
          <>
            <Button href={ws.href(`/products/bulk?kind=${kind}`)} variant="secondary">
              <ListPlus className="mr-1.5 h-4 w-4" aria-hidden />
              {PRODUCTS_WEB_COPY.listSeveral}
            </Button>
            <Button href={ws.href(`/list?kind=${kind}`)} className="!bg-savers-blue">
              <Plus className="mr-1.5 h-4 w-4" aria-hidden />
              {t.create}
            </Button>
          </>
        ) : null
      }
    >
      <SaversNav />
      <UnderlineTabs
        tabs={[
          { key: "BAG", label: B04.BAG.title },
          { key: "ITEM", label: B04.ITEM.title },
        ]}
        value={kind}
        onChange={(key) => setQuery({ kind: key, page: null })}
        label={saversCopy.header.title}
      />

      <SaversSection title={kind === "ITEM" && !debounced ? `${t.saved} · ${B04.ITEM.recent}` : t.saved} action={data ? <span className="font-saveful text-sm text-[#6B6A65]">{data.pagination.total}</span> : null}>
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A8984]" aria-hidden />
          <span className="sr-only">{kind === "BAG" ? saversCopy.products.searchBags : B04.searchItems}</span>
          <input
            className={`${inputClass} pl-9`}
            placeholder={kind === "BAG" ? saversCopy.products.searchBags : B04.searchItems}
            value={q}
            onChange={(event) => {
              setQ(event.target.value);
              if (page !== 1) setQuery({ page: null });
            }}
          />
        </label>
        <div className="mt-4">
          {!site ? (
            <SaversNotice tone="warning" title={saversCopy.activation.sitesNone} />
          ) : loading && !data ? (
            <SaversLoading rows={3} />
          ) : error ? (
            <SaversError message={saversErrorMessage(error)} onRetry={() => void load()} />
          ) : !data || data.rows.length === 0 ? (
            <SaversNotice tone="info" title={debounced ? saversCopy.products.noResults : saversCopy.manage.emptyTab} />
          ) : (
            <ul className="divide-y divide-[#EFEDE7]" aria-busy={loading}>
              {data.rows.map((product) => (
                <ProductRow key={product.id} product={product} image={productImageUrl(product.imageUrl, product.categoryKey, taxonomy)} editHref={ws.href(`/products/${encodeURIComponent(product.id)}`)} listHref={ws.href(`/list?product=${encodeURIComponent(product.id)}`)} canList={!ws.readOnly} currency={ws.activation?.market.currency ?? "AUD"} />
              ))}
            </ul>
          )}
        </div>
        {data && data.pagination.totalPages > 1 ? (
          <div className="mt-4 flex items-center justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" disabled={page <= 1} onClick={() => setQuery({ page: String(page - 1) })}>
              {PRODUCTS_WEB_COPY.previous}
            </Button>
            <span className="font-saveful text-sm text-[#6B6A65]">
              {page} / {data.pagination.totalPages}
            </span>
            <Button type="button" variant="secondary" size="sm" disabled={page >= data.pagination.totalPages} onClick={() => setQuery({ page: String(page + 1) })}>
              {PRODUCTS_WEB_COPY.next}
            </Button>
          </div>
        ) : null}
      </SaversSection>

      {!ws.readOnly ? <ProductImport siteId={site?.siteId ?? null} onDone={() => void load()} onRefused={() => ws.setReadOnly(true)} /> : null}
    </SaversPage>
  );
}

function ProductRow({ product, image, editHref, listHref, canList, currency }: { product: SaversProductRow; image: string | null; editHref: string; listHref: string; canList: boolean; currency: string }) {
  const ref = product.referencePriceMinor;
  const saver = product.saverPriceMinor;
  const money = (minor: number) => formatMoney(minor, currency).replace(/\.00$/, "");
  return (
    <li className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
      <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-savers-blue-tint">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" className="h-full w-full object-cover" />
        ) : null}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-saveful-semibold text-sm text-[#1A1A1B]">{product.name}</p>
          {product.scope === "ORG" ? (
            <span className="rounded-full bg-savers-blue-tint px-2 py-0.5 font-saveful-semibold text-[11px] text-savers-blue">{saversCopy.library.sharedBadge}</span>
          ) : null}
        </div>
        <p className="truncate font-saveful text-xs text-[#6B6A65]">{product.description}</p>
        <p className="font-saveful text-xs text-[#4F4E4A]">
          {product.kind === "BAG"
            ? [ref !== null ? B04.minValue(money(ref)) : null, saver !== null ? B04.saverPriceShort(money(saver)) : null].filter(Boolean).join(" · ")
            : [ref !== null ? B04.retail(formatMoney(ref, currency)) : null, saver !== null ? `${formatMoney(saver, currency)} ${B04.saverPrice}` : null].filter(Boolean).join(" · ")}
        </p>
      </div>
      <div className="flex shrink-0 gap-2">
        <Link href={editHref} className="inline-flex h-9 items-center rounded-lg border border-[#DAD7CF] px-3 font-saveful-semibold text-xs text-[#1A1A1B] hover:bg-black/[0.03]">
          {B04.edit}
        </Link>
        {canList ? (
          <Link href={listHref} className="inline-flex h-9 items-center rounded-lg bg-savers-blue px-3 font-saveful-semibold text-xs text-white hover:brightness-110">
            {B04.listIt}
          </Link>
        ) : null}
      </div>
    </li>
  );
}

/** PB1: upload → 202 { jobId } → poll every 2 s until COMPLETED/FAILED → show the per-row errors. */
function ProductImport({ siteId, onDone, onRefused }: { siteId: number | null; onDone: () => void; onRefused: () => void }) {
  const [status, setStatus] = useState<ProductImportStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);

  const poll = (jobId: string) => {
    timer.current = window.setTimeout(async () => {
      try {
        const next = await getProductImport(jobId);
        setStatus(next);
        if (next.status === "COMPLETED" || next.status === "FAILED") {
          setBusy(false);
          onDone();
        } else poll(jobId);
      } catch (err) {
        setBusy(false);
        setError(saversErrorMessage(err));
      }
    }, 2000);
  };

  const upload = async (file: File) => {
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      const { jobId } = await importProducts(file, { siteId: siteId ?? undefined, idempotencyKey: createIdempotencyKey() });
      poll(jobId);
    } catch (err) {
      setBusy(false);
      if (isWriteRefused(err)) onRefused();
      setError(saversErrorMessage(err));
    }
  };

  return (
    <SaversSection title={PRODUCTS_WEB_COPY.importTitle}>
      <p className="font-saveful text-sm text-[#6B6A65]">{PRODUCTS_WEB_COPY.importBody}</p>
      <div className="mt-3">
        <Button type="button" variant="secondary" disabled={busy} onClick={() => fileRef.current?.click()}>
          <FileUp className="mr-1.5 h-4 w-4" aria-hidden />
          {busy ? PRODUCTS_WEB_COPY.importing : PRODUCTS_WEB_COPY.chooseFile}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          data-testid="product-import-file"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void upload(file);
            event.target.value = "";
          }}
        />
      </div>
      {error ? (
        <div className="mt-3">
          <SaversNotice tone="danger" title={error} />
        </div>
      ) : null}
      {status && (status.status === "COMPLETED" || status.status === "FAILED") ? (
        <div className="mt-4 flex flex-col gap-3">
          <SaversNotice
            tone={status.status === "FAILED" ? "danger" : status.rowsFailed ? "warning" : "success"}
            title={status.status === "FAILED" ? PRODUCTS_WEB_COPY.importFailed : PRODUCTS_WEB_COPY.importDone(status.rowsOk, status.rowsFailed)}
          />
          {status.errors.length ? (
            <div className="overflow-x-auto rounded-xl border border-[#E7E4DC]">
              <table className="w-full min-w-[420px] text-left font-saveful text-sm">
                <caption className="sr-only">{PRODUCTS_WEB_COPY.errorsTitle}</caption>
                <thead className="bg-[#F7F6F2] text-xs text-[#6B6A65]">
                  <tr>
                    <th scope="col" className="px-3 py-2">{PRODUCTS_WEB_COPY.row}</th>
                    <th scope="col" className="px-3 py-2">{PRODUCTS_WEB_COPY.field}</th>
                    <th scope="col" className="px-3 py-2">{PRODUCTS_WEB_COPY.code}</th>
                  </tr>
                </thead>
                <tbody>
                  {status.errors.map((row, index) => (
                    <tr key={`${row.row}-${row.field}-${index}`} className="border-t border-[#EFEDE7]">
                      <td className="px-3 py-2">{row.row}</td>
                      <td className="px-3 py-2">{row.field ?? "—"}</td>
                      <td className="px-3 py-2 text-savers-red">{row.code}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      ) : null}
    </SaversSection>
  );
}
