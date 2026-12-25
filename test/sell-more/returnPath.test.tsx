/** Sell More email links: the right workspace, back to the page after signing in, and never to another site. */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import HomePage from "@/app/page";
import LoginPage from "@/app/login/page";
import { BusinessShell } from "@/components/business/BusinessShell";
import type { SessionUser } from "@/lib/auth";
import { ACCESS_TOKEN_KEY, ENTERPRISE_USER_KEY } from "@/lib/portalSession";
import { currentSellMorePath, enterpriseWorkspaceOf, leaveSellMore, readReturnPath, safeSellMorePath, sellMorePathIn, withReturnPath } from "@/lib/sell-more/returnPath";
import { resetNav, router, setPathname, setSearch } from "@/test/savers/navMock";

vi.mock("next/navigation", () => import("@/test/savers/navMock"));
vi.mock("@/lib/sellMoreFlag", async (original) => ({
  ...(await original<typeof import("@/lib/sellMoreFlag")>()),
  SELL_MORE_MODE: "on",
  SELL_MORE_ENABLED: true,
  SELL_MORE_ADMIN_ONLY: false,
}));

const LINK = "/business/sell-more/orders?order=ord_1";
const NEXT = `next=${encodeURIComponent(LINK)}`;
const HEAD_OFFICE: SessionUser = {
  id: "5",
  email: "head@example.test",
  name: "Head Office",
  organization: "Harvest Group",
  role: "restaurant_multi",
  portal: "enterprise",
  enterpriseRole: "enterprise_super_admin",
  isHeadAdmin: true,
};
const SITE_ADMIN: SessionUser = { ...HEAD_OFFICE, id: "6", enterpriseRole: "site_admin", isHeadAdmin: false };

function signIn(user: object) {
  // A token without an expiry is taken as live.
  window.localStorage.setItem(ACCESS_TOKEN_KEY, "test.token.x");
  window.localStorage.setItem(ENTERPRISE_USER_KEY, JSON.stringify(user));
}
function open(path: string) {
  window.history.replaceState(null, "", path);
  setPathname(path.split("?")[0] ?? path);
  setSearch(path.split("?")[1] ?? "");
}

beforeEach(() => {
  resetNav();
  window.localStorage.clear();
  open("/");
});

describe("which addresses may come back", () => {
  it("accepts the Sell More pages of this portal", () => {
    for (const path of [LINK, "/sell-more", "/site/sell-more/recalls/rec_1", "/business/sell-more/market?q=greek%20yoghurt&page=2"]) {
      expect(safeSellMorePath(path)).toBe(path);
    }
  });

  it("refuses everything else", () => {
    for (const path of [
      null,
      "",
      "https://evil.test/sell-more",
      "//evil.test/sell-more",
      "/\\evil.test/sell-more",
      "/sell-more\\@evil.test",
      "javascript:alert(1)",
      "/sell-more/../admin/dashboard",
      "/sell-more/%2e%2e/admin",
      "/sell-more?to=//evil.test",
      "/sell-more\n/x",
      "/sell-moreish",
      "/admin/sell-more",
      "/business/savers",
      "/dashboard",
      `/sell-more/${"a".repeat(1000)}`,
    ]) {
      expect(safeSellMorePath(path)).toBeNull();
    }
  });

  it("keeps the page and the query in another workspace", () => {
    expect(sellMorePathIn("enterprise", LINK)).toBe("/sell-more/orders?order=ord_1");
    expect(sellMorePathIn("site", LINK)).toBe("/site/sell-more/orders?order=ord_1");
    expect(sellMorePathIn("business", "/sell-more/fees")).toBe("/business/sell-more/fees");
    expect(enterpriseWorkspaceOf(HEAD_OFFICE)).toBe("enterprise");
    expect(enterpriseWorkspaceOf(SITE_ADMIN)).toBe("site");
    expect(enterpriseWorkspaceOf(null)).toBeNull();
  });

  it("goes through an address and back", () => {
    const href = withReturnPath("/login?portal=business", LINK);
    expect(readReturnPath(new URLSearchParams(href.split("?")[1]))).toBe(LINK);
    expect(withReturnPath("/", null)).toBe("/");
  });
});

describe("opening an emailed link", () => {
  it("takes an enterprise login to the same page in its workspace", async () => {
    open(LINK);
    signIn(HEAD_OFFICE);
    render(<BusinessShell>page</BusinessShell>);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/sell-more/orders?order=ord_1"));
  });

  it("takes a site admin to the site workspace", async () => {
    open(LINK);
    signIn(SITE_ADMIN);
    render(<BusinessShell>page</BusinessShell>);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/site/sell-more/orders?order=ord_1"));
  });

  it("asks a signed-out reader to sign in and remembers the page", async () => {
    open(LINK);
    render(<BusinessShell>page</BusinessShell>);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(`/?${NEXT}`));
  });

  it("does nothing new on other business pages", async () => {
    open("/business/savers/list?draft=1");
    signIn(HEAD_OFFICE);
    render(<BusinessShell>page</BusinessShell>);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
  });

  it("carries the page from the portal selection to both logins", () => {
    open(`/?${NEXT}`);
    render(<HomePage />);
    fireEvent.click(screen.getByRole("button", { name: /Enterprise sign in/ }));
    expect(router.push).toHaveBeenCalledWith(`/login?portal=enterprise&${NEXT}`);
  });

  it("opens the page once signed in, in the right workspace", async () => {
    open(`/login?portal=enterprise&${NEXT}`);
    signIn(SITE_ADMIN);
    render(<LoginPage />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/site/sell-more/orders?order=ord_1"));
  });

  it("ignores a forged page to return to", async () => {
    open(`/login?portal=enterprise&next=${encodeURIComponent("//evil.test/sell-more")}`);
    signIn(HEAD_OFFICE);
    render(<LoginPage />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/dashboard"));
  });

  // Last: it holds the page back for three seconds.
  it("forgets the page after logging out", () => {
    open(LINK);
    expect(currentSellMorePath()).toBe(LINK);
    leaveSellMore();
    expect(currentSellMorePath()).toBeNull();
  });
});
