/**
 * Saveful Savers API types for the portal (docs/savers/CONTRACT.md §A, §B, §E, §I, §J).
 *
 * §B/§I/§J are ported from the Saveful-Business app (`src/services/savers/types.ts`), which was checked against the
 * live API; §E (platform admin) is at the end of this file.
 *
 * Every field here is in CONTRACT.md or in a fixture generated from the live API
 * (docs/savers/contracts/fixtures/business/*.json). Never add a field that is not.
 * Money is integer minor units (`…Minor`) with a `currency`; times are ISO-8601 UTC strings;
 * dates without time are `YYYY-MM-DD`; local times are `HH:mm`.
 */

import type { CommissionTier, FeeTerms } from "@/lib/sellMoreTypes";

// ─── §A conventions ────────────────────────────────────────────────────────────────────────────────

export type IsoDateTime = string;
/** `YYYY-MM-DD` */
export type LocalDate = string;
/** `HH:mm` (site-local) */
export type LocalTime = string;
/** IANA timezone, e.g. `Australia/Melbourne` */
export type TimeZone = string;
/** ISO 4217 code, e.g. `AUD` */
export type CurrencyCode = string;
/** Public id (cuid) of a listing, product, order, issue, rule, statement or job. */
export type PublicId = string;
/** Sites keep their Int ids on business routes. */
export type SiteId = number;

export type Pagination = { page: number; pageSize: number; total: number; totalPages: number };
export type Paginated<Row> = { rows: Row[]; pagination: Pagination };
export type PageQuery = { page?: number; pageSize?: number };

/** `{ name, quantity }` order line as shown to the business (no prices, no consumer details). */
export type OrderLineSummary = { name: string; quantity: number };

// ─── §I error codes ────────────────────────────────────────────────────────────────────────────────

export const SAVERS_ERROR_CODES = [
  "SAVERS_NOT_ACTIVATED",
  "SAVERS_MODULE_OFF",
  "SAVERS_MARKET_NOT_LIVE",
  "SAVERS_PAYOUT_NOT_READY",
  "SAVERS_VIEW_ONLY",
  "SAVERS_FORBIDDEN_SITE",
  "SAVERS_INVALID_PRICE",
  "SAVERS_DISCOUNT_TOO_LOW",
  "SAVERS_INVALID_QUANTITY",
  "SAVERS_INVALID_WINDOW",
  "SAVERS_WINDOW_AFTER_USE_BY",
  "SAVERS_DECLARATION_REQUIRED",
  "SAVERS_QTY_BELOW_COMMITTED",
  "SAVERS_VERSION_CONFLICT",
  "SAVERS_LISTING_NOT_AVAILABLE",
  "SAVERS_INSUFFICIENT_STOCK",
  "SAVERS_PURCHASE_LIMIT",
  "SAVERS_PRICE_CHANGED",
  "SAVERS_TERMS_REQUIRED",
  "SAVERS_INCOMPATIBLE_LINES",
  "SAVERS_DELIVERY_NOT_SUPPORTED",
  "SAVERS_PAYMENT_FAILED",
  "SAVERS_RESERVATION_EXPIRED",
  "SAVERS_IDEMPOTENCY_CONFLICT",
  "SAVERS_NOT_IN_WINDOW",
  "SAVERS_ALREADY_COLLECTED",
  "SAVERS_ORDER_CANCELLED",
  "SAVERS_ORDER_REFUNDED",
  "SAVERS_NO_SHOW_FINAL",
  "SAVERS_NOT_AUTHORISED_COLLECTOR",
  "SAVERS_CODE_INVALID",
  "SAVERS_CODE_WRONG_SITE",
  "SAVERS_CODE_LOCKED",
  "SAVERS_RECEIPT_ACK_NOT_REQUIRED",
  "SAVERS_CANCEL_TOO_LATE",
  "SAVERS_INVITE_INVALID",
  "SAVERS_INVITE_EXPIRED",
  "SAVERS_INVITE_ALREADY_CLAIMED",
  "SAVERS_ISSUE_WINDOW_CLOSED",
  "SAVERS_RATING_NOT_ALLOWED",
  "SAVERS_REASON_REQUIRED",
  "SAVERS_MULTI_SITE_ONLY",
  "SAVERS_REFUND_EXCEEDS_REMAINING",
  "SAVERS_MODULE_BILLING_UNAVAILABLE",
  "SAVERS_ALREADY_MODULE_BILLING",
  "SAVERS_REMAINING_NOT_ELIGIBLE",
  "SAVERS_ISSUE_NOT_ACTIONABLE",
  "SAVERS_ENTERPRISE_ONLY",
  "INTERNAL_AUTH_INVALID",
  "SAVERS_UPSTREAM_UNAVAILABLE",
  "SAVERS_ACCOUNT_INCOMPLETE",
  // sv1 consumer API (CONTRACT §I, synced after V1–V3)
  "SAVERS_IDEMPOTENCY_KEY_REQUIRED",
  "SAVERS_LOCATION_CONSENT_REQUIRED",
  "SAVERS_LOCATION_LIMIT",
  "SAVERS_LOCATION_NOT_FOUND",
  "SAVERS_RATE_LIMITED",
] as const;

export type SaversErrorCode = (typeof SAVERS_ERROR_CODES)[number];

/** Error body: `{ statusCode, code, message, details? }` (§A). */
export type SaversErrorBody = {
  statusCode: number;
  code?: string;
  message?: string | string[];
  details?: Record<string, unknown>;
};

// ─── Shared enums ──────────────────────────────────────────────────────────────────────────────────

export type ProductKind = "BAG" | "ITEM";
export type ProductScope = "ORG" | "SITE";
export type FoodDateType = "USE_BY" | "BEST_BEFORE" | "NOT_APPLICABLE";
/** Taxonomy-driven values (`GET /savers/taxonomy` → foodTypes / storageKinds), e.g. `READY_TO_EAT`, `CHILLED`. */
export type FoodType = string;
export type StorageKind = string;
/** Upper-case taxonomy keys, e.g. `GLUTEN`, `TREE_NUTS`. */
export type AllergenKey = string;
export type DietaryKey = string;
export type CategoryKey = string;
export type DayOfWeek = "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT" | "SUN";
export type ModuleKey = "SAVERS" | "CONNECT" | "MFC" | "SELL_MORE";

// ─── B.1 Activation & payout (B00) ─────────────────────────────────────────────────────────────────

