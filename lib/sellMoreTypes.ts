/**
 * Sell More API types: docs/savers/sell-more/CONTRACT.md §B (business), §C (admin) and §D (error codes). Field names
 * are the contract's. Where the contract names a list but not its row fields, the fields here are optional and marked
 * "not in the contract": screens show them when the server sends them and leave them out when it doesn't.
 */
import type { IsoDateTime, Paginated, PublicId, SiteId } from "@/lib/saversTypes";

export type { IsoDateTime, Paginated, Pagination, PublicId, SiteId } from "@/lib/saversTypes";

/** `YYYY-MM-DD`. */
export type LocalDate = string;

// ─── Errors (§D) ───────────────────────────────────────────────────────────────────────────────────

export const SELL_MORE_ERROR_CODES = [
  "SELL_MORE_INVALID_QUANTITY",
  "SELL_MORE_INVALID_PRICE",
  "SELL_MORE_INVALID_DATES",
  "SELL_MORE_BELOW_MINIMUM",
  "SELL_MORE_PACKAGING_REQUIRED",
  "SELL_MORE_DECLARATION_REQUIRED",
  "SELL_MORE_RESALE_LIMIT_REQUIRED",
  "SELL_MORE_REASON_REQUIRED",
  "SELL_MORE_CONTACT_IN_TEXT",
  "SELL_MORE_FILE_NOT_ALLOWED",
  "SELL_MORE_IDEMPOTENCY_KEY_REQUIRED",
  "SELL_MORE_NOT_APPROVED",
  "SELL_MORE_SUSPENDED",
  "SELL_MORE_MODULE_OFF",
  "SELL_MORE_VIEW_ONLY",
  "SELL_MORE_NO_PERMISSION",
  "SELL_MORE_TERMS_REQUIRED",
  "SELL_MORE_CARD_REQUIRED",
  "SELL_MORE_FEES_OVERDUE",
  "SELL_MORE_MARKET_NOT_LIVE",
  "SELL_MORE_NOT_FOUND",
  "SELL_MORE_VERSION_CONFLICT",
  "SELL_MORE_IDEMPOTENCY_CONFLICT",
  "SELL_MORE_INSUFFICIENT_STOCK",
  "SELL_MORE_PRICE_CHANGED",
  "SELL_MORE_NOT_AVAILABLE",
  "SELL_MORE_OWN_LISTING",
  "SELL_MORE_REGION_NOT_ALLOWED",
  "SELL_MORE_OFFER_EXISTS",
  "SELL_MORE_OPEN_LIMIT",
  "SELL_MORE_NOT_YOUR_TURN",
  "SELL_MORE_NO_ROUNDS_LEFT",
  "SELL_MORE_EXPIRED",
  "SELL_MORE_WRONG_STATUS",
  "SELL_MORE_DUPLICATE_BATCH",
  "SELL_MORE_LOT_IN_USE",
  "SELL_MORE_LEFTOVER_NOT_READY",
  "SELL_MORE_FEE_NOT_SET",
  "SELL_MORE_RATE_LIMITED",
] as const;
export type SellMoreErrorCode = (typeof SELL_MORE_ERROR_CODES)[number];

// ─── Shared shapes (§A) ────────────────────────────────────────────────────────────────────────────

/** What the user can do next, decided by the server. The keys are read through `lib/sell-more/actions.ts`. */
export type ActionKey = string;

export type Quantity = { units: number; cartons: number | null; pallets: number | null; label: string };

export type BusinessType =
  | "GROWER"
  | "MANUFACTURER"
  | "WHOLESALER"
  | "DISTRIBUTOR"
  | "RETAILER"
  | "FOOD_SERVICE"
  | "BIOENERGY"
  | "FOOD_RECOVERY"
  | "OTHER";

/** The other business. `hidden`: its name is null and must never be guessed or shown (R-SM-MKT-04). */
export type Party = {
  hidden: boolean;
  name: string | null;
  description: string;
  businessType: BusinessType | string;
  suburb: string | null;
  state: string;
  verified: boolean;
};

export type ProductSummary = {
  id: PublicId;
  name: string;
  sku: string | null;
  imageUrl: string | null;
  categoryKey: string;
  storage: string;
  storageNotes: string | null;
  allergens: string[];
  netWeightKg: number | null;
};

export type FormatKey = "UNIT" | "CARTON" | "PALLET" | "WHOLE_LOT";
export type FormatStatus = "ACTIVE" | "PRICE_NEEDED" | "UNAVAILABLE";
export type ListingFormat = {
  format: FormatKey;
  enabled: boolean;
  priceMinor: number | null;
  minQuantity: number | null;
  multipleOf: number | null;
  unitsPer: number;
  availableQuantity: number;
  status: FormatStatus;
};

export type ComparisonType = "NORMAL_WHOLESALE" | "LAST_INVOICE" | "LIST_PRICE";
export type SaleComparison = ComparisonType | null;
export type Saving = {
  shown: boolean;
  percent: number | null;
  comparisonType: ComparisonType | null;
  reason: "OVER_LIMIT" | "HIDDEN_BY_SAVEFUL" | null;
};

/** `secondsLeft` is from the server clock, so a wrong computer clock never changes a deadline. */
export type Deadline = { at: IsoDateTime; secondsLeft: number };
export type MoneyTotals = { goodsMinor: number; taxMinor: number; totalMinor: number; currency: string };
export type Counts = Record<string, number>;

// ─── B.1 Setup, members, home ──────────────────────────────────────────────────────────────────────

