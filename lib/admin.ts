"use client";

import { useSyncExternalStore } from "react";
import { appendAdminAudit, listAdminAudit, refreshAdminAudit } from "@/lib/adminAudit";
import { deriveState, stateName } from "@/lib/regions";
import { ApiError, getAdminAppOrganisation, getEnterprise, listAdminAppActivity, listAdminAppUsers, listAdminNetworkUsers, listAdminSites, listAllOrganisationFoodListings, listEnterprises, provisionEnterprise, setAdminOrganisationSiteStatus, uploadEnterpriseLogo, type AdminApiSiteRow, type AdminAppActivityItem, type AdminAppCollectionRow, type AdminAppListingRow, type AdminAppOrganisation, type AdminAppSite, type AdminAppUser, type AdminNetworkInvite, type AdminNetworkUser, type ApiFoodListing, type EnterpriseDetail, type EnterpriseInviteRow, type EnterpriseListItem, type ProvisionEnterpriseInput } from "@/lib/api";
import { inDateRange, liveToday, parsePeriodBounds, parsePeriodKey, periodRange, previousPeriodRange, rangeForFilters, writePeriodParams, type PeriodBounds } from "@/lib/dates";
import { calculateImpact, formatKg } from "@/lib/impact";
import { demoUsers } from "@/lib/demo";
import { demoNetworkSites, recoveryTransactions } from "@/lib/network";
import { activityStatus, formatLastActivity, isActivated } from "@/lib/networkRules";
import { foodInsights, organisationInsights } from "@/lib/insights";
import { foodCategoryFor, impactOverTime, PATHWAY_LABEL } from "@/lib/networkQuery";
import { isSiteAdminRole } from "@/lib/enterpriseRole";
import { SAVERS_ADMIN_ONLY, SAVERS_ENABLED } from "@/lib/saversFlag";
import { SELL_MORE_ADMIN_ONLY, SELL_MORE_ENABLED } from "@/lib/sellMoreFlag";
import { activityForSite } from "@/lib/siteWorkspace";
import { formatCollectionHours } from "@/lib/siteForm";
import { foodRecoveredKg, lookupLabel } from "@/lib/sitesDirectory";
import type {
  ActivityStatus,
  OrganizationSite,
  PeriodKey,
  RecoveryPathway,
  RecoveryTransaction,
  SiteLifecycleStatus,
  Weekday,
} from "@/types/enterprise";

export type OrgTypeId = "food_business" | "charity" | "farmer" | "circular";
export type ParticipationRoleId = "surplus_provider" | "surplus_receiver";
export type AdminOrgStatus = "Active" | "Prospect" | "Suspended";
export type OrgPlanId = "enterprise" | "standard";
export type OrgActivityStatus = "Active" | "Inactive";

export const ORG_TYPES: { id: OrgTypeId; label: string }[] = [
  { id: "food_business", label: "Food Business / Surplus Provider" },
  { id: "charity", label: "Charity" },
  { id: "farmer", label: "Farmer" },
  { id: "circular", label: "Circular Recovery Provider" },
];

export const ACCOUNT_STATUSES: { id: AdminOrgStatus; label: string }[] = [
  { id: "Active", label: "Active" },
  { id: "Prospect", label: "Prospect" },
  { id: "Suspended", label: "Suspended" },
];

export const ORG_PLANS: { id: OrgPlanId; label: string }[] = [
  { id: "enterprise", label: "Enterprise" },
  { id: "standard", label: "Standard" },
];

export const PARTICIPATION_ROLES: { id: ParticipationRoleId; label: string }[] = [
  { id: "surplus_provider", label: "Surplus provider" },
  { id: "surplus_receiver", label: "Surplus receiver" },
];

export const ADMIN_COUNTRIES: { id: string; name: string; timezone: string; currency: string; region?: "AU" | "IN" | "US" }[] = [
  { id: "AU", name: "Australia", timezone: "Australia/Sydney", currency: "AUD", region: "AU" },
  { id: "NZ", name: "New Zealand", timezone: "Pacific/Auckland", currency: "NZD" },
  { id: "IN", name: "India", timezone: "Asia/Kolkata", currency: "INR", region: "IN" },
  { id: "GB", name: "United Kingdom", timezone: "Europe/London", currency: "GBP" },
  { id: "US", name: "United States", timezone: "America/New_York", currency: "USD", region: "US" },
];

export const ADMIN_TIMEZONES = [
  "Australia/Sydney",
  "Australia/Melbourne",
  "Australia/Brisbane",
  "Australia/Adelaide",
  "Australia/Perth",
  "Pacific/Auckland",
  "Asia/Kolkata",
  "Europe/London",
  "America/New_York",
];

export const ADMIN_CURRENCIES = ["AUD", "NZD", "INR", "GBP", "USD"];
export const ADMIN_REGIONS = [
  { id: "AU", name: "AU" },
  { id: "IN", name: "IN" },
  { id: "US", name: "US" },
];
export const ADMIN_MEASUREMENT_UNITS = [
  { id: "METRIC", name: "METRIC" },
  { id: "IMPERIAL", name: "IMPERIAL" },
];

export function countryLabel(code: string) {
  const match = ADMIN_COUNTRIES.find((item) => item.id === code.toUpperCase() || item.name === code);
  return match?.name ?? code;
}

export function countryCode(value: string) {
  const match = ADMIN_COUNTRIES.find((item) => item.id === value.toUpperCase() || item.name === value);
  return match?.id ?? value.slice(0, 2).toUpperCase();
}

export type AdminFilters = {
  period: PeriodKey;
  from?: string;
  to?: string;
  country: string;
  state: string;
  orgType: "all" | OrgTypeId;
  role: "all" | ParticipationRoleId | "both";
  organisationId: string;
  pathway: "all" | RecoveryPathway;
  q: string;
  accountStatus: "all" | AdminOrgStatus;
  activityStatus: "all" | "active" | "inactive";
  plan: "all" | OrgPlanId;
};

export const EMPTY_ADMIN_FILTERS: AdminFilters = {
  period: "30",
  country: "all",
  state: "all",
  orgType: "all",
  role: "all",
  organisationId: "all",
  pathway: "all",
  q: "",
  accountStatus: "all",
  activityStatus: "all",
  plan: "all",
};

const PATHWAYS: RecoveryPathway[] = ["people", "livestock", "circular", "bioenergy"];

const ADMIN_PATHWAY_COLORS: Record<RecoveryPathway, string> = {
  people: "#2D5F4F",
  livestock: "#4C7C9B",
  circular: "#7C6BB0",
  bioenergy: "#E3B23C",
};

export type AdminOrganisation = {
  id: string;
  name: string;
  type: OrgTypeId;
  roles: ParticipationRoleId[];
  country: string;
  state: string;
  status: AdminOrgStatus;
  plan: OrgPlanId;
  users: number;
  source: "platform" | "seeded" | "created";
  enterpriseId?: string;
  lastLoginAt?: string | null;
  createdAt?: string | null;
};

export type AdminSite = {
  id: string;
  orgId: string;
  name: string;
  address: string;
  postcode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  status: string;
  lastActivityAt: string | null;
  createdAt?: string | null;
  siteCode?: string;
  orgName?: string;
  groupId?: string | null;
  territoryId?: string | null;
  clusterId?: string | null;
  groupLabel?: string;
  territoryLabel?: string;
  clusterLabel?: string;
  activatedAt?: string | null;
  managerName?: string | null;
  managerUserId?: string | null;
  managerPhone?: string | null;
  contactName?: string | null;
  contactEmail?: string | null;
  collectionDays?: Weekday[];
  collectionFrom?: string;
  collectionTo?: string;
  collectionInstructions?: string | null;
};

export type AdminListingClaim = {
  id: string;
  status: string;
  collectedKg: number;
  collectedAt?: string | null;
  confirmedAt?: string | null;
  claimantName?: string | null;
  collectedBy?: string | null;
  driverName?: string | null;
};

export type AdminListing = {
  id: string;
  orgId: string;
  siteId: string;
  code: string;
  food: string;
  pathway: RecoveryPathway;
  quantityKg: number;
  remainingQtyKg?: number;
  status: string;
  createdAt: string;
  pickupAddress?: string;
  pickupPostcode?: string | null;
  pickupFromTime?: string | null;
  pickupByTime?: string | null;
  bestBefore?: string | null;
  listingType?: string;
  orgName?: string;
  siteName?: string;
  items?: Array<{ name: string; totalQtyKg: number; remainingQtyKg?: number }>;
  claims?: AdminListingClaim[];
};

export type AdminCollection = {
  id: string;
  orgId: string;
  siteId: string;
  listingId: string;
  code: string;
  food: string;
  pathway: RecoveryPathway;
  quantityKg: number;
  recipientName: string;
  recipientOrgId?: string;
  status: string;
  occurredAt: string;
  claimStatus?: string;
  providerName?: string;
  siteName?: string;
  listingCode?: string;
  listingCreatedAt?: string | null;
  listingTotalKg?: number;
  listingRemainingKg?: number;
  pickupAddress?: string;
  pickupPostcode?: string | null;
  pickupFromTime?: string | null;
  pickupByTime?: string | null;
  bestBefore?: string | null;
  collectedAt?: string | null;
  driverName?: string | null;
  items?: Array<{ name: string; totalQtyKg: number }>;
};

export type AdminOrgUser = {
  id: string;
  orgId: string;
  name: string;
  email: string;
  mobile?: string | null;
  role: string;
  status: "Active" | "Invited" | "Deactivated";
  lastActiveAt: string | null;
  joinedAt?: string | null;
  /** Set on rows that are still an invitation (not yet a member). */
  invitationId?: number;
  invitationExpiresAt?: string | null;
  invitationExpired?: boolean;
  siteIds?: string[];
  groupIds?: string[];
  territoryIds?: string[];
  clusterIds?: string[];
  enterpriseWide?: boolean;
  /** Sites granted in the portal (scope grants only, not app site access). */
  scopeSiteIds?: string[];
};

export type AdminOrgProfile = {
  code: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  joinedAt: string;
  contractStart: string;
  nextReview: string;
  billing: string;
  address?: string;
  timezone?: string;
  currency?: string;
  measurementUnit?: string;
  country?: string;
  logoUrl?: string | null;
};

const ALL_ORG_DETAIL_TABS = [
  { id: "overview", label: "Overview" },
  { id: "sites", label: "Sites" },
  { id: "structure", label: "Structure" },
  { id: "users", label: "Users" },
  // PF5 (D06): hidden while both NEXT_PUBLIC_SAVERS_ENABLED and NEXT_PUBLIC_SELL_MORE_ENABLED are off.
  { id: "modules", label: "Plan & modules" },
  { id: "listings", label: "Listings" },
  { id: "collections", label: "Collections" },
  { id: "insights", label: "Insights" },
  { id: "account", label: "Account" },
  { id: "audit", label: "Support & Audit" },
] as const;

export type OrgDetailTab = (typeof ALL_ORG_DETAIL_TABS)[number]["id"];

export const ORG_DETAIL_TABS: readonly { id: OrgDetailTab; label: string }[] = ALL_ORG_DETAIL_TABS.filter(
  (item) => item.id !== "modules" || SAVERS_ENABLED || SELL_MORE_ENABLED,
);

type Overlay = Partial<Pick<AdminOrganisation, "type" | "roles" | "status" | "plan">>;

const STORAGE_KEY = "saveful_admin_org_overlay";
const CREATED_KEY = "saveful_admin_created_orgs";
const SITE_OVERLAY_KEY = "saveful_admin_site_overlay";
const listeners = new Set<() => void>();
let version = 0;
let overlay: Record<string, Overlay> = {};
let siteOverlay: Record<string, { status?: SiteLifecycleStatus }> = {};
let createdOrgs: AdminOrganisation[] = [];
let createdSites: AdminSite[] = [];
let remoteSites: AdminSite[] = [];
let remoteOrgs: AdminOrganisation[] = [];
let remoteAppOrgs: AdminOrganisation[] = [];
let remoteAppSites: AdminSite[] = [];
let remoteAppActivity: AdminActivityItem[] = [];
let remoteOrgUsers: Record<string, AdminOrgUser[]> = {};
let remoteOrgProfiles: Record<string, AdminOrgProfile> = {};
let remoteListingsByOrg: Record<string, AdminListing[]> = {};
let remoteCollectionsByOrg: Record<string, AdminCollection[]> = {};
let loaded = false;
let bootstrapped = false;
let impactLoading = false;
let loadError = "";
let refreshInFlight: Promise<AdminOrganisation[]> | null = null;

function site(
  orgId: string,
  id: string,
  name: string,
  address: string,
  status: string,
  lastActivityAt: string | null,
  siteCode?: string,
  createdAt?: string | null,
): AdminSite {
  return { id, orgId, name, address, status, lastActivityAt, siteCode, createdAt: createdAt ?? null };
}

// The API has no state field: derive each organisation's state from its sites'
// addresses / postcodes (most common state wins). Cached against the source arrays.
let stateIndexKey: unknown[] = [];
let stateIndex = new Map<string, string>();

function orgStateIndex() {
  const key = [remoteOrgs, createdOrgs, remoteAppOrgs, remoteSites, createdSites, remoteAppSites];
  if (key.every((item, index) => item === stateIndexKey[index])) return stateIndex;
  const countries = new Map<string, string>();
  for (const org of [...remoteOrgs, ...createdOrgs, ...remoteAppOrgs]) {
    if (!countries.get(org.id)) countries.set(org.id, org.country);
  }
  const tallies = new Map<string, Map<string, number>>();
  for (const row of [...remoteSites, ...createdSites, ...remoteAppSites]) {
    const state = deriveState(countries.get(row.orgId) ?? "", row.address, row.postcode);
    if (!state) continue;
    const tally = tallies.get(row.orgId) ?? new Map<string, number>();
    tally.set(state, (tally.get(state) ?? 0) + 1);
    tallies.set(row.orgId, tally);
  }
  const next = new Map<string, string>();
  for (const [orgId, tally] of tallies) {
    next.set(orgId, [...tally.entries()].sort((a, b) => b[1] - a[1])[0][0]);
  }
  stateIndex = next;
  stateIndexKey = key;
  return stateIndex;
}

function withState(org: AdminOrganisation): AdminOrganisation {
  if (org.state) return org;
  const state = orgStateIndex().get(org.id);
  return state ? { ...org, state } : org;
}