export type ActivationStatus = "NOT_STARTED" | "PENDING_VERIFICATION" | "ACTIVE" | "SUSPENDED";
export type ActivationStepState = "TODO" | "VERIFY" | "DONE";
export type BusinessDetailsMissing = "name" | "address" | "abn";
export type SiteMissing =
  | "geolocation"
  | "timezone"
  | "collectionHours"
  | "collectionInstructions"
  | "state"
  | "market"
  | "saversOff";

export type ActivationMarket = {
  code: string;
  currency: CurrencyCode;
  commissionBps: number;
  donationEnabled: boolean;
  donationShareBps: number;
  donationRecipientName: string | null;
};

export type ActivationSelectedSite = { siteId: SiteId; name: string; missing: SiteMissing[] };

export type SaversActivation = {
  status: ActivationStatus;
  market: ActivationMarket;
  example: { saleMinor: number; businessGetsMinor: number };
  steps: {
    businessDetails: { state: ActivationStepState; missing: BusinessDetailsMissing[] };
    payoutAccount: { state: ActivationStepState; requirementsDue: string[] };
    foodSafety: { state: ActivationStepState; statesRequiringRegistration: string[] };
    sites: { state: ActivationStepState; selected: ActivationSelectedSite[] };
  };
  termsVersion: string;
  acceptedTermsVersion: string | null;
  canActivate: boolean;
};

export type FoodSafetyRequest = {
  foodRegistrations: { state: string; number: string }[];
  insuranceConfirmed: true;
  declarationText: string;
};
export type ActivationSitesRequest = { siteIds: SiteId[] };
export type PayoutLinkTarget = "APP" | "PORTAL";
export type PayoutLinkRequest = { target: PayoutLinkTarget };
export type PayoutLinkResponse = { url: string; expiresAt: IsoDateTime };
/** Query of the deep link `savefulbusiness://savers/activation?result=…` after Stripe onboarding. */
export type StripeReturnResult = "RETURN" | "REFRESH";
export type ActivateRequest = { termsVersion: string; accepted: true };

// ─── B.2 Products & taxonomy (B04A/B04B/B04C) ──────────────────────────────────────────────────────

export type SaversProductRow = {
  id: PublicId;
  kind: ProductKind;
  name: string;
  description: string;
  categoryKey: CategoryKey;
  foodType: FoodType;
  imageUrl: string | null;
  referencePriceMinor: number | null;
  saverPriceMinor: number | null;
  netWeightKg: number | null;
  storage: StorageKind;
  allergens: AllergenKey[];
  mayContainAllergens: boolean;
  typicalContents: string[];
  scope: ProductScope;
  siteId: SiteId | null;
  lastListedAt: IsoDateTime | null;
};

export type ProductStock = {
  siteId: SiteId;
  onHandUnits: number | null;
  listedSavers: number;
  listedSellMore: number;
  offeredConnect: number;
  notListed: number | null;
  onHandKg: number | null;
};

export type SaversProduct = SaversProductRow & {
  dietary: DietaryKey[];
  storageNotes: string | null;
  itemsPerCarton: number | null;
  cartonsPerPallet: number | null;
  sku: string | null;
  gtin: string | null;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
  stock: ProductStock | null;
};

export type ProductsQuery = PageQuery & { kind?: ProductKind; siteId?: SiteId; q?: string };

export type CreateProductRequest = {
  kind: ProductKind;
  scope: ProductScope;
  /** SITE products only. */
  siteId?: SiteId;
  name: string;
  description: string;
  categoryKey: CategoryKey;
  foodType: FoodType;
  storage: StorageKind;
  imageUrl?: string | null;
  /** Bags only. */
  typicalContents?: string[];
  allergens?: AllergenKey[];
  mayContainAllergens?: boolean;
  dietary?: DietaryKey[];
  storageNotes?: string | null;
  netWeightKg?: number | null;
  itemsPerCarton?: number | null;
  cartonsPerPallet?: number | null;
  sku?: string | null;
  gtin?: string | null;
  referencePriceMinor?: number | null;
  saverPriceMinor?: number | null;
};

export type UpdateProductRequest = Partial<Omit<CreateProductRequest, "kind" | "scope" | "siteId">>;

export type ProductPhotoRequest = { contentType: string };
export type ProductPhotoResponse = { uploadUrl: string; url: string };

export type ProductImportResponse = { jobId: PublicId };
export type ProductImportStatus = {
  jobId: PublicId;
  status: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED";
  rowsTotal: number;
  rowsOk: number;
  rowsFailed: number;
  errors: { row: number; field: string | null; code: "REQUIRED" | "INVALID" | SaversErrorCode }[];
  createdAt: IsoDateTime;
  finishedAt: IsoDateTime | null;
};

export type TaxonomyOption = { key: string; label: string };
export type SaversTaxonomy = {
  categories: TaxonomyOption[];
  foodTypes: FoodType[];
  foodDateTypes: FoodDateType[];
  storageKinds: StorageKind[];
  allergens: TaxonomyOption[];
  dietary: TaxonomyOption[];
  standardImages: { categoryKey: CategoryKey; url: string }[];
};

// ─── B.3 Listings (B05–B10, B16) ───────────────────────────────────────────────────────────────────

export type ListingStatus =
  | "DRAFT"
  | "SCHEDULED"
  | "LIVE"
  | "PAUSED"
  | "SOLD_OUT"
  | "ENDED"
  | "WITHDRAWN"
  | "REMOVED";
export type ListingDerivedStatus = ListingStatus | "PARTIALLY_SOLD";
export type ListingPausedReason = "BUSINESS" | "MODULE_OFF" | "ADMIN_SUSPENDED" | "STORE_CLOSED";
export type ListingTab = "ACTIVE" | "SCHEDULED" | "PAUSED" | "SOLD_OUT" | "ENDED" | "DRAFT";
export type ListingWarning = "OUTSIDE_COLLECTION_HOURS";

export type EstimateRequest = {
  siteId: SiteId;
  kind: ProductKind;
  referencePriceMinor: number;
  saverPriceMinor: number;
};
export type EstimateResponse = {
  savingMinor: number;
  savingPct: number;
  estimatedBusinessShareMinor: number;
  commissionBps: number;
  estimatedFeeMinor: number;
};

