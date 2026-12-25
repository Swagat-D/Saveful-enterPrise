/**
 * Sell More text that has no client design, in one file so it can be signed off in one go. Text copied from the
 * client's screens (D06–D11, M01–M17B) lives in the screens themselves, as in Savers.
 *
 * EVERYTHING here is [DRAFT] until the client approves it, except lines tagged [spec] (docs/savers/sell-more) or [app]
 * (already shipped). Wording is kept the same as in the business app (`src/services/sellMore/copy.ts`).
 */
import type { BusinessType, SellMoreErrorCode } from "@/lib/sellMoreTypes";

const errorText = {
  SELL_MORE_INVALID_QUANTITY: "Check the quantity.",
  SELL_MORE_INVALID_PRICE: "Check the price.",
  SELL_MORE_INVALID_DATES: "Check the dates.",
  SELL_MORE_BELOW_MINIMUM: "This is below the minimum order value.",
  SELL_MORE_PACKAGING_REQUIRED: "Add how many products are in a carton and how many cartons are on a pallet.",
  SELL_MORE_DECLARATION_REQUIRED: "Tick the box to confirm before you continue.",
  SELL_MORE_RESALE_LIMIT_REQUIRED: "Accept the resale restriction before you continue.",
  SELL_MORE_REASON_REQUIRED: "Give a reason.",
  SELL_MORE_CONTACT_IN_TEXT:
    "Please take out phone numbers, email addresses and web addresses. You can share them once the order is confirmed. Your text is still here.",
  SELL_MORE_FILE_NOT_ALLOWED: "This file can’t be used. Choose a PDF, JPEG or PNG of up to 10 MB.",
  SELL_MORE_IDEMPOTENCY_KEY_REQUIRED: "Something went wrong. Please try again.",
  SELL_MORE_NOT_APPROVED: "Your business isn’t approved for Sell More yet.",
  SELL_MORE_SUSPENDED: "Sell More is paused for your business. Contact Saveful to find out more.",
  SELL_MORE_MODULE_OFF: "Sell More is switched off for your business. Contact Saveful to ask for it.",
  SELL_MORE_VIEW_ONLY: "You can look at Sell More but not make changes. Ask your head office if you need to.",
  SELL_MORE_NO_PERMISSION: "You don’t have permission to do this. Ask your head office to turn it on for you.",
  SELL_MORE_TERMS_REQUIRED: "Your business needs to accept the current Sell More terms first.",
  SELL_MORE_CARD_REQUIRED: "Your business needs a saved payment card first.",
  SELL_MORE_FEES_OVERDUE: "A Saveful fee is overdue. Pay it to keep selling.",
  SELL_MORE_MARKET_NOT_LIVE: "Sell More isn’t available in your area yet.",
  SELL_MORE_NOT_FOUND: "We couldn’t find this. It may have been removed, or it belongs to another business.",
  SELL_MORE_VERSION_CONFLICT: "This was changed by someone else. Check the latest details, then try again.",
  SELL_MORE_IDEMPOTENCY_CONFLICT: "This was already sent with different details. Check the page, then try again.",
  SELL_MORE_INSUFFICIENT_STOCK: "There isn’t enough stock left for this.",
  SELL_MORE_PRICE_CHANGED: "The price has changed. Check the new total before you continue.",
  SELL_MORE_NOT_AVAILABLE: "This listing is no longer available.",
  SELL_MORE_OWN_LISTING: "This is your own listing, so you can’t buy it.",
  SELL_MORE_REGION_NOT_ALLOWED: "The seller doesn’t sell to your state.",
  SELL_MORE_OFFER_EXISTS: "You already have an open offer on this listing.",
  SELL_MORE_OPEN_LIMIT: "You have too many open requests and offers. Wait for an answer, or withdraw one.",
  SELL_MORE_NOT_YOUR_TURN: "It’s the other business’s turn to answer.",
  SELL_MORE_NO_ROUNDS_LEFT: "There are no counter-offers left. You can accept or decline.",
  SELL_MORE_EXPIRED: "The time to answer has passed.",
  SELL_MORE_WRONG_STATUS: "This has moved on, so that can’t be done any more. The page now shows the latest.",
  SELL_MORE_DUPLICATE_BATCH: "This batch is already in your inventory for this site.",
  SELL_MORE_LOT_IN_USE: "This stock has been listed, so it can’t be removed or lowered below what is listed or sold.",
  SELL_MORE_LEFTOVER_NOT_READY: "You can handle leftover stock once the listing has ended.",
  SELL_MORE_FEE_NOT_SET: "Sell More fees aren’t set for your area yet. Contact Saveful.",
  SELL_MORE_RATE_LIMITED: "That was a lot of tries. Wait a moment, then try again.",
} satisfies Record<SellMoreErrorCode, string>;

export const BUSINESS_TYPE_LABELS: Record<BusinessType, string> = {
  GROWER: "Grower",
  MANUFACTURER: "Manufacturer",
  WHOLESALER: "Wholesaler",
  DISTRIBUTOR: "Distributor",
  RETAILER: "Retailer",
  FOOD_SERVICE: "Food service",
  BIOENERGY: "Bioenergy",
  FOOD_RECOVERY: "Food recovery",
  OTHER: "Other",
};

