"use client";

/**
 * One Sell More workspace for every page: the setup (`GET /sell-more/setup`: status, roles, terms, sites, what this
 * person may do), the site being worked for, and where the pages live (`/business/sell-more`, `/site/sell-more`, or
 * `/sell-more` for an enterprise). Nothing here decides permissions: the server does, and screens show its `actions[]`.
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useLoad } from "@/components/sell-more/useLoad";
import { can } from "@/lib/sell-more/actions";
import type { SellMoreError } from "@/lib/sell-more/errors";
import { getSetup } from "@/lib/sellMoreApi";
import type { SellMoreSetup, SetupSite, SiteId } from "@/lib/sellMoreTypes";

export type SellMoreWorkspaceValue = {
  /** Base path of the pages, e.g. `/business/sell-more`. */
  basePath: string;
  /** "Dashboard" in the breadcrumb. */
  homeHref: string;
  orgId: number | null;
  orgName: string;
  /** Reads everything, changes nothing (Enterprise Admin). */
  viewOnly: boolean;
  /** Group / Cluster / Territory filters in the reports. */
  enterprise: boolean;
  /** One site's own workspace (a location login, or the enterprise site workspace). */
  siteOnly: boolean;
  /** This person may see the reports: head office, view-only roles and site admins of a business that sells. */
  reports: boolean;
  setup: SellMoreSetup | null;
  loading: boolean;
  error: SellMoreError | null;
  refresh: () => Promise<SellMoreSetup | null>;
  /** Shows the setup a write returned. */
  setSetup: (setup: SellMoreSetup) => void;
  /** Head office: may change the setup, people and card. */
  headOffice: boolean;
  /** Pages of the selling side make sense for this person. */
  sells: boolean;
  /** Pages of the buying side make sense for this person. */
  buys: boolean;
  /** The market's currency, for the few answers that carry an amount without one. */
  currency: string;
  sites: SetupSite[];
  /** The site bought for, and the first choice for new stock. */
  currentSite: SetupSite | null;
  setSite: (siteId: SiteId) => void;
  /** `${basePath}${path}` */
  href: (path?: string) => string;
};

const SellMoreWorkspaceContext = createContext<SellMoreWorkspaceValue | null>(null);
const siteKey = (orgId: number | null) => `saveful_sell_more_site_${orgId ?? "none"}`;

function rememberedSite(orgId: number | null): number | null {
  if (typeof window === "undefined") return null;
  try {
    return Number(window.localStorage.getItem(siteKey(orgId))) || null;
  } catch {
    return null;
  }
}

export type SellMoreWorkspaceProps = {
  basePath: string;
  homeHref: string;
  orgId: number | null;
  orgName: string;
  viewOnly?: boolean;
  enterprise?: boolean;
  siteOnly?: boolean;
  reports?: boolean;
  /** null = every site the setup returns. */
  allowedSiteIds?: SiteId[] | null;
  children: ReactNode;
};

export function SellMoreWorkspaceProvider({
  basePath,
  homeHref,
  orgId,
  orgName,
  viewOnly = false,
  enterprise = false,
  siteOnly = false,
  reports = true,
  allowedSiteIds = null,
  children,
}: SellMoreWorkspaceProps) {
  const { data: setup, error, loading, reload: refresh, setData: setSetup } = useLoad("setup", getSetup);
  const [chosen, setChosen] = useState<SiteId | null>(null);

  const allowed = allowedSiteIds ? allowedSiteIds.join(",") : null;
  const sites = useMemo(() => {
    const all = setup?.sites ?? [];
    return allowed === null ? all : all.filter((site) => allowed.split(",").includes(String(site.siteId)));
  }, [setup, allowed]);

  const stored = useMemo(() => rememberedSite(orgId), [orgId]);
  const currentSite = useMemo(
    () => sites.find((site) => site.siteId === chosen) ?? sites.find((site) => site.siteId === stored) ?? sites[0] ?? null,
    [sites, chosen, stored],
  );
  const setSite = useCallback(
    (next: SiteId) => {
      setChosen(next);
      try {
        window.localStorage.setItem(siteKey(orgId), String(next));
      } catch {
        // Private browsing: the choice lasts for this visit only.
      }
    },
    [orgId],
  );

  const value = useMemo<SellMoreWorkspaceValue>(() => {
    const headOffice = can(setup, "MANAGE_MEMBERS");
    return {
      basePath,
      homeHref,
      orgId,
      orgName,
      viewOnly,
      enterprise,
      siteOnly,
      reports: reports && Boolean(setup?.roles.seller),
      setup,
      loading,
      error,
      refresh,
      setSetup,
      headOffice,
      sells: Boolean(setup?.canSell || (setup?.roles.seller && (headOffice || viewOnly))),
      buys: Boolean(setup?.canBuy || (setup?.roles.buyer && (headOffice || viewOnly))),
      currency: setup?.fees?.currency ?? "AUD",
      sites,
      currentSite,
      setSite,
      href: (path = "") => `${basePath}${path}`,
    };
  }, [basePath, homeHref, orgId, orgName, viewOnly, enterprise, siteOnly, reports, setup, loading, error, refresh, setSetup, sites, currentSite, setSite]);

  return <SellMoreWorkspaceContext.Provider value={value}>{children}</SellMoreWorkspaceContext.Provider>;
}

export function useSellMore(): SellMoreWorkspaceValue {
  const value = useContext(SellMoreWorkspaceContext);
  if (!value) throw new Error("useSellMore must be used inside SellMoreWorkspaceProvider");
  return value;
}
