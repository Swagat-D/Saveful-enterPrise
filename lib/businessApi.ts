import { API_BASE_URL, ApiError } from "@/lib/api";
import { readAccessToken } from "@/lib/portalSession";
import {
  PLAN_MODULES,
  PLAN_SCOPES,
  PRODUCT_MODULES,
  type AvailablePlan,
  type BillingCycle,
  type BusinessProfile,
  type Entitlements,
  type PlanChangeType,
  type PlanModule,
  type PlanScope,
  type ProductModule,
} from "@/lib/businessTypes";

/** Trial length a backend from before modular billing gave every plan. */
const LEGACY_TRIAL_DAYS = 30;

function textOrNull(value: unknown) {
  return typeof value === "string" && value.trim() ? value : null;
}

/**
 * Fills the modular-billing fields on a plan. An older backend omits them;
 * every plan it sold was Saveful Connect, with a 30-day trial.
 */
function normalisePlan(raw: AvailablePlan): AvailablePlan {
  const contactSalesOnly = Boolean(raw.contactSalesOnly);
  const scope: PlanScope = PLAN_SCOPES.includes(raw.scope)
    ? raw.scope
    : contactSalesOnly
      ? "ENTERPRISE"
      : (raw.maxSites ?? 1) > 1
        ? "MULTI"
        : "SINGLE";
  const trialDays = typeof raw.trialDays === "number" ? raw.trialDays : contactSalesOnly ? 0 : LEGACY_TRIAL_DAYS;
  return {
    ...raw,
    contactSalesOnly,
    module: PLAN_MODULES.includes(raw.module) ? raw.module : "CONNECT",
    scope,
    trialDays,
    // Without the per-plan flag, the org flag decides (applied on the plans page).
    trialAvailable: typeof raw.trialAvailable === "boolean" ? raw.trialAvailable : undefined,
    tagline: textOrNull(raw.tagline),
    closingLine: textOrNull(raw.closingLine),
    badge: textOrNull(raw.badge),
    features: Array.isArray(raw.features) ? raw.features : [],
  };
}

/** Adds modules for an older backend: never billed = all; any entitled plan was Saveful Connect. */
function normaliseEntitlements(raw: Entitlements): Entitlements {
  // An empty body is passed through as-is, like before.
  if (!raw) return raw;
  const modules: ProductModule[] = Array.isArray(raw.modules)
    ? raw.modules.filter((m): m is ProductModule => PRODUCT_MODULES.includes(m))
    : !raw.billingRequired
      ? [...PRODUCT_MODULES]
      : raw.entitled
        ? ["CONNECT"]
        : [];
  return {
    ...raw,
    planModule: PLAN_MODULES.includes(raw.planModule as PlanModule) ? raw.planModule : null,
    planScope: PLAN_SCOPES.includes(raw.planScope as PlanScope) ? raw.planScope : null,
    modules,
  };
}

type FetchOptions = RequestInit & { auth?: boolean; optional?: boolean };

function messageFromBody(body: unknown, fallback: string) {
  if (!body || typeof body !== "object") return fallback;
  const message = (body as { message?: unknown }).message;
  if (Array.isArray(message)) {
    const joined = message.filter((item) => typeof item === "string" && item.trim()).join(". ");
    return joined || fallback;
  }
  if (typeof message === "string" && message.trim()) return message;
  return fallback;
}

export function getBusinessToken() {
  return readAccessToken();
}

let unauthorizedHandler: (() => void) | null = null;

export function onBusinessUnauthorized(handler: () => void) {
  unauthorizedHandler = handler;
}

/** For other clients of the same API (lib/s4bClient): a 401 signs the person out the same way. */
export function notifyBusinessUnauthorized() {
  unauthorizedHandler?.();
}