function emit() {
  version += 1;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAdminVersion() {
  return useSyncExternalStore(subscribe, () => version, () => 0);
}

export function isAdminReady() {
  return bootstrapped;
}

export function adminLoadError() {
  return loadError;
}

export function adminImpactLoading() {
  return impactLoading;
}

export function useAdminReady() {
  useAdminVersion();
  return bootstrapped;
}

function ensureLoaded() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    overlay = raw ? (JSON.parse(raw) as Record<string, Overlay>) : {};
    const createdRaw = window.localStorage.getItem(CREATED_KEY);
    const created = createdRaw ? (JSON.parse(createdRaw) as { orgs?: AdminOrganisation[]; sites?: AdminSite[] }) : {};
    createdOrgs = created.orgs ?? [];
    createdSites = created.sites ?? [];
    const siteRaw = window.localStorage.getItem(SITE_OVERLAY_KEY);
    siteOverlay = siteRaw ? (JSON.parse(siteRaw) as Record<string, { status?: SiteLifecycleStatus }>) : {};
  } catch {
    overlay = {};
    siteOverlay = {};
    createdOrgs = [];
    createdSites = [];
  }
}

function persist() {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(overlay));
  window.localStorage.setItem(CREATED_KEY, JSON.stringify({ orgs: createdOrgs, sites: createdSites }));
  window.localStorage.setItem(SITE_OVERLAY_KEY, JSON.stringify(siteOverlay));
}

export function formatEnterpriseId(id?: string | null) {
  if (!id?.trim()) return "";
  return id.replace(/-0+(\d+)\s*$/i, "-$1");
}

export function orgTypeLabel(id: OrgTypeId) {
  return ORG_TYPES.find((item) => item.id === id)?.label ?? id;
}

export function participationLabel(roles: ParticipationRoleId[]) {
  const hasProvider = roles.includes("surplus_provider");
  const hasReceiver = roles.includes("surplus_receiver");
  if (hasProvider && hasReceiver) return "Both";
  if (hasProvider) return "Surplus provider";
  if (hasReceiver) return "Surplus receiver";
  return "—";
}

const FILTER_STORE = "saveful_admin_filters";
const FILTER_PARAM_KEYS = ["period", "from", "to", "country", "state", "orgType", "role", "org", "pathway", "q", "accountStatus", "activityStatus", "plan"];
let rememberedFilters: AdminFilters | null = null;
let filterStoreLoaded = false;

function loadRememberedFilters() {
  if (filterStoreLoaded) return;
  filterStoreLoaded = true;
  if (typeof window === "undefined") return;
  try {
    const raw = window.sessionStorage.getItem(FILTER_STORE);
    rememberedFilters = raw ? cascadeAdminFilters({ ...EMPTY_ADMIN_FILTERS, ...JSON.parse(raw) }) : EMPTY_ADMIN_FILTERS;
  } catch {
    rememberedFilters = EMPTY_ADMIN_FILTERS;
  }
}

export function lastAdminFilters(): AdminFilters {
  loadRememberedFilters();
  return rememberedFilters ?? EMPTY_ADMIN_FILTERS;
}

export function rememberAdminFilters(filters: AdminFilters, announce = false) {
  rememberedFilters = cascadeAdminFilters(filters);
  if (typeof window !== "undefined") {
    window.sessionStorage.setItem(FILTER_STORE, JSON.stringify(rememberedFilters));
  }
  if (announce) emit();
}

export function isAdminDashboardPath(pathname: string) {
  return pathname === "/admin" || pathname === "/admin/dashboard";
}

export function urlHasAdminFilters(params: URLSearchParams) {
  return FILTER_PARAM_KEYS.some((key) => params.has(key));
}

export function parseAdminFilters(params: URLSearchParams): AdminFilters {
  if (!urlHasAdminFilters(params)) return lastAdminFilters();
  const period = parsePeriodKey(params.get("period"));
  const bounds = parsePeriodBounds(params);
  const orgType = params.get("orgType");
  const role = params.get("role");
  const pathway = params.get("pathway");
  const accountStatus = params.get("accountStatus");
  const activityStatus = params.get("activityStatus");
  const plan = params.get("plan");
  return cascadeAdminFilters({
    period,
    from: bounds.from,
    to: bounds.to,
    country: params.get("country") || "all",
    state: params.get("state") || "all",
    orgType: ORG_TYPES.some((item) => item.id === orgType) ? (orgType as OrgTypeId) : "all",
    role: role === "surplus_provider" || role === "surplus_receiver" || role === "both" ? role : "all",
    organisationId: params.get("org") || "all",
    pathway: PATHWAYS.includes(pathway as RecoveryPathway) ? (pathway as RecoveryPathway) : "all",
    q: params.get("q") || "",
    accountStatus: ACCOUNT_STATUSES.some((item) => item.id === accountStatus) ? (accountStatus as AdminOrgStatus) : "all",
    activityStatus: activityStatus === "active" || activityStatus === "inactive" ? activityStatus : "all",
    plan: plan === "enterprise" || plan === "standard" ? plan : "all",
  });
}

function cascadeAdminFilters(filters: AdminFilters): AdminFilters {
  const orgs = listNetworkOrganisations();
  const countryOk = filters.country === "all" || orgs.some((org) => org.country === filters.country);
  const country = countryOk ? filters.country : "all";
  const inCountry = orgs.filter((org) => country === "all" || org.country === country);
  const stateOk = filters.state === "all" || inCountry.some((org) => org.state === filters.state);
  const state = stateOk ? filters.state : "all";
  const next = { ...filters, country, state };
  if (next.organisationId !== "all" && !orgs.some((org) => org.id === next.organisationId && orgMatches({ ...next, organisationId: "all" }, org))) {
    next.organisationId = "all";
  }
  return next;
}

