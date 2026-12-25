"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { MapPin } from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { SavefulPageLoader } from "@/components/ui/SavefulPageLoader";
import { AlertHost } from "@/components/consolidated/AlertHost";
import { SiteSwitcher } from "@/components/site/SiteSwitcher";
import { getSiteWorkspaceLinks } from "@/config/sidebar";
import { currentSellMorePath, enterpriseWorkspaceOf, leaveSellMore, sellMorePathIn, withReturnPath } from "@/lib/sell-more/returnPath";
import { ensureLiveSession, homePath, logout, useSession } from "@/lib/auth";
import { setBusinessBridge, useBusinessSession } from "@/lib/businessAuth";
import {
  canUseSiteWorkspace,
  loadWorkspace,
  readSiteChoice,
  saveSiteChoice,
  siteWorkspaceUser,
  type WorkspaceData,
} from "@/lib/enterpriseSiteWorkspace";

const useIsClient = () =>
  useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

type Loaded = { userId: string; data: WorkspaceData | null; error: string | null };

/**
 * /site: an Enterprise site admin's workspace, one site at a time, built from the
 * Business screens. Only an Enterprise site admin gets in; anyone else is sent to
 * their own home. The Business screens see a site-scoped user held in memory.
 */
export function SiteWorkspaceShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const isClient = useIsClient();
  const session = useSession();
  const allowed = canUseSiteWorkspace(session);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [picked, setPicked] = useState<number | null>(null);

  useEffect(() => {
    if (!isClient) return;
    const target = currentSellMorePath();
    const workspace = target ? enterpriseWorkspaceOf(session) : null;
    if (!session) router.replace(withReturnPath("/", target));
    else if (!allowed) router.replace(target && workspace ? sellMorePathIn(workspace, target) : homePath(session));
  }, [allowed, isClient, router, session]);

  useEffect(() => {
    if (!allowed || !session) return;
    let cancelled = false;
    void ensureLiveSession()
      .then((live) => (live && canUseSiteWorkspace(live) ? loadWorkspace(live) : null))
      .then((data) => {
        if (!cancelled && data) setLoaded({ userId: session.id, data, error: null });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoaded({
            userId: session.id,
            data: null,
            error: err instanceof Error ? err.message : "Could not open your site workspace.",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [allowed, session?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const current = loaded && session && loaded.userId === session.id ? loaded : null;
  const sites = current?.data?.sites ?? [];
  const siteId =
    picked != null && sites.some((site) => site.id === picked)
      ? picked
      : session && sites.length
        ? readSiteChoice(session.id, sites)
        : null;
  const site = sites.find((row) => row.id === siteId) ?? null;

  const data = current?.data ?? null;
  const bridged = useMemo(
    () => (session && data && site ? siteWorkspaceUser(session, data, site) : null),
    [session, data, site],
  );

  useEffect(() => {
    setBusinessBridge(bridged);
  }, [bridged]);
  useEffect(() => () => setBusinessBridge(null), []);

  const lent = useBusinessSession();
  const ready = Boolean(bridged && lent?.workspace === "site" && lent.siteId === bridged.siteId);

  if (!isClient || !session || !allowed) {
    return <SavefulPageLoader message="Opening your site workspace…" />;
  }

  const choose = (id: number) => {
    saveSiteChoice(session.id, id);
    setPicked(id);
  };

  let body: React.ReactNode;
  if (!current) {
    body = <SavefulPageLoader message="Loading your sites…" fullScreen={false} className="min-h-[70vh]" />;
  } else if (current.error) {
    body = <WorkspaceNotice title="We couldn't open your site workspace" detail={current.error} />;
  } else if (!sites.length) {
    body = (
      <WorkspaceNotice
        title="No site has been assigned to you yet"
        detail="Ask your Enterprise admin to give you access to a site. Once they do, it appears here."
      />
    );
  } else if (!ready) {
    body = <SavefulPageLoader message="Opening your site…" fullScreen={false} className="min-h-[70vh]" />;
  } else {
    // A new key per site remounts every screen, so nothing from the last site lingers.
    body = <div key={siteId}>{children}</div>;
  }

  return (
    <DashboardLayout
      config={{
        role: "enterprise",
        userName: session.name,
        userEmail: session.email,
        organization: site?.name ?? session.organization,
        organizationLogo: current?.data?.profile.organisation?.logoUrl ?? null,
        roleLabel: "Site admin",
        portalCaption: site ? session.organization : "Site workspace",
        headerContext:
          sites.length > 1 && siteId != null ? (
            <SiteSwitcher sites={sites} value={siteId} onChange={choose} />
          ) : undefined,
        homeHref: "/site/home",
        profileHref: "/account",
        links: getSiteWorkspaceLinks(),
        showAppDownload: true,
        onLogout: () => {
          leaveSellMore();
          setBusinessBridge(null);
          logout();
          router.replace("/");
        },
      }}
    >
      {body}
      <AlertHost />
    </DashboardLayout>
  );
}

function WorkspaceNotice({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-6 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF5F1] text-saveful-green">
        <MapPin className="h-6 w-6" />
      </span>
      <h1 className="mt-4 font-saveful-bold text-xl text-[#1A1A1B]">{title}</h1>
      <p className="mt-2 font-saveful text-sm leading-relaxed text-[#6B6A65]">{detail}</p>
      <Link href="/account" className="mt-5 font-saveful-semibold text-sm text-saveful-green hover:underline">
        Go to your account
      </Link>
    </div>
  );
}