export type SetupStatus = "NONE" | "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";
export type SetupStepKey = "BUSINESS_DETAILS" | "BUSINESS_TYPE" | "FOOD_REGISTRATION" | "PAYMENT_CARD" | "TERMS";
export type SetupStep = { key: SetupStepKey; state: "DONE" | "TO_DO" | "NOT_NEEDED"; message: string | null };

/**
 * One commission bracket, applied like a tax bracket. The contract says `tiers[]` without its fields; these are
 * svforb's (SM1 `FeeTier`): the upper edge of the bracket, null on the last one.
 */
export type CommissionTier = { upToMinor: number | null; rateBps: number };
export type Commission = { calc: "FLAT" | "TIERED"; rateBps: number | null; tiers: CommissionTier[] };
export type FeeTerms = {
  commission: Commission;
  monthlyFeeMinor: number;
  onboardingFeeMinor: number;
  minimumOrderMinor: number;
  savingLimitPercent: number;
  invoicedMonthly: boolean;
  currency: string;
};

export type SetupSite = { siteId: SiteId; name: string; state: string | null; ready: boolean; missing: string[] };
export type SellMoreSetup = {
  status: SetupStatus;
  reason: string | null;
  moduleOn: boolean;
  canSell: boolean;
  canBuy: boolean;
  roles: { seller: boolean; buyer: boolean };
  businessType: BusinessType | null;
  descriptionPreview: string | null;
  steps: SetupStep[];
  terms: { version: string; url: string | null; accepted: boolean };
  fees: FeeTerms | null;
  sites: SetupSite[];
  blockers: string[];
  actions: ActionKey[];
  /** Not in the contract's response (only in the PUT body): used to fill the form in when the server sends them. */
  contactName?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  abn?: string | null;
  foodRegistrations?: FoodRegistration[];
};
export type FoodRegistration = { state: string; number: string };
export type SaveSetupRequest = {
  roles: { seller: boolean; buyer: boolean };
  businessType: BusinessType;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  abn?: string;
  foodRegistrations?: FoodRegistration[];
};
export type SubmitSetupRequest = { termsVersion: string; accepted: true };

export type PaymentCard = { brand: string; last4: string; expMonth: number; expYear: number } | null;

export type SellMoreMember = {
  userId: number;
  name: string;
  role: string;
  siteName: string | null;
  canSell: boolean;
  canBuy: boolean;
  locked: boolean;
};

export type AttentionType =
  | "OFFERS"
  | "ORDERS_TO_CONFIRM"
  | "AWAITING_BUYER"
  | "PRICE_NEEDED"
  | "DELIVERIES_TO_CONFIRM"
  | "RECALL"
  | "FEES_UNPAID";
export type HomeAttention = {
  type: AttentionType | string;
  count: number;
  title: string;
  detail: string;
  deadline: Deadline | null;
  target: unknown;
};
export type SellMoreHome = {
  organisationName: string;
  siteName: string | null;
  attention: HomeAttention[];
  counts: { products: number; listingsLive: number; offersOpen: number; ordersInProgress: number; purchasesActive: number };
  month: {
    label: string;
    salesMinor: number;
    foodSoldKg: number;
    commissionMinor: number;
    monthlyFeeMinor: number;
    feeState: "COVERED" | "TOP_UP_DUE" | "NOT_STARTED";
    topUpMinor: number;
    currency: string;
  };
  actions: ActionKey[];
};

// ─── B.2 Inventory ─────────────────────────────────────────────────────────────────────────────────

export type InventoryRow = { product: ProductSummary; packagingLabel: string | null; lotCount: number; stock: Quantity | null };
export type InventoryResponse = Paginated<InventoryRow> & { totals: { products: number; lots: number } };

export type LotCondition = "GOOD" | "DAMAGED_PACKAGING" | "OTHER";
export type SurplusReason =
  | "PRODUCTION_OVERRUN"
  | "SHORT_DATED"
  | "CANCELLED_ORDER"
  | "PACKAGING_CHANGE"
  | "COSMETIC"
  | "SEASONAL"
  | "OTHER";
export type LotDateType = "USE_BY" | "BEST_BEFORE" | "NOT_APPLICABLE";
export type DocKind = "SPEC_SHEET" | "FOOD_SAFETY" | "LAB_TEST" | "PHOTO" | "INVOICE" | "OTHER";
export type SellMoreDoc = { id: PublicId; kind: DocKind; label: string; available: boolean };

export type Lot = {
  id: PublicId;
  version: number;
  product: ProductSummary;
  siteId: SiteId;
  siteName: string;
  locationNote: string | null;
  batchNumber: string;
  foodDateType: LotDateType;
  foodDate: LocalDate | null;
  conditionNote: string | null;
  condition: LotCondition;
  surplusReason: SurplusReason;
  unitsPerCarton: number | null;
  cartonsPerPallet: number | null;
  total: Quantity;
  listed: Quantity;
  sold: Quantity;
  movedOut: Quantity;
  available: Quantity;
  netWeightKg: number | null;
  documents: SellMoreDoc[];
  openListingId: PublicId | null;
  actions: ActionKey[];
};
export type LotRequest = {
  productId: PublicId;
  siteId: SiteId;
  pallets?: number;
  cartons?: number;
  units?: number;
  unitsPerCarton?: number | null;
  cartonsPerPallet?: number | null;
  batchNumber: string;
  foodDateType: LotDateType;
  foodDate?: LocalDate | null;
  conditionNote?: string | null;
  condition: LotCondition;
  surplusReason: SurplusReason;
  locationNote?: string | null;
  documentIds?: PublicId[];
};
export type UpdateLotRequest = Partial<Omit<LotRequest, "productId" | "siteId">> & { version: number };

