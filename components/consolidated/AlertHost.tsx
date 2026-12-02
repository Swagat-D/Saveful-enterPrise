"use client";

import { AlertCircle, CheckCircle2, HelpCircle, Info } from "lucide-react";
import { useAppAlertStore } from "@/lib/ui/alerts";
import { palette } from "@/lib/ui/palette";
import { Modal } from "@/components/consolidated/Modal";

/** Renders the queued app alerts (showConfirmAlert, showErrorAlert …). Mounted once in the business shell. */
export function AlertHost() {
  const current = useAppAlertStore((state) => state.current);
  const busy = useAppAlertStore((state) => state.busy);
  const close = useAppAlertStore((state) => state.close);
  const setBusy = useAppAlertStore((state) => state.setBusy);
  if (!current) return null;

  const dismiss = () => {
    if (busy) return;
    if (current.variant === "confirm") current.onCancel?.();
    else current.onDismiss?.();
    close();
  };

  const confirm = async () => {
    if (current.variant !== "confirm") {
      current.onDismiss?.();
      close();
      return;
    }
    setBusy(true);
    try {
      await current.onConfirm?.();
    } finally {
      close();
    }
  };

  const Icon =
    current.variant === "error" ? AlertCircle : current.variant === "success" ? CheckCircle2 : current.variant === "confirm" ? HelpCircle : Info;
  const color =
    current.variant === "error" ? palette.danger : current.variant === "success" ? palette.kale : palette.primary;

  return (
    <Modal visible onClose={dismiss}>
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full" style={{ backgroundColor: `${color}1A` }}>
          <Icon className="h-6 w-6" color={color} />
        </span>
        <h2 className="font-saveful-bold text-lg" style={{ color: palette.black }}>
          {current.title}
        </h2>
        <p className="whitespace-pre-line font-saveful text-sm" style={{ color: palette.midgray }}>
          {current.message}
        </p>
        <div className="mt-2 flex w-full flex-col-reverse gap-2 sm:flex-row">
          {current.variant === "confirm" ? (
            <button
              type="button"
              onClick={dismiss}
              disabled={busy}
              className="h-11 flex-1 rounded-xl border font-saveful-semibold text-sm disabled:opacity-50"
              style={{ borderColor: palette.primary, color: palette.primary, backgroundColor: palette.white }}
            >
              {current.cancelLabel || "Cancel"}
            </button>
          ) : current.secondaryLabel ? (
            <button
              type="button"
              onClick={() => {
                current.onSecondary?.();
                close();
              }}
              className="h-11 flex-1 rounded-xl border font-saveful-semibold text-sm"
              style={{ borderColor: palette.primary, color: palette.primary, backgroundColor: palette.white }}
            >
              {current.secondaryLabel}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void confirm()}
            disabled={busy}
            className="h-11 flex-1 rounded-xl font-saveful-semibold text-sm text-white disabled:opacity-60"
            style={{ backgroundColor: current.destructive ? palette.danger : palette.primary }}
          >
            {busy ? "Working…" : current.confirmLabel || (current.variant === "confirm" ? "Confirm" : "Ok")}
          </button>
        </div>
      </div>
    </Modal>
  );
}
