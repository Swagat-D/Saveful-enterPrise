/**
 * Saveful Savers error handling for the portal (CONTRACT §A errors, §I codes). Always branch on `code`, never on
 * `message`. Mirrors the Saveful-Business app's `services/savers/errors.ts`, reading `ApiError` instead of axios.
 */
import { ApiError } from "@/lib/api";
import { saversCopy } from "@/lib/savers/copy";
import { SaversDisabledError } from "@/lib/saversApi";
import { percent } from "@/lib/saversFormat";
import { SAVERS_ERROR_CODES, type SaversErrorCode } from "@/lib/saversTypes";

export type SaversErrorKind =
  /** A §I code came back. */
  | "api"
  /** 404 without a §I code: Savers is off on the server, or not for this organisation. */
  | "unavailable"
  /** No response (offline, DNS, timeout). */
  | "network"
  /** The portal flag is off; no request was sent. */
  | "disabled"
  /** Anything else (validation 400 without a code, 5xx, programming error). */
  | "unknown";

export type SaversError = {
  kind: SaversErrorKind;
  /** The §I code, or null when the server sent none. */
  code: SaversErrorCode | null;
  /** HTTP status, or null without a response. */
  status: number | null;
  /** Server message, for logs only: never branch on it. */
  message: string;
  details: Record<string, unknown>;
};

const KNOWN_CODES = new Set<string>(SAVERS_ERROR_CODES);

export function isSaversErrorCode(value: unknown): value is SaversErrorCode {
  return typeof value === "string" && KNOWN_CODES.has(value);
}

/** Normalises anything thrown by a Savers call to `{ kind, code, status, message, details }`. */
export function getSaversError(error: unknown): SaversError {
  if (error instanceof SaversDisabledError) {
    return { kind: "disabled", code: null, status: null, message: error.message, details: {} };
  }
  if (error instanceof ApiError) {
    if (error.status === 0) {
      return { kind: "network", code: null, status: null, message: error.message, details: {} };
    }
    const body = error.details ?? {};
    const code = isSaversErrorCode(body.code) ? body.code : null;
    const inner = body.details;
    const details = inner && typeof inner === "object" && !Array.isArray(inner) ? (inner as Record<string, unknown>) : {};
    if (code) return { kind: "api", code, status: error.status, message: error.message, details };
    if (error.status === 404) return { kind: "unavailable", code: null, status: 404, message: error.message, details };
    return { kind: "unknown", code: null, status: error.status, message: error.message, details };
  }
  const message = error instanceof Error ? error.message : String(error);
  return { kind: "unknown", code: null, status: null, message, details: {} };
}

/** True when Savers is not available to this user (server flag off, or not a Savers organisation). */
export function isSaversUnavailable(error: unknown): boolean {
  const kind = getSaversError(error).kind;
  return kind === "unavailable" || kind === "disabled";
}

function numberDetail(details: Record<string, unknown> | undefined, key: string): number | null {
  const value = details?.[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * User-facing copy for a §I code. Codes without approved copy fall back to the generic message; screens that own a
 * code (field errors, banners) show their own copy instead.
 */
export function saversErrorCopy(code: SaversErrorCode | null, details?: Record<string, unknown>): string {
  switch (code) {
    case "SAVERS_MARKET_NOT_LIVE":
      return saversCopy.errors.marketNotLive;
    case "SAVERS_MODULE_OFF":
      return saversCopy.errors.moduleOff;
    case "SAVERS_FORBIDDEN_SITE":
      return saversCopy.notFound;
    case "SAVERS_VERSION_CONFLICT":
      return saversCopy.errors.versionConflict;
    case "SAVERS_REMAINING_NOT_ELIGIBLE":
      return saversCopy.errors.remainingNotEligible;
    case "SAVERS_INSUFFICIENT_STOCK": {
      const available = numberDetail(details, "available");
      return available === null ? saversCopy.genericError : saversCopy.errors.insufficientStock(available);
    }
    case "SAVERS_QTY_BELOW_COMMITTED": {
      const minimum = numberDetail(details, "minimum");
      return minimum === null ? saversCopy.genericError : saversCopy.errors.qtyBelowCommitted(minimum);
    }
    case "SAVERS_DISCOUNT_TOO_LOW": {
      const bps = numberDetail(details, "minDiscountBps");
      return bps === null ? saversCopy.genericError : saversCopy.errors.discountTooLow(percent(bps / 100));
    }
    default:
      return saversCopy.genericError;
  }
}

/** Copy for anything thrown by a Savers call (network and not-found included). */
export function saversErrorMessage(error: unknown): string {
  const e = getSaversError(error);
  if (e.kind === "network") return saversCopy.offline;
  if (e.kind === "unavailable") return saversCopy.notFound;
  return saversErrorCopy(e.code, e.details);
}

/** The server refused a write for this user: view-only Enterprise Admin, or a role that may not change it (plain 403). */
export function isWriteRefused(error: unknown): boolean {
  const e = getSaversError(error);
  return e.status === 403 && (e.code === "SAVERS_VIEW_ONLY" || e.code === null);
}
