/**
 * Excel downloads built from the rows a Savers table shows (D03 "Download Excel", D07), so the file always matches the
 * screen. Values are written as given: pass the same formatted strings or API numbers the table renders; no maths.
 */
import * as XLSX from "xlsx";
import { saveBlob } from "@/lib/saversCsv";

export type ExcelCell = string | number | boolean | null | undefined;

export type ExcelSheet = {
  /** Sheet tab name (Excel allows 31 characters; longer names are cut). */
  name: string;
  header: string[];
  rows: ExcelCell[][];
};

/** The workbook for these sheets (exported for tests). */
export function buildSaversWorkbook(sheets: ExcelSheet[]): XLSX.WorkBook {
  const workbook = XLSX.utils.book_new();
  for (const sheet of sheets) {
    const data = [sheet.header, ...sheet.rows.map((row) => row.map((cell) => (cell == null ? "" : cell)))];
    const worksheet = XLSX.utils.aoa_to_sheet(data);
    worksheet["!cols"] = sheet.header.map((title, index) => ({
      wch: Math.min(
        48,
        Math.max(title.length, ...sheet.rows.map((row) => String(row[index] ?? "").length)) + 2,
      ),
    }));
    XLSX.utils.book_append_sheet(workbook, worksheet, sheet.name.slice(0, 31));
  }
  return workbook;
}

/** Builds the workbook and saves it as `<filename>.xlsx`. */
export function downloadSaversExcel(filename: string, sheets: ExcelSheet[]) {
  const workbook = buildSaversWorkbook(sheets);
  const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
  const name = filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`;
  saveBlob(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), name);
}
