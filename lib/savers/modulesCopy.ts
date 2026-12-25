/**
 * Copy for D07 Sites & modules (PF3, enterprise portal) and D06 Plan & modules (PF5, platform admin).
 * `D07` / `D06` / `MODULES_TABLE` are verbatim from docs/savers/design/desktop/code/D0{6,7}-*.html; `S16` is the copy
 * written in docs/savers/api/S16.md. Everything marked [DRAFT] has no design and awaits sign-off.
 */

/** Shared by D06 and D07: the "Modules by site" table (verbatim). */
export const MODULES_TABLE = {
  title: "Modules by site",
  site: "Site",
  savers: "Saveful Savers",
  connect: "Saveful Connect",
  mfc: "Make Food Count",
  monthly: "Monthly fee",
  allSites: (n: number) => `All sites (${n})`,
  on: (n: number) => `${n} on`,
  wholeOrg: "Switch on for the whole organisation",
  orgSavers: "Savers",
  orgConnect: "Connect",
  orgMfc: "Make Food Count",
  sellMore: "Sell More",
  onLabel: "On",
} as const;

/** D07 Sites & modules (verbatim). */
export const D07 = {
  breadcrumbDashboard: "Dashboard",
  breadcrumbSites: "Sites",
  breadcrumbModules: "Modules",
  title: "Sites & modules",
  subtitle: "Switch modules on or off for your sites. Your agreed prices are set by Saveful.",
  save: "Save changes",
  bannerTitle: "Monthly fees change from the next month",
  bannerBody:
    "Switching Saveful Savers off hides that site’s listings straight away. Orders already paid must still be collected or refunded.",
  monthlyFee: "Monthly fee",
  saversCard: "Saveful Savers",
  connectCard: "Saveful Connect",
  mfcCard: "Make Food Count",
  sitesOf: (on: number, total: number) => `${on} of ${total} sites`,
  perSite: (price: string) => `${price} per site`,
  perSiteWithMfc: (price: string, both: string) => `${price} per site, ${both} with MFC`,
  /** Under Saveful Savers when the organisation has a rate of its own (SG1). */
  commissionAgreed: (pct: string) => `${pct} commission agreed`,
  /** Under the fee when the API sends the sites-only subtotal (SG1). */
  feeSplit: (sites: string, sellMore: string) => `${sites} sites + ${sellMore} Sell More`,
  sellMoreTitle: "Sell More",
  sellMoreLead: "Organisation-wide: any site can list stock or buy.",
  sellMoreFee: (fee: string) => `${fee} a month.`,
  sellMoreTail: "Buyers pay nothing.",
  downloadExcel: "Download Excel",
} as const;

/** [DRAFT] D07 strings with no design. */
export const D07_DRAFT = {
  link: "Modules",
  off: "Off",
  priceNotSet: "Price not set",
  /** Under Saveful Savers when no rate of its own was agreed. */
  commissionMarket: (pct: string) => `${pct} commission`,
  feesFrom: (date: string) => `fees from ${date}`,
  inclSellMore: (fee: string) => `includes ${fee} Sell More`,
  unsaved: "You have unsaved changes. The monthly fee is recalculated when you save.",
  saving: "Saving…",
  saved: "Changes saved. The monthly fee has been recalculated.",
  saversOffTitle: (n: number) =>
    n === 1 ? "Saveful Savers will be switched off at 1 site" : `Saveful Savers will be switched off at ${n} sites`,
  saversOffOrgTitle: "Saveful Savers will be switched off for the whole organisation",
  saversOffBody:
    "Listings at those sites are hidden as soon as you save. Orders already paid must still be collected or refunded.",
  viewOnly: "You can view modules. Only your organisation's Super Admin can switch them.",
  noAccess: "Only your organisation's Super Admin or Enterprise Admin can see modules.",
  enterpriseOnly: "Modules are managed here for enterprise organisations only.",
  loadError: "We couldn't load your modules. Please try again.",
  saveError: "We couldn't save your changes. Please try again.",
  siteGone: "One of those sites is no longer in your organisation. The list has been reloaded.",
  billingIssue: "Your Saveful plan needs attention before modules can change. Check Plans & billing.",
  switchLabel: (module: string, site: string) => `${module} at ${site}`,
  orgSwitchLabel: (module: string) => `${module} for the whole organisation`,
  sellMoreReadOnly: "Sell More is set up with Saveful.",
  excelFile: "sites-and-modules",
  excelSheet: "Modules by site",
  keepIt: "Keep it",
} as const;

/** Module billing copy from docs/savers/api/S16.md (shown under MODULES billing). */
export const S16 = {
  chargedNow: (amount: string) => `Charged ${amount} now for the rest of this month`,
  offOn: (module: string, date: string) => `${module} switches off on ${date}`,
} as const;