export async function businessFetch<T>(path: string, options: FetchOptions = {}): Promise<T> {
  const { auth = false, optional = false, headers, ...rest } = options;
  const nextHeaders = new Headers(headers);
  if (rest.body && !(rest.body instanceof FormData) && !nextHeaders.has("Content-Type")) {
    nextHeaders.set("Content-Type", "application/json");
  }
  if (auth) {
    const token = getBusinessToken();
    if (token) nextHeaders.set("Authorization", `Bearer ${token}`);
  }

  const requestInit: RequestInit = { cache: "no-store", ...rest };
  if ([...nextHeaders.keys()].length > 0) {
    requestInit.headers = nextHeaders;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`, requestInit);
  } catch {
    throw new ApiError("Unable to reach Saveful. Check your connection and try again.", 0);
  }

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    if (auth && !optional && response.status === 401) unauthorizedHandler?.();
    const code =
      body && typeof body === "object" && typeof (body as { error?: unknown }).error === "string"
        ? (body as { error: string }).error
        : undefined;
    throw new ApiError(
      messageFromBody(body, `Request failed (${response.status})`),
      response.status,
      code,
      body && typeof body === "object" ? (body as Record<string, unknown>) : undefined,
    );
  }
  if (body && typeof body === "object" && "data" in body && (body as { data: unknown }).data != null) {
    return (body as { data: T }).data;
  }
  return body as T;
}

export type BusinessLoginSiteAccess = {
  siteId?: number;
  siteRole?: string;
  siteName?: string;
  address?: string;
};

export function businessLogin(email: string, password: string) {
  return businessFetch<{
    accessToken: string;
    user: { id: number; firstName: string; lastName: string; email: string; platformRole: string };
    organisation?: { id: number; name: string; type?: string; organizationType?: string };
    role?: { orgRole?: string | null; siteRole?: string | null; enterpriseRole?: string | null };
    siteAccess?: BusinessLoginSiteAccess | null;
  }>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  });
}

export async function checkBusinessEmailRegistered(email: string): Promise<boolean> {
  try {
    await businessLogin(email, "__email_availability_probe__");
    return true;
  } catch (err) {
    const message = (err instanceof Error ? err.message : "").toLowerCase();
    if (message.includes("user not found") || message.includes("no account") || message.includes("no user")) {
      return false;
    }
    if (
      message.includes("invalid credentials") ||
      message.includes("wrong password") ||
      message.includes("verify") ||
      message.includes("not verified") ||
      message.includes("already")
    ) {
      return true;
    }
    return false;
  }
}

export function registerBusiness(body: FormData) {
  return businessFetch<{ message: string }>("/auth/register/business", { method: "POST", body });
}

export function registerFarmerProducer(body: FormData) {
  return businessFetch<{ message: string }>("/auth/register/farmer-producer", { method: "POST", body });
}

export function verifyBusinessEmail(email: string, otp: string) {
  return businessFetch<{
    message: string;
    accessToken: string;
    user: { id: number; firstName: string; lastName: string; email: string };
  }>("/auth/verify-email", {
    method: "POST",
    body: JSON.stringify({ email: email.trim().toLowerCase(), otp }),
  });
}

export function resendBusinessVerification(email: string) {
  return businessFetch<{ message: string }>("/auth/resend-verification", {
    method: "POST",
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });
}

export function getBusinessProfile() {
  return businessFetch<BusinessProfile>("/auth/profile", { auth: true });
}

export async function getAvailablePlans() {
  const payload = await businessFetch<{ billingRequired: boolean; currency?: string; plans: AvailablePlan[] }>(
    "/subscriptions/available",
    { auth: true },
  );
  return { ...payload, plans: (payload?.plans ?? []).map(normalisePlan) };
}

export async function getEntitlements() {
  const payload = await businessFetch<Entitlements>("/subscriptions/me", { auth: true, optional: true });
  return normaliseEntitlements(payload);
}

export function startBillingTrial(planId: number, billingCycle?: BillingCycle) {
  return businessFetch<{ checkoutUrl: string; sessionId: string; trialDays?: number }>(
    "/billing/trial",
    {
      method: "POST",
      auth: true,
      body: JSON.stringify({ planId, billingCycle }),
    },
  );
}

export function startBillingCheckout(planId: number, billingCycle: BillingCycle) {
  return businessFetch<{ checkoutUrl: string; sessionId: string }>("/billing/checkout", {
    method: "POST",
    auth: true,
    body: JSON.stringify({ planId, billingCycle }),
  });
}

export function previewPlanChange(planId: number, billingCycle?: BillingCycle) {
  return businessFetch<{
    direction: "UPGRADE" | "DOWNGRADE";
    /** SWITCH = Make Food Count ↔ Saveful Connect, billed at the period end. */
    changeType?: PlanChangeType;
    /** false when a trial carries over to the new plan (Saveful Connect → Complete). */
    endsTrialEarly?: boolean;
    requiresPaymentMethod?: boolean;
    currency: string;
    amountDueToday: number;
    recurringAmount: number;
    effectiveAt: string;
    nextBillingDate: string | null;
    planDisplayName: string;
    billingCycle: BillingCycle;
  }>("/billing/change-plan/preview", {
    method: "POST",
    auth: true,
    body: JSON.stringify({ planId, billingCycle }),
  });
}

export function changeBusinessPlan(planId: number, billingCycle?: BillingCycle) {
  return businessFetch<{
    type: "UPGRADED" | "SCHEDULED";
    planId: number;
    planDisplayName: string;
    billingCycle: BillingCycle;
    effectiveAt: string;
    nextBillingDate: string | null;
    message: string;
    changeType?: PlanChangeType;
  }>("/billing/change-plan", {
    method: "POST",
    auth: true,
    body: JSON.stringify({ planId, billingCycle }),
  });
}

export function cancelPendingPlanChange() {
  return businessFetch<{ message: string }>("/billing/change-plan/pending", {
    method: "DELETE",
    auth: true,
  });
}

export function cancelBusinessSubscription() {
  return businessFetch<{ message: string; accessUntil?: string | null }>("/billing/cancel", {
    method: "POST",
    auth: true,
  });
}

export function resumeBusinessSubscription() {
  return businessFetch<{ message: string; nextBillingDate?: string | null }>("/billing/resume", {
    method: "POST",
    auth: true,
  });
}

export function openBillingPortal() {
  return businessFetch<{ portalUrl: string }>("/billing/portal", { method: "POST", auth: true });
}

export function submitEnterpriseEnquiry(payload: {
  firstName: string;
  lastName: string;
  businessName: string;
  businessType: string;
  mobile: string;
  locationBand: string;
  contactWindow: string;
  message?: string;
}) {
  return businessFetch<{ message: string }>("/billing/enterprise-enquiry", {
    method: "POST",
    auth: true,
    body: JSON.stringify(payload),
  });
}

export function getBusinessOrganisation() {
  return businessFetch<{
    sites?: Array<{
      id: number;
      siteName: string;
      locationName?: string;
      name?: string;
      address: string;
      postcode?: string | null;
      postCode?: string | null;
      latitude?: number | null;
      longitude?: number | null;
      isActive?: boolean;
      createdAt?: string;
      contactName?: string | null;
      contactEmail?: string | null;
      phoneNumber?: string | null;
      contactMobile?: string | null;
      managers?: Array<{
        userId: number;
        siteRole?: string;
        user?: { firstName?: string; lastName?: string; email?: string; phoneNumber?: string };
      }>;
      staff?: Array<{
        userId: number;
        siteRole?: string;
        user?: { firstName?: string; lastName?: string; email?: string; phoneNumber?: string };
      }>;
    }>;
    organisation?: { id: number; name: string; address?: string | null; logoUrl?: string | null };
    site?: {
      id: number;
      siteName: string;
      address: string;
      postcode?: string | null;
      latitude?: number | null;
      longitude?: number | null;
      isActive?: boolean;
    };
  }>("/sites/organisation", { auth: true });
}

export function createBusinessSite(input: {
  siteName: string;
  address: string;
  postcode: string;
  latitude: number;
  longitude: number;
}) {
  return businessFetch<unknown>("/sites", {
    method: "POST",
    auth: true,
    body: JSON.stringify({
      siteName: String(input.siteName ?? "").trim(),
      address: String(input.address ?? "").trim(),
      postcode: String(input.postcode ?? "").trim(),
      latitude: Number(input.latitude),
      longitude: Number(input.longitude),
    }),
  });
}

export function listBusinessListings(orgId: number) {
  return businessFetch<unknown>(`/food-listings/org/${orgId}?page=1&limit=200&fresh=1`, { auth: true });
}

/**
 * Enterprise site workspace: the organisation listings the server already limits
 * to this person's sites, narrowed to the site chosen in the workspace.
 */
export async function listWorkspaceSiteListings(orgId: number, siteId: number | null | undefined) {
  const payload = await listBusinessListings(orgId);
  const rows = listingRows(payload);
  return siteId == null ? rows : rows.filter((row) => Number(row.siteId ?? row.site?.id) === siteId);
}

function listingRows(payload: unknown): Array<{ siteId?: unknown; site?: { id?: unknown } | null }> {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    for (const key of ["listings", "response", "data"]) {
      const value = record[key];
      if (Array.isArray(value)) return value;
      if (key === "data" && value && typeof value === "object") return listingRows(value);
    }
  }
  return [];
}

export function listBusinessSiteListings() {
  return businessFetch<unknown>("/food-listings/site", { auth: true });
}

export function getBusinessListing(id: number) {
  return businessFetch<unknown>(`/food-listings/${id}`, { auth: true });
}

export function cancelBusinessListing(id: number) {
  return businessFetch<unknown>(`/food-listings/${id}`, { method: "DELETE", auth: true });
}

export type CreateBusinessListingInput = {
  siteId: number;
  listingType: "HUMAN" | "ANIMAL" | "BOTH";
  pickupAddress: string;
  pickupPostcode?: string;
  pickupLat: number;
  pickupLng: number;
  bestBefore: string;
  pickupFromTime?: string;
  pickupByTime?: string;
  foodItems: Array<{ name: string; totalQtyKg: number; unit?: string; category?: string }>;
  needsRefrigeration?: boolean;
  needsAmbient?: boolean;
  needsFreezer?: boolean;
  needsHot?: boolean;
  needsReheating?: boolean;
  isSafeForDonation?: boolean;
  allergens?: string[];
  photos?: File[];
  collectionNotes?: string;
  /** Make Food Count: the record lines this listing carries forward. */
  foodRecord?: { recordId: number; kind: "EDIBLE" | "NON_EDIBLE"; items: { lineId: number; itemIndex: number }[] };
  /** Sent as the Idempotency-Key header: a replayed key returns the first listing instead of a second. */
  idempotencyKey?: string;
};

function listingFoodItems(input: CreateBusinessListingInput) {
  return input.foodItems.map((item) => ({
    name: String(item.name).trim(),
    totalQtyKg: Number(item.totalQtyKg),
    unit: item.unit?.trim() || "kg",
    category: item.category?.trim() || String(item.name).trim(),
  }));
}

export function createBusinessListing(input: CreateBusinessListingInput) {
  const foodItems = listingFoodItems(input);
  const headers: Record<string, string> | undefined = input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : undefined;
  const photos = input.photos?.slice(0, 5) ?? [];
  if (photos.length) {
    const form = new FormData();
    form.append("siteId", String(input.siteId));
    form.append("listingType", input.listingType);
    form.append("pickupAddress", input.pickupAddress);
    if (input.pickupPostcode) form.append("pickupPostcode", input.pickupPostcode);
    form.append("pickupLat", String(input.pickupLat));
    form.append("pickupLng", String(input.pickupLng));
    form.append("bestBefore", input.bestBefore);
    if (input.pickupFromTime) form.append("pickupFromTime", input.pickupFromTime);
    if (input.pickupByTime) form.append("pickupByTime", input.pickupByTime);
    if (typeof input.needsRefrigeration === "boolean") form.append("needsRefrigeration", String(input.needsRefrigeration));
    if (typeof input.needsAmbient === "boolean") form.append("needsAmbient", String(input.needsAmbient));
    if (typeof input.needsFreezer === "boolean") form.append("needsFreezer", String(input.needsFreezer));
    if (typeof input.needsHot === "boolean") form.append("needsHot", String(input.needsHot));
    if (typeof input.needsReheating === "boolean") form.append("needsReheating", String(input.needsReheating));
    if (typeof input.isSafeForDonation === "boolean") form.append("isSafeForDonation", String(input.isSafeForDonation));
    form.append("allergens", JSON.stringify(input.allergens ?? []));
    form.append("photoUrls", JSON.stringify([]));
    form.append("foodItems", JSON.stringify(foodItems));
    if (input.collectionNotes) form.append("collectionNotes", input.collectionNotes);
    if (input.foodRecord) form.append("foodRecord", JSON.stringify(input.foodRecord));
    photos.forEach((file, index) => {
      form.append("photos", file, file.name || `listing-photo-${index + 1}.jpg`);
    });
    return businessFetch<{ id: number }>("/food-listings", { method: "POST", auth: true, body: form, headers });
  }

  return businessFetch<{ id: number }>("/food-listings", {
    method: "POST",
    auth: true,
    headers,
    body: JSON.stringify({
      siteId: Number(input.siteId),
      listingType: input.listingType,
      pickupAddress: input.pickupAddress,
      pickupPostcode: input.pickupPostcode,
      pickupLat: Number(input.pickupLat),
      pickupLng: Number(input.pickupLng),
      bestBefore: input.bestBefore,
      pickupFromTime: input.pickupFromTime,
      pickupByTime: input.pickupByTime,
      needsRefrigeration: Boolean(input.needsRefrigeration),
      needsAmbient: Boolean(input.needsAmbient),
      needsFreezer: Boolean(input.needsFreezer),
      needsHot: Boolean(input.needsHot),
      needsReheating: Boolean(input.needsReheating),
      isSafeForDonation: input.isSafeForDonation ?? true,
      allergens: input.allergens ?? [],
      foodItems,
      ...(input.collectionNotes ? { collectionNotes: input.collectionNotes } : {}),
      ...(input.foodRecord ? { foodRecord: input.foodRecord } : {}),
    }),
  });
}

export function inviteSiteManager(
  siteId: number,
  input: { firstName: string; lastName: string; email: string; password: string; phoneNumber?: string },
) {
  return businessFetch<{ message: string }>(`/sites/${siteId}/assign-manager`, {
    method: "POST",
    auth: true,
    body: JSON.stringify(input),
  });
}

export function addBusinessStaff(
  siteId: number,
  input: { firstName: string; lastName: string; email: string; password: string; phoneNumber?: string },
) {
  return businessFetch<{ message: string }>(`/sites/${siteId}/staff`, {
    method: "POST",
    auth: true,
    body: JSON.stringify(input),
  });
}

export type BusinessSiteStaffRow = {
  userId: number;
  siteRole?: string;
  user?: {
    id?: number;
    firstName?: string;
    lastName?: string;
    email?: string;
    phoneNumber?: string;
  };
};

export function listBusinessSiteStaff(siteId: number) {
  return businessFetch<BusinessSiteStaffRow[] | { staff?: BusinessSiteStaffRow[] }>(
    `/sites/${siteId}/staff`,
    { auth: true },
  );
}

export function updateBusinessProfile(phoneNumber: string) {
  return businessFetch<{ message?: string }>("/auth/profile", {
    method: "PATCH",
    auth: true,
    body: JSON.stringify({ phoneNumber }),
  });
}

export function updateBusinessOrganisation(orgId: number, body: FormData) {
  return businessFetch<{ organisation?: { logoUrl?: string | null } }>(`/organization/${orgId}`, {
    method: "PATCH",
    auth: true,
    body,
  });
}

export function updateBusinessSite(
  siteId: number,
  input: {
    siteName?: string;
    address?: string;
    postcode?: string;
    latitude?: number;
    longitude?: number;
    contactName?: string;
    contactEmail?: string;
    phoneNumber?: string;
  },
) {
  return businessFetch<{ message?: string }>(`/sites/${siteId}`, {
    method: "PATCH",
    auth: true,
    body: JSON.stringify(input),
  });
}

export function deleteBusinessSite(siteId: number) {
  return businessFetch<{ message?: string }>(`/sites/${siteId}`, {
    method: "DELETE",
    auth: true,
  });
}

export function removeSiteAccess(siteId: number, userId: number) {
  return businessFetch<{ message?: string }>(`/sites/${siteId}/access/${userId}`, {
    method: "DELETE",
    auth: true,
  });
}

export function updateBusinessOrganisationCoordinates(
  orgId: number,
  input: { latitude: number; longitude: number },
) {
  return businessFetch<{ message?: string }>(`/organization/ccordinates/${orgId}`, {
    method: "PATCH",
    auth: true,
    body: JSON.stringify(input),
  });
}

export function listSitePeople(siteId: number) {
  return businessFetch<{
    site?: { id: number; siteName: string };
    managers?: Array<{ userId: number; user?: { firstName?: string; lastName?: string; email?: string } }>;
    staff?: Array<{ userId: number; user?: { firstName?: string; lastName?: string; email?: string } }>;
  }>(`/sites/${siteId}/details`, { auth: true });
}

export type ProviderFeedbackPayload = {
  didCollect: boolean;
  rating?: number;
  ratingNote?: string;
};

export function submitProviderFeedback(claimId: number, payload: ProviderFeedbackPayload) {
  return businessFetch<unknown>(`/claims/${claimId}/provider-feedback`, {
    method: "PATCH",
    auth: true,
    body: JSON.stringify(payload),
  });
}
