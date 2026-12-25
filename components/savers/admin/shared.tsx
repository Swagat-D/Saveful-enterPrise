"use client";

/**
 * PF4 shared building blocks: the reason field and reason dialog (every admin write needs a reason of 3–500
 * characters, CONTRACT §E PB2), admin error copy (branch on `code`, then status), table helpers and input parsing.
 */
import type { ReactNode } from "react";
import { useId } from "react";
import { Modal } from "@/components/consolidated/Modal";
import { Button } from "@/components/ui/button";
import { Field, StatusPill, type ChipTone } from "@/components/savers/ui";
import { ADMIN_COMMON } from "@/components/savers/admin/copy";
import { getSaversError, saversErrorMessage } from "@/lib/savers/errors";
import { formatInZone } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

/** svforb reason rule (CONTRACT §E PB2): 3–500 characters after trimming. */
export const REASON_MIN = 3;
export const REASON_MAX = 500;

export function isReasonValid(reason: string) {
  const length = reason.trim().length;
  return length >= REASON_MIN && length <= REASON_MAX;
}

/**
 * Admin rows carry no site timezone (CONTRACT §E); PB2 reports in Melbourne dates by default, so admin screens show
 * times there. See the PF4 report question.
 */
export const ADMIN_TIMEZONE = "Australia/Melbourne";

export function adminDateTime(iso: string | null | undefined, timeZone = ADMIN_TIMEZONE) {
  return iso ? formatInZone(iso, timeZone, "dateTime") : "–";
}

export function adminDate(iso: string | null | undefined, timeZone = ADMIN_TIMEZONE) {
  return iso ? formatInZone(iso, timeZone, "dateYear") : "–";
}

