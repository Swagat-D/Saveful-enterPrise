/**
 * Saveful Savers API client for the portal: one typed function per CONTRACT §B (business) and §E (platform admin)
 * route, all through `apiFetch` (bearer token, 401 handling). Nothing here computes money or statuses: screens show
 * what the API returns.
 *
 * - Errors are `ApiError`; branch on `saversErrorCode(err)` (the body's `code`, CONTRACT §I), never on the message.
 * - Money/stock-changing POSTs take an `idempotencyKey`: create one per user action with `createIdempotencyKey()` and
 *   pass the same key again when retrying that action.
 * - Nothing is called while `NEXT_PUBLIC_SAVERS_ENABLED` is off, or in its admin-only preview for anyone but a
 *   platform admin (`SaversDisabledError`).
 * - CSV exports: build the path with the `*ExportPath` helpers and download with `lib/saversCsv.ts`.
 */
import { ApiError, apiFetch } from "@/lib/api";
import { saversCallsAllowed } from "@/lib/saversAccess";
import type {
  ActivateRequest,
  ActivationSitesRequest,
  AdminBusinessRow,
  AdminBusinessSuspendResponse,
  AdminBusinessesQuery,
  AdminFlagReviewRequest,
  AdminFlagRow,
  AdminFlagsQuery,
  AdminIssueProposeRequest,
  AdminIssueResolveRequest,
  AdminIssueRow,
  AdminIssuesQuery,
  AdminListingRemoveRequest,
  AdminListingRemoveResponse,
  AdminListingRow,
  AdminListingsQuery,
  AdminMarket,
  AdminMarketRow,
  AdminModulesSwitchRequest,
  AdminOrderCancelRequest,
  AdminOrderDetail,
  AdminOrderRefundRequest,
  AdminOrderRow,
  AdminOrdersQuery,
  AdminOutboxReplayResponse,
  AdminOverview,
  AdminOverviewQuery,
  AdminReason,
  AdminRecallRequest,
  AdminUpdateModulesRequest,
  AllowLateRequest,
  AllowLateResponse,
  BulkListingRequest,
  BulkListingResponse,
  BusinessPaymentMethod,
  BusinessPaymentMethodSetup,
  CloseListingRequest,
  ClosePreview,
  CloseTodayRequest,
  CloseTodayResponse,
  CollectionsQuery,
  CollectionsView,
  CreateListingRequest,
  CreateProductRequest,
  DonateRequest,
  DonateResponse,
  EstimateRequest,
  EstimateResponse,
  FoodSafetyRequest,
  HandoverRequest,
  HandoverResponse,
  InsightsCustomers,
  InsightsDonations,
  InsightsExportSection,
  InsightsNeedsAttention,
  InsightsOutcomes,
  InsightsOverview,
  InsightsQuery,
  InsightsSites,
  InsightsSitesSort,
  InsightsTypes,
  IssueReplyRequest,
  IssuesQuery,
  ListingRemaining,
  ListingsQuery,
  MarketHistory,
  MarketSettingsRequest,
  MarketSettingsResponse,
  ModuleBillingSwitchRequest,
  ModuleBillingSwitchResponse,
  MonthlyFeePreview,
  NotificationPreferences,
  NotificationPreferencesRequest,
  OrgPrices,
  OrgPricesRequest,
  PageQuery,
  Paginated,
  Pagination,
  PastDueRow,
  PaymentsQuery,
  PayoutLinkRequest,
  PayoutLinkResponse,
  PreparationSummary,
  ProductImportResponse,
  ProductImportStatus,
  ProductKind,
  ProductPhotoRequest,
  ProductPhotoResponse,
  ProductsQuery,
  PublicId,
  PublishRequest,
  RecallRequest,
  RecallResponse,
  RecurringRule,
  RecurringRuleRequest,
  RecurringRulesQuery,
  RelistRequest,
  SalesActivity,
  SalesActivityView,
  SaversActivation,
  SaversErrorCode,
  SaversIssue,
  SaversListing,
  SaversListingRow,
  SaversModules,
  SaversPayments,
  SaversProduct,
  SaversProductRow,
  SaversStatement,
  SaversTaxonomy,
  SiteBillingCodeRequest,
  SiteBillingCodeResponse,
  SiteId,
  SiteSettings,
  SiteSettingsRequest,
  StatementsQuery,
  TopSellers,
  UpdateListingRequest,
  UpdateModulesRequest,
  UpdateProductRequest,
  UpdateRecurringRuleRequest,
  VerifiedOrder,
  VerifyCodeRequest,
} from "@/lib/saversTypes";

