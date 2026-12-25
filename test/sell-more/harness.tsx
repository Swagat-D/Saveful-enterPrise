/**
 * Sell More screens over MSW, inside the real workspace. Each test file mocks `next/navigation` with
 * `@/test/savers/navMock` and turns the switch on by mocking `@/lib/sellMoreFlag`. Answers follow CONTRACT §B.
 */
import type { ReactElement } from "react";
import { render } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import taxonomy from "@/docs/savers/contracts/fixtures/business/taxonomy.json";
import { SellMoreWorkspaceProvider, type SellMoreWorkspaceProps } from "@/components/sell-more/SellMoreWorkspace";
import type {
  Leftover,
  Lot,
  MarketCard,
  MarketListing,
  Offer,
  Party,
  Quantity,
  SellMoreOrder,
  SellerListing,
  SellMoreSetup,
  Thread,
} from "@/lib/sellMoreTypes";
import { API, server } from "@/test/msw/server";

export const cartons = (n: number, per = 12): Quantity => ({ units: n * per, cartons: n, pallets: null, label: `${n} cartons` });

export const SETUP: SellMoreSetup = {
  status: "APPROVED",
  reason: null,
  moduleOn: true,
  canSell: true,
  canBuy: true,
  roles: { seller: true, buyer: true },
  businessType: "MANUFACTURER",
  descriptionPreview: "Victorian dairy manufacturer",
  steps: [
    { key: "BUSINESS_DETAILS", state: "DONE", message: null },
    { key: "BUSINESS_TYPE", state: "DONE", message: null },
    { key: "FOOD_REGISTRATION", state: "DONE", message: null },
    { key: "PAYMENT_CARD", state: "DONE", message: null },
    { key: "TERMS", state: "DONE", message: null },
  ],
  terms: { version: "2026-12", url: "https://example.test/terms", accepted: true },
  fees: {
    commission: { calc: "FLAT", rateBps: 1000, tiers: [] },
    monthlyFeeMinor: 9900,
    onboardingFeeMinor: 0,
    minimumOrderMinor: 25000,
    savingLimitPercent: 70,
    invoicedMonthly: false,
    currency: "AUD",
  },
  sites: [{ siteId: 1, name: "Port Melbourne", state: "VIC", ready: true, missing: [] }],
  blockers: [],
  actions: ["EDIT_SETUP", "MANAGE_MEMBERS", "SAVE_CARD"],
  contactName: "Jo Taylor",
  contactPhone: "03 9555 0142",
  contactEmail: "jo@example.test",
  abn: "51824753556",
  foodRegistrations: [{ state: "VIC", number: "R-100" }],
};

/** `hidden`: the API sends no name at all. */
export const HIDDEN_SELLER: Party = {
  hidden: true,
  name: null,
  description: "Victorian dairy manufacturer",
  businessType: "MANUFACTURER",
  suburb: "Dandenong",
  state: "VIC",
  verified: true,
};
export const SELLER: Party = { ...HIDDEN_SELLER, hidden: false, name: "Fresh Valley Dairy", description: "Manufacturer" };

