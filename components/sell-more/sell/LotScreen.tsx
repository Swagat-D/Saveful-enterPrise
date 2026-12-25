"use client";

/**
 * M03 Stock lot: one batch of a product at one site. Quantities are typed as pallets, cartons and products; the
 * "Calculated" box moves while typing, and a saved lot shows the server's numbers.
 */
import { useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, Search, Trash2 } from "lucide-react";
import { INK, LINE, MUTED } from "@/components/savers/dashboard/kit";
import { SellMoreGate } from "@/components/sell-more/Gate";
import {
  ActionError,
  ConfirmStep,
  InfoRows,
  Loaded,
  ProductImage,
  RadioChips,
  SmButton,
  SmError,
  SmField,
  SmInput,
  SmLink,
  SmLoading,
  SmNotice,
  SmPage,
  SmSection,
  SmSelect,
} from "@/components/sell-more/kit";
import { DocumentDrop } from "@/components/sell-more/sell/DocumentDrop";
import { ProductPicker } from "@/components/sell-more/sell/pickers";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { useUploads } from "@/components/sell-more/trade/useUploads";
import { useAction } from "@/components/sell-more/useAction";
import { useDraft } from "@/components/sell-more/useDraft";
import { useLoad } from "@/components/sell-more/useLoad";
import { getProduct } from "@/lib/saversApi";
import { can } from "@/lib/sell-more/actions";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { sellMoreErrorIs, sellMoreErrorMessage, type SellMoreError } from "@/lib/sell-more/errors";
import { browserZone, CONDITION_LABEL, DATE_TYPE_LABEL, numberText, SURPLUS_LABEL, weightText } from "@/lib/sell-more/format";
import {
  calculate,
  emptyLotForm,
  lotChanges,
  lotFormOf,
  lotRequest,
  validateLot,
  withProduct,
  type LotErrors,
  type LotField,
  type LotForm,
} from "@/lib/sell-more/lotForm";
import { createLot, deleteLot, getLot, updateLot } from "@/lib/sellMoreApi";
import type { Lot, LotCondition, LotDateType, SurplusReason } from "@/lib/sellMoreTypes";
import { localDateInZone } from "@/lib/saversFormat";
import type { SaversProduct } from "@/lib/saversTypes";
import { cn } from "@/lib/utils";

/** M03, verbatim. */
const M03 = {
  title: (batch: string) => `Stock lot ${batch}`,
  sku: (sku: string) => `SKU ${sku}`,
  packaging: "Packaging",
  pallets: "Pallets",
  perPallet: "Cartons per pallet",
  perCarton: "Products per carton",
  calculated: "Calculated",
  cartons: "Cartons",
  products: "Products",
  netWeight: (each: string) => `Net weight (${each} each)`,
  batch: "Batch number",
  condition: "Condition",
  reason: "Reason for surplus",
  location: "Stock location",
  documents: "Documents (optional)",
  createListing: "Create listing from this lot",
};
const T = sellMoreCopy.lot;
const MAX_DOCUMENTS = 10;
const DATE_TYPES: LotDateType[] = ["BEST_BEFORE", "USE_BY", "NOT_APPLICABLE"];
const CONDITIONS = Object.keys(CONDITION_LABEL) as LotCondition[];
const REASONS = Object.keys(SURPLUS_LABEL) as SurplusReason[];

export function LotScreen({ id }: { id: string | null }) {
  const ws = useSellMore();
  const params = useSearchParams();
  const state = useLoad(ws.setup && id ? `lot-${id}` : null, () => getLot(id ?? ""));
  const productId = id ? null : params.get("product");
  const siteId = ws.currentSite?.siteId;
  const product = useLoad(ws.setup && productId ? `product-${productId}` : null, () => getProduct(productId ?? "", { siteId }));
  const lot = state.data;
  const list = ws.href("/inventory?tab=lots");
  const title = lot ? M03.title(lot.batchNumber) : id ? sellMoreCopy.loading : T.newTitle;
  return (
    <SmPage
      crumbs={[
        { label: sellMoreCopy.dashboard, href: ws.homeHref },
        { label: sellMoreCopy.nav.label, href: ws.href() },
        { label: sellMoreCopy.nav.inventory, href: list },
        { label: lot ? lot.batchNumber : T.newTitle },
      ]}
      title={title}
      subtitle={lot ? [lot.product.name, lot.product.sku ? M03.sku(lot.product.sku) : ""].filter(Boolean).join(" · ") : null}
      actions={
        lot && can(lot, "CREATE_LISTING") ? (
          <SmLink href={ws.href(`/list?lot=${encodeURIComponent(lot.id)}`)}>{M03.createListing}</SmLink>
        ) : lot?.openListingId ? (
          <SmLink variant="outline" href={ws.href(`/listings/${encodeURIComponent(lot.openListingId)}`)}>
            {T.viewListing}
          </SmLink>
        ) : null
      }
    >
      <SellMoreGate need={id ? "sell" : "sellNew"}>
        {id ? (
          <Loaded state={state} rows={6} back={{ href: list, label: T.back }}>
            {(data) => <LotEditor key={data.id} lot={data} product={null} onLot={state.setData} reload={state.reload} />}
          </Loaded>
        ) : productId && !product.data ? (
          product.error ? (
            <SmError error={product.error} onRetry={() => void product.reload()} back={{ href: list, label: T.back }} />
          ) : (
            <SmLoading rows={6} />
          )
        ) : (
          <LotEditor key={productId ?? "new"} lot={null} product={product.data} />
        )}
      </SellMoreGate>
    </SmPage>
  );
}

