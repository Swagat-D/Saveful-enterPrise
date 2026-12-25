"use client";

/** Files by drag and drop, or with a file window: spec sheets and certificates of a stock lot, or one invoice. */
import { useId, useRef, useState } from "react";
import { FileText, Loader2, RotateCw, UploadCloud, X } from "lucide-react";
import { INK, MUTED } from "@/components/savers/dashboard/kit";
import { ActionError, focusRing, SmSelect } from "@/components/sell-more/kit";
import { useOpenDocument } from "@/components/sell-more/trade/Documents";
import { UploadProblems } from "@/components/sell-more/trade/PhotoPicker";
import { acceptedTypes, type Uploads } from "@/components/sell-more/trade/useUploads";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import type { DocKind, PublicId, SellMoreDoc } from "@/lib/sellMoreTypes";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.documents;
const KINDS: DocKind[] = ["SPEC_SHEET", "FOOD_SAFETY", "LAB_TEST", "PHOTO", "OTHER"];

export function DocumentDrop({
  uploads,
  documents = [],
  onRemove,
  single = false,
  disabled = false,
  fullText,
}: {
  uploads: Uploads;
  /** Files already on the record. */
  documents?: SellMoreDoc[];
  onRemove?: (id: PublicId) => void;
  /** One file only (an invoice), and no question about what it is. */
  single?: boolean;
  disabled?: boolean;
  fullText?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const kindId = useId();
  const [kind, setKind] = useState<DocKind>("SPEC_SHEET");
  const [over, setOver] = useState(false);
  const { open, opening, error } = useOpenDocument();
  const add = (files: File[]) => {
    if (files.length) uploads.add(single ? files.slice(0, 1) : files, single ? undefined : kind);
  };
  const row = "flex min-w-0 items-center gap-2.5 rounded-[9px] border border-[#CFC9BF] bg-white px-3 py-2";
  const iconButton = cn("shrink-0 rounded-[6px] p-1 text-[#5E5966] hover:bg-[#F7F5F0] hover:text-[#1D1B20] disabled:opacity-50", focusRing);
  return (
    <div className="flex flex-col gap-2.5">
      {documents.length || uploads.items.length ? (
        <ul className="flex flex-col gap-1.5">
          {documents.map((doc) => (
            <li key={doc.id} className={row}>
              <FileText className="h-4 w-4 shrink-0 text-sell-more" aria-hidden />
              <button
                type="button"
                disabled={opening !== null}
                onClick={() => void open(doc.id)}
                aria-label={`${T.openNamed(doc.label)} ${sellMoreCopy.newTab}`}
                className={cn("min-w-0 flex-1 break-words rounded-[4px] text-left font-saveful-semibold text-[12.5px] hover:underline", INK, focusRing)}
              >
                {doc.label}
              </button>
              {opening === doc.id ? <Loader2 className="h-3.5 w-3.5 animate-spin text-sell-more motion-reduce:animate-none" aria-hidden /> : null}
              {onRemove && !disabled ? (
                <button type="button" onClick={() => onRemove(doc.id)} aria-label={T.removeNamed(doc.label)} className={iconButton}>
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              ) : null}
            </li>
          ))}
          {uploads.items.map((item) => (
            <li key={item.key} className={cn(row, item.status === "failed" && "border-[#E9B9B5] bg-[#FCE8E6]")}>
              <FileText className={cn("h-4 w-4 shrink-0", item.status === "failed" ? "text-[#B3261E]" : "text-sell-more")} aria-hidden />
              <span className={cn("min-w-0 flex-1 break-all font-saveful-semibold text-[12.5px]", INK)}>
                {item.file.name}
                {item.status === "failed" ? <span className="block break-words font-saveful text-[11px] text-[#B3261E]">{T.failed}</span> : null}
              </span>
              {item.status === "uploading" ? (
                <span role="status">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-sell-more motion-reduce:animate-none" aria-hidden />
                  <span className="sr-only">{`${T.uploading} ${item.file.name}`}</span>
                </span>
              ) : null}
              {item.status === "failed" ? (
                <button type="button" onClick={() => uploads.retry(item.key)} aria-label={T.retryNamed(item.file.name)} className={iconButton}>
                  <RotateCw className="h-3.5 w-3.5" aria-hidden />
                </button>
              ) : null}
              <button type="button" onClick={() => uploads.remove(item.key)} aria-label={T.removeNamed(item.file.name)} className={iconButton}>
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {disabled ? null : uploads.full ? (
        fullText ? <p className={cn("font-saveful text-[11.5px]", MUTED)}>{fullText}</p> : null
      ) : (
        <>
          {single ? null : (
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor={kindId} className={cn("font-saveful text-[12px]", MUTED)}>
                {T.adding}
              </label>
              <SmSelect id={kindId} value={kind} onChange={(event) => setKind(event.target.value as DocKind)} className="h-8 w-auto text-[12.5px]">
                {KINDS.map((key) => (
                  <option key={key} value={key}>
                    {T.kinds[key]}
                  </option>
                ))}
              </SmSelect>
            </div>
          )}
          <button
            type="button"
            onClick={() => input.current?.click()}
            onDragOver={(event) => {
              event.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(event) => {
              event.preventDefault();
              setOver(false);
              add(Array.from(event.dataTransfer.files));
            }}
            className={cn(
              "flex flex-col items-center gap-1 rounded-[10px] border-[1.5px] border-dashed px-4 py-5 text-center transition motion-reduce:transition-none",
              focusRing,
              over ? "border-sell-more bg-sell-more-tint" : "border-sell-more-border bg-white hover:bg-sell-more-tint",
            )}
          >
            <UploadCloud className="h-5 w-5 text-sell-more" aria-hidden />
            <span className={cn("font-saveful-semibold text-[12.5px]", INK)}>{single ? T.dropOne : T.drop}</span>
            <span className="font-saveful-semibold text-[12px] text-sell-more">{single ? T.chooseOne : T.choose}</span>
            <span className={cn("font-saveful text-[11px]", MUTED)}>{single ? T.limitsOne : T.limits}</span>
          </button>
          <input
            ref={input}
            type="file"
            hidden
            multiple={!single}
            accept={acceptedTypes(false)}
            aria-label={single ? T.chooseOne : T.drop}
            onChange={(event) => {
              add(Array.from(event.target.files ?? []));
              event.target.value = "";
            }}
          />
        </>
      )}
      <UploadProblems uploads={uploads} />
      <ActionError error={error} />
    </div>
  );
}
