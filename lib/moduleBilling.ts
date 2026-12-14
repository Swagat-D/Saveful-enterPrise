/**
 * Module billing for businesses (svforb S16, CONTRACT B.8 "S16 details", PF7): an organisation on a plan can opt in
 * to "pay per site" — each site billed for its modules on one invoice at the start of each month. Payments live
 * on the website only; the business app never handles them.
 *
 * Copy here is DRAFT unless marked [api/S16] (taken from the handoff note). Branch on codes, never on messages.
 */
import { ApiError } from "@/lib/api";
import { businessFetch } from "@/lib/businessApi";

/**
 * Saveful Savers (and so S16) is behind `NEXT_PUBLIC_SAVERS_ENABLED`; svforb answers 404 on these routes while its
 * own flag is off. "1" or "true" (both are used in the env files).
 */
export const SAVERS_ENABLED = ["1", "true"].includes(
  String(process.env.NEXT_PUBLIC_SAVERS_ENABLED ?? "").trim().toLowerCase(),
);

export type BillingModel = "PLAN" | "MODULES";

export type ModuleBillingSite = {
  siteId: number;
  name: string;
  billingCode: string | null;
  priceKey: "MFC" | "CONNECT" | "MFC_CONNECT" | null;
  /** null = price not set yet (with `complete: false`), never $0. */
  monthlyFeeMinor: number | null;
  modules: { MFC: boolean; CONNECT: boolean; SAVERS: boolean };
};

/** `POST /billing/modules/switch` answer; the same body for the preview and the switch. */
export type ModuleBillingSwitch = {
  type: "PREVIEW" | "SWITCHED";
  billingModel: BillingModel;
  /** "YYYY-MM-DD": the 1st of next month in the organisation's timezone. */
  startsOn: string;
  nextInvoiceOn: string;
  currency: string;
  currentPlan: { name: string; currency: string; amountMinor: number; interval: "month" | "year" } | null;
  currentMonthlyMinor: number | null;
  newMonthlyMinor: number | null;
  sites: ModuleBillingSite[];
  monthlyFeeMinor: number | null;
  complete: boolean;
};

export function previewModuleBilling() {
  return businessFetch<ModuleBillingSwitch>("/billing/modules/switch", {
    method: "POST",
    auth: true,
    body: JSON.stringify({ confirm: false }),
  });
}

export function confirmModuleBilling() {
  return businessFetch<ModuleBillingSwitch>("/billing/modules/switch", {
    method: "POST",
    auth: true,
    body: JSON.stringify({ confirm: true }),
  });
}

/** Savers errors are `{ code, message, details }`; `ApiError.details` holds that whole body. */
function saversCode(err: ApiError): string | null {
  const code = err.details?.code;
  return typeof code === "string" ? code : null;
}

function saversReason(err: ApiError): string | null {
  const inner = err.details?.details;
  const reason = inner && typeof inner === "object" ? (inner as { reason?: unknown }).reason : null;
  return typeof reason === "string" ? reason : null;
}

/** Plan routes refuse with 409 `{ error: "MODULE_BILLING_ACTIVE" }` once the organisation pays per site. */
export function isModuleBillingActiveError(err: unknown) {
  return err instanceof ApiError && err.code === "MODULE_BILLING_ACTIVE";
}

export function isAlreadyModuleBillingError(err: unknown) {
  return err instanceof ApiError && saversCode(err) === "SAVERS_ALREADY_MODULE_BILLING";
}

/** [api/S16] reasons for 409 SAVERS_MODULE_BILLING_UNAVAILABLE; the last two are DRAFT. */
const REASON_COPY: Record<string, string> = {
  TRIALING: "Available once your free trial ends.",
  PAST_DUE: "Settle your last payment first.",
  NOT_CARD_BILLED: "Your organisation is invoiced by Saveful. Saveful will move you.",
  PRICES_INCOMPLETE: "Saveful needs to set your prices first.",
  CURRENCY_MISMATCH: "Saveful needs to set your prices first.",
  NO_SUBSCRIPTION: "Choose a plan first.",
  NOT_ACTIVE: "Your plan isn't active, so it can't be changed to pay per site.",
};

export const MODULE_BILLING_COPY = {
  /** [DRAFT] */
  title: "Pay per site",
  intro:
    "Instead of one plan, each site is billed for the modules it uses, on one invoice at the start of each month.",
  see: "See pay-per-site price",
  loading: "Working out your price…",
  current: "Now",
  next: "Per site",
  perMonth: "/month",
  site: "Site",
  code: "Billing code",
  modules: "Modules",
  monthly: "Monthly",
  priceNotSet: "Price not set",
  incomplete: "Saveful needs to set a price for every site before you can switch.",
  exTax: "Prices exclude GST, which is added as for plans.",
  switch: "Switch to pay per site",
  switching: "Switching…",
  cancel: "Not now",
  confirm: (startsOn: string) =>
    `Switch to pay per site?\n\nYour plan keeps running until ${startsOn}. From then each site is billed for its modules, and unused plan time is credited on the first invoice.`,
  /** [api/S16] */
  switched: (startsOn: string) =>
    `From ${startsOn} you'll be billed per site. Your plan runs until then; unused plan time is credited.`,
  activeTitle: "You pay per site",
  activeBody:
    "Each site is billed for the modules it uses, on one invoice at the start of each month. To change a site's modules, contact your enterprise admin or Saveful.",
  planLocked: "You're billed per site, so plans can't be changed here.",
  onlySuperAdmin: "Only your organisation's Super Admin can change how you're billed.",
  generic: "We couldn't change how you're billed. Please try again.",
} as const;

/** The message for any failure of the preview or the switch. */
export function moduleBillingErrorMessage(err: unknown): string {
  if (!(err instanceof ApiError)) return MODULE_BILLING_COPY.generic;
  const code = saversCode(err);
  if (code === "SAVERS_MODULE_BILLING_UNAVAILABLE") {
    return REASON_COPY[saversReason(err) ?? ""] ?? MODULE_BILLING_COPY.generic;
  }
  if (code === "SAVERS_VIEW_ONLY" || err.status === 403) return MODULE_BILLING_COPY.onlySuperAdmin;
  if (err.status === 0) return err.message;
  return MODULE_BILLING_COPY.generic;
}

/** "YYYY-MM-DD" → "1 January 2027" (a calendar date: no timezone shift). */
export function formatBillingDay(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return ymd;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Minor units → "$69.00" in the organisation's currency (display only; the API does the maths). */
export function formatMinor(minor: number | null | undefined, currency: string): string {
  if (minor == null) return "—";
  return new Intl.NumberFormat("en-AU", { style: "currency", currency }).format(minor / 100);
}

export const PRICE_KEY_LABEL: Record<NonNullable<ModuleBillingSite["priceKey"]>, string> = {
  MFC: "Make Food Count",
  CONNECT: "Saveful Connect",
  MFC_CONNECT: "Make Food Count + Saveful Connect",
};
