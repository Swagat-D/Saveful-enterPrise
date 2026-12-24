/** PF3 with NEXT_PUBLIC_SAVERS_ENABLED off: no modules page. */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/saversFlag", () => ({ SAVERS_ENABLED: false, SAVERS_ADMIN_ONLY: false, SAVERS_MODE: "off", isSaversEnabled: () => false }));
vi.mock("next/navigation", () => import("@/test/savers/navMock"));

describe("D07 with the Savers flag off", () => {
  it("/settings/modules is a 404", async () => {
    const { default: SitesModulesPage } = await import("@/app/settings/modules/page");
    expect(() => SitesModulesPage()).toThrow("notFound");
  });
});
