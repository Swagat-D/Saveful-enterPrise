"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { getEnterpriseSidebarLinks } from "@/config/sidebar";
import { leaveSellMore } from "@/lib/sell-more/returnPath";
import { ensureLiveSession, homePath, isAdminSession, logout, useSession } from "@/lib/auth";
import { enterpriseWorkspaceError, refreshEnterpriseWorkspace, useEnterpriseReady } from "@/lib/enterpriseLive";
import { getOrganization, useOrganizationVersion } from "@/lib/organization";
import { useOrgStructureVersion } from "@/lib/orgStructure";
import { useUsersVersion } from "@/lib/users";
import { accessFromSession } from "@/lib/profile";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { SavefulPageLoader } from "@/components/ui/SavefulPageLoader";

function useIsClient() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

export function PortalShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const isClient = useIsClient();
  const user = useSession();
  const ready = useEnterpriseReady();
  const loadError = enterpriseWorkspaceError();
  useOrganizationVersion();
  useUsersVersion();
  useOrgStructureVersion();
  const organization = getOrganization();

  useEffect(() => {
    if (isAdminSession(user)) router.replace(homePath(user));
  }, [router, user]);

  useEffect(() => {
    if (!user || isAdminSession(user)) return;
    void ensureLiveSession().then((live) => {
      if (live) void refreshEnterpriseWorkspace({ session: live }).catch(() => undefined);
    });
  }, [user?.id]);

  if (!isClient) {
    return <SavefulPageLoader message="Checking your business session…" />;
  }

  if (isAdminSession(user)) {
    return <SavefulPageLoader message="Opening admin portal…" />;
  }

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAF7F0] px-6">
        <p className="font-saveful text-sm text-gray-600">Sign in to manage your sites.</p>
        <Link
          href="/login"
          className="mt-4 rounded-xl bg-saveful-green px-4 py-2.5 font-saveful-semibold text-white"
        >
          Go to sign in
        </Link>
      </div>
    );
  }

  return (
    <DashboardLayout
      config={{
        role: "enterprise",
        userName: user.name,
        userEmail: user.email,
        organization: organization.name,
        organizationLogo: organization.logoDataUrl,
        roleLabel: accessFromSession(user).roleName,
        links: getEnterpriseSidebarLinks(user),
        homeHref: homePath(user),
        portalCaption: user.enterpriseRole === "site_admin" ? "Site workspace" : "Enterprise",
        showAppDownload: user.enterpriseRole === "site_admin",
        onLogout: () => {
          leaveSellMore();
          logout();
          router.replace("/");
        },
      }}
    >
      {loadError ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 font-saveful text-sm text-red-700">{loadError}</p>
      ) : null}
      {!ready ? (
        <SavefulPageLoader message="Loading Saveful…" fullScreen={false} className="min-h-[70vh]" />
      ) : (
        children
      )}
    </DashboardLayout>
  );
}
