"use client";

import {
  BarChart3,
  Bell,
  ClipboardList,
  GitMerge,
  CreditCard,
  Home,
  Package,
  ShoppingBag,
  Store,
  UserRound,
} from "lucide-react";
import { isBusinessLocationUser } from "@/lib/businessHqSite";
import { SAVERS_ENABLED } from "@/lib/saversFlag";
import { SELL_MORE_ENABLED } from "@/lib/sellMoreFlag";
import type { BusinessUser } from "@/lib/businessTypes";
import type { SidebarLink } from "@/types/sidebar";

/** Icons inherit the link colour: muted at rest, green when active. */
const iconClass = "h-[18px] w-[18px] shrink-0";

/** Savers keeps its own colour in the menu (DESIGN §1: Savers blue for the menu icon). */
const saversIconClass = "h-[18px] w-[18px] shrink-0 text-savers-blue";

/** Sell More keeps its own colour in the menu (sell-more/DESIGN §4). */
const sellMoreIconClass = "h-[18px] w-[18px] shrink-0 text-sell-more";

export function getBusinessSidebarLinks(
  user: BusinessUser | null,
  savers = SAVERS_ENABLED,
  sellMore = SELL_MORE_ENABLED,
): SidebarLink[] {
  const insightsLabel = user?.role === "farm_business" ? "Impact" : "Insights";
  const links: SidebarLink[] = [
    { label: "Home", href: "/business/home", icon: <Home className={iconClass} /> },
    { label: "Listings", href: "/business/listings", icon: <Store className={iconClass} /> },
    // Saveful Savers (PF0): behind NEXT_PUBLIC_SAVERS_ENABLED; not for farms.
    ...(savers && user && user.role !== "farm_business"
      ? [{ label: "Saveful Savers", href: "/business/savers", icon: <ShoppingBag className={saversIconClass} />, badge: "NEW" as const }]
      : []),
    // Sell More (PM0): directly under Saveful Savers, behind NEXT_PUBLIC_SELL_MORE_ENABLED; growers see it too.
    ...(sellMore && user
      ? [
          {
            label: "Sell More",
            href: "/business/sell-more",
            icon: <Package className={sellMoreIconClass} />,
            badge: "NEW" as const,
            badgeTone: "sellMore" as const,
          },
        ]
      : []),
    { label: insightsLabel, href: "/business/insights", icon: <BarChart3 className={iconClass} /> },
    { label: "Updates", href: "/business/updates", icon: <Bell className={iconClass} /> },
  ];
  // Make Food Count and Consolidated Collections are for restaurants and hospitality, not farms.
  if (user && user.role !== "farm_business") {
    links.push(
      { label: "Make Food Count", href: "/business/food-count", icon: <ClipboardList className={iconClass} /> },
      { label: "Consolidated Collections", href: "/business/collections", icon: <GitMerge className={iconClass} /> },
    );
  }
  links.push(
    { label: "Account", href: "/business/account", icon: <UserRound className={iconClass} /> },
  );
  if (!isBusinessLocationUser(user)) {
    links.push({ label: "Plans", href: "/business/plans", icon: <CreditCard className={iconClass} /> });
  }
  return links;
}

export function businessRoleLabel(user: BusinessUser | null) {
  if (user?.role === "restaurant_multi") return "Multi site";
  if (user?.role === "farm_business") return "Farm / Producer";
  return "Single site";
}
