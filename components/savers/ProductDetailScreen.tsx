"use client";

/**
 * B04C Product details in the browser (PF2 task 3; CONTRACT B.2 `GET|PATCH|DELETE /savers/products/:id`). Copy from
 * B04C-Product-Details.html. The stock panel shows the API's numbers as returned; stock tracking is optional, so a
 * missing record shows "—". Shared (ORG) products are read-only for anyone but head office (R-PRD-04; the server
 * answers 403 and the page turns read-only).
 */
import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useTaxonomy } from "@/components/savers/hooks";
import { SaversNav } from "@/components/savers/SaversNav";
import { useSaversWorkspace } from "@/components/savers/SaversWorkspace";
import {
  ChipGroup,
  ConfirmDialog,
  Field,
  SaversError,
  SaversLoading,
  SaversNotice,
  SaversPage,
  SaversSection,
  inputClass,
  useFlash,
  useLoadEffect,
} from "@/components/savers/ui";
import { saversCopy } from "@/lib/savers/copy";
import { isWriteRefused, saversErrorMessage } from "@/lib/savers/errors";
import { categoryLabel, enumLabel } from "@/lib/savers/taxonomy";
import { archiveProduct, getProduct, updateProduct } from "@/lib/saversApi";
import type { SaversProduct, UpdateProductRequest } from "@/lib/saversTypes";

/** Design text (B04C). */
export const B04C = {
  title: "Product details",
  subtitle: "Saved once, used by every module.",
  /** [DRAFT] The design shows an item only. */
  bagSubtitle: "For Saveful Savers. Saver Bags can’t be sold on Sell More.",
  modules: ["Saveful Savers", "Sell More", "Saveful Connect", "Make Food Count"],
  netWeight: "Net weight per item",
  storage: "Storage",
  packaging: "Packaging",
  itemsPerCarton: "Items per carton",
  cartonsPerPallet: "Cartons per pallet",
  cartonHint: "Needed only if you sell by the carton or pallet on Sell More. Weights are used for food reports.",
  stockToday: "Stock today",
  listedSavers: "Listed on Saveful Savers",
  listedSellMore: "Listed on Sell More",
  offeredConnect: "Offered on Saveful Connect",
  notListed: "Not listed",
  oneBalance: "One stock balance: the same pot can never be sold or donated twice.",
  save: "Save product",
  optional: "Optional",
};

function gramsText(kg: number | null) {
  // Unit conversion for the input only (kg stored, grams shown); not a price.
  return kg === null ? "" : String(Math.round(kg * 1000));
}

