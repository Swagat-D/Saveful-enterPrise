"use client";

import {
  Activity,
  Bell,
  Building2,
  Calculator,
  ChartColumn,
  CircleAlert,
  ClipboardList,
  GitMerge,
  UserRound,
  FilePlus,
  FileSearch,
  Handshake,
  Headphones,
  Home,
  Layers,
  LayoutDashboard,
  List,
  Network,
  Package,
  ScrollText,
  Settings,
  Shield,
  ShoppingBag,
  Smartphone,
  Stethoscope,
  Store,
  UserCheck,
  Truck,
  Users,
  UsersRound,
} from "lucide-react";
import { adminFiltersToQuery, lastAdminFilters } from "@/lib/admin";
import type { SessionUser } from "@/lib/auth";
import { roleHas } from "@/lib/permissions";
import { SAVERS_ADMIN_ONLY, SAVERS_ENABLED } from "@/lib/saversFlag";
import { SELL_MORE_ADMIN_ONLY, SELL_MORE_ENABLED } from "@/lib/sellMoreFlag";
import { SidebarLink } from "@/types/sidebar";

const iconClass = "h-5 w-5 shrink-0 text-saveful-green";
const childIconClass = "h-4 w-4 shrink-0 text-saveful-green";
/** Savers keeps its own colour in the menu (DESIGN §1: Savers blue for the menu icon). */
const saversIconClass = "h-5 w-5 shrink-0 text-savers-blue";

/** Sell More (PM0): directly under Saveful Savers, purple icon and badge, behind NEXT_PUBLIC_SELL_MORE_ENABLED. */
const sellMoreLink = (href: string, size = "h-5 w-5"): SidebarLink => ({
  label: "Sell More",
  href,
  icon: <Package className={`${size} shrink-0 text-sell-more`} />,
  badge: "NEW",
  badgeTone: "sellMore",
});

/**
 * An Enterprise site admin's navigation: the same sections as the Saveful app,
 * in the /site workspace. Other Enterprise roles keep the portal navigation.
 */
export const getSiteWorkspaceLinks = (savers = SAVERS_ENABLED, sellMore = SELL_MORE_ENABLED): SidebarLink[] => {
  const cls = "h-[18px] w-[18px] shrink-0";
  return [
    { label: "Home", href: "/site/home", icon: <Home className={cls} /> },
    { label: "Listings", href: "/site/listings", icon: <Store className={cls} /> },
    ...(savers
      ? [{ label: "Saveful Savers", href: "/site/savers", icon: <ShoppingBag className={`${cls} text-savers-blue`} />, badge: "NEW" as const }]
      : []),
    ...(sellMore ? [sellMoreLink("/site/sell-more", "h-[18px] w-[18px]")] : []),
    { label: "Insights", href: "/site/insights", icon: <ChartColumn className={cls} /> },
    { label: "Updates", href: "/site/updates", icon: <Bell className={cls} /> },
    { label: "Make Food Count", href: "/site/food-count", icon: <ClipboardList className={cls} /> },
    { label: "Consolidated Collections", href: "/site/collections", icon: <GitMerge className={cls} /> },
    { label: "Account", href: "/account", icon: <UserRound className={cls} /> },
  ];
};