export type DocumentPurpose = "LOT" | "INVOICE" | "DELIVERY_PHOTO";
export type DocumentUpload = { documentId: PublicId; uploadUrl: string; headers: Record<string, string> | null };
export type DocumentLink = { url: string; expiresAt: IsoDateTime };

// ─── B.3 Listings ──────────────────────────────────────────────────────────────────────────────────

export type SellMoreListingStatus =
  | "DRAFT"
  | "SCHEDULED"
  | "LIVE"
  | "PAUSED"
  | "SOLD_OUT"
  | "ENDED"
  | "REMOVED";
export type ListingTab = "LIVE" | "DRAFTS" | "ENDED";
export type ListingRow = {
  id: PublicId;
  title: string;
  batchNumber: string | null;
  imageUrl: string | null;
  status: SellMoreListingStatus | string;
  statusLabel: string;
  progress: { percent: number; label: string } | null;
  badges: { orders: number; offers: number; questions: number };
  endsAt: IsoDateTime | null;
  leftover: Quantity | null;
  actions: ActionKey[];
  /** Not in the contract (svforb SM4 sends them). */
  version?: number;
  siteId?: SiteId;
  siteName?: string;
  siteTimezone?: string;
};
export type ListingsResponse = Paginated<ListingRow> & { counts: { live: number; drafts: number; ended: number } };

export type BuyerCan = "BUY_NOW" | "OFFER" | "QUESTION";
export type DeliveryMethod = "BUYER_COLLECTS" | "THIRD_PARTY_FREIGHT" | "SELLER_DELIVERS";
export type FreightPaidBy = "BUYER" | "SELLER" | "AGREE_PER_ORDER";
export type ResaleLimit = "NOT_FOR_RETAIL" | "FOOD_SERVICE_ONLY";
export type Day = "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT" | "SUN";
export type PickupTimes = { days: Day[]; from: string; to: string };
export type Comparison = { type: ComparisonType; format: FormatKey; priceMinor: number; genuineConfirmed: boolean };

export type SellerListing = {
  id: PublicId;
  version: number;
  status: SellMoreListingStatus;
  step: number | string | null;
  lot: Lot;
  product: ProductSummary;
  total: Quantity;
  available: Quantity;
  held: Quantity;
  sold: Quantity;
  foodUse: "HUMAN" | "NOT_HUMAN";
  formats: ListingFormat[];
  buyersCan: BuyerCan[];
  minimumOrderMinor: number | null;
  comparison: Comparison | null;
  saving: Saving | null;
  youKeep: { format: FormatKey; amountMinor: number }[];
  availableFrom: IsoDateTime | LocalDate | null;
  availableUntil: IsoDateTime | LocalDate | null;
  pickupTimes: PickupTimes | null;
  deliveryMethods: DeliveryMethod[];
  freightPaidBy: FreightPaidBy | null;
  loadingNotes: string | null;
  /** Empty = everywhere in the market. */
  buyerStates: string[];
  hideSellerName: boolean;
  hiddenDescription: string | null;
  resaleLimits: ResaleLimit[];
  currency: string;
  actions: ActionKey[];
  /** Not in the contract (svforb SM4 sends them). */
  statusLabel?: string;
  pauseReason?: "SELLER" | "MODULE_OFF" | "SUSPENDED" | "FEES_OVERDUE" | null;
  weightKg?: number | null;
  platformMinimumMinor?: number | null;
  /** The "This food is" choice of M04 is shown only when this is true. */
  notHumanAvailable?: boolean;
  /** "10% commission" */
  commissionText?: string | null;
  endsAt?: IsoDateTime | null;
  siteTimezone?: string;
};
export type CreateListingRequest = { lotId: PublicId; quantity: { format: FormatKey; amount: number } };
export type ListingFormatInput = {
  format: FormatKey;
  enabled: boolean;
  /** What is left out keeps its value. */
  priceMinor?: number | null;
  minQuantity?: number | null;
  multipleOf?: number | null;
};
export type PatchListingRequest = {
  version: number;
  /** Not in the contract (svforb SM4 takes it): how far a draft has come, 1–4. */
  step?: number;
  quantity?: { format: FormatKey; amount: number };
  foodUse?: "HUMAN" | "NOT_HUMAN";
  formats?: ListingFormatInput[];
  buyersCan?: BuyerCan[];
  minimumOrderMinor?: number;
  comparison?: Comparison | null;
  availableFrom?: LocalDate;
  availableUntil?: LocalDate;
  pickupTimes?: PickupTimes;
  deliveryMethods?: DeliveryMethod[];
  freightPaidBy?: FreightPaidBy;
  loadingNotes?: string | null;
  buyerStates?: string[];
  hideSellerName?: boolean;
  resaleLimits?: ResaleLimit[];
};
export type ListingCheckKey = "BUSINESS" | "QUANTITY" | "PRICES" | "DATES" | "DELIVERY";
export type ListingCheck = {
  ok: boolean;
  checks: { key: ListingCheckKey | string; ok: boolean; text: string }[];
  buyerPreview: (MarketCard & Partial<Pick<MarketListing, "formats" | "saving">>) | null;
  /** "10% commission"; null while there is no rate. */
  commissionText: string | null;
  /** Not in the contract (svforb SM4 sends them). */
  termsVersion?: string | null;
  termsUrl?: string | null;
};
export type WholeLotPriceRequest = { version: number; priceMinor: number } | { version: number; turnOff: true };

// ─── B.4 Marketplace ───────────────────────────────────────────────────────────────────────────────

