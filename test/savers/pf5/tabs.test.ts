/** PF5: with the Savers flag on, the organisation detail has the Plan & modules tab (after Users, as in D06). */
import { describe, expect, it } from "vitest";
import { ORG_DETAIL_TABS, parseOrgDetailTab } from "@/lib/admin";

describe("ORG_DETAIL_TABS", () => {
  it("includes Plan & modules after Users", () => {
    const ids = ORG_DETAIL_TABS.map((tab) => tab.id);
    expect(ORG_DETAIL_TABS.find((tab) => tab.id === "modules")?.label).toBe("Plan & modules");
    expect(ids.indexOf("modules")).toBe(ids.indexOf("users") + 1);
    expect(parseOrgDetailTab("modules")).toBe("modules");
  });
});
