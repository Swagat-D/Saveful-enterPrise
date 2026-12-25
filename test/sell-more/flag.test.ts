/** PM0: the Sell More switch, its API client and CSV downloads. The switch is unset in vitest.config.mts, as in a build without it. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { sellMoreMode } from "@/lib/sellMoreFlag";

const session = vi.hoisted(() => ({ raw: null as string | null, token: null as string | null }));
vi.mock("@/lib/portalSession", async (original) => ({
  ...(await original<typeof import("@/lib/portalSession")>()),
  readSessionUserRaw: () => session.raw,
  readAccessToken: () => session.token,
}));

async function load(sellMore: string, savers = "") {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_SELL_MORE_ENABLED", sellMore);
  vi.stubEnv("NEXT_PUBLIC_SAVERS_ENABLED", savers);
  return {
    access: await import("@/lib/sellMoreAccess"),
    api: await import("@/lib/sellMoreApi"),
    csv: await import("@/lib/sellMoreCsv"),
    savers: await import("@/lib/saversApi"),
  };
}

afterEach(() => {
  session.raw = null;
  session.token = null;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.resetModules();
});

describe("sellMoreMode", () => {
  it("reads the three modes", () => {
    expect(sellMoreMode("1")).toBe("on");
    expect(sellMoreMode(" TRUE ")).toBe("on");
    expect(sellMoreMode("Admin")).toBe("admin");
    expect(sellMoreMode("0")).toBe("off");
    expect(sellMoreMode("")).toBe("off");
    expect(sellMoreMode(undefined)).toBe("off");
  });
});

describe("with the switch off", () => {
  it("never calls a Sell More endpoint", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { api, csv } = await load("", "1");
    expect(() => api.searchMarket({})).toThrow(api.SellMoreDisabledError);
    expect(() => api.getSellMoreAdminOverview({})).toThrow(api.SellMoreDisabledError);
    await expect(csv.downloadSellMoreCsv("/sell-more/reports/orders.csv", "o.csv")).rejects.toBeInstanceOf(api.SellMoreDisabledError);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("the Savers client keeps its own rule", async () => {
    const { access } = await load("", "1");
    expect(access.sellMoreCallsAllowed()).toBe(false);
    expect(access.marketplaceCallsAllowed()).toBe(true);
    const off = await load("", "");
    expect(off.access.marketplaceCallsAllowed()).toBe(false);
    expect(() => off.savers.getModules()).toThrow(off.savers.SaversDisabledError);
  });
});

describe("with only Sell More on", () => {
  it("opens the shared routes, not the other Savers routes", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response("{}", { status: 200 }));
    const { savers } = await load("1");
    await savers.listProducts();
    await savers.getTaxonomy();
    await savers.getModules();
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    expect(() => savers.getActivation()).toThrow(savers.SaversDisabledError);
  });
});

describe("admin preview", () => {
  it("only a signed-in platform admin may call Sell More", async () => {
    const { access } = await load("admin");
    expect(access.sellMoreCallsAllowed()).toBe(false);
    session.raw = JSON.stringify({ portal: "admin", platformRole: "PLATFORM_ADMIN" });
    expect(access.sellMoreCallsAllowed()).toBe(false);
    session.token = "token";
    expect(access.sellMoreCallsAllowed()).toBe(true);
    session.raw = JSON.stringify({ portal: "enterprise" });
    expect(access.sellMoreCallsAllowed()).toBe(false);
  });
});

describe("admin preview, menus and addresses", () => {
  it("shows Sell More to Saveful admins only", async () => {
    await load("admin", "admin");
    const { getAdminSidebarLinks, getEnterpriseSidebarLinks, getSiteWorkspaceLinks } = await import("@/config/sidebar");
    const { getBusinessSidebarLinks } = await import("@/config/businessSidebar");
    const labels = (links: { label: string }[]) => links.map((link) => link.label);
    expect(labels(getAdminSidebarLinks())).toEqual(expect.arrayContaining(["Saveful Savers", "Sell More"]));
    const business = { role: "restaurant_single" } as Parameters<typeof getBusinessSidebarLinks>[0];
    const enterprise = { portal: "enterprise", enterpriseRole: "enterprise_super_admin" } as Parameters<typeof getEnterpriseSidebarLinks>[0];
    for (const links of [getBusinessSidebarLinks(business), getEnterpriseSidebarLinks(enterprise), getSiteWorkspaceLinks()]) {
      expect(labels(links)).not.toContain("Sell More");
      expect(labels(links)).not.toContain("Saveful Savers");
    }
  });

  it("lets only the admin pages through", async () => {
    await load("admin", "admin");
    const { proxy } = await import("@/proxy");
    const { NextRequest } = await import("next/server");
    const through = (path: string) => proxy(new NextRequest(`https://portal.test${path}`)).headers.get("x-middleware-rewrite") === null;
    for (const path of ["/admin/sell-more", "/admin/sell-more/businesses", "/admin/savers/orders"]) expect(through(path)).toBe(true);
    for (const path of ["/sell-more", "/business/sell-more", "/business/sell-more/setup", "/site/sell-more", "/business/savers", "/settings/modules"]) {
      expect(through(path)).toBe(false);
    }
  });
});

describe("requests", () => {
  it("sends the Idempotency-Key and writes list filters as name[]", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response("{}", { status: 200 }));
    const { api } = await load("1");
    await api.searchMarket({ siteId: 1, q: "yoghurt", category: ["DAIRY", "BAKERY"], format: [], page: 2 });
    const url = new URL(String(fetchSpy.mock.calls[0]?.[0]));
    expect(url.pathname).toBe("/api/v1/sell-more/market");
    expect(url.searchParams.getAll("category[]")).toEqual(["DAIRY", "BAKERY"]);
    expect(url.searchParams.has("format[]")).toBe(false);
    expect(url.searchParams.get("page")).toBe("2");

    await api.cancelOrder("ord/1", { version: 3, reason: "No longer needed" }, "key-1");
    const [target, init] = fetchSpy.mock.calls[1] ?? [];
    expect(String(target)).toContain("/sell-more/orders/ord%2F1/cancel");
    expect(new Headers(init?.headers).get("Idempotency-Key")).toBe("key-1");
    expect(JSON.parse(String(init?.body))).toEqual({ version: 3, reason: "No longer needed" });
  });
});
