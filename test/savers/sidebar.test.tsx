import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { getBusinessSidebarLinks } from "@/config/businessSidebar";
import { getAdminSidebarLinks, getEnterpriseSidebarLinks, getSiteWorkspaceLinks } from "@/config/sidebar";
import { Sidebar, SidebarLink } from "@/components/layout/sidebar";
import type { SessionUser } from "@/lib/auth";
import type { BusinessUser } from "@/lib/businessTypes";
import { isSaversEnabled } from "@/lib/saversFlag";
import type { SidebarLink as SidebarLinkType } from "@/types/sidebar";

vi.mock("next/navigation", () => ({ usePathname: () => "/business/home" }));

const business = (role: BusinessUser["role"]) =>
  ({
    id: "1",
    email: "owner@example.test",
    name: "Owner",
    firstName: "Owner",
    lastName: "Test",
    organization: "Test Co",
    organisationId: 1,
    orgType: role === "farm_business" ? "FARMER_PRODUCER" : "BUSINESS_SINGLE",
    orgRole: "SUPER_ADMIN",
    role,
  }) as BusinessUser;

const enterprise = (enterpriseRole: SessionUser["enterpriseRole"]): SessionUser => ({
  id: "1",
  email: "admin@example.test",
  name: "Admin",
  organization: "Test Co",
  role: "restaurant_multi",
  portal: "enterprise",
  enterpriseRole,
  isHeadAdmin: enterpriseRole === "enterprise_super_admin",
});

const savers = (links: SidebarLinkType[]) => links.filter((link) => link.label === "Saveful Savers");
const labels = (links: SidebarLinkType[]) => links.map((link) => link.label);

describe("Savers flag", () => {
  it('is on only for "1" or "true"', () => {
    expect(isSaversEnabled("1")).toBe(true);
    expect(isSaversEnabled("true")).toBe(true);
    expect(isSaversEnabled(" TRUE ")).toBe(true);
    expect(isSaversEnabled("0")).toBe(false);
    expect(isSaversEnabled("")).toBe(false);
    expect(isSaversEnabled(undefined)).toBe(false);
  });
});

describe("Saveful Savers menu item", () => {
  it("business: after Listings with NEW, only with the flag on, never for farms", () => {
    const on = getBusinessSidebarLinks(business("restaurant_single"), true);
    expect(labels(on).slice(0, 3)).toEqual(["Home", "Listings", "Saveful Savers"]);
    expect(savers(on)[0]).toMatchObject({ href: "/business/savers", badge: "NEW" });

    expect(savers(getBusinessSidebarLinks(business("restaurant_single"), false))).toHaveLength(0);
    expect(savers(getBusinessSidebarLinks(business("farm_business"), true))).toHaveLength(0);
    expect(savers(getBusinessSidebarLinks(null, true))).toHaveLength(0);
  });

  it("enterprise: just above Insights & Reports, only with the flag on", () => {
    const on = getEnterpriseSidebarLinks(enterprise("enterprise_super_admin"), true);
    const at = labels(on).indexOf("Saveful Savers");
    expect(at).toBeGreaterThan(-1);
    expect(labels(on)[at + 1]).toBe("Insights & Reports");
    expect(savers(on)[0]).toMatchObject({ href: "/savers", badge: "NEW" });

    expect(savers(getEnterpriseSidebarLinks(enterprise("enterprise_super_admin"), false))).toHaveLength(0);
  });

  it("site workspace: after Listings, only with the flag on (also for an enterprise site admin)", () => {
    const on = getSiteWorkspaceLinks(true);
    expect(labels(on).slice(0, 3)).toEqual(["Home", "Listings", "Saveful Savers"]);
    expect(savers(on)[0]).toMatchObject({ href: "/site/savers", badge: "NEW" });
    expect(savers(getSiteWorkspaceLinks(false))).toHaveLength(0);

    const siteAdmin = getEnterpriseSidebarLinks(enterprise("site_admin"), true);
    expect(savers(siteAdmin)[0]).toMatchObject({ href: "/site/savers" });
  });

  it("admin: first in the Marketplaces group, only with the flag on", () => {
    const on = getAdminSidebarLinks(true);
    const at = labels(on).indexOf("Saveful Savers");
    expect(on[at].group).toBe("Marketplaces");
    expect(on[at - 1].group).toBe("Food");
    expect(savers(on)[0]).toMatchObject({ href: "/admin/savers", badge: "NEW" });
    expect(savers(getAdminSidebarLinks(false))).toHaveLength(0);
    expect(getAdminSidebarLinks(false)).toHaveLength(on.length - 1);
  });
});

