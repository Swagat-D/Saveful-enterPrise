"use client";

/**
 * List food in the browser (PF2 task 2): B03 kind → B05 food details → B06 price & collection → B07 confirm → B08
 * published, the 3-step header "Food details · Price & collection · Confirm listing". Same APIs and rules as the
 * business app (CONTRACT B.2/B.3; lib/savers/listingForm.ts is the app's form logic, ported). Copy from the
 * B03/B05A/B05C/B06A/B06C/B07A/B07B/B08A/B08B HTML; no money maths: the estimate panel shows
 * `POST /savers/listings/estimate` as returned.
 *
 * Entry points (query): `?kind=BAG|ITEM`, `?product=<id>` (List it: step 1 skipped), `?draft=<id>` (Duplicate),
 * `?relist=<id>` (B16 List again: one relist call publishes; `&noShow=1` when the no-show units were checked).
 */
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Check,
  ImagePlus,
  Minus,
  Plus,
  ShoppingBag,
  Sandwich,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSiteSettings, useTaxonomy } from "@/components/savers/hooks";
import { SaversNav } from "@/components/savers/SaversNav";
import { useSaversWorkspace } from "@/components/savers/SaversWorkspace";
import {
  Checkbox,
  ChipGroup,
  Field,
  SaversError,
  SaversLoading,
  SaversNotice,
  SaversPage,
  SaversSection,
  inputClass,
} from "@/components/savers/ui";
import { saversCopy } from "@/lib/savers/copy";
import { getSaversError, saversErrorMessage } from "@/lib/savers/errors";
import {
  MAX_QUANTITY,
  emptyListingForm,
  listingFormFromListing,
  listingFormFromProduct,
  needsSharedProduct,
  parseMoneyInput,
  publishErrorTarget,
  toCreateRequest,
  toDraftPatch,
  toRelistRequest,
  toSharedProductRequest,
  validateFoodDetails,
  validatePriceCollection,
  type FieldErrors,
  type ListingField,
  type ListingForm,
  type PublishErrorTarget,
} from "@/lib/savers/listingForm";
import {
  FOOD_DATE_LABELS,
  allergenLabel,
  categoryLabel,
  enumLabel,
  foodTypeLabel,
  productImageUrl,
} from "@/lib/savers/taxonomy";
import {
  createIdempotencyKey,
  createListing,
  createProduct,
  createProductPhotoUpload,
  estimateListing,
  getListing,
  getListingRemaining,
  getProduct,
  publishListing,
  relistListing,
  updateListing,
} from "@/lib/saversApi";
import {
  currencySymbol,
  formatInZone,
  formatLocalDate,
  formatMoney,
  formatWindow,
  localDateInZone,
  percent,
} from "@/lib/saversFormat";
import type {
  FoodDateType,
  ProductKind,
  SaversListing,
} from "@/lib/saversTypes";
import { cn } from "@/lib/utils";

/** Design text (B03, B05A/B05C, B06A/B06C, B07A/B07B, B08A/B08B). */
export const LIST_FOOD = {
  b03: {
    title: "What would you like to sell?",
    subtitle: "Choose how you want to list your food.",
    BAG: {
      title: "Saver Bag",
      body: "A selection of food sold together at a great price. Contents may vary.",
      cta: "List a Saver Bag",
    },
    ITEM: {
      title: "Saver Item",
      body: "A specific food product sold at a discounted price.",
      cta: "List a Saver Item",
    },
  },
  steps: ["Food details", "Price & collection", "Confirm listing"],
  b05: {
    BAG: { title: "Create Saver Bag", name: "Bag name" },
    ITEM: { title: "Create Saver Item", name: "Item name" },
    category: "Food category",
    foodType: "Food type",
    description: "Description",
    typical: "Typical contents",
    optional: "(optional)",
    addPhoto: "Add photo",
    photoOptional: "Optional",
    mayContain: "May contain allergens",
    mayContainHint: "Add specific allergens where known or required.",
    contains: "Contains allergens",
    none: "None",
    saveForFuture: "Save for future listings",
    continue: "Continue",
  },
  b06: {
    title: "Set Price & Collection",
    BAG: {
      reference: "Minimum retail value per bag",
      saver: "Saver price per bag",
      per: "per bag",
    },
    ITEM: {
      reference: "Normal retail price per item",
      saver: "Saver price per item",
      per: "per item",
    },
    customerSaves: "Customer saves",
    off: (pct: string) => `${pct} off`,
    youReceive: (amount: string, per: string) =>
      `You receive about ${amount} ${per}`,
    youReceiveHint: (commission: string) =>
      `After an example processing fee and Saveful’s ${commission} commission. Paid when the customer collects.`,
    quantity: "Quantity available",
    location: "Collection location",
    window: "Collection window",
    foodDate: "Food date",
    dateLabel: {
      USE_BY: "Use-by date",
      BEST_BEFORE: "Best-before date",
    } as Record<string, string>,
    instructions: "Storage & collection instructions",
    continue: "Continue",
  },
  b07: {
    title: "Listing Summary",
    edit: "Edit",
    kind: { BAG: "Saver Bag", ITEM: "Saver Item" },
    reference: { BAG: "Min. retail value", ITEM: "Retail price" },
    saver: "Saver price",
    saverValue: (price: string, pct: string) => `${price} (${pct} off)`,
    quantity: "Quantity",
    quantityValue: (n: number, kind: ProductKind) =>
      `${n} ${kind === "BAG" ? (n === 1 ? "bag" : "bags") : n === 1 ? "item" : "items"}`,
    location: "Location",
    collection: "Collection",
    allergens: "Allergens",
    mayContain: "May contain allergens",
    contains: (list: string) => `Contains ${list}`,
    storage: "Storage",
    declaration:
      "I confirm this listing is accurate, the food is safe and stored correctly, and I accept the Saveful Savers ",
    terms: "Terms & Conditions",
    publish: "Publish Listing",
  },
  b08: {
    title: (kind: ProductKind) =>
      `Your ${kind === "BAG" ? "Saver Bag" : "Saver Item"}`,
    live: "is now live!",
    body: "Customers can now find and buy it in the Saveful app.",
    saverPrice: "Saver price",
    available: "available",
    collection: (date: string) => `${date} collection`,
    listMore: "List More Food",
    viewListings: "View My Listings",
  },
};