export type CreateListingRequest = {
  siteId: SiteId;
  productId?: PublicId | null;
  saveAsProduct?: boolean;
  kind: ProductKind;
  name?: string;
  description?: string;
  categoryKey?: CategoryKey;
  foodType?: FoodType;
  imageUrl?: string | null;
  allergens?: AllergenKey[];
  mayContainAllergens?: boolean;
  dietary?: DietaryKey[];
  typicalContents?: string[];
  storage?: StorageKind;
  instructions?: string | null;
  referencePriceMinor?: number;
  saverPriceMinor?: number;
  quantityTotal: number;
  maxPerCustomer?: number | null;
  availableFrom?: IsoDateTime | null;
  collectionStart: IsoDateTime;
  collectionEnd: IsoDateTime;
  foodDateType: FoodDateType;
  /** Site-local `YYYY-MM-DD`; null for NOT_APPLICABLE. */
  foodDate?: LocalDate | null;
  /** Site-local `HH:mm` use-by time; null = the market rule. */
  foodDateTime?: LocalTime | null;
  batchNumber?: string | null;
};

/** Row of `GET /savers/listings` (B09). */
export type SaversListingRow = {
  id: PublicId;
  siteId: SiteId;
  kind: ProductKind;
  name: string;
  imageUrl: string | null;
  categoryKey: CategoryKey;
  referencePriceMinor: number;
  saverPriceMinor: number;
  currency: CurrencyCode;
  quantityTotal: number;
  sold: number;
  reserved: number;
  withdrawn: number;
  remaining: number;
  availableFrom: IsoDateTime;
  collectionStart: IsoDateTime;
  collectionEnd: IsoDateTime;
  status: ListingStatus;
  derivedStatus: ListingDerivedStatus;
  pausedReason: ListingPausedReason | null;
  version: number;
  awaitingConfirmation: boolean;
};

/** Listing response: `GET /savers/listings/:id` and every listing write. */
export type SaversListing = SaversListingRow & {
  productId: PublicId | null;
  recurringRuleId: PublicId | null;
  description: string;
  foodType: FoodType;
  allergens: AllergenKey[];
  mayContainAllergens: boolean;
  dietary: DietaryKey[];
  typicalContents: string[];
  storage: StorageKind;
  instructions: string | null;
  savingMinor: number;
  savingPct: number;
  maxPerCustomer: number | null;
  batchNumber: string | null;
  foodDateType: FoodDateType;
  foodDate: LocalDate | null;
  foodDateTime: LocalTime | null;
  saveAsProduct: boolean;
  publishedAt: IsoDateTime | null;
  endedAt: IsoDateTime | null;
  warnings: ListingWarning[];
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
};

export type ListingsQuery = PageQuery & { siteId?: SiteId; tab?: ListingTab };

export type PublishRequest = { declarationAccepted: boolean; termsVersion: string };

/** Published listings accept only price and quantity (+ version); drafts accept every create field except siteId, productId, kind. */
export type UpdateListingRequest = Partial<Omit<CreateListingRequest, "siteId" | "productId" | "kind">> & {
  version: number;
};

export type ListingRemaining = {
  remaining: number;
  eligibleForRelist: boolean;
  eligibleForDonate: boolean;
  noShowUnits: number;
};

export type RelistRequest = {
  referencePriceMinor: number;
  saverPriceMinor: number;
  quantityTotal: number;
  availableFrom?: IsoDateTime | null;
  collectionStart: IsoDateTime;
  collectionEnd: IsoDateTime;
  foodDateType: FoodDateType;
  foodDate?: LocalDate | null;
  foodDateTime?: LocalTime | null;
  declarationAccepted: boolean;
  termsVersion: string;
  noShowUnitsConfirmed?: boolean;
};

export type DonateRequest = {
  units: number;
  weightKg?: number;
  pickupFrom: IsoDateTime;
  pickupBy: IsoDateTime;
  declarationAccepted: boolean;
  noShowUnitsConfirmed?: boolean;
};
export type DonateResponse = { foodListingId: number };

export type CloseOutcome = "DISCARDED" | "WITHDRAWN_TO_RETAIL" | "OTHER";
export type CloseListingRequest = { outcome: CloseOutcome; note?: string; noShowUnitsConfirmed?: boolean };

// Recurring rules (S14a)
export type RecurringOccurrenceStatus = "PENDING" | "AWAITING_CONFIRMATION" | "PUBLISHED" | "SKIPPED";

export type RecurringRuleRequest = Omit<
  CreateListingRequest,
  "availableFrom" | "collectionStart" | "collectionEnd" | "foodDate" | "batchNumber" | "saveAsProduct"
> & {
  daysOfWeek: DayOfWeek[];
  windowStartLocal: LocalTime;
  windowEndLocal: LocalTime;
  availableFromLocal?: LocalTime | null;
  foodDateOffsetDays?: number;
  autoPublish?: boolean;
  declarationAccepted?: boolean;
  termsVersion?: string;
  active?: boolean;
};

export type UpdateRecurringRuleRequest = Partial<Omit<RecurringRuleRequest, "siteId" | "productId" | "kind">>;

export type RecurringRule = {
  id: PublicId;
  siteId: SiteId;
  siteTimezone: TimeZone;
  productId: PublicId | null;
  kind: ProductKind;
  name: string;
  description: string;
  categoryKey: CategoryKey;
  foodType: FoodType;
  imageUrl: string | null;
  allergens: AllergenKey[];
  mayContainAllergens: boolean;
  dietary: DietaryKey[];
  typicalContents: string[];
  storage: StorageKind;
  instructions: string | null;
  referencePriceMinor: number;
  saverPriceMinor: number;
  quantityTotal: number;
  maxPerCustomer: number | null;
  foodDateType: FoodDateType;
  foodDateOffsetDays: number;
  foodDateTime: LocalTime | null;
  daysOfWeek: DayOfWeek[];
  windowStartLocal: LocalTime;
  windowEndLocal: LocalTime;
  availableFromLocal: LocalTime | null;
  autoPublish: boolean;
  declarationRenewedAt: IsoDateTime | null;
  declarationExpiresAt: IsoDateTime | null;
  autoPublishBlocked: boolean;
  active: boolean;
  nextOccurrence: {
    date: LocalDate;
    collectionStart: IsoDateTime;
    collectionEnd: IsoDateTime;
    generateAt: IsoDateTime;
  } | null;
  lastOccurrence: {
    date: LocalDate;
    status: RecurringOccurrenceStatus;
    /** `NOT_CONFIRMED`, `RULE_DELETED`, `MISSED`, `DECLARATION_EXPIRED` or a `SAVERS_*` code. */
    reason: string | null;
    listingId: PublicId | null;
  } | null;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
};

