import type { SessionUser } from "@/lib/auth";
import type { EnterpriseRole } from "@/types/enterprise";

export const ROLE_PERMISSIONS = [
  { id: "viewDashboard", label: "View Dashboard" },
  { id: "viewSites", label: "View Sites" },
  { id: "manageSites", label: "Add & edit Sites" },
  { id: "viewActivity", label: "View Activity" },
  { id: "createListings", label: "Create Listings" },
  { id: "viewInsights", label: "View Insights & Reports" },
  { id: "createReports", label: "Create & export Reports" },
  { id: "viewUsers", label: "View Users & Access" },
  { id: "manageUsers", label: "Manage Users & Access" },
  { id: "viewStructure", label: "View Organisation Structure" },
  { id: "manageStructure", label: "Manage Organisation Structure" },
  { id: "viewSettings", label: "View Enterprise Settings" },
  { id: "manageSettings", label: "Manage Enterprise Settings" },
  { id: "viewAudit", label: "View Audit Log" },
] as const;

export type RolePermissionId = (typeof ROLE_PERMISSIONS)[number]["id"];

const ALL_ALLOWED = Object.fromEntries(ROLE_PERMISSIONS.map((item) => [item.id, true])) as Record<RolePermissionId, boolean>;

const ROLE_CAPS: Record<EnterpriseRole, Record<RolePermissionId, boolean>> = {
  enterprise_super_admin: { ...ALL_ALLOWED },
  enterprise_admin: {
    viewDashboard: true,
    viewSites: true,
    manageSites: false,
    viewActivity: true,
    createListings: false,
    viewInsights: true,
    createReports: true,
    viewUsers: true,
    manageUsers: false,
    viewStructure: true,
    manageStructure: false,
    viewSettings: true,
    manageSettings: false,
    viewAudit: true,
  },
  group_admin: {
    viewDashboard: true,
    viewSites: true,
    manageSites: true,
    viewActivity: true,
    createListings: true,
    viewInsights: true,
    createReports: true,
    viewUsers: true,
    manageUsers: true,
    viewStructure: false,
    manageStructure: false,
    viewSettings: false,
    manageSettings: false,
    viewAudit: false,
  },
  site_admin: {
    viewDashboard: false,
    viewSites: true,
    manageSites: true,
    viewActivity: true,
    createListings: true,
    viewInsights: true,
    createReports: false,
    viewUsers: false,
    manageUsers: false,
    viewStructure: false,
    manageStructure: false,
    viewSettings: false,
    manageSettings: false,
    viewAudit: false,
  },
  site_user: {
    viewDashboard: false,
    viewSites: true,
    manageSites: false,
    viewActivity: true,
    createListings: true,
    viewInsights: true,
    createReports: false,
    viewUsers: false,
    manageUsers: false,
    viewStructure: false,
    manageStructure: false,
    viewSettings: false,
    manageSettings: false,
    viewAudit: false,
  },
};

export function sessionRole(user: SessionUser | null): EnterpriseRole | null {
  if (!user || user.portal === "admin") return null;
  if (user.enterpriseRole) return user.enterpriseRole;
  return user.isHeadAdmin ? "enterprise_super_admin" : null;
}

/**
 * Estimated food value is commercially sensitive: in the Enterprise portal only
 * Enterprise Super Admins see it. Saveful platform admins always do.
 */
export function canViewFoodValue(user: SessionUser | null) {
  // Saveful platform admins (e.g. info@saveful.com) see it everywhere, whatever portal they are in.
  if (user?.portal === "admin" || user?.platformRole === "PLATFORM_ADMIN") return true;
  return sessionRole(user) === "enterprise_super_admin";
}

export function capabilitiesForRole(role: EnterpriseRole) {
  return ROLE_CAPS[role];
}

export function roleHas(user: SessionUser | null, permission: RolePermissionId) {
  const role = sessionRole(user);
  return role ? ROLE_CAPS[role][permission] : false;
}

export function roleHasId(role: EnterpriseRole, permission: RolePermissionId) {
  return ROLE_CAPS[role][permission];
}

export function sitePermissions(user: SessionUser | null) {
  const manage = roleHas(user, "manageSites");
  const role = sessionRole(user);
  const add =
    manage && (role === "enterprise_super_admin" || role === "enterprise_admin");
  return {
    view: roleHas(user, "viewSites"),
    edit: manage,
    manageAccess: manage,
    deactivate: add,
    addSite: add,
    bulkUpload: add && roleHas(user, "manageSettings"),
    export: roleHas(user, "viewSites"),
  };
}

export function structurePermissions(user: SessionUser | null) {
  const manage = roleHas(user, "manageStructure");
  return {
    view: roleHas(user, "viewStructure"),
    add: manage,
    edit: manage,
    deactivate: manage,
    remove: manage,
  };
}

export function userPermissions(user: SessionUser | null) {
  const manage = roleHas(user, "manageUsers");
  const enterprise = sessionRole(user) === "enterprise_super_admin" || sessionRole(user) === "enterprise_admin";
  return {
    view: roleHas(user, "viewUsers"),
    add: manage,
    edit: manage,
    deactivate: manage,
    resend: manage,
    assignAnyScope: enterprise,
  };
}

export function organisationPermissions(user: SessionUser | null) {
  return {
    view: roleHas(user, "viewSettings"),
    edit: roleHas(user, "manageSettings"),
  };
}

export function canEditOrganization(user: SessionUser | null) {
  return roleHas(user, "manageSettings");
}
