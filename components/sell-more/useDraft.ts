"use client";

/**
 * Form values that survive leaving the page and coming back in the same tab (R-SM: no input is lost when going back).
 * The key must change when the record behind the form changes (its version), so old input never lands on a newer record.
 */
import { useCallback, useEffect, useState } from "react";

const prefix = "saveful_sell_more_draft_";

function read<T extends object>(key: string, initial: T): T {
  if (typeof window === "undefined") return initial;
  try {
    const stored: unknown = JSON.parse(window.sessionStorage.getItem(prefix + key) ?? "null");
    return stored && typeof stored === "object" ? { ...initial, ...(stored as Partial<T>) } : initial;
  } catch {
    return initial;
  }
}

export function useDraft<T extends object>(key: string, initial: T) {
  const [base, setBase] = useState(initial);
  const [value, setValue] = useState<T>(() => read(key, initial));
  const dirty = JSON.stringify(value) !== JSON.stringify(base);

  useEffect(() => {
    try {
      if (dirty) window.sessionStorage.setItem(prefix + key, JSON.stringify(value));
      else window.sessionStorage.removeItem(prefix + key);
    } catch {
      // Private browsing: the form still works, it just isn't remembered.
    }
  }, [key, value, dirty]);

  const patch = useCallback((next: Partial<T>) => setValue((current) => ({ ...current, ...next })), []);
  /** After a successful save. */
  const clear = useCallback(() => {
    try {
      window.sessionStorage.removeItem(prefix + key);
    } catch {
      // Nothing was stored.
    }
  }, [key]);
  /** These values are saved now. What was typed after they were sent stays, and still counts as a change. */
  const settle = useCallback((saved: T) => setBase(saved), []);
  /** The record as saved, dropping what was typed. */
  const reset = useCallback((next: T) => {
    setBase(next);
    setValue(next);
  }, []);
  /** Someone else changed the record: take their values, keep the fields changed here. */
  const rebase = useCallback(
    (next: T) => {
      setValue((current) => {
        const merged = { ...next };
        for (const field of Object.keys(next) as (keyof T)[]) {
          if (JSON.stringify(current[field]) !== JSON.stringify(base[field])) merged[field] = current[field];
        }
        return merged;
      });
      setBase(next);
    },
    [base],
  );
  return { value, setValue, patch, dirty, clear, settle, reset, rebase };
}
