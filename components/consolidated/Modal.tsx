"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { palette } from "@/lib/ui/palette";

/** The app's SavefulModal: a centred card on a dimmed page (a bottom sheet on phones). */
export function Modal({
  visible,
  onClose,
  title,
  subtitle,
  children,
  wide,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string | null;
  children: React.ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!visible) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [visible, onClose]);

  if (!visible || typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
        className={`max-h-[92vh] w-full overflow-y-auto rounded-t-3xl p-5 shadow-2xl sm:rounded-3xl sm:p-6 ${wide ? "sm:max-w-2xl" : "sm:max-w-lg"}`}
        style={{ backgroundColor: palette.white }}
      >
        {title ? (
          <div className="mb-4 flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="font-saveful-bold text-xl" style={{ color: palette.black }}>
                {title}
              </h2>
              {subtitle ? (
                <p className="mt-1 font-saveful text-sm" style={{ color: palette.stone }}>
                  {subtitle}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-black/5"
            >
              <X className="h-5 w-5" color={palette.midgray} />
            </button>
          </div>
        ) : null}
        {children}
      </div>
    </div>,
    document.body,
  );
}