export const CARD: MarketCard = {
  id: "lst_1",
  title: "Greek Yoghurt 1 kg",
  imageUrl: null,
  seller: HIDDEN_SELLER,
  price: { amountMinor: 1200, label: "a carton of 12" },
  available: cartons(800),
  foodDateLabel: "BB 14 Jan",
  conditionNote: null,
  storage: "CHILLED",
  savingPercent: 33,
  distanceKm: 24,
  deliveryLabel: "Collect or freight",
  canOffer: true,
  canBuyNow: true,
  currency: "AUD",
};
export const LISTING: MarketListing = {
  ...CARD,
  product: {
    id: "lst_1",
    name: "Greek Yoghurt 1 kg",
    sku: null,
    imageUrl: null,
    categoryKey: "DAIRY",
    storage: "CHILLED",
    storageNotes: "Chilled 0–4 °C",
    allergens: [],
    netWeightKg: 1,
  },
  formats: [
    { format: "CARTON", enabled: true, priceMinor: 1200, minQuantity: 10, multipleOf: null, unitsPer: 12, availableQuantity: 800, status: "ACTIVE" },
    { format: "WHOLE_LOT", enabled: true, priceMinor: 800000, minQuantity: null, multipleOf: null, unitsPer: 9600, availableQuantity: 1, status: "ACTIVE" },
  ],
  saving: { shown: true, percent: 33, comparisonType: "NORMAL_WHOLESALE", reason: null },
  minimumOrderMinor: 25000,
  resaleLimits: ["NOT_FOR_RETAIL"],
  pickup: { suburb: "Dandenong", times: "Mon–Fri, 6 am to 2 pm" },
  freightText: "Collect, or arrange freight (buyer pays)",
  storageText: "Refrigerated transport needed",
  loadingNotes: null,
  availableUntil: "2027-01-10",
  documents: [{ id: "doc_1", kind: "SPEC_SHEET", label: "Spec sheet", available: false }],
  alreadyFlagged: false,
  myOpenOfferId: null,
  sellerAnswersWithinHours: 24,
  actions: ["BUY_NOW", "OFFER", "QUESTION", "FLAG_SAVING"],
  deliveryMethods: ["BUYER_COLLECTS", "THIRD_PARTY_FREIGHT"],
  currency: "AUD",
};

export const ORDER: SellMoreOrder = {
  id: "ord_1",
  reference: "SM-1042",
  version: 3,
  role: "BUYER",
  status: "DELIVERED",
  statusLabel: "Delivered",
  other: SELLER,
  title: "Greek Yoghurt 1 kg",
  batchNumber: "L2391",
  imageUrl: null,
  quantity: cartons(40),
  format: "CARTON",
  unitPriceMinor: 1200,
  money: { goodsMinor: 48000, taxMinor: 4800, totalMinor: 52800, currency: "AUD" },
  deliveryMethod: "BUYER_COLLECTS",
  deliveryText: "16 Dec, 8:00 to 10:00 am",
  freightText: "Buyer collects",
  agreedFor: null,
  steps: [
    { key: "CONFIRMED", state: "DONE", title: "Order confirmed", detail: null },
    { key: "INVOICED", state: "DONE", title: "Invoice sent", detail: null },
    { key: "READY", state: "DONE", title: "Ready for collection", detail: null },
    { key: "DELIVERED", state: "DONE", title: "Delivered", detail: "16 Dec, 9:10 am" },
    { key: "BUYER_CONFIRMED", state: "CURRENT", title: "Buyer confirms", detail: null },
  ],
  invoice: { number: "INV-2207", terms: "14-day terms", documentId: "doc_9" },
  commission: null,
  delivery: null,
  deadline: null,
  autoConfirmsAt: "2026-12-23T06:00:00.000Z",
  threadId: "thr_1",
  recallId: null,
  currency: "AUD",
  siteTimezone: "Australia/Melbourne",
  actions: ["RECEIVE", "REJECT", "MESSAGE"],
};

export const OFFER: Offer = {
  id: "off_1",
  version: 2,
  listingId: "lst_1",
  title: "Greek Yoghurt 1 kg",
  imageUrl: null,
  other: HIDDEN_SELLER,
  quantity: cartons(30),
  format: "CARTON",
  status: "OPEN",
  turn: "BUYER",
  round: 2,
  maxRounds: 3,
  askingMinor: 36000,
  currentMinor: 33600,
  askingPriceMinor: 1200,
  currentPriceMinor: 1120,
  rounds: [
    { by: "BUYER", priceMinor: 1050, totalMinor: 31500, note: null, at: "2026-12-12T01:00:00.000Z" },
    { by: "SELLER", priceMinor: 1120, totalMinor: 33600, note: null, at: "2026-12-12T03:00:00.000Z" },
  ],
  deadline: { at: "2026-12-13T03:00:00.000Z", secondsLeft: 72000 },
  orderId: null,
  currency: "AUD",
  actions: ["ACCEPT", "COUNTER", "DECLINE"],
};

export const THREAD: Thread = {
  id: "thr_1",
  kind: "LISTING",
  title: "Greek Yoghurt 1 kg",
  other: HIDDEN_SELLER,
  unread: 0,
  lastMessage: null,
  messages: [],
  actions: ["REPLY"],
};

