import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api";
import { can } from "@/lib/sell-more/actions";
import { getSellMoreError, isRefusedWrite, isStale, sellMoreErrorMessage } from "@/lib/sell-more/errors";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { SELL_MORE_ERROR_CODES } from "@/lib/sellMoreTypes";

const apiError = (status: number, code: string, details: Record<string, unknown> = {}) =>
  new ApiError(code, status, undefined, { statusCode: status, code, message: code, details });

describe("Sell More errors", () => {
  it("knows every code of CONTRACT §D and nothing else", () => {
    const contract = readFileSync("docs/savers/sell-more/CONTRACT.md", "utf8");
    const section = contract.slice(contract.indexOf("## D. Error codes"), contract.indexOf("## E."));
    const expected = [...section.matchAll(/`(SELL_MORE_[A-Z_]+)`/g)].map((m) => m[1]);
    expect([...SELL_MORE_ERROR_CODES].sort()).toEqual([...new Set(expected)].sort());
    for (const code of SELL_MORE_ERROR_CODES) expect(sellMoreErrorMessage(apiError(409, code))).not.toBe("");
  });

  it("branches on the code, never the message", () => {
    expect(getSellMoreError(apiError(409, "SELL_MORE_EXPIRED"))).toMatchObject({ kind: "api", code: "SELL_MORE_EXPIRED" });
    expect(getSellMoreError(new ApiError("SELL_MORE_EXPIRED", 500))).toMatchObject({ kind: "unknown", code: null });
  });

  it("tells offline, missing and refused apart", () => {
    expect(sellMoreErrorMessage(new ApiError("x", 0))).toBe(sellMoreCopy.offline);
    expect(sellMoreErrorMessage(new ApiError("x", 404))).toBe(sellMoreCopy.notFound);
    expect(isRefusedWrite(apiError(403, "SELL_MORE_VIEW_ONLY"))).toBe(true);
    expect(isRefusedWrite(apiError(403, "SELL_MORE_CARD_REQUIRED"))).toBe(false);
    expect(isStale(apiError(409, "SELL_MORE_VERSION_CONFLICT"))).toBe(true);
    expect(isStale(apiError(409, "SELL_MORE_OPEN_LIMIT"))).toBe(false);
  });

  it("uses the server's numbers when it sends them", () => {
    expect(sellMoreErrorMessage(apiError(400, "SELL_MORE_BELOW_MINIMUM", { minimumOrderMinor: 25000, currency: "AUD" }))).toBe(
      "The minimum order is $250.",
    );
    expect(sellMoreErrorMessage(apiError(429, "SELL_MORE_RATE_LIMITED", { retryAfterSeconds: 90 }))).toContain("2 minutes");
    expect(sellMoreErrorMessage(apiError(409, "SELL_MORE_PRICE_CHANGED", { units: 480, lot: "1 pallet" }))).toContain("whole lot is now 1 pallet");
  });
});

describe("actions[]", () => {
  it("shows a button only when the server lists the action", () => {
    expect(can({ actions: ["ACCEPT", "counter"] }, "ACCEPT")).toBe(true);
    expect(can({ actions: ["ACCEPT", "counter"] }, "COUNTER")).toBe(true);
    expect(can({ actions: ["ACCEPT"] }, "DECLINE")).toBe(false);
    expect(can({ actions: [] }, "ACCEPT")).toBe(false);
    expect(can({}, "ACCEPT")).toBe(false);
    expect(can(null, "ACCEPT")).toBe(false);
  });
});
