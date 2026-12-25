"use client";

import { notFound, useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { PortalShell } from "@/components/layout/PortalShell";
import { RequireCapability } from "@/components/layout/RequireCapability";
import { SellMoreNav } from "@/components/sell-more/SellMoreNav";
import { SellMoreWorkspaceProvider } from "@/components/sell-more/SellMoreWorkspace";
import { SavefulPageLoader } from "@/components/ui/SavefulPageLoader";
import { useSession } from "@/lib/auth";
import { currentSellMorePath, sellMorePathIn, withReturnPath } from "@/lib/sell-more/returnPath";
import { useBusinessSession } from "@/lib/businessAuth";
import { isBusinessLocationUser } from "@/lib/businessHqSite";
import { bizPath } from "@/lib/businessPaths";
import { SELL_MORE_ENABLED } from "@/lib/sellMoreFlag";

/**
 * Wraps every `/business/sell-more` page, and `/site/sell-more`, which re-exports them. A site user (a location login,
 * or the enterprise site workspace) works for their own site only. Growers get Sell More too (R-SM-PER-03).
 */
export function SellMoreBusinessLayout({ children }: { children: ReactNode }) {
  const user = useBusinessSession();
  if (!SELL_MORE_ENABLED) notFound();
  if (!user) return null;
  const siteOnly = user.workspace === "site" || isBusinessLocationUser(user);
  return (
    <SellMoreWorkspaceProvider
      key={`${user.organisationId ?? "none"}-${siteOnly ? user.siteId : "all"}`}
      basePath={bizPath("/business/sell-more")}
      homeHref={bizPath("/business/home")}
      orgId={user.organisationId ?? null}
      orgName={user.organization ?? ""}
      siteOnly={siteOnly}
      allowedSiteIds={siteOnly && user.siteId ? [user.siteId] : null}
      reports={(user.siteRole ?? "").toUpperCase() !== "STAFF"}
    >
      <SellMoreFrame>{children}</SellMoreFrame>
    </SellMoreWorkspaceProvider>
  );
}

/** `/sell-more`: the whole enterprise. The Super Admin is its head office; other roles look and export. */
export function SellMoreEnterpriseLayout({ children }: { children: ReactNode }) {
  if (!SELL_MORE_ENABLED) notFound();
  const signedOut = useSignedOutReturn();
  if (signedOut) return <SavefulPageLoader message="Opening sign in…" />;
  return (
    <RequireCapability permission="viewInsights">
      <PortalShell>
        <EnterpriseWorkspace>{children}</EnterpriseWorkspace>
      </PortalShell>
    </RequireCapability>
  );
}

const noChange = () => () => undefined;

/** Without an enterprise login the page asks to sign in and comes back; a business login gets the page in its own portal. */
function useSignedOutReturn(): boolean {
  const router = useRouter();
  const isClient = useSyncExternalStore(noChange, () => true, () => false);
  const session = useSession();
  const business = useBusinessSession();
  const signedOut = isClient && !session;
  const businessId = business?.id ?? null;
  useEffect(() => {
    if (!signedOut) return;
    const target = currentSellMorePath();
    router.replace(target && businessId ? sellMorePathIn("business", target) : withReturnPath("/", target));
  }, [businessId, router, signedOut]);
  return signedOut;
}

function EnterpriseWorkspace({ children }: { children: ReactNode }) {
  const user = useSession();
  if (!user) return null;
  return (
    <SellMoreWorkspaceProvider
      key={user.id}
      basePath="/sell-more"
      homeHref="/dashboard"
      orgId={null}
      orgName={user.organization}
      enterprise
      viewOnly={(user.enterpriseRole ?? (user.isHeadAdmin ? "enterprise_super_admin" : null)) !== "enterprise_super_admin"}
    >
      <SellMoreFrame>{children}</SellMoreFrame>
    </SellMoreWorkspaceProvider>
  );
}

/** The page column of D08–D11 with the workspace bar on top. */
export function SellMoreFrame({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-full bg-[#F5F3EE] leading-[normal]">
      <SellMoreNav />
      <div className="mx-auto flex w-full max-w-[1108px] flex-col gap-3 px-4 pb-12 pt-4 sm:px-6">
        {children}
      </div>
    </div>
  );
}
