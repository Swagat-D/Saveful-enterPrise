/**
 * Request helpers shared by the Savers and Sell More API clients (`lib/saversApi.ts`, `lib/sellMoreApi.ts`). Each
 * client passes its own switch, so nothing is called while that feature is off. All requests go through `apiFetch`
 * (bearer token, 401 handling).
 */
import { ApiError, apiFetch } from "@/lib/api";

/** The error `code` of a failed request (the body's `code`), or null. Branch on this, never on the message. */
export function marketplaceErrorCode(err: unknown): string | null {
  if (!(err instanceof ApiError)) return null;
  const code = err.details?.code;
  if (typeof code === "string") return code;
  return err.code ?? null;
}

/** The nested `details` object of an error body (e.g. `{ reason }`), or null. */
export function marketplaceErrorDetails(err: unknown): Record<string, unknown> | null {
  if (!(err instanceof ApiError)) return null;
  const inner = err.details?.details;
  return inner && typeof inner === "object" && !Array.isArray(inner) ? (inner as Record<string, unknown>) : null;
}

/** A new Idempotency-Key (uuid v4). Create one per user action; reuse it when retrying that action. */
export function createIdempotencyKey(): string {
  return crypto.randomUUID();
}

type QueryValue = string | number | boolean | undefined | null;

/** `?a=1&b=x` from an object, dropping undefined, null and empty values. Lists become `name[]=a&name[]=b`. */
export function toQueryString(query?: object): string {
  if (!query) return "";
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query as Record<string, QueryValue | readonly QueryValue[]>)) {
    if (Array.isArray(value)) {
      for (const item of value as readonly QueryValue[]) {
        if (item !== undefined && item !== null && item !== "") params.append(`${key}[]`, String(item));
      }
      continue;
    }
    if (value === undefined || value === null || value === "") continue;
    params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}

export function keyHeader(idempotencyKey?: string): HeadersInit | undefined {
  return idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined;
}

export type MarketplaceHttp = {
  assertEnabled: () => void;
  get: <T>(path: string, query?: object) => Promise<T>;
  post: <T>(path: string, body?: unknown, idempotencyKey?: string) => Promise<T>;
  put: <T>(path: string, body: unknown) => Promise<T>;
  patch: <T>(path: string, body: unknown) => Promise<T>;
  del: (path: string) => Promise<void>;
};

/** `allowed` is the feature's switch; `disabled` makes the error thrown before any request while it is off. */
export function createMarketplaceHttp(allowed: () => boolean, disabled: () => Error): MarketplaceHttp {
  const assertEnabled = () => {
    if (!allowed()) throw disabled();
  };
  return {
    assertEnabled,
    get<T>(path: string, query?: object) {
      assertEnabled();
      return apiFetch<T>(`${path}${toQueryString(query)}`, { auth: true, cache: "no-store" });
    },
    post<T>(path: string, body?: unknown, idempotencyKey?: string) {
      assertEnabled();
      return apiFetch<T>(path, {
        method: "POST",
        auth: true,
        body: JSON.stringify(body ?? {}),
        headers: keyHeader(idempotencyKey),
      });
    },
    put<T>(path: string, body: unknown) {
      assertEnabled();
      return apiFetch<T>(path, { method: "PUT", auth: true, body: JSON.stringify(body) });
    },
    patch<T>(path: string, body: unknown) {
      assertEnabled();
      return apiFetch<T>(path, { method: "PATCH", auth: true, body: JSON.stringify(body) });
    },
    async del(path: string) {
      assertEnabled();
      await apiFetch<unknown>(path, { method: "DELETE", auth: true });
    },
  };
}
