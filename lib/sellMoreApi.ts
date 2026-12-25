/**
 * Sell More API client for the portal: one typed function per route of docs/savers/sell-more/CONTRACT.md §B (business)
 * and §C (platform admin). Nothing here works out money, statuses or allowed actions: screens show what the API sends.
 *
 * - Errors are `ApiError`; read them with `lib/sell-more/errors.ts` (by `code`, never by message).
 * - POSTs marked 🔑 in the contract take an `idempotencyKey`: one per user action, the same key again on a retry
 *   (`useAction` in components/sell-more/useAction.ts does this).
 * - Nothing is called while `NEXT_PUBLIC_SELL_MORE_ENABLED` is off, or in its admin-only preview for anyone but a
 *   platform admin (`SellMoreDisabledError`).
 */
import { createMarketplaceHttp, toQueryString } from "@/lib/marketplaceHttp";
import { sellMoreCallsAllowed } from "@/lib/sellMoreAccess";
import type {
  AddMarketRequest,
  AdminBusiness,
  AdminBusinessesResponse,
  AdminCharge,
  AdminListing,
  AdminOrder,
  AdminOrderCheck,
  AdminOrderRow,
  AdminOverviewQuery,
  AdminRecall,
  BuyRequest,
  CreateListingRequest,
  DocKind,
  DocumentLink,
  DocumentPurpose,
  DocumentUpload,
  FeeCharge,
  FeeOverride,
  InventoryResponse,
  Leftover,
  LeftoverDonateRequest,
  LeftoverRecordRequest,
  LeftoverSaversRequest,
  ListingCheck,
  ListingTab,
  ListingsResponse,
  Lot,
  LotRequest,
  MakeOfferRequest,
  MarketListing,
  MarketQuery,
  MarketResponse,
  MarketSettingsRequest,
  Offer,
  OffersQuery,
  OrdersQuery,
  OrdersResponse,
  OrgTermsRequest,
  Paginated,
  PatchListingRequest,
  PaymentCard,
  PublicId,
  Quote,
  QuoteRequest,
  RecallPreview,
  RecallRequest,
  ReceivePreview,
  ReceiveRequest,
  RejectDeliveryRequest,
  ReportOverview,
  ReportQuery,
  ReportResponse,
  ReportSection,
  ReturnsRequest,
  SaveSetupRequest,
  SavedSearch,
  SavingFlag,
  SellAgainRequest,
  SellMoreAdminOverview,
  SellMoreDoc,
  SellMoreFees,
  SellMoreHome,
  SellMoreMarket,
  SellMoreMember,
  SellMoreOrder,
  SellMoreRecall,
  SellMoreSetup,
  SellerListing,
  SettingsChange,
  SiteId,
  SubmitSetupRequest,
  Thread,
  TradeRole,
  UpdateLotRequest,
  WholeLotPriceRequest,
} from "@/lib/sellMoreTypes";

/** Thrown before any request while the Sell More switch is off, so no Sell More endpoint is ever called. */
export class SellMoreDisabledError extends Error {
  constructor() {
    super("Sell More is not enabled in this build.");
    this.name = "SellMoreDisabledError";
  }
}

const { get, post, put, patch, del } = createMarketplaceHttp(sellMoreCallsAllowed, () => new SellMoreDisabledError());
const enc = encodeURIComponent;

/** The contract returns some lists as "rows …" without saying whether they are paged: both forms are read. */
export type RowsResponse<Row> = Row[] | { rows: Row[]; pagination?: Paginated<Row>["pagination"] };
export const rowsOf = <Row>(response: RowsResponse<Row>): Row[] => (Array.isArray(response) ? response : (response?.rows ?? []));
export function pageOf<Row>(response: RowsResponse<Row>): Paginated<Row> {
  const rows = rowsOf(response);
  const pagination = Array.isArray(response) ? undefined : response?.pagination;
  return { rows, pagination: pagination ?? { page: 1, pageSize: Math.max(rows.length, 1), total: rows.length, totalPages: 1 } };
}

// ─── B.1 Setup, permissions, home ──────────────────────────────────────────────────────────────────

export const getSetup = () => get<SellMoreSetup>("/sell-more/setup");
export const saveSetup = (body: SaveSetupRequest) => put<SellMoreSetup>("/sell-more/setup", body);
export const submitSetup = (body: SubmitSetupRequest, idempotencyKey: string) =>
  post<SellMoreSetup>("/sell-more/setup/submit", body, idempotencyKey);