export type RecurringRulesQuery = PageQuery & { siteId?: SiteId };

// Bulk (S14b)
export type BulkListingItem = {
  productId: PublicId;
  saverPriceMinor: number;
  referencePriceMinor: number;
  quantityTotal: number;
  foodDateType: FoodDateType;
  foodDate?: LocalDate | null;
};
export type BulkListingRequest = {
  siteId: SiteId;
  collectionStart: IsoDateTime;
  collectionEnd: IsoDateTime;
  items: BulkListingItem[];
  declarationAccepted: boolean;
  termsVersion: string;
};
export type BulkListingResponse = {
  created: SaversListing[];
  errors: { index: number; code: SaversErrorCode | "NOT_FOUND" | "INVALID"; message: string }[];
};

// Site defaults (S14b)
export type CollectionHours = { days: DayOfWeek[]; start: LocalTime; end: LocalTime };
export type SiteSettings = {
  siteId: SiteId;
  siteTimezone: TimeZone;
  defaultWindowStartLocal: LocalTime | null;
  defaultWindowEndLocal: LocalTime | null;
  collectionInstructions: string | null;
  collectionHours: CollectionHours | null;
  updatedAt: IsoDateTime | null;
};
export type SiteSettingsRequest = {
  defaultWindowStartLocal?: LocalTime | null;
  defaultWindowEndLocal?: LocalTime | null;
  collectionInstructions?: string | null;
  collectionHours?: CollectionHours | null;
};

// ─── B.4 Store closure (B10.1) ─────────────────────────────────────────────────────────────────────

export type ClosePreview = {
  ordersToRefund: {
    orderId: PublicId;
    reference: string;
    shortRef: string;
    lines: OrderLineSummary[];
    grossMinor: number;
  }[];
  listingsToPause: { id: PublicId; name: string }[];
  feeChargedToBusinessMinorEstimate: number;
};
export type CloseTodayReason = "CLOSING_EARLY" | "RAN_OUT" | "EMERGENCY" | "OTHER";
export type CloseTodayRequest = { reason: CloseTodayReason; note?: string };
export type CloseTodayResponse = { refundedOrders: number; pausedListings: number };

// ─── B.5 Collections (B11–B15) ─────────────────────────────────────────────────────────────────────

export type RedemptionMethod = "CONSUMER_SWIPE" | "RETAILER_CODE";

export type CollectionsQuery = { siteId: SiteId; date?: LocalDate };

export type AwaitingOrder = {
  orderId: PublicId;
  shortRef: string;
  lines: OrderLineSummary[];
  /** CONTRACT shows `PAID`. */
  paymentStatus: string;
  giftOrNominee: boolean;
};

export type CollectionsView = {
  siteTimezone: TimeZone;
  justCollected: {
    orderId: PublicId;
    shortRef: string;
    lines: OrderLineSummary[];
    collectedAt: IsoDateTime;
    method: RedemptionMethod;
  }[];
  awaiting: { windowStart: IsoDateTime; windowEnd: IsoDateTime; orders: AwaitingOrder[] }[];
  afterWindow: {
    inGrace: { orderId: PublicId; shortRef: string; lines: OrderLineSummary[]; graceEndsAt: IsoDateTime }[];
    noShows: { orderId: PublicId; shortRef: string; lines: OrderLineSummary[] }[];
  };
  counts: { awaitingOrders: number; itemsToPrepare: number };
};

export type PreparationSummary = {
  orders: number;
  items: number;
  windows: {
    windowStart: IsoDateTime;
    windowEnd: IsoDateTime;
    items: number;
    products: OrderLineSummary[];
  }[];
};

export type VerifyCodeRequest = { siteId: SiteId; code: string };
export type VerifiedOrder = AwaitingOrder & {
  collectionStart: IsoDateTime;
  collectionEnd: IsoDateTime;
  lateUntil: IsoDateTime | null;
};

export type HandoverRequest = { siteId: SiteId };
export type HandoverResponse = { status: "COLLECTED"; collectedAt: IsoDateTime };

export type AllowLateMinutes = 15 | 30 | 60;
export type AllowLateRequest = { minutes: AllowLateMinutes };
export type AllowLateResponse = { orderId: PublicId; lateUntil: IsoDateTime };

// ─── B.6 Issues (B24) and recalls ──────────────────────────────────────────────────────────────────

export type IssueStatus = "OPEN" | "AWAITING_BUSINESS" | "AWAITING_ADMIN" | "RESOLVED";
/** `status=OPEN` = any unresolved status; omitted = all. */
export type IssueStatusFilter = "OPEN" | "RESOLVED";
export type IssueReason =
  | "NOT_AS_DESCRIBED"
  | "MISSING_ITEMS"
  | "QUALITY_OR_SAFETY"
  | "SHOP_CLOSED_OR_NOT_FOUND"
  | "OTHER";

export type SaversIssue = {
  id: PublicId;
  orderId: PublicId;
  orderShortRef: string;
  siteId: SiteId;
  lines: OrderLineSummary[];
  reason: IssueReason;
  details: string;
  photoUrls: string[];
  reportedAt: IsoDateTime;
  proposedRefundMinor: number | null;
  currency: CurrencyCode;
  status: IssueStatus;
  businessReply: string | null;
  businessRepliedAt: IsoDateTime | null;
  businessAcceptedAt: IsoDateTime | null;
};

export type IssuesQuery = PageQuery & { status?: IssueStatusFilter; siteId?: SiteId };
export type IssueReplyRequest = { message: string };

export type RecallRequest = { batchNumber: string; productId?: PublicId; reason: string; instructions: string };
export type RecallResponse = {
  recallId: PublicId;
  affectedOrders: number;
  removedListings: number;
  cancelledOrders: number;
};

// ─── B.7 Insights & payments (B17–B23, D01–D03) ────────────────────────────────────────────────────

export type InsightsKind = "BAG" | "ITEM" | "ALL";

export type InsightsQuery = {
  siteId?: SiteId | "all";
  from?: LocalDate;
  to?: LocalDate;
  state?: string;
  categoryKey?: CategoryKey;
  kind?: InsightsKind;
  /** Enterprise organisations only (R-RPT-14). */
  groupId?: number;
  clusterId?: number;
  territoryId?: number;
  /** PB1: adds `prior` for the previous equal-length period. */
  prior?: boolean;
};