export const BUYER: Party = {
  hidden: false,
  name: "Harbour Wholesale",
  description: "Wholesaler",
  businessType: "WHOLESALER",
  suburb: "Port Melbourne",
  state: "VIC",
  verified: true,
};

const none = cartons(0);
export const LOT: Lot = {
  id: "lot_1",
  version: 1,
  product: LISTING.product,
  siteId: 1,
  siteName: "Port Melbourne",
  locationNote: null,
  batchNumber: "L2391",
  foodDateType: "BEST_BEFORE",
  foodDate: "2027-01-14",
  conditionNote: null,
  condition: "GOOD",
  surplusReason: "PRODUCTION_OVERRUN",
  unitsPerCarton: 12,
  cartonsPerPallet: 40,
  total: cartons(800),
  listed: none,
  sold: none,
  movedOut: none,
  available: cartons(800),
  netWeightKg: 9600,
  documents: [],
  openListingId: null,
  actions: ["EDIT", "DELETE", "CREATE_LISTING", "RECALL"],
};

/** A listing as its seller sees it. */
export const OWN_LISTING: SellerListing = {
  id: "own_1",
  version: 4,
  status: "LIVE",
  statusLabel: "Live",
  step: 4,
  lot: LOT,
  product: LOT.product,
  total: cartons(800),
  available: cartons(240),
  held: cartons(160),
  sold: cartons(400),
  foodUse: "HUMAN",
  formats: LISTING.formats,
  buyersCan: ["BUY_NOW", "OFFER"],
  minimumOrderMinor: 25000,
  platformMinimumMinor: 25000,
  comparison: { type: "NORMAL_WHOLESALE", format: "CARTON", priceMinor: 1800, genuineConfirmed: true },
  saving: LISTING.saving,
  youKeep: [{ format: "CARTON", amountMinor: 1080 }],
  availableFrom: "2026-12-12",
  availableUntil: "2027-01-10",
  pickupTimes: { days: ["MON", "TUE", "WED", "THU", "FRI"], from: "06:00", to: "14:00" },
  deliveryMethods: ["BUYER_COLLECTS"],
  freightPaidBy: "BUYER",
  loadingNotes: null,
  buyerStates: [],
  hideSellerName: true,
  hiddenDescription: "Victorian dairy manufacturer",
  resaleLimits: [],
  currency: "AUD",
  commissionText: "10% commission",
  siteTimezone: "Australia/Melbourne",
  actions: ["EDIT", "PAUSE", "END", "RECALL"],
};

export const LEFTOVER: Leftover = {
  title: "Greek Yoghurt 1 kg",
  batchNumber: "L2340",
  endedAt: "2026-12-08T03:00:00.000Z",
  listed: cartons(800),
  soldAndDelivered: cartons(640),
  inOpenOrders: none,
  cancelledOrReturned: none,
  leftOver: cartons(160),
  weightKg: 1920,
  foodDate: "2027-01-02",
  foodDateType: "BEST_BEFORE",
  unitsPerCarton: 12,
  netWeightKg: 1,
  siteTimezone: "Australia/Melbourne",
  resaleLimits: [],
  options: [
    { key: "SELL_AGAIN", available: true, reasons: [] },
    { key: "SAVERS", available: false, reasons: ["Switch on Saveful Savers for a site first."] },
    { key: "CONNECT", available: true, reasons: [] },
    { key: "RECORD", available: true, reasons: [] },
  ],
  handled: [],
};

export const paged = <Row,>(rows: Row[]) => ({ rows, pagination: { page: 1, pageSize: 25, total: rows.length, totalPages: 1 } });

export function renderSellMore(
  ui: ReactElement,
  { setup = SETUP, ...props }: Partial<Omit<SellMoreWorkspaceProps, "children">> & { setup?: SellMoreSetup } = {},
) {
  server.use(
    http.get(`${API}/sell-more/setup`, () => HttpResponse.json(setup)),
    http.get(`${API}/savers/taxonomy`, () => HttpResponse.json(taxonomy.response200)),
  );
  return render(
    <SellMoreWorkspaceProvider basePath="/business/sell-more" homeHref="/business/home" orgId={1} orgName="Green Leaf Catering" {...props}>
      {ui}
    </SellMoreWorkspaceProvider>,
  );
}
