/**
 * Sell More error handling (CONTRACT §A, §D). Always branch on `code`, never on `message`. Same shape as
 * `lib/savers/errors.ts`.
 */
import { ApiError } from "@/lib/api";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { SellMoreDisabledError } from "@/lib/sellMoreApi";
import { formatMoneyShort } from "@/lib/saversFormat";
import { SELL_MORE_ERROR_CODES, type SellMoreErrorCode } from "@/lib/sellMoreTypes";

export type SellMoreErrorKind =
  /** A §D code came back. */
  | "api"
  /** 404 without a §D code: Sell More is off on the server, or not for this organisation. */
  | "unavailable"
  /** No response (offline, DNS, timeout): the action may or may not have arrived, so a retry reuses its key. */
  | "network"
  /** The portal switch is off; no request was sent. */
  | "disabled"
  | "unknown";

export type SellMoreError = {
  kind: SellMoreErrorKind;
  code: SellMoreErrorCode | null;
  status: number | null;
  /** Server message, for logs only. */
  message: string;
  details: Record<string, unknown>;
};

const KNOWN_CODES = new Set<string>(SELL_MORE_ERROR_CODES);

function isKnownCode(value: unknown): value is SellMoreErrorCode {
  return typeof value === "string" && KNOWN_CODES.has(value);
}

function isSellMoreError(value: unknown): value is SellMoreError {
  return typeof value === "object" && value !== null && !(value instanceof Error) && "kind" in value && "details" in value;
}

/** Reads anything thrown by a Sell More call. An error that was already read is returned as it is. */
export function getSellMoreError(error: unknown): SellMoreError {
  if (isSellMoreError(error)) return error;
  if (error instanceof SellMoreDisabledError) {
    return { kind: "disabled", code: null, status: null, message: error.message, details: {} };
  }
  if (error instanceof ApiError) {
    if (error.status === 0) return { kind: "network", code: null, status: null, message: error.message, details: {} };
    const body = error.details ?? {};
    const inner = body.details;
    const details = inner && typeof inner === "object" && !Array.isArray(inner) ? (inner as Record<string, unknown>) : {};
    const code = isKnownCode(body.code) ? body.code : null;
    const kind = code ? "api" : error.status === 404 ? "unavailable" : "unknown";
    return { kind, code, status: error.status, message: error.message, details };
  }
  return { kind: "unknown", code: null, status: null, message: error instanceof Error ? error.message : String(error), details: {} };
}

export function sellMoreErrorIs(error: unknown, ...codes: SellMoreErrorCode[]): boolean {
  const { code } = getSellMoreError(error);
  return code !== null && codes.includes(code);
}

export function numberDetail(details: Record<string, unknown>, key: string): number | null {
  const value = details[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Text for a §D code. Codes that need numbers use the server's `details` when they are there. */
export function sellMoreErrorCopy(code: SellMoreErrorCode | null, details: Record<string, unknown> = {}): string {
  const copy = sellMoreCopy.errors;
  switch (code) {
    case null:
      return sellMoreCopy.genericError;
    case "SELL_MORE_BELOW_MINIMUM": {
      const minimum = numberDetail(details, "minimumOrderMinor");
      const currency = typeof details.currency === "string" ? details.currency : null;
      return minimum !== null && currency ? copy.belowMinimumOf(formatMoneyShort(minimum, currency)) : copy.SELL_MORE_BELOW_MINIMUM;
    }
    case "SELL_MORE_PRICE_CHANGED":
      return typeof details.lot === "string" ? copy.lotChanged(details.lot) : copy.SELL_MORE_PRICE_CHANGED;
    case "SELL_MORE_RATE_LIMITED": {
      const seconds = numberDetail(details, "retryAfterSeconds");
      return seconds === null ? copy.SELL_MORE_RATE_LIMITED : copy.rateLimitedFor(seconds);
    }
    default:
      return copy[code];
  }
}

/** Text for anything thrown by a Sell More call. */
export function sellMoreErrorMessage(error: unknown): string {
  const e = getSellMoreError(error);
  if (e.kind === "network") return sellMoreCopy.offline;
  if (e.kind === "unavailable" || e.kind === "disabled") return sellMoreCopy.notFound;
  if (!e.code && e.status === 403) return sellMoreCopy.errors.SELL_MORE_NO_PERMISSION;
  return sellMoreErrorCopy(e.code, e.details);
}

export const sellMoreExportError = (error: unknown): string => {
  const e = getSellMoreError(error);
  return e.kind === "network" || e.kind === "unknown" ? sellMoreCopy.exportFailed : sellMoreErrorMessage(error);
};

/** The server refused a write because of this user's role: turn the page read-only and say why. */
export function isRefusedWrite(error: unknown): boolean {
  const e = getSellMoreError(error);
  return e.status === 403 && (e.code === "SELL_MORE_VIEW_ONLY" || e.code === "SELL_MORE_NO_PERMISSION" || e.code === null);
}

/**
 * The record changed or its stage passed while it was on screen: reload it and show the message, so the user always
 * sees the latest state next to the reason.
 */
export function isStale(error: unknown): boolean {
  return sellMoreErrorIs(
    error,
    "SELL_MORE_VERSION_CONFLICT",
    "SELL_MORE_WRONG_STATUS",
    "SELL_MORE_NOT_YOUR_TURN",
    "SELL_MORE_NO_ROUNDS_LEFT",
    "SELL_MORE_EXPIRED",
    "SELL_MORE_NOT_AVAILABLE",
    "SELL_MORE_INSUFFICIENT_STOCK",
    "SELL_MORE_PRICE_CHANGED",
    "SELL_MORE_LEFTOVER_NOT_READY",
    "SELL_MORE_LOT_IN_USE",
  );
}
