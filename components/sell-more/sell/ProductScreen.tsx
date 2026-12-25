"use client";

/**
 * Add or edit a product from Sell More. There is no client design; the fields are the Savers product's (one product
 * record for every module), laid out like the D pages. What is typed survives leaving the page.
 */
import { useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ImagePlus } from "lucide-react";
import { INK, MUTED } from "@/components/savers/dashboard/kit";
import { useTaxonomy } from "@/components/savers/hooks";
import { SellMoreGate } from "@/components/sell-more/Gate";
import {
  CheckChips,
  Loaded,
  ProductImage,
  RadioChips,
  SmButton,
  SmCheckbox,
  SmField,
  SmInput,
  SmLink,
  SmNotice,
  SmPage,
  SmSection,
  SmSelect,
  SmTextarea,
} from "@/components/sell-more/kit";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { acceptedTypes, isFileAllowed } from "@/components/sell-more/trade/useUploads";
import { useAction } from "@/components/sell-more/useAction";
import { useDraft } from "@/components/sell-more/useDraft";
import { useLoad } from "@/components/sell-more/useLoad";
import { saversErrorMessage } from "@/lib/savers/errors";
import { enumLabel, foodTypeLabel, productImageUrl } from "@/lib/savers/taxonomy";
import { createProduct, createProductPhotoUpload, getProduct, updateProduct } from "@/lib/saversApi";
import type { SaversProduct } from "@/lib/saversTypes";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import {
  createProductBody,
  emptyProductForm,
  productFormOf,
  updateProductBody,
  validateProduct,
  type ProductErrors,
  type ProductForm,
} from "@/lib/sell-more/productForm";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.product;
const NONE = "NONE";

export function ProductScreen({ id }: { id: string | null }) {
  const ws = useSellMore();
  const siteId = ws.currentSite?.siteId;
  const state = useLoad(ws.setup && id ? `product-${id}|${siteId ?? ""}` : null, () => getProduct(id ?? "", { siteId }));
  const list = ws.href("/inventory");
  const title = id ? T.editTitle : T.newTitle;
  return (
    <SmPage
      crumbs={[
        { label: sellMoreCopy.dashboard, href: ws.homeHref },
        { label: sellMoreCopy.nav.label, href: ws.href() },
        { label: sellMoreCopy.nav.inventory, href: list },
        { label: state.data?.name ?? title },
      ]}
      title={title}
      subtitle={T.subtitle}
    >
      <SellMoreGate need="sell">
        {id ? (
          <Loaded state={state} rows={6} back={{ href: list, label: sellMoreCopy.lot.back }}>
            {(product) => <ProductEditor key={product.id} saved={product} onSaved={state.setData} />}
          </Loaded>
        ) : (
          <ProductEditor saved={null} />
        )}
      </SellMoreGate>
    </SmPage>
  );
}