type Step = 0 | 1 | 2 | 3 | 4;

export function ListFoodScreen() {
  const ws = useSaversWorkspace();
  const router = useRouter();
  const search = useSearchParams();
  const site = ws.currentSite;
  const taxonomy = useTaxonomy(site?.siteId);
  const {
    settings,
    timeZone,
    failed: settingsFailed,
    reload: reloadSettings,
  } = useSiteSettings(site?.siteId);

  const [step, setStep] = useState<Step>(0);
  const [form, setForm] = useState<ListingForm | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [loadingEntry, setLoadingEntry] = useState(false);
  const [entryError, setEntryError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [published, setPublished] = useState<SaversListing | null>(null);

  const update = useCallback((patch: Partial<ListingForm>) => {
    setForm((current) => (current ? { ...current, ...patch } : current));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch)) {
        const field = FIELD_OF[key];
        if (field) delete next[field];
      }
      return next;
    });
  }, []);

  /** Site defaults (BA9): the default window and instructions prefill a new listing. */
  const withDefaults = useCallback(
    (value: ListingForm): ListingForm => {
      if (!settings || !timeZone) return value;
      return {
        ...value,
        windowDate: value.windowDate ?? localDateInZone(new Date(), timeZone),
        windowStart: value.windowStart ?? settings.defaultWindowStartLocal,
        windowEnd: value.windowEnd ?? settings.defaultWindowEndLocal,
        instructions:
          value.instructions || settings.collectionInstructions || "",
      };
    },
    [settings, timeZone],
  );

  // Entry from the query string, once a site is known.
  const entryKey = `${search.toString()}|${site?.siteId ?? ""}|${timeZone ?? ""}|${attempt}`;
  const entryHandled = useRef<string | null>(null);
  useEffect(() => {
    if (!site || !timeZone || entryHandled.current === entryKey) return;
    entryHandled.current = entryKey;
    const kind = search.get("kind");
    const productId = search.get("product");
    const draftId = search.get("draft");
    const relistId = search.get("relist");
    const noShow = search.get("noShow") === "1";
    // State changes start after the effect commits (the entry reads the URL once per entry key).
    void Promise.resolve().then(() => {
      setEntryError(null);
      if (productId || draftId || relistId) {
        setLoadingEntry(true);
        const run = async () => {
          if (productId) {
            const product = await getProduct(productId, {
              siteId: site.siteId,
            });
            setForm(withDefaults(listingFormFromProduct(product, site.siteId)));
          } else {
            const [listing, left] = await Promise.all([
              getListing((draftId ?? relistId) as string),
              !draftId && relistId ? getListingRemaining(relistId) : null,
            ]);
            const base = listingFormFromListing(listing, timeZone);
            setForm(
              left
                ? withDefaults({
                    ...base,
                    draftId: null,
                    draftVersion: null,
                    relistOf: listing.id,
                    noShowUnitsConfirmed: noShow,
                    quantity: Math.min(
                      MAX_QUANTITY,
                      Math.max(
                        1,
                        left.remaining + (noShow ? left.noShowUnits : 0),
                      ),
                    ),
                    windowDate: null,
                    windowStart: null,
                    windowEnd: null,
                    foodDate: null,
                  })
                : base,
            );
          }
          setStep(2);
        };
        run()
          .catch((err) => setEntryError(saversErrorMessage(err)))
          .finally(() => setLoadingEntry(false));
      } else if (kind === "BAG" || kind === "ITEM") {
        setForm(withDefaults(emptyListingForm(kind, site.siteId)));
        setStep(1);
      } else {
        setForm(null);
        setStep(0);
      }
    });
  }, [entryKey, search, site, timeZone, withDefaults]);

  const chooseKind = (kind: ProductKind) => {
    if (!site) return;
    setForm(withDefaults(emptyListingForm(kind, site.siteId)));
    setErrors({});
    setStep(1);
  };

  const startOver = () => {
    setPublished(null);
    setForm(null);
    setStep(0);
    router.replace(ws.href("/list"));
  };

  let body: ReactNode;
  if (ws.loading && !ws.activation) body = <SaversLoading rows={4} />;
  else if (!site)
    body = (
      <SaversNotice
        tone="warning"
        title={saversCopy.activation.sitesNone}
        action={
          <Button href={ws.href("/activation")} size="sm">
            {saversCopy.listing.reviewSetup}
          </Button>
        }
      />
    );
  else if (entryError)
    body = (
      <SaversError
        message={entryError}
        onRetry={() => setAttempt((n) => n + 1)}
      />
    );
  else if (!timeZone && settingsFailed)
    body = (
      <SaversError
        message={saversCopy.genericError}
        onRetry={() => void reloadSettings()}
      />
    );
  else if (loadingEntry || !timeZone) body = <SaversLoading rows={4} />;
  else if (step === 4 && published)
    body = (
      <Published
        listing={published}
        timeZone={timeZone}
        taxonomyImage={productImageUrl(
          published.imageUrl,
          published.categoryKey,
          taxonomy,
        )}
        onMore={startOver}
        listingsHref={ws.href("/listings")}
      />
    );
  else if (step === 0 || !form) body = <KindChoice onChoose={chooseKind} />;
  else {
    body = (
      <>
        <Stepper step={step} />
        {step === 1 ? (
          <FoodDetails
            form={form}
            update={update}
            errors={errors}
            taxonomy={taxonomy}
            headOffice={ws.headOffice && ws.sites.length > 1}
            onContinue={() => {
              const next = validateFoodDetails(form);
              setErrors(next);
              if (!Object.keys(next).length) setStep(2);
            }}
          />
        ) : step === 2 ? (
          <PriceCollection
            form={form}
            update={update}
            errors={errors}
            siteName={`${ws.orgName} ${site.name}`.trim()}
            timeZone={timeZone}
            taxonomy={taxonomy}
            onBack={
              form.productId || form.draftId || form.relistOf
                ? undefined
                : () => setStep(1)
            }
            onContinue={() => {
              const next = validatePriceCollection(form);
              setErrors(next);
              if (!Object.keys(next).length) setStep(3);
            }}
          />
        ) : (
          <Summary
            form={form}
            update={update}
            siteName={`${ws.orgName} ${site.name}`.trim()}
            timeZone={timeZone}
            taxonomy={taxonomy}
            onEdit={(field) => {
              setStep(
                field && STEP1_FIELDS.includes(field) && !form.relistOf ? 1 : 2,
              );
            }}
            onPublished={(listing) => {
              setPublished(listing);
              setStep(4);
            }}
            onFieldErrors={(fieldErrors, target) => {
              setErrors(fieldErrors);
              if (target.field)
                setStep(STEP1_FIELDS.includes(target.field) ? 1 : 2);
            }}
            onReadOnly={() => ws.setReadOnly(true)}
            setupHref={ws.href("/activation")}
          />
        )}
      </>
    );
  }

  return (
    <SaversPage title={saversCopy.header.title} width="default">
      <SaversNav />
      {body}
    </SaversPage>
  );
}

