"use client";

/** PF4 `/admin/savers/[tab]`: the platform admin "Saveful Savers" menu (SPEC §13) inside the admin shell. */
import { useRouter } from "next/navigation";
import { AdminPortalShell } from "@/components/layout/AdminPortalShell";
import { DeskTabs } from "@/components/savers/deskKit";
import { ADMIN_COMMON, ADMIN_SAVERS_TAB_LABELS, D05 } from "@/components/savers/admin/copy";
import { ADMIN_SAVERS_TABS, adminSaversHref, type AdminSaversTab } from "@/components/savers/admin/tabs";
import { BusinessesTab } from "@/components/savers/admin/BusinessesTab";
import { CommercialSettingsTab } from "@/components/savers/admin/CommercialSettingsTab";
import { MarketFrame, MarketHeader } from "@/components/savers/admin/frame";
import { IssuesTab } from "@/components/savers/admin/IssuesTab";
import { ListingsTab } from "@/components/savers/admin/ListingsTab";
import { MarketSettingsTab } from "@/components/savers/admin/MarketSettingsTab";
import { MarketplaceTab } from "@/components/savers/admin/MarketplaceTab";
import { OrdersTab } from "@/components/savers/admin/OrdersTab";

export function AdminSaversPanel({ tab }: { tab: AdminSaversTab }) {
  switch (tab) {
    case "marketplace":
      return <MarketplaceTab />;
    case "businesses":
      return <BusinessesTab />;
    case "listings":
      return <ListingsTab />;
    case "orders":
      return <OrdersTab />;
    case "refunds-issues":
      return <IssuesTab />;
    case "commercial-settings":
      return <CommercialSettingsTab />;
    case "market-settings":
      return <MarketSettingsTab />;
  }
}

const TABS = ADMIN_SAVERS_TABS.map((key) => ({ key, label: ADMIN_SAVERS_TAB_LABELS[key] }));

export function AdminSaversTabs({ tab }: { tab: AdminSaversTab }) {
  const router = useRouter();
  return <DeskTabs label={ADMIN_COMMON.tabsLabel} value={tab} onChange={(next) => router.push(adminSaversHref(next))} tabs={TABS} />;
}

export function AdminSaversScreen({ tab }: { tab: AdminSaversTab }) {
  const router = useRouter();
  const commercial = tab === "commercial-settings";
  return (
    <AdminPortalShell>
      <MarketFrame>
        <MarketHeader
          tone="savers"
          crumbs={[
            { href: "/admin", label: D05.crumbDashboard },
            { href: adminSaversHref("marketplace"), label: D05.crumbSavers },
            { label: ADMIN_SAVERS_TAB_LABELS[tab] },
          ]}
          title={commercial ? D05.title : ADMIN_COMMON.pageTitle}
          subtitle={commercial ? D05.subtitle : ADMIN_COMMON.pageHint}
          tabsLabel={ADMIN_COMMON.tabsLabel}
          tabs={TABS}
          tab={tab}
          onTab={(next) => router.push(adminSaversHref(next))}
        />
        <AdminSaversPanel tab={tab} />
      </MarketFrame>
    </AdminPortalShell>
  );
}
