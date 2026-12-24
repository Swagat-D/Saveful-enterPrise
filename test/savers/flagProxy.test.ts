/** The Savers kill switch in proxy.ts: flag off → every Savers URL is rewritten to a 404; flag on → untouched. */
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

async function loadProxy(flag: string) {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_SAVERS_ENABLED", flag);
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

  it("matches only Savers paths", async () => {
    const { config } = await loadProxy("0");
    expect(config.matcher.every((m) => /savers|settings\/modules/.test(m))).toBe(true);
  });
});