const STEP1_FIELDS: ListingField[] = [
  "categoryKey",
  "foodType",
  "name",
  "description",
  "storage",
  "allergens",
];
const FIELD_OF: Record<string, ListingField | undefined> = {
  categoryKey: "categoryKey",
  foodType: "foodType",
  name: "name",
  description: "description",
  storage: "storage",
  allergens: "allergens",
  allergensNone: "allergens",
  referencePrice: "referencePrice",
  saverPrice: "saverPrice",
  quantity: "quantity",
  windowDate: "window",
  windowStart: "window",
  windowEnd: "window",
  foodDateType: "foodDate",
  foodDate: "foodDate",
};

function Stepper({ step }: { step: Step }) {
  return (
    <ol className="flex flex-wrap items-center gap-2" aria-label="Steps">
      {LIST_FOOD.steps.map((label, index) => {
        const n = index + 1;
        const done = step > n;
        const current = step === n;
        return (
          <li
            key={label}
            className="flex items-center gap-2"
            aria-current={current ? "step" : undefined}
          >
            <span
              className={cn(
                "flex h-7 w-7 items-center justify-center rounded-full font-saveful-bold text-xs",
                done
                  ? "bg-savers-green text-white"
                  : current
                    ? "bg-savers-blue text-white"
                    : "bg-[#EFEDE7] text-[#6B6A65]",
              )}
            >
              {done ? <Check className="h-3.5 w-3.5" aria-hidden /> : n}
            </span>
            <span
              className={cn(
                "font-saveful text-sm",
                current
                  ? "font-saveful-semibold text-[#1A1A1B]"
                  : "text-[#6B6A65]",
              )}
            >
              {label}
            </span>
            {n < 3 ? (
              <span className="mx-1 h-px w-6 bg-[#DAD7CF]" aria-hidden />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

function KindChoice({ onChoose }: { onChoose: (kind: ProductKind) => void }) {
  const t = LIST_FOOD.b03;
  return (
    <SaversSection>
      <h2 className="font-saveful-bold text-xl text-[#1A1A1B]">{t.title}</h2>
      <p className="mt-1 font-saveful text-sm text-[#6B6A65]">{t.subtitle}</p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {(["BAG", "ITEM"] as const).map((kind) => {
          const Icon = kind === "BAG" ? ShoppingBag : Sandwich;
          return (
            <div
              key={kind}
              className="flex flex-col rounded-2xl border border-savers-blue-mid bg-white p-5"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-savers-blue-tint text-savers-blue">
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <p className="mt-3 font-saveful-bold text-lg text-[#1A1A1B]">
                {t[kind].title}
              </p>
              <p className="mt-1 flex-1 font-saveful text-sm text-[#6B6A65]">
                {t[kind].body}
              </p>
              <Button
                type="button"
                className="mt-4 !bg-savers-blue"
                onClick={() => onChoose(kind)}
              >
                {t[kind].cta}
              </Button>
            </div>
          );
        })}
      </div>
    </SaversSection>
  );
}

/** Allergens shown before "More" (B05C: Gluten to Nuts). */
const FIRST_ALLERGENS = 6;

// ─── B05 Food details ──────────────────────────────────────────────────────────────────────────────

function FoodDetails({
  form,
  update,
  errors,
  taxonomy,
  headOffice,
  onContinue,
}: {
  form: ListingForm;
  update: (patch: Partial<ListingForm>) => void;
  errors: FieldErrors;
  taxonomy: ReturnType<typeof useTaxonomy>;
  headOffice: boolean;
  onContinue: () => void;
}) {
  const t = LIST_FOOD.b05;
  const [typical, setTypical] = useState("");
  const [allAllergens, setAllAllergens] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const image = productImageUrl(form.imageUrl, form.categoryKey, taxonomy);
  // B05C: the first six, then "More". A chosen allergen always shows.
  const allergens = taxonomy?.allergens ?? [];
  const shownAllergens = allAllergens
    ? allergens
    : allergens.filter(
        (a, index) =>
          index < FIRST_ALLERGENS || form.allergens.includes(a.key),
      );

  const upload = async (file: File) => {
    setPhotoBusy(true);
    setPhotoError(null);
    try {
      const { uploadUrl, url } = await createProductPhotoUpload({
        contentType: file.type || "image/jpeg",
      });
      const put = await fetch(uploadUrl, {
        method: "PUT",
        body: file,
        headers: { "Content-Type": file.type || "image/jpeg" },
      });
      if (!put.ok) throw new Error(`upload ${put.status}`);
      update({ imageUrl: url });
    } catch {
      setPhotoError(saversCopy.listing.photoFailed);
    } finally {
      setPhotoBusy(false);
    }
  };

  return (
    <SaversSection title={t[form.kind].title}>
      <div className="grid gap-5 md:grid-cols-2">
        <Field
          label={t.category}
          required
          htmlFor="category"
          error={errors.categoryKey}
        >
          <select
            id="category"
            className={inputClass}
            value={form.categoryKey ?? ""}
            aria-invalid={!!errors.categoryKey}
            onChange={(event) =>
              update({ categoryKey: event.target.value || null })
            }
          >
            <option value="" />
            {taxonomy?.categories.map((category) => (
              <option key={category.key} value={category.key}>
                {category.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t.foodType} required error={errors.foodType}>
          <ChipGroup
            label={t.foodType}
            options={(taxonomy?.foodTypes ?? []).map((key) => ({
              key,
              label: foodTypeLabel(key),
            }))}
            value={form.foodType ? [form.foodType] : []}
            onToggle={(key) => update({ foodType: key })}
          />
        </Field>
        <Field
          label={t[form.kind].name}
          required
          htmlFor="name"
          error={errors.name}
        >
          <input
            id="name"
            className={inputClass}
            value={form.name}
            maxLength={120}
            aria-invalid={!!errors.name}
            onChange={(event) => update({ name: event.target.value })}
          />
        </Field>
        <Field
          label={saversCopy.listing.storage}
          required
          error={errors.storage}
        >
          <ChipGroup
            label={saversCopy.listing.storage}
            options={(taxonomy?.storageKinds ?? []).map((key) => ({
              key,
              label: enumLabel(key),
            }))}
            value={form.storage ? [form.storage] : []}
            onToggle={(key) => update({ storage: key })}
          />
        </Field>
        <div className="md:col-span-2">
          <Field
            label={t.description}
            required
            htmlFor="description"
            error={errors.description}
          >
            <textarea
              id="description"
              className={cn(inputClass, "h-24 py-2")}
              value={form.description}
              maxLength={500}
              aria-invalid={!!errors.description}
              onChange={(event) => update({ description: event.target.value })}
            />
          </Field>
        </div>

        {form.kind === "BAG" ? (
          <div className="md:col-span-2">
            <Field label={t.typical} optional={t.optional} htmlFor="typical">
              <div className="flex flex-wrap gap-2">
                {form.typicalContents.map((entry) => (
                  <span
                    key={entry}
                    className="inline-flex items-center gap-1 rounded-full bg-savers-blue-tint px-3 py-1 font-saveful text-sm text-savers-blue"
                  >
                    {entry}
                    <button
                      type="button"
                      aria-label={`Remove ${entry}`}
                      onClick={() =>
                        update({
                          typicalContents: form.typicalContents.filter(
                            (value) => value !== entry,
                          ),
                        })
                      }
                    >
                      <X className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  </span>
                ))}
              </div>
              <div className="mt-2 flex gap-2">
                <input
                  id="typical"
                  className={inputClass}
                  placeholder={saversCopy.listing.typicalPlaceholder}
                  value={typical}
                  onChange={(event) => setTypical(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      const value = typical.trim();
                      if (value && !form.typicalContents.includes(value))
                        update({
                          typicalContents: [...form.typicalContents, value],
                        });
                      setTypical("");
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    const value = typical.trim();
                    if (value && !form.typicalContents.includes(value))
                      update({
                        typicalContents: [...form.typicalContents, value],
                      });
                    setTypical("");
                  }}
                >
                  {saversCopy.listing.add}
                </Button>
              </div>
            </Field>
          </div>
        ) : null}

        <div className="md:col-span-2 flex items-center gap-4">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-savers-blue-mid bg-savers-blue-tint">
            {image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={image} alt="" className="h-full w-full object-cover" />
            ) : (
              <ImagePlus className="h-6 w-6 text-savers-blue" aria-hidden />
            )}
          </div>
          <div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={photoBusy}
              onClick={() => fileRef.current?.click()}
            >
              {form.imageUrl ? saversCopy.listing.changePhoto : t.addPhoto}
            </Button>
            <p className="mt-1 font-saveful text-xs text-[#6B6A65]">
              {t.photoOptional}
            </p>
            {photoError ? (
              <p className="mt-1 font-saveful text-xs text-savers-red">
                {photoError}
              </p>
            ) : null}
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void upload(file);
                event.target.value = "";
              }}
            />
          </div>
        </div>

        <div className="md:col-span-2">
          {form.kind === "BAG" ? (
            <Checkbox
              checked={form.mayContainAllergens}
              onChange={(on) => update({ mayContainAllergens: on })}
              label={t.mayContain}
              hint={t.mayContainHint}
            />
          ) : (
            <Field label={t.contains} required error={errors.allergens}>
              <ChipGroup
                label={t.contains}
                options={[
                  ...shownAllergens.map((a) => ({
                    key: a.key,
                    label: a.label,
                  })),
                  ...(shownAllergens.length < allergens.length
                    ? [
                        {
                          key: "__MORE__",
                          label: saversCopy.listing.moreAllergens,
                        },
                      ]
                    : []),
                  { key: "__NONE__", label: t.none },
                ]}
                value={form.allergensNone ? ["__NONE__"] : form.allergens}
                onToggle={(key) => {
                  if (key === "__MORE__") setAllAllergens(true);
                  else if (key === "__NONE__")
                    update({
                      allergensNone: !form.allergensNone,
                      allergens: [],
                    });
                  else {
                    const on = form.allergens.includes(key);
                    update({
                      allergensNone: false,
                      allergens: on
                        ? form.allergens.filter((value) => value !== key)
                        : [...form.allergens, key],
                    });
                  }
                }}
              />
            </Field>
          )}
        </div>

        {!form.productId ? (
          <div className="md:col-span-2 flex flex-col gap-3">
            <Checkbox
              checked={form.saveAsProduct}
              onChange={(on) =>
                update({
                  saveAsProduct: on,
                  shareWithAllSites: on && form.shareWithAllSites,
                })
              }
              label={t.saveForFuture}
            />
            {headOffice && form.saveAsProduct ? (
              <div className="pl-7">
                <Checkbox
                  checked={form.shareWithAllSites}
                  onChange={(on) => update({ shareWithAllSites: on })}
                  label={saversCopy.library.shareWithAllSites}
                  hint={saversCopy.library.shareHint}
                />
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      <div className="mt-6 flex justify-end">
        <Button type="button" className="!bg-savers-blue" onClick={onContinue}>
          {t.continue}
        </Button>
      </div>
    </SaversSection>
  );
}

// ─── B06 Price & collection ────────────────────────────────────────────────────────────────────────

function PriceCollection({
  form,
  update,
  errors,
  siteName,
  timeZone,
  taxonomy,
  onBack,
  onContinue,
}: {
  form: ListingForm;
  update: (patch: Partial<ListingForm>) => void;
  errors: FieldErrors;
  siteName: string;
  timeZone: string;
  taxonomy: ReturnType<typeof useTaxonomy>;
  onBack?: () => void;
  onContinue: () => void;
}) {
  const t = LIST_FOOD.b06;
  const k = t[form.kind];
  const ref = parseMoneyInput(form.referencePrice);
  const saver = parseMoneyInput(form.saverPrice);
  const estimate = form.estimate;

  // Estimate from the server whenever both prices are valid (debounced; shown exactly as returned).
  useEffect(() => {
    if (
      ref === null ||
      saver === null ||
      ref <= 0 ||
      saver <= 0 ||
      saver >= ref
    ) {
      if (form.estimate) update({ estimate: null });
      return;
    }
    const id = window.setTimeout(() => {
      estimateListing({
        siteId: form.siteId,
        kind: form.kind,
        referencePriceMinor: ref,
        saverPriceMinor: saver,
      })
        .then((value) => update({ estimate: value }))
        .catch(() => update({ estimate: null }));
    }, 350);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref, saver, form.siteId, form.kind]);

  const currencyOf = useSaversWorkspace().activation?.market.currency ?? "AUD";
  const windowText =
    form.windowDate && form.windowStart && form.windowEnd
      ? (() => {
          try {
            const w = toWindowPreview(form, timeZone);
            return w ? formatWindow(w.start, w.end, timeZone) : null;
          } catch {
            return null;
          }
        })()
      : null;

  return (
    <SaversSection title={t.title}>
      <div className="mb-5 flex items-center gap-3 rounded-xl bg-savers-blue-tint p-3">
        <FoodThumb
          url={productImageUrl(form.imageUrl, form.categoryKey, taxonomy)}
        />
        <div className="min-w-0">
          <p className="font-saveful-semibold text-sm text-[#1A1A1B]">
            {form.name}
          </p>
          <p className="truncate font-saveful text-xs text-[#4F4E4A]">
            {form.description}
          </p>
          <p className="font-saveful text-xs text-savers-blue">
            {[
              categoryLabel(form.categoryKey, taxonomy),
              form.foodType ? foodTypeLabel(form.foodType) : "",
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <Field
          label={k.reference}
          required
          htmlFor="ref"
          error={errors.referencePrice}
        >
          <MoneyInput
            id="ref"
            symbol={currencySymbol(currencyOf)}
            value={form.referencePrice}
            invalid={!!errors.referencePrice}
            onChange={(value) => update({ referencePrice: value })}
          />
        </Field>
        <Field
          label={k.saver}
          required
          htmlFor="saver"
          error={errors.saverPrice}
        >
          <MoneyInput
            id="saver"
            symbol={currencySymbol(currencyOf)}
            value={form.saverPrice}
            invalid={!!errors.saverPrice}
            onChange={(value) => update({ saverPrice: value })}
          />
        </Field>
      </div>

      {estimate ? (
        <div className="mt-4 grid gap-3 md:grid-cols-2" data-testid="estimate">
          <div className="rounded-xl bg-savers-green-tint p-4">
            <p className="font-saveful text-xs text-savers-green">
              {t.customerSaves}
            </p>
            <p className="font-saveful-bold text-lg text-savers-green">
              {t.off(percent(estimate.savingPct))}
            </p>
            <p className="font-saveful text-sm text-savers-green">
              {formatMoney(estimate.savingMinor, currencyOf)}
            </p>
          </div>
          <div className="rounded-xl bg-savers-blue-tint p-4">
            <p className="font-saveful-semibold text-sm text-savers-blue">
              {t.youReceive(
                formatMoney(estimate.estimatedBusinessShareMinor, currencyOf),
                k.per,
              )}
            </p>
            <p className="mt-1 font-saveful text-xs text-[#0B3D78]">
              {t.youReceiveHint(percent(estimate.commissionBps / 100))}
            </p>
          </div>
        </div>
      ) : null}

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <Field label={t.quantity} error={errors.quantity}>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={saversCopy.listing.decreaseQuantity}
              className="flex h-10 w-10 items-center justify-center rounded-lg bg-savers-blue-tint text-savers-blue disabled:opacity-40"
              disabled={form.quantity <= 1}
              onClick={() =>
                update({ quantity: Math.max(1, form.quantity - 1) })
              }
            >
              <Minus className="h-4 w-4" aria-hidden />
            </button>
            <input
              aria-label={t.quantity}
              className={cn(inputClass, "w-20 text-center")}
              inputMode="numeric"
              value={form.quantity}
              aria-invalid={!!errors.quantity}
              onChange={(event) => {
                const n = Number(event.target.value.replace(/\D/g, ""));
                update({
                  quantity: Number.isFinite(n) ? Math.min(MAX_QUANTITY, n) : 1,
                });
              }}
            />
            <button
              type="button"
              aria-label={saversCopy.listing.increaseQuantity}
              className="flex h-10 w-10 items-center justify-center rounded-lg bg-savers-blue-tint text-savers-blue disabled:opacity-40"
              disabled={form.quantity >= MAX_QUANTITY}
              onClick={() =>
                update({ quantity: Math.min(MAX_QUANTITY, form.quantity + 1) })
              }
            >
              <Plus className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </Field>
        <Field
          label={saversCopy.listing.maxPerCustomer}
          optional={LIST_FOOD.b05.optional}
          htmlFor="max"
        >
          <input
            id="max"
            className={inputClass}
            inputMode="numeric"
            value={form.maxPerCustomer}
            onChange={(event) =>
              update({ maxPerCustomer: event.target.value.replace(/\D/g, "") })
            }
          />
        </Field>
        <Field label={t.location} required>
          <p className="flex h-10 items-center rounded-lg bg-[#F7F6F2] px-3 font-saveful text-sm text-[#1A1A1B]">
            {siteName}
          </p>
        </Field>
        <Field
          label={saversCopy.listing.availableFrom}
          optional={LIST_FOOD.b05.optional}
        >
          <div className="flex gap-2">
            <input
              type="date"
              aria-label={saversCopy.listing.availableFrom}
              className={inputClass}
              value={form.availableFromDate ?? ""}
              onChange={(event) =>
                update({ availableFromDate: event.target.value || null })
              }
            />
            <input
              type="time"
              aria-label={`${saversCopy.listing.availableFrom} time`}
              className={inputClass}
              value={form.availableFromTime ?? ""}
              onChange={(event) =>
                update({ availableFromTime: event.target.value || null })
              }
            />
          </div>
        </Field>
        <div className="md:col-span-2">
          <Field
            label={t.window}
            required
            error={errors.window}
            hint={windowText ?? undefined}
          >
            <div className="grid gap-2 sm:grid-cols-3">
              <input
                type="date"
                aria-label={saversCopy.listing.windowDate}
                className={inputClass}
                value={form.windowDate ?? ""}
                aria-invalid={!!errors.window}
                onChange={(event) =>
                  update({ windowDate: event.target.value || null })
                }
              />
              <input
                type="time"
                aria-label={saversCopy.listing.windowStart}
                className={inputClass}
                value={form.windowStart ?? ""}
                aria-invalid={!!errors.window}
                onChange={(event) =>
                  update({ windowStart: event.target.value || null })
                }
              />
              <input
                type="time"
                aria-label={saversCopy.listing.windowEnd}
                className={inputClass}
                value={form.windowEnd ?? ""}
                aria-invalid={!!errors.window}
                onChange={(event) =>
                  update({ windowEnd: event.target.value || null })
                }
              />
            </div>
          </Field>
        </div>
        <div className="md:col-span-2">
          <Field label={t.foodDate} required error={errors.foodDate}>
            <ChipGroup
              label={t.foodDate}
              options={(
                taxonomy?.foodDateTypes ?? [
                  "USE_BY",
                  "BEST_BEFORE",
                  "NOT_APPLICABLE",
                ]
              ).map((key) => ({ key, label: FOOD_DATE_LABELS[key] ?? key }))}
              value={form.foodDateType ? [form.foodDateType] : []}
              onToggle={(key) =>
                update({
                  foodDateType: key as FoodDateType,
                  foodDateTime: key === "USE_BY" ? form.foodDateTime : null,
                })
              }
            />
          </Field>
        </div>
        {form.foodDateType && form.foodDateType !== "NOT_APPLICABLE" ? (
          <>
            <Field
              label={t.dateLabel[form.foodDateType]}
              required
              htmlFor="foodDate"
              error={errors.foodDate}
            >
              <input
                id="foodDate"
                type="date"
                className={inputClass}
                value={form.foodDate ?? ""}
                onChange={(event) =>
                  update({ foodDate: event.target.value || null })
                }
              />
            </Field>
            {form.foodDateType === "USE_BY" ? (
              <Field
                label={saversCopy.listing.useByTime}
                optional={LIST_FOOD.b05.optional}
                htmlFor="useByTime"
              >
                <input
                  id="useByTime"
                  type="time"
                  className={inputClass}
                  value={form.foodDateTime ?? ""}
                  onChange={(event) =>
                    update({ foodDateTime: event.target.value || null })
                  }
                />
              </Field>
            ) : null}
          </>
        ) : null}
        <div className="md:col-span-2">
          <Field
            label={t.instructions}
            optional={LIST_FOOD.b05.optional}
            htmlFor="instructions"
          >
            <textarea
              id="instructions"
              className={cn(inputClass, "h-20 py-2")}
              maxLength={500}
              value={form.instructions}
              onChange={(event) => update({ instructions: event.target.value })}
            />
          </Field>
        </div>
      </div>
      <div className="mt-6 flex justify-between gap-2">
        {onBack ? (
          <Button type="button" variant="secondary" onClick={onBack}>
            {saversCopy.header.back}
          </Button>
        ) : (
          <span />
        )}
        <Button type="button" className="!bg-savers-blue" onClick={onContinue}>
          {t.continue}
        </Button>
      </div>
    </SaversSection>
  );
}

function toWindowPreview(form: ListingForm, timeZone: string) {
  try {
    const request = toCreateRequest(
      {
        ...form,
        referencePrice: form.referencePrice || "0",
        saverPrice: form.saverPrice || "0",
      },
      timeZone,
    );
    return { start: request.collectionStart, end: request.collectionEnd };
  } catch {
    return null;
  }
}

function MoneyInput({
  id,
  symbol,
  value,
  invalid,
  onChange,
}: {
  id: string;
  symbol: string;
  value: string;
  invalid: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-saveful text-sm text-[#6B6A65]">
        {symbol}
      </span>
      <input
        id={id}
        className={cn(inputClass, symbol.length > 1 ? "pl-12" : "pl-7")}
        inputMode="decimal"
        value={value}
        aria-invalid={invalid}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

function FoodThumb({ url }: { url: string | null }) {
  return (
    <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="h-full w-full object-cover" />
      ) : (
        <ShoppingBag className="h-5 w-5 text-savers-blue" aria-hidden />
      )}
    </span>
  );
}

// ─── B07 Confirm & publish ─────────────────────────────────────────────────────────────────────────

function Summary({
  form,
  update,
  siteName,
  timeZone,
  taxonomy,
  onEdit,
  onPublished,
  onFieldErrors,
  onReadOnly,
  setupHref,
}: {
  form: ListingForm;
  update: (patch: Partial<ListingForm>) => void;
  siteName: string;
  timeZone: string;
  taxonomy: ReturnType<typeof useTaxonomy>;
  onEdit: (field?: ListingField) => void;
  onPublished: (listing: SaversListing) => void;
  onFieldErrors: (errors: FieldErrors, target: PublishErrorTarget) => void;
  onReadOnly: () => void;
  setupHref: string;
}) {
  const t = LIST_FOOD.b07;
  const ws = useSaversWorkspace();
  const [declared, setDeclared] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [problem, setProblem] = useState<PublishErrorTarget | null>(null);
  const inFlight = useRef(false);
  const idempotencyKey = useRef<string | null>(null);

  const ref = parseMoneyInput(form.referencePrice);
  const saver = parseMoneyInput(form.saverPrice);
  const currency = ws.activation?.market.currency ?? "AUD";
  const pct = form.estimate ? percent(form.estimate.savingPct) : null;
  const preview = toWindowPreview(form, timeZone);
  const allergenText =
    form.kind === "BAG"
      ? form.mayContainAllergens
        ? t.mayContain
        : LIST_FOOD.b05.none
      : form.allergens.length
        ? t.contains(
            form.allergens
              .map((key) => allergenLabel(key, taxonomy).toLowerCase())
              .join(", "),
          )
        : LIST_FOOD.b05.none;

  const rows: { label: string; value: string; field?: ListingField }[] = [
    {
      label: t.reference[form.kind],
      value: ref === null ? "" : formatMoney(ref, currency),
      field: "referencePrice",
    },
    {
      label: t.saver,
      value:
        saver === null
          ? ""
          : pct
            ? t.saverValue(formatMoney(saver, currency), pct)
            : formatMoney(saver, currency),
      field: "saverPrice",
    },
    {
      label: t.quantity,
      value: t.quantityValue(form.quantity, form.kind),
      field: "quantity",
    },
    { label: t.location, value: siteName },
    {
      label: t.collection,
      value: preview ? formatWindow(preview.start, preview.end, timeZone) : "",
      field: "window",
    },
  ];
  if (
    form.foodDateType &&
    form.foodDateType !== "NOT_APPLICABLE" &&
    form.foodDate
  ) {
    rows.push({
      label: FOOD_DATE_LABELS[form.foodDateType],
      value: formatLocalDate(form.foodDate),
      field: "foodDate",
    });
  }
  rows.push({ label: t.allergens, value: allergenText, field: "allergens" });
  rows.push({
    label: t.storage,
    value:
      form.instructions.trim() || (form.storage ? enumLabel(form.storage) : ""),
    field: "storage",
  });

  const publish = async () => {
    if (inFlight.current || !ws.activation) return;
    inFlight.current = true;
    setPublishing(true);
    setProblem(null);
    // One key per publish attempt; a retry of the same attempt re-sends it (same body → same result).
    if (!idempotencyKey.current)
      idempotencyKey.current = createIdempotencyKey();
    const termsVersion = ws.activation.termsVersion;
    try {
      if (form.relistOf) {
        const relisted = await relistListing(
          form.relistOf,
          toRelistRequest(form, timeZone, termsVersion),
          idempotencyKey.current,
        );
        onPublished(relisted);
        return;
      }
      let draftId = form.draftId;
      let version = form.draftVersion;
      let source = form;
      if (needsSharedProduct(form)) {
        try {
          const product = await createProduct(toSharedProductRequest(form));
          source = {
            ...form,
            productId: product.id,
            saveAsProduct: false,
            shareWithAllSites: false,
          };
          update({
            productId: product.id,
            saveAsProduct: false,
            shareWithAllSites: false,
          });
        } catch (err) {
          const e = getSaversError(err);
          if (e.status === 403 && e.code === null) {
            idempotencyKey.current = null;
            update({ shareWithAllSites: false });
            setProblem({
              message: saversCopy.library.notHeadOffice,
              banner: true,
            });
            return;
          }
          throw err;
        }
      }
      if (!draftId) {
        const created = await createListing(toCreateRequest(source, timeZone));
        draftId = created.id;
        version = created.version;
        update({ draftId, draftVersion: version });
      } else if (version !== null) {
        const patched = await updateListing(
          draftId,
          toDraftPatch(source, timeZone, version),
        );
        version = patched.version;
        update({ draftVersion: version });
      }
      const listing = await publishListing(
        draftId,
        { declarationAccepted: true, termsVersion },
        idempotencyKey.current,
      );
      onPublished(listing);
    } catch (err) {
      const e = getSaversError(err);
      if (e.kind === "network") {
        setProblem({ message: saversCopy.offline, banner: true });
      } else {
        // The user will change something before trying again: the next click gets a new key.
        idempotencyKey.current = null;
        const target =
          e.status === 403 && e.code === null
            ? publishErrorTarget("SAVERS_VIEW_ONLY")
            : publishErrorTarget(e.code, e.details);
        if (target.readOnly) onReadOnly();
        setProblem(target);
        if (target.field)
          onFieldErrors({ [target.field]: target.message }, target);
      }
    } finally {
      inFlight.current = false;
      setPublishing(false);
    }
  };

  return (
    <SaversSection
      title={t.title}
      action={
        <button
          type="button"
          className="font-saveful-semibold text-sm text-savers-blue hover:underline"
          onClick={() => onEdit()}
        >
          {t.edit}
        </button>
      }
    >
      {problem?.banner ? (
        <div className="mb-4">
          <SaversNotice
            tone="danger"
            title={problem.message}
            action={
              problem.toActivation ? (
                <Button href={setupHref} size="sm" variant="secondary">
                  {saversCopy.listing.reviewSetup}
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : null}
      <div className="flex items-center gap-3">
        <FoodThumb
          url={productImageUrl(form.imageUrl, form.categoryKey, taxonomy)}
        />
        <div className="min-w-0">
          <p className="font-saveful-bold text-base text-[#1A1A1B]">
            {form.name}
          </p>
          <p className="font-saveful text-sm text-[#6B6A65]">
            {form.description}
          </p>
          <p className="font-saveful text-xs text-savers-blue">
            {[
              t.kind[form.kind],
              form.foodType ? foodTypeLabel(form.foodType) : "",
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </div>
      <dl className="mt-4 divide-y divide-[#EFEDE7] rounded-xl border border-[#EFEDE7]">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between gap-4 px-4 py-2.5"
          >
            <dt className="font-saveful text-sm text-[#6B6A65]">{row.label}</dt>
            <dd className="text-right font-saveful-semibold text-sm text-[#1A1A1B]">
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-5">
        <Checkbox
          checked={declared}
          onChange={setDeclared}
          disabled={ws.readOnly}
          label={
            <>
              {t.declaration}
              <span className="font-saveful-semibold text-savers-blue">
                {t.terms}
              </span>
              .
            </>
          }
        />
      </div>
      <div className="mt-5 flex justify-end">
        <Button
          type="button"
          disabled={!declared || publishing || ws.readOnly}
          className={
            declared ? "!bg-savers-blue" : "!bg-[#DAD6DE] !text-[#5E5966]"
          }
          onClick={() => void publish()}
        >
          {t.publish}
        </Button>
      </div>
    </SaversSection>
  );
}

// ─── B08 Published ─────────────────────────────────────────────────────────────────────────────────

function Published({
  listing,
  timeZone,
  taxonomyImage,
  onMore,
  listingsHref,
}: {
  listing: SaversListing;
  timeZone: string;
  taxonomyImage: string | null;
  onMore: () => void;
  listingsHref: string;
}) {
  const t = LIST_FOOD.b08;
  const scheduled = listing.status === "SCHEDULED";
  const kindLabel = listing.kind === "BAG" ? "Saver Bag" : "Saver Item";
  return (
    <SaversSection>
      <div className="flex flex-col items-center text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-savers-green-tint text-savers-green">
          <Check className="h-6 w-6" aria-hidden />
        </span>
        {scheduled ? (
          <>
            <h2 className="mt-3 font-saveful-bold text-xl text-[#1A1A1B]">
              {saversCopy.listing.scheduledTitle(kindLabel)}
            </h2>
            <p className="mt-1 font-saveful text-sm text-[#6B6A65]">
              {saversCopy.listing.scheduledBody(
                formatInZone(listing.availableFrom, timeZone, "dateTime"),
              )}
            </p>
          </>
        ) : (
          <>
            <h2 className="mt-3 font-saveful-bold text-xl text-[#1A1A1B]">
              {t.title(listing.kind)}{" "}
              <span className="text-savers-blue">{t.live}</span>
            </h2>
            <p className="mt-1 font-saveful text-sm text-[#6B6A65]">{t.body}</p>
          </>
        )}
      </div>
      <div className="mx-auto mt-5 flex max-w-md items-center gap-3 rounded-xl border border-savers-blue-mid p-4">
        <FoodThumb url={taxonomyImage} />
        <div className="min-w-0 flex-1">
          <p className="font-saveful-semibold text-sm text-[#1A1A1B]">
            {listing.name}
          </p>
          <p className="mt-1">
            <span className="inline-block rounded-[8px] bg-savers-blue-tint px-2 py-[3px] font-saveful-semibold text-xs text-savers-blue">
              {foodTypeLabel(listing.foodType)}
            </span>
          </p>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            <Stat
              value={formatMoney(listing.saverPriceMinor, listing.currency)}
              label={t.saverPrice}
            />
            <Stat value={String(listing.remaining)} label={t.available} />
            <Stat
              value={formatWindow(
                listing.collectionStart,
                listing.collectionEnd,
                timeZone,
                { withDay: false },
              )}
              label={t.collection(
                formatInZone(listing.collectionStart, timeZone, "date"),
              )}
            />
          </div>
        </div>
      </div>
      <div className="mt-6 flex justify-center gap-2">
        <Button type="button" variant="secondary" onClick={onMore}>
          {t.listMore}
        </Button>
        <Button href={listingsHref} className="!bg-savers-blue">
          {t.viewListings}
        </Button>
      </div>
    </SaversSection>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <p className="font-saveful-bold text-sm text-savers-blue">{value}</p>
      <p className="font-saveful text-[11px] text-[#6B6A65]">{label}</p>
    </div>
  );
}
