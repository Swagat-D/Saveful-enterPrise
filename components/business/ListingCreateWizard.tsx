"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  Camera,
  Check,
  Clock,
  Flame,
  ImagePlus,
  Leaf,
  MapPin,
  Minus,
  Plus,
  Snowflake,
  TriangleAlert,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { LISTING_ICONS, ListingIcon, foodItemIcon, reheatIcon, storageIcon } from "@/components/business/ListingIcon";
import { PortalPageShell } from "@/components/ui/Portal";
import { ApiError } from "@/lib/api";
import { createBusinessListing } from "@/lib/businessApi";
import { useBusinessSession } from "@/lib/businessAuth";
import { useEntitlements } from "@/lib/businessBilling";
import { isModuleLocked, isModuleRequiredError } from "@/lib/businessPlanCopy";
import { ModuleUpsellNotice } from "@/components/business/ModuleUpsellNotice";
import { isBusinessMultiHeadOffice } from "@/lib/businessHqSite";
import {
  getSitePickupCoords,
  getSitePostcode,
  listingAuthUser,
  resolveListingSiteId,
} from "@/lib/businessListingSite";
import {
  ALLERGEN_OPTIONS,
  CONTAMINANT_OPTIONS,
  FARM_FOOD_ITEMS,
  FARM_STORAGE,
  PEOPLE_FOOD_ITEMS,
  PEOPLE_STORAGE,
  REHEATING_OPTIONS,
  estimateMealsSaved,
  formatCo2AvoidedKg,
  fromDateInput,
  fromDateTimeLocal,
  getListingDateErrors,
  getListingFoodItemsError,
  hasListingDateErrors,
} from "@/lib/businessListings";
import { formatDate, formatDateShort, formatQty, formatTime } from "@/lib/listingForm";
import { cn } from "@/lib/utils";
import { ConsolidatedLogisticsCard, DeclarationCheckbox, type LogisticsView } from "@/components/consolidated/parts";
import { MfcArt, type MfcArtKey } from "@/components/mfc/MfcArt";
import { MfcListingBanner } from "@/components/mfc/parts";
import { consolidatedService } from "@/lib/consolidated/service";
import { useConsolidatedStore } from "@/lib/consolidated/store";
import { DECLARATION_FALLBACK, handoverInstruction } from "@/lib/consolidated/utils";
import { clearMfcListingHandoff, readMfcListingHandoff } from "@/lib/mfc/handoff";
import { mfcSiteLocation } from "@/lib/mfc/hooks";
import {
  buildMfcFoodRecord,
  buildMfcIdempotencyKey,
  clampMfcQty,
  formatMfcKg,
  mfcItemsFromRoute,
  mfcListedNotice,
  nextMfcAttempt,
  roundKg,
  type MfcAttemptState,
} from "@/lib/mfc/listing";
import { placeMfcLines } from "@/lib/mfc/listingFoodCatalogue";
import { completeRecordAfterListing, useMakeFoodCountStore } from "@/lib/mfc/store";
import type { MfcListingRouteParams } from "@/lib/mfc/types";
import { showAppAlert, showErrorAlert } from "@/lib/ui/alerts";
import { bizPath } from "@/lib/businessPaths";

const TERMS_URL = "https://www.saveful.com/saveful-for-business-terms-conditions";

type Audience = "people" | "farm";
type Step = 1 | 2 | 3;
type FoodRow = {
  name: string;
  qty: number;
  /** Listing category; a Make Food Count line keeps its group (e.g. "Meat & Poultry"). */
  category?: string;
  /** Shown instead of the name when set (e.g. "Mixed / other meat"). */
  label?: string;
  art?: MfcArtKey;
  /** Make Food Count: the record line this row carries forward. */
  lineId?: number;
  countedKg?: number;
  availableKg?: number;
  /** Consolidated collections: "2 trays", "about 20 portions". */
  quantityDescription?: string;
};

export type ConsolidatedListingParams = { collectionId: number; siteId: number | null };

function buildMfcRows(mfc: MfcListingRouteParams, audience: Audience): FoodRow[] {
  const placed = placeMfcLines(audience, mfc.items);
  let i = 0;
  return mfcItemsFromRoute<FoodRow>(mfc, (_item, base) => {
    const place = placed[i++];
    return { ...base, name: place.name, label: place.label, art: place.art, category: place.group ?? place.name };
  });
}

const STEP_META = [
  { id: 1 as Step, title: "Food details" },
  { id: 2 as Step, title: "Collection logistics" },
  { id: 3 as Step, title: "Confirm listing" },
];

