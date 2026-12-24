/** PF4 admin error copy (CONTRACT §I codes first, then status for the 409s §E gives without a code) and input parsing. */
import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api";
import { saversCopy } from "@/lib/savers/copy";
import { ADMIN_COMMON } from "@/components/savers/admin/copy";
import {
  adminErrorMessage,
  bpsToPercentText,
  isReasonValid,
  minorToAmountText,
  parsePercentToBps,
} from "@/components/savers/admin/shared";
import { isAdminSaversTab } from "@/components/savers/admin/tabs";

const err = (status: number, code?: string) =>
  new ApiError(code ?? "x", status, code, code ? { statusCode: status, code, message: code, details: {} } : { statusCode: status });

describe("adminErrorMessage", () => {
  it("maps codes to messages", () => {
    expect(adminErrorMessage(err(400, "SAVERS_REASON_REQUIRED"))).toBe(ADMIN_COMMON.reasonRequired);
    expect(adminErrorMessage(err(400, "SAVERS_REFUND_EXCEEDS_REMAINING"))).toBe(ADMIN_COMMON.refundExceeds);
    expect(adminErrorMessage(err(400, "SAVERS_MARKET_NOT_LIVE"))).toBe(saversCopy.errors.marketNotLive);
  });

  it("falls back on status when there is no code", () => {
    expect(adminErrorMessage(err(409), "already ended")).toBe("already ended");
    expect(adminErrorMessage(err(409))).toBe(ADMIN_COMMON.conflict);
    expect(adminErrorMessage(err(403))).toBe(ADMIN_COMMON.forbidden);
    expect(adminErrorMessage(err(404))).toBe(ADMIN_COMMON.notFound);
    expect(adminErrorMessage(err(400))).toBe(ADMIN_COMMON.invalid);
    expect(adminErrorMessage(err(0))).toBe(saversCopy.offline);
  });
});

describe("parsing", () => {
  it("reason is 3–500 characters after trimming", () => {
    expect(isReasonValid("  ab  ")).toBe(false);
    expect(isReasonValid("abc")).toBe(true);
    expect(isReasonValid("x".repeat(501))).toBe(false);
  });

  it("percent text ↔ bps", () => {
    expect(parsePercentToBps("20")).toBe(2000);
    expect(parsePercentToBps("1.75")).toBe(175);
    expect(parsePercentToBps("100.01")).toBeNull();
    expect(parsePercentToBps("abc")).toBeNull();
    expect(bpsToPercentText(2000)).toBe("20");
    expect(bpsToPercentText(175)).toBe("1.75");
    expect(bpsToPercentText(190)).toBe("1.9");
    expect(bpsToPercentText(null)).toBe("");
    expect(minorToAmountText(30)).toBe("0.30");
  });

  it("knows the seven tabs", () => {
    expect(isAdminSaversTab("commercial-settings")).toBe(true);
    expect(isAdminSaversTab("nope")).toBe(false);
  });
});
