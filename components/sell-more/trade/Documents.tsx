"use client";

import { useState } from "react";
import { ExternalLink, FileText, Loader2, Lock } from "lucide-react";
import { ActionError, focusRing } from "@/components/sell-more/kit";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { getSellMoreError, type SellMoreError } from "@/lib/sell-more/errors";
import { getDocumentLink } from "@/lib/sellMoreApi";
import type { DocumentLink, PublicId, SellMoreDoc } from "@/lib/sellMoreTypes";
import { cn } from "@/lib/utils";

/**
 * Opens a private file. The link is asked for at the moment of the click, because it works for 15 minutes only. The tab
 * is opened first: a browser blocks tabs that open after a request.
 */
export function useOpenDocument(getLink: (id: PublicId) => Promise<DocumentLink> = getDocumentLink) {
  const [opening, setOpening] = useState<PublicId | null>(null);
  const [error, setError] = useState<SellMoreError | null>(null);
  const open = async (id: PublicId) => {
    if (opening) return;
    setOpening(id);
    setError(null);
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    try {
      const { url } = await getLink(id);
      if (tab) tab.location.href = url;
      else window.location.assign(url);
    } catch (err) {
      tab?.close();
      setError(getSellMoreError(err));
    } finally {
      setOpening(null);
    }
  };
  return { open, opening, error };
}

/** Documents of a lot. Before the order is confirmed only their kind is shown (R-SM-MKT-04). */
export function DocumentList({ documents }: { documents: SellMoreDoc[] }) {
  const { open, opening, error } = useOpenDocument();
  return (
    <div className="flex flex-col gap-1.5">
      <ul className="flex flex-col gap-1.5">
        {documents.map((doc) => (
          <li key={doc.id}>
            {doc.available ? (
              <button
                type="button"
                disabled={opening !== null}
                onClick={() => void open(doc.id)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-[9px] border border-[#CFC9BF] bg-white px-3 py-2 text-left font-saveful-semibold text-[12.5px] text-[#1D1B20] hover:bg-[#FAF9F6] disabled:opacity-60",
                  focusRing,
                )}
              >
                <FileText className="h-4 w-4 shrink-0 text-sell-more" aria-hidden />
                <span className="min-w-0 flex-1 break-words">{doc.label}</span>
                {opening === doc.id ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-sell-more motion-reduce:animate-none" aria-hidden />
                ) : (
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-sell-more" aria-hidden />
                )}
                <span className="sr-only">{sellMoreCopy.newTab}</span>
              </button>
            ) : (
              <span className="flex items-center gap-2.5 rounded-[9px] border border-dashed border-[#CFC9BF] px-3 py-2">
                <Lock className="h-4 w-4 shrink-0 text-[#77727A]" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block font-saveful-semibold text-[12.5px] text-[#1D1B20]">{doc.label}</span>
                  <span className="block font-saveful text-[11px] text-[#77727A]">{sellMoreCopy.buy.docLater}</span>
                </span>
              </span>
            )}
          </li>
        ))}
      </ul>
      <ActionError error={error} />
    </div>
  );
}