export const setupPaymentMethod = () => post<{ clientSecret: string }>("/sell-more/payment-method/setup");
export const getPaymentMethod = () => get<PaymentCard>("/sell-more/payment-method");
export const listMembers = async () => rowsOf(await get<RowsResponse<SellMoreMember>>("/sell-more/members"));
export const updateMember = (userId: number, body: { canSell: boolean; canBuy: boolean }) =>
  put<SellMoreMember>(`/sell-more/members/${userId}`, body);
export const getHome = (query: { siteId?: SiteId } = {}) => get<SellMoreHome>("/sell-more/home", query);

// ─── B.2 Inventory ─────────────────────────────────────────────────────────────────────────────────

export const getInventory = (query: { siteId?: SiteId; q?: string; page?: number }) =>
  get<InventoryResponse>("/sell-more/inventory", query);
export const listLots = (query: { siteId?: SiteId; productId?: PublicId; q?: string; page?: number }) =>
  get<Paginated<Lot>>("/sell-more/lots", query);
export const getLot = (id: PublicId) => get<Lot>(`/sell-more/lots/${enc(id)}`);
export const createLot = (body: LotRequest, idempotencyKey: string) => post<Lot>("/sell-more/lots", body, idempotencyKey);
export const updateLot = (id: PublicId, body: UpdateLotRequest) => patch<Lot>(`/sell-more/lots/${enc(id)}`, body);
export const deleteLot = (id: PublicId) => del(`/sell-more/lots/${enc(id)}`);

/** `kind` is svforb's (SM3), for lot documents. */
export const createDocument = (body: { purpose: DocumentPurpose; contentType: string; sizeBytes: number; kind?: DocKind }) =>
  post<DocumentUpload>("/sell-more/documents", body);
export const completeDocument = (id: PublicId) => post<SellMoreDoc>(`/sell-more/documents/${enc(id)}/complete`);
export const getDocumentLink = (id: PublicId) => get<DocumentLink>(`/sell-more/documents/${enc(id)}/link`);

// ─── B.3 Listings ──────────────────────────────────────────────────────────────────────────────────

export const listSellerListings = (query: { tab: ListingTab; siteId?: SiteId; page?: number; pageSize?: number }) =>
  get<ListingsResponse>("/sell-more/listings", query);
export const createSellerListing = (body: CreateListingRequest, idempotencyKey: string) =>
  post<SellerListing>("/sell-more/listings", body, idempotencyKey);
export const getSellerListing = (id: PublicId) => get<SellerListing>(`/sell-more/listings/${enc(id)}`);
export const updateSellerListing = (id: PublicId, body: PatchListingRequest) =>
  patch<SellerListing>(`/sell-more/listings/${enc(id)}`, body);
export const deleteSellerListing = (id: PublicId) => del(`/sell-more/listings/${enc(id)}`);
export const checkSellerListing = (id: PublicId) => post<ListingCheck>(`/sell-more/listings/${enc(id)}/check`);
export const publishSellerListing = (
  id: PublicId,
  body: { version: number; declarationAccepted: true; termsVersion: string },
  idempotencyKey: string,
) => post<SellerListing>(`/sell-more/listings/${enc(id)}/publish`, body, idempotencyKey);
/** The contract gives these three no body; `version` is sent when known, as on every other edit. */
export const changeListingState = (
  id: PublicId,
  action: "pause" | "resume" | "end",
  body: { version?: number },
  idempotencyKey: string,
) => post<SellerListing>(`/sell-more/listings/${enc(id)}/${action}`, body, idempotencyKey);
export const setWholeLotPrice = (id: PublicId, body: WholeLotPriceRequest, idempotencyKey: string) =>
  post<SellerListing>(`/sell-more/listings/${enc(id)}/whole-lot-price`, body, idempotencyKey);

// ─── B.4 Marketplace ───────────────────────────────────────────────────────────────────────────────

export const searchMarket = (query: MarketQuery) => get<MarketResponse>("/sell-more/market", query);
export const getMarketListing = (id: PublicId, query: { siteId?: SiteId }) =>
  get<MarketListing>(`/sell-more/market/${enc(id)}`, query);
export const quoteListing = (id: PublicId, body: QuoteRequest) => post<Quote>(`/sell-more/market/${enc(id)}/quote`, body);
export const flagSaving = (id: PublicId, body: { note?: string }) =>
  post<void>(`/sell-more/market/${enc(id)}/flag-saving`, body);
export const listSavedSearches = async () =>
  rowsOf(await get<RowsResponse<SavedSearch>>("/sell-more/saved-searches", { pageSize: 100 }));