export const getEnterpriseSidebarLinks = (
  user: SessionUser | null = null,
  savers = SAVERS_ENABLED,
  sellMore = SELL_MORE_ENABLED,
): SidebarLink[] => {
  if (user?.portal === "enterprise" && user.enterpriseRole === "site_admin") return getSiteWorkspaceLinks(savers, sellMore);
  const links: SidebarLink[] = [];
  if (roleHas(user, "viewDashboard")) {
    links.push({
      label: "Dashboard",
      href: "/dashboard",
      icon: <LayoutDashboard className={iconClass} />,
    });
  }
  if (roleHas(user, "viewSites")) {
    links.push({
      label: "Sites",
      href: "/sites",
      icon: <Building2 className={iconClass} />,
    });
  }
  if (roleHas(user, "viewUsers")) {
    links.push({
      label: "Users & Access",
      href: "/users",
      icon: <Users className={iconClass} />,
    });
  }
  if (roleHas(user, "viewActivity")) {
    links.push({
      label: "Activity",
      href: "/activity",
      icon: <Activity className={iconClass} />,
    });
  }
  // Saveful Savers (PF0, D01: just above Insights & Reports), behind NEXT_PUBLIC_SAVERS_ENABLED.
  if (savers && roleHas(user, "viewInsights")) {
    links.push({
      label: "Saveful Savers",
      href: "/savers",
      icon: <ShoppingBag className={saversIconClass} />,
      badge: "NEW",
    });
  }
  if (sellMore && roleHas(user, "viewInsights")) links.push(sellMoreLink("/sell-more"));
  if (roleHas(user, "viewInsights")) {
    links.push({
      label: "Insights & Reports",
      href: "/insights",
      icon: <ChartColumn className={iconClass} />,
    });
  }

  const settingsChildren: SidebarLink[] = [
    roleHas(user, "viewSettings") && {
      label: "Organisation Profile",
      href: "/settings/profile",
      icon: <Building2 className={childIconClass} />,
    },
    roleHas(user, "viewStructure") && {
      label: "Organisation Structure",
      href: "/settings/structure",
      icon: <Network className={childIconClass} />,
    },
    roleHas(user, "viewSettings") && {
      label: "Roles & Permissions",
      href: "/settings/roles",
      icon: <Shield className={childIconClass} />,
    },
    roleHas(user, "viewSettings") && {
      label: "Notifications",
      href: "/settings/notifications",
      icon: <Bell className={childIconClass} />,
    },
  ].filter(Boolean) as SidebarLink[];
  if (settingsChildren.length) {
    links.push({
      label: "Enterprise Settings",
      href: settingsChildren[0]?.href ?? "/settings",
      icon: <Settings className={iconClass} />,
      children: settingsChildren,
    });
  }
  if (roleHas(user, "viewAudit")) {
    links.push({
      label: "Audit Log",
      href: "/audit",
      icon: <ScrollText className={iconClass} />,
    });
  }

  return links;
};

/** Saveful admins also see both marketplaces while a switch is on "admin" and everyone else is still kept out. */
export const getAdminSidebarLinks = (
  savers = SAVERS_ENABLED || SAVERS_ADMIN_ONLY,
  sellMore = SELL_MORE_ENABLED || SELL_MORE_ADMIN_ONLY,
): SidebarLink[] => {
  const query = adminFiltersToQuery(lastAdminFilters());
  const link = (group: string | undefined, label: string, path: string, icon: SidebarLink["icon"]): SidebarLink => ({
    label,
    href: `${path}${query}`,
    icon,
    group,
  });
  const marketplaces: SidebarLink[] = [];
  // Saveful Savers (PF0) sits above Sell More, behind NEXT_PUBLIC_SAVERS_ENABLED. Its tabs keep their own filters.
  if (savers) {
    marketplaces.push({
      label: "Saveful Savers",
      href: "/admin/savers",
      icon: <ShoppingBag className={saversIconClass} />,
      badge: "NEW",
      group: "Marketplaces",
    });
  }
  if (sellMore) marketplaces.push({ ...sellMoreLink("/admin/sell-more"), group: "Marketplaces" });
  return [
    link(undefined, "Dashboard", "/admin/dashboard", <Home className={iconClass} />),
    link(undefined, "Insights & reports", "/admin/insights", <ChartColumn className={iconClass} />),
    link("Network", "Organisations", "/admin/organisations", <Building2 className={iconClass} />),
    link("Network", "Sites", "/admin/sites", <Store className={iconClass} />),
    link("Network", "Enterprise users", "/admin/users", <Users className={iconClass} />),
    link("Network", "App users", "/admin/app-users", <Smartphone className={iconClass} />),
    link("Network", "Connections", "/admin/connections", <Handshake className={iconClass} />),
    link("Food", "Listings", "/admin/listings", <List className={iconClass} />),
    link("Food", "Collections", "/admin/collections", <Truck className={iconClass} />),
    link("Food", "Activity", "/admin/activity", <Activity className={iconClass} />),
    ...marketplaces,
    link("Health", "Network health", "/admin/network", <Stethoscope className={iconClass} />),
    link("Health", "Supply gaps", "/admin/gaps", <Layers className={iconClass} />),
    link("Health", "Data quality", "/admin/exceptions", <CircleAlert className={iconClass} />),
    link("Health", "Support", "/admin/support", <Headphones className={iconClass} />),
    link("Settings", "Add organisation", "/admin/provision", <UsersRound className={iconClass} />),
    link("Settings", "Plans & accounts", "/admin/plans", <Calculator className={iconClass} />),
    link("Settings", "Create report", "/admin/reports/new", <FilePlus className={iconClass} />),
    link("Settings", "Impact methodology", "/admin/methodology", <UserCheck className={iconClass} />),
    link("Settings", "Roles & permissions", "/admin/roles", <Shield className={iconClass} />),
    link("Settings", "Notification rules", "/admin/notifications", <Bell className={iconClass} />),
    link("Settings", "Audit log", "/admin/audit", <FileSearch className={iconClass} />),
  ];
};