function LotEditor({
  lot,
  product,
  onLot,
  reload,
}: {
  lot: Lot | null;
  /** The product a new lot starts with. */
  product: SaversProduct | null;
  onLot?: (lot: Lot) => void;
  reload?: () => Promise<Lot | null>;
}) {
  const ws = useSellMore();
  const router = useRouter();
  const params = useSearchParams();
  const blank = emptyLotForm(ws.currentSite?.siteId ?? null);
  // Back from "Add a new product": the lot being typed goes on, with the new product.
  const carried = params.get("draft");
  const draftOf = carried ?? product?.id ?? "";
  const draft = useDraft<LotForm>(
    lot ? `lot-${lot.id}-${lot.version}` : `lot-new-${draftOf}`,
    lot ? lotFormOf(lot) : product ? withProduct(blank, product) : blank,
  );
  const { value: form, setValue } = draft;
  const [applied, setApplied] = useState(false);
  if (!lot && carried !== null && product && !applied) {
    setApplied(true);
    setValue((current) => withProduct(current, product));
  }
  const [errors, setErrors] = useState<LotErrors>({});
  const [notice, setNotice] = useState<{ tone: "danger" | "success" | "warning"; text: string } | null>(
    lot && params.get("done") === "saved" ? { tone: "success", text: can(lot, "CREATE_LISTING") ? T.savedNext : T.saved } : null,
  );
  const [picking, setPicking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [loose, setLoose] = useState(false);
  const { run, busy, error, clearError } = useAction();
  const chosen = useAction();
  const top = useRef<HTMLDivElement>(null);
  const uploads = useUploads({
    purpose: "LOT",
    max: MAX_DOCUMENTS - form.documents.length,
    onUploaded: (doc) => setValue((current) => ({ ...current, documents: [...current.documents, doc] })),
  });

  const locked = lot ? !can(lot, "EDIT") : ws.viewOnly || !ws.setup?.canSell;
  // Buyers have seen these details, so svforb accepts only a new quantity, location or documents (R-SM-INV-06).
  const listed = lot !== null && !can(lot, "DELETE") && (can(lot, "RECALL") || lot.openListingId !== null || lot.listed.units + lot.sold.units > 0);
  const fixed = locked || listed;
  const showLoose = loose || Boolean(form.cartons || form.units);
  const sum = calculate(form);
  const zone = browserZone();
  const passed = Boolean(form.foodDate) && form.foodDateType !== "NOT_APPLICABLE" && form.foodDate < localDateInZone(new Date(), zone);

  const patch = (next: Partial<LotForm>, ...fields: LotField[]) => {
    draft.patch(next);
    setNotice(null);
    if (fields.length) setErrors((current) => without(current, fields));
  };
  const toTop = () => top.current?.scrollIntoView?.({ block: "nearest" });
  const digits = (key: "pallets" | "cartonsPerPallet" | "unitsPerCarton" | "cartons" | "units", max = 7) => ({
    inputMode: "numeric" as const,
    maxLength: max,
    value: form[key],
    onChange: (event: { target: { value: string } }) => patch({ [key]: event.target.value.replace(/\D/g, "") } as Partial<LotForm>, "packaging"),
  });

  const pick = (productId: string) => {
    setPicking(false);
    void chosen.run("product", productId, () => getProduct(productId, { siteId: form.siteId ?? undefined }), {
      onDone: (next) => {
        setValue((current) => withProduct(current, next));
        setErrors((current) => without(current, ["product", "packaging"]));
      },
    });
  };

  const refused = (e: SellMoreError) => {
    if (sellMoreErrorIs(e, "SELL_MORE_VERSION_CONFLICT") && reload) {
      void reload().then((latest) => {
        if (latest) draft.rebase(lotFormOf(latest));
        setNotice({ tone: "warning", text: T.changed });
        toTop();
      });
      return true;
    }
    const field: LotField | null =
      e.code === "SELL_MORE_DUPLICATE_BATCH"
        ? "batchNumber"
        : e.code === "SELL_MORE_INVALID_DATES"
          ? form.foodDateType === "NOT_APPLICABLE"
            ? "conditionNote"
            : "foodDate"
          : e.code === "SELL_MORE_PACKAGING_REQUIRED" || e.code === "SELL_MORE_INVALID_QUANTITY"
            ? "packaging"
            : null;
    if (!field) return false;
    setErrors({ [field]: sellMoreErrorMessage(e) });
    return true;
  };

  const save = () => {
    clearError();
    if (uploads.uploading) {
      setNotice({ tone: "danger", text: sellMoreCopy.documents.wait });
      return;
    }
    const found = validateLot(form);
    setErrors(found);
    if (Object.keys(found).length) {
      setNotice({ tone: "danger", text: T.checkFields });
      toTop();
      return;
    }
    setNotice(null);
    if (lot) {
      const body = lotChanges(form, lot);
      if (!body) return;
      void run("save", body, () => updateLot(lot.id, body), {
        onError: refused,
        onDone: (next) => {
          draft.clear();
          draft.reset(lotFormOf(next));
          onLot?.(next);
          setNotice({ tone: "success", text: T.saved });
          toTop();
        },
      });
      return;
    }
    const body = lotRequest(form);
    if (!body) return;
    void run("save", body, (key) => createLot(body, key), {
      onError: refused,
      onDone: (next) => {
        draft.clear();
        router.replace(ws.href(`/inventory/lots/${encodeURIComponent(next.id)}?done=saved`));
      },
    });
  };

  const each = form.product?.netWeightKg ?? null;
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
      className="flex flex-col gap-3"
    >
      <div ref={top} className="flex flex-col gap-3 empty:hidden">
        {notice ? <SmNotice tone={notice.tone} title={notice.text} /> : null}
        {lot && locked && !ws.viewOnly ? <SmNotice title={T.fixed} /> : listed && !locked ? <SmNotice title={T.listedFixed} /> : null}
      </div>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
        <fieldset disabled={locked || busy !== null} className="flex min-w-0 flex-1 flex-col gap-3">
          <SmSection title={T.product}>
            <div className="flex flex-wrap items-center gap-3">
              <ProductImage url={form.product?.imageUrl} className={cn("h-14 w-14 border bg-white", LINE)} />
              <div className="min-w-0 flex-1 basis-[180px]">
                <p className={cn("break-words font-saveful-bold text-[14px] leading-[1.35]", form.product ? INK : MUTED)}>{form.product?.name ?? T.chooseProduct}</p>
                {form.product?.sku ? <p className={cn("font-saveful text-[12px]", MUTED)}>{M03.sku(form.product.sku)}</p> : null}
              </div>
              {lot ? null : (
                <SmButton variant="outline" busy={chosen.busy !== null} icon={<Search className="h-3.5 w-3.5" aria-hidden />} onClick={() => setPicking(true)}>
                  {form.product ? T.changeProduct : T.chooseProduct}
                </SmButton>
              )}
            </div>
            <Problem text={errors.product} />
            <ActionError error={chosen.error} className="mt-1.5" />
          </SmSection>

          <SmSection title={M03.packaging}>
            <div className="grid gap-4 sm:grid-cols-3">
              <SmField label={M03.pallets}>{(control) => <SmInput {...control} {...digits("pallets")} aria-invalid={Boolean(errors.packaging) || undefined} />}</SmField>
              <SmField label={M03.perPallet}>{(control) => <SmInput {...control} {...digits("cartonsPerPallet", 5)} disabled={fixed} />}</SmField>
              <SmField label={M03.perCarton}>{(control) => <SmInput {...control} {...digits("unitsPerCarton", 6)} disabled={fixed} />}</SmField>
              {showLoose ? (
                <>
                  <SmField label={T.looseCartons}>{(control) => <SmInput {...control} {...digits("cartons")} />}</SmField>
                  <SmField label={T.looseUnits}>{(control) => <SmInput {...control} {...digits("units", 9)} />}</SmField>
                </>
              ) : null}
            </div>
            {showLoose || locked ? null : (
              <SmButton variant="quiet" small className="mt-2 px-1" onClick={() => setLoose(true)}>
                {T.loose}
              </SmButton>
            )}
            <Problem text={errors.packaging} />
            <div className="mt-3 rounded-[10px] border border-sell-more-border bg-sell-more-tint px-3.5 py-2.5" aria-live="polite">
              <p className="font-saveful-semibold text-[12px] text-sell-more">{M03.calculated}</p>
              <InfoRows
                rows={[
                  sum?.cartons != null ? { label: M03.cartons, value: numberText(sum.cartons) } : null,
                  { label: M03.products, value: sum ? numberText(sum.units) : <span className={cn("font-saveful", MUTED)}>{T.noCalculation}</span> },
                  {
                    label: each === null ? sellMoreCopy.leftover.weight : M03.netWeight(weightText(each)),
                    value: sum?.weightKg != null ? weightText(sum.weightKg) : form.product && each === null ? <span className={cn("font-saveful", MUTED)}>{T.weightUnknown}</span> : "–",
                  },
                ]}
              />
            </div>
          </SmSection>

          <SmSection title={T.batchTitle}>
            <div className="grid gap-4 md:grid-cols-2">
              <SmField label={M03.batch} required error={errors.batchNumber}>
                {(control) => (
                  <SmInput {...control} maxLength={60} disabled={fixed} value={form.batchNumber} onChange={(event) => patch({ batchNumber: event.target.value }, "batchNumber")} />
                )}
              </SmField>
              <RadioChips
                label={T.dateType}
                required
                disabled={fixed}
                options={DATE_TYPES.map((key) => ({ key, label: DATE_TYPE_LABEL[key] }))}
                value={form.foodDateType}
                onChange={(foodDateType) => patch({ foodDateType }, "foodDate", "conditionNote")}
              />
              {form.foodDateType === "NOT_APPLICABLE" ? null : (
                <SmField label={DATE_TYPE_LABEL[form.foodDateType]} required error={errors.foodDate} hint={passed ? <span className="text-[#9A4A00]">{T.pastDate}</span> : null}>
                  {(control) => (
                    <SmInput {...control} type="date" disabled={fixed} value={form.foodDate} onChange={(event) => patch({ foodDate: event.target.value }, "foodDate")} />
                  )}
                </SmField>
              )}
              <RadioChips
                label={M03.condition}
                required
                disabled={fixed}
                options={CONDITIONS.map((key) => ({ key, label: CONDITION_LABEL[key] }))}
                value={form.condition}
                onChange={(condition) => patch({ condition }, "condition")}
                error={errors.condition}
              />
              <SmField
                label={form.foodDateType === "NOT_APPLICABLE" ? T.note : `${T.note} ${sellMoreCopy.optional}`}
                required={form.foodDateType === "NOT_APPLICABLE"}
                error={errors.conditionNote}
              >
                {(control) => (
                  <SmInput
                    {...control}
                    maxLength={200}
                    disabled={fixed}
                    placeholder={T.noteHint}
                    value={form.conditionNote}
                    onChange={(event) => patch({ conditionNote: event.target.value }, "conditionNote")}
                  />
                )}
              </SmField>
              <SmField label={M03.reason} required error={errors.surplusReason}>
                {(control) => (
                  <SmSelect {...control} value={form.surplusReason} onChange={(event) => patch({ surplusReason: event.target.value as SurplusReason | "" }, "surplusReason")}>
                    <option value="">{T.chooseReason}</option>
                    {REASONS.map((key) => (
                      <option key={key} value={key}>
                        {SURPLUS_LABEL[key]}
                      </option>
                    ))}
                  </SmSelect>
                )}
              </SmField>
            </div>
          </SmSection>

          <SmSection title={M03.location}>
            <div className="grid gap-4 md:grid-cols-2">
              <SmField label={sellMoreCopy.site} required error={errors.site}>
                {(control) =>
                  lot || ws.sites.length < 2 ? (
                    <SmInput {...control} disabled value={lot?.siteName ?? ws.currentSite?.name ?? ""} readOnly />
                  ) : (
                    <SmSelect
                      {...control}
                      value={form.siteId ?? ""}
                      onChange={(event) => {
                        const siteId = Number(event.target.value);
                        ws.setSite(siteId);
                        patch({ siteId }, "site");
                      }}
                    >
                      {ws.sites.map((site) => (
                        <option key={site.siteId} value={site.siteId}>
                          {site.name}
                        </option>
                      ))}
                    </SmSelect>
                  )
                }
              </SmField>
              <SmField label={`${T.locationNote} ${sellMoreCopy.optional}`}>
                {(control) => (
                  <SmInput {...control} maxLength={120} placeholder={T.locationHint} value={form.locationNote} onChange={(event) => patch({ locationNote: event.target.value })} />
                )}
              </SmField>
            </div>
          </SmSection>
        </fieldset>

        <div className="flex w-full shrink-0 flex-col gap-3 lg:w-[320px]">
          {lot ? (
            <SmSection title={T.stockTitle}>
              <InfoRows
                rows={[
                  { label: T.available, value: <span className="text-saveful-green">{lot.available.units > 0 ? lot.available.label : sellMoreCopy.inventory.allUsed}</span> },
                  lot.listed.units > 0 ? { label: T.listed, value: lot.listed.label } : null,
                  lot.sold.units > 0 ? { label: T.sold, value: lot.sold.label } : null,
                  lot.movedOut.units > 0 ? { label: T.movedOut, value: lot.movedOut.label } : null,
                ]}
              />
            </SmSection>
          ) : null}
          <SmSection title={M03.documents}>
            {form.documents.length === 0 && uploads.items.length === 0 ? <p className={cn("mb-2.5 font-saveful text-[12px]", MUTED)}>{T.noDocuments}</p> : null}
            <DocumentDrop
              uploads={uploads}
              documents={form.documents}
              onRemove={(id) => patch({ documents: form.documents.filter((doc) => doc.id !== id) })}
              disabled={locked || busy !== null}
              fullText={sellMoreCopy.documents.full(MAX_DOCUMENTS)}
            />
          </SmSection>
          {lot && (can(lot, "RECALL") || can(lot, "DELETE")) ? (
            <div className="flex flex-col items-start gap-1">
              {can(lot, "RECALL") ? (
                <SmLink
                  variant="quiet"
                  small
                  className="whitespace-normal text-[#B3261E] hover:bg-[#FCE8E6]"
                  icon={<AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden />}
                  href={ws.href(`/recalls/new?product=${encodeURIComponent(lot.product.id)}&batch=${encodeURIComponent(lot.batchNumber)}`)}
                >
                  {T.recall(lot.batchNumber)}
                </SmLink>
              ) : null}
              {can(lot, "DELETE") ? (
                <SmButton variant="quiet" small className="text-[#B3261E] hover:bg-[#FCE8E6]" icon={<Trash2 className="h-3.5 w-3.5" aria-hidden />} onClick={() => setDeleting(true)}>
                  {T.remove}
                </SmButton>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {deleting ? null : <ActionError error={error} className="mr-auto" />}
        <SmLink variant="secondary" href={ws.href("/inventory?tab=lots")}>
          {sellMoreCopy.back}
        </SmLink>
        {locked ? null : (
          <SmButton type="submit" busy={busy === "save"} busyLabel={sellMoreCopy.saving} disabled={lot !== null && !draft.dirty}>
            {lot ? T.saveChanges : T.save}
          </SmButton>
        )}
      </div>

      {picking ? (
        <ProductPicker
          siteId={form.siteId ?? undefined}
          newHref={ws.href(`/inventory/products/new?then=lot&draft=${encodeURIComponent(draftOf)}`)}
          onPick={(next) => pick(next.id)}
          onClose={() => setPicking(false)}
        />
      ) : null}
      {deleting && lot ? (
        <ConfirmStep
          title={T.removeTitle}
          confirmLabel={T.remove}
          tone="danger"
          busy={busy !== null}
          error={error}
          onClose={() => setDeleting(false)}
          onConfirm={() =>
            void run("delete", lot.id, () => deleteLot(lot.id), {
              onDone: () => {
                draft.clear();
                router.replace(ws.href("/inventory?tab=lots&done=removed"));
              },
            })
          }
        >
          {T.removeBody}
        </ConfirmStep>
      ) : null}
    </form>
  );
}

const without = (errors: LotErrors, fields: LotField[]): LotErrors =>
  Object.fromEntries(Object.entries(errors).filter(([key]) => !fields.includes(key as LotField))) as LotErrors;

function Problem({ text }: { text: string | undefined }) {
  return text ? (
    <p role="alert" className="mt-1.5 font-saveful text-[11.5px] leading-[1.4] text-[#B3261E]">
      {text}
    </p>
  ) : null;
}
