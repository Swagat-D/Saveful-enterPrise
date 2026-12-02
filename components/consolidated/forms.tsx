"use client";

import { useEffect, useRef, useState } from "react";
import type { DashboardContribution, Recurrence } from "@/lib/consolidated/types";
import { formatKg } from "@/lib/consolidated/utils";
import { palette } from "@/lib/ui/palette";
import { Icon } from "@/components/consolidated/Icon";
import { Modal } from "@/components/consolidated/Modal";
import { QuantityInput } from "@/components/consolidated/parts";
import { ActionButton as Button, Chip, T, cc, inputClass } from "@/components/consolidated/ui";

// ─── Receipt sheet ───────────────────────────────────────────────────────────

type ReceiptMode = "RECEIVED" | "ADJUST" | "NOT_RECEIVED";

const RECEIPT_OPTIONS: { value: ReceiptMode; title: string; body: string; icon: string; color: string; bg: string }[] = [
  { value: "RECEIVED", title: "Received", body: "Everything arrived as listed", icon: "checkmark-circle", color: palette.kale, bg: cc.tint },
  { value: "ADJUST", title: "Adjust quantity", body: "Less arrived than was listed", icon: "create", color: palette.primary, bg: palette.creme3 },
  { value: "NOT_RECEIVED", title: "Not received", body: "Nothing arrived from this site", icon: "close-circle", color: palette.danger, bg: cc.dangerBg },
];

/** Received / Adjust quantity / Not received, for food that reached the shared point. */
export function ReceiptSheet({
  contribution,
  onClose,
  onSubmit,
}: {
  contribution: DashboardContribution | null;
  onClose: () => void;
  onSubmit: (payload: {
    status: "RECEIVED" | "NOT_RECEIVED";
    items?: { itemId?: number | null; foodItemId: number; verifiedQtyKg: number }[];
    note?: string;
  }) => Promise<void>;
}) {
  const [submitting, setSubmitting] = useState(false);
  const lock = useRef(false);
  const [mode, setMode] = useState<ReceiptMode>("RECEIVED");
  const [qtys, setQtys] = useState<Record<number, number>>({});
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!contribution) return;
    const next: Record<number, number> = {};
    contribution.items.forEach((item) => {
      next[item.foodItemId] = item.verifiedQtyKg ?? item.submittedQtyKg;
    });
    setQtys(next);
    setMode("RECEIVED");
    setNote("");
  }, [contribution]);

  const listed = (contribution?.items || []).reduce((sum, item) => sum + Number(item.submittedQtyKg || 0), 0);
  const adjusted = (contribution?.items || []).reduce((sum, item) => sum + (qtys[item.foodItemId] ?? 0), 0);

  const submit = async () => {
    if (!contribution || lock.current) return;
    lock.current = true;
    setSubmitting(true);
    try {
      if (mode === "NOT_RECEIVED") {
        await onSubmit({ status: "NOT_RECEIVED", note: note.trim() || undefined });
        return;
      }
      if (mode === "ADJUST") {
        await onSubmit({
          status: "RECEIVED",
          items: contribution.items.map((item) => ({
            itemId: item.itemId,
            foodItemId: item.foodItemId,
            verifiedQtyKg: qtys[item.foodItemId] ?? 0,
          })),
          note: note.trim() || undefined,
        });
        return;
      }
      await onSubmit({ status: "RECEIVED", note: note.trim() || undefined });
    } finally {
      lock.current = false;
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible={contribution != null}
      onClose={onClose}
      title="What arrived?"
      subtitle={contribution ? `${contribution.site.name} · ${formatKg(listed)} kg listed` : undefined}
    >
      <div className="flex flex-col gap-3">
        {RECEIPT_OPTIONS.map((option) => {
          const on = mode === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setMode(option.value)}
              className="flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left"
              style={{ borderColor: on ? option.color : cc.hairline, backgroundColor: on ? option.bg : palette.white, borderWidth: on ? 1.5 : 1 }}
            >
              <Icon name={option.icon} size={22} color={on ? option.color : palette.stone} />
              <div className="min-w-0 flex-1">
                <T variant="bodyBold" color={on ? option.color : palette.black}>
                  {option.title}
                </T>
                <T variant="meta" color={palette.stone}>
                  {option.body}
                </T>
              </div>
              <span className="flex h-5 w-5 items-center justify-center rounded-full border-2" style={{ borderColor: on ? option.color : "#C9C2B4" }}>
                {on ? <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: option.color }} /> : null}
              </span>
            </button>
          );
        })}

        {mode === "ADJUST" && contribution ? (
          <div className="flex flex-col gap-3 rounded-2xl p-3.5" style={{ backgroundColor: cc.muted }}>
            {contribution.items.map((item) => (
              <QuantityInput
                key={item.foodItemId}
                label={`${item.name} · listed ${formatKg(item.submittedQtyKg)} kg`}
                value={qtys[item.foodItemId] ?? 0}
                max={item.submittedQtyKg}
                onChange={(value) => setQtys((prev) => ({ ...prev, [item.foodItemId]: value }))}
              />
            ))}
            <T variant="meta" color={palette.stone}>
              Verified {formatKg(adjusted)} of {formatKg(listed)} kg. It can&apos;t be more than was listed.
            </T>
          </div>
        ) : null}

        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder={mode === "NOT_RECEIVED" ? "What happened? (optional)" : "Note (optional)"}
          className={`${inputClass} min-h-20`}
        />
        <Button label="Save" icon="checkmark" onPress={() => void submit()} loading={submitting} />
      </div>
    </Modal>
  );
}

