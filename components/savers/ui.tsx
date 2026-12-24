"use client";

/**
 * Saveful Savers web building blocks. They compose the business kit (`components/business/kit.tsx`) and keep the
 * Savers colours (docs/savers/DESIGN.md): Savers blue for section markers, figures and selection; green for done /
 * collected; orange tint for waiting; red only for refunds, failures, no-shows and recalls.
 */
import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ChevronRight, Info, RotateCw } from "lucide-react";
import { Modal } from "@/components/consolidated/Modal";
import { Button } from "@/components/ui/button";
import { surface } from "@/components/business/kit";
import type { ChipTone } from "@/lib/savers/listingStatus";
import { saversCopy } from "@/lib/savers/copy";
import { cn } from "@/lib/utils";

export type { ChipTone };

// ─── Page frame ────────────────────────────────────────────────────────────────────────────────────

export function SaversPage({
  title,
  subtitle,
  back,
  actions,
  children,
  width = "default",
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  back?: { href: string; label: string };
  actions?: ReactNode;
  children: ReactNode;
  width?: "narrow" | "default" | "wide";
}) {
  const max = width === "narrow" ? "max-w-3xl" : width === "wide" ? "max-w-[1200px]" : "max-w-5xl";
  return (
    <div className={cn("mx-auto flex w-full flex-col gap-5 px-4 py-6 sm:px-6", max)}>
      {back ? (
        <Link
          href={back.href}
          className="inline-flex w-fit items-center gap-1 font-saveful text-sm text-[#6B6A65] hover:text-[#1A1A1B]"
        >
          <ChevronRight className="h-4 w-4 rotate-180" aria-hidden />
          {back.label}
        </Link>
      ) : null}
      <header className={cn(surface, "flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between")}>
        <div className="min-w-0">
          <h1 className="font-saveful-bold text-2xl text-[#1A1A1B]">{title}</h1>
          {subtitle ? <p className="mt-1 font-saveful text-sm text-[#6B6A65]">{subtitle}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </header>
      {children}
    </div>
  );
}

/** A card with the Savers-blue section marker (D01–D03 "| SALES BY WEEK"). */
export function SaversSection({
  title,
  action,
  children,
  className,
  flush = false,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  flush?: boolean;
}) {
  return (
    <section className={cn(surface, "flex min-w-0 flex-col", className)}>
      {title ? (
        <div className="flex items-center justify-between gap-3 border-b border-[#EFEDE7] px-5 py-3.5">
          <h2 className="flex items-center gap-2.5 font-saveful-semibold text-[13px] uppercase tracking-[0.12em] text-[#1A1A1B]">
            <span className="h-4 w-[3px] rounded-full bg-savers-blue" aria-hidden />
            {title}
          </h2>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      ) : null}
      <div className={flush ? "" : "p-5"}>{children}</div>
    </section>
  );
}

// ─── Status ────────────────────────────────────────────────────────────────────────────────────────

const PILL: Record<ChipTone, string> = {
  done: "bg-savers-green-tint text-savers-green",
  todo: "bg-[#F1F0EB] text-[#4F4E4A]",
  verify: "bg-savers-orange-tint text-[#8A4B00]",
  danger: "bg-[#FBE9E7] text-savers-red",
};

/** Status pill: always text, never colour alone (PF6 accessibility). */
export function StatusPill({ tone, children }: { tone: ChipTone; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 font-saveful-semibold text-xs", PILL[tone])}>
      {children}
    </span>
  );
}

export function SaversNotice({
  tone = "info",
  title,
  body,
  action,
}: {
  tone?: "info" | "success" | "warning" | "danger";
  title: ReactNode;
  body?: ReactNode;
  action?: ReactNode;
}) {
  const tones = {
    info: "border-savers-blue-mid bg-savers-blue-tint text-[#0B3D78]",
    success: "border-[#CFE3D7] bg-savers-green-tint text-savers-green",
    warning: "border-[#F0DDB8] bg-savers-orange-tint text-[#7A4B0C]",
    danger: "border-[#F2C7C2] bg-[#FDF0EE] text-savers-red",
  } as const;
  const Icon = tone === "danger" || tone === "warning" ? AlertTriangle : Info;
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn("flex flex-col gap-3 rounded-xl border px-4 py-3 sm:flex-row sm:items-center", tones[tone])}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <div className="min-w-0">
          <p className="font-saveful-semibold text-sm">{title}</p>
          {body ? <p className="mt-0.5 font-saveful text-sm opacity-90">{body}</p> : null}
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function SaversError({ message, onRetry, className }: { message: string; onRetry?: () => void; className?: string }) {
  return (
    <div className={cn(surface, "flex flex-col items-center gap-3 px-6 py-10 text-center", className)} role="alert">
      <AlertTriangle className="h-6 w-6 text-savers-red" aria-hidden />
      <p className="max-w-md font-saveful text-sm text-[#4F4E4A]">{message}</p>
      {onRetry ? (
        <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
          <RotateCw className="mr-1.5 h-3.5 w-3.5" aria-hidden />
          {saversCopy.retry}
        </Button>
      ) : null}
    </div>
  );
}

export function SaversLoading({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn(surface, "flex flex-col gap-4 p-5", className)} aria-busy="true" aria-live="polite">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="space-y-2">
          <span className="block h-3.5 w-2/5 animate-pulse rounded bg-[#F1F0EB]" />
          <span className="block h-3 w-3/5 animate-pulse rounded bg-[#F6F5F1]" />
        </div>
      ))}
    </div>
  );
}

