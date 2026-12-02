"use client";

import { create } from "zustand";
import { getUserFriendlyErrorMessage } from "@/lib/s4bClient";

export type AppAlertPayload = {
  variant: "confirm" | "error" | "success" | "info";
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm?: () => void | Promise<void>;
  onCancel?: () => void;
  onDismiss?: () => void;
  /** A second action beside OK on non-confirm alerts (e.g. "List Surplus" after a saved record). */
  secondaryLabel?: string;
  onSecondary?: () => void;
};

type State = {
  current: AppAlertPayload | null;
  queue: AppAlertPayload[];
  busy: boolean;
  show: (payload: AppAlertPayload) => void;
  close: () => void;
  setBusy: (busy: boolean) => void;
};

/** The mobile app's in-app alert (appAlertStore): one at a time, queued. */
export const useAppAlertStore = create<State>((set, get) => ({
  current: null,
  queue: [],
  busy: false,
  show(payload) {
    if (get().current) set((state) => ({ queue: [...state.queue, payload] }));
    else set({ current: payload });
  },
  close() {
    const [next, ...rest] = get().queue;
    set({ current: next ?? null, queue: rest, busy: false });
  },
  setBusy(busy) {
    set({ busy });
  },
}));

export function showAppAlert(payload: AppAlertPayload) {
  useAppAlertStore.getState().show(payload);
}

export function showConfirmAlert(options: {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel?: () => void;
}) {
  showAppAlert({ variant: "confirm", ...options });
}

export function showErrorAlert(error: unknown, title = "Something went wrong", fallback?: string) {
  showAppAlert({ variant: "error", title, message: getUserFriendlyErrorMessage(error, fallback), confirmLabel: "Ok" });
}

export function showSuccessAlert(message: string, title = "Success!", onOk?: () => void) {
  showAppAlert({ variant: "success", title, message, confirmLabel: "Ok", onDismiss: onOk });
}

export function showInfoAlert(message: string, title = "Notice", onOk?: () => void) {
  showAppAlert({ variant: "info", title, message, confirmLabel: "Ok", onDismiss: onOk });
}