export type InsightsOverviewFigures = {
  salesMinor: number;
  retailValueSoldMinor: number;
  soldUnits: number;
  listedUnits: number;
  sellThroughPct: number;
  bagsSold: number;
  itemsSold: number;
  topSellers: string[];
  uniqueBuyers: number;
  repeatPct: number;
  netEarningsMinor: number;
  donatedKg: number;
  /** SG1: orders whose outcome is in the period. An older server leaves these three out. */
  collectedPct?: number;
  noShowOrders?: number;
  cancelledOrders?: number;
};
export type InsightsOverview = InsightsOverviewFigures & { prior?: InsightsOverviewFigures };

export type SalesActivityView = "DAY" | "WINDOW";
export type SalesActivityRow = { key: string; listed: number; sold: number; soldPct: number };
export type SalesActivity = {
  listed: number;
  sold: number;
  soldPct: number;
  rows: SalesActivityRow[];
  best: { key: string; soldPct: number } | null;
};

export type InsightsTypeFigures = {
  listed: number;
  sold: number;
  soldPct: number;
  salesMinor: number;
  retailValueSoldMinor: number;
};
export type InsightsTypes = { bags: InsightsTypeFigures; items: InsightsTypeFigures };

/** D01 sales by week (SG1): every week of the period, oldest first; `week` is its Monday. */
export type InsightsWeeks = { rows: { week: LocalDate; salesMinor: number; sold: number; listed: number }[] };
/** D01 sell-through by category (SG1), best first. */
export type InsightsCategories = {
  rows: { categoryKey: CategoryKey; listed: number; sold: number; soldPct: number; salesMinor: number }[];
};

/** `kind` on each row comes with SG1, as does asking for `kind=ALL`. */
export type TopSellers = {
  rows: { rank: number; name: string; kind?: ProductKind; sold: number; salesMinor: number; soldPct: number }[];
};

export type InsightsCustomerFigures = {
  uniqueBuyers: number;
  repeatPct: number;
  firstTime: { count: number; pct: number };
  repeat: { count: number; pct: number };
  avgPurchasesPerBuyer: number;
  avgSpendPerBuyerMinor: number;
};
export type InsightsCustomers = InsightsCustomerFigures & { prior?: InsightsCustomerFigures };

export type PaymentStatus =
  | "PROCESSING"
  | "PAID"
  | "REFUNDED"
  | "PARTIALLY_REFUNDED"
  | "FAILED"
  | "ADJUSTED";

export type PaymentsTotals = {
  grossMinor: number;
  feesMinor: number;
  commissionMinor: number;
  refundsMinor: number;
  netMinor: number;
};

export type PaymentRow = {
  orderId: PublicId;
  shortRef: string;
  reference: string;
  siteName: string;
  /** SG1: the site's own time zone. */
  siteTimezone?: TimeZone | null;
  date: IsoDateTime;
  lines: OrderLineSummary[];
  grossMinor: number;
  feeMinor: number;
  commissionMinor: number;
  /** SG1: the rate stored on this order. */
  commissionBps?: number | null;
  adjustmentsMinor: number;
  netMinor: number;
  status: PaymentStatus;
  payoutRef: string | null;
};

export type SaversPayments = {
  netEarningsMinor: number;
  totals: PaymentsTotals;
  donatedBySavefulMinor: number;
  donationRecipientName: string | null;
  rows: PaymentRow[];
  pagination: Pagination;
  prior?: { netEarningsMinor: number; totals: PaymentsTotals; donatedBySavefulMinor: number };
};
export type PaymentsQuery = InsightsQuery & PageQuery & { status?: PaymentStatus };

export type InsightsDonations = {
  totalKg: number;
  completedCount: number;
  rows: {
    recipientName: string;
    /** The Savers listing's taxonomy `categoryKey` (show its label). */
    foodType: CategoryKey;
    units: number;
    weightKg: number;
    collectedAt: IsoDateTime;
  }[];
  pagination: Pagination;
  prior?: { totalKg: number; completedCount: number };
};

export type InsightsOutcomeFigures = {
  soldToCustomersKg: number;
  soldToBusinessesKg: number;
  donatedKg: number;
  mfcRecordedKg: number;
};
export type InsightsOutcomes = InsightsOutcomeFigures & { prior?: InsightsOutcomeFigures };

export type InsightsNeedsAttention = {
  awaitingCollectionNow: number;
  listingsEndingWithStock: number;
  leftoverNotDonated: number;
  failedPayouts: number;
  issuesToReply: number;
};

export type InsightsSitesSort = "SALES" | "SELL_THROUGH" | "FOOD_SAVED";
export type InsightsSiteRow = {
  siteId: SiteId;
  siteName: string;
  state: string | null;
  groupName: string | null;
  clusterName: string | null;
  territoryName: string | null;
  salesMinor: number;
  unitsSold: number;
  sellThroughPct: number;
  collectedPct: number;
  foodSavedKg: number;
  donatedKg: number;
  netEarningsMinor: number;
};
export type InsightsSitesFigures = {
  rows: InsightsSiteRow[];
  summary: {
    sitesSold: number;
    sitesDonated: number;
    topSite: { name: string; salesMinor: number } | null;
    lowestSellThroughSite: { name: string; sellThroughPct: number } | null;
    /** SG1: all shown sites together. */
    collectedPct?: number;
  };
};
export type InsightsSites = InsightsSitesFigures & { prior?: InsightsSitesFigures };

/** Sections with `GET /savers/insights/:section/export.csv` (PB1). */
export type InsightsExportSection =
  | "overview"
  | "outcomes"
  | "customers"
  | "sites"
  | "donations"
  | "listings";

// ─── B.8 Modules (D07, enterprise admin) and module billing (S16) ──────────────────────────────────

export type BillingModel = "PLAN" | "MODULES";
export type ModulePriceKey = "MFC" | "CONNECT" | "MFC_CONNECT";
export type SiteModuleSwitches = { MFC: boolean; CONNECT: boolean; SAVERS: boolean };

export type ModulesSite = {
  siteId: SiteId;
  name: string;
  billingCode: string | null;
  modules: SiteModuleSwitches;
  priceKey: ModulePriceKey | null;
  monthlyFeeMinor: number | null;
  /** Scheduled switch-offs under MODULES billing. */
  offFrom?: Partial<Record<"MFC" | "CONNECT", IsoDateTime>>;
};