export type MarketSort = "NEAREST" | "PRICE_PER_KG" | "NEWEST" | "ENDING";
export type MarketQuery = {
  siteId?: SiteId;
  q?: string;
  category?: string[];
  distanceKm?: number;
  state?: string;
  format?: FormatKey[];
  storage?: string[];
  delivery?: DeliveryMethod[];
  sort?: MarketSort;
  page?: number;
  pageSize?: number;
};
export type MarketCard = {
  id: PublicId;
  title: string;
  imageUrl: string | null;
  seller: Party;
  /** Null when nothing can be bought at this moment (svforb SM4). */
  price: { amountMinor: number; label: string } | null;
  available: Quantity;
  foodDateLabel: string | null;
  conditionNote: string | null;
  storage: string;
  savingPercent: number | null;
  distanceKm: number | null;
  deliveryLabel: string;
  canOffer: boolean;
  canBuyNow: boolean;
  /** Not in the contract (svforb SM4 sends it). */
  currency?: string;
};
export type Facet = { key: string; label: string; count: number };
export type MarketResponse = Paginated<MarketCard> & { facets: { categories: Facet[] } };
export type MarketListing = MarketCard & {
  product: ProductSummary;
  formats: ListingFormat[];
  saving: Saving;
  minimumOrderMinor: number;
  resaleLimits: ResaleLimit[];
  pickup: { suburb: string | null; times: string | PickupTimes | null };
  freightText: string;
  storageText: string;
  loadingNotes: string | null;
  availableUntil: IsoDateTime | LocalDate;
  documents: SellMoreDoc[];
  alreadyFlagged: boolean;
  myOpenOfferId: PublicId | null;
  sellerAnswersWithinHours: number;
  currency: string;
  actions: ActionKey[];
  /** Not in the contract (svforb SM4 sends it): the choices for the buyer. */
  deliveryMethods?: DeliveryMethod[];
};
export type QuoteRequest = { siteId: SiteId; format: FormatKey; quantity: number; offerPriceMinor?: number };
export type Quote = {
  ok: boolean;
  problems: { code: string; text: string }[];
  units: number;
  goodsMinor: number;
  askingMinor: number;
  meetsMinimum: boolean;
  messages: string[];
  currency: string;
};
export type SavedSearchFilters = Omit<MarketQuery, "siteId" | "page" | "pageSize">;
export type SavedSearch = { id: PublicId; name: string; filters: SavedSearchFilters; alert: boolean };

// ─── B.5 Buying ────────────────────────────────────────────────────────────────────────────────────

export type BuyRequest = {
  siteId: SiteId;
  format: FormatKey;
  quantity: number;
  /** Whole lot: `units` of the quote the buyer saw. */
  expectedUnits?: number;
  expectedGoodsMinor: number;
  deliveryMethod: DeliveryMethod;
  acceptedResaleLimits: ResaleLimit[];
  note?: string;
};
export type MakeOfferRequest = Omit<BuyRequest, "expectedGoodsMinor"> & { priceMinor: number };

export type TradeRole = "SELLER" | "BUYER";
export type OfferStatus = "OPEN" | "ACCEPTED" | "DECLINED" | "EXPIRED" | "WITHDRAWN";
export type Offer = {
  id: PublicId;
  version: number;
  /** Which side the caller is on. Not in the contract (svforb SM6 sends it). */
  role?: TradeRole;
  listingId: PublicId;
  title: string;
  imageUrl: string | null;
  other: Party;
  quantity: Quantity;
  format: FormatKey;
  status: OfferStatus;
  turn: TradeRole;
  round: number;
  maxRounds: number;
  /** Totals for the whole quantity (svforb SM6; the contract doesn't say). The prices per format unit are below. */
  askingMinor: number;
  currentMinor: number;
  askingPriceMinor?: number;
  currentPriceMinor?: number;
  /** Per format unit; set when the caller can counter. */
  counterRange?: { fromMinor: number; toMinor: number } | null;
  threadId?: PublicId | null;
  closeReason?: string | null;
  rounds: { by: TradeRole; priceMinor: number; totalMinor: number; note: string | null; at: IsoDateTime }[];
  deadline: Deadline | null;
  orderId: PublicId | null;
  currency: string;
  actions: ActionKey[];
};
export type OffersQuery = { role: TradeRole; state?: "OPEN" | "CLOSED"; siteId?: SiteId; listingId?: PublicId; page?: number; pageSize?: number };

export type ThreadMessage = { id: PublicId; mine: boolean; senderLabel: string; text: string; at: IsoDateTime };
export type Thread = {
  id: PublicId;
  kind: "LISTING" | "ORDER";
  title: string;
  other: Party;
  /** A count or a flag; read with `Boolean(unread)`. */
  unread: number | boolean;
  lastMessage: ThreadMessage | string | null;
  messages: ThreadMessage[];
  actions: ActionKey[];
  /** Not in the contract (svforb SM6 sends them). */
  role?: TradeRole;
  reference?: string | null;
  listingId?: PublicId;
  orderId?: PublicId | null;
  hasMore?: boolean;
};

// ─── B.6 Orders ────────────────────────────────────────────────────────────────────────────────────

export type OrderStatus =
  | "REQUESTED"
  | "CONFIRMED"
  | "INVOICED"
  | "DISPATCHED"
  | "DELIVERED"
  | "COMPLETED"
  | "REJECTED"
  | "DECLINED"
  | "EXPIRED"
  | "CANCELLED";