/** Text from an enum value the contract does not enumerate ("CANCELLED_BY_ADMIN" → "Cancelled by admin"). */
export function humanise(value: string | null | undefined) {
  if (!value) return "–";
  const text = value.replaceAll("_", " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Parses a typed percentage ("20", "1.75") into basis points for the API; null when not 0–100 with ≤ 2 decimals. */
export function parsePercentToBps(text: string): number | null {
  const t = text.replace(/[%\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [whole, frac = ""] = t.split(".");
  const bps = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return bps <= 10000 ? bps : null;
}

/** Basis points from the API as the editor's percentage text (2000 → "20", 175 → "1.75"). Display only. */
export function bpsToPercentText(bps: number | null | undefined): string {
  if (bps === null || bps === undefined) return "";
  const whole = Math.trunc(bps / 100);
  const frac = String(bps % 100).padStart(2, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : String(whole);
}

/** Minor units from the API as the editor's amount text (30 → "0.30"). Display only. */
export function minorToAmountText(minor: number | null | undefined): string {
  if (minor === null || minor === undefined) return "";
  return `${Math.trunc(minor / 100)}.${String(minor % 100).padStart(2, "0")}`;
}

/** Positive whole number from a text input, or null. */
export function parseWhole(text: string): number | null {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n > 0 ? n : null;
}

/** Copy for an admin write/read failure. `conflict` is the screen's message for a 409 without a §I code. */
export function adminErrorMessage(error: unknown, conflict: string = ADMIN_COMMON.conflict): string {
  const e = getSaversError(error);
  if (e.code === "SAVERS_REASON_REQUIRED") return ADMIN_COMMON.reasonRequired;
  if (e.code === "SAVERS_REFUND_EXCEEDS_REMAINING") return ADMIN_COMMON.refundExceeds;
  if (e.code) return saversErrorMessage(error);
  if (e.status === 409) return conflict;
  if (e.status === 403) return ADMIN_COMMON.forbidden;
  if (e.status === 404) return ADMIN_COMMON.notFound;
  if (e.status === 400) return ADMIN_COMMON.invalid;
  return saversErrorMessage(error);
}

export function ReasonField({
  value,
  onChange,
  label = ADMIN_COMMON.reasonLabel,
  id,
}: {
  value: string;
  onChange: (next: string) => void;
  label?: string;
  id?: string;
}) {
  const generated = useId();
  const fieldId = id ?? generated;
  return (
    <Field label={label} htmlFor={fieldId} hint={ADMIN_COMMON.reasonHint}>
      <textarea
        id={fieldId}
        value={value}
        maxLength={REASON_MAX}
        rows={2}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-lg border border-[#DAD7CF] bg-white px-3 py-2 font-saveful text-sm text-[#1A1A1B] outline-none focus:border-savers-blue focus:ring-2 focus:ring-savers-blue/20"
      />
    </Field>
  );
}

/**
 * A modal for one admin write. The submit button stays disabled until the reason is valid and `canSubmit` holds.
 * Mount it only while open so its fields start fresh.
 */
export function ReasonDialog({
  title,
  body,
  submitLabel,
  reason,
  onReason,
  reasonLabel,
  canSubmit = true,
  busy,
  error,
  danger,
  onSubmit,
  onClose,
  children,
}: {
  title: string;
  body?: ReactNode;
  submitLabel: string;
  reason: string;
  onReason: (next: string) => void;
  reasonLabel?: string;
  canSubmit?: boolean;
  busy?: boolean;
  error?: string | null;
  danger?: boolean;
  onSubmit: () => void;
  onClose: () => void;
  children?: ReactNode;
}) {
  const ready = canSubmit && isReasonValid(reason) && !busy;
  return (
    <Modal visible onClose={busy ? () => undefined : onClose} title={title}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) onSubmit();
        }}
      >
        {body ? <div className="font-saveful text-sm text-[#4F4E4A]">{body}</div> : null}
        {children}
        <ReasonField value={reason} onChange={onReason} label={reasonLabel} />
        {error ? (
          <p role="alert" className="font-saveful text-sm text-savers-red">
            {error}
          </p>
        ) : null}
        <div className="mt-2 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            {ADMIN_COMMON.cancel}
          </Button>
          <Button type="submit" disabled={!ready} className={danger ? "!bg-savers-red hover:!brightness-110" : undefined}>
            {submitLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ─── Tables ────────────────────────────────────────────────────────────────────────────────────────

/** A column title; `right` for figures and row buttons, so they line up under it. */
export type AdminColumn = ReactNode | { label: ReactNode; right: true };
const isRight = (column: AdminColumn): column is { label: ReactNode; right: true } =>
  typeof column === "object" && column !== null && "right" in column;
export const right = (label: ReactNode): AdminColumn => ({ label, right: true });

export function AdminTable({ head, children, label }: { head: AdminColumn[]; children: ReactNode; label: string }) {
  return (
    <div className="overflow-x-auto">
      {/* Wide tables scroll sideways on small screens instead of squeezing their columns. */}
      <table
        className="w-full border-collapse font-saveful text-sm"
        style={{ minWidth: Math.max(560, head.length * 118) }}
        aria-label={label}
      >
        <thead>
          <tr>
            {head.map((cell, index) => (
              <th
                key={index}
                scope="col"
                className={cn(
                  "whitespace-nowrap px-3.5 py-2 font-saveful-semibold text-[10.5px] uppercase tracking-[0.1em] text-[#77727A]",
                  isRight(cell) ? "text-right" : "text-left",
                )}
              >
                {isRight(cell) ? cell.label : cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Td({
  children,
  className,
  strong,
  right: alignRight,
}: {
  children: ReactNode;
  className?: string;
  strong?: boolean;
  right?: boolean;
}) {
  return (
    <td
      className={cn(
        "border-t border-[#E6E2DA] px-3.5 py-[9px] align-middle text-[13px] leading-[1.35]",
        strong ? "font-saveful-semibold text-saveful-green" : "text-[#1D1B20]",
        alignRight && "whitespace-nowrap text-right tabular-nums",
        className,
      )}
    >
      {children}
    </td>
  );
}

export function EmptyRow({ span, children }: { span: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={span} className="border-t border-[#E6E2DA] !py-9 px-3.5 text-center font-saveful text-sm text-[#77727A]">
        {children}
      </td>
    </tr>
  );
}

/** Grey lines in the shape of the rows that are on their way. */
export function LoadingRows({ span, rows = 4 }: { span: number; rows?: number }) {
  return Array.from({ length: rows }, (_, row) => (
    <tr key={row} aria-hidden>
      {Array.from({ length: span }, (_, cell) => (
        <td key={cell} className="border-t border-[#E6E2DA] px-3.5 py-3">
          <span className={cn("block h-3 animate-pulse rounded bg-[#EFECE5] motion-reduce:animate-none", cell === 0 ? "w-4/5" : "w-3/5")} />
        </td>
      ))}
    </tr>
  ));
}

export function rowButton(danger?: boolean) {
  return cn(
    "inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-[8px] border px-3 font-saveful-semibold text-xs transition disabled:opacity-40",
    danger
      ? "border-[#F2C7C2] bg-white text-savers-red hover:bg-[#FDF0EE]"
      : "border-[#D9D4CA] bg-white text-[#1D1B20] hover:bg-[#F7F5F0]",
  );
}

export function Pill({ tone, children }: { tone: ChipTone; children: ReactNode }) {
  return <StatusPill tone={tone}>{children}</StatusPill>;
}
