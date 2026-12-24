import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import activation from "@/docs/savers/contracts/fixtures/business/activation.json";
import payments from "@/docs/savers/contracts/fixtures/business/payments.json";
import overview from "@/docs/savers/contracts/fixtures/admin/overview.json";
import { ApiError } from "@/lib/api";
import {
  createIdempotencyKey,
  getActivation,
  getAdminOverview,
  getPayments,
  insightsExportPath,
  isSaversError,
  publishListing,
  refundAdminOrder,
  saversErrorCode,
  saversErrorDetails,
  suspendBusiness,
  switchToModuleBilling,
  toQueryString,
} from "@/lib/saversApi";
import { API, server } from "../msw/server";

const TOKEN = "test.jwt.token";

beforeEach(() => {
  window.localStorage.setItem("enterprise_token", TOKEN);
});

describe("Savers API client", () => {
  it("sends the bearer token and returns the fixture as is", async () => {
    let auth: string | null = null;
    server.use(
      http.get(`${API}/savers/activation`, ({ request }) => {
        auth = request.headers.get("Authorization");
        return HttpResponse.json(activation.response200Active);
      }),
    );
    await expect(getActivation()).resolves.toEqual(activation.response200Active);
    expect(auth).toBe(`Bearer ${TOKEN}`);
  });

  it("builds the query string from filters and drops empty values", async () => {
    let search = "";
    server.use(
      http.get(`${API}/savers/payments`, ({ request }) => {
        search = new URL(request.url).search;
        return HttpResponse.json(payments.response200);
      }),
    );
    const result = await getPayments({ siteId: "all", from: "2026-11-01", to: "2026-11-30", status: undefined, page: 2 });
    expect(result).toEqual(payments.response200);
    expect(Object.fromEntries(new URLSearchParams(search))).toEqual({
      siteId: "all",
      from: "2026-11-01",
      to: "2026-11-30",
      page: "2",
    });
    expect(toQueryString({ a: "", b: null, c: undefined })).toBe("");
    expect(insightsExportPath("payments" as never, { siteId: 12, groupId: 3 })).toBe(
      "/savers/insights/payments/export.csv?siteId=12&groupId=3",
    );
  });

  it("sends the Idempotency-Key on money and stock POSTs", async () => {
    let key: string | null = null;
    let body: unknown = null;
    server.use(
      http.post(`${API}/savers/listings/:id/publish`, async ({ request, params }) => {
        key = request.headers.get("Idempotency-Key");
        body = await request.json();
        return HttpResponse.json({ id: params.id, status: "LIVE" });
      }),
    );
    const idem = createIdempotencyKey();
    expect(idem).toMatch(/^[0-9a-f-]{36}$/);
    await publishListing("ck1", { declarationAccepted: true, termsVersion: "savers-business-2026-12" }, idem);
    expect(key).toBe(idem);
    expect(body).toEqual({ declarationAccepted: true, termsVersion: "savers-business-2026-12" });
  });

  it("exposes the Savers error code and details (branch on code, not message)", async () => {
    server.use(
      http.post(`${API}/billing/modules/switch`, () =>
        HttpResponse.json(
          {
            statusCode: 409,
            code: "SAVERS_MODULE_BILLING_UNAVAILABLE",
            message: "Module billing is not available",
            details: { reason: "TRIALING" },
          },
          { status: 409 },
        ),
      ),
    );
    const err = await switchToModuleBilling({ confirm: false }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(409);
    expect(saversErrorCode(err)).toBe("SAVERS_MODULE_BILLING_UNAVAILABLE");
    expect(isSaversError(err, "SAVERS_MODULE_BILLING_UNAVAILABLE")).toBe(true);
    expect(saversErrorDetails(err)).toEqual({ reason: "TRIALING" });
  });

  it("falls back to the legacy `error` code for non-Savers bodies", async () => {
    server.use(
      http.post(`${API}/billing/modules/switch`, () =>
        HttpResponse.json({ error: "MODULE_BILLING_ACTIVE", message: "x" }, { status: 409 }),
      ),
    );
    const err = await switchToModuleBilling({ confirm: true }).catch((e: unknown) => e);
    expect(saversErrorCode(err)).toBe("MODULE_BILLING_ACTIVE");
    expect(saversErrorCode(new Error("plain"))).toBeNull();
  });

  it("admin: reads the overview fixture and sends reason / Idempotency-Key on writes", async () => {
    const seen: Record<string, unknown> = {};
    server.use(
      http.get(`${API}/admin/savers/overview`, () => HttpResponse.json(overview.response200)),
      http.post(`${API}/admin/savers/businesses/:orgId/suspend`, async ({ request, params }) => {
        seen.suspend = { orgId: params.orgId, body: await request.json() };
        return HttpResponse.json({});
      }),
      http.post(`${API}/admin/savers/orders/:id/refund`, async ({ request }) => {
        seen.refund = { key: request.headers.get("Idempotency-Key"), body: await request.json() };
        return HttpResponse.json({});
      }),
    );
    await expect(getAdminOverview({ from: "2026-11-01", to: "2026-11-30" })).resolves.toEqual(overview.response200);
    await suspendBusiness(7, { reason: "Confirmed with the business" });
    await refundAdminOrder("ord1", { amountMinor: 400, businessCaused: true, reason: "Missing items" }, "k-1");
    expect(seen.suspend).toEqual({ orgId: "7", body: { reason: "Confirmed with the business" } });
    expect(seen.refund).toEqual({
      key: "k-1",
      body: { amountMinor: 400, businessCaused: true, reason: "Missing items" },
    });
  });
});