export type OrderStepKey = "CONFIRMED" | "INVOICED" | "READY" | "DELIVERED" | "BUYER_CONFIRMED";
export type DeliveryReason = "SHORT" | "DAMAGED" | "QUALITY" | "WRONG_PRODUCT";
/** A document id, or a document with its link route. */
export type PhotoRef = PublicId | { id: PublicId; label?: string };

export type SellMoreOrder = {
  id: PublicId;
  reference: string;
  version: number;
  role: TradeRole;
  status: OrderStatus;
  statusLabel: string;
  other: Party;
  title: string;
  batchNumber: string | null;
  imageUrl: string | null;
  quantity: Quantity;
  format: FormatKey;
  unitPriceMinor: number;
  money: MoneyTotals;
  deliveryMethod: DeliveryMethod;
  deliveryText: string;
  freightText: string;
  agreedFor: IsoDateTime | null;
  steps: { key: OrderStepKey; state: "DONE" | "CURRENT" | "TO_DO"; title: string; detail: string | null }[];
  invoice: { number: string; terms: string; documentId: PublicId | null } | null;
  commission: { amountMinor: number; state: "EXPECTED" | "CHARGED" | "FAILED" | "NONE"; text: string } | null;
  delivery: {
    acceptedUnits: number;
    notAcceptedUnits: number;
    reason: DeliveryReason | null;
    details: string | null;
    photos: PhotoRef[];
    /** Not in the contract (svforb SM7 sends them). */
    accepted?: Quantity;
    notAccepted?: Quantity;
    returnedUnits?: number | null;
  } | null;
  deadline: Deadline | null;
  autoConfirmsAt: IsoDateTime | null;
  threadId: PublicId | null;
  recallId: PublicId | null;
  currency: string;
  siteTimezone: string;
  actions: ActionKey[];
  /** Not in the contract (svforb SM7 sends them; people, places and papers only once the order is confirmed). */
  listingId?: PublicId | null;
  /** The seller's product, to start a recall; null for the buyer (CONTRACT §G.2). */
  productId?: PublicId | null;
  contact?: { name: string | null; phone: string | null; email: string | null } | null;
  documents?: SellMoreDoc[];
  pickup?: { siteName: string; address: string | null; times: string | null; loadingNotes: string | null } | null;
  deliverTo?: { siteName: string; address: string | null } | null;
  carrier?: string | null;
  tracking?: string | null;
  note?: string | null;
  closeReason?: string | null;
};
/** `OrderRow` has no field list in the contract; the portal reads only fields that `Order` defines. */
export type OrderRow = Pick<
  SellMoreOrder,
  "id" | "reference" | "status" | "statusLabel" | "title" | "quantity" | "imageUrl"
> &
  Partial<
    Pick<
      SellMoreOrder,
      | "version"
      | "other"
      | "money"
      | "currency"
      | "deadline"
      | "autoConfirmsAt"
      | "deliveryText"
      | "commission"
      | "siteTimezone"
      | "batchNumber"
      | "actions"
    >
  >;
/** `listingId` narrows the rows and the counts to one listing (CONTRACT §G.2). */
export type OrdersQuery = { role: TradeRole; tab?: "ACTIVE" | "COMPLETED"; siteId?: SiteId; listingId?: PublicId; page?: number; pageSize?: number };
export type OrdersResponse = Paginated<OrderRow> & {
  counts: Counts;
  month?: { spentMinor: number; foodBoughtKg: number; savedMinor: number; currency?: string; label?: string } | null;
};
export type ReceiveRequest = {
  version: number;
  acceptedQuantity: number;
  format: FormatKey;
  reason?: DeliveryReason;
  details?: string;
  photoIds?: PublicId[];
};
export type RejectDeliveryRequest = { version: number; reason: DeliveryReason; details?: string; photoIds?: PublicId[] };
export type ReceivePreview = { acceptedMinor: number; notAcceptedLabel: string | null; text: string };
/** What happened to stock that was not sold or did not come back. */
export type RecordOutcome = "ANIMAL_FEED" | "COMPOST" | "LANDFILL" | "OTHER";
export type ReturnsRequest = { version: number; returnedUnits: number; notReturned: { units: number; reason: RecordOutcome }[] };

// ─── B.7 Fees ──────────────────────────────────────────────────────────────────────────────────────

export type SellMoreFees = {
  month: string;
  commissionMinor: number;
  monthlyFeeMinor: number;
  covered: boolean;
  topUpMinor: number;
  taxMinor: number;
  totalChargedMinor: number;
  card: { last4: string } | null;
  invoicedMonthly: boolean;
  overdueMinor: number;
  currency: string;
  actions: ActionKey[];
  /** Not in the contract (svforb SM8, SM11). */
  salesMinor?: number;
  /** The month has ended and its monthly fee is settled. */
  closed?: boolean;
  /** Listings are paused until the overdue fees are paid. */
  blocked?: boolean;
  /** False until the monthly fee applies for the first time. */
  started?: boolean;
};
export type FeeCharge = {
  id: PublicId;
  kind: "COMMISSION" | "TOP_UP" | "ONBOARDING" | "CREDIT";
  orderReference: string | null;
  month: string;
  amountMinor: number;
  taxMinor: number;
  totalMinor: number;
  status: "SCHEDULED" | "PAID" | "RETRYING" | "FAILED" | "WAIVED" | "INVOICED";
  nextTryAt: IsoDateTime | null;
  invoiceUrl: string | null;
  /** Not in the contract (svforb SM8). */
  currency?: string;
  description?: string;
  orderId?: PublicId | null;
  createdAt?: IsoDateTime;
  paidAt?: IsoDateTime | null;
};

