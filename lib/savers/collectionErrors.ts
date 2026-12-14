/** B13/B14: every code / order-state error → its own message (BA5 task 4, CONTRACT B.5, C.4 state errors). */
import { saversCopy } from "@/lib/savers/copy";
import { getSaversError } from "@/lib/savers/errors";
import { formatInZone } from "@/lib/saversFormat";

export function collectionErrorMessage(error: unknown, timeZone: string | null): string {
  const e = getSaversError(error);
  const c = saversCopy.collections;
  switch (e.code) {
    case "SAVERS_CODE_INVALID":
      return c.codeInvalid;
    case "SAVERS_CODE_WRONG_SITE":
      return c.codeWrongSite;
    case "SAVERS_CODE_LOCKED": {
      const until = typeof e.details.lockedUntil === "string" ? e.details.lockedUntil : null;
      return until && timeZone ? c.codeLocked(formatInZone(until, timeZone, "time")) : c.codeLockedLater;
    }
    case "SAVERS_ALREADY_COLLECTED":
      return c.alreadyCollected;
    case "SAVERS_ORDER_CANCELLED":
      return c.orderCancelled;
    case "SAVERS_ORDER_REFUNDED":
      return c.orderRefunded;
    case "SAVERS_NO_SHOW_FINAL":
      return c.noShowFinal;
    case "SAVERS_NOT_IN_WINDOW":
      return c.notInWindow;
    case "SAVERS_FORBIDDEN_SITE":
      return saversCopy.notFound;
    default:
      return e.kind === "network" ? saversCopy.offline : saversCopy.genericError;
  }
}