/** Thrown before any request while the Savers flag is off, so no Savers endpoint is ever called. */
export class SaversDisabledError extends Error {
  constructor() {
    super("Saveful Savers is not enabled in this build.");
    this.name = "SaversDisabledError";
  }
}

// ─── Errors ────────────────────────────────────────────────────────────────────────────────────────

/** The Savers error `code` (CONTRACT §I) of a failed request, or null. Branch on this, never on the message. */
export function saversErrorCode(err: unknown): SaversErrorCode | string | null {
  if (!(err instanceof ApiError)) return null;
  const code = err.details?.code;
  if (typeof code === "string") return code;
  return err.code ?? null;
}

/** The nested `details` object of a Savers error body (e.g. `{ reason }`, `{ incompleteSteps }`), or null. */
export function saversErrorDetails(err: unknown): Record<string, unknown> | null {
  if (!(err instanceof ApiError)) return null;
  const inner = err.details?.details;
  return inner && typeof inner === "object" && !Array.isArray(inner) ? (inner as Record<string, unknown>) : null;
}

export function isSaversError(err: unknown, code: SaversErrorCode) {
  return saversErrorCode(err) === code;
}

// ─── Request helpers ───────────────────────────────────────────────────────────────────────────────

/** A new Idempotency-Key (uuid v4). Create one per user action; reuse it when retrying that action. */
export function createIdempotencyKey(): string {
  return crypto.randomUUID();
}

type QueryValue = string | number | boolean | undefined | null;

/** `?a=1&b=x` from an object, dropping undefined, null and empty values. */
export function toQueryString(query?: object): string {
  if (!query) return "";
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query as Record<string, QueryValue>)) {
    if (value === undefined || value === null || value === "") continue;
    params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}

function assertEnabled() {
  if (!saversCallsAllowed()) throw new SaversDisabledError();
}

function keyHeader(idempotencyKey?: string): HeadersInit | undefined {
  return idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined;
}

function get<T>(path: string, query?: object) {
  assertEnabled();
  return apiFetch<T>(`${path}${toQueryString(query)}`, { auth: true, cache: "no-store" });
}

function post<T>(path: string, body?: unknown, idempotencyKey?: string) {
  assertEnabled();
  return apiFetch<T>(path, {
    method: "POST",
    auth: true,
    body: JSON.stringify(body ?? {}),
    headers: keyHeader(idempotencyKey),
  });
}

function put<T>(path: string, body: unknown) {
  assertEnabled();
  return apiFetch<T>(path, { method: "PUT", auth: true, body: JSON.stringify(body) });
}

function patch<T>(path: string, body: unknown) {
  assertEnabled();
  return apiFetch<T>(path, { method: "PATCH", auth: true, body: JSON.stringify(body) });
}

async function del(path: string) {
  assertEnabled();
  await apiFetch<unknown>(path, { method: "DELETE", auth: true });
}

const enc = encodeURIComponent;

// ─── B.1 Activation & payout ───────────────────────────────────────────────────────────────────────

export const getActivation = () => get<SaversActivation>("/savers/activation");
export const saveFoodSafety = (body: FoodSafetyRequest) =>
  post<SaversActivation>("/savers/activation/food-safety", body);
export const saveActivationSites = (body: ActivationSitesRequest) =>
  put<SaversActivation>("/savers/activation/sites", body);
export const createPayoutLink = (body: PayoutLinkRequest) =>
  post<PayoutLinkResponse>("/savers/activation/payout-link", body);