// ─── Recurrence picker ───────────────────────────────────────────────────────

const WEEKDAYS = [
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
  { value: 7, label: "Sun" },
];

const MODES: { value: Recurrence; label: string }[] = [
  { value: "ONE_OFF", label: "One-off" },
  { value: "DAILY", label: "Daily" },
  { value: "WEEKLY", label: "Weekly" },
  { value: "SELECTED_WEEKDAYS", label: "Weekdays" },
  { value: "CUSTOM_DATES", label: "Custom dates" },
];

export function prettyDateKey(key: string) {
  if (!key) return "";
  const date = new Date(`${key}T12:00:00Z`);
  return Number.isNaN(date.getTime())
    ? key
    : date.toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** Opens the browser's date picker from a styled field. */
function openPicker(input: HTMLInputElement | null) {
  if (!input) return;
  try {
    input.showPicker();
  } catch {
    input.focus();
    input.click();
  }
}

export function DateField({
  label,
  value,
  placeholder,
  onChange,
  onClear,
  min,
  icon = "calendar-outline",
  type = "date",
}: {
  label: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  onClear?: () => void;
  min?: string;
  icon?: string;
  type?: "date" | "time";
}) {
  const ref = useRef<HTMLInputElement>(null);
  const shown = value ? (type === "date" ? prettyDateKey(value) : value) : placeholder;
  return (
    <div
      className="relative flex min-h-[56px] flex-1 cursor-pointer items-center gap-2.5 rounded-[14px] border bg-white px-3.5 py-2"
      style={{ borderColor: cc.hairline }}
      onClick={() => openPicker(ref.current)}
    >
      <Icon name={icon} size={18} color={palette.kale} />
      <div className="min-w-0 flex-1">
        <T variant="meta" color={palette.stone}>
          {label}
        </T>
        <T variant="bodyBold" color={value ? palette.black : palette.stone} clamp={1}>
          {shown}
        </T>
      </div>
      {onClear ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onClear();
          }}
          aria-label={`Clear ${label}`}
          className="relative z-10"
        >
          <Icon name="close-circle" size={16} color={palette.stone} />
        </button>
      ) : null}
      <input
        ref={ref}
        type={type}
        value={value}
        min={min}
        aria-label={label}
        onChange={(event) => onChange(event.target.value)}
        className="pointer-events-none absolute bottom-0 left-4 h-px w-px opacity-0"
        tabIndex={-1}
      />
    </div>
  );
}