export function ProductDetailScreen({ productId }: { productId: string }) {
  const ws = useSaversWorkspace();
  const router = useRouter();
  const taxonomy = useTaxonomy(ws.currentSite?.siteId);
  const [product, setProduct] = useState<SaversProduct | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [grams, setGrams] = useState("");
  const [storage, setStorage] = useState<string | null>(null);
  const [perCarton, setPerCarton] = useState("");
  const [perPallet, setPerPallet] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [refused, setRefused] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [flash, setFlash] = useFlash();

  const apply = (next: SaversProduct) => {
    setProduct(next);
    setGrams(gramsText(next.netWeightKg));
    setStorage(next.storage);
    setPerCarton(next.itemsPerCarton === null ? "" : String(next.itemsPerCarton));
    setPerPallet(next.cartonsPerPallet === null ? "" : String(next.cartonsPerPallet));
  };

  const load = useCallback(async () => {
    setError(null);
    try {
      apply(await getProduct(productId, ws.currentSite ? { siteId: ws.currentSite.siteId } : {}));
    } catch (err) {
      setError(err);
    }
  }, [productId, ws.currentSite]);

  useLoadEffect(load);

  const back = { href: ws.href(`/products${product ? `?kind=${product.kind}` : ""}`), label: saversCopy.header.back };
  if (error) return <SaversPage title={B04C.title} back={back}><SaversError message={saversErrorMessage(error)} onRetry={() => void load()} /></SaversPage>;
  if (!product) return <SaversPage title={B04C.title} back={back}><SaversLoading rows={4} /></SaversPage>;

  const lockedShared = product.scope === "ORG" && !ws.headOffice;
  const readOnly = ws.readOnly || refused || lockedShared;
  const intOrNull = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : null);

  const save = async () => {
    const body: UpdateProductRequest = {};
    const kg = /^\d+$/.test(grams.trim()) ? Number(grams.trim()) / 1000 : grams.trim() === "" ? null : undefined;
    if (kg !== undefined && kg !== product.netWeightKg) body.netWeightKg = kg;
    if (storage && storage !== product.storage) body.storage = storage;
    const carton = intOrNull(perCarton);
    if (carton !== product.itemsPerCarton) body.itemsPerCarton = carton;
    const pallet = intOrNull(perPallet);
    if (pallet !== product.cartonsPerPallet) body.cartonsPerPallet = pallet;
    if (!Object.keys(body).length) return;
    setBusy(true);
    setProblem(null);
    try {
      apply(await updateProduct(product.id, body));
      setFlash(saversCopy.products.saved);
    } catch (err) {
      if (isWriteRefused(err)) setRefused(true);
      setProblem(isWriteRefused(err) ? saversCopy.library.headOfficeOnly : saversErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const archive = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await archiveProduct(product.id);
      router.push(ws.href(`/products?kind=${product.kind}`));
    } catch (err) {
      if (isWriteRefused(err)) setRefused(true);
      setProblem(isWriteRefused(err) ? saversCopy.library.headOfficeOnly : saversErrorMessage(err));
      setBusy(false);
      setConfirmArchive(false);
    }
  };

  // Sell More sells single products by the carton or pallet, never bags, so a bag shows nothing of it.
  const bag = product.kind === "BAG";
  const stock = product.stock;
  const n = (value: number | null | undefined) => (value === null || value === undefined ? "—" : String(value));

  return (
    <SaversPage title={B04C.title} subtitle={bag ? B04C.bagSubtitle : B04C.subtitle} back={back}>
      <SaversNav />
      {lockedShared ? <SaversNotice tone="info" title={saversCopy.library.headOfficeOnly} /> : null}
      {flash ? <SaversNotice tone="success" title={flash} /> : null}
      {problem ? <SaversNotice tone="danger" title={problem} /> : null}

      <SaversSection>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-saveful-bold text-lg text-[#1A1A1B]">{product.name}</h2>
          {product.scope === "ORG" ? (
            <span className="rounded-full bg-savers-blue-tint px-2 py-0.5 font-saveful-semibold text-[11px] text-savers-blue">{saversCopy.library.sharedBadge}</span>
          ) : null}
        </div>
        <p className="font-saveful text-sm text-[#6B6A65]">
          {[product.sku ? `SKU ${product.sku}` : null, categoryLabel(product.categoryKey, taxonomy)].filter(Boolean).join(" · ")}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {B04C.modules.filter((label) => !bag || label !== "Sell More").map((label) => (
            <span key={label} className="rounded-full border border-[#E7E4DC] px-2.5 py-0.5 font-saveful text-xs text-[#4F4E4A]">
              {label}
            </span>
          ))}
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <Field label={B04C.netWeight} required htmlFor="weight">
            <div className="relative">
              <input id="weight" className={`${inputClass} pr-8`} inputMode="numeric" value={grams} disabled={readOnly} onChange={(event) => setGrams(event.target.value.replace(/\D/g, ""))} />
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center font-saveful text-sm text-[#6B6A65]">{saversCopy.products.grams}</span>
            </div>
          </Field>
          <Field label={B04C.storage} required>
            <ChipGroup
              label={B04C.storage}
              options={(taxonomy?.storageKinds ?? [product.storage]).map((key) => ({ key, label: enumLabel(key) }))}
              value={storage ? [storage] : []}
              onToggle={(key) => {
                if (!readOnly) setStorage(key);
              }}
            />
          </Field>
          {bag ? null : (
            <>
              <p className="flex items-center justify-between gap-2.5 border-t border-[#EFEDE7] pt-4 md:col-span-2">
                <span className="font-saveful-bold text-[15px] text-[#1A1A1B]">{B04C.packaging}</span>
                <span className="font-saveful text-[12.5px] text-[#6B6A65]">{B04C.optional}</span>
              </p>
              <Field label={B04C.itemsPerCarton} htmlFor="carton">
                <input id="carton" className={inputClass} inputMode="numeric" value={perCarton} disabled={readOnly} onChange={(event) => setPerCarton(event.target.value.replace(/\D/g, ""))} />
              </Field>
              <Field label={B04C.cartonsPerPallet} htmlFor="pallet">
                <input id="pallet" className={inputClass} inputMode="numeric" value={perPallet} disabled={readOnly} onChange={(event) => setPerPallet(event.target.value.replace(/\D/g, ""))} />
              </Field>
            </>
          )}
        </div>
        {bag ? null : <p className="mt-2 font-saveful text-xs text-[#6B6A65]">{B04C.cartonHint}</p>}
      </SaversSection>

      <SaversSection title={B04C.stockToday} action={stock?.onHandKg != null ? <span className="font-saveful-semibold text-sm text-[#1A1A1B]">{`${n(stock.onHandUnits)} · ${stock.onHandKg} kg`}</span> : null}>
        {stock ? (
          <dl className="divide-y divide-[#EFEDE7]">
            {[
              [B04C.listedSavers, stock.listedSavers],
              ...(bag ? [] : [[B04C.listedSellMore, stock.listedSellMore]]),
              [B04C.offeredConnect, stock.offeredConnect],
              [B04C.notListed, stock.notListed],
            ].map(([label, value]) => (
              <div key={String(label)} className="flex justify-between py-2">
                <dt className="font-saveful text-sm text-[#4F4E4A]">{label}</dt>
                <dd className="font-saveful-semibold text-sm text-[#1A1A1B]">{n(value as number | null)}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="font-saveful text-sm text-[#6B6A65]">—</p>
        )}
        <p className="mt-3 font-saveful text-xs text-[#6B6A65]">{B04C.oneBalance}</p>
      </SaversSection>

      {!readOnly ? (
        <div className="flex flex-wrap justify-between gap-2">
          <Button type="button" variant="secondary" className="!text-savers-red" disabled={busy} onClick={() => setConfirmArchive(true)}>
            {saversCopy.products.archive}
          </Button>
          <Button type="button" className="!bg-savers-blue" disabled={busy} onClick={() => void save()}>
            {B04C.save}
          </Button>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmArchive}
        title={saversCopy.products.archiveTitle}
        body={saversCopy.products.archiveBody}
        confirmLabel={saversCopy.products.archiveConfirm}
        cancelLabel={saversCopy.products.cancel}
        danger
        busy={busy}
        onClose={() => setConfirmArchive(false)}
        onConfirm={() => void archive()}
      />
    </SaversPage>
  );
}
