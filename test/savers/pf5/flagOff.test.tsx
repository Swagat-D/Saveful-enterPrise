/** PF5 with NEXT_PUBLIC_SAVERS_ENABLED off: no Plan & modules tab, no billing-code field. */
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/saversFlag", () => ({ SAVERS_ENABLED: false, SAVERS_ADMIN_ONLY: false, SAVERS_MODE: "off", isSaversEnabled: () => false }));
vi.mock("next/navigation", () => import("@/test/savers/navMock"));

describe("D06 with the Savers flag off", () => {
  it("hides the Plan & modules tab and ignores ?tab=modules", async () => {
    const { ORG_DETAIL_TABS, parseOrgDetailTab } = await import("@/lib/admin");
    expect(ORG_DETAIL_TABS.map((tab) => tab.label)).not.toContain("Plan & modules");
    expect(parseOrgDetailTab("modules")).toBe("overview");
  });

  it("renders no billing-code field and calls nothing", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { AdminSiteBillingCode } = await import("@/components/savers/AdminSiteBillingCode");
    const { container } = render(<AdminSiteBillingCode siteId={1} organisationId="2" siteName="A" />);
    await new Promise((r) => setTimeout(r, 10));
    expect(container).toBeEmptyDOMElement();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
