"use client";

/** Saveful's Sell More menu (D09, D11) inside the admin shell. The tab is the path, the rest is the query. */
import { AdminPortalShell } from "@/components/layout/AdminPortalShell";
import { MarketFrame } from "@/components/savers/admin/frame";
import { BusinessesTab } from "@/components/sell-more/admin/BusinessesTab";
import { ChargesTab } from "@/components/sell-more/admin/ChargesTab";
import { FeesSettingsTab } from "@/components/sell-more/admin/FeesSettingsTab";
import { ListingsTab } from "@/components/sell-more/admin/ListingsTab";
import { MarketplaceTab } from "@/components/sell-more/admin/MarketplaceTab";
import { OrdersTab } from "@/components/sell-more/admin/OrdersTab";
import { RecallsTab } from "@/components/sell-more/admin/RecallsTab";
import type { AdminSection } from "@/lib/sell-more/admin";

export function AdminSellMorePanel({ section }: { section: AdminSection }) {
  switch (section) {
    case "marketplace":
      return <MarketplaceTab />;
    case "businesses":
      return <BusinessesTab />;
    case "listings":
      return <ListingsTab />;
    case "orders":
      return <OrdersTab />;
    case "recalls":
      return <RecallsTab />;
    case "charges":
      return <ChargesTab />;
    case "fees-settings":
      return <FeesSettingsTab />;
  }
}

export function AdminSellMoreScreen({ section }: { section: AdminSection }) {
  return (
    <AdminPortalShell>
      <MarketFrame>
        <AdminSellMorePanel section={section} />
      </MarketFrame>
    </AdminPortalShell>
  );
}