function ProductEditor({ saved, onSaved }: { saved: SaversProduct | null; onSaved?: (product: SaversProduct) => void }) {
  const ws = useSellMore();
  const router = useRouter();
  const params = useSearchParams();
  const siteId = ws.currentSite?.siteId ?? null;
  const taxonomy = useTaxonomy(siteId);
  const toLot = params.get("then") === "lot";
  const draft = useDraft<ProductForm>(`product-${saved ? `${saved.id}-${saved.updatedAt}` : "new"}`, saved ? productFormOf(saved) : emptyProductForm());
  const form = draft.value;
  const [errors, setErrors] = useState<ProductErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const { run, busy } = useAction();
  const top = useRef<HTMLDivElement>(null);

  const shared = saved?.scope === "ORG" && !ws.headOffice;
  const locked = ws.viewOnly || shared || !ws.setup?.canSell;

  const patch = (next: Partial<ProductForm>) => {
    draft.patch(next);
    setDone(false);
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !(key in next))) as ProductErrors);
  };
  const text = (key: "name" | "sku" | "description" | "storageNotes" | "weight" | "perCarton" | "perPallet") => ({
    value: form[key],
    onChange: (event: { target: { value: string } }) => patch({ [key]: event.target.value } as Partial<ProductForm>),
  });
  const refuse = (message: string) => {
    setProblem(message);
    top.current?.scrollIntoView?.({ block: "nearest" });
  };

  const save = () => {
    const found = validateProduct(form);
    setErrors(found);
    if (Object.keys(found).length || siteId === null) {
      refuse(sellMoreCopy.lot.checkFields);
      return;
    }
    setProblem(null);
    const body = saved ? updateProductBody(form, saved) : createProductBody(form, siteId);
    void run(
      "save",
      body,
      () =>
        (saved ? (Object.keys(body).length ? updateProduct(saved.id, body) : Promise.resolve(saved)) : createProduct(createProductBody(form, siteId))).catch(
          (error: unknown) => {
            // These are Savers routes with Savers error codes.
            refuse(saversErrorMessage(error));
            throw error;
          },
        ),
      {
        onError: () => true,
        onDone: (product) => {
          draft.clear();
          const unfinished = params.get("draft");
          if (toLot) {
            router.push(
              ws.href(
                `/inventory/lots/new?product=${encodeURIComponent(product.id)}${unfinished === null ? "" : `&draft=${encodeURIComponent(unfinished)}`}`,
              ),
            );
          } else if (!saved) router.push(ws.href("/inventory?done=product"));
          else {
            draft.reset(productFormOf(product));
            onSaved?.(product);
            setDone(true);
          }
        },
      },
    );
  };

  const categories = taxonomy?.categories ?? [];
  const foodTypes = (taxonomy?.foodTypes ?? []).filter((key) => key !== "MIXED");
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
        {problem ? <SmNotice tone="danger" title={problem} /> : null}
        {done ? (
          <SmNotice
            tone="success"
            title={T.saved}
            action={
              saved ? (
                <SmLink small variant="outline" href={ws.href(`/inventory/lots/new?product=${encodeURIComponent(saved.id)}`)}>
                  {T.addLot}
                </SmLink>
              ) : null
            }
          />
        ) : null}
        {shared ? <SmNotice title={T.headOfficeOnly} /> : null}
      </div>
      <fieldset disabled={locked || busy !== null} className="flex min-w-0 flex-col gap-3">
        <SmSection title={T.details}>
          <div className="grid gap-4 md:grid-cols-2">
            <SmField label={T.name} required error={errors.name}>
              {(control) => <SmInput {...control} {...text("name")} maxLength={120} />}
            </SmField>
            <SmField label={`${T.sku} ${sellMoreCopy.optional}`}>{(control) => <SmInput {...control} {...text("sku")} maxLength={60} />}</SmField>
            <SmField label={T.category} required error={errors.categoryKey}>
              {(control) => (
                <SmSelect {...control} value={form.categoryKey} disabled={!taxonomy} onChange={(event) => patch({ categoryKey: event.target.value })}>
                  <option value="">{taxonomy ? T.chooseCategory : sellMoreCopy.loading}</option>
                  {categories.map((category) => (
                    <option key={category.key} value={category.key}>
                      {category.label}
                    </option>
                  ))}
                </SmSelect>
              )}
            </SmField>
            {foodTypes.length ? (
              <RadioChips
                label={T.foodType}
                required
                options={foodTypes.map((key) => ({ key, label: foodTypeLabel(key) }))}
                value={form.foodType || null}
                onChange={(foodType) => patch({ foodType })}
                error={errors.foodType}
              />
            ) : null}
            <SmField label={T.description} required error={errors.description} hint={T.descriptionHint} className="md:col-span-2">
              {(control) => <SmTextarea {...control} {...text("description")} maxLength={1000} />}
            </SmField>
            <PhotoField
              imageUrl={form.imageUrl}
              standard={productImageUrl(null, form.categoryKey, taxonomy)}
              locked={locked}
              onChange={(imageUrl) => patch({ imageUrl })}
            />
          </div>
        </SmSection>
        <SmSection title={T.storageAndSafety}>
          <div className="grid gap-4 md:grid-cols-2">
            {taxonomy ? (
              <RadioChips
                label={T.storage}
                required
                options={taxonomy.storageKinds.map((key) => ({ key, label: enumLabel(key) }))}
                value={form.storage || null}
                onChange={(storage) => patch({ storage })}
                error={errors.storage}
              />
            ) : null}
            <SmField label={`${T.storageNotes} ${sellMoreCopy.optional}`}>
              {(control) => <SmInput {...control} {...text("storageNotes")} maxLength={120} placeholder={T.storageNotesHint} />}
            </SmField>
            {taxonomy ? (
              <div className="md:col-span-2">
                <CheckChips
                  label={T.allergens}
                  required
                  options={[...taxonomy.allergens.map((item) => ({ key: item.key, label: item.label })), { key: NONE, label: T.none }]}
                  value={form.allergensNone ? [NONE] : form.allergens}
                  onChange={(next) =>
                    // "None" and an allergen can't both be true: the one chosen last counts.
                    next.includes(NONE) && !form.allergensNone
                      ? patch({ allergens: [], allergensNone: true })
                      : patch({ allergens: next.filter((key) => key !== NONE), allergensNone: false })
                  }
                  error={errors.allergens}
                />
              </div>
            ) : null}
          </div>
        </SmSection>
        <SmSection title={T.packaging}>
          <div className="grid gap-4 md:grid-cols-3">
            <SmField label={`${T.weight} ${sellMoreCopy.optional}`} hint={T.weightHint} error={errors.weight}>
              {(control) => <SmInput {...control} {...text("weight")} inputMode="decimal" maxLength={9} />}
            </SmField>
            <SmField label={`${T.perCarton} ${sellMoreCopy.optional}`} error={errors.perCarton}>
              {(control) => <SmInput {...control} {...text("perCarton")} inputMode="numeric" maxLength={7} />}
            </SmField>
            <SmField label={`${T.perPallet} ${sellMoreCopy.optional}`} error={errors.perPallet}>
              {(control) => <SmInput {...control} {...text("perPallet")} inputMode="numeric" maxLength={6} />}
            </SmField>
          </div>
        </SmSection>
        {!saved && ws.headOffice && ws.sites.length > 1 ? (
          <SmSection title={sellMoreCopy.site}>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <SmCheckbox checked={form.allSites} onChange={(allSites) => patch({ allSites })}>
                {T.allSites}
              </SmCheckbox>
              {form.allSites ? null : (
                <SmSelect
                  aria-label={sellMoreCopy.site}
                  className="w-auto max-w-[260px]"
                  value={siteId ?? ""}
                  onChange={(event) => ws.setSite(Number(event.target.value))}
                >
                  {ws.sites.map((site) => (
                    <option key={site.siteId} value={site.siteId}>
                      {site.name}
                    </option>
                  ))}
                </SmSelect>
              )}
            </div>
          </SmSection>
        ) : null}
      </fieldset>
      <div className="flex flex-wrap justify-end gap-2">
        <SmLink variant="secondary" href={ws.href("/inventory")}>
          {sellMoreCopy.back}
        </SmLink>
        {locked ? null : (
          <SmButton type="submit" busy={busy !== null} busyLabel={sellMoreCopy.saving} disabled={saved !== null && !draft.dirty}>
            {T.save}
          </SmButton>
        )}
      </div>
    </form>
  );
}

