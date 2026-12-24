import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/saversFlag", () => ({ SAVERS_ENABLED: false, SAVERS_ADMIN_ONLY: false, SAVERS_MODE: "off", isSaversEnabled: () => false }));

describe("with NEXT_PUBLIC_SAVERS_ENABLED off", () => {
  it("never calls a Savers endpoint", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { getActivation, getAdminOverview, SaversDisabledError } = await import("@/lib/saversApi");
    const { downloadSaversCsv } = await import("@/lib/saversCsv");
    expect(() => getActivation()).toThrow(SaversDisabledError);
    expect(() => getAdminOverview()).toThrow(SaversDisabledError);
    await expect(downloadSaversCsv("/savers/payments/export.csv", "p.csv")).rejects.toBeInstanceOf(SaversDisabledError);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("hides every Saveful Savers menu item by default", async () => {
    const { getBusinessSidebarLinks } = await import("@/config/businessSidebar");
    const { getAdminSidebarLinks, getSiteWorkspaceLinks } = await import("@/config/sidebar");
    const user = { role: "restaurant_single" } as Parameters<typeof getBusinessSidebarLinks>[0];
    const all = [...getBusinessSidebarLinks(user), ...getAdminSidebarLinks(), ...getSiteWorkspaceLinks()];
    expect(all.some((link) => link.label === "Saveful Savers")).toBe(false);
  });
});