export function RecurrencePicker(props: {
  recurrence: Recurrence;
  onRecurrence: (value: Recurrence) => void;
  startDate: string;
  endDate: string;
  onStartDate: (value: string) => void;
  onEndDate: (value: string) => void;
  daysOfWeek: number[];
  onDays: (days: number[]) => void;
  customDates: string[];
  onCustomDates: (dates: string[]) => void;
}) {
  const customRef = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {MODES.map((mode) => (
          <Chip key={mode.value} label={mode.label} selected={mode.value === props.recurrence} onPress={() => props.onRecurrence(mode.value)} />
        ))}
      </div>

      {props.recurrence !== "CUSTOM_DATES" ? (
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <DateField
            label={props.recurrence === "ONE_OFF" ? "Date" : "Starts"}
            value={props.startDate}
            placeholder="Select date"
            onChange={props.onStartDate}
          />
          {props.recurrence !== "ONE_OFF" ? (
            <DateField
              label="Ends (optional)"
              value={props.endDate}
              placeholder="No end date"
              min={props.startDate || undefined}
              onChange={props.onEndDate}
              onClear={props.endDate ? () => props.onEndDate("") : undefined}
            />
          ) : null}
        </div>
      ) : null}

      {props.recurrence === "WEEKLY" || props.recurrence === "SELECTED_WEEKDAYS" ? (
        <div>
          <T variant="meta" color={palette.stone} className="mb-2">
            {props.recurrence === "WEEKLY" ? "Repeat every week on" : "Repeat on these days"}
          </T>
          <div className="flex gap-1.5">
            {WEEKDAYS.map((day) => {
              const on = props.daysOfWeek.includes(day.value);
              return (
                <button
                  key={day.value}
                  type="button"
                  aria-pressed={on}
                  aria-label={day.label}
                  onClick={() => {
                    if (props.recurrence === "WEEKLY") {
                      props.onDays([day.value]);
                      return;
                    }
                    props.onDays(on ? props.daysOfWeek.filter((value) => value !== day.value) : [...props.daysOfWeek, day.value].sort());
                  }}
                  className="flex h-11 flex-1 items-center justify-center rounded-full border font-saveful-semibold text-[15px]"
                  style={{ borderColor: palette.primary, backgroundColor: on ? palette.primary : palette.white, color: on ? "#fff" : palette.primary }}
                >
                  {day.label.slice(0, 2)}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {props.recurrence === "CUSTOM_DATES" ? (
        <div className="flex flex-col gap-3">
          <div className="relative self-start">
            <button
              type="button"
              onClick={() => openPicker(customRef.current)}
              className="inline-flex items-center gap-1.5 rounded-full border border-dashed px-3.5 py-2"
              style={{ borderColor: palette.kale }}
            >
              <Icon name="add-circle" size={18} color={palette.kale} />
              <T variant="bodyBold" as="span" color={palette.kale}>
                Add a date
              </T>
            </button>
            <input
              ref={customRef}
              type="date"
              aria-label="Add a date"
              tabIndex={-1}
              className="pointer-events-none absolute bottom-0 left-4 h-px w-px opacity-0"
              onChange={(event) => {
                const key = event.target.value;
                if (key && !props.customDates.includes(key)) props.onCustomDates([...props.customDates, key].sort());
                event.target.value = "";
              }}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {props.customDates.map((date) => (
              <button
                key={date}
                type="button"
                onClick={() => props.onCustomDates(props.customDates.filter((value) => value !== date))}
                aria-label={`Remove ${prettyDateKey(date)}`}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5"
                style={{ backgroundColor: palette.creme3 }}
              >
                <T variant="meta" as="span" color={palette.primary}>
                  {prettyDateKey(date)}
                </T>
                <Icon name="close" size={13} color={palette.primary} />
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

// ─── Site / person multi-select ──────────────────────────────────────────────

export type SelectOption = { id: number; name: string; hint?: string; locked?: boolean };

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || "")).toUpperCase() || "·";
}

function hintColor(hint: string) {
  const text = hint.toLowerCase();
  if (text.includes("declined")) return palette.danger;
  if (text.includes("invited") || text.includes("waiting") || text.includes("will be invited")) return cc.warnText;
  if (text.includes("taking part")) return palette.kale;
  return palette.stone;
}

export function SiteMultiSelect({
  options,
  selected,
  onChange,
  emptyText = "No sites available",
  kind = "site",
}: {
  options: SelectOption[];
  selected: number[];
  onChange: (ids: number[]) => void;
  emptyText?: string;
  kind?: "site" | "person";
}) {
  if (!options.length) {
    return (
      <div className="rounded-2xl p-4" style={{ backgroundColor: cc.muted }}>
        <T variant="bodySmall" color={palette.stone}>
          {emptyText}
        </T>
      </div>
    );
  }
  const selectable = options.filter((option) => !option.locked).map((option) => option.id);
  const allOn = selectable.every((id) => selected.includes(id));
  return (
    <div className="overflow-hidden rounded-2xl border bg-white" style={{ borderColor: cc.hairline }}>
      {options.length > 2 ? (
        <button
          type="button"
          className="flex w-full items-center justify-between px-4 py-2.5"
          style={{ borderBottom: `1px solid ${cc.hairline}`, backgroundColor: cc.muted }}
          onClick={() => {
            const locked = options.filter((option) => option.locked && selected.includes(option.id)).map((option) => option.id);
            onChange(allOn ? locked : [...new Set([...locked, ...selectable])]);
          }}
        >
          <T variant="meta" as="span" color={palette.stone}>
            {selected.length} of {options.length} selected
          </T>
          <T variant="bodyBold" as="span" color={palette.primary}>
            {allOn ? "Clear" : "Select all"}
          </T>
        </button>
      ) : null}
      {options.map((option, index) => {
        const on = selected.includes(option.id);
        return (
          <button
            key={option.id}
            type="button"
            role="checkbox"
            aria-checked={on}
            aria-disabled={option.locked}
            onClick={() => {
              if (option.locked) return;
              onChange(on ? selected.filter((id) => id !== option.id) : [...selected, option.id]);
            }}
            className="flex w-full items-center gap-3 px-4 py-3 text-left"
            style={{
              borderBottom: index === options.length - 1 ? undefined : `1px solid ${cc.hairline}`,
              backgroundColor: on ? cc.tint : undefined,
              cursor: option.locked ? "default" : "pointer",
            }}
          >
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
              style={{ backgroundColor: on ? palette.kale : cc.tintStrong }}
            >
              {kind === "site" ? (
                <Icon name="storefront-outline" size={16} color={on ? "#fff" : palette.kale} />
              ) : (
                <span className="font-saveful-bold text-xs" style={{ color: on ? "#fff" : palette.kale }}>
                  {initials(option.name)}
                </span>
              )}
            </span>
            <div className="min-w-0 flex-1">
              <T variant="bodyBold" clamp={1}>
                {option.name}
              </T>
              {option.hint ? (
                <T variant="meta" color={hintColor(option.hint)}>
                  {option.hint}
                </T>
              ) : null}
            </div>
            {option.locked ? (
              <Icon name="lock-closed" size={16} color={palette.stone} />
            ) : (
              <span
                className="flex h-6 w-6 items-center justify-center rounded-md border-2"
                style={{ borderColor: on ? palette.kale : "#C9C2B4", backgroundColor: on ? palette.kale : "#fff" }}
              >
                {on ? <Icon name="checkmark" size={14} color="#fff" strokeWidth={3} /> : null}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function UserMultiSelect(props: { options: SelectOption[]; selected: number[]; onChange: (ids: number[]) => void; emptyText?: string }) {
  return <SiteMultiSelect {...props} kind="person" emptyText={props.emptyText || "No people available"} />;
}