export function adminFiltersToQuery(filters: AdminFilters) {
  const params = new URLSearchParams();
  writePeriodParams(params, filters.period, { from: filters.from, to: filters.to });
  if (filters.country !== "all") params.set("country", filters.country);
  if (filters.state !== "all") params.set("state", filters.state);
  if (filters.orgType !== "all") params.set("orgType", filters.orgType);
  if (filters.role !== "all") params.set("role", filters.role);
  if (filters.organisationId !== "all") params.set("org", filters.organisationId);
  if (filters.pathway !== "all") params.set("pathway", filters.pathway);
  if (filters.q) params.set("q", filters.q);
  if (filters.accountStatus !== "all") params.set("accountStatus", filters.accountStatus);
  if (filters.activityStatus !== "all") params.set("activityStatus", filters.activityStatus);
  if (filters.plan !== "all") params.set("plan", filters.plan);
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function adminFilterOptions(filters: AdminFilters) {
  const all = listNetworkOrganisations();
  const inCountry = all.filter((org) => filters.country === "all" || org.country === filters.country);
  const countries = unique(all.map((org) => org.country).filter(Boolean)).sort();
  const states = new Map<string, string>();
  for (const org of inCountry) {
    if (!org.state || states.has(org.state)) continue;
    const name = stateName(org.country, org.state);
    states.set(org.state, filters.country === "all" && org.country ? `${name} · ${org.country}` : name);
  }
  return {
    countries: countries.map((id) => ({ id, name: id })),
    states: [...states.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    organisations: all
      .filter((org) => orgMatches({ ...filters, organisationId: "all" }, org))
      .map((org) => ({ id: org.id, name: org.name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    pathways: PATHWAYS.map((id) => ({ id, name: PATHWAY_LABEL[id] })),
  };
}

function unique(values: string[]) {
  return [...new Set(values)];
}

function normalizeOrgStatus(status: string | undefined): AdminOrgStatus {
  if (status === "Prospect" || status === "Onboarding") return "Prospect";
  if (status === "Suspended" || status === "Paused") return "Suspended";
  return "Active";
}

function mapAccountStatus(status: EnterpriseListItem["accountStatus"]): AdminOrgStatus {
  if (status === "ACTIVE") return "Active";
  if (status === "SUSPENDED" || status === "CLOSED") return "Suspended";
  return "Prospect";
}

function mapEnterprise(row: EnterpriseListItem): AdminOrganisation {
  return {
    id: String(row.organisationId),
    name: row.name,
    type: "food_business",
    roles: ["surplus_provider"],
    country: countryLabel(row.country),
    state: "",
    status: mapAccountStatus(row.accountStatus),
    plan: "enterprise",
    users: row.users,
    source: "platform",
    enterpriseId: row.enterpriseId,
    lastLoginAt: row.lastLoginAt ?? null,
    createdAt: row.createdAt ?? null,
  };
}

function mapAppOrgType(type?: string | null): OrgTypeId {
  const value = (type ?? "").toUpperCase();
  if (value.includes("CHARITY")) return "charity";
  if (value.includes("FARMER")) return "farmer";
  if (value.includes("CIRCULAR")) return "circular";
  return "food_business";
}

function rolesForAppOrgType(type: OrgTypeId): ParticipationRoleId[] {
  if (type === "charity" || type === "farmer") return ["surplus_receiver"];
  if (type === "circular") return ["surplus_receiver", "surplus_provider"];
  return ["surplus_provider"];
}

function mapAppOrganisation(row: AdminAppOrganisation): AdminOrganisation {
  const type = mapAppOrgType(row.organisationType);
  return {
    id: String(row.id),
    name: row.name,
    type,
    roles: rolesForAppOrgType(type),
    country: countryLabel(row.region ?? ""),
    state: "",
    status: "Active",
    plan: "standard",
    users: row.users,
    source: "platform",
    createdAt: row.createdAt ?? null,
  };
}

function mapAppSite(row: AdminAppSite): AdminSite {
  return {
    id: String(row.id),
    orgId: String(row.organisationId),
    name: row.name,
    address: row.address,
    postcode: row.postcode ?? null,
    status: row.isActive ? "Active" : "Deactivated",
    lastActivityAt: row.lastActivityAt ?? null,
    createdAt: row.createdAt ?? null,
  };
}

function storeAppNetwork(payload: {
  users?: AdminAppUser[];
  organisations?: AdminAppOrganisation[];
  sites?: AdminAppSite[];
}) {
  const organisations = payload.organisations?.length
    ? payload.organisations
    : [...new Map((payload.users ?? []).map((user) => [user.organisationId, user])).values()].map((user) => ({
        id: user.organisationId,
        name: user.organisationName,
        organisationType: user.organisationType,
        organisationTypeLabel: user.organisationTypeLabel,
        region: user.region,
        createdAt: user.organisationCreatedAt ?? user.createdAt ?? null,
        users: (payload.users ?? []).filter((row) => row.organisationId === user.organisationId).length,
        siteCount: 0,
        activeSiteCount: 0,
      }));
  const enterpriseIds = new Set(remoteOrgs.map((org) => org.id));
  const nextOrgs = organisations.map(mapAppOrganisation).filter((org) => !enterpriseIds.has(org.id));
  if (!nextOrgs.length && remoteAppOrgs.length) return;
  remoteAppOrgs = nextOrgs;
  const nextSites = (payload.sites ?? [])
    .map(mapAppSite)
    .filter((site) => remoteAppOrgs.some((org) => org.id === site.orgId));
  if (nextSites.length || !remoteAppSites.length) remoteAppSites = nextSites;
}

function appActivityHref(organisationId: string) {
  return `/admin/app-users/${organisationId}`;
}

function storeAppActivity(rows: AdminAppActivityItem[] | undefined, users: AdminAppUser[]) {
  if (!rows?.length && !users.length && remoteAppActivity.length) return;
  if (rows?.length) {
    remoteAppActivity = rows.map((row) => ({
      id: row.id,
      at: row.at,
      kind: row.kind,
      detail: row.detail,
      organisationId: String(row.organisationId),
      organisationName: row.organisationName,
      href: appActivityHref(String(row.organisationId)),
    }));
    return;
  }
  const items: AdminActivityItem[] = [];
  for (const org of remoteAppOrgs) {
    if (!org.createdAt) continue;
    items.push({
      id: `app-org-${org.id}`,
      at: org.createdAt,
      kind: "Organisation created",
      detail: `${org.name} · ${orgTypeLabel(org.type)}`,
      organisationId: org.id,
      organisationName: org.name,
      href: appActivityHref(org.id),
    });
  }
  for (const site of remoteAppSites) {
    const org = remoteAppOrgs.find((item) => item.id === site.orgId);
    items.push({
      id: `app-site-${site.id}`,
      at: site.createdAt || site.lastActivityAt || org?.createdAt || "",
      kind: "Site added",
      detail: `${site.name}${org ? ` · ${org.name}` : ""}`,
      organisationId: site.orgId,
      organisationName: org?.name || site.name,
      href: appActivityHref(site.orgId),
    });
  }
  for (const user of users) {
    const orgId = String(user.organisationId);
    const at = user.joinedAt || user.createdAt;
    if (at) {
      items.push({
        id: `app-user-${user.id}-${orgId}`,
        at,
        kind: user.orgRole === "SUPER_ADMIN" ? "Account owner added" : "User added",
        detail: `${user.name} · ${user.organisationTypeLabel}`,
        organisationId: orgId,
        organisationName: user.organisationName,
        href: appActivityHref(orgId),
      });
    }
    if (user.lastLoginAt) {
      items.push({
        id: `app-login-${user.id}-${orgId}`,
        at: user.lastLoginAt,
        kind: "User signed in",
        detail: `${user.name} · ${user.organisationTypeLabel}`,
        organisationId: orgId,
        organisationName: user.organisationName,
        href: appActivityHref(orgId),
      });
    }
  }
  remoteAppActivity = mergeActivity(items);
}

function storeAppOperations(listings: AdminAppListingRow[] | undefined, collections: AdminAppCollectionRow[] | undefined) {
  const enterpriseIds = new Set(remoteOrgs.map((org) => org.id));
  const orgNames = new Map<string, string>();
  const siteNames = new Map<string, string>();
  for (const org of [...remoteOrgs, ...remoteAppOrgs]) orgNames.set(org.id, org.name);
  for (const site of [...remoteSites, ...remoteAppSites]) siteNames.set(site.id, site.name);
  for (const row of collections ?? []) {
    if (row.providerName) orgNames.set(String(row.organisationId), row.providerName);
    if (row.siteName) siteNames.set(String(row.siteId), row.siteName);
  }
  const listingsByOrg = new Map<string, AdminListing[]>();
  for (const row of listings ?? []) {
    const orgId = String(row.organisationId);
    if (enterpriseIds.has(orgId)) continue;
    const siteId = String(row.siteId);
    const mapped: AdminListing = {
      id: String(row.id),
      orgId,
      siteId,
      orgName: orgNames.get(orgId),
      siteName: siteNames.get(siteId),
      code: `LST-${String(row.id).padStart(5, "0")}`,
      food: row.food || (row.foodItems ?? []).map((item) => item.name).filter(Boolean).join(", ") || "Food listing",
      pathway: mapListingPathway({ listingType: row.listingType ?? undefined, recoveryPathway: row.recoveryPathway }),
      quantityKg: row.totalQtyKg ?? 0,
      remainingQtyKg: row.remainingQtyKg ?? 0,
      status: mapListingStatus({ status: row.status, foodClaims: row.foodClaims ?? [] }),
      claims: (row.foodClaims ?? []).map((claim) => ({
        id: String(claim.id),
        status: claim.status,
        collectedKg: claim.status === "COLLECTED" ? claim.qtyKg ?? 0 : 0,
        collectedAt: claim.collectedAt ?? null,
      })),
      createdAt: row.createdAt,
      pickupAddress: row.pickupAddress ?? undefined,
      pickupPostcode: row.pickupPostcode ?? null,
      pickupFromTime: row.pickupFromTime ?? null,
      pickupByTime: row.pickupByTime ?? null,
      bestBefore: row.bestBefore ?? null,
      listingType: row.listingType ?? undefined,
      items: (row.foodItems ?? []).map((item) => ({ name: item.name, totalQtyKg: item.totalQtyKg ?? 0 })),
    };
    const list = listingsByOrg.get(orgId) ?? [];
    list.push(mapped);
    listingsByOrg.set(orgId, list);
  }
  for (const [orgId, rows] of listingsByOrg) {
    remoteListingsByOrg[orgId] = rows;
  }

  const collectionsByOrg = new Map<string, AdminCollection[]>();
  for (const row of collections ?? []) {
    const orgId = String(row.organisationId);
    if (enterpriseIds.has(orgId) && remoteCollectionsByOrg[orgId]?.length) continue;
    const status = (row.status || "").toUpperCase();
    const mapped: AdminCollection = {
      id: String(row.id),
      orgId,
      siteId: String(row.siteId),
      listingId: String(row.listingId),
      code: `COL-${String(row.id).padStart(5, "0")}`,
      food: row.food || "Food listing",
      pathway: (["people", "livestock", "circular", "bioenergy"].includes(row.pathway || "")
        ? row.pathway
        : "people") as AdminCollection["pathway"],
      quantityKg: row.quantityKg || row.listingTotalKg || 0,
      recipientName: row.recipientName || "Recipient",
      recipientOrgId: row.recipientOrgId != null ? String(row.recipientOrgId) : undefined,
      status: status === "COLLECTED" ? "completed" : status === "CANCELLED" ? "cancelled" : "claimed",
      occurredAt: row.collectedAt || row.confirmedAt || row.createdAt || "",
      claimStatus: status,
      providerName: row.providerName,
      siteName: row.siteName,
      listingCode: `LST-${String(row.listingId).padStart(5, "0")}`,
      listingTotalKg: row.listingTotalKg,
      listingRemainingKg: row.listingRemainingKg,
      collectedAt: row.collectedAt ?? null,
    };
    const list = collectionsByOrg.get(orgId) ?? [];
    list.push(mapped);
    collectionsByOrg.set(orgId, list);
  }
  for (const [orgId, rows] of collectionsByOrg) {
    if (!remoteCollectionsByOrg[orgId]?.length) remoteCollectionsByOrg[orgId] = rows;
  }
}

export async function refreshOrganisations() {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const rows = await listEnterprises();
      if (rows.length || !remoteOrgs.length) remoteOrgs = rows.map(mapEnterprise);
      loadError = "";
    } catch (error) {
      loadError = error instanceof Error ? error.message : "Organisations could not be loaded.";
      bootstrapped = true;
      emit();
      throw error;
    }

    await refreshSites().catch(() => undefined);
    impactLoading = listLiveEnterprises().length > 0;
    bootstrapped = true;
    emit();
    enqueueAdminBackground(loadEnterpriseListings);
    enqueueAdminBackground(loadRemainingAdminNetwork);
    return listOrganisations();
  })().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

function mapAdminApiSite(row: AdminApiSiteRow): AdminSite {
  const manager = row.managers?.[0]?.user;
  const assignedName = manager
    ? `${manager.firstName ?? ""} ${manager.lastName ?? ""}`.trim()
    : "";
  const contactName = row.contactName && row.contactName !== "not provided" ? row.contactName.trim() : "";
  return {
    id: String(row.id),
    orgId: String(row.organisationId),
    orgName: row.organisationName,
    name: row.siteName,
    address: row.address,
    postcode: row.postcode ?? null,
    latitude: row.latitude ?? null,
    longitude: row.longitude ?? null,
    status: row.isActive ? "Active" : "Deactivated",
    lastActivityAt: row.lastActivityAt ?? null,
    createdAt: row.createdAt ?? row.activatedAt ?? null,
    managerName: contactName || assignedName || null,
    managerUserId: manager && row.managers?.[0]?.userId != null ? String(row.managers[0].userId) : null,
    managerPhone: manager?.phoneNumber || row.phoneNumber || null,
    contactName: contactName || null,
    contactEmail: row.contactEmail && row.contactEmail !== "not provided" ? row.contactEmail : null,
    collectionDays: (row.collectionDays ?? []).filter((day): day is Weekday =>
      ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].includes(day),
    ),
    collectionFrom: row.collectionStartTime ?? undefined,
    collectionTo: row.collectionEndTime ?? undefined,
    collectionInstructions: row.collectionInstructions ?? null,
    siteCode: row.siteCode ?? undefined,
    groupId: row.groupId != null ? String(row.groupId) : null,
    territoryId: row.territoryId != null ? String(row.territoryId) : null,
    clusterId: row.clusterId != null ? String(row.clusterId) : null,
    groupLabel: row.groupName ?? undefined,
    territoryLabel: row.territoryName ?? undefined,
    clusterLabel: row.clusterName ?? undefined,
    activatedAt: row.activatedAt ?? null,
  };
}

function ensureOrgFromSite(row: AdminApiSiteRow) {
  if (!row.enterpriseId) return;
  const id = String(row.organisationId);
  if (remoteOrgs.some((org) => org.id === id) || getOrganisation(id)) return;
  remoteOrgs = [
    ...remoteOrgs,
    {
      id,
      name: row.organisationName,
      type: "food_business",
      roles: ["surplus_provider"],
      country: "",
      state: "",
      status: "Active",
      plan: "enterprise",
      users: 0,
      source: "platform",
      enterpriseId: row.enterpriseId ?? undefined,
    },
  ];
}

export async function refreshSites() {
  const payload = await listAdminSites();
  remoteSites = (payload.sites ?? [])
    .filter((row) => Boolean(row.enterpriseId))
    .map((row) => {
      ensureOrgFromSite(row);
      return mapAdminApiSite(row);
    });
  emit();
  return listSites();
}

function scopeIdsOf(scopes: Array<{ scopeType: string; scopeId?: number | null }> | undefined, type: string) {
  return (scopes ?? [])
    .filter((scope) => (scope.scopeType ?? "").toUpperCase() === type && scope.scopeId != null)
    .map((scope) => String(scope.scopeId));
}

function mapOrgUser(
  orgId: string,
  row: {
    id: string | number;
    firstName: string;
    lastName: string;
    email: string;
    mobile?: string | null;
    roleLabel?: string;
    role: string;
    lastLoginAt?: string | null;
    joinedAt?: string | null;
    invitationSentAt?: string | null;
    siteIds?: Array<string | number>;
    siteAdminForSiteId?: number | null;
    scopes?: Array<{ scopeType: string; scopeId?: number | null }>;
  },
  status: AdminOrgUser["status"],
): AdminOrgUser {
  const scopes = row.scopes ?? [];
  const siteIds = [
    ...new Set([
      ...(row.siteIds ?? []).map(String),
      ...(row.siteAdminForSiteId != null ? [String(row.siteAdminForSiteId)] : []),
      ...scopeIdsOf(scopes, "SITE"),
    ]),
  ];
  const groupIds = scopeIdsOf(scopes, "GROUP");
  const territoryIds = scopeIdsOf(scopes, "TERRITORY");
  const clusterIds = scopeIdsOf(scopes, "CLUSTER");
  const roleText = row.roleLabel || row.role;
  const limitedViewer = /enterprise admin/i.test(roleText) && !/super/i.test(roleText) && scopes.length > 0;
  const enterpriseWide =
    scopes.some((scope) => (scope.scopeType ?? "").toUpperCase() === "ENTERPRISE") ||
    (/super admin|enterprise admin/i.test(roleText) && !limitedViewer);
  return {
    id: String(row.id),
    orgId,
    name: `${row.firstName} ${row.lastName}`.trim() || row.email,
    email: row.email,
    mobile: row.mobile ?? null,
    role: row.roleLabel || row.role,
    status,
    lastActiveAt: row.lastLoginAt ?? null,
    joinedAt: row.joinedAt ?? row.invitationSentAt ?? row.lastLoginAt ?? null,
    siteIds,
    groupIds,
    territoryIds,
    clusterIds,
    enterpriseWide,
    scopeSiteIds: scopeIdsOf(scopes, "SITE"),
  };
}

function mapInvitedOrgUser(orgId: string, row: EnterpriseInviteRow): AdminOrgUser {
  const expiresAt = row.expiresAt ?? null;
  return {
    ...mapOrgUser(orgId, { ...row, id: `invite-${row.id}` }, "Invited"),
    invitationId: row.id,
    invitationExpiresAt: expiresAt,
    invitationExpired: Boolean(row.expired || (expiresAt && new Date(expiresAt).getTime() <= Date.now())),
  };
}

function storeOrgUsers(orgId: string, members: AdminNetworkUser[], invitations: AdminNetworkInvite[]) {
  const mapped = members.map((row) => mapOrgUser(orgId, row, mapMemberStatus(row.status)));
  const seen = new Set(mapped.map((row) => row.email.toLowerCase()));
  const invited = invitations
    .filter((row) => !seen.has(row.email.toLowerCase()))
    .map((row) => mapInvitedOrgUser(orgId, row));
  remoteOrgUsers[orgId] = [...mapped, ...invited];
}

export async function refreshEnterpriseUsers() {
  const payload = await listAdminNetworkUsers();
  const membersByOrg = new Map<string, AdminNetworkUser[]>();
  for (const row of payload.users ?? []) {
    const orgId = String(row.organisationId);
    const list = membersByOrg.get(orgId) ?? [];
    list.push(row);
    membersByOrg.set(orgId, list);
  }
  const invitesByOrg = new Map<string, AdminNetworkInvite[]>();
  for (const row of payload.invitations ?? []) {
    const orgId = String(row.organisationId);
    const list = invitesByOrg.get(orgId) ?? [];
    list.push(row);
    invitesByOrg.set(orgId, list);
  }
  const orgIds = new Set([...membersByOrg.keys(), ...invitesByOrg.keys()]);
  for (const orgId of orgIds) {
    storeOrgUsers(orgId, membersByOrg.get(orgId) ?? [], invitesByOrg.get(orgId) ?? []);
  }
  emit();
  return listLiveEnterprises().flatMap((org) => listOrgUsers(org.id));
}

export function listOrganisations(): AdminOrganisation[] {
  ensureLoaded();
  const remoteIds = new Set(remoteOrgs.map((org) => org.id));
  return [...remoteOrgs, ...createdOrgs.filter((org) => !remoteIds.has(org.id))]
    .filter((org, index, rows) => rows.findIndex((item) => item.id === org.id) === index)
    .map((org) => {
      const patch = overlay[org.id];
      return withState({
        ...org,
        ...patch,
        status: normalizeOrgStatus(patch?.status ?? org.status),
        plan: patch?.plan ?? org.plan,
      });
    });
}

export function getOrganisation(id: string) {
  return listNetworkOrganisations().find((org) => org.id === id) ?? null;
}

export function isAppOrganisation(id: string) {
  if (listOrganisations().some((org) => org.id === id)) return false;
  return listNetworkOrganisations().some((org) => org.id === id);
}

export function organisationProfileHref(id: string, query = "") {
  return isAppOrganisation(id) ? `/admin/app-users/${id}${query}` : `/admin/organisations/${id}${query}`;
}

export function listLiveEnterprises() {
  return listOrganisations().filter((org) => Boolean(org.enterpriseId));
}

export function listNetworkOrganisations() {
  const enterpriseIds = new Set(listOrganisations().map((org) => org.id));
  return [...listOrganisations(), ...remoteAppOrgs.filter((org) => !enterpriseIds.has(org.id)).map(withState)];
}

export function listNetworkSites() {
  const siteIds = new Set(listSites().map((site) => site.id));
  return [...listSites(), ...remoteAppSites.filter((site) => !siteIds.has(site.id))];
}

function matchRecipientOrgId(name: string): string | undefined {
  const value = name.toLowerCase();
  if (value.includes("ozharvest")) return "ozharvest";
  if (value.includes("community care") || value.includes("community kitchen")) return "community-care";
  if (value.includes("circular renew")) return "circular-renew";
  if (value.includes("circular")) return "circular-lab";
  if (value.includes("farm rescue") || value.includes("livestock")) return "farm-rescue";
  return undefined;
}

function matchOwnSite(orgId: string, recipientName: string) {
  const sites = listSites().filter((row) => row.orgId === orgId);
  const value = recipientName.toLowerCase();
  return (
    sites.find((site) => value.includes(site.name.toLowerCase()) || site.name.toLowerCase().includes(value)) ??
    sites.find((site) => site.name.toLowerCase().split(" ").some((part) => part.length > 4 && value.includes(part))) ??
    null
  );
}

export function listSites(): AdminSite[] {
  ensureLoaded();
  const remoteIds = new Set(remoteSites.map((row) => row.id));
  return [...remoteSites, ...createdSites.filter((row) => !remoteIds.has(row.id))]
    .map(applySiteOverlay)
    .filter((row) => remoteIds.has(row.id) || Boolean(getOrganisation(row.orgId)?.enterpriseId));
}

function applySiteOverlay(row: AdminSite): AdminSite {
  const status = siteOverlay[row.id]?.status;
  if (!status) return row;
  return { ...row, status: status === "deactivated" ? "Deactivated" : row.status === "Never activated" ? "Never activated" : "Active" };
}

export function listListings(): AdminListing[] {
  return Object.values(remoteListingsByOrg).flat();
}

export function listCollections(): AdminCollection[] {
  return Object.values(remoteCollectionsByOrg).flat();
}

export function getSite(id: string) {
  return listNetworkSites().find((row) => row.id === id) ?? null;
}

export function organizationSiteFromAdmin(site: AdminSite): OrganizationSite {
  return {
    id: site.id,
    siteCode: site.siteCode || `SITE-${site.id.padStart(6, "0")}`,
    siteType: "branch",
    name: site.name,
    address: site.address.split("\n")[0]?.trim() || site.address,
    addressDetail: site.address.includes("\n") ? site.address.split("\n").slice(1).join("\n").trim() : undefined,
    postCode: site.postcode ?? "",
    managerName: site.contactName || site.managerName || "",
    managerUserId: site.managerUserId ?? null,
    email: site.contactEmail || "",
    mobile: site.managerPhone || "",
    hasManager: Boolean(site.managerName || site.contactEmail),
    isDefault: false,
    groupId: site.groupId,
    territoryId: site.territoryId,
    clusterId: site.clusterId,
    status: site.status === "Deactivated" ? "deactivated" : "active",
    createdAt: site.createdAt ?? null,
    activatedAt: site.activatedAt ?? null,
    lastActivityAt: site.lastActivityAt,
    lastListingAt: null,
    primaryContact: site.contactName,
    collectionDays: site.collectionDays,
    collectionFrom: site.collectionFrom,
    collectionTo: site.collectionTo,
    collectionInstructions: site.collectionInstructions ?? undefined,
    latitude: site.latitude,
    longitude: site.longitude,
  };
}

export function getListing(id: string) {
  return listListings().find((row) => row.id === id) ?? null;
}

export function getCollection(id: string) {
  return listCollections().find((row) => row.id === id) ?? null;
}

function orgMatches(filters: AdminFilters, org: AdminOrganisation) {
  if (filters.organisationId !== "all" && org.id !== filters.organisationId) return false;
  if (filters.country !== "all" && org.country !== filters.country) return false;
  if (filters.state !== "all" && org.state !== filters.state) return false;
  if (filters.orgType !== "all" && org.type !== filters.orgType) return false;
  if (filters.role === "both") {
    return org.roles.includes("surplus_provider") && org.roles.includes("surplus_receiver");
  }
  if (filters.role !== "all" && !org.roles.includes(filters.role)) return false;
  return true;
}

export function orgActivityStatus(orgId: string): OrgActivityStatus {
  const { startDate, endDate } = periodRange("30", new Date());
  const org = getOrganisation(orgId);
  if (org?.lastLoginAt && inDateRange(org.lastLoginAt, startDate, endDate)) return "Active";
  if (listOrgUsers(orgId).some((row) => row.lastActiveAt && inDateRange(row.lastActiveAt, startDate, endDate))) {
    return "Active";
  }
  const recentSite = listSites().some((row) => row.orgId === orgId && inDateRange(row.lastActivityAt, startDate, endDate));
  if (recentSite) return "Active";
  const recentListing = listListings().some((row) => row.orgId === orgId && inDateRange(row.createdAt, startDate, endDate));
  if (recentListing) return "Active";
  const recentCollection = listCollections().some(
    (row) => (row.orgId === orgId || row.recipientOrgId === orgId) && inDateRange(row.occurredAt, startDate, endDate),
  );
  return recentCollection ? "Active" : "Inactive";
}

function filterOrganisationList(orgs: AdminOrganisation[], filters: AdminFilters) {
  const query = filters.q.trim().toLowerCase();
  return orgs.filter((org) => {
    if (!orgMatches(filters, org)) return false;
    if (query && !org.name.toLowerCase().includes(query)) return false;
    if (filters.accountStatus !== "all" && org.status !== filters.accountStatus) return false;
    if (filters.plan !== "all" && org.plan !== filters.plan) return false;
    if (filters.activityStatus !== "all" && orgActivityStatus(org.id).toLowerCase() !== filters.activityStatus) return false;
    return true;
  });
}

export function filteredOrganisations(filters: AdminFilters) {
  return filterOrganisationList(listOrganisations(), filters);
}

export function filteredNetworkOrganisations(filters: AdminFilters) {
  return filterOrganisationList(listNetworkOrganisations(), filters);
}

function filterSiteList(sites: AdminSite[], filters: AdminFilters, filteredOrgs: AdminOrganisation[], allOrgs: AdminOrganisation[]) {
  const hasOrgScope =
    filters.organisationId !== "all" ||
    filters.orgType !== "all" ||
    filters.country !== "all" ||
    filters.state !== "all" ||
    filters.role !== "all";
  if (!hasOrgScope) return sites;
  const allowed = new Set(filteredOrgs.map((org) => org.id));
  const known = new Set(allOrgs.map((org) => org.id));
  return sites.filter((row) => allowed.has(row.orgId) || !known.has(row.orgId));
}

export function filteredSites(filters: AdminFilters) {
  return filterSiteList(listSites(), filters, filteredOrganisations(filters), listOrganisations());
}

export function filteredNetworkSites(filters: AdminFilters) {
  return filterSiteList(listNetworkSites(), filters, filteredNetworkOrganisations(filters), listNetworkOrganisations());
}

export function filteredListings(filters: AdminFilters, range?: { startDate?: string; endDate?: string }) {
  const allowed = new Set(filteredNetworkOrganisations(filters).map((org) => org.id));
  const { startDate, endDate } = range ?? rangeForFilters(filters, liveToday());
  return listListings().filter((row) => {
    if (!allowed.has(row.orgId) || !inDateRange(row.createdAt, startDate, endDate)) return false;
    if (filters.pathway !== "all" && row.pathway !== filters.pathway) return false;
    return true;
  });
}

export function isCompletedCollection(row: AdminCollection) {
  const status = (row.claimStatus || row.status || "").toUpperCase();
  return row.status === "completed" || status === "COLLECTED" || status === "COMPLETED";
}

export function collectionKg(row: AdminCollection) {
  return row.quantityKg || row.listingTotalKg || 0;
}

export function filteredCollections(filters: AdminFilters, range?: { startDate?: string; endDate?: string }) {
  const allowed = new Set(filteredNetworkOrganisations(filters).map((org) => org.id));
  const { startDate, endDate } = range ?? rangeForFilters(filters, liveToday());
  return listCollections().filter((row) => {
    const inScope = allowed.has(row.orgId) || Boolean(row.recipientOrgId && allowed.has(row.recipientOrgId));
    if (!inScope || !inDateRange(row.occurredAt, startDate, endDate)) return false;
    if (filters.pathway !== "all" && row.pathway !== filters.pathway) return false;
    return true;
  });
}

export function recoveryPoints(filters: AdminFilters, range?: { startDate?: string; endDate?: string }) {
  const { startDate, endDate } = range ?? rangeForFilters(filters, liveToday());
  const rows: RecoveryTransaction[] = [];
  const seen = new Set<string>();
  for (const row of filteredCollections(filters, { startDate, endDate })) {
    if (row.orgId === "harbour" || !isCompletedCollection(row) || seen.has(row.id)) continue;
    seen.add(row.id);
    rows.push({
      id: row.id,
      occurredAt: row.occurredAt,
      kg: collectionKg(row),
      pathway: row.pathway,
      recipientId: row.orgId,
      recipientName: row.recipientName,
      snapshot: {
        groupId: "",
        groupName: "",
        territoryId: "",
        territoryName: "",
        clusterId: "",
        clusterName: "",
        siteId: row.siteId,
        siteName: row.siteName || "",
      },
    });
  }
  return rows;
}

function recoveredKg(filters: AdminFilters, range?: { startDate?: string; endDate?: string }) {
  return recoveryPoints(filters, range).reduce((sum, row) => sum + row.kg, 0);
}

function listingRates(listings: AdminListing[]) {
  const published = listings.filter((row) => row.status !== "cancelled");
  const claimed = published.filter((row) =>
    ["claimed", "driver_assigned", "collected", "completed"].includes(row.status),
  );
  const recovered = published.filter((row) => row.status === "collected" || row.status === "completed");
  const denom = published.length;
  return {
    published: published.length,
    claimRate: denom ? Math.round((claimed.length / denom) * 100) : 0,
    recoveryRate: denom ? Math.round((recovered.length / denom) * 100) : 0,
  };
}

function priorLabel(period: PeriodKey) {
  return period === "all" || period === "custom" ? "prior period" : `prior ${period} days`;
}

export function buildAdminOverview(filters: AdminFilters) {
  const previousRange = previousPeriodRange(filters.period, liveToday(), { from: filters.from, to: filters.to });
  const organisations = filteredOrganisations(filters);
  const sites = filteredNetworkSites(filters);
  const listings = filteredListings(filters);
  const previousListings = filteredListings(filters, previousRange);
  const collections = filteredCollections(filters);
  const previousCollections = filteredCollections(filters, previousRange);
  const currentRows = recoveryPoints(filters);
  const previousRows = recoveryPoints(filters, previousRange);
  const foodKg = currentRows.reduce((sum, row) => sum + row.kg, 0);
  const previousKg = previousRows.reduce((sum, row) => sum + row.kg, 0);
  const impact = calculateImpact(foodKg);
  const previousImpact = calculateImpact(previousKg);
  const meals = calculateImpact(pathwayKg(currentRows, "people")).mealsCreated;
  const previousMeals = calculateImpact(pathwayKg(previousRows, "people")).mealsCreated;
  const completed = collections.filter(isCompletedCollection).length;
  const previousCompleted = previousCollections.filter(isCompletedCollection).length;
  const currentRates = listingRates(listings);
  const previousRates = listingRates(previousListings);
  const previousSites = sites.filter((site) =>
    previousRows.some((row) => row.snapshot.siteId === site.id),
  ).length;
  const currentActiveSites = sites.filter((site) =>
    currentRows.some((row) => row.snapshot.siteId === site.id),
  ).length;

  const types = ORG_TYPES.filter((type) => filters.orgType === "all" || filters.orgType === type.id).map((type) => {
    const typeFilters = { ...filters, orgType: type.id, organisationId: "all" as const };
    const typeOrgs = filteredOrganisations(typeFilters);
    const typeSites = filteredNetworkSites(typeFilters);
    const typeListings = filteredListings(typeFilters);
    const typeCollections = filteredCollections(typeFilters).filter(isCompletedCollection);
    const typeRows = recoveryPoints(typeFilters);
    return {
      id: type.id,
      label: type.label,
      organisations: typeOrgs.length,
      activeSites: typeSites.filter((site) => site.status === "Active").length,
      active: typeOrgs.filter((org) => org.status === "Active").length,
      listings: typeListings.length,
      claims: typeListings.filter((row) =>
        ["claimed", "driver_assigned", "collected", "completed"].includes(row.status),
      ).length,
      collections: typeCollections.length || typeRows.length,
      recoveredKg: typeRows.reduce((sum, row) => sum + row.kg, 0),
    };
  });

  const totalPathwayKg = currentRows.reduce((sum, row) => sum + row.kg, 0);
  const pathways = PATHWAYS.map((pathway) => {
    const kg = currentRows.filter((row) => row.pathway === pathway).reduce((sum, row) => sum + row.kg, 0);
    return {
      pathway,
      label: PATHWAY_LABEL[pathway],
      kg,
      percent: totalPathwayKg > 0 ? Math.round((kg / totalPathwayKg) * 100) : 0,
      color: ADMIN_PATHWAY_COLORS[pathway],
    };
  });

  const unclaimed = listings.filter((row) => row.status === "published" || row.status === "expired").length;
  const unresolved = collections.filter((row) => row.status === "scheduled" || row.status === "in_progress").length;
  const awaiting = organisations.filter((org) => org.status === "Prospect").length;
  const quiet = sites.filter((site) => site.status === "Active" && (!site.lastActivityAt || !inDateRange(site.lastActivityAt, periodRange("30").startDate, periodRange("30").endDate))).length;
  const config = 0;

  return {
    filters,
    priorLabel: priorLabel(filters.period),
    organisations,
    sites,
    listings,
    collections,
    types,
    pathways,
    recoveredKg: foodKg,
    series: impactOverTime(currentRows, filters.period, liveToday(), { from: filters.from, to: filters.to }),
    headlines: {
      organisations: { value: organisations.length, delta: 0 },
      sites: { value: sites.length, delta: currentActiveSites - previousSites },
      recovered: { value: foodKg, delta: foodKg - previousKg },
      meals: { value: meals, delta: meals - previousMeals },
      collections: { value: completed || currentRows.length, delta: (completed || currentRows.length) - (previousCompleted || previousRows.length) },
      co2: { value: impact.co2AvoidedKg, delta: impact.co2AvoidedKg - previousImpact.co2AvoidedKg },
    },
    operations: {
      listingsPublished: currentRates.published,
      claimRate: currentRates.claimRate,
      claimRateDelta: currentRates.claimRate - previousRates.claimRate,
      recoveryRate: currentRates.recoveryRate,
      recoveryRateDelta: currentRates.recoveryRate - previousRates.recoveryRate,
      collectionsCompleted: completed || currentRows.length,
      collectionsDelta: (completed || currentRows.length) - (previousCompleted || previousRows.length),
    },
    attention: [
      { id: "unclaimed", label: "Unclaimed / expired listings", count: unclaimed, href: `/admin/listings${adminFiltersToQuery(filters)}` },
      { id: "overdue", label: "Overdue / unresolved collections", count: unresolved, href: `/admin/collections${adminFiltersToQuery(filters)}` },
      { id: "activation", label: "Organisations awaiting activation", count: awaiting, href: `/admin/organisations${adminFiltersToQuery(filters)}` },
      { id: "quiet", label: "Sites with no recent activity", count: quiet, href: quietSitesHref(adminFiltersToQuery(filters)) },
      { id: "config", label: "Data / configuration issues", count: config, href: `/admin/sites${adminFiltersToQuery({ ...filters, organisationId: organisations.some((org) => org.id === "harbour") ? "harbour" : filters.organisationId })}` },
    ],
    metrics: {
      organisations: organisations.length,
      sites: sites.length,
      listings: listings.length,
      collections: completed || currentRows.length,
      recoveredKg: foodKg,
      ...impact,
      mealsCreated: meals,
    },
  };
}

export function orgCounts(orgId: string, period: PeriodKey = "30") {
  const filters: AdminFilters = { ...EMPTY_ADMIN_FILTERS, organisationId: orgId, period };
  const org = getOrganisation(orgId);
  const sites = filteredSites(filters);
  const listings = filteredListings(filters);
  const collections = filteredCollections(filters);
  return {
    sites: sites.length,
    activeSites: sites.filter((row) => row.status === "Active").length,
    users: org?.users ?? 0,
    listings: listings.length,
    collections: collections.length,
    recoveredKg: recoveredKg(filters),
    activityStatus: orgActivityStatus(orgId),
  };
}

export function buildOrgDirectory(filters: AdminFilters) {
  const organisations = filteredOrganisations(filters);
  const sites = filteredSites(filters);
  const listings = filteredListings(filters);
  const previousRange = previousPeriodRange(filters.period, liveToday(), { from: filters.from, to: filters.to });
  const previousListings = filteredListings(filters, previousRange);
  const collections = filteredCollections(filters);
  const previousCollections = filteredCollections(filters, previousRange);
  const previousActiveSites = sites.filter((site) => inDateRange(site.lastActivityAt, previousRange.startDate, previousRange.endDate)).length;
  return {
    organisations,
    metrics: {
      organisations: organisations.length,
      activeSites: sites.filter((site) => site.status === "Active").length,
      activeSitesDelta: sites.filter((site) => site.status === "Active").length - previousActiveSites,
      activeUsers: organisations.filter((org) => org.status === "Active").reduce((sum, org) => sum + org.users, 0),
      listings: listings.length,
      listingsDelta: listings.length - previousListings.length,
      collections: collections.filter((row) => row.status === "completed").length,
      collectionsDelta: collections.filter((row) => row.status === "completed").length - previousCollections.filter((row) => row.status === "completed").length,
    },
    territories: unique(listOrganisations().map((org) => org.state).filter(Boolean)),
  };
}

export function updateOrganisation(
  id: string,
  patch: Overlay,
  actor: { name: string; email: string },
) {
  ensureLoaded();
  const current = getOrganisation(id);
  if (!current) return null;
  const next: Overlay = {
    type: patch.type ?? current.type,
    roles: patch.roles ?? current.roles,
    status: patch.status ?? current.status,
    plan: patch.plan ?? current.plan,
  };
  const changes = [
    current.type !== next.type && {
      field: "Organisation type",
      previous: orgTypeLabel(current.type),
      next: orgTypeLabel(next.type!),
    },
    participationLabel(current.roles) !== participationLabel(next.roles ?? []) && {
      field: "Participation role",
      previous: participationLabel(current.roles),
      next: participationLabel(next.roles ?? []),
    },
    current.status !== next.status && {
      field: "Account status",
      previous: current.status,
      next: next.status ?? current.status,
    },
    current.plan !== next.plan && {
      field: "Plan",
      previous: current.plan,
      next: next.plan ?? current.plan,
    },
  ].filter(Boolean) as { field: string; previous: string; next: string }[];

  overlay[id] = { ...overlay[id], ...next };
  persist();
  if (changes.length) {
    appendAdminAudit({
      actor: actor.name,
      actorEmail: actor.email,
      action: changes.length === 1 ? `Updated ${changes[0].field.toLowerCase()}` : "Updated organisation",
      organisationId: current.id,
      organisationName: current.name,
      entityType: "organisation",
      entity: current.name,
      detail: "Saveful Admin updated customer organisation data.",
      changes,
    });
  }
  emit();
  return getOrganisation(id);
}

export async function createOrganisation(
  input: ProvisionEnterpriseInput & { logoFile?: File | null },
  actor: { name: string; email: string },
) {
  const country = countryCode(input.country);
  const locale = ADMIN_COUNTRIES.find((item) => item.id === country);
  const payload = {
    enterpriseName: input.enterpriseName,
    address: input.address,
    country,
    timezone: input.timezone,
    adminFirstName: input.adminFirstName,
    adminLastName: input.adminLastName,
    adminEmail: input.adminEmail,
    adminMobile: input.adminMobile,
    currency: input.currency ?? locale?.currency,
    measurementUnit: input.measurementUnit,
    region: input.region ?? locale?.region,
  };
  let logoUrl = input.logoUrl?.trim();
  let logoFile = input.logoFile ?? null;
  if (logoFile) {
    try {
      logoUrl = (await uploadEnterpriseLogo(logoFile)).logoUrl;
      logoFile = null;
    } catch (err) {
      if (!(err instanceof ApiError) || (err.status !== 404 && err.status !== 405)) {
        throw err instanceof ApiError
          ? new ApiError(`Could not upload logo. ${err.message}`, err.status)
          : err;
      }
    }
  }
  const created = await provisionEnterprise({
    ...payload,
    logoUrl,
    logoFile,
  });
  await refreshOrganisations();
  appendAdminAudit({
    actor: actor.name,
    actorEmail: actor.email,
    action: "Created organisation",
    organisationId: String(created.organisationId),
    organisationName: input.enterpriseName.trim(),
    entityType: "organisation",
    entity: input.enterpriseName.trim(),
    entityId: created.enterpriseId,
    detail: created.message,
    changes: [
      { field: "Enterprise ID", previous: "—", next: created.enterpriseId },
      { field: "Account status", previous: "—", next: "Prospect" },
    ],
  });
  return {
    ...created,
    organisation: getOrganisation(String(created.organisationId)),
  };
}

export function createSite(input: { orgId: string; name: string; address: string }) {
  return recordCreatedAdminSite({
    id: `site-${Date.now()}`,
    orgId: input.orgId,
    name: input.name,
    address: input.address,
  });
}

/**
 * Caches a site the admin form saved (created or edited). The backend audit log
 * records site.created / site.updated, so nothing is logged here.
 */
export function recordCreatedAdminSite(input: {
  id: string;
  orgId: string;
  name: string;
  address: string;
  siteCode?: string;
}) {
  ensureLoaded();
  const org = getOrganisation(input.orgId);
  const name = input.name.trim();
  if (!org || !name) return null;
  const next = site(org.id, input.id, name, input.address.trim() || org.state, "Never activated", null, input.siteCode, new Date().toISOString());
  createdSites = [next, ...createdSites.filter((row) => row.id !== next.id)];
  persist();
  emit();
  return next;
}

/**
 * Deactivates or reactivates a site. Backend sites are saved and audited there;
 * demo sites exist only in this browser, so they keep a local status and note.
 */
export async function updateSiteStatus(
  siteId: string,
  status: SiteLifecycleStatus,
  actor: { name: string; email: string },
) {
  ensureLoaded();
  const current = getSite(siteId);
  const org = current ? getOrganisation(current.orgId) : null;
  if (!current || !org) return null;
  if (remoteSites.some((row) => row.id === siteId)) {
    await setAdminOrganisationSiteStatus(current.orgId, Number(siteId), status !== "deactivated");
    // A status saved in this browser earlier would hide the backend's.
    delete siteOverlay[siteId];
    persist();
    await Promise.all([refreshSites(), refreshAdminAudit().catch(() => undefined)]);
    return getSite(siteId);
  }
  const previous = siteLifecycle(current);
  siteOverlay[siteId] = { ...siteOverlay[siteId], status };
  persist();
  appendAdminAudit({
    actor: actor.name,
    actorEmail: actor.email,
    action: status === "deactivated" ? "Deactivated site" : "Reactivated site",
    organisationId: org.id,
    organisationName: org.name,
    siteId: current.id,
    siteName: current.name,
    entityType: "site",
    entity: current.name,
    detail: "Saveful Admin changed site status. Site status is separate from activity status.",
    changes: [{ field: "Site status", previous: previous === "deactivated" ? "Deactivated" : "Active", next: status === "deactivated" ? "Deactivated" : "Active" }],
  });
  emit();
  return getSite(siteId);
}

export type AdminSitesTableFilters = {
  q: string;
  groupId: string;
  territoryId: string;
  clusterId: string;
  siteStatus: "all" | SiteLifecycleStatus;
  activity: "all" | ActivityStatus;
  recovery: "all" | "recovered" | "none";
  /** Active sites with no activity in the last 30 days, matching the dashboard count. */
  quiet: boolean;
  page: number;
  pageSize: 10 | 25 | 50;
};

export const EMPTY_ADMIN_SITES_FILTERS: AdminSitesTableFilters = {
  q: "",
  groupId: "all",
  territoryId: "all",
  clusterId: "all",
  siteStatus: "all",
  activity: "all",
  recovery: "all",
  quiet: false,
  page: 1,
  pageSize: 10,
};

const SITE_PAGE_SIZES = [10, 25, 50] as const;

export type AdminDirectorySite = {
  id: string;
  orgId: string;
  orgName: string;
  orgType: OrgTypeId;
  name: string;
  address: string;
  siteCode: string;
  groupId: string | null;
  territoryId: string | null;
  clusterId: string | null;
  groupLabel: string;
  territoryLabel: string;
  clusterLabel: string;
  siteStatus: SiteLifecycleStatus;
  activity: ActivityStatus;
  lastActivityAt: string | null;
  recoveredKg: number;
};

export function parseAdminSitesTable(params: URLSearchParams): AdminSitesTableFilters {
  const pageSize = Number(params.get("pageSize"));
  const page = Number(params.get("page"));
  const siteStatus = params.get("status");
  const activity = params.get("activity");
  const recovery = params.get("recovery");
  return {
    q: params.get("q") ?? "",
    groupId: params.get("group") || "all",
    territoryId: params.get("territory") || "all",
    clusterId: params.get("cluster") || "all",
    siteStatus: siteStatus === "active" || siteStatus === "deactivated" ? siteStatus : "all",
    activity:
      activity === "in_period" || activity === "none_in_period" || activity === "never_used" || activity === "never_activated"
        ? activity
        : "all",
    recovery: recovery === "recovered" || recovery === "none" ? recovery : "all",
    quiet: params.get("quiet") === "1",
    page: page > 0 ? page : 1,
    pageSize: SITE_PAGE_SIZES.includes(pageSize as 10) ? (pageSize as 10 | 25 | 50) : 10,
  };
}

export function adminSitesTableToQuery(filters: AdminSitesTableFilters) {
  const params = new URLSearchParams();
  if (filters.q.trim()) params.set("q", filters.q);
  if (filters.groupId !== "all") params.set("group", filters.groupId);
  if (filters.territoryId !== "all") params.set("territory", filters.territoryId);
  if (filters.clusterId !== "all") params.set("cluster", filters.clusterId);
  if (filters.siteStatus !== "all") params.set("status", filters.siteStatus);
  if (filters.activity !== "all") params.set("activity", filters.activity);
  if (filters.recovery !== "all") params.set("recovery", filters.recovery);
  if (filters.quiet) params.set("quiet", "1");
  if (filters.page > 1) params.set("page", String(filters.page));
  if (filters.pageSize !== 10) params.set("pageSize", String(filters.pageSize));
  return params;
}

export function hasActiveAdminSitesFilters(filters: AdminSitesTableFilters) {
  return (
    Boolean(filters.q.trim()) ||
    filters.groupId !== "all" ||
    filters.territoryId !== "all" ||
    filters.clusterId !== "all" ||
    filters.siteStatus !== "all" ||
    filters.activity !== "all" ||
    filters.recovery !== "all" ||
    filters.quiet
  );
}

export function isQuietSite(site: { siteStatus: SiteLifecycleStatus; lastActivityAt: string | null }) {
  if (site.siteStatus !== "active") return false;
  if (!site.lastActivityAt) return true;
  const range = periodRange("30");
  return !inDateRange(site.lastActivityAt, range.startDate, range.endDate);
}

export function quietSitesHref(query: string) {
  const params = new URLSearchParams(query.replace(/^\?/, ""));
  params.set("quiet", "1");
  return `/admin/sites?${params.toString()}`;
}

function siteLifecycle(row: AdminSite): SiteLifecycleStatus {
  const overlayStatus = siteOverlay[row.id]?.status;
  if (overlayStatus) return overlayStatus;
  return row.status === "Deactivated" ? "deactivated" : "active";
}

function toDirectorySite(row: AdminSite, period: PeriodKey, bounds?: PeriodBounds): AdminDirectorySite {
  const org = getOrganisation(row.orgId);
  const harbour = row.orgId === "harbour" ? demoNetworkSites.find((item) => item.id === row.id) : undefined;
  const siteStatus = siteLifecycle(row);
  const groupId = harbour?.groupId ?? row.groupId ?? null;
  const territoryId = harbour?.territoryId ?? row.territoryId ?? null;
  const clusterId = harbour?.clusterId ?? row.clusterId ?? null;
  const range = periodRange(period, liveToday(), bounds);
  const siteCollections = listCollections().filter(
    (item) => item.siteId === row.id && isCompletedCollection(item),
  );
  const latestCollectionAt = siteCollections
    .map((item) => item.collectedAt || item.occurredAt)
    .filter((value): value is string => Boolean(value))
    .sort()
    .at(-1) ?? null;
  const recoveredKg =
    row.orgId === "harbour"
      ? foodRecoveredKg(row.id, period)
      : siteCollections
          .filter((item) => inDateRange(item.collectedAt || item.occurredAt, range.startDate, range.endDate))
          .reduce((sum, item) => sum + collectionKg(item), 0);
  const lastActivityAt = [harbour?.lastActivityAt, row.lastActivityAt, latestCollectionAt]
    .filter((value): value is string => Boolean(value))
    .sort()
    .at(-1) ?? null;
  const activatedAt =
    harbour?.activatedAt ??
    row.activatedAt ??
    (row.status === "Never activated" ? null : lastActivityAt);
  const activity =
    recoveredKg > 0
      ? "in_period"
      : activityStatus(
    {
      id: row.id,
      siteCode: harbour?.siteCode ?? row.siteCode ?? (row.id.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8) || row.id),
      siteType: "branch",
      name: row.name,
      address: row.address,
      postCode: harbour?.postCode ?? "",
      managerName: "",
      email: "",
      mobile: "",
      hasManager: true,
      isDefault: false,
      groupId,
      territoryId,
      clusterId,
      status: siteStatus,
      activatedAt,
      lastActivityAt,
      lastListingAt: harbour?.lastListingAt ?? lastActivityAt,
    },
    period,
    liveToday(),
    bounds,
  );
  return {
    id: row.id,
    orgId: row.orgId,
    orgName: org?.name ?? row.orgName ?? row.orgId,
    orgType: org?.type ?? "food_business",
    name: row.name,
    address: row.address,
    siteCode: harbour?.siteCode ?? row.siteCode ?? (row.id.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8) || row.id),
    groupId,
    territoryId,
    clusterId,
    groupLabel: harbour ? lookupLabel("group", harbour.groupId) : row.groupLabel || lookupLabel("group", groupId) || "—",
    territoryLabel: harbour ? lookupLabel("territory", harbour.territoryId) : row.territoryLabel || lookupLabel("territory", territoryId) || "—",
    clusterLabel: harbour ? lookupLabel("cluster", harbour.clusterId) : row.clusterLabel || lookupLabel("cluster", clusterId) || "—",
    siteStatus,
    activity,
    lastActivityAt,
    recoveredKg,
  };
}