export const createSavedSearch = (body: Omit<SavedSearch, "id">) => post<SavedSearch>("/sell-more/saved-searches", body);
export const updateSavedSearch = (id: PublicId, body: Partial<Omit<SavedSearch, "id">>) =>
  patch<SavedSearch>(`/sell-more/saved-searches/${enc(id)}`, body);
export const deleteSavedSearch = (id: PublicId) => del(`/sell-more/saved-searches/${enc(id)}`);

// ─── B.5 Buying ────────────────────────────────────────────────────────────────────────────────────

export const buyNow = (listingId: PublicId, body: BuyRequest, idempotencyKey: string) =>
  post<SellMoreOrder>(`/sell-more/market/${enc(listingId)}/buy`, body, idempotencyKey);
export const makeOffer = (listingId: PublicId, body: MakeOfferRequest, idempotencyKey: string) =>
  post<Offer>(`/sell-more/market/${enc(listingId)}/offers`, body, idempotencyKey);
export const listOffers = (query: OffersQuery) => get<Paginated<Offer>>("/sell-more/offers", query);
export const getOffer = (id: PublicId) => get<Offer>(`/sell-more/offers/${enc(id)}`);
export const counterOffer = (id: PublicId, body: { version: number; priceMinor: number; note?: string }, idempotencyKey: string) =>
  post<Offer>(`/sell-more/offers/${enc(id)}/counter`, body, idempotencyKey);
export const acceptOffer = (id: PublicId, body: { version: number; expectedTotalMinor: number }, idempotencyKey: string) =>
  post<SellMoreOrder>(`/sell-more/offers/${enc(id)}/accept`, body, idempotencyKey);
export const declineOffer = (id: PublicId, body: { version: number; reason?: string }, idempotencyKey: string) =>
  post<Offer>(`/sell-more/offers/${enc(id)}/decline`, body, idempotencyKey);
export const withdrawOffer = (id: PublicId, body: { version: number }, idempotencyKey: string) =>
  post<Offer>(`/sell-more/offers/${enc(id)}/withdraw`, body, idempotencyKey);

export const listThreads = (query: { role?: TradeRole; siteId?: SiteId; page?: number }) =>
  get<Paginated<Thread>>("/sell-more/threads", query);
export const getThread = (id: PublicId, query: { before?: string } = {}) => get<Thread>(`/sell-more/threads/${enc(id)}`, query);
export const askQuestion = (listingId: PublicId, body: { siteId: SiteId; text: string }, idempotencyKey: string) =>
  post<Thread>(`/sell-more/market/${enc(listingId)}/question`, body, idempotencyKey);
export const sendMessage = (threadId: PublicId, body: { text: string }, idempotencyKey: string) =>
  post<unknown>(`/sell-more/threads/${enc(threadId)}/messages`, body, idempotencyKey);
export const markThreadRead = (threadId: PublicId) => post<unknown>(`/sell-more/threads/${enc(threadId)}/read`);

// ─── B.6 Orders ────────────────────────────────────────────────────────────────────────────────────

export const listOrders = (query: OrdersQuery) => get<OrdersResponse>("/sell-more/orders", query);
export const getOrder = (id: PublicId) => get<SellMoreOrder>(`/sell-more/orders/${enc(id)}`);

const orderPost =
  <Body extends object>(step: string) =>
  (id: PublicId, body: Body, idempotencyKey: string) =>
    post<SellMoreOrder>(`/sell-more/orders/${enc(id)}/${step}`, body, idempotencyKey);

/** `agreedFrom` and `agreedTo` ("HH:mm") are svforb's (SM7). */
export const confirmOrder = orderPost<{ version: number; agreedFor?: string; agreedFrom?: string; agreedTo?: string }>("confirm");
export const declineOrder = orderPost<{ version: number; reason?: string }>("decline");
export const markCollected = orderPost<{ version: number }>("collected");
export const markDispatched = orderPost<{ version: number; carrier?: string; tracking?: string }>("dispatched");
export const markDelivered = orderPost<{ version: number }>("delivered");
export const recordReturns = orderPost<ReturnsRequest>("returns");
export const receiveOrder = orderPost<ReceiveRequest>("receive");
export const rejectDelivery = orderPost<RejectDeliveryRequest>("reject");
export const cancelOrder = orderPost<{ version: number; reason: string }>("cancel");
export const saveInvoice = (
  id: PublicId,
  body: { version: number; number: string; terms: string; documentId: PublicId },
) => put<SellMoreOrder>(`/sell-more/orders/${enc(id)}/invoice`, body);
export const previewReceive = (id: PublicId, body: { acceptedQuantity: number; format: ReceiveRequest["format"] }) =>
  post<ReceivePreview>(`/sell-more/orders/${enc(id)}/receive/preview`, body);

