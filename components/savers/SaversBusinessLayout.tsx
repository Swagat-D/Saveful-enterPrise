"use client";

import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { SaversWorkspaceProvider } from "@/components/savers/SaversWorkspace";
import { useBusinessSession } from "@/lib/businessAuth";
import { isBusinessLocationUser, isBusinessMultiHeadOffice } from "@/lib/businessHqSite";
import { bizPath } from "@/lib/businessPaths";
import { SAVERS_ENABLED } from "@/lib/saversFlag";

/**
 * Wraps every `/business/savers/*` page (and `/site/savers/*`, which re-exports them) in the Savers workspace.
 * Hidden entirely (404) while NEXT_PUBLIC_SAVERS_ENABLED is off. A site user (a multi-site location login, or the
 * Enterprise site workspace) works on their own site only; head office and single-site owners see every
 * participating site. Farms never get Savers.
 */
export function SaversBusinessLayout({ children }: { children: ReactNode }) {
  const user = useBusinessSession();
  if (!SAVERS_ENABLED) notFound();
  if (!user) return null;
  if (user.role === "farm_business") notFound();

  const siteOnly = user.workspace === "site" || isBusinessLocationUser(user);
  const allowed = siteOnly && user.siteId ? [user.siteId] : null;
  const headOffice = user.workspace !== "site" && (user.orgType === "BUSINESS_SINGLE" || isBusinessMultiHeadOffice(user));

  return (
    <SaversWorkspaceProvider
      key={user.organisationId ?? "none"}
      basePath={bizPath("/business/savers")}
      orgId={user.organisationId ?? null}
      orgName={user.organization ?? ""}
      headOffice={headOffice}
      allowedSiteIds={allowed}
      multiSite={!siteOnly && user.orgType !== "BUSINESS_SINGLE"}
    >
      {children}
    </SaversWorkspaceProvider>
  );
}
