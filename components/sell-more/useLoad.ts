"use client";

/**
 * Loads `fetcher()` for a key. A new key clears the old data, so another record's figures are never shown as this
 * one's. Reloading the same key keeps what is on screen and only reports that it may be out of date when it fails.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { getSellMoreError, type SellMoreError } from "@/lib/sell-more/errors";

export type LoadState<T> = {
  data: T | null;
  /** The last load of this key failed. With `data` present, the page may be out of date. */
  error: SellMoreError | null;
  /** The answer for this key hasn't arrived. With `keepPrevious`, `data` can still be the answer before it. */
  loading: boolean;
  reload: () => Promise<T | null>;
  /** Puts a record returned by a write on screen without another request. */
  setData: (next: T) => void;
};

type Entry<T> = { key: string; data: T | null; error: SellMoreError | null };

export function useLoad<T>(
  key: string | null,
  fetcher: () => Promise<T>,
  /** For filters and pages of the same list: keep the last answer on screen (dimmed by the caller) while the next loads. */
  options: { keepPrevious?: boolean } = {},
): LoadState<T> {
  const [entry, setEntry] = useState<Entry<T> | null>(null);
  const latest = useRef(fetcher);
  const sequence = useRef(0);
  useEffect(() => {
    latest.current = fetcher;
  });

  const reload = useCallback(async (): Promise<T | null> => {
    if (key === null) return null;
    sequence.current += 1;
    const id = sequence.current;
    try {
      const data = await latest.current();
      if (id === sequence.current) setEntry({ key, data, error: null });
      return data;
    } catch (err) {
      const error = getSellMoreError(err);
      if (id === sequence.current) {
        setEntry((previous) =>
          previous?.key === key && previous.data !== null ? { ...previous, error } : { key, data: null, error },
        );
      }
      return null;
    }
  }, [key]);

  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload]);

  const setData = useCallback(
    (data: T) => {
      if (key === null) return;
      // An older load still on its way must not overwrite this newer record.
      sequence.current += 1;
      setEntry({ key, data, error: null });
    },
    [key],
  );

  const current = entry !== null && entry.key === key ? entry : null;
  return {
    data: current ? current.data : options.keepPrevious && key !== null ? (entry?.data ?? null) : null,
    error: current?.error ?? null,
    loading: key !== null && current === null,
    reload,
    setData,
  };
}