export function buildSitesDirectory(adminFilters: AdminFilters, table: AdminSitesTableFilters) {
  const scope: AdminFilters = { ...adminFilters, q: "" };
  const query = table.q.trim().toLowerCase();
  const mapped = filteredSites(scope).map((row) =>
    toDirectorySite(row, adminFilters.period, { from: adminFilters.from, to: adminFilters.to }),
  );
  const scoped = mapped.filter((row) => {
    if (table.groupId !== "all" && row.groupId !== table.groupId) return false;
    if (table.territoryId !== "all" && row.territoryId !== table.territoryId) return false;
    if (table.clusterId !== "all" && row.clusterId !== table.clusterId) return false;
    const haystack = `${row.name} ${row.siteCode} ${row.orgName} ${row.address} ${row.groupLabel} ${row.territoryLabel} ${row.clusterLabel}`.toLowerCase();
    if (query && !haystack.includes(query)) return false;
    return true;
  });
  const rows = scoped.filter((row) => {
    if (table.siteStatus !== "all" && row.siteStatus !== table.siteStatus) return false;
    if (table.activity !== "all" && row.activity !== table.activity) return false;
    if (table.recovery === "recovered" && row.recoveredKg <= 0) return false;
    if (table.recovery === "none" && row.recoveredKg > 0) return false;
    if (table.quiet && !isQuietSite(row)) return false;
    return true;
  });
  const counts = {
    total: scoped.length,
    active: scoped.filter((row) => row.siteStatus === "active").length,
    recovered: scoped.filter((row) => row.recoveredKg > 0).length,
    noRecovery: scoped.filter((row) => row.recoveredKg <= 0).length,
    deactivated: scoped.filter((row) => row.siteStatus === "deactivated").length,
  };
  const groups = unique(mapped.map((row) => row.groupId).filter((id): id is string => Boolean(id))).map((id) => ({
    id,
    name: mapped.find((row) => row.groupId === id)?.groupLabel || lookupLabel("group", id),
  }));
  const territories = unique(mapped.map((row) => row.territoryId).filter((id): id is string => Boolean(id))).map((id) => ({
    id,
    name: mapped.find((row) => row.territoryId === id)?.territoryLabel || lookupLabel("territory", id),
  }));
  const clusters = unique(mapped.map((row) => row.clusterId).filter((id): id is string => Boolean(id))).map((id) => ({
    id,
    name: mapped.find((row) => row.clusterId === id)?.clusterLabel || lookupLabel("cluster", id),
  }));
  return { rows, counts, groups, territories, clusters };
}

