/**
 * A small axios-shaped client over fetch for the Saveful for Business API.
 * The Consolidated Collections and Make Food Count services were written against
 * axios in the mobile app; this keeps their request/response handling identical:
 * - `get(path, { params })` puts params on the query string;
 * - resolves `{ data, status }` where `data` is the raw JSON body (not unwrapped);
 * - rejects with an Error carrying `response: { status, data }` like an AxiosError.
 */
import { API_BASE_URL } from "@/lib/api";
import { notifyBusinessUnauthorized } from "@/lib/businessApi";
import { readAccessToken } from "@/lib/portalSession";

export type RequestConfig = {
  params?: Record<string, unknown>;
  headers?: Record<string, string>;
  /** Don't sign the person out on a 401 (a probe, like /consolidated/me). */
  skipUnauthorizedHandler?: boolean;
  /** The app's billing interceptor flag; the web shows plan prompts on the page instead. */
  skipBillingHandler?: boolean;
  signal?: AbortSignal;
};

export type ClientResponse<T = unknown> = { data: T; status: number };

export type ClientError = Error & {
  response?: { status: number; data: unknown };
  isNetworkError?: boolean;
};

function queryString(params?: Record<string, unknown>) {
  if (!params) return "";
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    if (Array.isArray(value)) {
      value.forEach((item) => {
        if (item !== undefined && item !== null && item !== "") search.append(key, String(item));
      });
      continue;
    }
    search.append(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

function messageFrom(body: unknown, status: number) {
  if (body && typeof body === "object") {
    const message = (body as { message?: unknown }).message;
    if (Array.isArray(message)) {
      const joined = message.filter((item) => typeof item === "string").join(". ");
      if (joined) return joined;
    }
    if (typeof message === "string" && message.trim()) return message;
  }
  return `Request failed with status code ${status}`;
}

async function request<T>(method: string, path: string, body?: unknown, config: RequestConfig = {}): Promise<ClientResponse<T>> {
  const headers = new Headers(config.headers);
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  if (body !== undefined && !isForm && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const token = readAccessToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const url = `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}${queryString(config.params)}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      cache: "no-store",
      signal: config.signal,
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
    });
  } catch (cause) {
    const error = new Error("Unable to reach Saveful. Check your connection and try again.") as ClientError;
    error.isNetworkError = true;
    error.cause = cause;
    throw error;
  }

  const text = await response.text().catch(() => "");
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!response.ok) {
    if (response.status === 401 && !config.skipUnauthorizedHandler) notifyBusinessUnauthorized();
    const error = new Error(messageFrom(data, response.status)) as ClientError;
    error.response = { status: response.status, data };
    throw error;
  }
  return { data: data as T, status: response.status };
}

const api = {
  get: <T = unknown>(path: string, config?: RequestConfig) => request<T>("GET", path, undefined, config),
  delete: <T = unknown>(path: string, config?: RequestConfig) => request<T>("DELETE", path, undefined, config),
  post: <T = unknown>(path: string, body?: unknown, config?: RequestConfig) => request<T>("POST", path, body ?? {}, config),
  put: <T = unknown>(path: string, body?: unknown, config?: RequestConfig) => request<T>("PUT", path, body ?? {}, config),
  patch: <T = unknown>(path: string, body?: unknown, config?: RequestConfig) => request<T>("PATCH", path, body ?? {}, config),
};

export default api;

export function errorStatus(error: unknown): number | undefined {
  const status = (error as ClientError | null)?.response?.status ?? (error as { status?: unknown } | null)?.status;
  return typeof status === "number" ? status : undefined;
}

const STATUS_MESSAGES: Record<number, string> = {
  400: "Please check your details and try again.",
  401: "Your session has expired. Please sign in again.",
  402: "Please choose a plan to continue.",
  403: "You don't have permission to do that.",
  404: "We couldn't find what you're looking for.",
  409: "This already exists. Please try something different.",
  413: "Those photos are too large. Try fewer photos.",
  422: "Some information looks incorrect. Please review and try again.",
  429: "Too many attempts. Please wait a moment and try again.",
  500: "Something went wrong on our end. Please try again later.",
  502: "We are having trouble connecting. Please try again.",
  503: "The service is temporarily unavailable. Please try again later.",
};

const TECHNICAL = [/axios/i, /network error/i, /econnrefused/i, /timeout/i, /undefined/i, /\bnull\b/i, /\[object object\]/i, /at \w+\./, /Error:/, /HTTP \d{3}/i, /Request failed with status code/i];

function humanize(message: string) {
  const trimmed = message.trim();
  if (!trimmed) return "";
  const lower = trimmed.toLowerCase();
  if (lower.startsWith("<!doctype") || lower.includes("<html")) return "";
  if (TECHNICAL.some((pattern) => pattern.test(trimmed))) return "";
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

export function extractApiMessage(data: unknown): string | null {
  if (!data) return null;
  if (typeof data === "string") return humanize(data) || null;
  if (typeof data === "object") {
    const record = data as Record<string, unknown>;
    const candidate = record.message ?? record.error ?? record.detail ?? record.title;
    if (typeof candidate === "string") return humanize(candidate) || null;
    if (Array.isArray(candidate)) {
      const joined = candidate
        .filter((item): item is string => typeof item === "string" && Boolean(item.trim()))
        .map(humanize)
        .filter(Boolean)
        .join("\n");
      return joined || null;
    }
  }
  return null;
}

/** Same rules as the mobile app's getUserFriendlyErrorMessage. */
export function getUserFriendlyErrorMessage(error: unknown, fallback = "Something went wrong. Please try again."): string {
  if (!error) return fallback;
  if (typeof error === "string") return humanize(error) || fallback;
  const withResponse = error as ClientError;
  const status = withResponse.response?.status;
  if (status === 502 || status === 503 || status === 504) return STATUS_MESSAGES[status] || fallback;
  if (withResponse.response?.data) {
    const apiMessage = extractApiMessage(withResponse.response.data);
    if (apiMessage) return apiMessage;
  }
  if (status && STATUS_MESSAGES[status]) return STATUS_MESSAGES[status];
  if (withResponse.isNetworkError) return withResponse.message;
  if (error instanceof Error && error.message) {
    const friendly = humanize(error.message);
    if (friendly) return friendly;
  }
  return fallback;
}
