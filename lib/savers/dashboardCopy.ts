/**
 * Savers dashboard text (PF1). Strings marked [D01]/[D02]/[D03] are copied word for word from
 * docs/savers/design/desktop/code/D0x-*.html. Strings marked [DRAFT] have no design and need sign-off
 * (listed in the PF1 report). Reused app strings live in `saversCopy` (lib/savers/copy.ts).
 */
import type { DashboardPeriod, DashboardTab } from "@/lib/savers/dashboard";
import type { InsightsSitesSort, PaymentStatus } from "@/lib/saversTypes";

export const DASHBOARD_COPY = {
  /** [D01] */
  title: "Saveful Savers",
  subtitle: "Sales, collections and food saved across your sites.",
  exportCsv: "Export CSV",
  listFood: "List food",
  tabs: {
    overview: "Overview",
    payments: "Sales & payouts",
    sites: "Sites",
    listings: "Listings",
    customers: "Customers",
    donated: "Food donated",
  } satisfies Record<DashboardTab, string>,
  tabsLabel: "Saveful Savers dashboard",
  /** [D01] "Dashboard / Saveful Savers", [D02] "… / Sales & payouts", [D03] "… / Sites" */
  breadcrumb: (tab?: string) => ["Dashboard", "Saveful Savers", ...(tab ? [tab] : [])].join(" / "),

  filters: {
    /** [D01] */
    period: "Period",
    site: "Site",
    stateTerritory: "State / territory",
    category: "Category",
    listingType: "Listing type",
    all: "All",
    allSites: (n: number) => `All sites (${n})`,
    bagsAndItems: "Bags & items",
    /** [D02] */
    status: "Status",
    allStatuses: "All statuses",
    /** [D03] */
    sortBy: "Sort by",
    /** [D01] "Last 30 days"; the other periods follow the same pattern [DRAFT]. */
    periods: {
      today: "Today",
      "7": "Last 7 days",
      "30": "Last 30 days",
      "90": "Last 90 days",
      custom: "Custom dates",
    } satisfies Record<DashboardPeriod, string>,
    /** [DRAFT] */
    from: "From",
    to: "To",
    bags: "Bags",
    items: "Items",
    /** Same labels as components/network/FilterBar.tsx (R-RPT-14). */
    group: "Group",
    cluster: "Cluster",
    territory: "Territory",
    reset: "Reset",
    label: "Filter the Savers dashboard",
  },

  overview: {
    /** [D01] */
    grossSales: "Gross sales",
    netEarnings: "Net earnings",
    netEarningsSub: "After fees & commission",
    unitsSold: "Units sold",
    unitsSoldSub: (pct: string, listed: string) => `${pct} of ${listed} listed`,
    collected: "Collected",
    /** [D01] "25 no-shows · 12 cancelled" */
    collectedSub: (noShows: number, noShowText: string, cancelledText: string) =>
      `${noShowText} ${noShows === 1 ? "no-show" : "no-shows"} · ${cancelledText} cancelled`,
    uniqueBuyers: "Unique buyers",
    repeatSub: (pct: string) => `${pct} repeat`,
    foodSaved: "Food saved",
    donatedAfter: (kg: string) => `+${kg} donated after`,
    /** [D01] "+$2,460 vs prior 30 days ↗" */
    delta: (signedAmount: string, days: number, up: boolean) =>
      `${signedAmount} vs prior ${days === 1 ? "day" : `${days} days`} ${up ? "↗" : "↘"}`,
    foodByOutcome: "Food by outcome",
    outcomes: {
      soldToCustomers: "Sold to customers",
      soldToBusinesses: "Sold to businesses",
      donated: "Donated (Connect)",
      recorded: "Recorded (MFC)",
    },
    topSellers: "Top sellers",
    view: "View ↠",
    insightsLink: "Insights ↠",
    item: "Item",
    type: "Type",
    kinds: { BAG: "Bag", ITEM: "Item" },
    sold: "Sold",
    sales: "Sales",
    sellThrough: "Sell-through",
    needsAttention: "Needs attention",
    attention: {
      awaitingCollectionNow: "Orders awaiting collection now",
      listingsEndingWithStock: "Listings ending with stock left",
      leftoverNotDonated: "Food left over, not yet donated",
      failedPayouts: "Failed payouts",
      issuesToReply: "Customer issues to reply to",
    },
    /** [D01] */
    salesByWeek: "Sales by week",
    sellThroughByCategory: "Sell-through by category",
    /**
     * [DRAFT] Shown in their place by a server from before SG1, which has no weekly or per-category route:
     * B19 (sold by day) and B20 (bags vs items).
     */
    soldByDay: "Sold by day",
    sellThroughByType: "Sell-through by type",
    bags: "Saver Bags",
    items: "Saver Items",
  },

  payments: {
    /** [D02] */
    title: "Sales & payouts",
    subtitle: "Every Savers payment, with fees and commission shown.",
    grossSales: "Gross sales",
    processingFees: "Processing fees",
    commission: (pct: string) => `Saveful commission ${pct}`,
    refunds: "Refunds",
    netEarnings: "Net earnings",
    donationLabel: "From Saveful’s commission",
    donation: (amount: string, recipient: string, sharePct: string) =>
      `${amount} donated to ${recipient} this period. It’s ${sharePct} of Saveful’s commission on your sales, so your net earnings are not affected.`,
    payouts: "Payouts",
    payoutsText: "Start as soon as each customer swipes",
    table: "Payments",
    tableHint: "Click a row for the full breakdown",
    columns: {
      date: "Date",
      site: "Site",
      order: "Order",
      food: "Food",
      gross: "Gross",
      fees: "Fees",
      commission: "Commission",
      net: "Net",
      status: "Status",
    },
    /** [D02] pills; PARTIALLY_REFUNDED / ADJUSTED reuse the app's [DRAFT] labels. */
    status: {
      PROCESSING: "Processing",
      PAID: "Paid",
      REFUNDED: "Refunded",
      FAILED: "Failed",
      PARTIALLY_REFUNDED: "Partly refunded",
      ADJUSTED: "Adjusted",
    } satisfies Record<PaymentStatus, string>,
    noun: "payments",
    /** [DRAFT] breakdown drawer */
    breakdownTitle: (ref: string) => `Payment ${ref}`,
    adjustments: "Refunds and adjustments",
    payoutRef: "Payout reference",
    noPayoutYet: "Not paid out yet",
    /** [DRAFT] statements (CONTRACT B.11) */
    statements: "Monthly statements",
    statementsHint: "One statement per month and currency",
    month: "Month",
    currency: "Currency",
    donatedBySaveful: "Donated by Saveful",
    download: "Download CSV",
    noStatements: "No statements yet. The first one appears after your first month of Savers sales.",
  },

  sites: {
    /** [D03] */
    title: "Sites",
    subtitle: "Compare Savers results across your sites.",
    summaryLabel: "Savers this period",
    summary: (sold: number, total: number, donated: number) =>
      `${sold} of ${total} sites sold food through Savers, and ${donated} donated what was left.`,
    top: (name: string, amount: string) => `${name} sold the most (${amount}).`,
    lowest: (name: string, pct: string) =>
      `${name} has the lowest sell-through (${pct}): try smaller bags or an earlier listing time.`,
    chart: "Sales by site",
    table: "By site",
    downloadExcel: "Download Excel",
    columns: {
      site: "Site",
      sales: "Sales",
      unitsSold: "Units sold",
      sellThrough: "Sell-through",
      collected: "Collected",
      foodSaved: "Food saved",
      donated: "Donated",
      netEarnings: "Net earnings",
    },
    allSites: "All sites",
    sort: { SALES: "Sales", SELL_THROUGH: "Sell-through", FOOD_SAVED: "Food saved" } satisfies Record<
      InsightsSitesSort,
      string
    >,
    /** [DRAFT] */
    excelSheet: "By site",
  },

  listings: {
    /** [DRAFT] */
    soldByWindow: "Sold by collection window",
    listed: "Listed",
    sold: "Sold",
    soldPct: "Sold %",
    listingsTable: "Listings",
    /** GET /savers/listings takes the site only, so the table says which site(s) it shows. */
    scope: (site: string) => `Showing: ${site}. The other filters don’t change this table.`,
    allSites: "All sites",
    name: "Listing",
    site: "Site",
    window: "Collection",
    price: "Saver price",
    soldOfTotal: "Sold",
    status: "Status",
    noListings: "No listings here.",
  },

  customers: {
    /** [DRAFT] (aggregate only, R-RPT-10) */
    uniqueBuyers: "Unique buyers",
    firstTime: "First-time buyers",
    repeat: "Repeat buyers",
    avgPurchases: "Purchases per buyer",
    avgSpend: "Spend per buyer",
    ofBuyers: (pct: string) => `${pct} of buyers`,
    privacy: "Customer figures are totals only. We never show who bought what.",
  },

  donated: {
    /** [DRAFT] */
    totalKg: "Food donated",
    completed: "Donations collected",
    recipient: "Charity",
    foodType: "Food",
    units: "Units",
    weight: "Weight",
    collectedAt: "Collected",
    noun: "donations",
  },

  states: {
    /** [DRAFT] */
    notActivated: "Finish setting up Saveful Savers to see your sales and payouts here.",
    setUp: "Set up Saveful Savers",
    moduleOff: "Saveful Savers is switched off for this organisation, so there are no Savers figures to show.",
    enterpriseOnly: "Group, cluster and territory filters are only for enterprise organisations.",
    forbiddenSite: "You don’t have access to that site. Choose another site.",
  },
};
