/** Authenticated CSV downloads for `/sell-more/…csv` and `/admin/sell-more/…csv`. See `lib/saversCsv.ts`. */
import { downloadCsvFile } from "@/lib/saversCsv";
import { sellMoreCallsAllowed } from "@/lib/sellMoreAccess";
import { SellMoreDisabledError } from "@/lib/sellMoreApi";

export async function downloadSellMoreCsv(path: string, fallbackName: string): Promise<string> {
  if (!sellMoreCallsAllowed()) throw new SellMoreDisabledError();
  return downloadCsvFile(path, fallbackName);
}