/** D06 Plan & modules (verbatim). */
export const D06 = {
  crumbDashboard: "Dashboard",
  crumbOrganisations: "Organisations",
  enterprise: "Enterprise",
  sites: (n: number) => `${n} ${n === 1 ? "site" : "sites"}`,
  tab: "Plan & modules",
  cancel: "Cancel",
  save: "Save changes",
  pricesTitle: "Enterprise prices (per site, per month, ex GST)",
  connect: "Saveful Connect",
  mfc: "Make Food Count",
  both: "Both at one site",
  perSite: "per site",
  commission: "Savers commission",
  percentSuffix: "%",
  appliesFrom: "Price applies from",
  monthlyFee: "Monthly fee",
  perMonthFrom: (date: string) => `per month from ${date}, ex GST`,
  now: (amount: string) => `(now ${amount}).`,
  noPartMonth: "No part-month charges.",
  lineBoth: (n: number, price: string) => `${n} ${n === 1 ? "site" : "sites"} with both modules × ${price}`,
  lineMfc: (n: number, price: string) => `${n} ${n === 1 ? "site" : "sites"} Make Food Count only × ${price}`,
  lineConnect: (n: number, price: string) => `${n} ${n === 1 ? "site" : "sites"} Saveful Connect only × ${price}`,
  lineSavers: (n: number) => `Savers at ${n} ${n === 1 ? "site" : "sites"}`,
  /** "18 % (market rate 20%)" */
  marketRate: (pct: string) => `(market rate ${pct})`,
  ofSales: (pct: string) => `${pct} of sales`,
  sellMoreTitle: "Sell More",
  sellMoreAgreed: (fee: string, credited: boolean, commission: string, onboarding: string) =>
    `Organisation-wide. Agreed: ${fee} a month${credited ? " credited against commission" : ""}; commission ${commission}; onboarding fee ${onboarding}.`,
  auditNote: "Changes are written to the Platform Audit Log",
} as const;

/** [DRAFT] D06 strings with no design (billing code, billing model, past due, reason dialogs, prices form). */
export const D06_DRAFT = {
  loadError: "We couldn't load this organisation's plan and modules.",
  notSavers: "Plan & modules is available once this organisation is on Saveful for Business.",
  priceNotSet: "Price not set",
  marketRate: "market rate",
  inclSellMore: (fee: string) => `includes ${fee} Sell More`,
  sellMoreNoTerms: "Organisation-wide. No terms agreed yet.",
  editTerms: "Edit terms",
  hideTerms: "Hide terms",
  termsFee: "Monthly fee",
  termsCredited: "Credited against commission",
  termsCommission: "Commission %",
  termsOnboarding: "Onboarding fee",
  scheduled: (date: string) => `Scheduled from ${date}`,
  invalidAmount: "Enter an amount, for example 79 or 79.50.",
  invalidPercent: "Enter a percentage between 0 and 100.",
  unsaved: "Unsaved changes",
  nothingToSave: "Nothing to save.",
  reasonTitle: "Save plan & modules",
  reasonBody: "Say why you're making this change. It's written to the Platform Audit Log.",
  reasonLabel: "Reason",
  reasonPlaceholder: "e.g. New agreement signed on 12 Dec",
  confirmSave: "Save changes",
  saved: "Saved. Prices apply from the date chosen; switches apply now.",
  saveError: "We couldn't save. Please try again.",
  /** The switches saved but the prices call failed: what is saved, and that the prices still need saving. */
  partlySaved: "The module switches were saved. The prices were not: your changes are still here, so save again.",
  invalidPrice: "Saveful couldn't accept these prices.",
  siteGone: "A site is no longer in this organisation. The list has been reloaded.",
  // Billing code (per site, S16)
  billingCode: "Billing code",
  billingCodeNone: "None",
  editCode: "Edit",
  codeTitle: (site: string) => `Billing code for ${site}`,
  codeBody: "Shown on this site's line of the monthly invoice. Leave empty to clear it. No charge is made.",
  codeHint: "Up to 40 characters.",
  codeTooLong: "Use 40 characters or fewer.",
  codeSave: "Save billing code",
  codeSaved: "Billing code saved.",
  // Billing model, admin opt-in, past due (S16)
  billingTitle: "Billing",
  modelPlan: "On a plan",
  modelModules: "Billed per site",
  modelPlanBody: "This organisation pays for its plan. The monthly fee above is for information only.",
  modelModulesBody: "Each site is billed for its modules on one invoice at the start of each month.",
  moveToModules: "Move to module billing",
  moveTitle: "Move to module billing",
  moveBody:
    "The plan keeps running until the 1st of next month. From then each site is billed for its modules, and unused plan time is credited on the first invoice.",
  moved: (date: string) => `Moved to module billing. Per-site billing starts on ${date}.`,
  alreadyModules: "This organisation is already billed per site.",
  unavailable: {
    TRIALING: "The organisation is still on its free trial.",
    PAST_DUE: "The organisation has an unpaid invoice. It needs to be settled first.",
    NOT_CARD_BILLED: "The organisation is invoiced offline, so it can't be moved to card billing here.",
    PRICES_INCOMPLETE: "Set a price for every site first.",
    CURRENCY_MISMATCH: "The prices are in a different currency from the subscription.",
    NO_SUBSCRIPTION: "The organisation has no subscription.",
    NOT_ACTIVE: "The organisation's subscription isn't active.",
  } as Record<string, string>,
  moveError: "We couldn't move this organisation to module billing.",
  pastDue: "Past due",
  pastDueBody: (amount: string, since: string, attempts: number) =>
    `${amount} unpaid since ${since} · ${attempts} ${attempts === 1 ? "payment attempt" : "payment attempts"}`,
  paidUp: "Payments up to date",
} as const;
