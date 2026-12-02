"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { getBusinessOrganisation } from "@/lib/businessApi";
import { useBusinessSession } from "@/lib/businessAuth";
import { useEntitlements } from "@/lib/businessBilling";
import { isBusinessLocationUser, isVirtualHqSiteId, sitesFromOrganisationPayload } from "@/lib/businessHqSite";
import { listingAuthUser, resolveListingSiteId } from "@/lib/businessListingSite";
import { isModuleLocked } from "@/lib/businessPlanCopy";
import type { BusinessUser } from "@/lib/businessTypes";
import { bindAppStateFlush, bindMfcDraftToAccount, useMakeFoodCountStore } from "@/lib/mfc/store";

export type MfcSiteOption = { id: number; name: string };

/** True after the first client render: the draft lives in localStorage, so MFC UI waits for it. */
export function useMounted() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

/** Make Food Count is offered to restaurants only; farms never see it. Locked when the plan lacks it. */
export function useMfcGate() {
  const user = useBusinessSession();
  const { entitlements, loading } = useEntitlements();
  const offered = user?.role === "restaurant_single" || user?.role === "restaurant_multi";
  const locked = isModuleLocked(entitlements, "MFC");
  return { locked, hidden: !offered, loading, canManage: Boolean(user?.isSuperAdmin), user };
}

let bound = false;
/** Keeps the draft tied to the signed-in account and flushes it when the tab is hidden or back online. Once per page load. */
export function useMfcBindings() {
  useEffect(() => {
    if (bound) return;
    bound = true;
    const unbindAccount = bindMfcDraftToAccount();
    const unbindFlush = bindAppStateFlush();
    return () => {
      bound = false;
      unbindAccount();
      unbindFlush();
    };
  }, []);
}

function profileSites(user: BusinessUser | null | undefined): MfcSiteOption[] {
  const sites = (user?.profile?.sites ?? []) as Array<{ id?: unknown; locationName?: string; name?: string; siteName?: string }>;
  return sites
    .map((site) => ({ id: Number(site.id), name: String(site.locationName ?? site.siteName ?? site.name ?? "Site") }))
    .filter((site) => Number.isFinite(site.id) && site.id > 0);
}

/** Site staff record only for their own site(s); everyone else may record for any of the organisation's sites. */
export function isMfcSiteScoped(user: BusinessUser | null | undefined) {
  return isBusinessLocationUser(user) || user?.role === "restaurant_single";
}

let orgSitesCache: MfcSiteOption[] | null = null;

async function loadOrgSites(): Promise<MfcSiteOption[]> {
  if (orgSitesCache) return orgSitesCache;
  const payload = await getBusinessOrganisation().catch(() => null);
  orgSitesCache = sitesFromOrganisationPayload(payload)
    .filter((site) => !isVirtualHqSiteId(site.id) && site.isActive !== false)
    .map((site) => ({ id: Number(site.id), name: site.siteName || "Site" }));
  return orgSitesCache;
}

/** The sites this person may record for (the header's site switcher). */
export function useMfcSites() {
  const user = useBusinessSession();
  const [sites, setSites] = useState<MfcSiteOption[]>(() => profileSites(user));
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true;
    const own = profileSites(user);
    if (isMfcSiteScoped(user) && own.length) {
      setSites(own);
      setLoading(false);
      return;
    }
    void loadOrgSites().then((rows) => {
      if (!live) return;
      setSites(rows.length ? rows : own);
      setLoading(false);
    });
    return () => {
      live = false;
    };
  }, [user]);
  return { sites, loading };
}

/**
 * The site a new record is for, chosen as the listing form chooses its site: a record and
 * the listing made from it must share one site, or the server refuses the listing.
 */
export async function resolveMfcSiteId(user: BusinessUser | null): Promise<number | null> {
  const own = profileSites(user).map((site) => site.id);
  const draftSite = useMakeFoodCountStore.getState().siteId;
  const scoped = isMfcSiteScoped(user) && own.length > 0;
  if (draftSite != null && (!scoped || own.includes(draftSite))) return draftSite;
  if (scoped) return own[0];
  const org = await loadOrgSites();
  if (org.length === 1) return org[0].id;
  const authUser = await listingAuthUser(user);
  return resolveListingSiteId(authUser);
}

export function isAllowedMfcSite(user: BusinessUser | null, siteId: number) {
  const own = profileSites(user).map((site) => site.id);
  if (!isMfcSiteScoped(user) || own.length === 0) return true;
  return own.includes(siteId);
}

/** Address and pickup point of one of the organisation's sites (a listing from a record picks up at the record's site). */
export async function mfcSiteLocation(
  user: BusinessUser | null,
  siteId: number | null | undefined,
): Promise<{ address: string | null; postcode: string | undefined; coords: { lat: number; lng: number } | null } | null> {
  if (siteId == null) return null;
  const fromProfile = ((user?.profile?.sites ?? []) as Array<Record<string, unknown>>).find((site) => Number(site.id) === siteId);
  let site: Record<string, unknown> | undefined = fromProfile;
  if (!site || site.latitude == null) {
    const payload = await getBusinessOrganisation().catch(() => null);
    const row = sitesFromOrganisationPayload(payload).find((entry) => Number(entry.id) === siteId);
    if (row) site = { ...row };
  }
  if (!site) return null;
  const lat = Number(site.latitude ?? site.lat);
  const lng = Number(site.longitude ?? site.lng);
  const address = typeof site.address === "string" && site.address.trim() ? site.address.trim() : null;
  const postcode = (site.postcode ?? site.postCode ?? undefined) as string | undefined;
  return {
    address,
    postcode: postcode ?? undefined,
    coords: Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0) ? { lat, lng } : null,
  };
}