/** SG1: the organisation's Savers commission beside the market's own; `agreed` = it has a rate of its own. */
export type SaversCommission = { rateBps: number; marketRateBps: number; agreed: boolean };
/** SG1: sites with the same modules and price, multiplied by the API ("5 sites × $129 = $645"). */
export type ModuleFeeLine = { priceKey: ModulePriceKey; sites: number; amountMinor: number; totalMinor: number };

export type SaversModules = {
  billingModel: BillingModel;
  scope: "SINGLE" | "MULTI" | "ENTERPRISE";
  currency: CurrencyCode;
  timezone: TimeZone;
  org: Record<ModuleKey, boolean>;
  sites: ModulesSite[];
  /** `terms`, `termsActive` and `startsOn` come with Sell More (sell-more/CONTRACT B.11); null while it has no terms. */
  sellMore: {
    enabled: boolean;
    monthlyFeeMinor: number | null;
    terms?: FeeTerms | null;
    /** False until the market's launch rate is switched on. */
    termsActive?: boolean;
    /** Local date the first monthly fee can start. */
    startsOn?: LocalDate | null;
  };
  prices: Record<ModulePriceKey | "SELL_MORE", number | null>;
  monthlyFeeMinor: number | null;
  /** SG1: the sites' part of `monthlyFeeMinor`, without Sell More. */
  sitesTotalMinor?: number | null;
  feeLines?: ModuleFeeLine[];
  /** SG1: the rate from the 1st of next month, like the prices here. Null without a market. */
  saversCommission?: SaversCommission | null;
  monthlyFeeFrom: LocalDate;
  complete: boolean;
  /** Under MODULES, after a paid module was switched on. */
  chargedNowMinor?: number;
};

export type UpdateModulesRequest = {
  org?: Partial<Record<ModuleKey, boolean>>;
  sites?: { siteId: SiteId; module: ModuleKey; enabled: boolean }[];
};

export type ModuleBillingSwitchRequest = { confirm: boolean };
export type ModuleBillingSwitchResponse = {
  type: "PREVIEW" | "SWITCHED";
  billingModel: BillingModel;
  startsOn: LocalDate;
  nextInvoiceOn: LocalDate;
  currency: CurrencyCode;
  currentPlan: { name: string; currency: CurrencyCode; amountMinor: number; interval: "month" | "year" };
  currentMonthlyMinor: number;
  newMonthlyMinor: number;
  sites: {
    siteId: SiteId;
    name: string;
    billingCode: string | null;
    priceKey: ModulePriceKey | null;
    monthlyFeeMinor: number | null;
    modules: SiteModuleSwitches;
  }[];
  monthlyFeeMinor: number | null;
  complete: boolean;
};

// ─── B.9 Notification preferences ──────────────────────────────────────────────────────────────────

export const SAVERS_NOTIFICATION_TYPES = [
  "SAVERS_NEW_ORDER",
  "SAVERS_ORDER_CANCELLED",
  "SAVERS_WINDOW_STARTING",
  "SAVERS_NO_SHOW",
  "SAVERS_ISSUE_RAISED",
  "SAVERS_PAYOUT_FAILED",
  "SAVERS_LISTING_EXPIRING",
  "SAVERS_VERIFICATION_CHANGED",
  "SAVERS_RECURRING_CONFIRM",
] as const;
export type SaversNotificationType = (typeof SAVERS_NOTIFICATION_TYPES)[number];
export type NotificationChannel = "PUSH" | "EMAIL" | "BOTH" | "OFF";
/** Sell More types share the route (svforb api/SM10.md). The server names them; `locked` ones are always sent. */
export type ExtraNotificationPreference = { type: string; label: string; locked: boolean; channel: NotificationChannel };
/** `sellMore` is only there for people who sell or buy. */
export type NotificationPreferences = {
  types: Record<SaversNotificationType, NotificationChannel>;
  sellMore?: ExtraNotificationPreference[];
};
/** Savers and Sell More types; the ones left out keep their setting. */
export type NotificationPreferencesRequest = { types: Record<string, NotificationChannel> };

// ─── B.10 Saved business payment method ────────────────────────────────────────────────────────────

export type BusinessPaymentMethodSetup = { clientSecret: string };
/** `null` when nothing is saved; expiry is `null` for direct debit (`au_becs_debit`). */
export type BusinessPaymentMethod = {
  brand: string;
  last4: string;
  expMonth: number | null;
  expYear: number | null;
} | null;

// ─── B.11 Monthly statements ───────────────────────────────────────────────────────────────────────

export type SaversStatement = {
  id: PublicId;
  /** `YYYY-MM` */
  period: string;
  currency: CurrencyCode;
  grossMinor: number;
  feesMinor: number;
  commissionMinor: number;
  refundsMinor: number;
  netMinor: number;
  donatedBySavefulMinor: number;
};
export type StatementsQuery = PageQuery & { from?: string; to?: string };

// ─── §J Socket (`/savers` namespace) ───────────────────────────────────────────────────────────────

export type SocketCancelledBy = "CONSUMER" | "BUSINESS" | "ADMIN";

export type SaversSocketEvents = {
  "order.created": { siteId: SiteId; orderId: PublicId; shortRef: string };
  "order.collected": {
    siteId: SiteId;
    orderId: PublicId;
    shortRef: string;
    lines: OrderLineSummary[];
    collectedAt: IsoDateTime;
    method: RedemptionMethod;
  };
  "order.no_show": { siteId: SiteId; orderId: PublicId; shortRef: string; lines: OrderLineSummary[] };
  "order.cancelled": { siteId: SiteId; orderId: PublicId; shortRef: string; by: SocketCancelledBy };
  "listing.updated": {
    siteId: SiteId;
    listingId: PublicId;
    sold: number;
    reserved: number;
    remaining: number;
    status: ListingStatus;
  };
};
export type SaversSocketEventName = keyof SaversSocketEvents;

export type SubscribeAck = { ok: true } | { ok: false; code: "SAVERS_FORBIDDEN_SITE" };

// ─── §E Platform admin (`/admin/savers/*`, `/admin/organisations/*`, `/admin/sites/*`, `/admin/billing/*`) ──────
// PLATFORM_ADMIN only; 404 while svforb SAVERS_ENABLED is off. Every write needs `reason` (3–500 characters; flag
// reviews take `note`), else 400 `SAVERS_REASON_REQUIRED`. Fixtures: docs/savers/contracts/fixtures/admin/*.json.
// Where CONTRACT does not list every enum value (order/refund/payout/issue states, market status), the field is a
// plain `string`: show it as returned.

