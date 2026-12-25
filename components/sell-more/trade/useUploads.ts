"use client";

/**
 * Files for a lot, an invoice or a delivery report (PDF, JPEG or PNG, up to 10 MB). Each file goes straight to the
 * storage with the headers the API returned, then is marked complete; only then does it have an id that can be sent.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "@/lib/api";
import { createIdempotencyKey } from "@/lib/marketplaceHttp";
import { getSellMoreError, type SellMoreError } from "@/lib/sell-more/errors";
import { completeDocument, createDocument } from "@/lib/sellMoreApi";
import type { DocKind, DocumentPurpose, PublicId, SellMoreDoc } from "@/lib/sellMoreTypes";

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
const DOCUMENT_TYPES = ["application/pdf", "image/jpeg", "image/png"] as const;
const PHOTO_TYPES = ["image/jpeg", "image/png"] as const;
export const acceptedTypes = (photosOnly: boolean): string => (photosOnly ? PHOTO_TYPES : DOCUMENT_TYPES).join(",");
export const isFileAllowed = (file: File, photosOnly: boolean): boolean =>
  (photosOnly ? PHOTO_TYPES : DOCUMENT_TYPES).some((type) => type === file.type) && file.size > 0 && file.size <= MAX_FILE_BYTES;

export async function uploadDocument(file: File, purpose: DocumentPurpose, kind?: DocKind): Promise<SellMoreDoc> {
  const { documentId, uploadUrl, headers } = await createDocument({
    purpose,
    contentType: file.type,
    sizeBytes: file.size,
    ...(kind ? { kind } : {}),
  });
  let response: Response;
  try {
    // Not an API call: no sign-in header may be sent to the storage, only the ones it signed.
    response = await fetch(uploadUrl, { method: "PUT", body: file, headers: headers ?? { "Content-Type": file.type } });
  } catch {
    throw new ApiError("Upload failed", 0);
  }
  // The storage's own status (often 403) says nothing about this person's permissions.
  if (!response.ok) throw new ApiError("Upload failed", 500);
  return completeDocument(documentId);
}

export type UploadItem = {
  key: string;
  file: File;
  kind: DocKind | undefined;
  status: "uploading" | "done" | "failed";
  doc: SellMoreDoc | null;
  error: SellMoreError | null;
  /** For photos only. */
  previewUrl: string | null;
};

export function useUploads({
  purpose,
  max,
  photosOnly = false,
  onUploaded,
}: {
  purpose: DocumentPurpose;
  max: number;
  photosOnly?: boolean;
  /** Hands over each finished file and takes it off this list, for a form that keeps its own list of documents. */
  onUploaded?: (doc: SellMoreDoc) => void;
}) {
  const [items, setItems] = useState<UploadItem[]>([]);
  /** Names of files that can't be used, from the last choice. */
  const [refused, setRefused] = useState<string[]>([]);
  const urls = useRef<Set<string>>(new Set());
  useEffect(() => {
    const open = urls.current;
    return () => open.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const handOver = useRef(onUploaded);
  useEffect(() => {
    handOver.current = onUploaded;
  });

  const send = useCallback(
    (item: UploadItem) => {
      const patch = (next: Partial<UploadItem>) =>
        setItems((list) => list.map((row) => (row.key === item.key ? { ...row, ...next } : row)));
      uploadDocument(item.file, purpose, item.kind).then(
        (doc) => {
          if (!handOver.current) {
            patch({ status: "done", doc, error: null });
            return;
          }
          setItems((list) => list.filter((row) => row.key !== item.key));
          handOver.current(doc);
        },
        (err: unknown) => patch({ status: "failed", error: getSellMoreError(err) }),
      );
    },
    [purpose],
  );

  const add = (files: Iterable<File>, kind?: DocKind): UploadItem[] => {
    const all = [...files];
    const usable = all.filter((file) => isFileAllowed(file, photosOnly));
    const chosen = usable.slice(0, Math.max(0, max - items.length));
    setRefused(all.filter((file) => !chosen.includes(file)).map((file) => file.name));
    const next = chosen.map((file): UploadItem => {
      const previewUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
      if (previewUrl) urls.current.add(previewUrl);
      return { key: createIdempotencyKey(), file, kind, status: "uploading", doc: null, error: null, previewUrl };
    });
    if (next.length) {
      setItems((list) => [...list, ...next]);
      next.forEach(send);
    }
    return next;
  };

  const retry = (key: string) => {
    const item = items.find((row) => row.key === key);
    if (!item || item.status !== "failed") return;
    setItems((list) => list.map((row) => (row.key === key ? { ...row, status: "uploading", error: null } : row)));
    send(item);
  };

  const remove = (key: string) => {
    const item = items.find((row) => row.key === key);
    if (item?.previewUrl) {
      URL.revokeObjectURL(item.previewUrl);
      urls.current.delete(item.previewUrl);
    }
    setItems((list) => list.filter((row) => row.key !== key));
  };

  const ids: PublicId[] = items.flatMap((item) => (item.doc ? [item.doc.id] : []));
  return {
    items,
    refused,
    add,
    retry,
    remove,
    ids,
    uploading: items.some((item) => item.status === "uploading"),
    full: items.length >= max,
  };
}
export type Uploads = ReturnType<typeof useUploads>;