// ─── B.7 Fees ──────────────────────────────────────────────────────────────────────────────────────

export const getFees = (query: { month?: string } = {}) => get<SellMoreFees>("/sell-more/fees", query);
export const listFeeCharges = (query: { page?: number } = {}) => get<Paginated<FeeCharge>>("/sell-more/fees/charges", query);
export const payFeesNow = (idempotencyKey: string) => post<SellMoreFees>("/sell-more/fees/pay-now", undefined, idempotencyKey);

// ─── B.8 Leftovers and recalls ─────────────────────────────────────────────────────────────────────

const leftover = (id: PublicId, step = "") => `/sell-more/listings/${enc(id)}/leftover${step}`;
export const getLeftover = (id: PublicId) => get<Leftover>(leftover(id));
export const sellAgain = (id: PublicId, body: SellAgainRequest, idempotencyKey: string) =>
  post<SellerListing>(leftover(id, "/sell-again"), body, idempotencyKey);
export const leftoverToSavers = (id: PublicId, body: LeftoverSaversRequest, idempotencyKey: string) =>
  post<{ prefillToken: string; saversListing: unknown }>(leftover(id, "/savers"), body, idempotencyKey);
/**
 * Starts the Savers listing with the details of the leftover stock. The contract says the answer "opens B06", not how;
 * the web form opens saved drafts, so the draft is made here with the token that ties it to this stock (svforb SM9 takes
 * `prefillToken` on `POST /savers/listings`). The stock moves when that draft is published.
 */
export async function startSaversListing(answer: { prefillToken: string; saversListing: unknown }): Promise<{ id: PublicId; siteId?: SiteId }> {
  const details = answer.saversListing && typeof answer.saversListing === "object" ? answer.saversListing : {};
  return post<{ id: PublicId; siteId?: SiteId }>("/savers/listings", { ...details, prefillToken: answer.prefillToken });
}
export const donateLeftover = (id: PublicId, body: LeftoverDonateRequest, idempotencyKey: string) =>
  post<{ foodListingId: string | number }>(leftover(id, "/donate"), body, idempotencyKey);
export const recordLeftover = (id: PublicId, body: LeftoverRecordRequest, idempotencyKey: string) =>
  post<unknown>(leftover(id, "/record"), body, idempotencyKey);

export const previewRecall = (body: { productId: PublicId; batchNumber: string }) =>
  post<RecallPreview>("/sell-more/recalls/preview", body);
export const createRecall = (body: RecallRequest, idempotencyKey: string) =>
  post<SellMoreRecall>("/sell-more/recalls", body, idempotencyKey);
export const listRecalls = async (query: { role: TradeRole; page?: number }) =>
  pageOf(await get<RowsResponse<SellMoreRecall>>("/sell-more/recalls", query));
export const getRecall = (id: PublicId) => get<SellMoreRecall>(`/sell-more/recalls/${enc(id)}`);
export const acknowledgeRecall = (id: PublicId, idempotencyKey: string) =>
  post<SellMoreRecall>(`/sell-more/recalls/${enc(id)}/acknowledge`, undefined, idempotencyKey);
export const addRecallUpdate = (id: PublicId, body: { text: string }, idempotencyKey: string) =>
  post<SellMoreRecall>(`/sell-more/recalls/${enc(id)}/updates`, body, idempotencyKey);

// ─── B.9 Reports ───────────────────────────────────────────────────────────────────────────────────

export const getReportOverview = (query: ReportQuery) => get<ReportOverview>("/sell-more/reports/overview", query);
export const getReport = <S extends ReportSection>(section: S, query: ReportQuery & { page?: number; pageSize?: number }) =>
  get<ReportResponse<S>>(`/sell-more/reports/${section}`, query);
/** Path (with query) for `downloadSellMoreCsv`. */
export const reportExportPath = (section: ReportSection, query: ReportQuery) =>
  `/sell-more/reports/${section}.csv${toQueryString(query)}`;

// ─── §C Platform admin ─────────────────────────────────────────────────────────────────────────────

const admin = "/admin/sell-more";
type AdminListQuery = { q?: string; status?: string; page?: number; pageSize?: number };
type Reason = { reason: string };

