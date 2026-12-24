import { http, HttpResponse } from "msw";
import * as XLSX from "xlsx";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildSaversWorkbook } from "@/lib/saversExcel";
import { downloadSaversCsv, filenameFromContentDisposition } from "@/lib/saversCsv";
import { saversErrorCode } from "@/lib/saversApi";
import { API, server } from "../msw/server";

describe("filenameFromContentDisposition", () => {
  it("reads plain, quoted and RFC 5987 names", () => {
    expect(filenameFromContentDisposition('attachment; filename="savers-payments.csv"')).toBe("savers-payments.csv");
    expect(filenameFromContentDisposition("attachment; filename=report.csv")).toBe("report.csv");
    expect(filenameFromContentDisposition("attachment; filename*=UTF-8''Nov%202026.csv")).toBe("Nov 2026.csv");
    expect(filenameFromContentDisposition(null)).toBeNull();
    expect(filenameFromContentDisposition("attachment")).toBeNull();
  });
});

describe("downloadSaversCsv", () => {
  const clicks: string[] = [];
  beforeEach(() => {
    window.localStorage.setItem("enterprise_token", "csv.jwt.token");
    URL.createObjectURL = vi.fn(() => "blob:mock");
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push(this.download);
    });
  });
  afterEach(() => {
    clicks.length = 0;
    vi.restoreAllMocks();
  });

  it("fetches with the bearer token and saves under the server's file name", async () => {
    let auth: string | null = null;
    let search = "";
    server.use(
      http.get(`${API}/savers/payments/export.csv`, ({ request }) => {
        auth = request.headers.get("Authorization");
        search = new URL(request.url).search;
        return new HttpResponse("date,site\n", {
          headers: { "Content-Type": "text/csv", "Content-Disposition": 'attachment; filename="savers-payments-nov.csv"' },
        });
      }),
    );
    const name = await downloadSaversCsv("/savers/payments/export.csv?siteId=12", "payments.csv");
    expect(name).toBe("savers-payments-nov.csv");
    expect(clicks).toEqual(["savers-payments-nov.csv"]);
    expect(auth).toBe("Bearer csv.jwt.token");
    expect(search).toBe("?siteId=12");
  });

  it("uses the fallback name and throws the Savers code on errors", async () => {
    server.use(
      http.get(`${API}/savers/statements/:id/export.csv`, () => new HttpResponse("a,b\n")),
      http.get(`${API}/savers/insights/sites/export.csv`, () =>
        HttpResponse.json({ statusCode: 403, code: "SAVERS_MULTI_SITE_ONLY", message: "x" }, { status: 403 }),
      ),
    );
    await expect(downloadSaversCsv("/savers/statements/st1/export.csv", "statement.csv")).resolves.toBe(
      "statement.csv",
    );
    const err = await downloadSaversCsv("/savers/insights/sites/export.csv", "sites.csv").catch((e: unknown) => e);
    expect(saversErrorCode(err)).toBe("SAVERS_MULTI_SITE_ONLY");
  });
});

describe("buildSaversWorkbook", () => {
  it("writes exactly the table's header and rows", () => {
    const header = ["Site", "Gross", "Sell-through"];
    const rows = [
      ["Melbourne", "$1,200.00", "93%"],
      ["Fitzroy", "$0.00", null],
    ];
    const workbook = buildSaversWorkbook([{ name: "By site", header, rows }]);
    expect(workbook.SheetNames).toEqual(["By site"]);
    const data = XLSX.utils.sheet_to_json(workbook.Sheets["By site"], { header: 1, defval: "" });
    expect(data).toEqual([header, ["Melbourne", "$1,200.00", "93%"], ["Fitzroy", "$0.00", ""]]);
  });
});