export const activate = (body: ActivateRequest) => post<SaversActivation>("/savers/activation/activate", body);

// ─── B.2 Products & taxonomy ───────────────────────────────────────────────────────────────────────

export const listProducts = (query: ProductsQuery = {}) =>
  get<Paginated<SaversProductRow>>("/savers/products", query);
export const getProduct = (id: PublicId, query: { siteId?: SiteId } = {}) =>
  get<SaversProduct>(`/savers/products/${enc(id)}`, query);
export const createProduct = (body: CreateProductRequest) => post<SaversProduct>("/savers/products", body);
export const updateProduct = (id: PublicId, body: UpdateProductRequest) =>
  patch<SaversProduct>(`/savers/products/${enc(id)}`, body);
export const archiveProduct = (id: PublicId) => del(`/savers/products/${enc(id)}`);
export const createProductPhotoUpload = (body: ProductPhotoRequest) =>
  post<ProductPhotoResponse>("/savers/products/photos", body);

/** PB1 CSV import: multipart field `file` (UTF-8, ≤ 2 MB) and optional `siteId` → 202 `{ jobId }`. */
export function importProducts(file: File, options: { siteId?: SiteId; idempotencyKey?: string } = {}) {
  assertEnabled();
  const form = new FormData();
  form.append("file", file);
  if (options.siteId != null) form.append("siteId", String(options.siteId));
  return apiFetch<ProductImportResponse>("/savers/products/import", {
    method: "POST",
    auth: true,
    body: form,
    headers: keyHeader(options.idempotencyKey),
  });
}
/** Poll every 2 s until `status` is COMPLETED or FAILED. */
export const getProductImport = (jobId: PublicId) =>
  get<ProductImportStatus>(`/savers/products/import/${enc(jobId)}`);

export const getTaxonomy = (query: { siteId?: SiteId } = {}) => get<SaversTaxonomy>("/savers/taxonomy", query);

// ─── B.3 Listings, recurring rules, bulk, site settings ────────────────────────────────────────────

export const estimateListing = (body: EstimateRequest) =>
  post<EstimateResponse>("/savers/listings/estimate", body);
export const createListing = (body: CreateListingRequest) => post<SaversListing>("/savers/listings", body);
export const getListing = (id: PublicId) => get<SaversListing>(`/savers/listings/${enc(id)}`);
export const publishListing = (id: PublicId, body: PublishRequest, idempotencyKey: string) =>
  post<SaversListing>(`/savers/listings/${enc(id)}/publish`, body, idempotencyKey);
export const listListings = (query: ListingsQuery = {}) =>
  get<Paginated<SaversListingRow>>("/savers/listings", query);
export const updateListing = (id: PublicId, body: UpdateListingRequest) =>
  patch<SaversListing>(`/savers/listings/${enc(id)}`, body);
export const pauseListing = (id: PublicId) => post<SaversListing>(`/savers/listings/${enc(id)}/pause`);
export const resumeListing = (id: PublicId) => post<SaversListing>(`/savers/listings/${enc(id)}/resume`);
export const withdrawUnsold = (id: PublicId, idempotencyKey: string) =>
  post<SaversListing>(`/savers/listings/${enc(id)}/withdraw-unsold`, undefined, idempotencyKey);
export const duplicateListing = (id: PublicId) => post<SaversListing>(`/savers/listings/${enc(id)}/duplicate`);
export const getListingRemaining = (id: PublicId) =>
  get<ListingRemaining>(`/savers/listings/${enc(id)}/remaining`);
export const relistListing = (id: PublicId, body: RelistRequest, idempotencyKey: string) =>
  post<SaversListing>(`/savers/listings/${enc(id)}/relist`, body, idempotencyKey);
export const donateListing = (id: PublicId, body: DonateRequest, idempotencyKey: string) =>
  post<DonateResponse>(`/savers/listings/${enc(id)}/donate`, body, idempotencyKey);
