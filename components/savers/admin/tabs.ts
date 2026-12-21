/** PF4 `/admin/savers/[tab]` tabs (SPEC §13), in the D05 tab-row order. */
export const ADMIN_SAVERS_TABS = [
  "marketplace",
  "businesses",
  "listings",
  "orders",
  "refunds-issues",
  "commercial-settings",
  "market-settings",
] as const;

export type AdminSaversTab = (typeof ADMIN_SAVERS_TABS)[number];

export function isAdminSaversTab(value: string): value is AdminSaversTab {
  return (ADMIN_SAVERS_TABS as readonly string[]).includes(value);
}

export const adminSaversHref = (tab: AdminSaversTab, query?: string) =>
  `/admin/savers/${tab}${query ? `?${query}` : ""}`;
