/**
 * Saveful Savers strings that have no design screen (BASE_PROMPT §2: one copy file, listed for sign-off).
 *
 * Strings copied from the design HTML live in the screens themselves. Everything here comes from the
 * milestone text, the svforb handoff notes (docs/savers/api/*.md), copy the app already ships, or is a
 * DRAFT written for this build. Nothing here is approved for release until content signs it off.
 * Source tags: [milestone], [api/Sx], [app] (already shipped), [DRAFT].
 */
export const saversCopy = {
  /** [milestone] BA0 task 5 fallback. */
  genericError: 'Something went wrong. Please try again.',
  /** [app] Shared generic not-found (the app's 404 message). */
  notFound: "We couldn't find what you're looking for.",
  /** [app] Offline / axios network error. */
  offline: 'Unable to reach the server. Please check your internet connection and try again.',
  /** [app] Retry button (existing app label). */
  retry: 'Try again',

  errors: {
    /** [api/S3, S4, S5] */
    marketNotLive: "Saveful Savers isn't available here yet",
    /** [api/S4, S5] */
    moduleOff: 'Switch on Saveful Savers for this site first',
    /** [milestone] BA4 task 2 */
    versionConflict: 'This listing changed. Review and try again.',
    /** [api/S11] */
    remainingNotEligible: 'You can list this again once the collection window has ended.',
    /** [api/S5, S11] "Only N left." */
    insufficientStock: (available: number) => `Only ${available} left.`,
    /** [api/S5] "At least N" */
    qtyBelowCommitted: (minimum: number) => `At least ${minimum}`,
    /** [api/S5] "Discount must be at least N%" */
    discountTooLow: (percent: string) => `Discount must be at least ${percent}`,
  },

  sitePicker: {
    /** [app] Make Food Count site picker. */
    title: 'Choose a site',
    /** [app] Accessibility label of the header site pill. */
    pillLabel: (siteName: string) => `Site: ${siteName}. Change site`,
  },

  header: {
    /** Design B00/B11 header. */
    title: 'Saveful Savers',
    back: 'Back',
  },

  /** B01 Home card. */
  homeCard: {
    /** [milestone] BA1 task 1: button before activation. */
    setUp: 'Set up Savers',
  },

  /** B00 activation states and step actions with no design. */
  activation: {
    /** [api/S4] */
    suspendedTitle: 'Your Saveful Savers account is paused',
    /** [DRAFT] */
    suspendedBody: 'Contact Saveful support to find out more.',
    /** [DRAFT] Shown after the server refuses a change (403 / SAVERS_VIEW_ONLY). */
    readOnly: 'Only your head office can change this setup.',
    /** [DRAFT] */
    active: 'Saveful Savers is active.',
    /** [DRAFT] */
    goToSavers: 'Go to Saveful Savers',
    /** [DRAFT] business details `missing` keys. */
    businessMissing: {
      name: 'Add your business name',
      address: 'Add your business address',
      abn: 'Add your ABN',
    } as const,
    /** [DRAFT] */
    updateDetails: 'Update details',
    /** [DRAFT] payout step TODO. */
    payoutStart: 'Set up payouts',
    /** [api/S4] payout step VERIFY. */
    payoutContinue: 'Continue with Stripe',
    /** [api/S4] */
    payoutVerifying: 'Verifying…',
    /** [DRAFT] after the 30 s wait, extends api/S4 "We'll let you know". */
    payoutWait: "Stripe is still checking your details. We'll let you know when it's done.",
    /** [DRAFT] */
    foodSafetyAction: 'Complete declaration',
    /** [DRAFT] */
    sitesNone: 'Choose the sites that will sell on Saveful Savers',
    /** [DRAFT] */
    sitesAction: 'Choose sites',
    /** [DRAFT] sites `missing` keys (saversOff: api/S2). */
    siteMissing: {
      geolocation: "Add the site's location",
      timezone: "Add the site's timezone",
      collectionHours: 'Add collection hours',
      collectionInstructions: 'Add collection instructions',
      state: "We couldn't find the state from the site's address",
      market: "Saveful Savers isn't available here yet",
      saversOff: 'Saveful Savers is switched off for this site',
    } as const,
    /** [DRAFT] */
    editSite: 'Edit site',
  },

  /** B00 backup card row (CONTRACT B.10). */
  backupCard: {
    /** [milestone] BA1 task 5 */
    title: 'Backup card for business charges',
    /** [DRAFT] from the milestone's explanation. */
    body: "Only used if your payouts can't cover a business charge after 30 days.",
    /** [DRAFT] */
    none: 'No card saved',
    /** [milestone] "Add / change card" */
    add: 'Add card',
    change: 'Change card',
    /** [api/S4] "Visa •••• 4242, expires 12/30" */
    saved: (brand: string, last4: string, expiry: string | null) =>
      expiry ? `${brand} •••• ${last4}, expires ${expiry}` : `${brand} •••• ${last4}`,
    /** [DRAFT] label for brand `au_becs_debit`. */
    directDebit: 'Direct debit',
  },

  /** B00 step 3 form (no design). */
  foodSafety: {
    /** [DRAFT] */
    registrationLabel: (state: string) => `Food business registration number (${state})`,
    /** [DRAFT] */
    registrationRequired: 'Enter a registration number',
    /** [DRAFT] */
    chooseSitesFirst: 'Choose your sites first. We ask for a registration number for each state you sell in.',
    /** [DRAFT] */
    insurance: 'We hold public and product liability insurance.',
    /**
     * [DRAFT — legal wording not approved; NEEDS_FROM_OTHERS §3 "Approved food safety wording"].
     * Sent to the API as `declarationText`, exactly as shown.
     */
    declaration:
      'We follow the food safety rules that apply where we sell, and we only list food that is safe to eat.',
    /** [DRAFT] */
    save: 'Save',
  },

  /** B00 step 4 form (no design). */
  sites: {
    /** [DRAFT] */
    intro: 'Choose the sites that will sell on Saveful Savers.',
    /** [DRAFT] */
    none: 'No sites found.',
    /** [DRAFT] */
    save: 'Save',
  },

  /** B04A/B04B/B04C parts with no design (BA2). */
  products: {
    /** [DRAFT] B04A has no search box in the design; mirrors B04B "Search your saved items". */
    searchBags: 'Search your saved bags',
    /** [DRAFT] */
    noResults: 'No saved products match your search.',
    /** [DRAFT] archive action and confirm modal (milestone BA2 task 3). */
    archive: 'Archive product',
    archiveTitle: 'Archive this product?',
    archiveBody: "It won't appear in your saved products any more.",
    archiveConfirm: 'Archive',
    cancel: 'Cancel',
    /** [DRAFT] net weight input unit hint. */
    grams: 'g',
    /** [DRAFT] B04C "Saved" confirmation. */
    saved: 'Product saved.',
  },

  /** B05–B08 parts with no design (BA3). */
  listing: {
    /** [design B04C label] storage is required by CONTRACT B.3 create but B05 has no field. */
    storage: 'Storage',
    /** [DRAFT] */
    required: 'This field is required',
    /** [DRAFT] items need allergens or "None" (CONTRACT B.3). */
    allergensRequired: 'Choose the allergens, or None',
    /** [DRAFT] */
    typicalPlaceholder: 'Add an item',
    /** [DRAFT] */
    add: 'Add',
    /** [DRAFT] */
    changePhoto: 'Change photo',
    /** [DRAFT] */
    photoFailed: "We couldn't upload that photo. Please try again.",
    /** [DRAFT] milestone BA3 task 2 field without design. */
    maxPerCustomer: 'Max per customer',
    /** [DRAFT] */
    availableFrom: 'Available from',
    /** [DRAFT] */
    now: 'Now',
    /** [DRAFT] window picker rows. */
    windowDate: 'Date',
    windowStart: 'Starts',
    windowEnd: 'Ends',
    /** [app] picker buttons. */
    cancel: 'Cancel',
    done: 'Done',
    /** [DRAFT] */
    chooseWindow: 'Choose a collection window',
    /** [DRAFT] */
    chooseDate: 'Choose a date',
    /** [DRAFT] */
    useByTime: 'Use-by time',
    /** [DRAFT] client checks that mirror server codes (BA3 task 2). */
    priceRequired: 'Enter a price',
    /** [design B05C] shows the rest of the allergens. */
    moreAllergens: 'More',
    saverBelowReference: 'The Saver price must be lower than the normal price.',
    windowOrder: 'The collection window must end after it starts.',
    /** [DRAFT] server codes on publish/create without approved copy. */
    invalidPrice: 'Check the Saver price.',
    invalidQuantity: 'Choose a quantity from 1 to 999.',
    invalidWindow: 'Check the collection window.',
    /** [SPEC §5 R-LST] "collection window can't run past the use-by" */
    windowAfterUseBy: "The collection window can't run past the use-by.",
    declarationRequired: 'Tick the declaration to publish.',
    notActivated: 'Finish setting up Saveful Savers before you list food.',
    payoutNotReady: "Your payout account isn't verified yet.",
    reviewSetup: 'Review setup',
    /** [DRAFT] accessibility labels of the quantity stepper. */
    decreaseQuantity: 'Decrease quantity',
    increaseQuantity: 'Increase quantity',
    /** [DRAFT] warning OUTSIDE_COLLECTION_HOURS (never blocks). */
    outsideHours: "This window is outside the site's collection hours.",
    /** [DRAFT] B08 for a SCHEDULED listing (no design). */
    scheduledTitle: (kindLabel: string) => `Your ${kindLabel} is scheduled`,
    scheduledBody: (when: string) => `It goes live ${when}.`,
  },

  /** B09 / B10 / B10.1 parts with no design (BA4). */
  manage: {
    /** [DRAFT] status chips the design doesn't show (Live / tab names are design). */
    status: {
      DRAFT: 'Draft',
      WITHDRAWN: 'Withdrawn',
      REMOVED: 'Removed',
    } as Record<string, string>,
    /** [DRAFT] card line when units are reserved (design shows "3 sold, 2 remaining"). */
    soldReservedRemaining: (sold: number, reserved: number, remaining: number) =>
      `${sold} sold, ${reserved} reserved, ${remaining} remaining`,
    /** [DRAFT] */
    emptyTab: 'Nothing here yet.',
    /** [DRAFT] B10 actions without design. */
    resume: 'Resume listing',
    resumeBody: 'Show it to customers again.',
    pausedByModule: 'Saveful Savers is switched off for this site',
    pausedBySaveful: 'Paused by Saveful. Contact support.',
    pausedStoreClosed: 'Paused because Savers was closed for the day.',
    duplicate: 'Duplicate listing',
    duplicateBody: 'Make a copy to list again.',
    remaining: 'Remaining food',
    remainingBody: 'Relist, donate or close the food that is left.',
    recall: 'Recall a batch',
    recallBody: 'Remove food from sale and refund customers.',
    withdrawTitle: 'Withdraw unsold food?',
    withdrawBody: 'Customers will no longer see it. Paid orders stay.',
    withdrawConfirm: 'Withdraw',
    cancel: 'Cancel',
    saved: 'Changes saved.',
    /** [DRAFT] "Available quantity" left empty. */
    quantityRequired: 'Enter how many are available. Use 0 if there are none left.',
    /** B10 unit words for "Remove the N remaining items." (design uses items; bags for Saver Bags). */
    unit: (kind: 'BAG' | 'ITEM', n: number) => (kind === 'BAG' ? (n === 1 ? 'bag' : 'bags') : n === 1 ? 'item' : 'items'),
  },

  /** B10.1 parts with no design (BA4). */
  closeToday: {
    /** [DRAFT] reasons other than the design's "Closing early". */
    reasons: { RAN_OUT: 'Ran out of food', EMERGENCY: 'Emergency', OTHER: 'Other' } as Record<string, string>,
    note: 'Note for Saveful',
    /** [DRAFT] milestone BA4: estimated fee charged to the business (red). */
    feeEstimate: 'Estimated fees charged to you',
    /** [DRAFT] singular / zero variants of the design sentences. */
    oneOrder: '1 paid order will be cancelled and fully refunded. Customers are told straight away.',
    noOrders: 'No paid orders need refunding today.',
    oneListing: '1 live listing will be paused',
    closeNoOrders: 'Close Savers for today',
    closeOneOrder: 'Close and refund 1 order',
    /** [DRAFT] success screen (milestone: lists refunded orders count). */
    doneTitle: 'Savers is closed for today',
    doneBody: (orders: number, listings: number) =>
      `${orders} ${orders === 1 ? 'order' : 'orders'} refunded. ${listings} ${listings === 1 ? 'listing' : 'listings'} paused.`,
    backToSavers: 'Back to Saveful Savers',
    /** [DRAFT] staff (403) */
    notAllowed: 'Only a site admin can close Savers for today.',
  },

  /** B11–B15 parts with no design (BA5). */
  collections: {
    /** [DRAFT] Just collected by staff handover (design shows the swipe variant). */
    handedOverAt: (time: string) => `Handed over at ${time}`,
    /** [DRAFT] */
    noOrders: 'No orders to collect on this day.',
    /** [DRAFT] B11.1 empty */
    nothingAfterWindow: 'No late arrivals or no-shows.',
    /** [DRAFT] allow-late chooser */
    allowLateTitle: 'Allow late collection for',
    minutes: (m: number) => `${m} min`,
    lateUntil: (time: string) => `Can collect until ${time}`,
    graceOver: 'Grace period over',
    /** [DRAFT] code / state errors (brief §10.1: each its own clear message) */
    codeInvalid: "That code doesn't match an order. Check the six digits and try again.",
    codeWrongSite: 'This code is for another of your sites.',
    codeLocked: (time: string) => `Too many wrong codes. Code entry is locked until ${time}.`,
    codeLockedLater: 'Too many wrong codes. Code entry is locked for now. Please try again later.',
    alreadyCollected: 'This order has already been collected.',
    orderCancelled: 'This order was cancelled.',
    orderRefunded: 'This order was refunded.',
    noShowFinal: 'This order was marked as a no-show. The code no longer works.',
    notInWindow: "It isn't collection time for this order.",
    /** [DRAFT] B13 input label (design: "Six-digit code from the customer’s order" is the helper). */
    digit: (n: number) => `Digit ${n}`,
  },

  /** B16 / B24 / recall parts with no design (BA6). */
  remaining: {
    /** [api/S11] tick for no-show food */
    noShowTick: 'I have checked it is still available and safe',
    /** [DRAFT] */
    noShowUnits: (n: number) => `${n} more from no-shows`,
    /** [DRAFT] donate sheet */
    donateTitle: 'Donate through Saveful Connect',
    units: 'Units',
    weight: 'Total weight (kg)',
    pickupWindow: 'Pickup window',
    /** [DRAFT, R-CON-01 confirmation wording not approved] */
    donateDeclaration:
      'I confirm the food, quantity and weight are right, it can be collected in this window, and it is safe to eat.',
    donateSubmit: 'Donate',
    donated: 'Donated. Charities can now see it in Saveful Connect.',
    /** [api/S11] close outcomes */
    outcomes: { DISCARDED: 'Thrown away', WITHDRAWN_TO_RETAIL: 'Back on the shelf', OTHER: 'Other' } as Record<string, string>,
    /** [DRAFT] */
    closeTitle: 'What happened to the food?',
    note: 'Note',
    closeSubmit: 'Close listing',
    closed: 'Listing closed.',
    cancel: 'Cancel',
  },

  issues: {
    /** [design B24 / CONTRACT C12.2] reason labels */
    reasons: {
      NOT_AS_DESCRIBED: 'Food not as described',
      MISSING_ITEMS: 'Missing item',
      QUALITY_OR_SAFETY: 'Quality or food safety',
      SHOP_CLOSED_OR_NOT_FOUND: "Shop closed or couldn't find my order",
      OTHER: 'Something else',
    } as Record<string, string>,
    /** [api/S11] */
    waiting: 'Waiting for Saveful',
    /** [DRAFT] the design's percentage needs the order total, which the API does not send. */
    suggested: (amount: string) => `Saveful suggests a refund of ${amount}.`,
    /** [DRAFT] */
    acceptTitle: 'Accept this refund?',
    acceptBody: 'Saveful will refund the customer.',
    acceptConfirm: 'Accept refund',
    replied: 'Reply sent.',
    accepted: 'Refund accepted. Saveful will finish it.',
    noneOpen: 'No open issues.',
    noneResolved: 'No resolved issues yet.',
    notAllowed: 'Only a site admin can see customer issues.',
    yourReplyLabel: 'Your reply',
    /** [DRAFT] B11 link card to B24 */
    linkTitle: 'Customer issues',
    linkLine: 'Reply to problems customers reported.',
    photo: (n: number) => `Photo ${n}`,
    close: 'Close',
  },

  recall: {
    /** [DRAFT] whole recall form (no design) */
    title: 'Recall a batch',
    intro: 'Takes this batch off sale, refunds orders not yet collected and alerts everyone who bought it.',
    batch: 'Batch number',
    reason: 'Reason',
    instructions: 'Instructions for customers',
    submit: 'Recall batch',
    confirmTitle: 'Recall this batch?',
    confirmBody: 'Listings with this batch come off sale now, orders not yet collected are refunded, and every buyer is alerted.',
    confirm: 'Recall',
    done: (orders: number, listings: number, cancelled: number) =>
      `${orders} orders alerted, ${listings} listings removed, ${cancelled} orders refunded.`,
    notAllowed: 'Only a site admin can recall a batch.',
  },

  /** Make Food Count: Saveful Savers line (BA7 task 5, api/S11 "savers block"). */
  mfc: {
    /** [api/S11] */
    title: 'Saveful Savers',
    label: 'Food saved through Savers (sold and donated). Sold food is not food loss.',
    about: (kg: string) => `about ${kg}`,
    unknownWeight: (n: number) => `plus ${n} ${n === 1 ? 'item' : 'items'} without a known weight`,
    /** [DRAFT] row labels */
    sold: 'Sold to customers',
    donated: 'Donated',
    discarded: 'Discarded',
    noShows: 'No-shows',
    bySite: 'By site',
  },

  /** B17–B23 parts with no design (BA7). */
  insights: {
    /** [DRAFT] */
    allSites: 'All sites',
    lastMonth: 'Last month',
    notAllowed: 'Only a site admin can see Savers insights.',
    multiSiteOnly: 'All sites is for organisations with more than one site.',
    bestWindow: (window: string, pct: string) => `${window} is your best collection window, with ${pct} of food sold.`,
    noBest: 'Nothing was listed in this period.',
    status: { PARTIALLY_REFUNDED: 'Partly refunded', ADJUSTED: 'Adjusted' } as Record<string, string>,
    commission: 'Saveful commission',
    adjustments: 'Refunds and adjustments',
    donatedInPeriod: (amount: string, recipient: string) =>
      `Saveful donated ${amount} from its commission on your sales in this period to ${recipient}.`,
    exportFailed: "We couldn't export the file. Please try again.",
    noRows: 'Nothing in this period yet.',
    entryTitle: 'Savers Insights',
    /** [DRAFT] BA11 period and kind filters. */
    thisMonth: 'This month',
    last7: 'Last 7 days',
    last30: 'Last 30 days',
    custom: 'Custom dates',
    periodTitle: 'Period',
    kindTitle: 'Food type',
    closeList: 'Close list',
    from: 'From',
    to: 'To',
    apply: 'Apply',
    customInvalid: 'Choose an end date on or after the start date.',
    customTooLong: 'Choose a period of one year or less.',
    kindAll: 'Bags and items',
    kindBag: 'Saver Bags',
    kindItem: 'Saver Items',
  },

  /** Account → notification settings: Savers section (BA8 task 2, no design). */
  notificationPrefs: {
    /** [DRAFT] */
    title: 'Saveful Savers',
    intro: 'Choose how we tell you about Savers orders and listings.',
    types: {
      SAVERS_NEW_ORDER: 'New orders',
      SAVERS_ORDER_CANCELLED: 'Orders cancelled',
      SAVERS_WINDOW_STARTING: 'Collection window starting',
      SAVERS_NO_SHOW: 'No-shows',
      SAVERS_ISSUE_RAISED: 'Customer issues',
      SAVERS_PAYOUT_FAILED: 'Payout problems',
      /** [api/S5] push title "Listing about to end" */
      SAVERS_LISTING_EXPIRING: 'Listing about to end',
      /** [api/S4] push title "Verification status changed" */
      SAVERS_VERIFICATION_CHANGED: 'Verification status changed',
      SAVERS_RECURRING_CONFIRM: 'Repeat listings to confirm',
    } as Record<string, string>,
    channels: { PUSH: 'Push', EMAIL: 'Email', BOTH: 'Both', OFF: 'Off' } as Record<string, string>,
    saveFailed: "We couldn't save that change. Please try again.",
  },

  /** BA9: site defaults, recurring listings, bulk listing (no design: every string here needs sign-off). */
  defaults: {
    /** [DRAFT] */
    title: 'Site defaults',
    intro: 'Used to fill in new listings for this site. You can still change them on each listing.',
    windowStart: 'Default collection start',
    windowEnd: 'Default collection end',
    instructions: 'Collection instructions',
    save: 'Save defaults',
    saved: 'Defaults saved.',
    link: 'Set site defaults',
    notAllowed: 'Only a site admin can change site defaults.',
  },
  recurring: {
    /** [DRAFT] */
    link: 'Repeat this listing',
    editLink: 'Edit repeat',
    title: 'Repeat this listing',
    intro: 'We make a draft 24 hours before each collection. You confirm it, or it goes live by itself with auto-publish.',
    days: 'Days',
    dayNames: { MON: 'Mon', TUE: 'Tue', WED: 'Wed', THU: 'Thu', FRI: 'Fri', SAT: 'Sat', SUN: 'Sun' } as Record<string, string>,
    window: 'Collection window',
    foodDateOffset: 'Food date (days after collection)',
    autoPublish: 'Publish automatically',
    autoPublishHint: 'Needs the food safety confirmation below, renewed every 7 days.',
    declaration: 'I confirm the food listed will be accurate, safe to eat and stored correctly.',
    save: 'Save repeat',
    saved: 'Repeat saved.',
    delete: 'Stop repeating',
    deleteTitle: 'Stop repeating this listing?',
    deleteBody: 'No more drafts will be made. Drafts waiting for confirmation are removed.',
    deleteConfirm: 'Stop',
    cancel: 'Cancel',
    next: (when: string) => `Next draft: ${when}`,
    blocked: 'Auto-publish is paused until you renew the food safety confirmation.',
    renew: 'Renew confirmation',
    renewed: 'Confirmation renewed for 7 days.',
    paused: 'Paused',
    active: 'Repeating',
    /** confirm sheet (push SAVERS_RECURRING_CONFIRM; api/S14 push copy is itself DRAFT) */
    confirmTitle: 'Confirm repeat listing',
    reasonConfirm: "Confirm it's ready to go out, or it won't be listed.",
    reasonExpired: 'Auto-publish is paused until you renew the weekly food safety confirmation.',
    reasonFailed: "We couldn't publish it automatically. Check it, then confirm, or it won't be listed.",
    confirm: 'Confirm listing',
    skipped: 'This draft is no longer available. It was skipped or already handled.',
    /** [DRAFT] BA11 list of repeating listings. */
    listTitle: 'Repeating listings',
    listIntro: 'Listings that make a new draft on the days you chose.',
    listLink: 'Repeating listings',
    listEmpty: 'No repeating listings yet. Use "Repeat this listing" when you publish.',
    autoPublishOn: 'Publishes automatically',
    autoPublishOff: 'You confirm each one',
  },
  bulk: {
    /** [DRAFT] */
    start: 'List several',
    select: (n: number) => `Continue with ${n}`,
    cancelSelect: 'Cancel',
    title: 'List several products',
    intro: 'One collection window for all. Set each price and quantity.',
    referencePrice: 'Normal price',
    saverPrice: 'Saver price',
    quantity: 'Quantity',
    publish: (n: number) => `Publish ${n} ${n === 1 ? 'listing' : 'listings'}`,
    listed: 'Listed',
    result: (ok: number, failed: number) =>
      failed === 0 ? `${ok} ${ok === 1 ? 'listing' : 'listings'} published.` : `${ok} published, ${failed} need changes.`,
    remove: 'Remove',
    maxRows: 'You can list up to 50 products at once.',
  },

  /** BA11: head office shared product library (R-PRD-04, no design). */
  library: {
    /** [DRAFT] B05 tick under "Save for future listings". */
    shareWithAllSites: 'Share with all sites',
    shareHint: 'Every site can list it from My Products and set its own price and quantity.',
    /** [DRAFT] B04A/B04B card badge for a shared library product. */
    sharedBadge: 'All sites',
    /** [DRAFT] B04C note for a shared product seen by someone who isn't head office. */
    headOfficeOnly: 'This product is shared by head office. Only head office can change or archive it.',
    /** [DRAFT] 403 on create: not head office. */
    notHeadOffice: 'Only head office can add to the shared library. Untick "Share with all sites" to save it for this site.',
  },

  /** B02 states with no design. */
  home: {
    /** [api/S4] push text (itself a draft). */
    verificationLost:
      'Your payout account needs attention. New Saveful Savers listings are paused until it is verified again.',
    /** [DRAFT] */
    termsChanged: 'The Saveful Savers terms have changed. Accept them to keep listing.',
    /** [DRAFT] */
    reviewSetup: 'Review setup',
    /** [api/S2] */
    moduleOff: 'Saveful Savers is switched off for this site',
    /** [DRAFT] singular of the design's "{n} orders awaiting collection". */
    oneOrderAwaiting: '1 order awaiting collection',
  },
} as const;
