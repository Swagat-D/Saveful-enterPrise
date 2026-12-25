/**
 * PM0: the shared dashboard parts keep today's Savers look by default and turn purple only when asked. The class names
 * under "today's look" are the ones the parts had before Sell More (commit 9d185c7).
 */
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NavBadge } from "@/components/layout/sidebar";
import { ColumnChart, DashSection, DashTabs } from "@/components/savers/dashboard/kit";
import { CsvButton, KpiCard } from "@/components/savers/dashboard/shared";
import { palette, saversPalette, sellMorePalette } from "@/lib/ui/palette";

const tabs = [
  { key: "a", label: "Overview" },
  { key: "b", label: "Sites" },
];
const columns = [
  { key: "1", label: "1 Dec", text: "$10", value: 10 },
  { key: "2", label: "8 Dec", text: "$20", value: 20 },
];
const bars = (container: HTMLElement) => [...container.querySelectorAll("li > span[aria-hidden]")].map((bar) => bar.className);

describe("today's look (default)", () => {
  it("DashTabs", () => {
    render(<DashTabs label="Tabs" tabs={tabs} value="a" onChange={() => undefined} />);
    expect(screen.getByRole("tab", { name: "Overview" })).toHaveClass("border-savers-blue", "bg-savers-blue", "text-white");
    expect(screen.getByRole("tab", { name: "Sites" })).toHaveClass("bg-white", "hover:bg-[#FAF9F6]");
  });

  it("DashSection", () => {
    const { container } = render(<DashSection title="Sales">x</DashSection>);
    expect(container.querySelector("h2 > span")).toHaveClass("h-3.5", "w-[3px]", "bg-savers-blue");
    const green = render(<DashSection title="Donated" marker="green">x</DashSection>);
    expect(green.container.querySelector("h2 > span")).toHaveClass("bg-saveful-green");
  });

  it("ColumnChart", () => {
    const { container } = render(<ColumnChart label="Sales" columns={columns} height={138} barHeight={100} highlight="last" />);
    expect(bars(container)).toEqual([
      "block w-full rounded-[6px_6px_2px_2px] bg-savers-ribbon",
      "block w-full rounded-[6px_6px_2px_2px] bg-savers-blue",
    ]);
  });

  it("KpiCard", () => {
    const { container } = render(<KpiCard label="Sales" value="$1" icon="tag" />);
    expect(container.querySelector("svg")?.parentElement).toHaveClass("bg-[#E6F2FF]", "text-savers-blue");
  });

  it("CsvButton", () => {
    render(<CsvButton path="/x.csv" fallbackName="x.csv" label="Download" variant="link" />);
    expect(screen.getByRole("button", { name: "Download" })).toHaveClass("text-saveful-green");
  });

  it("NavBadge", () => {
    render(<NavBadge label="NEW" />);
    expect(screen.getByTestId("nav-badge")).toHaveClass(
      "ml-auto shrink-0 rounded-[6px] bg-[#007EFF] px-[7px] py-0.5 font-saveful-semibold text-[10.5px] leading-[normal] text-white",
    );
  });
});

describe("Sell More tone", () => {
  it("turns every part purple", () => {
    render(<DashTabs label="Tabs" tabs={tabs} value="a" onChange={() => undefined} tone="sellMore" />);
    expect(screen.getByRole("tab", { name: "Overview" })).toHaveClass("bg-sell-more");
    const section = render(<DashSection title="Sales" marker="purple">x</DashSection>);
    expect(section.container.querySelector("h2 > span")).toHaveClass("bg-sell-more");
    const chart = render(
      <ColumnChart label="Sales" columns={columns} height={138} barHeight={100} highlight="last" tone="sellMore" />,
    );
    expect(bars(chart.container)[0]).toContain("bg-sell-more-light");
    expect(bars(chart.container)[1]).toMatch(/bg-sell-more$/);
    const kpi = render(<KpiCard label="Sales" value="$1" icon="box" tone="purple" />);
    expect(kpi.container.querySelector("svg")?.parentElement).toHaveClass("bg-sell-more-tint", "text-sell-more");
    render(<NavBadge label="NEW" tone="sellMore" />);
    expect(screen.getByTestId("nav-badge")).toHaveClass("bg-sell-more");
  });

  it("the palettes stay separate", () => {
    expect(sellMorePalette).toEqual({ vibrant: "#7E42FF", light: "#AB84FF", border: "#D9C8FF", tint: "#F1EAFF" });
    expect(saversPalette.blue).toBe("#0060C7");
    expect(palette.eggplant).toBe("#4B2176");
  });
});