// ─── B.8 Leftovers and recalls ─────────────────────────────────────────────────────────────────────

export type LeftoverKey = "SELL_AGAIN" | "SAVERS" | "CONNECT" | "RECORD";
export type Leftover = {
  title: string;
  endedAt: IsoDateTime;
  listed: Quantity;
  soldAndDelivered: Quantity;
  inOpenOrders: Quantity;
  cancelledOrReturned: Quantity;
  leftOver: Quantity;
  weightKg: number | null;
  foodDate: LocalDate | null;
  /** `sites` (not in the contract, svforb SM9): where the public could collect it, on the Savers choice only. */
  options: { key: LeftoverKey; available: boolean; reasons: string[]; sites?: { id: SiteId; name: string }[] }[];
  handled: { key: LeftoverKey | string; quantity: Quantity; at: IsoDateTime }[];
  /** Not in the contract (svforb SM9 sends them). */
  batchNumber?: string | null;
  siteId?: SiteId;
  siteTimezone?: string;
  unitsPerCarton?: number | null;
  netWeightKg?: number | null;
  foodDateType?: LotDateType;
  resaleLimits?: ResaleLimit[];
};
export type SellAgainRequest = { quantity: number; split?: boolean };
export type LeftoverSaversRequest = {
  units: number;
  format: "UNIT" | "CARTON";
  siteId: SiteId;
  retailLabelsConfirmed: boolean;
  resaleLimitConfirmed?: boolean;
};
export type LeftoverDonateRequest = {
  units: number;
  weightKg: number;
  pickupFrom: IsoDateTime;
  pickupBy: IsoDateTime;
  declarationAccepted: boolean;
};
export type LeftoverRecordRequest = { entries: { units: number; outcome: RecordOutcome; note?: string }[] };

export type RecallContact = { name: string; phone: string; email: string };
export type RecallPreview = {
  buyers: number;
  /** Null when the batch has no cartons (svforb SM9). */
  cartons: number | null;
  units: number;
  openOrders: number;
  listings: number;
  saversAffected: boolean | number;
  contact: RecallContact | null;
  /** Not in the contract (svforb SM9 sends them). */
  productName?: string;
  batchNumber?: string;
  foodDateLabel?: string | null;
};
export type RecallRequest = {
  productId: PublicId;
  batchNumber: string;
  reason: string;
  instructions: string;
  contact: RecallContact;
  legalConfirmed: true;
};
export type SellMoreRecall = {
  id: PublicId;
  role: TradeRole;
  productName: string;
  batchNumber: string;
  sellerName: string;
  reason: string;
  instructions: string;
  sentAt: IsoDateTime;
  contact: RecallContact;
  acknowledged: { done: number; total: number };
  purchases: {
    orderId: PublicId;
    reference: string;
    quantity: Quantity | string;
    detail: string;
    /** Not in the contract (svforb SM9 sends them; the name only to the seller). */
    threadId?: PublicId | null;
    buyerName?: string | null;
    acknowledgedAt?: IsoDateTime | null;
  }[];
  updates: ({ text: string; at?: IsoDateTime } | string)[];
  actions: ActionKey[];
};

// ─── B.9 Reports ───────────────────────────────────────────────────────────────────────────────────

export type ReportQuery = {
  from?: LocalDate;
  to?: LocalDate;
  siteId?: SiteId;
  category?: string;
  buyer?: string;
  groupId?: number;
  clusterId?: number;
  territoryId?: number;
};
export type OutcomeKey = "BUSINESSES" | "SAVERS" | "CONNECT" | "RECORDED";
export type ReportPeriod = { from: LocalDate; to: LocalDate };
export type ReportAttentionKey = "OFFERS" | "ORDERS_TO_CONFIRM" | "AWAITING_BUYER" | "PRICE_NEEDED" | "FEES_UNPAID";
/** The fields beyond the contract's list are in svforb's handoff SM11. */
export type ReportOverview = {
  period: ReportPeriod;
  timezone: string;
  currency: string;
  salesMinor: number;
  salesChangeMinor: number | null;
  commissionMinor: number;
  youKeepMinor: number;
  /** "10%", or the brackets in words; "" while no terms are set. */
  commissionLabel: string;
  ordersCompleted: number;
  partDeliveries: number;
  foodSoldKg: number;
  unknownWeightUnits: number;
  /** null: nothing went on sale in the period, or one buyer is chosen. */
  sellThroughPercent: number | null;
  buyers: number;
  repeatBuyers: number;
  weeks: { from: LocalDate; salesMinor: number }[];
  outcomes: { key: OutcomeKey; label: string; kg: number; unknownWeightUnits: number }[];
  /** Always this month of the whole business; null for a site admin. */
  fees: SellMoreFees | null;
  recentOrders: ReportOrderRow[];
  attention: { key: ReportAttentionKey | string; count: number; target: unknown }[];
};