export const sellMoreCopy = {
  /** [app] */
  genericError: "Something went wrong. Please try again.",
  /** [app] */
  notFound: "We couldn’t find what you’re looking for.",
  /** [app] */
  offline: "Unable to reach the server. Please check your internet connection and try again.",
  /** [app] */
  retry: "Try again",
  outOfDate: "We couldn’t refresh this page, so it may be out of date.",
  exportFailed: "We couldn’t export the file. Please try again.",
  cancel: "Cancel",
  close: "Close",
  back: "Back",
  save: "Save",
  saved: "Saved",
  saving: "Saving…",
  remove: "Remove",
  required: "Required",
  optional: "(optional)",
  site: "Site",
  allSites: "All sites",
  searchPlaceholder: "Search",
  previous: "Previous",
  next: "Next",
  pageOf: (page: number, pages: number) => `Page ${page} of ${pages}`,
  hiddenSeller: "The name shows once an order is confirmed.",

  errors: {
    ...errorText,
    belowMinimumOf: (amount: string) => `The minimum order is ${amount}.`,
    rateLimitedFor: (seconds: number) =>
      seconds < 60
        ? `That was a lot of tries. Try again in ${Math.max(1, Math.ceil(seconds))} seconds.`
        : `That was a lot of tries. Try again in ${Math.ceil(seconds / 60)} ${Math.ceil(seconds / 60) === 1 ? "minute" : "minutes"}.`,
  },

  /** Sections of the workspace bar on every Sell More page. */
  nav: {
    label: "Sell More",
    overview: "Overview",
    market: "Marketplace",
    inventory: "My Inventory",
    listings: "My Listings",
    offers: "Offers & enquiries",
    orders: "Orders",
    recalls: "Recalls",
    setup: "Setup",
    people: "People",
  },

  /** D07 and D06: switching Sell More, and its terms. */
  modules: {
    bannerBody: "Sell More works for the whole organisation. Prices for your sites are set by Saveful.",
    monthlyFee: (fee: string) => `${fee} a month, credited against`,
    noMonthlyFee: "No monthly fee,",
    onTitle: "Sell More will be switched on when you save",
    onNoCharge: "Nothing is charged today.",
    onFee: (fee: string, date: string) =>
      `The ${fee} monthly fee can start on ${date} at the earliest, and only once Saveful has approved you to sell.`,
    onFeeNoDate: (fee: string) => `The ${fee} monthly fee starts only once Saveful has approved you to sell.`,
    onNoFee: "There is no monthly fee.",
    onCommission: (rate: string) => `Commission is ${rate} of goods sold, charged when a buyer confirms delivery. Buyers pay nothing.`,
    offTitle: "Sell More will be switched off when you save",
    offBody: "Your live listings are paused and your people can’t list stock. Orders that are already confirmed continue.",
    offChecking: "Checking your live listings…",
    offNone: "You have no live listings.",
    offCount: (n: number) => (n === 1 ? "1 live listing will be paused:" : `${n} live listings will be paused:`),
    offMore: (n: number) => `and ${n} more`,
    termsFrom: "Sell More terms apply from",
    termsFromHint: "Saved together with the prices, so they start on the same date.",
    termsScheduled: (date: string) => `New terms start on ${date}`,
    invoiced: "Invoiced monthly",
  },

  /** Single-site businesses ask Saveful for the module; it is sent as a normal enquiry. */
  ask: {
    title: "Sell surplus stock to other businesses",
    body: "Sell More is a marketplace for verified food businesses. Buying is free. To sell, ask Saveful to switch it on.",
    button: "Ask Saveful to switch on Sell More",
    dialogBody: "We’ll use the details of your account. Someone from Saveful will contact you.",
    name: "Your name",
    business: "Business",
    mobile: "Mobile*",
    mobileMissing: "Enter a mobile number so Saveful can reach you.",
    when: "When can we call you?*",
    windows: { ASAP: "As soon as possible", MORNING: "Morning", AFTERNOON: "Afternoon", ANY_TIME: "Any time" } as Record<string, string>,
    note: "Anything you’d like us to know? (optional)",
    send: "Send request",
    sending: "Sending…",
    sentTitle: "Request sent",
    sentBody: "Saveful has your request and will contact you. You can set up your business for Sell More in the meantime.",
    failed: "We couldn’t send your request. Please try again. What you typed is still here.",
    done: "Done",
    message: (sites: number | null) =>
      `Request to switch on the Sell More module (sent from the portal).${sites ? ` Number of sites: ${sites}.` : ""}`,
  },

  /** Pages that stand in for a screen the person can’t use. */
  gate: {
    unavailableTitle: "Sell More isn’t available for your account",
    unavailableBody: "Sell More is for food businesses that buy and sell surplus stock with each other.",
    noSiteTitle: "No site to work with yet",
    noSiteBody: "Ask your head office to give you a site, then come back here.",
    noneTitle: "Set up Sell More first",
    noneBody: "Tell us about your business. Saveful approves every business before it can buy or sell.",
    noneStaffBody: "Your head office needs to set up Sell More before you can use it.",
    pendingTitle: "Waiting for approval",
    pendingBody: "Saveful is checking your business. We’ll let you know as soon as it’s approved.",
    rejectedTitle: "Your application needs a change",
    rejectedBody: "Open the setup to see what Saveful needs.",
    suspendedTitle: "Sell More is paused for your business",
    suspendedBody: "You can still finish orders that are already confirmed. Contact Saveful to find out more.",
    moduleOffTitle: "Selling is switched off for your business",
    moduleOffBody: "You can still buy surplus stock.",
    noSellTitle: "You can’t sell for this business yet",
    noSellBody: "Ask your head office to turn on “Can sell” for you.",
    noBuyTitle: "You can’t buy for this business yet",
    noBuyBody: "Ask your head office to turn on “Can buy” for you.",
    openSetup: "Go to setup",
    askSaveful: "Ask Saveful to switch on Sell More",
    contact: "Contact Saveful",
    viewOnly: "You can look at Sell More but not make changes.",
  },
};
