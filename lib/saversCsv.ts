/**
 * Authenticated CSV downloads for Savers `*.csv` endpoints (payments, insights sections, statements). The bearer
 * token cannot go on a plain link, so the file is fetched and saved from a Blob. The file name comes from the
 * response's `Content-Disposition`, else the fallback. Build paths with the `*ExportPath` helpers in saversApi.ts.
 */
import { API_BASE_URL, ApiError, getAccessToken } from "@/lib/api";
import { saversCallsAllowed } from "@/lib/saversAccess";
import { SaversDisabledError } from "@/lib/saversApi";

/** `attachment; filename="savers-payments.csv"` (or RFC 5987 `filename*=UTF-8''…`) → the file name, else null. */
export function filenameFromContentDisposition(header: string | null): string | null {
  if (!header) return null;
  const star = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/.exec(header);
  if (star?.[1]) {
    try {
      return decodeURIComponent(star[1].trim().replace(/^"|"$/g, ""));
    } catch {
      // fall through to the plain form
    }
  }
  const plain = /filename\s*=\s*("([^"]*)"|[^;]+)/i.exec(header);
  const name = (plain?.[2] ?? plain?.[1] ?? "").trim();
  return name || null;
}

/** Saves a Blob as a file through a temporary link. */
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Fetches a Savers CSV with the signed-in user's token and saves it. Returns the file name used.
 * Throws `ApiError` (with the error body as `details`, so `saversErrorCode` works) when the server refuses.
 */
export async function downloadSaversCsv(path: string, fallbackName: string): Promise<string> {
  if (!saversCallsAllowed()) throw new SaversDisabledError();
  return downloadCsvFile(path, fallbackName);
}

/** The download itself, without a feature switch (Sell More checks its own first: lib/sellMoreCsv.ts). */
export async function downloadCsvFile(path: string, fallbackName: string): Promise<string> {
  const headers = new Headers({ Accept: "text/csv" });
  const token = getAccessToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`, {
      headers,
      cache: "no-store",
    });
  } catch {
    throw new ApiError("Unable to reach Saveful. Check your connection and try again.", 0);
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    const message = typeof body?.message === "string" ? body.message : `Download failed (${response.status})`;
    const code = typeof body?.error === "string" ? body.error : undefined;
    throw new ApiError(message, response.status, code, body ?? undefined);
  }

  const filename = filenameFromContentDisposition(response.headers.get("Content-Disposition")) ?? fallbackName;
  const blob = await response.blob();
  saveBlob(blob.type ? blob : new Blob([blob], { type: "text/csv" }), filename);
  return filename;
}