export type ReportOrderRow = {
  id: PublicId;
  reference: string;
  buyer: string;
  title: string;
  batchNumber: string;
  siteName: string;
  /** Quantity and goods are the accepted part after a part delivery. */
  quantity: Quantity;
  weightKg: number | null;
  goodsMinor: number;
  /** null when the order is off: shown as "–". */
  commissionMinor: number | null;
  currency: string;
  status: OrderStatus;
  statusLabel: string;
  createdAt: IsoDateTime;
  completedAt: IsoDateTime | null;
};
export type ReportListingRow = {
  id: PublicId;
  title: string;
  batchNumber: string;
  siteName: string;
  categoryKey: string;
  status: SellMoreListingStatus;
  statusLabel: string;
  listed: Quantity;
  sold: Quantity;
  available: Quantity;
  sellThroughPercent: number | null;
  orders: number;
  salesMinor: number;
  currency: string;
  publishedAt: IsoDateTime | null;
  endsAt: IsoDateTime | null;
};
export type ReportBuyerRow = {
  /** The value of the `buyer` filter. */
  id: string;
  name: string;
  businessType: string | null;
  businessTypeLabel: string;
  orders: number;
  salesMinor: number;
  foodKg: number;
  repeat: boolean;
  lastOrderAt: IsoDateTime;
  currency: string;
};
export type ReportFoodRow = {
  key: OutcomeKey;
  label: string;
  at: IsoDateTime;
  title: string;
  batchNumber: string;
  units: number;
  weightKg: number | null;
  /** The buyer, or the charity that collected it. */
  organisation: string | null;
};
export type ReportSections = {
  orders: {
    row: ReportOrderRow;
    totals: { ordersCompleted: number; salesMinor: number; commissionMinor: number; youKeepMinor: number; foodSoldKg: number };
  };
  listings: { row: ReportListingRow; totals: { listings: number; sellThroughPercent: number | null } };
  buyers: { row: ReportBuyerRow; totals: { buyers: number; repeatBuyers: number } };
  food: { row: ReportFoodRow; totals: { outcomes: { key: OutcomeKey; label: string; kg: number }[]; kg: number; unknownWeightUnits: number } };
};
export type ReportSection = keyof ReportSections;
export type ReportResponse<S extends ReportSection> = Paginated<ReportSections[S]["row"]> & {
  totals: ReportSections[S]["totals"];
  period: ReportPeriod;
  timezone: string;
  currency: string;
};

// ─── C. Admin ──────────────────────────────────────────────────────────────────────────────────────

export type AdminOverviewQuery = {
  from?: LocalDate;
  to?: LocalDate;
  market?: string;
  category?: string;
  businessType?: string;
};
export type AdminCheckKey =
  | "AWAITING_APPROVAL"
  | "DISPUTES"
  | "RECALLS"
  | "SAVINGS_HIDDEN"
  | "FAILED_CHARGES"
  | "STUCK_ORDERS";
export type AdminTopSeller = {
  organisationId: number;
  name: string;
  businessType: BusinessType | null;
  businessTypeLabel: string | null;
  salesMinor: number;
  orders: number;
  foodSoldKg: number;
  commissionMinor: number;
  monthlyFeeMinor: number;
  topUpMinor: number;
  covered: boolean;
  /** Ready to show: "$0 (agreed)", "Covered", "$35 top-up". */
  monthlyFeeLabel: string;
};
export type SellMoreAdminOverview = {
  salesMinor: number;
  changePercent: number | null;
  revenueMinor: number;
  commissionMinor: number;
  feesMinor: number;
  completedOrders: number;
  partDeliveries: number;
  foodSoldKg: number;
  sellers: number;
  payingSellers: number;
  buyers: number;
  repeatBuyers: number;
  weeks: { from: LocalDate; salesMinor: number }[];
  categories: { key: string; label: string; salesMinor: number; percent: number }[];
  checks: { key: AdminCheckKey | string; count: number }[];
  topSellers: AdminTopSeller[];
  /** Not in the contract (svforb SM11 sends them). */
  period: ReportPeriod;
  timezone: string;
  market: string;
  currency: string;
  unknownWeightUnits: number;
};

