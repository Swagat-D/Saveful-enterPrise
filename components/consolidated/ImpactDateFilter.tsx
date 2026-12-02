"use client";

import { palette } from "@/lib/ui/palette";
import { Chip, T } from "@/components/consolidated/ui";
import { DateField } from "@/components/consolidated/forms";

export type ImpactFilter = { mode: "all_time" | "custom"; startDate?: string; endDate?: string };

export function toApiDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const PRESET_DAYS = [7, 30, 90] as const;

/** Inclusive of today, so "7 days" covers today plus the six before it. */
function presetRange(days: number) {
  const end = new Date();
  const start = new Date();
  start.setDate(start.getDate() - (days - 1));
  return { startDate: toApiDate(start), endDate: toApiDate(end) };
}

function isPreset(filter: ImpactFilter, days: number) {
  if (filter.mode !== "custom") return false;
  const range = presetRange(days);
  return filter.startDate === range.startDate && filter.endDate === range.endDate;
}

/** All time, the last 7 / 30 / 90 days, or a custom range (the app's ImpactDateFilter). */
export function ImpactDateFilter({ filter, onChange }: { filter: ImpactFilter; onChange: (next: ImpactFilter) => void }) {
  const preset = PRESET_DAYS.find((days) => isPreset(filter, days));
  const custom = filter.mode === "custom" && !preset;
  return (
    <div className="flex flex-col gap-2.5">
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        <Chip label="All time" selected={filter.mode === "all_time"} onPress={() => onChange({ mode: "all_time" })} />
        {PRESET_DAYS.map((days) => (
          <Chip key={days} label={`Last ${days} days`} selected={preset === days} onPress={() => onChange({ mode: "custom", ...presetRange(days) })} />
        ))}
        <Chip
          label="Custom"
          icon="calendar-outline"
          selected={custom}
          onPress={() => onChange({ mode: "custom", startDate: filter.startDate || presetRange(30).startDate, endDate: filter.endDate || toApiDate(new Date()) })}
        />
      </div>
      {custom ? (
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <DateField label="From" value={filter.startDate || ""} placeholder="Select" onChange={(value) => onChange({ ...filter, mode: "custom", startDate: value })} />
          <DateField label="To" value={filter.endDate || ""} placeholder="Select" min={filter.startDate} onChange={(value) => onChange({ ...filter, mode: "custom", endDate: value })} />
        </div>
      ) : null}
      {custom && filter.startDate && filter.endDate && filter.startDate > filter.endDate ? (
        <T variant="meta" color={palette.danger}>
          The start date must be before the end date.
        </T>
      ) : null}
    </div>
  );
}
