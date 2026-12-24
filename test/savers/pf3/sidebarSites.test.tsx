/** D07 lives at /settings/modules, and the menu shows it as part of Sites. */
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Sidebar, SidebarLink } from "@/components/layout/sidebar";
import { resetNav, setPathname } from "@/test/savers/navMock";

vi.mock("next/navigation", () => import("@/test/savers/navMock"));

const LINKS = [
  { label: "Sites", href: "/sites", icon: null },
  { label: "Settings", href: "/settings", icon: null },
];

function activeLabels() {
  render(
    <Sidebar persistent>
      {LINKS.map((link) => (
        <SidebarLink key={link.href} link={link} navHrefs={LINKS.map((l) => l.href)} />
      ))}
    </Sidebar>,
  );
  return screen
    .getAllByRole("link")
    .filter((link) => link.className.includes("font-saveful-semibold"))
    .map((link) => link.textContent);
}

beforeEach(() => resetNav());

describe("Sidebar on Sites & modules", () => {
  it("highlights Sites on /settings/modules", () => {
    setPathname("/settings/modules");
    expect(activeLabels()).toEqual(["Sites"]);
  });
  it("still highlights Settings on /settings", () => {
    setPathname("/settings");
    expect(activeLabels()).toEqual(["Settings"]);
  });
});