export function exportAdminSitesCsv(rows: AdminDirectorySite[], period: PeriodKey) {
  const lines = [
    ["Site", "Site ID", "Organisation", "Address", "Group", "Territory", "Cluster", "Site status", "Last activity", "Food recovered"],
    ...rows.map((row) => [
      row.name,
      row.siteCode,
      row.orgName,
      row.address,
      row.groupLabel,
      row.territoryLabel,
      row.clusterLabel,
      row.siteStatus === "deactivated" ? "Deactivated" : "Active",
      formatLastActivity(row.lastActivityAt),
      row.recoveredKg > 0 ? `${row.recoveredKg}` : "—",
    ]),
  ];
  const csv = lines.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "saveful-admin-sites.csv";
  link.click();
  URL.revokeObjectURL(url);
}

export function planLabel(plan: OrgPlanId) {
  return ORG_PLANS.find((item) => item.id === plan)?.label ?? plan;
}

export function parseOrgDetailTab(value: string | null): OrgDetailTab {
  // Admin-only preview of Savers or Sell More: `?tab=modules` opens by URL although the tab row does not show it (no link to it).
  if (value === "modules" && (SAVERS_ADMIN_ONLY || SELL_MORE_ADMIN_ONLY)) return "modules";
  return ORG_DETAIL_TABS.some((item) => item.id === value) ? (value as OrgDetailTab) : "overview";
}

