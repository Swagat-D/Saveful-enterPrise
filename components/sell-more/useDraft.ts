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
  const [base] = useState(initial);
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
  return { value, setValue, patch, dirty, clear };
}
