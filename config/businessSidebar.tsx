"use client";

import {
  BarChart3,
  Bell,
  ClipboardList,
  GitMerge,
  CreditCard,
  Home,
  Store,
  UserRound,
} from "lucide-react";
import { isBusinessLocationUser } from "@/lib/businessHqSite";
import type { BusinessUser } from "@/lib/businessTypes";
import type { SidebarLink } from "@/types/sidebar";

/** Icons inherit the link colour: muted at rest, green when active. */
const iconClass = "h-[18px] w-[18px] shrink-0";

export function getBusinessSidebarLinks(user: BusinessUser | null): SidebarLink[] {
  const insightsLabel = user?.role === "farm_business" ? "Impact" : "Insights";
  const links: SidebarLink[] = [
    { label: "Home", href: "/business/home", icon: <Home className={iconClass} /> },
    { label: "Listings", href: "/business/listings", icon: <Store className={iconClass} /> },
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