const ORG_PROFILES: Record<string, AdminOrgProfile> = {
  harbour: {
    code: "ORG-FB-0001",
    contactName: "Alex Morgan",
    contactEmail: "alex@harbourkitchen.com",
    contactPhone: "+61 400 111 222",
    joinedAt: "2026-07-01",
    contractStart: "2026-07-01",
    nextReview: "2027-07-01",
    billing: "Annual",
  },
  ozharvest: {
    code: "ORG-CH-0094",
    contactName: "Sarah Johnson",
    contactEmail: "sarah.johnson@ozharvest.org.au",
    contactPhone: "0412 345 678",
    joinedAt: "2023-05-12",
    contractStart: "2023-05-12",
    nextReview: "2026-05-12",
    billing: "Monthly",
  },
  westfield: {
    code: "ORG-FB-0018",
    contactName: "Daniel Cho",
    contactEmail: "daniel.cho@westfieldfood.com",
    contactPhone: "0401 222 333",
    joinedAt: "2024-03-08",
    contractStart: "2024-03-08",
    nextReview: "2026-03-08",
    billing: "Annual",
  },
  "farm-rescue": {
    code: "ORG-FM-0007",
    contactName: "Ellie Hart",
    contactEmail: "ellie@farmrescue.au",
    contactPhone: "0422 111 900",
    joinedAt: "2025-01-20",
    contractStart: "2025-01-20",
    nextReview: "2026-01-20",
    billing: "Monthly",
  },
  "circular-lab": {
    code: "ORG-CR-0004",
    contactName: "Mina Rao",
    contactEmail: "mina@circularfoodlab.com",
    contactPhone: "0433 555 210",
    joinedAt: "2024-11-02",
    contractStart: "2024-11-02",
    nextReview: "2025-11-02",
    billing: "Monthly",
  },
  "harbour-cafe-nz": {
    code: "ORG-FB-0102",
    contactName: "Tom Hale",
    contactEmail: "tom@harbourcafe.nz",
    contactPhone: "+64 21 000 111",
    joinedAt: "2026-08-01",
    contractStart: "2026-08-01",
    nextReview: "2027-08-01",
    billing: "Monthly",
  },
  "community-care": {
    code: "ORG-CH-0110",
    contactName: "Priya Shah",
    contactEmail: "priya@communitycare.org.au",
    contactPhone: "0418 777 201",
    joinedAt: "2024-06-14",
    contractStart: "2024-06-14",
    nextReview: "2025-06-14",
    billing: "Monthly",
  },
  "circular-renew": {
    code: "ORG-CR-0011",
    contactName: "Chris Adeyemi",
    contactEmail: "chris@circularrenew.au",
    contactPhone: "0408 333 444",
    joinedAt: "2024-09-09",
    contractStart: "2024-09-09",
    nextReview: "2025-09-09",
    billing: "Monthly",
  },
};

function isoDay(value?: string | null) {
  return value ? value.slice(0, 10) : "";
}

function mapMemberStatus(status: string): AdminOrgUser["status"] {
  if (status === "DEACTIVATED") return "Deactivated";
  if (status === "INVITED") return "Invited";
  return "Active";
}

function profileFromDetail(detail: EnterpriseDetail): AdminOrgProfile {
  return {
    code: detail.enterpriseId,
    contactName: detail.primaryContactName?.trim() || "—",
    contactEmail: detail.primaryContactEmail?.trim() || "—",
    contactPhone: detail.primaryContactPhone?.trim() || "—",
    joinedAt: isoDay(detail.createdAt),
    contractStart: isoDay(detail.contract?.startDate),
    nextReview: isoDay(detail.contract?.endDate),
    billing: detail.contract?.billingFrequency || "—",
    address: detail.address?.trim() || "—",
    timezone: detail.timezone || "—",
    currency: detail.currency || "—",
    measurementUnit: detail.measurementUnit || "—",
    country: countryLabel(detail.country),
    logoUrl: detail.logoUrl,
  };
}

function mapListingPathway(row: Pick<ApiFoodListing, "recoveryPathway" | "listingType">): RecoveryPathway {
  const pathway = (row.recoveryPathway || "").toUpperCase();
  if (pathway === "LIVESTOCK_FEED") return "livestock";
  if (pathway === "CIRCULAR_RECOVERY") return "circular";
  if (pathway === "BIOENERGY") return "bioenergy";
  if (pathway === "FOOD_FOR_PEOPLE") return "people";
  const type = (row.listingType || "").toUpperCase();
  if (type === "ANIMAL") return "livestock";
  return "people";
}

function mapListingStatus(row: Pick<ApiFoodListing, "status" | "foodClaims">): string {
  const status = (row.status || "").toUpperCase();
  const claims = row.foodClaims ?? [];
  const hasDriver = claims.some((claim) => (claim.driverPickups ?? []).some((pickup) => pickup.status !== "CANCELLED"));
  const hasCollected = claims.some((claim) => (claim.status || "").toUpperCase() === "COLLECTED");
  if (status === "CANCELLED") return "cancelled";
  if (status === "EXPIRED") return "expired";
  if (hasCollected || status === "CLAIMED") return hasCollected ? "collected" : "claimed";
  if (hasDriver) return "driver_assigned";
  if (status === "PARTIAL") return "claimed";
  return "published";
}

function listingFoodLabel(row: ApiFoodListing) {
  const names = (row.foodItems ?? []).map((item) => item.name?.trim()).filter(Boolean);
  return names.join(", ") || "Food listing";
}

function claimDriverName(claim: NonNullable<ApiFoodListing["foodClaims"]>[number]) {
  const driver = claim.driverPickups?.[0]?.driver;
  if (!driver) return null;
  const name = [driver.firstName, driver.lastName].filter(Boolean).join(" ").trim();
  return name || null;
}

function mapLiveListing(row: ApiFoodListing): AdminListing {
  return {
    id: String(row.id),
    orgId: String(row.organisationId),
    siteId: String(row.siteId),
    code: `LST-${String(row.id).padStart(5, "0")}`,
    food: listingFoodLabel(row),
    pathway: mapListingPathway(row),
    quantityKg: row.totalQtyKg ?? 0,
    remainingQtyKg: row.remainingQtyKg ?? 0,
    status: mapListingStatus(row),
    createdAt: row.createdAt,
    pickupAddress: row.pickupAddress,
    pickupPostcode: row.pickupPostcode ?? null,
    pickupFromTime: row.pickupFromTime ?? null,
    pickupByTime: row.pickupByTime ?? null,
    bestBefore: row.bestBefore ?? null,
    listingType: row.listingType,
    items: (row.foodItems ?? []).map((item) => ({
      name: item.name,
      totalQtyKg: item.totalQtyKg ?? 0,
      remainingQtyKg: item.remainingQtyKg,
    })),
    claims: (row.foodClaims ?? []).map((claim) => {
      const collectedKg = (claim.claimItems ?? []).reduce((sum, item) => sum + (item.qtyKg ?? 0), 0);
      return {
        id: String(claim.id),
        status: (claim.status || "PENDING").toUpperCase(),
        collectedKg,
        collectedAt: claim.collectedAt ?? null,
        confirmedAt: claim.confirmedAt ?? null,
        claimantName: claim.claimantOrg?.name ?? null,
        collectedBy:
          claim.claimantSite?.name ||
          claim.claimantSite?.organisationName ||
          claim.claimantOrg?.name ||
          null,
        driverName: claimDriverName(claim),
      };
    }),
  };
}

function mapLiveCollections(row: ApiFoodListing): AdminCollection[] {
  const listing = mapLiveListing(row);
  const site = getSite(listing.siteId);
  const provider = getOrganisation(listing.orgId);
  return (row.foodClaims ?? []).map((claim) => {
    const claimStatus = (claim.status || "PENDING").toUpperCase();
    const kg = (claim.claimItems ?? []).reduce((sum, item) => sum + (item.qtyKg ?? 0), 0);
    const items = (claim.claimItems ?? [])
      .map((item) => ({ name: item.foodItem?.name || "Item", totalQtyKg: item.qtyKg ?? 0 }))
      .filter((item) => item.totalQtyKg > 0);
    return {
      id: String(claim.id),
      orgId: listing.orgId,
      siteId: listing.siteId,
      listingId: listing.id,
      code: `COL-${String(claim.id).padStart(5, "0")}`,
      food: listing.food,
      pathway: listing.pathway,
      quantityKg: kg || listing.quantityKg,
      recipientName:
        claim.claimantSite?.name ||
        claim.claimantSite?.organisationName ||
        claim.claimantOrg?.name ||
        "Recipient",
      recipientOrgId: claim.claimantOrg?.id != null ? String(claim.claimantOrg.id) : undefined,
      status: claimStatus === "COLLECTED" ? "completed" : claimStatus === "CANCELLED" ? "cancelled" : "claimed",
      occurredAt: claim.collectedAt || claim.confirmedAt || claim.createdAt || listing.createdAt,
      claimStatus,
      providerName: provider?.name,
      siteName: site?.name,
      listingCode: listing.code,
      listingCreatedAt: listing.createdAt,
      listingTotalKg: listing.quantityKg,
      listingRemainingKg: listing.remainingQtyKg,
      pickupAddress: listing.pickupAddress,
      pickupPostcode: listing.pickupPostcode,
      pickupFromTime: listing.pickupFromTime,
      pickupByTime: listing.pickupByTime,
      bestBefore: listing.bestBefore,
      collectedAt: claim.collectedAt ?? null,
      driverName: claimDriverName(claim),
      items: items.length ? items : listing.items?.map((item) => ({ name: item.name, totalQtyKg: item.totalQtyKg })),
    };
  });
}

function listingActivityKind(status: string) {
  if (status === "claimed") return "Listing claimed";
  if (status === "published") return "Listing published";
  if (status === "collected" || status === "completed") return "Listing collected";
  if (status === "driver_assigned") return "Driver assigned";
  return `Listing ${status.replaceAll("_", " ")}`;
}

export async function refreshOrganisationListings(orgId: string) {
  if (!/^\d+$/.test(orgId)) return [];
  const rows = await listAllOrganisationFoodListings(orgId);
  remoteListingsByOrg[orgId] = rows.map(mapLiveListing);
  remoteCollectionsByOrg[orgId] = rows.flatMap(mapLiveCollections);
  const latestBySite = new Map<string, string>();
  for (const listing of remoteListingsByOrg[orgId]) {
    const current = latestBySite.get(listing.siteId);
    if (!current || listing.createdAt > current) latestBySite.set(listing.siteId, listing.createdAt);
  }
  if (latestBySite.size) {
    remoteSites = remoteSites.map((site) => {
      const latest = latestBySite.get(site.id);
      if (!latest) return site;
      if (site.lastActivityAt && site.lastActivityAt >= latest) return site;
      return { ...site, lastActivityAt: latest };
    });
  }
  emit();
  return remoteListingsByOrg[orgId];
}

let adminBackground: Promise<void> = Promise.resolve();

export function enqueueAdminBackground(task: () => Promise<unknown>) {
  adminBackground = adminBackground.then(() => task()).then(
    () => undefined,
    () => undefined,
  );
  return adminBackground;
}

async function loadEnterpriseListings() {
  const orgs = listLiveEnterprises();
  for (let index = 0; index < orgs.length; index += 2) {
    await Promise.all(
      orgs.slice(index, index + 2).map((org) => refreshOrganisationListings(org.id).catch(() => undefined)),
    );
  }
  if (impactLoading) {
    impactLoading = false;
    emit();
  }
}

