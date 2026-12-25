/**
 * Admins only (NEXT_PUBLIC_SAVERS_ENABLED=admin): links in the admin menu alone, every non-admin Savers URL is a
 * 404 at the proxy, `/admin/savers` gets through to the page (which checks the session), and the Savers API only
 * calls svforb for a signed-in platform admin.
 */
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { saversMode } from "@/lib/saversFlag";

const session = vi.hoisted(() => ({ raw: null as string | null, token: null as string | null }));
vi.mock("@/lib/portalSession", () => ({
  readSessionUserRaw: () => session.raw,
  readAccessToken: () => session.token,
  subscribePortalSession: () => () => undefined,
}));

async function withFlag<T>(flag: string, path: string): Promise<T> {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_SAVERS_ENABLED", flag);
  return (await import(/* @vite-ignore */ path)) as T;
}

function signIn(user: Record<string, unknown> | null) {
  session.raw = user ? JSON.stringify(user) : null;
  session.token = user ? "token" : null;
}

afterEach(() => {
  signIn(null);
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("saversMode", () => {
  it("reads the three modes", () => {
    expect(saversMode("1")).toBe("on");
    expect(saversMode(" true ")).toBe("on");
    expect(saversMode("admin")).toBe("admin");
    expect(saversMode(" ADMIN ")).toBe("admin");
    expect(saversMode("0")).toBe("off");
    expect(saversMode(undefined)).toBe("off");
  });
});

describe("proxy in admin-only mode", () => {
  it("lets only /admin/savers through", async () => {
    const { proxy } = await withFlag<typeof import("@/proxy")>("admin", "@/proxy");
    const through = (path: string) =>
      proxy(new NextRequest(`https://portal.test${path}`)).headers.get("x-middleware-rewrite") === null;
    expect(through("/admin/savers")).toBe(true);
    expect(through("/admin/savers/orders")).toBe(true);
    for (const path of ["/business/savers", "/business/savers/listings", "/site/savers", "/savers", "/settings/modules"]) {
      expect(through(path)).toBe(false);
    }
  });
});

describe("Savers calls in admin-only mode", () => {
  type Access = typeof import("@/lib/saversAccess");
  const admin = { portal: "admin", platformRole: "PLATFORM_ADMIN" };

  it("allows a signed-in platform admin", async () => {
    signIn(admin);
    const { saversCallsAllowed } = await withFlag<Access>("admin", "@/lib/saversAccess");
    expect(saversCallsAllowed()).toBe(true);
  });

  it("refuses everyone else", async () => {
    const { saversCallsAllowed } = await withFlag<Access>("admin", "@/lib/saversAccess");
    for (const user of [null, { portal: "enterprise" }, { portal: "business" }, { portal: "admin" }]) {
      signIn(user);
      expect(saversCallsAllowed()).toBe(false);
    }
  });

  it("refuses an admin whose token is gone", async () => {
    signIn(admin);
    session.token = null;
    const { saversCallsAllowed } = await withFlag<Access>("admin", "@/lib/saversAccess");
    expect(saversCallsAllowed()).toBe(false);
  });

  it("shows Savers in the admin menu and the Plan & modules tab, and nowhere else", async () => {
    signIn(admin);
    const { getAdminSidebarLinks, getEnterpriseSidebarLinks, getSiteWorkspaceLinks } = await withFlag<typeof import("@/config/sidebar")>(
      "admin",
      "@/config/sidebar",
    );
    const { ORG_DETAIL_TABS, parseOrgDetailTab } = await import("@/lib/admin");
    const { getBusinessSidebarLinks } = await import("@/config/businessSidebar");
    const has = (links: { label: string }[], label: string) => links.some((link) => link.label === label);
    expect(has(getAdminSidebarLinks(), "Saveful Savers")).toBe(true);
    expect(has(getAdminSidebarLinks(), "Sell More")).toBe(false);
    const business = { role: "restaurant_single" } as Parameters<typeof getBusinessSidebarLinks>[0];
    const enterprise = { portal: "enterprise", enterpriseRole: "enterprise_super_admin" } as Parameters<typeof getEnterpriseSidebarLinks>[0];
    for (const links of [getSiteWorkspaceLinks(), getBusinessSidebarLinks(business), getEnterpriseSidebarLinks(enterprise)]) {
      expect(links.length).toBeGreaterThan(2);
      expect(has(links, "Saveful Savers")).toBe(false);
    }
    expect(ORG_DETAIL_TABS.some((tab) => tab.id === "modules")).toBe(true);
    expect(parseOrgDetailTab("modules")).toBe("modules");
  });

  it("flag off: modules tab URL falls back to Overview and admins cannot call Savers", async () => {
    signIn(admin);
    const { saversCallsAllowed } = await withFlag<Access>("0", "@/lib/saversAccess");
    expect(saversCallsAllowed()).toBe(false);
    const { parseOrgDetailTab } = await import("@/lib/admin");
    expect(parseOrgDetailTab("modules")).toBe("overview");
  });
});