function PhotoField({
  imageUrl,
  standard,
  locked,
  onChange,
}: {
  imageUrl: string | null;
  standard: string | null;
  locked: boolean;
  onChange: (imageUrl: string | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const upload = async (file: File) => {
    if (!isFileAllowed(file, true)) {
      setError(sellMoreCopy.errors.SELL_MORE_FILE_NOT_ALLOWED);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { uploadUrl, url } = await createProductPhotoUpload({ contentType: file.type });
      const response = await fetch(uploadUrl, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
      if (!response.ok) throw new Error("upload");
      onChange(url);
    } catch {
      setError(T.photoFailed);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex min-w-0 items-center gap-4 md:col-span-2">
      <ProductImage url={imageUrl ?? standard} className="h-20 w-20 border border-[#E6E2DA] bg-white" />
      <div className="flex min-w-0 flex-col gap-1.5">
        <span className={cn("font-saveful-semibold text-[12.5px]", INK)}>{T.photo}</span>
        {locked ? null : (
          <span className="flex flex-wrap gap-2">
            <SmButton small variant="outline" busy={busy} icon={<ImagePlus className="h-3.5 w-3.5" aria-hidden />} onClick={() => input.current?.click()}>
              {imageUrl ? T.photoChange : T.photoAdd}
            </SmButton>
            {imageUrl ? (
              <SmButton small variant="quiet" onClick={() => onChange(null)}>
                {T.photoRemove}
              </SmButton>
            ) : null}
          </span>
        )}
        <span className={cn("font-saveful text-[11.5px] leading-[1.4]", MUTED)}>{T.photoHint}</span>
        {error ? (
          <span role="alert" className="font-saveful text-[11.5px] text-[#B3261E]">
            {error}
          </span>
        ) : null}
      </div>
      <input
        ref={input}
        type="file"
        hidden
        accept={acceptedTypes(true)}
        aria-label={T.photoAdd}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void upload(file);
        }}
      />
    </div>
  );
}
