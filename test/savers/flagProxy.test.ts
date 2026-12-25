/**
 * The Savers and Sell More kill switches in proxy.ts: flag off → every URL of that feature is rewritten to a 404; flag
 * on → untouched. Each feature has its own switch; `/settings/modules` opens when either is on.
 */
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

async function loadProxy(flag: string, sellMore = "") {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_SAVERS_ENABLED", flag);
  vi.stubEnv("NEXT_PUBLIC_SELL_MORE_ENABLED", sellMore);
  return import("@/proxy");
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("Savers proxy", () => {
  it("flag off: rewrites Savers URLs to the not-found page", async () => {
    const { proxy } = await loadProxy("0");
    const res = proxy(new NextRequest("https://portal.test/business/savers/overview"));
    expect(res.headers.get("x-middleware-rewrite")).toBe("https://portal.test/_savers-disabled");
  });

  it("flag on: lets the request through", async () => {
    const { proxy } = await loadProxy("1");
    const res = proxy(new NextRequest("https://portal.test/business/savers/overview"));
    expect(res.headers.get("x-middleware-rewrite")).toBeNull();
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("matches only Savers and Sell More paths", async () => {
    const { config } = await loadProxy("0");
    expect(config.matcher.every((m) => /savers|sell-more|settings\/modules/.test(m))).toBe(true);
  });
});

describe("Sell More proxy", () => {
  const SELL_MORE_PATHS = [
    "/business/sell-more",
    "/business/sell-more/market",
    "/business/sell-more/orders/abc",
    "/site/sell-more",
    "/site/sell-more/inventory",
    "/sell-more",
    "/sell-more/buyers",
    "/admin/sell-more",
    "/admin/sell-more/fees-settings",
  ];
  const open = async (savers: string, sellMore: string) => {
    const { proxy } = await loadProxy(savers, sellMore);
    return (path: string) =>
      proxy(new NextRequest(`https://portal.test${path}`)).headers.get("x-middleware-rewrite") === null;
  };

  it.each(["", "0"])("switch %j: every Sell More address is a 404, also with Savers on", async (flag) => {
    const through = await open("1", flag);
    for (const path of SELL_MORE_PATHS) expect(through(path)).toBe(false);
    expect(through("/business/savers")).toBe(true);
  });

  it("switch on: Sell More opens without Savers", async () => {
    const through = await open("0", "1");
    for (const path of SELL_MORE_PATHS) expect(through(path)).toBe(true);
    for (const path of ["/business/savers", "/site/savers", "/savers", "/admin/savers"]) expect(through(path)).toBe(false);
  });

  it("admin preview: only /admin/sell-more gets through", async () => {
    const through = await open("0", "admin");
    expect(SELL_MORE_PATHS.filter(through)).toEqual(["/admin/sell-more", "/admin/sell-more/fees-settings"]);
    expect(through("/admin/savers")).toBe(false);
    expect(through("/settings/modules")).toBe(false);
  });

  it("each preview opens only its own admin pages", async () => {
    const through = await open("admin", "");
    expect(through("/admin/savers")).toBe(true);
    expect(through("/admin/sell-more")).toBe(false);
  });

  it.each([
    ["0", "", false],
    ["admin", "admin", false],
    ["1", "", true],
    ["0", "1", true],
    ["1", "1", true],
  ])("/settings/modules with savers=%j sell more=%j: open %s", async (savers, sellMore, want) => {
    const through = await open(savers, sellMore);
    expect(through("/settings/modules")).toBe(want);
  });

  it("the matcher covers every Sell More root", async () => {
    const { config } = await loadProxy("0");
    for (const root of ["/business/sell-more", "/site/sell-more", "/sell-more", "/admin/sell-more"]) {
      expect(config.matcher).toContain(root);
      expect(config.matcher).toContain(`${root}/:path*`);
    }
  });
});
