"use client";

import { notFound, usePathname, useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { PortalShell } from "@/components/layout/PortalShell";
import { RequireCapability } from "@/components/layout/RequireCapability";
import { SellMoreWorkspaceProvider, useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { focusRing } from "@/components/sell-more/kit";
import { SavefulPageLoader } from "@/components/ui/SavefulPageLoader";
import { useSession } from "@/lib/auth";
import { currentSellMorePath, sellMorePathIn, withReturnPath } from "@/lib/sell-more/returnPath";
import { useBusinessSession } from "@/lib/businessAuth";
import { isBusinessLocationUser } from "@/lib/businessHqSite";
import { bizPath } from "@/lib/businessPaths";
import { SELL_MORE_ENABLED } from "@/lib/sellMoreFlag";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { cn } from "@/lib/utils";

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
      <div className="mx-auto flex w-full max-w-[1108px] flex-col gap-3 px-4 pb-12 pt-4 sm:px-6">
        <SellMoreNav />
        {children}
      </div>
    </div>
  );
}

type NavItem = { key: string; label: string; path: string; match: readonly string[] };
const REPORT_PATHS = ["", "overview", "listing-sales", "offers-orders", "buyers", "food"] as const;

/** The first part of the path after the workspace's base ("listings", "market"…); "" on the landing page. */
export function sectionOf(pathname: string, basePath: string): string {
  return pathname.startsWith(basePath) ? (pathname.slice(basePath.length).split("/").filter(Boolean)[0] ?? "") : "";
}

function SellMoreNav() {
  const ws = useSellMore();
  const pathname = usePathname() ?? "";
  const { setup } = ws;
  if (!setup || (setup.status === "NONE" && !ws.viewOnly)) return null;
  const T = sellMoreCopy.nav;
  const section = sectionOf(pathname, ws.basePath);
  const groups: { label: string; items: NavItem[] }[] = [
    {
      label: T.selling,
      items: [
        ...(ws.reports ? [{ key: "overview", label: T.overview, path: "/overview", match: REPORT_PATHS }] : []),
        ...(ws.sells
          ? [
              { key: "inventory", label: T.inventory, path: "/inventory", match: ["inventory"] },
              { key: "listings", label: T.listings, path: "/listings", match: ["listings", "list"] },
              { key: "enquiries", label: T.offers, path: "/enquiries", match: ["enquiries"] },
              { key: "orders", label: T.orders, path: "/orders", match: ["orders"] },
            ]
          : []),
      ],
    },
    {
      label: T.buying,
      items: ws.buys
        ? [
            { key: "market", label: T.market, path: "/market", match: ["market", "saved-searches"] },
            { key: "purchases", label: T.purchases, path: "/purchases", match: ["purchases", "offers"] },
          ]
        : [],
    },
    {
      label: T.more,
      items: [
        ...(ws.sells || ws.buys ? [{ key: "recalls", label: T.recalls, path: "/recalls", match: ["recalls"] }] : []),
        ...(ws.sells && (ws.headOffice || ws.viewOnly) ? [{ key: "fees", label: T.fees, path: "/fees", match: ["fees"] }] : []),
        ...(ws.headOffice || ws.viewOnly
          ? [
              { key: "people", label: T.people, path: "/people", match: ["people"] },
              { key: "setup", label: T.setup, path: "/setup", match: ["setup"] },
            ]
          : []),
      ],
    },
  ].filter((group) => group.items.length > 0);
  return (
    <nav aria-label={T.label} className="-mx-1 flex items-center gap-1 overflow-x-auto px-1 pb-0.5">
      {groups.map((group, index) => (
        <ul key={group.label} aria-label={group.label} className={cn("flex shrink-0 items-center gap-0.5", index > 0 && "ml-1 border-l border-[#DAD5CB] pl-2")}>
          {group.items.map((item) => {
            const active = item.match.includes(section);
            return (
              <li key={item.key}>
                <Link
                  href={ws.href(item.path)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "block whitespace-nowrap rounded-[8px] px-2.5 py-1.5 font-saveful-semibold text-[12px] leading-[1.3] transition motion-reduce:transition-none",
                    focusRing,
                    active ? "bg-sell-more-tint text-sell-more" : "text-[#5E5966] hover:bg-black/[0.04] hover:text-[#1D1B20]",
                  )}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      ))}
    </nav>
  );
}
