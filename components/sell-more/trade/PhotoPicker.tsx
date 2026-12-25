"use client";

import { useRef } from "react";
import { Camera, Loader2, RotateCw, X } from "lucide-react";
import { MUTED } from "@/components/savers/dashboard/kit";
import { focusRing } from "@/components/sell-more/kit";
import { acceptedTypes, type Uploads } from "@/components/sell-more/trade/useUploads";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { sellMoreErrorMessage } from "@/lib/sell-more/errors";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.receive;

/** M15: "Add photo", then a preview of each with its progress. */
export function PhotoPicker({ uploads, max, hint }: { uploads: Uploads; max: number; hint: string }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2.5">
        {uploads.items.map((item) => (
          <span key={item.key} className="relative h-[72px] w-[88px] overflow-hidden rounded-[10px] border border-[#CFC9BF] bg-[#F5F3EE]">
            {item.previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- a local preview of the chosen file
              <img src={item.previewUrl} alt={item.file.name} className={cn("h-full w-full object-cover", item.status !== "done" && "opacity-50")} />
            ) : null}
            {item.status === "uploading" ? (
              <span role="status" className="absolute inset-0 flex items-center justify-center text-sell-more">
                <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden />
                <span className="sr-only">{`${T.photoUploading} ${item.file.name}`}</span>
              </span>
            ) : null}
            {item.status === "failed" ? (
              <button
                type="button"
                onClick={() => uploads.retry(item.key)}
                className={cn("absolute inset-0 flex items-center justify-center bg-[#FCE8E6]/80 text-[#B3261E]", focusRing)}
                aria-label={`${T.photoFailed} ${sellMoreCopy.retry}: ${item.file.name}`}
              >
                <RotateCw className="h-5 w-5" aria-hidden />
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => uploads.remove(item.key)}
              aria-label={`${T.removePhoto}: ${item.file.name}`}
              className={cn("absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#1D1B20]/70 text-white hover:bg-[#1D1B20]", focusRing)}
            >
              <X className="h-3 w-3" aria-hidden />
            </button>
          </span>
        ))}
        {uploads.full ? null : (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className={cn(
              "flex h-[72px] w-[88px] flex-col items-center justify-center gap-1 rounded-[10px] border-[1.5px] border-dashed border-sell-more bg-sell-more-tint font-saveful-semibold text-[11.5px] text-sell-more",
              focusRing,
            )}
          >
            <Camera className="h-5 w-5" aria-hidden />
            {T.addPhoto}
          </button>
        )}
        <p className={cn("min-w-0 flex-1 basis-[160px] font-saveful text-[11.5px] leading-[1.45]", MUTED)}>
          {hint} {T.photosLeft(max)}
        </p>
      </div>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={acceptedTypes(true)}
        aria-label={T.addPhoto}
        onChange={(event) => {
          uploads.add(Array.from(event.target.files ?? []));
          event.target.value = "";
        }}
      />
      <UploadProblems uploads={uploads} />
    </div>
  );
}

/** Files that couldn't be used, and uploads that failed, in words. */
export function UploadProblems({ uploads }: { uploads: Uploads }) {
  const failed = uploads.items.find((item) => item.status === "failed" && item.error);
  if (!uploads.refused.length && !failed) return null;
  return (
    <div role="alert" className="font-saveful text-[11.5px] leading-[1.45] text-[#B3261E]">
      {uploads.refused.length ? <p>{`${uploads.refused.join(", ")}: ${sellMoreCopy.errors.SELL_MORE_FILE_NOT_ALLOWED}`}</p> : null}
      {failed?.error ? <p>{`${failed.file.name}: ${sellMoreErrorMessage(failed.error)}`}</p> : null}
    </div>
  );
}
