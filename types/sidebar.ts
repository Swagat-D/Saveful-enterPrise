export interface SidebarLink {
  label: string;
  href: string;
  icon: React.ReactNode;
  onClick?: () => void;
  children?: SidebarLink[];
  dividerBefore?: boolean;
  /** Heading this link sits under (admin menu). Links that share it must follow each other. */
  group?: string;
  /** Small pill after the label (Saveful Savers "NEW"). */
  badge?: "NEW";
  /** Badge colour: Savers blue by default, purple for Sell More. */
  badgeTone?: "savers" | "sellMore";
}

export interface SidebarConfig {
  role: "enterprise" | "admin" | "business";
  userName: string;
  userEmail: string;
  organization?: string;
  organizationLogo?: string | null;
  roleLabel?: string;
  portalCaption?: string;
  homeHref?: string;
  profileHref?: string;
  links: SidebarLink[];
  onLogout?: () => void;
  showAppDownload?: boolean;
  /** Replaces the portal caption under the organisation name (the site workspace's site switcher). */
  headerContext?: React.ReactNode;
}

export interface DashboardLayoutProps {
  config: SidebarConfig;
  children: React.ReactNode;
}