/** Admin rows and details have no field list in the contract; these are svforb's (SM2, SM5, SM8, SM9, SM11). */
export type AdminBusinessRow = {
  organisationId: number;
  name: string;
  abn: string | null;
  abnValid: boolean;
  /** Can be APPROVED in the waiting list: an approved buyer that also wants to sell. */
  status: SetupStatus;
  roles: { seller: boolean; buyer: boolean };
  businessType: BusinessType | null;
  submittedAt: IsoDateTime | null;
  reviewedAt: IsoDateTime | null;
  reason: string | null;
  actions: ActionKey[];
};
export type AdminBusinessesResponse = Paginated<AdminBusinessRow> & { counts: Record<SetupStatus, number> };
export type AdminBusiness = AdminBusinessRow & {
  organisationType: string | null;
  gstRegistered: boolean | null;
  contactName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  foodRegistrations: FoodRegistration[];
  sites: { siteId: SiteId; name: string; state: string | null; address: string | null; active: boolean }[];
  moduleOn: boolean;
  card: { last4: string } | null;
  termsVersion: string | null;
  termsAcceptedAt: IsoDateTime | null;
  createdAt: IsoDateTime;
  reviewedBy: string | null;
  feesOverdue: boolean;
  steps: SetupStep[];
  liveListings: number;
  openOrders: number;
  /** Confirmed orders this business called off itself. */
  cancelledOrders: number;
};
export type AdminListing = {
  id: PublicId;
  title: string;
  organisationId: number;
  organisationName: string;
  sellerName: string;
  /** Buyers don't see the seller's name before they buy. */
  nameHidden: boolean;
  batchNumber: string;
  categoryKey: string | null;
  foodUse: string;
  status: string;
  statusLabel: string;
  total: Quantity;
  available: Quantity;
  savingPercent: number | null;
  savingHidden: boolean;
  /** Open "This saving looks wrong" flags. */
  flags: number;
  currency: string;
  publishedAt: IsoDateTime | null;
  endsAt: IsoDateTime | null;
  actions: ActionKey[];
  /** Not sent yet; asked for, so a recall can start from a listing without typing the product's id. */
  productId?: PublicId | null;
};
export type FlagStatus = "OPEN" | "HIDDEN" | "KEPT";
export type SavingFlag = {
  id: PublicId;
  status: FlagStatus;
  listingId: PublicId;
  title: string;
  sellerOrganisationId: number;
  sellerName: string | null;
  buyerName: string | null;
  flaggedBy: string | null;
  note: string | null;
  savingPercent: number | null;
  format: FormatKey | null;
  priceMinor: number | null;
  comparisonMinor: number | null;
  comparisonType: ComparisonType | null;
  currency: string;
  createdAt: IsoDateTime;
  resolvedAt: IsoDateTime | null;
  resolveReason: string | null;
  actions: ActionKey[];
};
export type AdminOrderCheck = "DISPUTES" | "STUCK_ORDERS";
export type AdminOrderRow = {
  id: PublicId;
  reference: string;
  title: string;
  batchNumber: string | null;
  sellerOrganisationId: number;
  sellerName: string;
  buyerOrganisationId: number;
  buyerName: string;
  quantity: Quantity;
  goodsMinor: number;
  /** Null when the order is off. */
  commissionMinor: number | null;
  currency: string;
  status: OrderStatus;
  statusLabel: string;
  createdAt: IsoDateTime;
  completedAt: IsoDateTime | null;
};
export type AdminContact = { name: string | null; phone: string | null; email: string | null };
/** The order as its seller sees it, plus both businesses, its history and its charges. Read only. */
export type AdminOrder = SellMoreOrder & {
  sellerOrganisationId: number;
  sellerName: string;
  sellerContact: AdminContact | null;
  buyerOrganisationId: number;
  buyerName: string;
  buyerContact: AdminContact | null;
  timeline: { at: IsoDateTime; type: string; title: string; actor: string; detail: string | null }[];
  charges: AdminCharge[];
};
export type AdminRecall = SellMoreRecall & {
  organisationId: number;
  result?: {
    listingsRemoved: number;
    requestsClosed: number;
    ordersCancelled: number;
    savers: { state: "RECALLED" | "NOT_LISTED" | "RETRYING" | "PENDING" | string; recallId?: unknown };
  } | null;
};
export type AdminCharge = FeeCharge & {
  description: string;
  orderId: PublicId | null;
  currency: string;
  createdAt: IsoDateTime;
  paidAt: IsoDateTime | null;
  organisationId: number;
  businessName: string;
  attempts: number;
  failureReason: string | null;
  /** Without tax; part of `amountMinor` that was already given back. */
  creditedMinor: number;
  note: string | null;
  actions: ActionKey[];
};

/** Values of one dated version. Field names of svforb SM1 (`admin-settings.service.ts`), a superset of the contract's. */
export type SellMoreMarketValues = {
  onboardingFeeMinor: number | null;
  monthlyFeeMinor: number | null;
  freeMonths: number;
  commission: Commission | null;
  minimumOrderMinor: number;
  savingLimitPercent: number;
  answerHours: number;
  maxRounds: number;
  confirmBusinessDays: number;
  holidays: LocalDate[];
  notHumanEnabled: boolean;
  effectiveFrom: IsoDateTime;
  reason: string | null;
  openRequestLimit: number;
  notHumanStates: string[];
  notHumanBusinessTypes: BusinessType[];
  termsVersion: string;
  termsUrl: string | null;
  /** Commission on one $8,000 order under this version, worked out by the server (D09). */
  exampleOrder?: { goodsMinor: number; commissionMinor: number } | null;
};
export type SellMoreMarket = {
  code: string;
  name: string;
  currency: string;
  taxName: string;
  taxRateBps: number;
  timezone: string;
  status: "DRAFT" | "LIVE" | "PAUSED" | "NOT_SET_UP" | string;
  /** False until the launch rate is switched on: nobody can publish yet. */
  feesActive: boolean;
  current: SellMoreMarketValues | null;
  scheduled: SellMoreMarketValues[];
};
/** Anything left out keeps its value, so only changed values are sent. */
export type MarketSettingsRequest = Partial<{
  onboardingFeeMinor: number;
  monthlyFeeMinor: number;
  freeMonths: number;
  commission: Commission;
  minimumOrderMinor: number;
  savingLimitPercent: number;
  answerHours: number;
  maxRounds: number;
  confirmBusinessDays: number;
  holidays: LocalDate[];
  notHumanEnabled: boolean;
  /** Beyond the contract (svforb SM1). `termsVersion` is needed for a market's first settings. */
  openRequestLimit: number;
  notHumanStates: string[];
  notHumanBusinessTypes: BusinessType[];
  termsVersion: string;
  termsUrl: string | null;
}> & { effectiveFrom: LocalDate; reason: string };
export type SettingsChange = {
  effectiveFrom: IsoDateTime;
  changedAt: IsoDateTime;
  changedBy: { userId: number; name: string } | null;
  reason: string | null;
  changes: Record<string, { from: unknown; to: unknown }>;
};
export type FeeOverride = {
  organisationId: number;
  name: string;
  terms: FeeTerms | null;
  since: IsoDateTime | null;
  nextChangeAt?: IsoDateTime | null;
  reason?: string | null;
};
export type OrgTermsRequest = {
  monthlyFeeMinor?: number;
  commission?: Commission;
  onboardingFeeMinor?: number;
  invoicedMonthly?: boolean;
  effectiveFrom: LocalDate;
  reason: string;
};
export type AddMarketRequest = {
  code: string;
  name: string;
  currency: string;
  taxName: string;
  taxRateBps: number;
  timezone: string;
  reason: string;
};