export const getSellMoreAdminOverview = (query: AdminOverviewQuery) => get<SellMoreAdminOverview>(`${admin}/overview`, query);
export const adminOverviewExportPath = (query: AdminOverviewQuery) => `${admin}/overview.csv${toQueryString(query)}`;
export const adminTopSellersExportPath = (query: AdminOverviewQuery) => `${admin}/top-sellers.csv${toQueryString(query)}`;
export const listSellMoreBusinesses = (query: AdminListQuery) => get<AdminBusinessesResponse>(`${admin}/businesses`, query);
export const getSellMoreBusiness = (orgId: number) => get<AdminBusiness>(`${admin}/businesses/${orgId}`);
export type BusinessDecision = "approve" | "reject" | "suspend" | "unsuspend";
export const decideSellMoreBusiness = (orgId: number, decision: BusinessDecision, body: Reason) =>
  post<AdminBusiness>(`${admin}/businesses/${orgId}/${decision}`, body);

/** `savingHidden` is svforb's (SM11): the listings behind the health check "Savings claims hidden by flags". */
export const listSellMoreAdminListings = (query: AdminListQuery & { savingHidden?: boolean }) =>
  get<Paginated<AdminListing>>(`${admin}/listings`, query);
export const removeSellMoreListing = (id: PublicId, body: Reason) =>
  post<AdminListing>(`${admin}/listings/${enc(id)}/remove`, body);
/**
 * The contract writes `GET …/saving-flags` right after `/listings/:id/remove`; `…` is read as `/admin/sell-more`, as in
 * the `…/charges` and `…/markets` lines.
 */
export const listSavingFlags = async (query: AdminListQuery = {}) =>
  pageOf(await get<RowsResponse<SavingFlag>>(`${admin}/saving-flags`, query));
export const resolveSavingFlag = (id: PublicId, body: Reason & { decision: "HIDE" | "KEEP" }) =>
  post<unknown>(`${admin}/saving-flags/${enc(id)}/resolve`, body);

/** `check` is svforb's (SM11): the orders behind a health check. */
export const listSellMoreAdminOrders = (query: AdminListQuery & { check?: AdminOrderCheck }) =>
  get<Paginated<AdminOrderRow>>(`${admin}/orders`, query);
export const getSellMoreAdminOrder = (id: PublicId) => get<AdminOrder>(`${admin}/orders/${enc(id)}`);
export const listSellMoreAdminRecalls = async (query: AdminListQuery = {}) =>
  pageOf(await get<RowsResponse<AdminRecall>>(`${admin}/recalls`, query));
export const createSellMoreAdminRecall = (body: RecallRequest & { organisationId: number }, idempotencyKey: string) =>
  post<AdminRecall>(`${admin}/recalls`, body, idempotencyKey);
/** The three below are svforb's (SM9); the contract only has the list and the POST. */
export const previewSellMoreAdminRecall = (body: { organisationId: number; productId: PublicId; batchNumber: string }) =>
  post<RecallPreview>(`${admin}/recalls/preview`, body);
export const getSellMoreAdminRecall = (id: PublicId) => get<AdminRecall>(`${admin}/recalls/${enc(id)}`);
export const addSellMoreAdminRecallUpdate = (id: PublicId, body: { text: string }, idempotencyKey: string) =>
  post<AdminRecall>(`${admin}/recalls/${enc(id)}/updates`, body, idempotencyKey);

export const listSellMoreCharges = (query: AdminListQuery) => get<Paginated<AdminCharge>>(`${admin}/charges`, query);
export type ChargeDecision = "retry" | "waive" | "credit";
export const decideSellMoreCharge = (
  id: PublicId,
  decision: ChargeDecision,
  body: Reason & { amountMinor?: number },
  idempotencyKey: string,
) => post<AdminCharge>(`${admin}/charges/${enc(id)}/${decision}`, body, idempotencyKey);

export const listSellMoreMarkets = async () => rowsOf(await get<RowsResponse<SellMoreMarket>>(`${admin}/markets`));
export const getSellMoreMarket = (code: string) => get<SellMoreMarket>(`${admin}/markets/${enc(code)}/settings`);
export const saveSellMoreMarket = (code: string, body: MarketSettingsRequest) =>
  post<SellMoreMarket>(`${admin}/markets/${enc(code)}/settings`, body);
export const getSellMoreMarketHistory = async (code: string) =>
  rowsOf(await get<RowsResponse<SettingsChange>>(`${admin}/markets/${enc(code)}/history`));
export const addSellMoreMarket = (body: AddMarketRequest) => post<SellMoreMarket>(`${admin}/markets`, body);
export const listFeeOverrides = async () => rowsOf(await get<RowsResponse<FeeOverride>>(`${admin}/overrides`));
export const saveOrgSellMoreTerms = (orgId: number, body: OrgTermsRequest) =>
  post<unknown>(`/admin/organisations/${orgId}/sell-more-terms`, body);