describe("Sell More menu item (PM0)", () => {
  const sellMore = (links: SidebarLinkType[]) => links.filter((link) => link.label === "Sell More");
  const after = (links: SidebarLinkType[], label: string) => labels(links)[labels(links).indexOf(label) + 1];

  it("business: directly under Saveful Savers, also for growers", () => {
    const on = getBusinessSidebarLinks(business("restaurant_single"), true, true);
    expect(after(on, "Saveful Savers")).toBe("Sell More");
    expect(sellMore(on)[0]).toMatchObject({ href: "/business/sell-more", badge: "NEW", badgeTone: "sellMore" });
    expect(sellMore(getBusinessSidebarLinks(business("farm_business"), true, true))).toHaveLength(1);
    expect(sellMore(getBusinessSidebarLinks(business("restaurant_single"), true, false))).toHaveLength(0);
  });

  it("site, enterprise and admin: directly under Saveful Savers", () => {
    const menus: [SidebarLinkType[], string][] = [
      [getSiteWorkspaceLinks(true, true), "/site/sell-more"],
      [getEnterpriseSidebarLinks(enterprise("enterprise_super_admin"), true, true), "/sell-more"],
      [getEnterpriseSidebarLinks(enterprise("site_admin"), true, true), "/site/sell-more"],
      [getAdminSidebarLinks(true, true), "/admin/sell-more"],
    ];
    for (const [links, href] of menus) {
      expect(after(links, "Saveful Savers")).toBe("Sell More");
      expect(sellMore(links)[0]).toMatchObject({ href, badge: "NEW" });
    }
  });

  it("has its own switch: shown without Savers, hidden by default", () => {
    expect(sellMore(getAdminSidebarLinks(false, true))).toHaveLength(1);
    expect(savers(getAdminSidebarLinks(false, true))).toHaveLength(0);
    for (const links of [
      getBusinessSidebarLinks(business("restaurant_single")),
      getSiteWorkspaceLinks(),
      getEnterpriseSidebarLinks(enterprise("enterprise_super_admin")),
      getAdminSidebarLinks(),
    ]) {
      expect(sellMore(links)).toHaveLength(0);
    }
  });
});

describe("Sidebar NEW badge", () => {
  const renderLinks = (links: SidebarLinkType[]) =>
    render(
      <Sidebar persistent>
        {links.map((link) => (
          <SidebarLink key={link.href} link={link} />
        ))}
      </Sidebar>,
    );

  it("renders the badge with the flag on", () => {
    renderLinks(getBusinessSidebarLinks(business("restaurant_single"), true));
    const item = screen.getByRole("link", { name: /Saveful Savers/ });
    expect(item).toHaveAttribute("href", "/business/savers");
    expect(screen.getAllByTestId("nav-badge")).toHaveLength(1);
    expect(screen.getByTestId("nav-badge")).toHaveTextContent("NEW");
  });

  it("renders no Savers item and no badge with the flag off", () => {
    renderLinks(getBusinessSidebarLinks(business("restaurant_single"), false));
    expect(screen.queryByRole("link", { name: /Saveful Savers/ })).toBeNull();
    expect(screen.queryByTestId("nav-badge")).toBeNull();
  });
});
