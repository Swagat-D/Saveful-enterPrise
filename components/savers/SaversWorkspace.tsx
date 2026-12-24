"use client";

/**
 * One Saveful Savers workspace for the browser workflows (PF2): the activation (`GET /savers/activation`), the
 * organisation's participating sites (`steps.sites.selected`), the current site, and where the Savers pages live
 * (`/business/savers` for business users, `/site/savers` for an Enterprise site admin). Screens read it with
 * `useSaversWorkspace()`; nothing here decides permissions: the server does (403 → read-only).
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useLoadEffect } from "@/components/savers/ui";
import { getActivation } from "@/lib/saversApi";
import { getSaversError, type SaversError } from "@/lib/savers/errors";
import type { ActivationSelectedSite, SaversActivation, SiteId } from "@/lib/saversTypes";

export type SaversWorkspaceValue = {
  /** Base path of the Savers pages, e.g. `/business/savers`. */
  basePath: string;
  orgId: number | null;
  orgName: string;
  /** Head office of the organisation (may change the setup and list for every site). Server stays the authority. */
  headOffice: boolean;
  activation: SaversActivation | null;
  loading: boolean;
  error: SaversError | null;
  refresh: () => Promise<SaversActivation | null>;
  /** Participating sites this user may work on. */
  sites: ActivationSelectedSite[];
  currentSite: ActivationSelectedSite | null;
  setSite: (siteId: SiteId) => void;
  /** Set after the server refused a write for this user (403 / SAVERS_VIEW_ONLY). */
  readOnly: boolean;
  setReadOnly: (value: boolean) => void;
  /** `${basePath}${path}` */
  href: (path?: string) => string;
  /** PF1: the organisation has more than one site (D03 Sites tab). The server stays the authority (403 SAVERS_MULTI_SITE_ONLY). */
  multiSite: boolean;
  /** PF1: enterprise organisation (Group / Cluster / Territory filters, R-RPT-14). */
  enterprise: boolean;
  /** PF1: the browser workflows (List food, Collections…) exist under `basePath`. False on the enterprise `/savers` dashboard. */
  workflows: boolean;
};

const SaversWorkspaceContext = createContext<SaversWorkspaceValue | null>(null);

const siteKey = (orgId: number | null) => `saveful_savers_site_${orgId ?? "none"}`;

/** Sites this user may use: participating sites, limited to `allowed` (null = no limit). */
export function workspaceSites(activation: SaversActivation | null, allowed: SiteId[] | null): ActivationSelectedSite[] {
  const sites = activation?.steps.sites.selected ?? [];
  return allowed ? sites.filter((site) => allowed.includes(site.siteId)) : sites;
}

export function SaversWorkspaceProvider({
  basePath,
  orgId,
  orgName,
  headOffice,
  allowedSiteIds,
  multiSite,
  enterprise = false,
  workflows = true,
  children,
}: {
  basePath: string;
  orgId: number | null;
  orgName: string;
  headOffice: boolean;
  /** null = every participating site (head office, single-site business). */
  allowedSiteIds: SiteId[] | null;
  /** Defaults to "more than one participating site". */
  multiSite?: boolean;
  enterprise?: boolean;
  workflows?: boolean;
  children: ReactNode;
}) {
  const [activation, setActivation] = useState<SaversActivation | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<SaversError | null>(null);
  const [readOnly, setReadOnly] = useState(false);
  const [siteId, setSiteId] = useState<SiteId | null>(null);

  const fetchActivation = useCallback(async () => {
    try {
      const next = await getActivation();
      setActivation(next);
      setError(null);
      return next;
    } catch (err) {
      setError(getSaversError(err));
      return null;
    } finally {
      setLoading(false);
    }
  }, []);
  const refresh = useCallback(async () => {
    setLoading(true);
    return fetchActivation();
  }, [fetchActivation]);

  // The layout keys this provider by organisation, so switching organisation mounts it (and loads) again.
  useLoadEffect(fetchActivation);

  const allowedKey = allowedSiteIds ? allowedSiteIds.join(",") : "";
  const sites = useMemo(
    () => workspaceSites(activation, allowedKey ? allowedKey.split(",").map(Number) : null),
    [activation, allowedKey],
  );

  // The current site is always one this user can use: the chosen one, else the one remembered for this
  // organisation, else the first.
  const storedSiteId = useMemo(
    () => (typeof window === "undefined" ? null : Number(window.localStorage.getItem(siteKey(orgId))) || null),
    [orgId],
  );
  const currentSiteId = useMemo(() => {
    if (siteId != null && sites.some((site) => site.siteId === siteId)) return siteId;
    if (storedSiteId != null && sites.some((site) => site.siteId === storedSiteId)) return storedSiteId;
    return sites[0]?.siteId ?? null;
  }, [siteId, storedSiteId, sites]);

  const setSite = useCallback(
    (next: SiteId) => {
      setSiteId(next);
      window.localStorage.setItem(siteKey(orgId), String(next));
    },
    [orgId],
  );

  const value = useMemo<SaversWorkspaceValue>(
    () => ({
      basePath,
      orgId,
      orgName,
      headOffice,
      activation,
      loading,
      error,
      refresh,
      sites,
      currentSite: sites.find((site) => site.siteId === currentSiteId) ?? null,
      setSite,
      readOnly,
      setReadOnly,
      href: (path = "") => `${basePath}${path}`,
      multiSite: multiSite ?? sites.length > 1,
      enterprise,
      workflows,
    }),
    [
      basePath,
      orgId,
      orgName,
      headOffice,
      activation,
      loading,
      error,
      refresh,
      sites,
      currentSiteId,
      setSite,
      readOnly,
      multiSite,
      enterprise,
      workflows,
    ],
  );

  return <SaversWorkspaceContext.Provider value={value}>{children}</SaversWorkspaceContext.Provider>;
}

export function useSaversWorkspace(): SaversWorkspaceValue {
  const value = useContext(SaversWorkspaceContext);
  if (!value) throw new Error("useSaversWorkspace must be used inside SaversWorkspaceProvider");
  return value;
}
