/** PF4 tab row: the seven SPEC §13 tabs in D05 order; choosing one navigates to /admin/savers/<tab>. */
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminSaversTabs } from "@/components/savers/admin/AdminSaversScreen";
import { resetNav, router } from "@/test/savers/navMock";

vi.mock("next/navigation", () => import("@/test/savers/navMock"));

beforeEach(() => resetNav());

describe("Admin Savers tabs", () => {
  it("lists the tabs and navigates", () => {
    render(<AdminSaversTabs tab="marketplace" />);
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Marketplace",
      "Businesses",
      "Listings",
      "Orders",
      "Refunds & issues",
      "Commercial settings",
      "Market settings",
    ]);
    expect(screen.getByRole("tab", { name: "Marketplace" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("tab", { name: "Commercial settings" }));
    expect(router.push).toHaveBeenCalledWith("/admin/savers/commercial-settings");
  });
});
