import { describe, expect, it } from "vitest";
import {
  formatInZone,
  formatLocalDate,
  formatMoney,
  formatWindow,
  localDateInZone,
  percent,
  zonedTimeToUtc,
} from "@/lib/saversFormat";

const MEL = "Australia/Melbourne";

describe("formatMoney (display only, minor units from the API)", () => {
  it("formats AUD minor units", () => {
    expect(formatMoney(450, "AUD")).toBe("$4.50");
    expect(formatMoney(88200, "AUD")).toBe("$882.00");
    expect(formatMoney(0, "aud")).toBe("$0.00");
    expect(formatMoney(-1200, "AUD")).toBe("-$12.00");
  });

  it("respects zero-decimal currencies", () => {
    expect(formatMoney(500, "JPY")).toMatch(/500/);
  });

  it("formats API percentages", () => {
    expect(percent(93)).toBe("93%");
    expect(percent(12.5)).toBe("12.5%");
  });
});

describe("formatInZone (site timezone)", () => {
  const iso = "2026-11-30T05:07:00Z"; // 4:07 pm in Melbourne (AEDT, +11)

  it("uses the design patterns", () => {
    expect(formatInZone(iso, MEL, "time")).toBe("4:07 pm");
    expect(formatInZone(iso, MEL, "date")).toBe("30 Nov");
    expect(formatInZone(iso, MEL, "dateYear")).toBe("30 Nov 2026");
    expect(formatInZone(iso, MEL, "monthYear")).toBe("Nov 2026");
    expect(formatInZone(iso, MEL, "dateTime")).toBe("30 Nov 4:07 pm");
    expect(formatInZone(iso, MEL, "weekday")).toBe("Mon");
    expect(formatInZone(iso, MEL, "isoDate")).toBe("2026-11-30");
  });

  it("gives the site's local date, not UTC", () => {
    expect(localDateInZone(new Date("2026-11-30T14:30:00Z"), MEL)).toBe("2026-12-01");
    expect(formatInZone("2026-11-30T14:30:00Z", "Australia/Perth", "isoDate")).toBe("2026-11-30");
  });

  it("converts site-local times to UTC across DST", () => {
    // AEST (+10) before 4 Oct 2026, AEDT (+11) after.
    expect(zonedTimeToUtc("2026-07-01", "16:00", MEL).toISOString()).toBe("2026-07-01T06:00:00.000Z");
    expect(zonedTimeToUtc("2026-12-01", "16:00", MEL).toISOString()).toBe("2026-12-01T05:00:00.000Z");
  });

  it("formats windows and local dates", () => {
    const now = new Date("2026-11-30T01:00:00Z");
    expect(formatWindow("2026-11-30T05:00:00Z", "2026-11-30T08:00:00Z", MEL, { now })).toBe("Today 4:00 to 7:00 pm");
    expect(formatLocalDate("2027-01-01")).toBe("1 Jan 2027");
    expect(formatLocalDate("2027-01-01", false)).toBe("1 Jan");
  });
});
