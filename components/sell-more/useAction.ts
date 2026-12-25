"use client";

/**
 * One write at a time, safely repeatable. `run` ignores a second click while the first is on its way, and gives the
 * call an Idempotency-Key. The same action with the same content reuses its key while the outcome is unknown (offline,
 * timeout, server fault), so a retry can never buy, sell or charge twice. A definite answer, or changed content,
 * starts a new key.
 */
import { useCallback, useRef, useState } from "react";
import { createIdempotencyKey } from "@/lib/marketplaceHttp";
import { getSellMoreError, type SellMoreError } from "@/lib/sell-more/errors";

export type RunHandlers<T> = {
  onDone?: (result: T) => void;
  /** Return true when the screen has dealt with the error itself, so it isn't shown again as a message. */
  onError?: (error: SellMoreError) => boolean | void;
};

export function useAction() {
  const locked = useRef(false);
  const attempt = useRef<{ signature: string; key: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<SellMoreError | null>(null);

  const run = useCallback(
    async <T>(name: string, body: unknown, send: (key: string) => Promise<T>, handlers: RunHandlers<T> = {}): Promise<boolean> => {
      if (locked.current) return false;
      locked.current = true;
      setBusy(name);
      setError(null);
      const signature = `${name}|${JSON.stringify(body ?? null)}`;
      if (attempt.current?.signature !== signature) attempt.current = { signature, key: createIdempotencyKey() };
      const key = attempt.current.key;
      let result: T;
      try {
        result = await send(key);
      } catch (err) {
        const e = getSellMoreError(err);
        const unknownOutcome = e.kind === "network" || (e.status !== null && e.status >= 500);
        if (!unknownOutcome) attempt.current = null;
        locked.current = false;
        setBusy(null);
        if (handlers.onError?.(e) !== true) setError(e);
        return false;
      }
      attempt.current = null;
      locked.current = false;
      setBusy(null);
      handlers.onDone?.(result);
      return true;
    },
    [],
  );

  const clearError = useCallback(() => setError(null), []);
  return { run, busy, error, clearError };
}
export type Action = ReturnType<typeof useAction>;