// ─── Form controls ─────────────────────────────────────────────────────────────────────────────────

export const inputClass =
  "h-10 w-full rounded-lg border border-[#DAD7CF] bg-white px-3 font-saveful text-sm text-[#1A1A1B] outline-none transition focus:border-savers-blue focus:ring-2 focus:ring-savers-blue/20 disabled:bg-[#F7F6F2] disabled:text-[#8A8984] aria-[invalid=true]:border-savers-red";

export function Field({
  label,
  required,
  optional,
  hint,
  error,
  htmlFor,
  children,
}: {
  label: ReactNode;
  required?: boolean;
  optional?: string;
  hint?: ReactNode;
  error?: string | null;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="font-saveful-semibold text-sm text-[#1A1A1B]">
        {label}
        {required ? <span className="ml-0.5 text-savers-red"> *</span> : null}
        {optional ? <span className="ml-1 font-saveful text-[#8A8984]">{optional}</span> : null}
      </label>
      {children}
      {hint && !error ? <p className="font-saveful text-xs text-[#6B6A65]">{hint}</p> : null}
      {error ? (
        <p className="font-saveful text-xs text-savers-red" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function Checkbox({
  checked,
  onChange,
  label,
  hint,
  disabled,
  id,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
  id?: string;
}) {
  return (
    <label className={cn("flex items-start gap-3", disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer")}>
      <input
        id={id}
        type="checkbox"
        className="mt-0.5 h-4 w-4 shrink-0 accent-[#0060C7]"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="min-w-0">
        <span className="block font-saveful text-sm text-[#1A1A1B]">{label}</span>
        {hint ? <span className="mt-0.5 block font-saveful text-xs text-[#6B6A65]">{hint}</span> : null}
      </span>
    </label>
  );
}

/** Chip group (Food type, Food date, allergens): one or many selected, Savers blue when on. */
export function ChipGroup<V extends string>({
  options,
  value,
  onToggle,
  label,
}: {
  options: { key: V; label: string }[];
  value: V[];
  onToggle: (key: V) => void;
  label: string;
}) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
      {options.map((option) => {
        const on = value.includes(option.key);
        return (
          <button
            key={option.key}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(option.key)}
            className={cn(
              "rounded-full border px-3 py-1.5 font-saveful text-sm transition",
              on
                ? "border-savers-blue bg-savers-blue-tint text-savers-blue"
                : "border-[#DAD7CF] bg-white text-[#4F4E4A] hover:border-[#BDB9AF]",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

// ─── Dialogs ───────────────────────────────────────────────────────────────────────────────────────

/** A confirm dialog (never `window.confirm`). */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  cancelLabel = saversCopy.products.cancel,
  danger,
  busy,
  onConfirm,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  body?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
  children?: ReactNode;
}) {
  return (
    <Modal visible={open} onClose={busy ? () => undefined : onClose} title={title}>
      {body ? <div className="font-saveful text-sm text-[#4F4E4A]">{body}</div> : null}
      {children ? <div className="mt-4">{children}</div> : null}
      <div className="mt-6 flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
          {cancelLabel}
        </Button>
        <Button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className={danger ? "!bg-savers-red hover:!brightness-110" : undefined}
        >
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

// ─── Hooks ─────────────────────────────────────────────────────────────────────────────────────────

/**
 * Starts `load` after the effect commits, and again whenever `load` changes. Data fetching from an effect: state is
 * set inside the load (as with `fetch().then(setState)`), never synchronously in the effect body.
 */
export function useLoadEffect(load: () => unknown) {
  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);
}

/** Repeats `fn` every `ms` while the tab is visible (Collections: 15 s, ARCHITECTURE §7). */
export function usePolling(fn: () => void, ms: number, enabled = true) {
  const saved = useRef(fn);
  useEffect(() => {
    saved.current = fn;
  }, [fn]);
  useEffect(() => {
    if (!enabled) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") saved.current();
    }, ms);
    return () => window.clearInterval(id);
  }, [ms, enabled]);
}

/** A short-lived success message. */
export function useFlash(ms = 4000) {
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    if (!message) return;
    const id = window.setTimeout(() => setMessage(null), ms);
    return () => window.clearTimeout(id);
  }, [message, ms]);
  return [message, setMessage] as const;
}