export const closeListing = (id: PublicId, body: CloseListingRequest, idempotencyKey: string) =>
  post<SaversListing>(`/savers/listings/${enc(id)}/close`, body, idempotencyKey);
export const confirmListing = (id: PublicId, body: PublishRequest, idempotencyKey: string) =>
  post<SaversListing>(`/savers/listings/${enc(id)}/confirm`, body, idempotencyKey);

export const listRecurringRules = (query: RecurringRulesQuery = {}) =>
  get<Paginated<RecurringRule>>("/savers/recurring-rules", query);
export const getRecurringRule = (id: PublicId) => get<RecurringRule>(`/savers/recurring-rules/${enc(id)}`);
export const createRecurringRule = (body: RecurringRuleRequest, idempotencyKey?: string) =>
  post<RecurringRule>("/savers/recurring-rules", body, idempotencyKey);
export const updateRecurringRule = (id: PublicId, body: UpdateRecurringRuleRequest) =>
  patch<RecurringRule>(`/savers/recurring-rules/${enc(id)}`, body);
export const deleteRecurringRule = (id: PublicId) => del(`/savers/recurring-rules/${enc(id)}`);

export const bulkCreateListings = (body: BulkListingRequest, idempotencyKey: string) =>
  post<BulkListingResponse>("/savers/listings/bulk", body, idempotencyKey);

export const getSiteSettings = (siteId: SiteId) => get<SiteSettings>(`/savers/sites/${siteId}/settings`);
export const saveSiteSettings = (siteId: SiteId, body: SiteSettingsRequest) =>
  put<SiteSettings>(`/savers/sites/${siteId}/settings`, body);

// ─── B.4 Store closure ─────────────────────────────────────────────────────────────────────────────

export const getClosePreview = (siteId: SiteId) => get<ClosePreview>(`/savers/sites/${siteId}/close-preview`);
export const closeToday = (siteId: SiteId, body: CloseTodayRequest, idempotencyKey: string) =>
  post<CloseTodayResponse>(`/savers/sites/${siteId}/close-today`, body, idempotencyKey);

// ─── B.5 Collections ───────────────────────────────────────────────────────────────────────────────

export const getCollections = (query: CollectionsQuery) => get<CollectionsView>("/savers/collections", query);
export const getPreparation = (query: CollectionsQuery) =>
  get<PreparationSummary>("/savers/collections/preparation", query);
export const verifyCode = (body: VerifyCodeRequest) => post<VerifiedOrder>("/savers/collections/verify-code", body);
export const handOver = (orderId: PublicId, body: HandoverRequest, idempotencyKey: string) =>
  post<HandoverResponse>(`/savers/orders/${enc(orderId)}/handover`, body, idempotencyKey);
export const allowLate = (orderId: PublicId, body: AllowLateRequest) =>
  post<AllowLateResponse>(`/savers/orders/${enc(orderId)}/allow-late`, body);

// ─── B.6 Issues and recalls ────────────────────────────────────────────────────────────────────────

export const listIssues = (query: IssuesQuery = {}) => get<Paginated<SaversIssue>>("/savers/issues", query);
export const replyToIssue = (id: PublicId, body: IssueReplyRequest) =>
  post<SaversIssue>(`/savers/issues/${enc(id)}/reply`, body);
export const acceptIssueRefund = (id: PublicId, idempotencyKey: string) =>
  post<SaversIssue>(`/savers/issues/${enc(id)}/accept-refund`, undefined, idempotencyKey);
export const createRecall = (body: RecallRequest, idempotencyKey: string) =>
  post<RecallResponse>("/savers/recalls", body, idempotencyKey);

// ─── B.7 Insights & payments (D01–D03) ─────────────────────────────────────────────────────────────

export const getInsightsOverview = (query: InsightsQuery = {}) =>
  get<InsightsOverview>("/savers/insights/overview", query);
export const getSalesActivity = (query: InsightsQuery & { view: SalesActivityView }) =>
  get<SalesActivity>("/savers/insights/sales-activity", query);
