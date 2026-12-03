"use client";

import { getOrganisationSites, type ApiSiteRow } from "@/lib/api";
import type { SessionUser } from "@/lib/auth";
import { getBusinessProfile } from "@/lib/businessApi";
import type { BusinessProfile, BusinessUser } from "@/lib/businessTypes";

/**
 * The Enterprise site workspace (/site): an Enterprise site admin works one site
 * at a time with the same screens the Business portal uses. Nothing here signs
 * anyone in or changes a stored session; it only reads the Enterprise session.
 */

export type WorkspaceSite = {
  id: number;
  name: string;
  address: string;
  latitude?: number | null;
  longitude?: number | null;
};

export type WorkspaceData = {
  profile: BusinessProfile;
  sites: WorkspaceSite[];
};

/** Only Enterprise site admins get the workspace; every other role keeps its own portal. */
export function canUseSiteWorkspace(user: SessionUser | null): user is SessionUser {
  return Boolean(user && user.portal === "enterprise" && user.enterpriseRole === "site_admin");
}

function siteRows(payload: Awaited<ReturnType<typeof getOrganisationSites>> | null): ApiSiteRow[] {
  if (!payload) return [];
  return payload.sites ?? (payload.site ? [payload.site] : []);
}

/**
 * The sites this admin may work in: the sites in their Enterprise scope that the
 * server lists for them. An empty list means none has been assigned yet.
 */
export async function loadWorkspace(user: SessionUser): Promise<WorkspaceData> {
  const [profile, sitesPayload] = await Promise.all([getBusinessProfile(), getOrganisationSites().catch(() => null)]);
  const allowed = new Set((user.scope?.siteIds ?? []).map(String));
  const fromServer: WorkspaceSite[] = siteRows(sitesPayload)
    .filter((row) => row.isActive !== false && allowed.has(String(row.id)))
    .map((row) => ({
      id: Number(row.id),
      name: row.siteName || "Site",
      address: row.address ?? "",
      latitude: row.latitude,
      longitude: row.longitude,
    }));
  const fromProfile: WorkspaceSite[] = (profile.sites ?? [])
    .filter((site) => site.isActive !== false && allowed.has(String(site.id)))
    .map((site) => ({
      id: Number(site.id),
      name: site.locationName || site.name || "Site",
      address: site.address ?? "",
      latitude: site.latitude,
      longitude: site.longitude,
    }));
  const byId = new Map<number, WorkspaceSite>();
  for (const site of [...fromProfile, ...fromServer]) {
    if (Number.isFinite(site.id) && site.id > 0) byId.set(site.id, site);
  }
  const sites = [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
  return { profile, sites };
}

const choiceKey = (userId: string) => `saveful_site_choice:${userId}`;

/** The site this person last worked in on this device, if they still have it. */
export function readSiteChoice(userId: string, sites: WorkspaceSite[]) {
  if (!sites.length) return null;
  let saved: number | null = null;
  try {
    saved = Number(window.localStorage.getItem(choiceKey(userId)));
  } catch {
    saved = null;
  }
  return sites.find((site) => site.id === saved)?.id ?? sites[0].id;
}

export function saveSiteChoice(userId: string, siteId: number) {
  try {
    window.localStorage.setItem(choiceKey(userId), String(siteId));
  } catch {
    // Private mode: the first site is used next time.
  }
}

/**
 * The Business screens' user for one site: a location user of a multi-site
 * organisation, which is how the Saveful app treats an Enterprise site admin.
 */
export function siteWorkspaceUser(session: SessionUser, data: WorkspaceData, site: WorkspaceSite): BusinessUser {
  const { profile } = data;
  const org = profile.organisation;
  const firstName = profile.user?.firstName ?? "";
  const lastName = profile.user?.lastName ?? "";
  return {
    id: String(profile.user?.id ?? session.id),
    email: profile.user?.email ?? session.email,
    name: [firstName, lastName].filter(Boolean).join(" ") || session.name,
    firstName,
    lastName,
    organization: site.name,
    organisationId: Number(org?.id),
    orgType: "BUSINESS_MULTI",
    orgRole: "ORG_MEMBER",
    siteRole: "SITE_ADMIN",
    role: "restaurant_single",
    isSuperAdmin: false,
    logoUrl: org?.logoUrl ?? null,
    address: site.address || null,
    phoneNumber: profile.user?.phoneNumber ?? null,
    venueType: org?.venueType ?? null,
    brandName: org?.brandName ?? null,
    registrationNumber: org?.registrationNumber ?? null,
    createdAt: org?.createdAt ?? null,
    siteId: site.id,
    profile: {
      ...profile,
      sites: [
        {
          id: site.id,
          locationName: site.name,
          name: site.name,
          organisationName: org?.name,
          address: site.address,
          latitude: site.latitude,
          longitude: site.longitude,
          isActive: true,
        },
      ],
    },
    workspace: "site",
  };
}