export function ListingCreateWizard({
  audience,
  mfcRecordId = null,
  consolidated = null,
}: {
  audience: Audience;
  /** Set when the Make Food Count summary opened this form (`?mfc=<recordId>`). */
  mfcRecordId?: number | null;
  /** Set when a shared (consolidated) collection opened this form. People listings only. */
  consolidated?: ConsolidatedListingParams | null;
}) {
  const user = useBusinessSession();
  const router = useRouter();
  const { entitlements } = useEntitlements();
  const farm = audience === "farm";
  const seed = farm ? FARM_FOOD_ITEMS : PEOPLE_FOOD_ITEMS;
  const photoInput = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<Step>(1);
  const [items, setItems] = useState<FoodRow[]>(seed.map((name) => ({ name, qty: 0 })));
  const [customItem, setCustomItem] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [location, setLocation] = useState("");
  const [bestBefore, setBestBefore] = useState("");
  const [pickupFrom, setPickupFrom] = useState("");
  const [pickupTo, setPickupTo] = useState("");
  const [storage, setStorage] = useState<string | null>(null);
  const [farmStorage, setFarmStorage] = useState<string[]>([]);
  const [reheating, setReheating] = useState<(typeof REHEATING_OPTIONS)[number] | null>(null);
  const [allergens, setAllergens] = useState<string[]>([]);
  const [confirmedSafe, setConfirmedSafe] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [formError, setFormError] = useState("");
  const [collectionNotes, setCollectionNotes] = useState("");

  // Make Food Count prefill: carried forward from the Food summary in sessionStorage.
  const [mfc, setMfc] = useState<MfcListingRouteParams | null>(null);
  const [mfcMissing, setMfcMissing] = useState(false);
  const mfcAttempt = useRef<MfcAttemptState>({ fingerprint: null, attempt: 0 });
  useEffect(() => {
    if (mfcRecordId == null) return;
    const handoff = readMfcListingHandoff(mfcRecordId);
    if (!handoff) {
      setMfcMissing(true);
      return;
    }
    setMfc(handoff);
    mfcAttempt.current = { fingerprint: null, attempt: 0 };
    setItems(buildMfcRows(handoff, audience));
    // A listing made from a record starts on the record's site address.
    const draft = useMakeFoodCountStore.getState();
    if (draft.recordId === handoff.recordId) {
      void mfcSiteLocation(user, draft.siteId).then((site) => {
        if (site?.address) setLocation(site.address);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mfcRecordId, audience]);

  // Consolidated collection: its logistics card and the site declaration.
  const isConsolidated = !farm && consolidated != null && consolidated.collectionId > 0;
  const [logistics, setLogistics] = useState<LogisticsView | null>(null);
  const [logisticsError, setLogisticsError] = useState(false);
  const [declared, setDeclared] = useState(false);
  const declarations = useConsolidatedStore((state) => state.declarations);
  useEffect(() => {
    if (!isConsolidated || !consolidated) return;
    void useConsolidatedStore.getState().fetchDeclarations().catch(() => undefined);
    const cached = Object.values(useConsolidatedStore.getState().openBySite)
      .flat()
      .find((row) => row.id === consolidated.collectionId);
    if (cached) {
      setLogistics({
        method: cached.method,
        pointName: cached.point.name,
        address: cached.point.address,
        directions: cached.point.directions,
        submissionsCloseAt: cached.submissionsCloseAt,
        handoverStartAt: cached.handoverStartAt,
        handoverEndAt: cached.handoverEndAt,
        pickupStartAt: cached.pickupStartAt,
        pickupEndAt: cached.pickupEndAt,
        suitabilityNotes: cached.suitabilityNotes,
        instructions: cached.instructions,
        timezone: cached.timezone,
      });
      return;
    }
    consolidatedService
      .getCollection(consolidated.collectionId)
      .then((dashboard) =>
        setLogistics({
          method: dashboard.method,
          pointName: dashboard.point.name,
          address: dashboard.point.address,
          directions: dashboard.point.directions,
          submissionsCloseAt: dashboard.times.submissionsCloseAt,
          handoverStartAt: dashboard.times.handoverStartAt,
          handoverEndAt: dashboard.times.handoverEndAt,
          pickupStartAt: dashboard.times.pickupStartAt,
          pickupEndAt: dashboard.times.pickupEndAt,
          suitabilityNotes: dashboard.suitabilityNotes,
          instructions: dashboard.instructions,
          timezone: dashboard.timezone,
        }),
      )
      .catch(() => setLogisticsError(true));
  }, [isConsolidated, consolidated]);
  const declaration = declarations?.SITE || DECLARATION_FALLBACK.SITE;

  const needsPlan = Boolean(entitlements?.billingRequired && !entitlements.entitled);
  // On a plan without Saveful Connect (Make Food Count only): listing is locked.
  const [connectRefused, setConnectRefused] = useState(false);
  const connectLocked = isModuleLocked(entitlements, "CONNECT") || connectRefused;
  const activeItems = items.filter((item) => item.qty > 0);
  const totalQty = useMemo(() => {
    const sum = items.reduce((total, item) => total + item.qty, 0);
    return mfc ? roundKg(sum) : Math.round(sum * 100) / 100;
  }, [items, mfc]);
  const bestBeforeDate = fromDateInput(bestBefore);
  const pickupFromDate = fromDateTimeLocal(pickupFrom);
  const pickupToDate = fromDateTimeLocal(pickupTo);
  const accent = farm ? "text-orange-700" : "text-saveful-green";
  const backHref = mfcRecordId != null ? bizPath("/business/food-count/summary") : bizPath("/business/listings/new");
  const accentFill = farm ? "bg-orange-600 hover:bg-orange-700" : "bg-saveful-green hover:bg-green-700";

  useEffect(() => {
    if (!user) return;
    setLocation((current) => current || user.address || "");
  }, [user]);

  useEffect(() => {
    const urls = photos.map((file) => URL.createObjectURL(file));
    setPhotoUrls(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [photos]);

  const addPhotos = (files: FileList | File[]) => {
    const next = [...photos, ...Array.from(files)].slice(0, 5);
    setPhotos(next);
  };

  const updateQty = (index: number, delta: number) => {
    setItems((current) =>
      current.map((row, rowIndex) => {
        if (rowIndex !== index) return row;
        const next = Math.max(0, Math.round((row.qty + delta) * 100) / 100);
        // A row carried forward from Make Food Count can't list more than is available.
        return { ...row, qty: typeof row.availableKg === "number" ? clampMfcQty(next, row.availableKg) : next };
      }),
    );
    if (errors.foodItems) setErrors((current) => ({ ...current, foodItems: "" }));
  };

  const setQty = (index: number, raw: string) => {
    const parsed = Number(raw.replace(",", "."));
    if (!Number.isFinite(parsed)) return;
    setItems((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index
          ? { ...row, qty: typeof row.availableKg === "number" ? clampMfcQty(parsed, row.availableKg) : Math.max(0, roundKg(parsed)) }
          : row,
      ),
    );
    if (errors.foodItems) setErrors((current) => ({ ...current, foodItems: "" }));
  };

  const removeItem = (index: number) => setItems((current) => current.filter((_, rowIndex) => rowIndex !== index));

  const setDescription = (index: number, value: string) =>
    setItems((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, quantityDescription: value.slice(0, 60) } : row)));

  const toggleChip = (list: string[], value: string, setter: (next: string[]) => void) => {
    setter(list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);
  };

  const continueFrom = (current: Step) => {
    if (current === 1) {
      const foodError = getListingFoodItemsError(totalQty);
      if (foodError) {
        setErrors({ foodItems: foodError });
        return;
      }
      setErrors({});
      setStep(2);
      return;
    }
    const dateErrors: Record<string, string | undefined> = isConsolidated
      ? bestBefore
        ? {}
        : { bestBefore: "Please select a best before date." }
      : getListingDateErrors(fromDateInput(bestBefore), fromDateTimeLocal(pickupFrom), fromDateTimeLocal(pickupTo));
    const next: Record<string, string> = Object.fromEntries(
      Object.entries(dateErrors).filter((entry): entry is [string, string] => Boolean(entry[1])),
    );
    if (!farm && !storage) next.storage = "Please select a storage requirement.";
    if (!farm && !reheating) next.reheating = "Please select whether reheating is required.";
    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }
    setErrors({});
    setStep(3);
  };

  const submitContribution = async () => {
    if (!consolidated) return;
    if (!declared) {
      setErrors({ confirmedSafe: "Please accept the food safety declaration." });
      return;
    }
    const best = fromDateInput(bestBefore);
    if (!best) {
      setErrors({ bestBefore: "Please select a best before date." });
      setStep(2);
      return;
    }
    if (!storage || !reheating) {
      setErrors({
        ...(storage ? {} : { storage: "Please select a storage requirement." }),
        ...(reheating ? {} : { reheating: "Please select whether reheating is required." }),
      });
      setStep(2);
      return;
    }
    if (!logistics) {
      showErrorAlert("This collection is no longer open.", "Collection unavailable");
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setFormError("");
    try {
      const authUser = await listingAuthUser(user);
      const siteId = consolidated.siteId && consolidated.siteId > 0 ? consolidated.siteId : await resolveListingSiteId(authUser);
      if (!siteId) {
        setFormError("Please set up your business site first.");
        return;
      }
      const result = await consolidatedService.createContribution(consolidated.collectionId, {
        siteId,
        foodItems: activeItems.map((item) => ({
          name: item.name,
          category: item.category ?? item.name,
          totalQtyKg: item.qty,
          unit: "kg",
          quantityDescription: item.quantityDescription?.trim() || undefined,
        })),
        bestBefore: best.toISOString(),
        needsRefrigeration: storage === "Fridge",
        needsFreezer: storage === "Freezer",
        needsAmbient: storage === "Ambient",
        needsHot: storage === "Hot",
        needsReheating: reheating === "Yes",
        allergens,
        collectionNotes: collectionNotes.trim() || undefined,
        photos,
        declaration: { version: declaration.version, accepted: true },
      });
      void useConsolidatedStore.getState().fetchOpenForSite(siteId, true).catch(() => undefined);
      showAppAlert({
        variant: "success",
        title: result.status === "LATE_PENDING_APPROVAL" ? "Sent for approval" : "Food added",
        message: [
          result.status === "LATE_PENDING_APPROVAL"
            ? "Sent for approval — the listing deadline had passed, so your manager will confirm."
            : `Added to the ${logistics.pointName || "shared"} consolidated collection.`,
          handoverInstruction({
            method: logistics.method,
            point: { name: logistics.pointName },
            handoverStartAt: logistics.handoverStartAt,
            handoverEndAt: logistics.handoverEndAt,
            timezone: logistics.timezone,
          }),
          "When it's done, confirm the handover from Your Listings.",
        ].join("\n\n"),
        confirmLabel: "Ok",
      });
      router.replace(result.id ? bizPath(`/business/collections/contributions/${result.id}`) : bizPath("/business/listings"));
    } catch (err) {
      if (isModuleRequiredError(err)) {
        setConnectRefused(true);
        return;
      }
      showErrorAlert(err, "Could not add food", "Please try again.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const onSubmit = async () => {
    if (savingRef.current) return;
    if (needsPlan) {
      router.push(bizPath("/business/plans"));
      return;
    }
    if (connectLocked) return;
    if (isConsolidated) {
      await submitContribution();
      return;
    }
    if (!confirmedSafe) {
      setErrors({
        confirmedSafe: farm
          ? "Please confirm this material is for livestock/agricultural use."
          : "Please confirm this food is safe for donation.",
      });
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setFormError("");
    try {
      const authUser = await listingAuthUser(user);
      // A listing from a Make Food Count record must share the record's site, or the server refuses it.
      const draft = useMakeFoodCountStore.getState();
      const recordSiteId = mfc && draft.recordId === mfc.recordId ? draft.siteId : null;
      const resolvedSiteId = recordSiteId ?? (await resolveListingSiteId(authUser));
      if (!resolvedSiteId) {
        setFormError(
          isBusinessMultiHeadOffice(authUser) || authUser?.role === "restaurant_multi"
            ? "Your head office site is not ready yet."
            : "Please set up your business site first.",
        );
        return;
      }
      // From a Make Food Count record: pick up at the record's site, not the person's own.
      const recordSite = mfc ? await mfcSiteLocation(authUser, resolvedSiteId) : null;
      const coords = recordSite?.coords ?? getSitePickupCoords(authUser);
      if (!coords) {
        setErrors({
          location: farm
            ? "Your site location is not set. Set your farm address on the map from Home."
            : "Your site location is not set. Set your business address on the map from Home.",
        });
        setStep(2);
        return;
      }
      const best = fromDateInput(bestBefore);
      const from = fromDateTimeLocal(pickupFrom);
      const to = fromDateTimeLocal(pickupTo);
      const dateErrors = getListingDateErrors(best, from, to);
      if (hasListingDateErrors(dateErrors) || !best || !from || !to) {
        setErrors(dateErrors);
        setStep(2);
        return;
      }
      const selectedFarm = farmStorage;
      const payload: Parameters<typeof createBusinessListing>[0] = {
        siteId: resolvedSiteId,
        listingType: farm ? "ANIMAL" : "HUMAN",
        foodItems: activeItems.map((item) => ({
          name: item.name,
          category: item.category ?? item.name,
          totalQtyKg: item.qty,
          unit: "kg",
        })),
        pickupAddress: location.trim() || authUser?.address || "Address not provided",
        pickupPostcode: recordSite?.postcode ?? getSitePostcode(authUser),
        pickupLat: coords.lat,
        pickupLng: coords.lng,
        bestBefore: best.toISOString(),
        pickupFromTime: from.toISOString(),
        pickupByTime: to.toISOString(),
        needsRefrigeration: farm ? selectedFarm.includes("Fridge") : storage === "Fridge",
        needsFreezer: farm ? selectedFarm.includes("Freezer") : storage === "Freezer",
        needsAmbient: farm
          ? selectedFarm.includes("Ambient") || selectedFarm.includes("Dry storage")
          : storage === "Ambient",
        needsHot: farm ? false : storage === "Hot",
        needsReheating: farm ? false : reheating === "Yes",
        isSafeForDonation: !farm,
        allergens,
        collectionNotes: collectionNotes.trim() || undefined,
      };
      if (mfc) {
        const kind = farm ? "NON_EDIBLE" : "EDIBLE";
        // Linked rows only; itemIndex is the position in the foodItems array sent above.
        payload.foodRecord = buildMfcFoodRecord(mfc, activeItems);
        const attempt = nextMfcAttempt(mfcAttempt.current, JSON.stringify(payload));
        payload.idempotencyKey = buildMfcIdempotencyKey(useMakeFoodCountStore.getState().clientRequestId, mfc.recordId, kind, attempt);
        await createBusinessListing({ ...payload, photos });
        // Listing published: the record is done, so it no longer shows as a draft.
        await completeRecordAfterListing(mfc.recordId);
        clearMfcListingHandoff();
        const notice = mfcListedNotice(totalQty, farm ? "not fit for human consumption" : "people");
        router.replace(bizPath(`/business/food-count/summary?notice=${encodeURIComponent(notice)}`));
        return;
      }
      await createBusinessListing({ ...payload, photos });
      router.replace(bizPath("/business/listings"));
    } catch (err) {
      // The server refused because the plan lacks Saveful Connect: show the upsell.
      if (isModuleRequiredError(err)) {
        setConnectRefused(true);
        return;
      }
      setFormError(err instanceof ApiError || err instanceof Error ? err.message : "Could not create listing.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <PortalPageShell className="!space-y-4">
      <div className="mx-auto w-full max-w-3xl">
        <Link href={backHref} className={cn("mb-4 inline-flex items-center gap-1.5 font-saveful-semibold text-xs", accent)}>
          <ArrowLeft className="h-3.5 w-3.5" />
          {mfc ? "Back to food summary" : isConsolidated ? "Back to Today's Surplus" : "Back to surplus type"}
        </Link>

        <section className={cn("overflow-hidden rounded-2xl border bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]", farm ? "border-orange-200" : "border-[#C8E0D2]")}>
          <header className={cn("px-5 py-5 sm:px-6", farm ? "bg-[#FFF6EC]" : "bg-[#F0F8F3]")}>
            <div className="flex items-center gap-3">
              <ListingIcon src={farm ? LISTING_ICONS.livestock : LISTING_ICONS.people} className="h-14 w-14" />
              <div>
                <h1 className="font-saveful-bold text-xl text-gray-900 sm:text-2xl">
                  {farm ? "Surplus for livestock" : "Surplus for people"}
                </h1>
                <p className="mt-0.5 font-saveful text-sm text-gray-500">
                  {isConsolidated
                    ? `Shared collection${logistics?.pointName ? ` · ${logistics.pointName}` : ""}`
                    : farm
                      ? "Helping surplus find a useful next life"
                      : "Helping good food go further"}
                </p>
              </div>
            </div>

            <ol className="mt-5 flex items-center justify-between gap-2">
              {STEP_META.map((item, index) => {
                const active = step === item.id;
                const done = step > item.id;
                return (
                  <li key={item.id} className="flex min-w-0 flex-1 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => (item.id <= step ? setStep(item.id) : undefined)}
                      className="flex min-w-0 flex-col items-center gap-1.5"
                    >
                      <span
                        className={cn(
                          "flex h-8 w-8 items-center justify-center rounded-full font-saveful-bold text-sm",
                          active || done ? `${accentFill.split(" ")[0]} text-white` : "bg-white text-gray-400 ring-1 ring-black/[0.08]",
                        )}
                      >
                        {done ? <Check className="h-4 w-4" /> : item.id}
                      </span>
                      <span className={cn("text-center font-saveful-semibold text-[11px] leading-tight", active || done ? "text-gray-800" : "text-gray-400")}>
                        {item.title}
                      </span>
                    </button>
                    {index < STEP_META.length - 1 ? (
                      <span className={cn("mb-5 h-0.5 flex-1 rounded-full", done ? (farm ? "bg-orange-400" : "bg-saveful-green") : "bg-black/[0.08]")} />
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </header>

          <div className="space-y-5 p-4 sm:p-6">
            {connectLocked ? (
              <ModuleUpsellNotice module="CONNECT" canManage={Boolean(user?.isSuperAdmin)} />
            ) : null}
            {needsPlan ? (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 font-saveful text-sm text-amber-900">
                This organisation needs a trial or plan before listings can be created.{" "}
                <Link href={bizPath("/business/plans")} className="font-saveful-semibold underline">
                  View plans
                </Link>
              </p>
            ) : null}
            {formError ? (
              <p className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 font-saveful text-sm text-red-700">{formError}</p>
            ) : null}

            {mfcMissing ? (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 font-saveful text-sm text-amber-900">
                The food from Make Food Count could not be carried forward in this tab.{" "}
                <Link href={bizPath("/business/food-count/summary")} className="font-saveful-semibold underline">
                  Open it again from the Food summary
                </Link>{" "}
                to list it, or list other food below.
              </p>
            ) : null}
            {isConsolidated && logisticsError && !logistics ? (
              <p className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 font-saveful text-sm text-red-700">
                This collection is no longer open, or we couldn&apos;t load it.{" "}
                <Link href={bizPath("/business/listings/new")} className="font-saveful-semibold underline">
                  Back to Today&apos;s Surplus
                </Link>
              </p>
            ) : null}

            {step === 1 ? (
              <>
                {mfc ? <MfcListingBanner /> : null}
                <Section title="What food do you have?">
                  <div className="mb-2 flex items-center justify-end pr-1">
                    <span className="font-saveful-semibold text-[11px] uppercase tracking-wide text-gray-400">KG</span>
                  </div>
                  <div className="divide-y divide-gray-100">
                    {items.map((item, index) => {
                      const linked = typeof item.lineId === "number";
                      const max = linked && typeof item.availableKg === "number" ? item.availableKg : undefined;
                      return (
                        <div key={`${item.name}-${index}`} className="py-2.5 first:pt-0 last:pb-0">
                          <div className="flex items-center gap-3">
                            {item.art ? (
                              <MfcArt art={item.art} size={36} tile={false} />
                            ) : (
                              <ListingIcon src={foodItemIcon(item.category ?? item.name, farm)} className="h-9 w-9 shrink-0" />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="font-saveful text-sm text-gray-700">{item.label ?? item.name}</p>
                              {linked ? (
                                <p className="font-saveful text-[11px] text-gray-400">
                                  Counted {formatMfcKg(item.countedKg ?? 0)} kg
                                  {max != null ? ` · up to ${formatMfcKg(max)} kg` : ""}
                                </p>
                              ) : null}
                            </div>
                            <div className="flex items-center gap-2">
                              <QtyButton onClick={() => updateQty(index, -0.5)} label={`Less ${item.name}`}>
                                <Minus className="h-3.5 w-3.5" />
                              </QtyButton>
                              {linked ? (
                                <input
                                  key={`${item.lineId}-${item.qty}`}
                                  defaultValue={formatMfcKg(item.qty)}
                                  onBlur={(event) => setQty(index, event.target.value)}
                                  onKeyDown={(event) => {
                                    if (event.key === "Enter") (event.target as HTMLInputElement).blur();
                                  }}
                                  inputMode="decimal"
                                  aria-label={`${item.name}, kilograms`}
                                  className="h-8 w-14 rounded-lg border border-[#D6D6D0] bg-white text-center font-saveful-bold text-sm text-gray-900 outline-none focus:border-saveful-green"
                                />
                              ) : (
                                <span className="w-10 text-center font-saveful-bold text-sm text-gray-900">
                                  {item.qty % 1 === 0 ? item.qty.toFixed(0) : formatQty(item.qty)}
                                </span>
                              )}
                              <QtyButton
                                onClick={() => updateQty(index, 0.5)}
                                label={`More ${item.name}`}
                                disabled={max != null && item.qty >= max}
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </QtyButton>
                              {linked ? (
                                <button
                                  type="button"
                                  onClick={() => removeItem(index)}
                                  aria-label={`Remove ${item.name}`}
                                  className="flex h-8 w-8 items-center justify-center rounded-full text-gray-400 hover:bg-red-50 hover:text-red-600"
                                >
                                  <X className="h-4 w-4" />
                                </button>
                              ) : null}
                            </div>
                          </div>
                          {isConsolidated && item.qty > 0 ? (
                            <input
                              value={item.quantityDescription ?? ""}
                              onChange={(event) => setDescription(index, event.target.value)}
                              placeholder="Describe the quantity, e.g. 2 trays (optional)"
                              aria-label={`${item.name}: quantity description`}
                              className="mt-2 h-9 w-full rounded-lg border border-[#E4E0D6] bg-[#F7F6F2] px-3 font-saveful text-xs outline-none focus:bg-white"
                            />
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-3 flex gap-2">
                    <input
                      value={customItem}
                      onChange={(event) => setCustomItem(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          if (!customItem.trim()) return;
                          setItems((current) => [...current, { name: customItem.trim(), qty: 0 }]);
                          setCustomItem("");
                        }
                      }}
                      placeholder="Add other item..."
                      className="h-11 flex-1 rounded-xl border border-[#E4E0D6] bg-[#F7F6F2] px-3.5 font-saveful text-sm outline-none focus:border-saveful-green/40 focus:bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!customItem.trim()) return;
                        setItems((current) => [...current, { name: customItem.trim(), qty: 0 }]);
                        setCustomItem("");
                      }}
                      className={cn("flex h-11 w-11 items-center justify-center rounded-xl text-white", accentFill)}
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </Section>

                <Section title="Quantity (kg)">
                  <div className="flex flex-col items-center justify-center py-3">
                    <p className="font-saveful-bold text-4xl tracking-tight text-gray-900">{totalQty} KG</p>
                    <p className="mt-1 font-saveful text-[11px] uppercase tracking-[0.14em] text-gray-400">
                      Estimate total weight of surplus food
                    </p>
                  </div>
                  {errors.foodItems ? <p className="mt-2 text-center font-saveful text-sm text-red-600">{errors.foodItems}</p> : null}
                </Section>

                <Section title="Add photo (optional)">
                  <input
                    ref={photoInput}
                    type="file"
                    accept="image/*"
                    multiple
                    className="sr-only"
                    onChange={(event) => {
                      if (event.target.files) addPhotos(event.target.files);
                      event.target.value = "";
                    }}
                  />
                  {photos.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => photoInput.current?.click()}
                      className="flex min-h-40 w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#C9C9C9] bg-[#FBFBF8] px-4 py-8 text-center transition hover:border-saveful-green/40 hover:bg-[#F0F8F3]"
                    >
                      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-2xl font-saveful-bold text-gray-400 shadow-sm">
                        +
                      </span>
                      <p className="mt-3 font-saveful-semibold text-sm text-gray-700">Add photos</p>
                      <p className="mt-1 font-saveful text-xs text-gray-400">Up to 5 images · photos help charities plan collections</p>
                    </button>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                        {photoUrls.map((url, index) => (
                          <div key={url} className="relative aspect-square overflow-hidden rounded-xl bg-[#F7F6F2]">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={url} alt="" className="h-full w-full object-cover" />
                            <button
                              type="button"
                              onClick={() => setPhotos((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                              className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-white"
                              aria-label="Remove photo"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                        {photos.length < 5 ? (
                          <button
                            type="button"
                            onClick={() => photoInput.current?.click()}
                            className="flex aspect-square flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#C9C9C9] text-gray-400 hover:border-saveful-green/40"
                          >
                            <Plus className="h-5 w-5" />
                          </button>
                        ) : null}
                      </div>
                      <p className="font-saveful text-xs text-gray-400">{photos.length} photo(s) selected</p>
                    </div>
                  )}
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => photoInput.current?.click()}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[#C9C9C9] bg-white font-saveful-semibold text-sm text-gray-700"
                    >
                      <ImagePlus className="h-4 w-4" />
                      Gallery
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!photoInput.current) return;
                        photoInput.current.setAttribute("capture", "environment");
                        photoInput.current.click();
                        photoInput.current.removeAttribute("capture");
                      }}
                      className={cn("inline-flex h-11 items-center justify-center gap-2 rounded-xl font-saveful-semibold text-sm text-white", accentFill)}
                    >
                      <Camera className="h-4 w-4" />
                      Camera
                    </button>
                  </div>
                  <p className="mt-2 font-saveful text-[11px] uppercase tracking-[0.12em] text-gray-400">
                    Photos help charities plan collections
                  </p>
                </Section>
              </>
            ) : null}

            {step === 2 ? (
              <>
                {isConsolidated ? (
                  logistics ? (
                    <ConsolidatedLogisticsCard collection={logistics} />
                  ) : !logisticsError ? (
                    <div className="h-32 animate-pulse rounded-2xl bg-[#F0F8F3]" aria-label="Loading collection details" />
                  ) : null
                ) : (
                  <Section title="Pickup location">
                    <input
                      value={location}
                      onChange={(event) => setLocation(event.target.value)}
                      placeholder="Enter pickup address"
                      className="h-11 w-full rounded-xl border border-[#E4E0D6] bg-[#F7F6F2] px-3.5 font-saveful text-sm outline-none focus:bg-white"
                    />
                    {errors.location ? <p className="mt-2 font-saveful text-xs text-red-600">{errors.location}</p> : null}
                  </Section>
                )}

                <Section title="Food best before">
                  <label className="block">
                    <span className="mb-1.5 block font-saveful text-[11px] uppercase tracking-wide text-gray-400">Date</span>
                    <input type="date" value={bestBefore} onChange={(event) => setBestBefore(event.target.value)} className="h-11 w-full rounded-xl border border-[#E4E0D6] bg-[#F7F6F2] px-3 font-saveful text-sm outline-none" />
                  </label>
                  {errors.bestBefore ? <p className="mt-2 font-saveful text-xs text-red-600">{errors.bestBefore}</p> : null}
                  {isConsolidated && logistics?.pickupEndAt && bestBeforeDate && bestBeforeDate.getTime() < new Date(logistics.pickupEndAt).getTime() ? (
                    <p className="mt-2 font-saveful text-xs text-amber-700">
                      This food may not be accepted — its best-before is before the pickup ends.
                    </p>
                  ) : null}
                </Section>

                {isConsolidated ? null : (
                <Section title="Pickup window">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="mb-1.5 block font-saveful text-[11px] uppercase tracking-wide text-gray-400">From</span>
                      <input type="datetime-local" value={pickupFrom} onChange={(event) => setPickupFrom(event.target.value)} className="h-11 w-full rounded-xl border border-[#E4E0D6] bg-[#F7F6F2] px-3 font-saveful text-sm outline-none" />
                      {errors.pickupFrom ? <p className="mt-1 font-saveful text-xs text-red-600">{errors.pickupFrom}</p> : null}
                    </label>
                    <label className="block">
                      <span className="mb-1.5 block font-saveful text-[11px] uppercase tracking-wide text-gray-400">To</span>
                      <input type="datetime-local" value={pickupTo} onChange={(event) => setPickupTo(event.target.value)} className="h-11 w-full rounded-xl border border-[#E4E0D6] bg-[#F7F6F2] px-3 font-saveful text-sm outline-none" />
                      {errors.pickupTo ? <p className="mt-1 font-saveful text-xs text-red-600">{errors.pickupTo}</p> : null}
                    </label>
                  </div>
                </Section>
                )}

                <Section title="Collection notes (optional)">
                  <p className="mb-2 font-saveful text-xs text-gray-500">Add anything the collector should know about this pickup.</p>
                  <textarea
                    value={collectionNotes}
                    onChange={(event) => setCollectionNotes(event.target.value.slice(0, 300))}
                    placeholder="e.g. Enter via the loading dock, ask for the kitchen manager or bring crates."
                    rows={3}
                    maxLength={300}
                    className="w-full resize-none rounded-xl border border-[#E4E0D6] bg-[#F7F6F2] px-3.5 py-2.5 font-saveful text-sm outline-none focus:bg-white"
                  />
                  <p className="mt-1 text-right font-saveful text-[11px] text-gray-400">{collectionNotes.length}/300</p>
                </Section>

                {farm ? (
                  <>
                    <Section title="Storage">
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {FARM_STORAGE.map((option) => (
                          <ChoiceTile
                            key={option}
                            label={option}
                            icon={storageIcon(option)}
                            active={farmStorage.includes(option)}
                            farm
                            onClick={() => toggleChip(farmStorage, option, setFarmStorage)}
                          />
                        ))}
                      </div>
                    </Section>
                    <Section title="Possible contaminants">
                      <div className="flex flex-wrap gap-2">
                        {CONTAMINANT_OPTIONS.map((option) => (
                          <ChoiceTile
                            key={option}
                            label={option}
                            active={allergens.includes(option)}
                            farm
                            onClick={() => toggleChip(allergens, option, setAllergens)}
                          />
                        ))}
                      </div>
                    </Section>
                  </>
                ) : (
                  <>
                    <Section title="Storage requirements">
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {PEOPLE_STORAGE.map((option) => (
                          <ChoiceTile
                            key={option}
                            label={option}
                            icon={storageIcon(option)}
                            active={storage === option}
                            onClick={() => setStorage(option)}
                          />
                        ))}
                      </div>
                      {errors.storage ? <p className="mt-2 font-saveful text-xs text-red-600">{errors.storage}</p> : null}
                    </Section>
                    <Section title="Reheating required?">
                      <div className="grid grid-cols-3 gap-2">
                        {REHEATING_OPTIONS.map((option) => (
                          <ChoiceTile
                            key={option}
                            label={option}
                            icon={reheatIcon(option)}
                            active={reheating === option}
                            onClick={() => setReheating(option)}
                          />
                        ))}
                      </div>
                      {errors.reheating ? <p className="mt-2 font-saveful text-xs text-red-600">{errors.reheating}</p> : null}
                    </Section>
                    <Section title="Allergens (optional)">
                      <div className="mb-3 flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 font-saveful text-xs text-gray-500">
                          <ListingIcon src={LISTING_ICONS.allergen} className="h-4 w-4" />
                          Select any that apply
                        </span>
                        <div className="flex gap-3">
                          <button type="button" onClick={() => setAllergens([...ALLERGEN_OPTIONS])} className="font-saveful-semibold text-xs text-saveful-green">
                            Select all
                          </button>
                          <button type="button" onClick={() => setAllergens([])} className="font-saveful-semibold text-xs text-gray-400">
                            Clear
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {ALLERGEN_OPTIONS.map((option) => (
                          <ChoiceTile
                            key={option}
                            label={option}
                            active={allergens.includes(option)}
                            compact
                            onClick={() => toggleChip(allergens, option, setAllergens)}
                          />
                        ))}
                      </div>
                    </Section>
                  </>
                )}
              </>
            ) : null}

            {step === 3 ? (
              <>
                <Section title="Food summary">
                  <div className="mb-2 flex justify-between font-saveful-semibold text-[11px] uppercase tracking-wide text-gray-400">
                    <span>Item name</span>
                    <span>Available</span>
                  </div>
                  {activeItems.map((item, index) => (
                    <div key={`${item.name}-${index}`} className="flex items-center justify-between gap-3 py-2">
                      <div className="flex min-w-0 items-center gap-2">
                        {item.art ? (
                          <MfcArt art={item.art} size={28} tile={false} />
                        ) : (
                          <ListingIcon src={foodItemIcon(item.category ?? item.name, farm)} className="h-7 w-7" />
                        )}
                        <span className="font-saveful text-sm text-gray-700">
                          {item.label ?? item.name}
                          {item.quantityDescription?.trim() ? (
                            <span className="text-gray-400"> · {item.quantityDescription.trim()}</span>
                          ) : null}
                        </span>
                      </div>
                      <span className="font-saveful-semibold text-sm tabular-nums text-gray-800">
                        {formatQty(item.qty)} kg
                      </span>
                    </div>
                  ))}
                  {!activeItems.length ? (
                    <p className="py-4 text-center font-saveful text-sm text-gray-400">No items selected</p>
                  ) : null}
                  <p className="mt-3 font-saveful-semibold text-sm text-gray-800">
                    Total Quantity: {formatQty(Math.max(totalQty, 0))} kg
                  </p>
                </Section>

                {photoUrls.length ? (
                  <Section title="Photos">
                    <div className="grid grid-cols-3 gap-2">
                      {photoUrls.map((url) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={url} src={url} alt="" className="aspect-square rounded-xl object-cover" />
                      ))}
                    </div>
                  </Section>
                ) : null}

                <Section title="Collection summary">
                  <SummaryRow
                    icon={MapPin}
                    farm={farm}
                    text={isConsolidated ? `${logistics?.pointName ?? "Shared collection"}${logistics?.address ? ` · ${logistics.address}` : ""}` : location || "Address not provided"}
                  />
                  <SummaryRow
                    icon={Calendar}
                    farm={farm}
                    text={`Best Before - ${formatDate(bestBeforeDate)}`}
                  />
                  {isConsolidated ? (
                    logistics ? (
                      <SummaryRow
                        icon={Clock}
                        farm={farm}
                        text={handoverInstruction({
                          method: logistics.method,
                          point: { name: logistics.pointName },
                          handoverStartAt: logistics.handoverStartAt,
                          handoverEndAt: logistics.handoverEndAt,
                          timezone: logistics.timezone,
                        })}
                      />
                    ) : null
                  ) : (
                    <SummaryRow
                      icon={Clock}
                      farm={farm}
                      text={`Pick up - ${formatDateShort(pickupFromDate)} ${formatTime(pickupFromDate)} to ${formatDateShort(pickupToDate)} ${formatTime(pickupToDate)}`}
                    />
                  )}
                  {farm ? (
                    farmStorage.map((item) => (
                      <SummaryRow key={item} icon={Snowflake} farm text={item} />
                    ))
                  ) : (
                    <>
                      <SummaryRow icon={Snowflake} farm={farm} text={storage || "Not selected"} />
                      <SummaryRow icon={Flame} farm={farm} text={`Reheating - ${reheating || "Not selected"}`} />
                      <SummaryRow
                        icon={TriangleAlert}
                        farm={farm}
                        text={`Allergens - ${allergens.length ? allergens.join(", ") : "None selected"}`}
                      />
                    </>
                  )}
                  {farm && allergens.length ? (
                    <SummaryRow icon={TriangleAlert} farm text={allergens.join(", ")} />
                  ) : null}
                  {collectionNotes.trim() ? <SummaryRow icon={MapPin} farm={farm} text={`Notes - ${collectionNotes.trim()}`} /> : null}
                  {isConsolidated && logistics?.suitabilityNotes ? (
                    <p className="mt-2 rounded-lg bg-[#F7F6F2] px-3 py-2 font-saveful text-xs text-gray-600">
                      Accepted food: {logistics.suitabilityNotes}
                    </p>
                  ) : null}
                </Section>

                {isConsolidated ? (
                  <DeclarationCheckbox
                    declaration={declaration}
                    checked={declared}
                    onChange={(next) => {
                      setDeclared(next);
                      setErrors((prev) => ({ ...prev, confirmedSafe: "" }));
                    }}
                    error={errors.confirmedSafe || null}
                  />
                ) : (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmedSafe((prev) => !prev);
                    setErrors((prev) => ({ ...prev, confirmedSafe: "" }));
                  }}
                  className="flex items-start gap-3 text-left"
                >
                  <span
                    className={cn(
                      "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border",
                      confirmedSafe
                        ? farm
                          ? "border-orange-600 bg-orange-600 text-white"
                          : "border-saveful-green bg-saveful-green text-white"
                        : "border-gray-300 bg-white",
                    )}
                  >
                    {confirmedSafe ? <Check className="h-3.5 w-3.5" /> : null}
                  </span>
                  <p className="font-saveful text-sm leading-relaxed text-gray-600">
                    {farm
                      ? "I confirm this material IS NOT suitable for human consumption and is only appropriate for animal livestock feed or agricultural reuse. See "
                      : "I confirm this food is safe for human consumption and suitable for charity donation. See "}
                    <a
                      href={TERMS_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="font-saveful-semibold text-saveful-green underline"
                      onClick={(event) => event.stopPropagation()}
                    >
                      Terms & Conditions
                    </a>
                  </p>
                </button>
                )}
                {!isConsolidated && errors.confirmedSafe ? <p className="font-saveful text-sm text-red-600">{errors.confirmedSafe}</p> : null}

                <div className="rounded-2xl border border-saveful-green/20 bg-[#EEF4EE] p-4">
                  <p className="font-saveful-bold text-sm text-saveful-green">Your Impact</p>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <div className="text-center">
                      {farm ? (
                        <Leaf className="mx-auto h-5 w-5 text-saveful-green" />
                      ) : (
                        <UtensilsCrossed className="mx-auto h-5 w-5 text-saveful-green" />
                      )}
                      <p className="mt-1 font-saveful-bold text-xl text-saveful-green">
                        {farm ? formatQty(Math.max(totalQty, 0)) : Math.max(estimateMealsSaved(totalQty), 0)}
                      </p>
                      <p className="font-saveful text-xs text-saveful-green">
                        {farm ? "Kg Food Provided" : "meals saved"}
                      </p>
                    </div>
                    <div className="text-center">
                      <Leaf className="mx-auto h-5 w-5 text-saveful-green" />
                      <p className="mt-1 font-saveful-bold text-xl text-saveful-green">
                        {formatCo2AvoidedKg(totalQty)}kg
                      </p>
                      <p className="font-saveful text-xs text-saveful-green">CO2 avoided</p>
                    </div>
                  </div>
                  {!farm ? (
                    <p className="mt-2 text-center font-saveful text-xs text-saveful-green">420g = 1 meal</p>
                  ) : null}
                </div>
              </>
            ) : null}
          </div>

          <footer className="flex flex-col-reverse gap-2 border-t border-gray-100 px-4 py-4 sm:flex-row sm:justify-between sm:px-6">
            <button
              type="button"
              onClick={() => {
                if (step === 1) router.push(backHref);
                else setStep((current) => (current === 3 ? 2 : 1));
              }}
              className="inline-flex h-11 items-center justify-center rounded-xl border border-[#C9C9C9] bg-white px-5 font-saveful-semibold text-sm text-gray-700"
            >
              {step === 1 ? "Cancel" : "Back"}
            </button>
            <button
              type="button"
              disabled={saving || (step === 3 && (needsPlan || connectLocked || (isConsolidated && !logistics)))}
              aria-busy={saving}
              onClick={() => (step < 3 ? continueFrom(step) : void onSubmit())}
              className={cn("inline-flex h-11 items-center justify-center rounded-xl px-6 font-saveful-bold text-sm text-white disabled:opacity-50", accentFill)}
            >
              {step < 3
                ? "Continue"
                : saving
                  ? "Creating..."
                  : isConsolidated
                    ? "Add to collection"
                    : farm
                    ? "Create listing"
                    : "Create charity listing"}
            </button>
          </footer>
        </section>
      </div>
    </PortalPageShell>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 font-saveful-bold text-[11px] uppercase tracking-[0.16em] text-gray-500">{title}</h2>
      <div className="rounded-2xl border border-black/[0.05] bg-white p-4">{children}</div>
    </section>
  );
}

function QtyButton({
  children,
  onClick,
  label,
  disabled,
}: {
  children: React.ReactNode;
  onClick: () => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      disabled={disabled}
      className="flex h-8 w-8 items-center justify-center rounded-full border border-[#D6D6D0] bg-white text-gray-600 hover:bg-[#F7F6F2] disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function ChoiceTile({
  label,
  icon,
  active,
  farm,
  compact,
  onClick,
}: {
  label: string;
  icon?: string;
  active: boolean;
  farm?: boolean;
  compact?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-xl border font-saveful-semibold text-xs transition",
        compact ? "px-3 py-2" : "min-h-[3.25rem] px-3 py-2.5",
        active
          ? farm
            ? "border-orange-400 bg-[#FFF6EC] text-orange-800"
            : "border-saveful-green bg-[#F0F8F3] text-saveful-green"
          : "border-black/[0.08] bg-[#FBFBF8] text-gray-700 hover:bg-white",
      )}
    >
      {icon ? <ListingIcon src={icon} className="h-4 w-4" /> : null}
      {label}
      {active ? <Check className="h-3.5 w-3.5" /> : null}
    </button>
  );
}

function SummaryRow({
  icon: Icon,
  text,
  farm,
}: {
  icon: typeof MapPin;
  text: string;
  farm?: boolean;
}) {
  return (
    <div className="flex items-start gap-2.5 py-1.5">
      <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", farm ? "text-orange-600" : "text-saveful-green")} />
      <p className="font-saveful-semibold text-sm text-gray-700">{text}</p>
    </div>
  );
}