export const getInsightsTypes = (query: InsightsQuery = {}) => get<InsightsTypes>("/savers/insights/types", query);
export const getTopSellers = (query: InsightsQuery & { kind?: ProductKind } = {}) =>
  get<TopSellers>("/savers/insights/top-sellers", query);
export const getInsightsCustomers = (query: InsightsQuery = {}) =>
  get<InsightsCustomers>("/savers/insights/customers", query);
export const getPayments = (query: PaymentsQuery = {}) => get<SaversPayments>("/savers/payments", query);
export const getInsightsDonations = (query: InsightsQuery & PageQuery = {}) =>
  get<InsightsDonations>("/savers/insights/donations", query);
export const getInsightsOutcomes = (query: InsightsQuery = {}) =>
  get<InsightsOutcomes>("/savers/insights/outcomes", query);
export const getNeedsAttention = (query: InsightsQuery = {}) =>
  get<InsightsNeedsAttention>("/savers/insights/needs-attention", query);
export const getInsightsSites = (query: InsightsQuery & { sort?: InsightsSitesSort } = {}) =>
  get<InsightsSites>("/savers/insights/sites", query);

/** Paths (with query) for `downloadSaversCsv` (lib/saversCsv.ts). */
export const paymentsExportPath = (query: PaymentsQuery = {}) =>
  `/savers/payments/export.csv${toQueryString(query)}`;
export const insightsExportPath = (section: InsightsExportSection, query: InsightsQuery = {}) =>
  `/savers/insights/${section}/export.csv${toQueryString(query)}`;

// ─── B.8 Modules (D07) and module billing (S16) ────────────────────────────────────────────────────

export const getModules = () => get<SaversModules>("/savers/modules");
export const updateModules = (body: UpdateModulesRequest) => put<SaversModules>("/savers/modules", body);
export const switchToModuleBilling = (body: ModuleBillingSwitchRequest) =>
  post<ModuleBillingSwitchResponse>("/billing/modules/switch", body);

// ─── B.9 Notification preferences ──────────────────────────────────────────────────────────────────

export const getNotificationPreferences = () =>
  get<NotificationPreferences>("/savers/notification-preferences");
export const saveNotificationPreferences = (body: NotificationPreferencesRequest) =>
  put<NotificationPreferences>("/savers/notification-preferences", body);

// ─── B.10 Saved business payment method (backup card) ──────────────────────────────────────────────

export const setupBusinessPaymentMethod = () =>
  post<BusinessPaymentMethodSetup>("/savers/business-payment-method/setup");
export const getBusinessPaymentMethod = () => get<BusinessPaymentMethod>("/savers/business-payment-method");
export const deleteBusinessPaymentMethod = () => del("/savers/business-payment-method");

// ─── B.11 Monthly statements ───────────────────────────────────────────────────────────────────────

export const listStatements = (query: StatementsQuery = {}) =>
  get<Paginated<SaversStatement>>("/savers/statements", query);
export const statementExportPath = (id: PublicId) => `/savers/statements/${enc(id)}/export.csv`;

// ─── §E Platform admin ─────────────────────────────────────────────────────────────────────────────

export const getAdminOverview = (query: AdminOverviewQuery = {}) =>
  get<AdminOverview>("/admin/savers/overview", query);

export const listAdminBusinesses = (query: AdminBusinessesQuery = {}) =>
  get<Paginated<AdminBusinessRow>>("/admin/savers/businesses", query);
export const suspendBusiness = (orgId: number, body: AdminReason) =>
  post<AdminBusinessSuspendResponse>(`/admin/savers/businesses/${orgId}/suspend`, body);
export const unsuspendBusiness = (orgId: number, body: AdminReason) =>
  post<AdminBusinessSuspendResponse>(`/admin/savers/businesses/${orgId}/unsuspend`, body);

export const listAdminListings = (query: AdminListingsQuery = {}) =>
  get<Paginated<AdminListingRow>>("/admin/savers/listings", query);
export const removeAdminListing = (id: PublicId, body: AdminListingRemoveRequest) =>
  post<AdminListingRemoveResponse>(`/admin/savers/listings/${enc(id)}/remove`, body);

