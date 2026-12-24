"use client";

import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { PortalShell } from "@/components/layout/PortalShell";
import { RequireCapability } from "@/components/layout/RequireCapability";
import { SaversWorkspaceProvider } from "@/components/savers/SaversWorkspace";
import { useSession } from "@/lib/auth";
import { SAVERS_ENABLED } from "@/lib/saversFlag";

/**
 * Enterprise Saveful Savers dashboard (PF1, `/savers`): the six tabs for the whole enterprise (or the user's scope),
 * with Group / Cluster / Territory filters. The browser workflows (List food, Collections…) stay in the site
 * workspace, so this workspace has none. Hidden (404) while NEXT_PUBLIC_SAVERS_ENABLED is off.
 */
export default function EnterpriseSaversLayout({ children }: { children: ReactNode }) {
  if (!SAVERS_ENABLED) notFound();
  return (
    <RequireCapability permission="viewInsights">
      <PortalShell>
        <EnterpriseSaversWorkspace>{children}</EnterpriseSaversWorkspace>
      </PortalShell>
    </RequireCapability>
  );
}

function EnterpriseSaversWorkspace({ children }: { children: ReactNode }) {
  const user = useSession();
  if (!user) return null;
  return (
    <SaversWorkspaceProvider
      key={user.id}
      basePath="/savers"
      orgId={null}
      orgName={user.organization}
      headOffice={user.isHeadAdmin}
      allowedSiteIds={null}
      multiSite
      enterprise
      workflows={false}
    >
      {children}
    </SaversWorkspaceProvider>
  );
}