export type AdminReason = { reason: string };

export type AdminOverviewQuery = { from?: LocalDate; to?: LocalDate; market?: string };
export type AdminOverviewCurrency = {
  currency: CurrencyCode;
  salesMinor: number;
  soldUnits: number;
  listedUnits: number;
  sellThroughPct: number;
  uniqueBuyers: number;
  orders: number;
  grossMinor: number;
  refundsMinor: number;
  feesMinor: number;
  commissionMinor: number;
  businessNetMinor: number;
  donatedBySavefulMinor: number;
  savefulNetMinor: number;
};
export type AdminOverview = {
  period: { from: LocalDate; to: LocalDate };
  timezone: TimeZone;
  currencies: AdminOverviewCurrency[];
  activity: { businesses: number; sites: number; listings: number; unitsListed: number };
  food: { soldToCustomersKg: number; donatedKg: number; mfcRecordedKg: number };
  attention: {
    issuesForSaveful: number;
    openFlags: number;
    failedPayouts: number;
    deadOutboxEvents: number;
    suspendedBusinesses: number;
  };
};

export type AdminBusinessesQuery = PageQuery & { status?: string; q?: string };
export type AdminBusinessRow = {
  orgId: number;
  name: string;
  /** Activation status; `SUSPENDED` when suspended by Saveful. */
  status: ActivationStatus;
  activatedAt: IsoDateTime | null;
  suspendedAt: IsoDateTime | null;
  suspendedReason: string | null;
  sites: number;
  liveListings: number;
};
export type AdminBusinessSuspendResponse = AdminBusinessRow & { listingsChanged: number };

export type AdminListingsQuery = PageQuery & { q?: string; status?: ListingStatus; orgId?: number };
export type AdminListingRow = {
  id: PublicId;
  name: string;
  kind: ProductKind;
  status: ListingStatus;
  pausedReason: ListingPausedReason | null;
  organisationId: number;
  organisationName: string;
  siteId: SiteId;
  siteName: string;
  collectionStart: IsoDateTime;
  collectionEnd: IsoDateTime;
  quantityTotal: number;
  quantitySold: number;
  remaining: number;
  saverPriceMinor: number;
  currency: CurrencyCode;
  createdAt: IsoDateTime;
};
export type AdminListingRemoveRequest = AdminReason & { businessCaused?: boolean };
export type AdminListingRemoveResponse = { listing: AdminListingRow; cancelledOrders: number };

export type AdminOrdersQuery = PageQuery & { q?: string };
export type AdminOrderRow = {
  orderId: PublicId;
  reference: string;
  shortRef: string;
  status: string;
  organisationId: number;
  organisationName: string;
  siteId: SiteId;
  siteName: string;
  currency: CurrencyCode;
  grossMinor: number;
  refundedMinor: number;
  refundState: string;
  payoutState: string;
  issueState: string;
  fulfilmentType: string;
  collectionStart: IsoDateTime;
  collectionEnd: IsoDateTime;
  createdAt: IsoDateTime;
};
export type AdminOrderLine = {
  name: string;
  kind: ProductKind;
  quantity: number;
  unitPriceMinor: number;
  referencePriceMinor: number | null;
};
export type AdminOrderRefund = {
  id: number;
  amountMinor: number;
  status: string;
  reason: string;
  businessCaused: boolean;
  createdAt: IsoDateTime;
};
export type AdminTimelineEvent = {
  type: string;
  actorType: string;
  at: IsoDateTime;
  /** Personal keys are removed by svforb. */
  data: Record<string, unknown> | null;
};
export type OutboxStatus = "PENDING" | "FAILED" | "DELIVERED" | "DEAD";
export type AdminOutboxItem = {
  /** eventId (uuid). */
  id: string;
  type: string;
  /** FAILED = being retried; DEAD = can be replayed. */
  status: OutboxStatus;
  attempts: number;
  lastError: string | null;
};
export type AdminOrderDetail = AdminOrderRow & {
  cancelledAt: IsoDateTime | null;
  collectedAt: IsoDateTime | null;
  noShowAt: IsoDateTime | null;
  lines: AdminOrderLine[];
  refunds: AdminOrderRefund[];
  timeline: AdminTimelineEvent[];
  outbox: AdminOutboxItem[];
};
export type AdminOrderCancelRequest = AdminReason & { businessCaused?: boolean };
export type AdminOrderRefundRequest = AdminReason & { amountMinor: number; businessCaused: boolean };

export type AdminIssuesQuery = PageQuery & { status?: IssueStatus };
export type AdminIssueRow = {
  id: PublicId;
  orderId: PublicId;
  orderReference: string;
  organisationId: number;
  organisationName: string;
  siteId: SiteId;
  siteName: string;
  reason: IssueReason;
  details: string | null;
  photoUrls: string[];
  status: IssueStatus;
  currency: CurrencyCode;
  refundableMinor: number;
  proposedRefundMinor: number | null;
  proposedAt: IsoDateTime | null;
  businessReply: string | null;
  businessRepliedAt: IsoDateTime | null;
  businessAcceptedAt: IsoDateTime | null;
  resolution: "REFUND" | "NO_REFUND" | null;
  refundMinor: number | null;
  businessCaused: boolean | null;
  resolvedAt: IsoDateTime | null;
  reportedAt: IsoDateTime;
};
export type AdminIssueProposeRequest = AdminReason & { refundMinor: number };
export type AdminIssueResolveRequest = AdminReason & {
  resolution: "REFUND" | "NO_REFUND";
  /** REFUND only. */
  refundMinor?: number;
  businessCaused: boolean;
};

export type AdminFlagStatus = "OPEN" | "REVIEWED";
export type AdminFlagsQuery = PageQuery & { status?: AdminFlagStatus };
export type AdminFlagRow = {
  id: number | string;
  /** null once the consumer is anonymised. Never any other consumer detail. */
  consumerRef: string | null;
  reason: string;
  count: number;
  status: AdminFlagStatus;
  note: string | null;
  reviewedAt: IsoDateTime | null;
  createdAt: IsoDateTime;
};
export type AdminFlagReviewRequest = { note: string };

export type AdminRecallRequest = AdminReason & {
  organisationId: number;
  batchNumber: string;
  productId?: PublicId;
  instructions: string;
};

export type AdminOutboxReplayResponse = AdminOutboxItem;