async function loadRemainingAdminNetwork() {
  await refreshEnterpriseUsers().catch(() => undefined);
  const appNetwork = await listAdminAppUsers().catch(() => ({ users: [] as AdminAppUser[], sites: [] as AdminAppSite[] }));
  const appActivity = await listAdminAppActivity().catch(() => ({
    activity: [] as AdminAppActivityItem[],
    listings: [] as AdminAppListingRow[],
    collections: [] as AdminAppCollectionRow[],
  }));
  storeAppNetwork(appNetwork);
  storeAppActivity(appActivity.activity, appNetwork.users ?? []);
  storeAppOperations(appActivity.listings, appActivity.collections);
  emit();
  await loadDeferredAdminNetwork(appNetwork);
}

async function loadDeferredAdminNetwork(appNetwork: { sites?: AdminAppSite[] }) {
  if (!appNetwork.sites?.length && remoteAppOrgs.some((org) => org.type !== "food_business")) {
    const details: Array<Awaited<ReturnType<typeof getAdminAppOrganisation>> | null> = [];
    for (const org of remoteAppOrgs.filter((org) => org.type !== "food_business").slice(0, 40)) {
      details.push(await getAdminAppOrganisation(org.id).catch(() => null));
    }
    const nextSites = details.flatMap((detail) => {
      if (!detail) return [];
      return (detail.sites ?? []).map((site) =>
        mapAppSite({
          id: site.id,
          organisationId: detail.organisation.id,
          name: site.name,
          address: site.address,
          postcode: site.postcode ?? null,
          isActive: site.isActive,
          createdAt: site.createdAt ?? null,
          lastActivityAt: null,
        }),
      );
    });
    if (nextSites.length) {
      remoteAppSites = nextSites;
      emit();
    }
  }
  const needsDetail = remoteOrgs.filter((org) => org.status === "Prospect" || !org.lastLoginAt).slice(0, 8);
  for (const org of needsDetail) {
    await refreshOrganisationDetail(org.id, { listings: false }).catch(() => undefined);
  }
}

export async function refreshOrganisationDetail(orgId: string, options?: { listings?: boolean }) {
  const [detail] = await Promise.all([
    getEnterprise(orgId),
    options?.listings === false ? Promise.resolve() : refreshOrganisationListings(orgId).catch(() => undefined),
  ]);
  remoteOrgProfiles[orgId] = profileFromDetail(detail);
  const latestLogin = (detail.users ?? [])
    .map((row) => row.lastLoginAt)
    .filter((value): value is string => Boolean(value))
    .sort()
    .at(-1) ?? null;
  const onboarded = (detail.users ?? []).some((row) => row.status === "ACTIVE" || row.lastLoginAt || row.joinedAt);
  if (detail.accountStatus === "ACTIVE" || onboarded) {
    remoteOrgs = remoteOrgs.map((org) =>
      org.id === orgId
        ? {
            ...org,
            lastLoginAt: latestLogin ?? org.lastLoginAt,
            status: org.status === "Suspended" ? org.status : "Active",
          }
        : org,
    );
  } else if (latestLogin) {
    remoteOrgs = remoteOrgs.map((org) => (org.id === orgId ? { ...org, lastLoginAt: latestLogin } : org));
  }
  const members: AdminOrgUser[] = (detail.users ?? []).map((row) =>
    mapOrgUser(orgId, row, mapMemberStatus(row.status)),
  );
  const seen = new Set(members.map((row) => row.email.toLowerCase()));
  const invited: AdminOrgUser[] = (detail.invitations ?? [])
    .filter((row) => !seen.has(row.email.toLowerCase()))
    .map((row) => mapInvitedOrgUser(orgId, row));
  const hasUserPayload = Array.isArray(detail.users) || Array.isArray(detail.invitations);
  remoteOrgUsers[orgId] =
    members.length || invited.length
      ? [...members, ...invited]
      : !hasUserPayload && detail.primaryContactEmail
        ? [
            {
              id: `contact-${orgId}`,
              orgId,
              name: detail.primaryContactName?.trim() || detail.primaryContactEmail,
              email: detail.primaryContactEmail,
              role: "Enterprise Super Admin",
              status: "Active" as const,
              lastActiveAt: null,
            },
          ]
        : [];
  emit();
  return detail;
}

export function orgProfile(org: AdminOrganisation): AdminOrgProfile {
  return (
    remoteOrgProfiles[org.id] ??
    ORG_PROFILES[org.id] ?? {
      code: org.enterpriseId || "—",
      contactName: "—",
      contactEmail: "—",
      contactPhone: "—",
      joinedAt: isoDay(org.createdAt),
      contractStart: "",
      nextReview: "",
      billing: "—",
    }
  );
}

export function listOrgUsers(orgId: string): AdminOrgUser[] {
  return remoteOrgUsers[orgId] ?? [];
}

export function isEnterpriseWideUser(user: AdminOrgUser) {
  if (user.siteIds?.length || user.groupIds?.length || user.territoryIds?.length || user.clusterIds?.length) {
    return false;
  }
  return Boolean(user.enterpriseWide) || /super admin|enterprise admin/i.test(user.role);
}

export function assignedSitesForUser(user: AdminOrgUser): AdminSite[] {
  const sites = listSites().filter((site) => site.orgId === user.orgId);
  const byId = sites.filter((site) => user.siteIds?.includes(site.id));
  if (byId.length) return byId;
  const byDimension = sites.filter((site) => {
    if (user.groupIds?.length && site.groupId && user.groupIds.includes(site.groupId)) return true;
    if (user.territoryIds?.length && site.territoryId && user.territoryIds.includes(site.territoryId)) return true;
    if (user.clusterIds?.length && site.clusterId && user.clusterIds.includes(site.clusterId)) return true;
    return false;
  });
  if (byDimension.length) return byDimension;
  return sites.filter((site) => {
    if (site.managerUserId && site.managerUserId === user.id) return true;
    if (site.contactEmail && site.contactEmail.toLowerCase() === user.email.toLowerCase()) return true;
    return false;
  });
}

export function lastOrgActivityAt(orgId: string) {
  const org = getOrganisation(orgId);
  const dates = [
    org?.createdAt,
    org ? orgProfile(org).joinedAt : null,
    ...listSites().filter((row) => row.orgId === orgId).flatMap((row) => [row.lastActivityAt, row.createdAt, row.activatedAt]),
    ...listOrgUsers(orgId).flatMap((row) => [row.lastActiveAt, row.joinedAt]),
    ...listListings().filter((row) => row.orgId === orgId).map((row) => row.createdAt),
    ...listCollections().filter((row) => row.orgId === orgId || row.recipientOrgId === orgId).map((row) => row.occurredAt),
  ].filter((value): value is string => Boolean(value));
  return dates.sort().at(-1) ?? null;
}

export type AdminActivityItem = {
  id: string;
  at: string;
  kind: string;
  detail: string;
  organisationId: string;
  organisationName: string;
  href?: string;
};

