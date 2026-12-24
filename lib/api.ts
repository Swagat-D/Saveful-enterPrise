import { readEnterpriseToken } from "@/lib/portalSession";

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "https://s4b.saveful.app/api/v1"
).replace(/\/$/, "");

export { ACCESS_TOKEN_KEY } from "@/lib/portalSession";

export class ApiError extends Error {
  status: number;
  code?: string;
  /** Extra fields from the error body, e.g. `module` on MODULE_REQUIRED. */
  details?: Record<string, unknown>;

  constructor(message: string, status: number, code?: string, details?: Record<string, unknown>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export type PlatformUser = {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  platformRole: string;
};

export type AuthLoginResponse = {
  accessToken: string;
  user: PlatformUser;
  organisation?: {
    id: number;
    name: string;
  };
  role?: {
    orgRole?: string | null;
    enterpriseRole?: string | null;
    siteRole?: string | null;
  };
};

export type AuthProfileResponse = {
  user: PlatformUser & { phoneNumber?: string | null };
  organisation: { id: number; name: string; type?: string } | null;
  role: {
    platformRole: string;
    orgRole: string | null;
    enterpriseRole?: string | null;
    siteRole: string | null;
  };
  subscription?: {
    plan?: { name?: string | null; displayName?: string | null };
    status?: string | null;
  } | null;
  sites?: Array<{ id: number; name?: string }>;
};

export type InvitationPreview = {
  email: string;
  firstName: string;
  lastName: string;
  enterprise: string;
  role: string;
  expiresAt: string;
  termsVersion: string;
  invitedByName?: string;
  siteName?: string;
};

export type EnterpriseProfileResponse = {
  editable: {
    enterpriseName: string;
    primaryContactName: string | null;
    primaryContactEmail: string | null;
    primaryContactPhone: string | null;
    logoUrl: string | null;
    timezone: string;
    measurementUnit: "METRIC" | "IMPERIAL";
  };
  readOnly: {
    enterpriseId: string;
    accountStatus: EnterpriseAccountStatus;
    country: string;
    currency: string;
    address: string | null;
    contractStartDate: string | null;
    contractEndDate: string | null;
    billingFrequency: string | null;
    contractStatus: string | null;
    enterprisePlan: string;
  };
};

export type ApiEnterpriseUser = {
  id: number | null;
  invitationId?: number | null;
  firstName: string;
  lastName: string;
  email: string;
  mobile?: string | null;
  role: string;
  status: "ACTIVE" | "INVITED" | "DEACTIVATED" | string;
  lastLoginAt?: string | null;
  joinedAt?: string | null;
  invitationSentAt?: string | null;
  scopes?: Array<{
    scopeType: string;
    scopeId: number | null;
    name?: string | null;
  }>;
};

export type ApiEnterpriseInvite = {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  mobile?: string | null;
  role: string;
  status: "INVITED" | string;
  invitationSentAt: string;
  expiresAt: string;
  scopes?: Array<{
    scopeType: string;
    scopeId: number | null;
    name?: string | null;
  }>;
};

export type ApiSiteRow = {
  id: number;
  siteName: string;
  siteCode?: string | null;
  address: string;
  postcode?: string | null;
  contactName?: string;
  contactEmail?: string;
  phoneNumber?: string;
  isActive?: boolean;
  createdAt?: string;
  latitude?: number | null;
  longitude?: number | null;
  collectionDays?: string[];
  collectionStartTime?: string | null;
  collectionEndTime?: string | null;
  collectionInstructions?: string | null;
  groupId?: number | null;
  clusterId?: number | null;
  territoryId?: number | null;
  managers?: Array<{
    userId: number;
    user?: { firstName?: string; lastName?: string; email?: string; phoneNumber?: string };
  }>;
};

export function getOrganisationSiteDetails(siteId: number) {
  return apiFetch<{
    site: ApiSiteRow;
    managers?: ApiSiteRow["managers"];
    staff?: ApiSiteRow["managers"];
  }>(`/sites/${siteId}/details`, { auth: true });
}

export type CreateOrganisationSiteInput = {
  siteName: string;
  address: string;
  postcode?: string;
  contactName?: string;
  contactEmail?: string;
  phoneNumber?: string;
  latitude: number;
  longitude: number;
  collectionDays?: string[];
  collectionStartTime?: string;
  collectionEndTime?: string;
  collectionInstructions?: string;
  groupId?: number | null;
  clusterId?: number | null;
  territoryId?: number | null;
};

export type CreatedOrganisationSite = {
  message: string;
  site: ApiSiteRow;
};

export function createOrganisationSite(input: CreateOrganisationSiteInput) {
  return apiFetch<CreatedOrganisationSite>("/sites", {
    method: "POST",
    auth: true,
    body: JSON.stringify(input),
  });
}

export function updateOrganisationSite(siteId: number, input: Partial<CreateOrganisationSiteInput>) {
  return apiFetch<CreatedOrganisationSite>(`/sites/${siteId}`, {
    method: "PATCH",
    auth: true,
    body: JSON.stringify(input),
  });
}

export function inviteSiteUser(
  siteId: number,
  input: { firstName: string; lastName: string; email: string; mobile?: string },
) {
  return apiFetch<{ message: string; invitation: { id: number; email: string; status: string } }>(
    `/enterprise/users/sites/${siteId}/users`,
    {
      method: "POST",
      auth: true,
      body: JSON.stringify(input),
    },
  );
}

export function inviteAdminSiteUser(
  organisationId: string | number,
  siteId: number,
  input: { firstName: string; lastName: string; email: string; mobile?: string },
) {
  return apiFetch<{ message: string; invitation: { id: number; email: string; status: string } }>(
    `/admin/enterprise/${organisationId}/sites/${siteId}/users`,
    {
      method: "POST",
      auth: true,
      body: JSON.stringify(input),
    },
  );
}

export function inviteEnterpriseUser(input: {
  firstName: string;
  lastName: string;
  email: string;
  mobile?: string;
  role: string;
  siteAdminForSiteId?: number;
  scopes?: Array<{ scopeType: string; scopeId?: number | null }>;
}) {
  return apiFetch<{ message: string; invitation: { id: number; email: string; status: string } }>(
    "/enterprise/users",
    {
      method: "POST",
      auth: true,
      body: JSON.stringify(input),
    },
  );
}

export function updateEnterpriseUser(
  userId: number,
  input: { firstName?: string; lastName?: string; mobile?: string; role?: string },
) {
  return apiFetch<{ id: number }>(`/enterprise/users/${userId}`, {
    method: "PATCH",
    auth: true,
    body: JSON.stringify(input),
  });
}

export function setEnterpriseUserScopes(
  userId: number,
  scopes: Array<{ scopeType: string; scopeId?: number | null }>,
) {
  return apiFetch<{ id: number }>(`/enterprise/users/${userId}/scopes`, {
    method: "PUT",
    auth: true,
    body: JSON.stringify({ scopes }),
  });
}

export function resendEnterpriseInvite(invitationId: number) {
  return apiFetch<{ message: string }>(`/enterprise/invites/${invitationId}/resend`, {
    method: "POST",
    auth: true,
  });
}

export function resendEnterpriseUserInvite(userId: number) {
  return apiFetch<{ message: string }>(`/enterprise/users/${userId}/resend-invite`, {
    method: "POST",
    auth: true,
  });
}

export function assignExistingSiteAdmin(siteId: number, userId: number) {
  return apiFetch<{ message: string }>(`/sites/${siteId}/assign-admin`, {
    method: "POST",
    auth: true,
    body: JSON.stringify({ userId }),
  });
}

export function createAdminOrganisationSite(organisationId: string | number, input: CreateOrganisationSiteInput) {
  return apiFetch<CreatedOrganisationSite>(`/admin/enterprise/${organisationId}/sites`, {
    method: "POST",
    auth: true,
    body: JSON.stringify(input),
  });
}

export function updateAdminOrganisationSite(
  organisationId: string | number,
  siteId: number,
  input: Partial<CreateOrganisationSiteInput>,
) {
  return apiFetch<CreatedOrganisationSite>(`/admin/enterprise/${organisationId}/sites/${siteId}`, {
    method: "PATCH",
    auth: true,
    body: JSON.stringify(input),
  });
}

/** Deactivate or reactivate a site; people keep their access to it. */
export function setAdminOrganisationSiteStatus(organisationId: string | number, siteId: number, isActive: boolean) {
  return apiFetch<CreatedOrganisationSite>(`/admin/enterprise/${organisationId}/sites/${siteId}/status`, {
    method: "PATCH",
    auth: true,
    body: JSON.stringify({ isActive }),
  });
}

export function inviteAdminEnterpriseUser(
  organisationId: string | number,
  input: {
    firstName: string;
    lastName: string;
    email: string;
    mobile?: string;
    role: string;
    siteAdminForSiteId?: number;
    scopes?: Array<{ scopeType: string; scopeId?: number | null }>;
  },
) {
  return apiFetch<{ message: string; invitation: { id: number; email: string; status: string } }>(
    `/admin/enterprise/${organisationId}/users`,
    {
      method: "POST",
      auth: true,
      body: JSON.stringify(input),
    },
  );
}

/** Platform admin: send a fresh link for a pending or expired Enterprise invitation. */
export function resendAdminEnterpriseInvite(organisationId: string | number, invitationId: number) {
  return apiFetch<{ message: string; expiresAt?: string }>(
    `/admin/enterprise/${organisationId}/invites/${invitationId}/resend`,
    { method: "POST", auth: true },
  );
}

export function setAdminEnterpriseUserRole(
  organisationId: string | number,
  userId: number,
  role: string,
  siteIds: number[] = [],
) {
  return apiFetch<{ message: string; role: string; roleLabel: string; siteIds?: number[] }>(
    `/admin/enterprise/${organisationId}/users/${userId}/role`,
    {
      method: "PATCH",
      auth: true,
      body: JSON.stringify({ role, siteIds }),
    },
  );
}

export function assignAdminSiteAdmin(organisationId: string | number, siteId: number, userId: number) {
  return apiFetch<{ message: string }>(`/admin/enterprise/${organisationId}/sites/${siteId}/assign-admin`, {
    method: "POST",
    auth: true,
    body: JSON.stringify({ userId }),
  });
}

export function getAdminEnterpriseStructure(organisationId: string | number) {
  return apiFetch<EnterpriseStructureResponse>(`/admin/enterprise/${organisationId}/structure`, { auth: true });
}

export type AdminStructureKind = "groups" | "clusters" | "territories";

export function createAdminEnterpriseStructure(
  organisationId: string | number,
  kind: AdminStructureKind,
  input: { name: string; code?: string; description?: string },
) {
  return apiFetch<EnterpriseStructureUnit>(`/admin/enterprise/${organisationId}/${kind}`, {
    method: "POST",
    auth: true,
    body: JSON.stringify(input),
  });
}

export function updateAdminEnterpriseStructure(
  organisationId: string | number,
  kind: AdminStructureKind,
  id: number,
  input: { name?: string; code?: string; description?: string },
) {
  return apiFetch<EnterpriseStructureUnit>(`/admin/enterprise/${organisationId}/${kind}/${id}`, {
    method: "PATCH",
    auth: true,
    body: JSON.stringify(input),
  });
}

export function deactivateAdminEnterpriseStructure(
  organisationId: string | number,
  kind: AdminStructureKind,
  id: number,
) {
  return apiFetch<{ message: string }>(`/admin/enterprise/${organisationId}/${kind}/${id}/deactivate`, {
    method: "POST",
    auth: true,
  });
}

export function reactivateAdminEnterpriseStructure(
  organisationId: string | number,
  kind: AdminStructureKind,
  id: number,
) {
  return apiFetch<{ message: string }>(`/admin/enterprise/${organisationId}/${kind}/${id}/reactivate`, {
    method: "POST",
    auth: true,
  });
}

export function deleteAdminEnterpriseStructure(
  organisationId: string | number,
  kind: AdminStructureKind,
  id: number,
) {
  return apiFetch<{ message: string }>(`/admin/enterprise/${organisationId}/${kind}/${id}`, {
    method: "DELETE",
    auth: true,
  });
}

export type AdminApiSiteRow = {
  id: number;
  organisationId: number;
  organisationName: string;
  enterpriseId?: string | null;
  siteName: string;
  siteCode?: string | null;
  address: string;
  postcode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  contactName?: string | null;
  contactEmail?: string | null;
  phoneNumber?: string | null;
  collectionDays?: string[];
  collectionStartTime?: string | null;
  collectionEndTime?: string | null;
  collectionInstructions?: string | null;
  isActive: boolean;
  createdAt?: string | null;
  activatedAt?: string | null;
  lastActivityAt?: string | null;
  groupId?: number | null;
  groupName?: string | null;
  clusterId?: number | null;
  clusterName?: string | null;
  territoryId?: number | null;
  territoryName?: string | null;
  managers?: Array<{
    userId?: number | null;
    user?: { firstName?: string; lastName?: string; email?: string; phoneNumber?: string };
  }>;
};

export async function listAdminSites() {
  try {
    return await apiFetch<{ sites: AdminApiSiteRow[] }>("/admin/sites", { auth: true });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return apiFetch<{ sites: AdminApiSiteRow[] }>("/admin/enterprise/sites", { auth: true });
    }
    throw error;
  }
}

export type OrganisationSitesResponse = {
  sites?: ApiSiteRow[];
  site?: ApiSiteRow;
  organisation?: { id: number; name: string; logoUrl?: string | null };
};

export type EnterpriseStructureUnit = {
  id: number;
  name: string;
  code?: string | null;
  description?: string | null;
  isActive: boolean;
  siteCount?: number;
};

export type EnterpriseStructureResponse = {
  totalSites?: number;
  unassignedSites?: Array<{ id: number; name: string }>;
  groups: Array<
    EnterpriseStructureUnit & {
      clusters?: Array<{ id: number; name: string; isActive: boolean; siteCount: number }>;
    }
  >;
  clusters?: EnterpriseStructureUnit[];
  territories: EnterpriseStructureUnit[];
};

export type EnterpriseGroupRow = {
  id: number;
  name: string;
  code?: string | null;
  isActive: boolean;
  clusterCount?: number;
  siteCount?: number;
  clusters?: Array<{ id: number; name: string; siteCount: number }>;
};

export type EnterpriseClusterRow = {
  id: number;
  name: string;
  code?: string | null;
  isActive: boolean;
  group?: { id: number; name: string } | null;
  siteCount?: number;
};

export type EnterpriseTerritoryRow = {
  id: number;
  name: string;
  code?: string | null;
  isActive: boolean;
  siteCount?: number;
};

function structureListQuery(options?: { groupId?: number; includeInactive?: boolean }) {
  const params = new URLSearchParams();
  if (options?.groupId) params.set("groupId", String(options.groupId));
  if (options?.includeInactive) params.set("includeInactive", "true");
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function listEnterpriseGroups(options?: { includeInactive?: boolean }) {
  return apiFetch<EnterpriseGroupRow[]>(`/enterprise/groups${structureListQuery(options)}`, { auth: true });
}

export function listEnterpriseClusters(options?: { groupId?: number; includeInactive?: boolean }) {
  return apiFetch<EnterpriseClusterRow[]>(`/enterprise/clusters${structureListQuery(options)}`, {
    auth: true,
  });
}

export function listEnterpriseTerritories(options?: { includeInactive?: boolean }) {
  return apiFetch<EnterpriseTerritoryRow[]>(`/enterprise/territories${structureListQuery(options)}`, {
    auth: true,
  });
}

export function createEnterpriseGroup(input: { name: string; code?: string; description?: string }) {
  return apiFetch<EnterpriseGroupRow>("/enterprise/groups", {
    method: "POST",
    auth: true,
    body: JSON.stringify(input),
  });
}

export function updateEnterpriseGroup(
  id: number,
  input: { name?: string; code?: string; description?: string; isActive?: boolean },
) {
  return apiFetch<EnterpriseGroupRow>(`/enterprise/groups/${id}`, {
    method: "PATCH",
    auth: true,
    body: JSON.stringify(input),
  });
}

export function deleteEnterpriseGroup(id: number) {
  return apiFetch<{ message: string }>(`/enterprise/groups/${id}`, { method: "DELETE", auth: true });
}

export function createEnterpriseCluster(input: { name: string; code?: string; description?: string }) {
  return apiFetch<EnterpriseClusterRow>("/enterprise/clusters", {
    method: "POST",
    auth: true,
    body: JSON.stringify(input),
  });
}

export function updateEnterpriseCluster(
  id: number,
  input: { name?: string; code?: string; description?: string; isActive?: boolean },
) {
  return apiFetch<EnterpriseClusterRow>(`/enterprise/clusters/${id}`, {
    method: "PATCH",
    auth: true,
    body: JSON.stringify(input),
  });
}

export function deleteEnterpriseCluster(id: number) {
  return apiFetch<{ message: string }>(`/enterprise/clusters/${id}`, { method: "DELETE", auth: true });
}

export function createEnterpriseTerritory(input: { name: string; code?: string; description?: string }) {
  return apiFetch<EnterpriseTerritoryRow>("/enterprise/territories", {
    method: "POST",
    auth: true,
    body: JSON.stringify(input),
  });
}

export function updateEnterpriseTerritory(
  id: number,
  input: { name?: string; code?: string; description?: string; isActive?: boolean },
) {
  return apiFetch<EnterpriseTerritoryRow>(`/enterprise/territories/${id}`, {
    method: "PATCH",
    auth: true,
    body: JSON.stringify(input),
  });
}

export function deleteEnterpriseTerritory(id: number) {
  return apiFetch<{ message: string }>(`/enterprise/territories/${id}`, { method: "DELETE", auth: true });
}

type ApiFetchOptions = RequestInit & {
  auth?: boolean;
  timeoutMs?: number;
};

function messageFromBody(body: unknown, fallback: string) {
  if (!body || typeof body !== "object") return fallback;
  const message = (body as { message?: unknown }).message;
  if (Array.isArray(message)) {
    const joined = message.filter((item) => typeof item === "string" && item.trim()).join(". ");
    return joined || fallback;
  }
  if (typeof message === "string" && message.trim()) return message;
  return fallback;
}

export function getAccessToken() {
  return readEnterpriseToken();
}

let unauthorizedHandler: (() => void) | null = null;

export function onUnauthorized(handler: () => void) {
  unauthorizedHandler = handler;
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { auth = false, headers, timeoutMs, signal, ...rest } = options;
  const nextHeaders = new Headers(headers);
  if (rest.body && !(rest.body instanceof FormData) && !nextHeaders.has("Content-Type")) {
    nextHeaders.set("Content-Type", "application/json");
  }
  if (auth) {
    const token = getAccessToken();
    if (token) nextHeaders.set("Authorization", `Bearer ${token}`);
  }

  const timeout = timeoutMs && timeoutMs > 0 ? AbortSignal.timeout(timeoutMs) : null;
  const requestSignal = signal && timeout ? AbortSignal.any([signal, timeout]) : signal ?? timeout ?? undefined;

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`, {
      ...rest,
      headers: nextHeaders,
      signal: requestSignal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new ApiError("Saveful took too long to respond. Wait a moment and try again.", 0);
    }
    throw new ApiError("Unable to reach Saveful. Check your connection and try again.", 0);
  }

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    if (auth && response.status === 401) unauthorizedHandler?.();
    const code = body && typeof body === "object" && typeof (body as { error?: unknown }).error === "string"
      ? (body as { error: string }).error
      : undefined;
    throw new ApiError(
      messageFromBody(body, `Request failed (${response.status})`),
      response.status,
      code,
      // The whole error body (Savers errors carry `code` and `details` here), as businessFetch does.
      body && typeof body === "object" ? (body as Record<string, unknown>) : undefined,
    );
  }
  return body as T;
}

export function loginWithPassword(email: string, password: string) {
  return apiFetch<AuthLoginResponse>("/auth/login", {
    method: "POST",
    timeoutMs: 20000,
    body: JSON.stringify({
      email: email.trim().toLowerCase(),
      password,
    }),
  });
}

export function requestPasswordReset(email: string) {
  return apiFetch<{ message: string }>("/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });
}

export function resetPasswordWithOtp(input: { email: string; otp: string; newPassword: string }) {
  return apiFetch<{ message: string }>("/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({
      email: input.email.trim().toLowerCase(),
      otp: input.otp.trim(),
      newPassword: input.newPassword,
    }),
  });
}

export function registerPlatformAdmin(input: {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}) {
  return apiFetch<{ message: string; userId: number }>("/auth/register/platform-admin", {
    method: "POST",
    body: JSON.stringify({
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      email: input.email.trim().toLowerCase(),
      password: input.password,
    }),
  });
}

export type EnterpriseAccountStatus = "PENDING" | "ACTIVE" | "SUSPENDED" | "CLOSED";
export type MeasurementUnit = "METRIC" | "IMPERIAL";
export type ApiRegion = "AU" | "IN" | "US";

export type ProvisionEnterpriseInput = {
  enterpriseName: string;
  address: string;
  country: string;
  timezone: string;
  adminFirstName: string;
  adminLastName: string;
  adminEmail: string;
  adminMobile?: string;
  enterpriseId?: string;
  currency?: string;
  measurementUnit?: MeasurementUnit;
  region?: ApiRegion;
  logoUrl?: string;
};

export type ProvisionEnterpriseResponse = {
  message: string;
  organisationId: number;
  enterpriseId: string;
  accountStatus: EnterpriseAccountStatus;
  nextStep?: string;
};

export type EnterpriseListItem = {
  organisationId: number;
  enterpriseId: string;
  name: string;
  accountStatus: EnterpriseAccountStatus;
  country: string;
  currency: string;
  sites: number;
  users: number;
  lastLoginAt?: string | null;
  createdAt?: string | null;
  contract: {
    organisationId: number;
    status: string;
    startDate: string;
    endDate: string | null;
    billingFrequency: string;
  } | null;
};

function provisionFields(input: ProvisionEnterpriseInput) {
  return {
    enterpriseName: input.enterpriseName.trim(),
    address: input.address.trim(),
    country: input.country.trim().toUpperCase(),
    timezone: input.timezone.trim(),
    adminFirstName: input.adminFirstName.trim(),
    adminLastName: input.adminLastName.trim(),
    adminEmail: input.adminEmail.trim().toLowerCase(),
    ...(input.adminMobile?.trim() ? { adminMobile: input.adminMobile.trim() } : {}),
    ...(input.currency?.trim() ? { currency: input.currency.trim().toUpperCase() } : {}),
    ...(input.measurementUnit ? { measurementUnit: input.measurementUnit } : {}),
    ...(input.region ? { region: input.region } : {}),
    ...(input.logoUrl?.trim() ? { logoUrl: input.logoUrl.trim() } : {}),
  };
}

export function provisionEnterprise(input: ProvisionEnterpriseInput & { logoFile?: File | null }) {
  const fields = provisionFields(input);
  if (input.logoFile) {
    const body = new FormData();
    for (const [key, value] of Object.entries(fields)) {
      if (value) body.append(key, value);
    }
    body.append("logo", input.logoFile);
    return apiFetch<ProvisionEnterpriseResponse>("/admin/enterprise/provision", {
      method: "POST",
      auth: true,
      body,
    });
  }
  return apiFetch<ProvisionEnterpriseResponse>("/admin/enterprise/provision", {
    method: "POST",
    auth: true,
    body: JSON.stringify(fields),
  });
}

export function listEnterprises() {
  return apiFetch<EnterpriseListItem[]>("/admin/enterprise", { auth: true });
}

export type AdminDashboardSummary = {
  from: string | null;
  to: string;
  previousFrom: string | null;
  previousTo: string | null;
  organisations: number;
  sites: number;
  activeSites: number;
  sitesWithRecovery: number;
  previousSitesWithRecovery: number;
  recoveredKg: number;
  previousRecoveredKg: number;
  previousEdibleKg: number;
  previousLivestockKg: number;
  users: number;
  newUsers: number;
  previousNewUsers: number;
  collections: number;
  previousCollections: number;
  pathways: { pathway: "people" | "livestock" | "circular" | "bioenergy"; kg: number }[];
  types: {
    id: "food_business" | "charity" | "farmer" | "circular";
    organisations: number;
    activeOrganisations: number;
    activeSites: number;
    listings: number;
    claims: number;
    collections: number;
    recoveredKg: number;
  }[];
  operations: {
    listingsPublished: number;
    previousListingsPublished: number;
    claimRate: number;
    previousClaimRate: number;
    recoveryRate: number;
    previousRecoveryRate: number;
    collectionsCompleted: number;
    previousCollectionsCompleted: number;
  };
  attention: {
    unclaimed: number;
    unresolved: number;
    awaitingActivation: number;
    quietSites: number;
  };
  daily: { date: string; kg: number; collections: number }[];
};

export function getAdminDashboardSummary(params: URLSearchParams) {
  const query = params.toString();
  return apiFetch<AdminDashboardSummary>(`/admin/enterprise/dashboard${query ? `?${query}` : ""}`, {
    auth: true,
    timeoutMs: 20000,
  });
}

type AdminConnectionParty = { orgId: number; orgName: string; siteId: number; siteName: string };
type AdminConnectionPerson = { name: string; email: string } | null;

export type AdminConnectionRow = {
  id: number;
  status: "PENDING" | "ACTIVE" | "PAUSED" | "DECLINED" | "EXPIRED" | "ENDED" | string;
  createdAt: string;
  respondedAt: string | null;
  invitationExpiresAt: string | null;
  endedAt: string | null;
  donor: AdminConnectionParty;
  receiver: AdminConnectionParty;
  invitedBy: AdminConnectionPerson;
  respondedBy: AdminConnectionPerson;
  endedBy: AdminConnectionPerson;
  daysOfWeek: number[];
  windowStartMinutes: number;
  windowEndMinutes: number;
  typicalSurplus: string | null;
  typicalQuantity: string | null;
  listings: number;
  pickups: number;
  collectedKg: number;
  days: {
    scheduled: number;
    collected: number;
    released: number;
    noFood: number;
    notListed: number;
    missed: number;
    open: number;
  };
};

export type AdminConnectionImpact = { listings: number; listedKg: number; pickups: number; collectedKg: number };

export type AdminConnectionsSummary = {
  from: string | null;
  to: string;
  impact: { connection: AdminConnectionImpact; oneOff: AdminConnectionImpact };
  connections: AdminConnectionRow[];
};

export function getAdminConnectionsSummary(params: URLSearchParams) {
  const query = params.toString();
  return apiFetch<AdminConnectionsSummary>(`/admin/enterprise/connections${query ? `?${query}` : ""}`, {
    auth: true,
    timeoutMs: 20000,
  });
}

export type EnterpriseMember = {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  mobile?: string | null;
  role: string;
  roleLabel?: string;
  status: "ACTIVE" | "INVITED" | "DEACTIVATED" | string;
  lastLoginAt?: string | null;
  joinedAt?: string | null;
};

export type EnterpriseInviteRow = {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  mobile?: string | null;
  role: string;
  roleLabel?: string;
  status: "INVITED" | string;
  expired?: boolean;
  invitationSentAt?: string;
  expiresAt?: string;
  siteAdminForSiteId?: number | null;
  siteIds?: number[];
  scopes?: Array<{ scopeType: string; scopeId?: number | null }>;
};

export type EnterpriseDetail = {
  organisationId: number;
  enterpriseId: string;
  name: string;
  address: string | null;
  accountStatus: EnterpriseAccountStatus;
  country: string;
  timezone: string;
  currency: string;
  measurementUnit: MeasurementUnit;
  primaryContactName: string | null;
  primaryContactEmail: string | null;
  primaryContactPhone: string | null;
  logoUrl: string | null;
  createdAt?: string;
  contract: EnterpriseListItem["contract"];
  pendingInvitations: number;
  users?: EnterpriseMember[];
  invitations?: EnterpriseInviteRow[];
};

export function getEnterprise(organisationId: string | number) {
  return apiFetch<EnterpriseDetail>(`/admin/enterprise/${organisationId}`, { auth: true });
}

export function listAdminEnterpriseUsers(organisationId: string | number) {
  return apiFetch<{ users: EnterpriseMember[] }>(`/admin/enterprise/${organisationId}/users`, { auth: true });
}

export type AdminNetworkUser = EnterpriseMember & {
  organisationId: number;
  organisationName: string;
  enterpriseId?: string | null;
  scopes?: Array<{ scopeType: string; scopeId?: number | null }>;
  siteIds?: number[];
};

export type AdminNetworkInvite = EnterpriseInviteRow & {
  organisationId: number;
  organisationName: string;
  enterpriseId?: string | null;
};

export function listAdminNetworkUsers() {
  return apiFetch<{ users: AdminNetworkUser[]; invitations: AdminNetworkInvite[] }>("/admin/enterprise/users", {
    auth: true,
  });
}

export type AppUserKind =
  | "all"
  | "business_single"
  | "business_multi"
  | "charity_single"
  | "charity_multi"
  | "farmer_producer"
  | "farmer_consumer";

export type AdminAppUser = {
  id: number;
  firstName: string;
  lastName: string;
  name: string;
  email: string;
  mobile?: string | null;
  region?: string | null;
  status: string;
  emailVerified: boolean;
  lastLoginAt?: string | null;
  createdAt?: string | null;
  joinedAt?: string | null;
  orgRole?: string | null;
  siteRole?: string | null;
  organisationId: number;
  organisationName: string;
  organisationType: string;
  organisationTypeLabel: string;
  venueType?: string | null;
  organisationCreatedAt?: string | null;
  plan?: string | null;
  subscriptionStatus?: string | null;
};

export type AdminAppOrganisation = {
  id: number;
  name: string;
  organisationType: string;
  organisationTypeLabel: string;
  region?: string | null;
  createdAt?: string | null;
  users: number;
  siteCount: number;
  activeSiteCount: number;
};

export type AdminAppSite = {
  id: number;
  organisationId: number;
  name: string;
  address: string;
  postcode?: string | null;
  isActive: boolean;
  createdAt?: string | null;
  lastActivityAt?: string | null;
};

export type AdminAppUsersResponse = {
  users: AdminAppUser[];
  counts: Record<AppUserKind, number>;
  organisations?: AdminAppOrganisation[];
  sites?: AdminAppSite[];
};

export function listAdminAppUsers() {
  return apiFetch<AdminAppUsersResponse>("/admin/app-users", { auth: true });
}

export type AdminAppActivityItem = {
  id: string;
  at: string;
  kind: string;
  detail: string;
  organisationId: number;
  organisationName: string;
  organisationType?: string;
};

export type AdminAppListingRow = {
  id: number;
  organisationId: number;
  siteId: number;
  status: string;
  createdAt: string;
  listingType?: string | null;
  recoveryPathway?: string | null;
  totalQtyKg?: number;
  remainingQtyKg?: number;
  pickupAddress?: string | null;
  pickupPostcode?: string | null;
  pickupFromTime?: string | null;
  pickupByTime?: string | null;
  bestBefore?: string | null;
  food?: string;
  foodItems?: Array<{ name: string; totalQtyKg?: number }>;
  /** The listing's own claims, including a shared collection's per-site allocations. */
  foodClaims?: Array<{ id: number; status: string; collectedAt?: string | null; qtyKg?: number }>;
};

export type AdminAppCollectionRow = {
  id: number;
  listingId: number;
  organisationId: number;
  siteId: number;
  recipientOrgId?: number | null;
  recipientName?: string;
  status: string;
  createdAt?: string | null;
  collectedAt?: string | null;
  confirmedAt?: string | null;
  quantityKg: number;
  listingTotalKg?: number;
  listingRemainingKg?: number;
  food?: string;
  pathway?: string;
  providerName?: string;
  siteName?: string;
};

export function listAdminAppActivity() {
  return apiFetch<{
    activity: AdminAppActivityItem[];
    listings?: AdminAppListingRow[];
    collections?: AdminAppCollectionRow[];
  }>("/admin/app-users/activity", { auth: true });
}

export type AdminAppClaim = {
  id: number;
  status: string;
  claimMode: string;
  collectedKg: number;
  createdAt?: string | null;
  confirmedAt?: string | null;
  collectedAt?: string | null;
  claimant?: { id: number; name: string; type: string } | null;
  claimantSiteId?: number | null;
  collectedBy?: string | null;
  driver?: { id: number; name: string; email: string; mobile?: string | null; status: string } | null;
  listingId?: number;
  listingStatus?: string;
  providerName?: string;
  pickupAddress?: string;
  pickupFromTime?: string | null;
  pickupByTime?: string | null;
  food?: string;
  siteName?: string;
  siteAddress?: string;
  providerType?: string;
  listingType?: string;
  listingCreatedAt?: string | null;
  bestBefore?: string | null;
  listingTotalKg?: number;
  listingRemainingKg?: number;
  pickupPostcode?: string | null;
  items?: Array<{ name: string; totalQtyKg: number }>;
};

export type AdminAppListing = {
  id: number;
  status: string;
  listingType: string;
  totalQtyKg: number;
  remainingQtyKg: number;
  pickupAddress: string;
  pickupPostcode?: string | null;
  pickupFromTime?: string | null;
  pickupByTime?: string | null;
  bestBefore?: string | null;
  createdAt?: string | null;
  site: { id: number; name: string; address: string };
  items: Array<{ name: string; totalQtyKg: number; remainingQtyKg: number; unit?: string | null; category?: string | null }>;
  claims: AdminAppClaim[];
};

export type AdminAppOrganisationDetail = {
  organisation: {
    id: number;
    name: string;
    organisationType: string;
    organisationTypeLabel: string;
    region?: string | null;
    venueType?: string | null;
    address?: string | null;
    brandName?: string | null;
    createdAt?: string | null;
    plan?: string | null;
    subscriptionStatus?: string | null;
  };
  members: Array<{
    id: number;
    name: string;
    email: string;
    mobile?: string | null;
    orgRole?: string | null;
    siteRole?: string | null;
    siteIds?: number[];
    status: string;
    lastLoginAt?: string | null;
    joinedAt?: string | null;
  }>;
  sites: Array<{
    id: number;
    name: string;
    address: string;
    postcode?: string | null;
    contactName?: string | null;
    contactEmail?: string | null;
    contactMobile?: string | null;
    isActive: boolean;
    createdAt?: string | null;
  }>;
  listings: AdminAppListing[];
  listingCounts: Record<string, number>;
  collections: AdminAppClaim[];
};

export function getAdminAppOrganisation(organisationId: string | number) {
  return apiFetch<AdminAppOrganisationDetail>(`/admin/app-users/organisations/${organisationId}`, { auth: true });
}

export type ApiAuditLogRow = {
  id: number;
  organisationId: number;
  organisation?: { id: number; name: string } | null;
  actorUserId?: number | null;
  actorName: string;
  actorEmail: string;
  area: string;
  action: string;
  entityType: string;
  entityId?: number | null;
  entityLabel?: string | null;
  previousValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  summary: string;
  createdAt: string;
};

export type AdminAuditLogResponse = {
  total: number;
  rows: ApiAuditLogRow[];
};

export async function listAdminEnterpriseAudit(input?: { organisationId?: string | number; page?: number; limit?: number }) {
  const params = new URLSearchParams();
  if (input?.organisationId != null) params.set("organisationId", String(input.organisationId));
  if (input?.page) params.set("page", String(input.page));
  if (input?.limit) params.set("limit", String(input.limit));
  const query = params.toString();
  return apiFetch<AdminAuditLogResponse>(`/admin/enterprise/audit${query ? `?${query}` : ""}`, { auth: true });
}

export async function listAllAdminEnterpriseAudit() {
  const first = await listAdminEnterpriseAudit({ page: 1, limit: 100 });
  const rows = [...(first.rows ?? [])];
  const totalPages = Math.max(1, Math.ceil((first.total ?? rows.length) / 100));
  for (let page = 2; page <= totalPages; page += 1) {
    const next = await listAdminEnterpriseAudit({ page, limit: 100 });
    rows.push(...(next.rows ?? []));
  }
  return rows;
}

export function uploadEnterpriseLogo(file: File) {
  const body = new FormData();
  body.append("logo", file);
  return apiFetch<{ logoUrl: string }>("/admin/enterprise/logo", {
    method: "POST",
    auth: true,
    body,
  });
}

export function describeInvitation(token: string) {
  return apiFetch<InvitationPreview>(`/enterprise/invitations/${encodeURIComponent(token)}`);
}

export function acceptInvitation(token: string, input: { password: string; acceptTerms: boolean }) {
  return apiFetch<{ message: string; userId: number; email: string; enterprise: string; role: string }>(
    `/enterprise/invitations/${encodeURIComponent(token)}/accept`,
    {
      method: "POST",
      body: JSON.stringify({
        password: input.password,
        acceptTerms: input.acceptTerms,
      }),
    },
  );
}

export function getAuthProfile() {
  return apiFetch<AuthProfileResponse>("/auth/profile", { auth: true });
}

export function getEnterpriseProfile() {
  return apiFetch<EnterpriseProfileResponse>("/enterprise/profile", { auth: true });
}

export function listEnterpriseMembers() {
  return apiFetch<{ rows: ApiEnterpriseUser[]; pagination?: { total: number } } | ApiEnterpriseUser[]>(
    "/enterprise/users",
    { auth: true },
  );
}

export function listEnterpriseInvites() {
  return apiFetch<ApiEnterpriseInvite[]>("/enterprise/invites", { auth: true });
}

export function getOrganisationSites() {
  return apiFetch<OrganisationSitesResponse>("/sites/organisation", { auth: true });
}

export function getEnterpriseStructure() {
  return apiFetch<EnterpriseStructureResponse>("/enterprise/structure", { auth: true });
}

export type ApiFoodItem = {
  id: number;
  name: string;
  totalQtyKg?: number;
  remainingQtyKg?: number;
  unit?: string | null;
  category?: string | null;
};

export type ApiFoodClaim = {
  id: number;
  status: string;
  createdAt?: string;
  collectedAt?: string | null;
  confirmedAt?: string | null;
  claimantOrg?: { id: number; name: string } | null;
  claimantSite?: { id?: number; name?: string | null; organisationName?: string | null } | null;
  claimItems?: Array<{ qtyKg?: number; foodItem?: { name?: string } | null }>;
  driverPickups?: Array<{
    id: number;
    status: string;
    driver?: { firstName?: string; lastName?: string } | null;
  }>;
};

export type ApiFoodListing = {
  id: number;
  siteId: number;
  organisationId: number;
  listingType?: string;
  recoveryPathway?: string | null;
  totalQtyKg?: number;
  remainingQtyKg?: number;
  status: string;
  createdAt: string;
  updatedAt?: string;
  collectedAt?: string;
  claimStatus?: string;
  pickupAddress?: string;
  pickupPostcode?: string;
  pickupLat?: number;
  pickupLng?: number;
  bestBefore?: string;
  pickupFromTime?: string;
  pickupByTime?: string;
  needsRefrigeration?: boolean;
  needsAmbient?: boolean;
  needsFreezer?: boolean;
  needsHot?: boolean;
  needsReheating?: boolean;
  isSafeForDonation?: boolean;
  allergens?: string[];
  photoUrls?: string[];
  foodItems?: ApiFoodItem[];
  foodClaims?: ApiFoodClaim[];
};

export type OrgFoodListingsResponse = {
  listings: ApiFoodListing[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

function foodListingsFromPayload(payload: unknown): OrgFoodListingsResponse {
  if (Array.isArray(payload)) {
    return { listings: payload as ApiFoodListing[], total: payload.length, page: 1, limit: payload.length, totalPages: 1 };
  }
  const record = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
  const listings = Array.isArray(record.listings)
    ? (record.listings as ApiFoodListing[])
    : Array.isArray(record.data)
      ? (record.data as ApiFoodListing[])
      : [];
  return {
    listings,
    total: typeof record.total === "number" ? record.total : listings.length,
    page: typeof record.page === "number" ? record.page : 1,
    limit: typeof record.limit === "number" ? record.limit : listings.length,
    totalPages: typeof record.totalPages === "number" ? record.totalPages : 1,
  };
}

export async function listOrganisationFoodListings(orgId: string | number, page = 1, limit = 100) {
  const query = `page=${page}&limit=${limit}`;
  const payload = await apiFetch<unknown>(`/food-listings/org/${orgId}?${query}`, { auth: true });
  return foodListingsFromPayload(payload);
}

export async function listAllOrganisationFoodListings(orgId: string | number) {
  const first = await listOrganisationFoodListings(orgId, 1, 100);
  const listings = [...first.listings];
  for (let page = 2; page <= Math.max(1, first.totalPages); page += 1) {
    const next = await listOrganisationFoodListings(orgId, page, 100);
    listings.push(...next.listings);
  }
  return listings;
}