/** D05 / market settings: one version of every setting (`market.json` fixture). */
export type MarketSettings = {
  commissionBps: number;
  donationEnabled: boolean;
  donationShareBps: number;
  donationRecipientName: string | null;
  estimatedFeeBps: number;
  estimatedFeeFixedMinor: number;
  cancellationCutoffMinutes: number;
  noShowGraceMinutes: number;
  reservationTtlSeconds: number;
  issueReportWindowHours: number;
  purchaseLimitsEnabled: boolean;
  defaultMaxPerCustomer: number | null;
  minBagDiscountBps: number | null;
  minItemDiscountBps: number | null;
  minOrderTotalMinor: number | null;
  noShowFlagThreshold: number;
  issueFlagThreshold: number;
  flagWindowDays: number;
  allergenLabels: TaxonomyOption[];
  dateRules: Record<string, unknown>;
};
export type MarketSettingVersion = MarketSettings & {
  versionId: number;
  effectiveFrom: IsoDateTime;
  reason?: string | null;
  createdAt?: IsoDateTime;
};
/** The $10 example (`preview`); AU launch: 48 / 762 / 190 / 19. */
export type MarketPreview = {
  grossMinor: number;
  estimatedFeeMinor: number;
  businessMinor: number;
  savefulMinor: number;
  donationMinor: number;
};
export type AdminMarketRow = {
  code: string;
  name: string;
  currency: CurrencyCode;
  timezone: TimeZone;
  status: string;
  currentVersionId: number | null;
  currentEffectiveFrom: IsoDateTime | null;
  scheduledChanges: number;
};
export type AdminMarket = {
  code: string;
  name: string;
  currency: CurrencyCode;
  taxName: string;
  taxRateBps: number;
  timezone: TimeZone;
  status: string;
  /** Null while the market has no settings version yet (list row `currentVersionId: null`). */
  current: MarketSettingVersion | null;
  scheduled: MarketSettingVersion[];
  /** Null while `current` is null. */
  preview: MarketPreview | null;
};
/** Omitted settings keep the value in effect then; `effectiveFrom` = local date ≥ tomorrow in the market timezone. */
export type MarketSettingsRequest = Partial<MarketSettings> &
  AdminReason & { effectiveFrom: LocalDate; status?: string };
/** SG1 (D05 "Add market"): two capital letters, three capital letters, an IANA time zone. It starts in `DRAFT`. */
export type AddSaversMarketRequest = AdminReason & {
  code: string;
  name: string;
  currency: CurrencyCode;
  taxName: string;
  taxRateBps: number;
  timezone: TimeZone;
};
export type MarketSettingsResponse = { version: MarketSettingVersion; status: string; preview: MarketPreview };
export type MarketHistoryRow = {
  versionId: number;
  effectiveFrom: IsoDateTime;
  changedAt: IsoDateTime;
  changedBy: { userId: number; name: string } | null;
  reason: string | null;
  changes: Record<string, { from: unknown; to: unknown }>;
};
export type MarketHistory = { code: string; rows: MarketHistoryRow[] };

// D06 org modules & prices (PB3) and S16 admin billing.
export type AdminUpdateModulesRequest = UpdateModulesRequest & AdminReason;

export type PriceKey = ModulePriceKey | "SELL_MORE";
export type SellMoreAgreement = {
  monthlyFeeMinor: number;
  creditAgainstCommission: boolean;
  commissionBps: number;
  onboardingFeeMinor: number;
  /** Tiered commission; replaces `commissionBps` when sent (sell-more/CONTRACT B.11). */
  tiers?: CommissionTier[];
};
export type OrgPriceItem = {
  priceKey: PriceKey;
  siteId: SiteId | null;
  amountMinor: number;
  currency: CurrencyCode;
  effectiveFrom: LocalDate | IsoDateTime;
  reason: string | null;
};
export type OrgPrices = {
  scope: SaversModules["scope"];
  /** SG1: the rate in effect now. Null without a market. */
  saversCommission?: SaversCommission | null;
  timezone: TimeZone;
  defaults: Partial<Record<PriceKey, number | null>>;
  current: {
    items: OrgPriceItem[];
    saversCommissionBps: { rateBps: number; effectiveFrom: LocalDate | IsoDateTime; reason: string | null } | null;
    sellMoreAgreement: (SellMoreAgreement & { effectiveFrom: LocalDate | IsoDateTime; reason: string | null }) | null;
  };
  scheduled: {
    items: OrgPriceItem[];
    saversCommissionBps: { rateBps: number; effectiveFrom: LocalDate | IsoDateTime; reason: string | null }[];
    sellMoreAgreements: (SellMoreAgreement & { effectiveFrom: LocalDate | IsoDateTime; reason: string | null })[];
  };
};
/** Append-only; `effectiveFrom` must be the 1st of a future month. Leave `siteId` out for the org price. */
export type OrgPricesRequest = AdminReason & {
  items?: { priceKey: PriceKey; siteId?: SiteId; amountMinor: number }[];
  saversCommissionBpsOverride?: number;
  sellMoreAgreement?: SellMoreAgreement;
  effectiveFrom: LocalDate;
};
export type MonthlyFeeLines = {
  pricesAsOf: LocalDate | IsoDateTime;
  sites: ModulesSite[];
  sellMore: SaversModules["sellMore"];
  /** SG1 */
  feeLines?: ModuleFeeLine[];
  sitesTotalMinor?: number | null;
  totalMinor: number | null;
  complete: boolean;
};
export type MonthlyFeePreview = {
  scope: SaversModules["scope"];
  currency: CurrencyCode;
  timezone: TimeZone;
  asOf: LocalDate | IsoDateTime;
  monthlyFeeFrom: LocalDate;
  current: MonthlyFeeLines;
  next: MonthlyFeeLines;
  changeMinor: number | null;
  /** Sell More terms on the admin preview (sell-more/CONTRACT B.11). */
  sellMore?: Omit<SaversModules["sellMore"], "monthlyFeeMinor">;
};

export type SiteBillingCodeRequest = AdminReason & { billingCode: string | null };
export type SiteBillingCodeResponse = { siteId: SiteId; organisationId: number; billingCode: string | null };
export type AdminModulesSwitchRequest = AdminReason & { confirm?: boolean };
export type PastDueRow = {
  orgId: number;
  orgName: string;
  amountMinor: number;
  currency: CurrencyCode;
  since: IsoDateTime;
  attempts: number;
  billingModel: BillingModel;
  plan: string | null;
  stripeInvoiceId: string | null;
};