function mergeActivity(items: AdminActivityItem[]) {
  const seen = new Set<string>();
  return items
    .filter((item) => item.at)
    .sort((left, right) => right.at.localeCompare(left.at))
    .filter((item) => {
      const key = `${item.kind}|${item.organisationId}|${item.at.slice(0, 10)}|${item.detail}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function organisationCreatedActivity(org: AdminOrganisation): AdminActivityItem | null {
  const at = orgProfile(org).joinedAt || org.createdAt;
  if (!at) return null;
  const code = formatEnterpriseId(org.enterpriseId);
  return {
    id: `org-created-${org.id}`,
    at,
    kind: "Organisation created",
    detail: code ? `${org.name} · ${code}` : org.name,
    organisationId: org.id,
    organisationName: org.name,
    href: `/admin/organisations/${org.id}`,
  };
}

function collectOrganisationActivity(org: AdminOrganisation): AdminActivityItem[] {
  const created = organisationCreatedActivity(org);
  const items: AdminActivityItem[] = created ? [created] : [];
  const orgHref = `/admin/organisations/${org.id}`;
  for (const row of listSites().filter((site) => site.orgId === org.id)) {
    items.push({
      id: `site-${row.id}`,
      at: row.createdAt || row.activatedAt || created?.at || "",
      kind: "Site added",
      detail: row.address ? `${row.name} · ${row.address}` : `${row.name} · ${org.name}`,
      organisationId: org.id,
      organisationName: org.name,
      href: orgHref,
    });
  }
  for (const user of listOrgUsers(org.id)) {
    const isSuperAdmin = /super admin/i.test(user.role);
    items.push({
      id: `user-${user.id}`,
      at: user.joinedAt || created?.at || "",
      kind: user.status === "Invited" ? (isSuperAdmin ? "Super Admin invited" : "User invited") : isSuperAdmin ? "Super Admin added" : "User added",
      detail: `${user.name} · ${user.role}`,
      organisationId: org.id,
      organisationName: org.name,
      href: orgHref,
    });
    if (user.lastActiveAt && user.status !== "Invited") {
      items.push({
        id: `login-${user.id}`,
        at: user.lastActiveAt,
        kind: "User signed in",
        detail: `${user.name} · ${user.role}`,
        organisationId: org.id,
        organisationName: org.name,
        href: orgHref,
      });
    }
  }
  for (const row of listListings().filter((item) => item.orgId === org.id)) {
    items.push({
      id: `list-${row.id}`,
      at: row.createdAt,
      kind: listingActivityKind(row.status),
      detail: `${getSite(row.siteId)?.name ?? row.food} · ${row.food}`,
      organisationId: org.id,
      organisationName: org.name,
      href: `/admin/listings/${row.id}`,
    });
  }
  for (const row of listCollections().filter((item) => item.orgId === org.id || item.recipientOrgId === org.id)) {
    items.push({
      id: `col-${row.id}`,
      at: row.occurredAt,
      kind: row.status === "completed" ? "Collection completed" : `Collection ${row.status.replaceAll("_", " ")}`,
      detail: `${getSite(row.siteId)?.name ?? "Site"} · ${row.food}`,
      organisationId: org.id,
      organisationName: org.name,
      href: `/admin/collections/${row.id}`,
    });
  }
  for (const row of listAdminAudit({ q: "", period: "all", organisationId: org.id, page: 1 })) {
    items.push({
      id: row.id,
      at: row.at,
      kind: row.action,
      detail: row.detail || row.entity,
      organisationId: org.id,
      organisationName: org.name,
      href: `/admin/organisations/${org.id}`,
    });
  }
  return mergeActivity(items);
}

export function listNetworkActivity(filters: AdminFilters, limit?: number): AdminActivityItem[] {
  const orgs = filteredOrganisations(filters);
  const allowed = new Set(filteredNetworkOrganisations(filters).map((org) => org.id));
  const { startDate, endDate } = rangeForFilters(filters, liveToday());
  const rows = mergeActivity([
    ...orgs.flatMap(collectOrganisationActivity),
    ...remoteAppActivity.filter((item) => allowed.has(item.organisationId)),
  ]).filter((item) => filters.period === "all" || inDateRange(item.at, startDate, endDate));
  return limit ? rows.slice(0, limit) : rows;
}

export function listOrganisationDirectoryActivity(filters: AdminFilters, limit = 5): AdminActivityItem[] {
  return listNetworkActivity(filters, limit);
}

export function listOrganisationInternalActivity(orgId: string, period: PeriodKey = "30", limit = 6, bounds?: PeriodBounds): AdminActivityItem[] {
  const org = getOrganisation(orgId);
  if (!org) return [];
  const { startDate, endDate } = periodRange(period, liveToday(), bounds);
  return collectOrganisationActivity(org)
    .filter((item) => period === "all" || inDateRange(item.at, startDate, endDate))
    .slice(0, limit);
}

function pathwayKg(rows: RecoveryTransaction[], pathway: RecoveryPathway) {
  return rows.filter((row) => row.pathway === pathway).reduce((sum, row) => sum + row.kg, 0);
}

function collectionImpactRows(rows: AdminCollection[]): RecoveryTransaction[] {
  return rows
    .filter((row) => row.status === "completed")
    .map((row) => ({
      id: row.id,
      occurredAt: row.occurredAt,
      kg: row.quantityKg,
      pathway: row.pathway,
      recipientId: row.recipientOrgId ?? row.orgId,
      recipientName: row.recipientName,
      snapshot: {
        groupId: "",
        groupName: "",
        territoryId: "",
        territoryName: "",
        clusterId: "",
        clusterName: "",
        siteId: row.siteId,
        siteName: getSite(row.siteId)?.name ?? "",
      },
    }));
}

export function buildOrgDetail(orgId: string, period: PeriodKey = "30", bounds?: PeriodBounds) {
  const org = getOrganisation(orgId);
  if (!org) return null;
  const previousRange = previousPeriodRange(period, liveToday(), bounds);
  const { startDate, endDate } = periodRange(period, liveToday(), bounds);
  const sites = listSites().filter((row) => row.orgId === orgId);
  const collections = listCollections().filter((row) => row.orgId === orgId || row.recipientOrgId === orgId);
  const periodCollections = collections.filter((row) => inDateRange(row.occurredAt, startDate, endDate));
  const previousCollections = collections.filter((row) => inDateRange(row.occurredAt, previousRange.startDate, previousRange.endDate));
  const currentRows = collectionImpactRows(periodCollections);
  const previousRows = collectionImpactRows(previousCollections);
  const allRows = collectionImpactRows(collections);
  const foodKg = currentRows.reduce((sum, row) => sum + row.kg, 0);
  const previousKg = previousRows.reduce((sum, row) => sum + row.kg, 0);
  const allKg = allRows.reduce((sum, row) => sum + row.kg, 0);
  const impact = calculateImpact(foodKg);
  const previousImpact = calculateImpact(previousKg);
  const allImpact = calculateImpact(allKg);
  const edibleKg = pathwayKg(currentRows, "people");
  const previousEdibleKg = pathwayKg(previousRows, "people");
  const allEdibleKg = pathwayKg(allRows, "people");
  const livestockKg = pathwayKg(currentRows, "livestock");
  const previousLivestockKg = pathwayKg(previousRows, "livestock");
  const meals = calculateImpact(edibleKg).mealsCreated;
  const previousMeals = calculateImpact(previousEdibleKg).mealsCreated;
  const users = listOrgUsers(orgId);
  const totalPathwayKg = allKg || foodKg;
  const pathwaySource = allRows.length ? allRows : currentRows;
  const pathways = PATHWAYS.map((pathway) => {
    const kg = pathwaySource.filter((row) => row.pathway === pathway).reduce((sum, row) => sum + row.kg, 0);
    return {
      pathway,
      label: PATHWAY_LABEL[pathway],
      kg,
      percent: totalPathwayKg > 0 ? Math.round((kg / totalPathwayKg) * 100) : 0,
      color: ADMIN_PATHWAY_COLORS[pathway],
    };
  });
  const periodPathways = PATHWAYS.map((pathway) => {
    const rows = currentRows.filter((row) => row.pathway === pathway);
    const kg = rows.reduce((sum, row) => sum + row.kg, 0);
    return {
      pathway,
      label: PATHWAY_LABEL[pathway],
      kg,
      collections: rows.length,
      percent: foodKg > 0 ? Math.round((kg / foodKg) * 100) : 0,
      color: ADMIN_PATHWAY_COLORS[pathway],
    };
  });

  const asProvider = collections.filter((row) => row.orgId === orgId && row.status === "completed");
  const asReceiver = collections.filter((row) => row.recipientOrgId === orgId && row.orgId !== orgId && row.status === "completed");
  const partnerCounts = (rows: AdminCollection[], key: "orgId" | "recipientOrgId") => {
    const counts = new Map<string, { id: string; name: string; type?: OrgTypeId; collections: number }>();
    for (const row of rows) {
      const id = key === "orgId" ? row.orgId : row.recipientOrgId;
      if (!id || id === orgId) continue;
      const partner = getOrganisation(id);
      const current = counts.get(id) ?? { id, name: partner?.name ?? row.recipientName, type: partner?.type, collections: 0 };
      current.collections += 1;
      counts.set(id, current);
    }
    return [...counts.values()].sort((a, b) => b.collections - a.collections);
  };
  const providers = partnerCounts(asReceiver, "orgId");
  const receivers = partnerCounts(asProvider, "recipientOrgId");
  const siteCounts = new Map<string, number>();
  for (const row of asProvider) {
    if (getSite(row.siteId)?.orgId !== orgId) continue;
    siteCounts.set(row.siteId, (siteCounts.get(row.siteId) ?? 0) + 1);
  }
  for (const row of asReceiver) {
    const site = matchOwnSite(orgId, row.recipientName);
    if (!site) continue;
    siteCounts.set(site.id, (siteCounts.get(site.id) ?? 0) + 1);
  }
  const ownSites = sites
    .map((site) => ({ id: site.id, name: site.name, collections: siteCounts.get(site.id) ?? 0 }))
    .sort((a, b) => b.collections - a.collections || a.name.localeCompare(b.name));
  const receiverTypes = receivers.reduce(
    (acc, item) => {
      if (item.type === "charity") acc.charities += 1;
      else if (item.type === "farmer") acc.farms += 1;
      else acc.other += 1;
      return acc;
    },
    { charities: 0, farms: 0, other: 0 },
  );

  const invited = users.filter((row) => row.status === "Invited").length;
  const recentActivity = listOrganisationInternalActivity(orgId, period, 6);

  return {
    org,
    profile: orgProfile(org),
    sites,
    listings: listListings()
      .filter((row) => row.orgId === orgId)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt)),
    collections: collections.sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)),
    users,
    activityStatus: orgActivityStatus(orgId),
    lastActivityAt: lastOrgActivityAt(orgId),
    priorLabel: priorLabel(period),
    period,
    recentActivity,
    headlines: {
      sites: sites.length,
      activeSites: sites.filter((site) => site.status === "Active").length,
      users: org.users,
      activeUsers: Math.max(0, org.users - invited),
      collections: periodCollections.filter((row) => row.status === "completed").length,
      collectionsDelta: periodCollections.filter((row) => row.status === "completed").length - previousCollections.filter((row) => row.status === "completed").length,
      recoveredKg: foodKg,
      recoveredDelta: foodKg - previousKg,
      co2: impact.co2AvoidedKg,
      co2Delta: impact.co2AvoidedKg - previousImpact.co2AvoidedKg,
      livestockKg,
      livestockDelta: livestockKg - previousLivestockKg,
      edibleKg,
      edibleDelta: edibleKg - previousEdibleKg,
      meals,
      mealsDelta: meals - previousMeals,
    },
    allTime: {
      recoveredKg: allKg || foodKg,
      edibleKg: allRows.length ? allEdibleKg : edibleKg,
      livestockKg: allRows.length ? pathwayKg(allRows, "livestock") : livestockKg,
      meals: calculateImpact(allRows.length ? allEdibleKg : edibleKg).mealsCreated,
      co2: allImpact.co2AvoidedKg || impact.co2AvoidedKg,
      value: allImpact.foodValue || impact.foodValue,
      collections: allRows.length || collections.filter((row) => row.status === "completed").length,
    },
    series: impactOverTime(currentRows.length ? currentRows : allRows, period, liveToday(), bounds),
    pathways,
    periodPathways,
    relationships: {
      isProvider: org.roles.includes("surplus_provider"),
      isReceiver: org.roles.includes("surplus_receiver"),
      collectionsAsProvider: asProvider.length,
      collectionsAsReceiver: asReceiver.length,
      providers,
      receivers,
      ownSites,
      providerCount: providers.length,
      receiverSummary: receiverTypes,
      siteCount: sites.length,
    },
  };
}

function isAssignedSiteAdmin(user: AdminOrgUser, siteId: string) {
  return isSiteAdminRole(user.role) && (user.siteIds?.includes(siteId) ?? false);
}

export function buildSiteDetail(siteId: string, period: PeriodKey = "30", bounds?: PeriodBounds) {
  const site = getSite(siteId);
  if (!site) return null;
  const org = getOrganisation(site.orgId);
  if (!org) return null;
  const directory = toDirectorySite(site, period, bounds);
  const harbour = site.orgId === "harbour" ? demoNetworkSites.find((item) => item.id === site.id) : undefined;
  const profile = orgProfile(org);
  const { startDate, endDate } = periodRange(period, liveToday(), bounds);
  const listings = listListings().filter((row) => row.siteId === site.id);
  const outbound = listCollections().filter((row) => row.siteId === site.id);
  const inbound = listCollections().filter((row) => {
    if (row.recipientOrgId !== org.id || row.orgId === org.id) return false;
    return matchOwnSite(org.id, row.recipientName)?.id === site.id;
  });
  const lists =
    org.roles.includes("surplus_provider") ||
    Boolean(harbour) ||
    outbound.some((row) => row.recipientOrgId !== org.id);
  const collects = org.roles.includes("surplus_receiver") || inbound.length > 0;
  const participation: "lists" | "collects" | "both" = lists && collects ? "both" : collects ? "collects" : "lists";
  const periodOutbound = outbound.filter((row) => inDateRange(row.occurredAt, startDate, endDate) && row.status === "completed");
  const periodInbound = inbound.filter((row) => inDateRange(row.occurredAt, startDate, endDate) && row.status === "completed");
  const operational = lists && collects ? [...periodOutbound, ...periodInbound] : collects ? periodInbound : periodOutbound;
  const allOperational = lists && collects ? [...outbound, ...inbound] : collects ? inbound : outbound;
  const harbourRows = harbour
    ? recoveryTransactions.filter((row) => row.snapshot.siteId === site.id && inDateRange(row.occurredAt, startDate, endDate))
    : [];
  const currentRows = harbour ? harbourRows : collectionImpactRows(operational);
  const allRows = harbour
    ? recoveryTransactions.filter((row) => row.snapshot.siteId === site.id)
    : collectionImpactRows(allOperational);
  const foodKg = currentRows.reduce((sum, row) => sum + row.kg, 0);
  const impact = calculateImpact(foodKg);
  const pathways = PATHWAYS.map((pathway) => {
    const kg = currentRows.filter((row) => row.pathway === pathway).reduce((sum, row) => sum + row.kg, 0);
    return {
      pathway,
      label: PATHWAY_LABEL[pathway],
      kg,
      percent: foodKg > 0 ? Math.round((kg / foodKg) * 100) : 0,
      color: ADMIN_PATHWAY_COLORS[pathway],
    };
  });
  const users = listOrgUsers(org.id)
    .filter((row) => {
      if (harbour) {
        const assigned = demoUsers.find((user) => user.id === row.id)?.siteId;
        return assigned === site.id || assigned === "all";
      }
      if (row.siteIds?.includes(site.id)) return true;
      if (site.contactEmail && row.email.toLowerCase() === site.contactEmail.toLowerCase()) return true;
      return false;
    })
    .map((row) => {
      const assigned = demoUsers.find((user) => user.id === row.id);
      const enterpriseWide =
        assigned?.site === "All sites" ||
        row.role === "Organisation admin" ||
        row.role === "Head admin" ||
        /super admin|enterprise admin/i.test(row.role);
      return {
        ...row,
        scope: enterpriseWide && !row.siteIds?.includes(site.id) ? "All sites" : site.name,
      };
    });
  const lastUserActivityAt =
    users
      .map((row) => row.lastActiveAt)
      .filter((value): value is string => Boolean(value))
      .sort()
      .at(-1) ?? null;
  const createdAt = site.createdAt ?? harbour?.createdAt ?? harbour?.activatedAt ?? null;
  const recentSource = [...outbound, ...inbound]
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    .filter((row) => inDateRange(row.occurredAt, startDate, endDate))
    .slice(0, 5);
  const recent = recentSource.length
    ? recentSource.map((row) => ({
        id: row.id,
        date: new Date(row.occurredAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
        activity: PATHWAY_LABEL[row.pathway],
        food: row.food,
        quantity: formatKg(row.quantityKg),
        recipient: row.recipientName,
        status: row.status === "completed" ? "Completed" : row.status.replaceAll("_", " "),
        href: `/admin/collections/${row.id}`,
      }))
    : harbourRows.slice(0, 5).map((row) => ({
        id: row.id,
        date: new Date(row.occurredAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
        activity: PATHWAY_LABEL[row.pathway],
        food: foodCategoryFor(row),
        quantity: formatKg(row.kg),
        recipient: row.recipientName,
        status: formatLastActivity(row.occurredAt) === "Today" || formatLastActivity(row.occurredAt) === "Yesterday" ? "Claimed" : "Completed",
        href: `/admin/collections`,
      }));
  const audit = listAdminAudit({ q: "", period: "all", organisationId: org.id, page: 1 }).filter(
    (row) => row.siteId === site.id || row.entity === site.name,
  );
  const activityFeed = harbour
    ? [
        ...activityForSite(site.id).map((row) => ({
          id: row.id,
          type: row.type,
          time: row.time,
          title: row.title,
          body: row.body,
          href: row.type === "Collection" ? `/admin/collections` : `/admin/audit`,
        })),
        ...audit.slice(0, 4).map((row) => ({
          id: `audit-${row.id}`,
          type: "Alert" as const,
          time: formatLastActivity(row.at),
          title: row.action,
          body: row.detail,
          href: `/admin/audit`,
        })),
      ]
    : [
        ...[...outbound, ...inbound].slice(0, 12).map((row) => ({
          id: `col-${row.id}`,
          type: "Collection" as const,
          time: formatLastActivity(row.occurredAt),
          title: `${site.name} collection ${row.status === "completed" ? "completed" : row.status.replaceAll("_", " ")}`,
          body: `${row.food} · ${formatKg(row.quantityKg)} went to ${row.recipientName}.`,
          href: `/admin/collections/${row.id}`,
        })),
        ...listings.slice(0, 8).map((row) => ({
          id: `list-${row.id}`,
          type: "Listing" as const,
          time: formatLastActivity(row.createdAt),
          title: `${row.code} ${row.status.replaceAll("_", " ")}`,
          body: `${row.food} listed from ${site.name}.`,
          href: `/admin/listings/${row.id}`,
        })),
        ...audit.slice(0, 6).map((row) => ({
          id: `audit-${row.id}`,
          type: "Alert" as const,
          time: formatLastActivity(row.at),
          title: row.action,
          body: row.detail,
          href: `/admin/audit`,
        })),
      ].slice(0, 20);
  const notifications = [
    directory.activity === "never_activated" ? "Site created but has not gone live on Saveful." : null,
    directory.activity === "none_in_period" ? "No listing or collection activity in the selected period." : null,
    directory.siteStatus === "deactivated" ? "Site is deactivated. Historical recovery records stay unchanged." : null,
    harbour && !harbour.hasManager ? "No site manager assigned." : null,
  ].filter((value): value is string => Boolean(value));

  return {
    site,
    org,
    profile,
    directory,
    harbour,
    participation,
    createdAt,
    lastActivityAt: directory.lastActivityAt,
    lastUserActivityAt,
    users,
    listings,
    collections: [...outbound, ...inbound].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)),
    impact: {
      foodKg,
      mealsCreated: impact.mealsCreated,
      co2AvoidedKg: impact.co2AvoidedKg,
      foodValue: impact.foodValue,
      collections: currentRows.length,
      organisations: new Set(currentRows.map((row) => row.recipientName)).size,
    },
    pathways,
    foods: foodInsights(currentRows),
    organisations: organisationInsights(currentRows),
    series: impactOverTime(currentRows.length ? currentRows : allRows, period, liveToday(), bounds),
    recent,
    activityFeed,
    notifications,
    audit,
    ops: harbour
      ? {
          primaryContact:
            harbour.primaryContact || harbour.managerName || profile.contactName || "Not assigned",
          siteAdmin: harbour.primaryContact || harbour.managerName || profile.contactName || "Not assigned",
          collectionHours: "Mon–Fri 2:00 pm – 5:00 pm",
          collectionInstructions:
            harbour.collectionInstructions ||
            "Ask for the kitchen manager on arrival. Historical recovery records stay unchanged if this site is reassigned.",
          phone: harbour.mobile && harbour.mobile !== "-" ? harbour.mobile : "",
          email: harbour.email || "",
        }
      : {
          primaryContact:
            site.contactName ||
            site.managerName ||
            listOrgUsers(org.id).find((row) => isAssignedSiteAdmin(row, site.id))?.name ||
            "Not assigned",
          siteAdmin:
            site.contactName ||
            site.managerName ||
            listOrgUsers(org.id).find((row) => isAssignedSiteAdmin(row, site.id))?.name ||
            "Not assigned",
          collectionHours:
            site.collectionDays?.length && site.collectionFrom && site.collectionTo
              ? formatCollectionHours(site.collectionDays, site.collectionFrom, site.collectionTo)
              : "—",
          collectionInstructions: site.collectionInstructions?.trim() || "—",
          phone: site.managerPhone || "",
          email:
            site.contactEmail ||
            listOrgUsers(org.id).find((row) => isAssignedSiteAdmin(row, site.id))?.email ||
            "",
        },
  };
}

export function roleShortLabel(roles: ParticipationRoleId[]) {
  const label = participationLabel(roles);
  if (label === "Surplus provider") return "Provider";
  if (label === "Surplus receiver") return "Receiver";
  return label;
}

export function pathwayLabel(pathway: RecoveryPathway) {
  return PATHWAY_LABEL[pathway];
}

export { ORG_TYPES as ADMIN_ORG_TYPES };