export const listAdminOrders = (query: AdminOrdersQuery = {}) =>
  get<Paginated<AdminOrderRow>>("/admin/savers/orders", query);
export const getAdminOrder = (id: PublicId) => get<AdminOrderDetail>(`/admin/savers/orders/${enc(id)}`);
export const cancelAdminOrder = (id: PublicId, body: AdminOrderCancelRequest) =>
  post<AdminOrderDetail>(`/admin/savers/orders/${enc(id)}/cancel`, body);
export const refundAdminOrder = (id: PublicId, body: AdminOrderRefundRequest, idempotencyKey: string) =>
  post<AdminOrderDetail>(`/admin/savers/orders/${enc(id)}/refund`, body, idempotencyKey);
export const replayOutboxEvent = (eventId: string, body: AdminReason) =>
  post<AdminOutboxReplayResponse>(`/admin/savers/outbox/${enc(eventId)}/replay`, body);

export const listAdminIssues = (query: AdminIssuesQuery = {}) =>
  get<Paginated<AdminIssueRow>>("/admin/savers/issues", query);
export const proposeIssueRefund = (id: PublicId, body: AdminIssueProposeRequest) =>
  post<AdminIssueRow>(`/admin/savers/issues/${enc(id)}/propose`, body);
export const resolveIssue = (id: PublicId, body: AdminIssueResolveRequest) =>
  post<AdminIssueRow>(`/admin/savers/issues/${enc(id)}/resolve`, body);

export const listAdminFlags = (query: AdminFlagsQuery = {}) =>
  get<Paginated<AdminFlagRow>>("/admin/savers/flags", query);
export const reviewFlag = (id: number | string, body: AdminFlagReviewRequest) =>
  post<AdminFlagRow>(`/admin/savers/flags/${enc(String(id))}/review`, body);

export const createAdminRecall = (body: AdminRecallRequest, idempotencyKey?: string) =>
  post<RecallResponse>("/admin/savers/recalls", body, idempotencyKey);

/** CONTRACT: `markets → rows[…]` (no pagination promised). */
export const listMarkets = () => get<{ rows: AdminMarketRow[]; pagination?: Pagination }>("/admin/savers/markets");
export const getMarket = (code: string) => get<AdminMarket>(`/admin/savers/markets/${enc(code)}`);
export const saveMarketSettings = (code: string, body: MarketSettingsRequest) =>
  post<MarketSettingsResponse>(`/admin/savers/markets/${enc(code)}/settings`, body);
export const getMarketHistory = (code: string) => get<MarketHistory>(`/admin/savers/markets/${enc(code)}/history`);

export const getOrgModules = (orgId: number) => get<SaversModules>(`/admin/organisations/${orgId}/modules`);
export const updateOrgModules = (orgId: number, body: AdminUpdateModulesRequest) =>
  put<SaversModules>(`/admin/organisations/${orgId}/modules`, body);
export const getOrgPrices = (orgId: number) => get<OrgPrices>(`/admin/organisations/${orgId}/prices`);
export const saveOrgPrices = (orgId: number, body: OrgPricesRequest) =>
  post<OrgPrices>(`/admin/organisations/${orgId}/prices`, body);
export const getMonthlyFeePreview = (orgId: number, query: { asOf?: string } = {}) =>
  get<MonthlyFeePreview>(`/admin/organisations/${orgId}/monthly-fee-preview`, query);

export const setSiteBillingCode = (siteId: SiteId, body: SiteBillingCodeRequest) =>
  put<SiteBillingCodeResponse>(`/admin/sites/${siteId}/billing-code`, body);
export const adminSwitchToModuleBilling = (orgId: number, body: AdminModulesSwitchRequest) =>
  post<ModuleBillingSwitchResponse>(`/admin/organisations/${orgId}/billing/modules-switch`, body);
export const listPastDue = (query: PageQuery = {}) => get<Paginated<PastDueRow>>("/admin/billing/past-due", query);
