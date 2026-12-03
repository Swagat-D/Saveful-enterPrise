"use client";

/**
 * Make Food Count pieces ported from the app (MfcHeader, MfcSitePicker, BlockedDraftNotice,
 * OutcomeProgress, MfcListingBanner, MakeFoodCountCard, FoodImpactEntryCard, InsightsParts,
 * InsightsFilterCard).
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon, type IconName } from "@/components/consolidated/Icon";
import { Modal } from "@/components/consolidated/Modal";
import { WhiteSelect } from "@/components/consolidated/PlacesSearchInput";
import { ProgressBar } from "@/components/consolidated/ui";
import { MfcArt, resolveMfcArt } from "@/components/mfc/MfcArt";
import { MfcCta, MfcNotice } from "@/components/mfc/ui";
import { MFC, MFC_DESTINATIONS, MFC_IMPACT_COLORS, MFC_PATHWAY_ALIASES } from "@/lib/mfc/constants";
import { useMfcGate, useMfcSites, useMounted, type MfcSiteOption } from "@/lib/mfc/hooks";
import {
  getInsightsOptions,
  MFC_PERIOD_PRESETS,
  useMfcInsightsStore,
  type MfcFilterKey,
} from "@/lib/mfc/insightsStore";
import { MFC_BANNER_TEXT } from "@/lib/mfc/listing";
import { currentUserId, MFC_WRITE_BLOCK_MESSAGE, selectHasOpenDraft, useMakeFoodCountStore } from "@/lib/mfc/store";
import { describeOutcome, formatKg, OUTCOME_STEPS } from "@/lib/mfc/summary";
import type { InsightsCategoryRow, InsightsDestination, KindOutcome } from "@/lib/mfc/types";
import { palette } from "@/lib/ui/palette";
import { cn } from "@/lib/utils";
import { bizPath } from "@/lib/businessPaths";

export const MFC_BASE = "/business/food-count";

// ─── Header + site switcher ──────────────────────────────────────────────────

/** Page header: back, title and the site this record is for (switchable until the record exists). */
export function MfcHeader({
  title = "Make Food Count",
  showSite = true,
  backHref,
  showBack = true,
}: {
  title?: string;
  showSite?: boolean;
  backHref?: string;
  showBack?: boolean;
}) {
  const router = useRouter();
  const siteId = useMakeFoodCountStore((state) => state.siteId);
  const recordId = useMakeFoodCountStore((state) => state.recordId);
  const { sites } = useMfcSites();
  const [pickerOpen, setPickerOpen] = useState(false);

  const current = (siteId != null ? sites.find((site) => site.id === siteId) : null) ?? (sites.length === 1 ? sites[0] : null);
  const canSwitch = sites.length > 1 && recordId == null;
  const siteName = showSite ? current?.name ?? (canSwitch ? "Choose site" : null) : null;

  const onBack = () => {
    if (backHref) router.push(backHref);
    else if (window.history.length > 1) router.back();
    else router.push(bizPath("/business/home"));
  };

  const pill = "inline-flex h-10 max-w-full items-center gap-1.5 rounded-xl border bg-white px-3.5 shadow-sm";

  return (
    <>
      <header className="flex flex-col gap-3">
        {showBack ? <button
          type="button"
          onClick={onBack}
          className="-ml-1 inline-flex items-center gap-1 self-start rounded-lg px-1 py-0.5 font-saveful-semibold text-sm transition hover:bg-black/[0.04]"
          style={{ color: palette.stone }}
        >
          <Icon name="chevron-back" size={16} color={palette.stone} />
          Back
        </button> : null}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <h1 className="min-w-0 break-words font-saveful-bold text-[26px] leading-tight sm:text-3xl" style={{ color: palette.black }}>
            {title}
          </h1>
          {siteName ? (
            canSwitch ? (
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                aria-label={`Site: ${siteName}. Change site`}
                className={cn(pill, "self-start transition hover:bg-[#FAF9F6] sm:self-auto")}
                style={{ borderColor: MFC.panelBorder }}
              >
                <Icon name="location-outline" size={15} color={MFC.purple} />
                <span className="truncate font-saveful-semibold text-sm" style={{ color: palette.black }}>
                  {siteName}
                </span>
                <Icon name="chevron-down" size={14} color={palette.stone} />
              </button>
            ) : (
              <span className={cn(pill, "self-start sm:self-auto")} style={{ borderColor: MFC.panelBorder }} aria-label={`Site: ${siteName}`}>
                <Icon name="location-outline" size={15} color={MFC.purple} />
                <span className="truncate font-saveful-semibold text-sm" style={{ color: palette.black }}>
                  {siteName}
                </span>
              </span>
            )
          ) : null}
        </div>
      </header>
      <MfcSitePicker
        visible={pickerOpen}
        sites={sites}
        selectedId={current?.id ?? null}
        onSelect={(id) => {
          // The choice belongs to this account: another account signing in on this browser won't inherit it.
          useMakeFoodCountStore.setState({ siteId: id, ownerUserId: currentUserId() });
          setPickerOpen(false);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </>
  );
}

export function MfcSitePicker({
  visible,
  sites,
  selectedId,
  onSelect,
  onClose,
}: {
  visible: boolean;
  sites: MfcSiteOption[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} onClose={onClose} title="Choose a site">
      <div role="radiogroup" className="flex flex-col">
        {sites.map((site) => {
          const on = site.id === selectedId;
          return (
            <button
              key={site.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onSelect(site.id)}
              className="flex min-h-12 items-center gap-3 border-b px-1 py-3 text-left last:border-b-0 hover:bg-black/[0.02]"
              style={{ borderColor: MFC.divider }}
            >
              <span className="line-clamp-2 flex-1 font-saveful-semibold text-[15px]" style={{ color: on ? palette.primary : palette.black }}>
                {site.name}
              </span>
              {on ? <Icon name="checkmark" size={20} color={palette.primary} /> : null}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

// ─── Notices ─────────────────────────────────────────────────────────────────

/**
 * Shown when the server refuses the open draft: retrying can't help, so it says so plainly and
 * offers the way out — close the draft in this browser (the server copy is untouched).
 */
export function BlockedDraftNotice({ onClosed }: { onClosed: () => void }) {
  const block = useMakeFoodCountStore((state) => state.writeBlocked);
  if (!block) return null;
  return (
    <MfcNotice
      tone="danger"
      icon={block === "missing" ? "alert-circle" : "lock-closed"}
      title={MFC_WRITE_BLOCK_MESSAGE[block]}
      body={
        block === "forbidden"
          ? "Ask someone who works at this site to finish it. Close it here to keep recording your own food."
          : block === "unpaid"
            ? "Your draft stays in this browser. Once Make Food Count is on your plan, come back and it will save."
            : "Close it here, then start a new record."
      }
    >
      <MfcCta
        label="Close this draft"
        variant="secondary"
        compact
        className="self-start"
        onPress={() => {
          useMakeFoodCountStore.getState().clearDraft();
          onClosed();
        }}
      />
    </MfcNotice>
  );
}

/** Eligible → Listed → Claimed → Collected for one listing kind. Nothing until something was listed. */
export function OutcomeProgress({ outcome, label }: { outcome: KindOutcome | null | undefined; label: string }) {
  const summary = describeOutcome(outcome);
  if (!summary) return null;
  const color = summary.tone === "warn" ? "#94500A" : summary.tone === "good" ? palette.kale : palette.black;
  const barColor = summary.tone === "warn" ? palette.orange : palette.kale;
  return (
    <div
      className="flex flex-col gap-1.5"
      aria-label={`${label}: ${summary.text}. Step ${summary.step + 1} of ${OUTCOME_STEPS.length}, ${OUTCOME_STEPS[summary.step]}`}
    >
      <ProgressBar value={summary.step} total={OUTCOME_STEPS.length - 1} color={barColor} />
      <div className="flex justify-between gap-1">
        {OUTCOME_STEPS.map((step, index) => (
          <span
            key={step}
            className={cn("truncate font-saveful text-[12px]", index === summary.step && "font-saveful-bold")}
            style={{ color: index <= summary.step ? palette.black : palette.stone }}
          >
            {step}
          </span>
        ))}
      </div>
      <p className="font-saveful text-sm" style={{ color }}>
        {summary.text}
      </p>
    </div>
  );
}

/** Green banner on step 1 of the listing form when it was opened from Make Food Count. */
export function MfcListingBanner() {
  return (
    <div role="note" className="rounded-xl border px-3.5 py-3" style={{ backgroundColor: MFC.greenBg, borderColor: MFC.greenBorder }}>
      <p className="font-saveful-semibold text-sm" style={{ color: palette.kale }}>
        {MFC_BANNER_TEXT}
      </p>
    </div>
  );
}

// ─── Home + Insights entry cards ─────────────────────────────────────────────

/** Home card: NEW pill, title and line, picture, "Record Food Waste →" and two shortcuts. */
export function MakeFoodCountCard({ className }: { className?: string }) {
  const mounted = useMounted();
  const { locked, hidden } = useMfcGate();
  const hasDraft = useMakeFoodCountStore(selectHasOpenDraft);
  const hasSources = useMakeFoodCountStore((state) => state.sources.length > 0);
  const selectedSource = useMakeFoodCountStore((state) => state.selectedSource);
  const continuing = mounted && hasDraft && hasSources;

  if (hidden) return null;
  const openHref = continuing ? `${bizPath(MFC_BASE)}/record${selectedSource ? `?source=${selectedSource}` : ""}` : bizPath(MFC_BASE);

  return (
    <section className={cn("min-w-0 overflow-hidden rounded-2xl border border-[#E7E4DC] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]", className)}>
      <div className="flex gap-3 p-4 sm:p-5">
        <div className="min-w-0 flex-1">
          <span className="inline-flex rounded-full px-2 py-0.5 font-saveful-semibold text-[11px] text-white" style={{ backgroundColor: palette.primary }}>
            New
          </span>
          <h2 className="mt-2 font-saveful-bold text-base" style={{ color: MFC.ink }}>
            Make Food Count
          </h2>
          {locked ? (
            <p className="mt-0.5 font-saveful-semibold text-sm" style={{ color: MFC.purple }}>
              Turn food insights into savings.
            </p>
          ) : null}
          <p className="mt-1 font-saveful text-sm" style={{ color: MFC.ink }}>
            {locked
              ? "Understand where food loss occurs, identify opportunities to reduce costs and track your improvements."
              : "Record food waste, understand where it comes from and choose the best next step."}
          </p>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/mfc/make-food-count-home.png" alt="" className="h-20 w-20 shrink-0 object-contain" />
      </div>
      <div className="flex items-center gap-2 px-4 pb-4 sm:px-5 sm:pb-5">
        {locked ? (
          <Link
            href={bizPath(MFC_BASE)}
            aria-label="Make Food Count is not on your plan. Discover Make Food Count"
            className="inline-flex min-h-10 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl px-4 font-saveful-semibold text-sm text-white shadow-sm transition hover:brightness-110"
            style={{ backgroundColor: MFC.purple }}
          >
            Discover Make Food Count
            <Icon name="arrow-forward" size={18} color="#fff" />
          </Link>
        ) : (
          <>
            <Link
              href={openHref}
              aria-label={continuing ? "Continue recording food waste" : "Record food waste"}
              className="inline-flex min-h-10 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl px-4 font-saveful-semibold text-sm text-white shadow-sm transition hover:brightness-110"
              style={{ backgroundColor: MFC.purple }}
            >
              {continuing ? "Continue recording" : "Record Food Waste"}
              <Icon name="arrow-forward" size={18} color="#fff" />
            </Link>
            <IconLink href={`${bizPath(MFC_BASE)}/records`} icon="receipt-outline" label="Recent records" tint={MFC.lilac} color={MFC.purple} />
            <IconLink href={`${bizPath(MFC_BASE)}/impact`} icon="pie-chart-outline" label="Food Tracking insights" tint={MFC.greenBg} color={MFC.greenText} />
          </>
        )}
      </div>
    </section>
  );
}

function IconLink({ href, icon, label, tint, color }: { href: string; icon: IconName; label: string; tint: string; color: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition hover:brightness-95"
      style={{ backgroundColor: tint }}
    >
      <Icon name={icon} size={19} color={color} />
    </Link>
  );
}

/** The way into Food Impact from Insights: icon, title and line, chevron. */
export function FoodImpactEntryCard({ href = `${bizPath(MFC_BASE)}/impact`, className }: { href?: string; className?: string }) {
  return (
    <Link
      href={href}
      aria-label="Food Impact. What was recorded, what was recovered, and where it went"
      className={cn("flex items-center gap-3 rounded-2xl border bg-white p-4 transition hover:brightness-[0.985]", className)}
      style={{ borderColor: MFC.panelBorder }}
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: MFC.purple }}>
        <Icon name="stats-chart" size={22} color="#fff" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-saveful-bold text-[15px]" style={{ color: MFC.ink }}>
            Food Impact
          </span>
          <span className="rounded-full px-2 py-0.5 font-saveful-semibold text-[11px]" style={{ backgroundColor: MFC.lilac, color: MFC.purple }}>
            Make Food Count
          </span>
        </span>
        <span className="line-clamp-2 font-saveful text-[13px]" style={{ color: MFC.muted }}>
          What was recorded, what was recovered, and where it went.
        </span>
      </span>
      <span className="flex h-8 w-8 items-center justify-center rounded-full" style={{ backgroundColor: MFC.lilac }}>
        <Icon name="chevron-forward" size={18} color={MFC.purple} />
      </span>
    </Link>
  );
}

// ─── Insights parts ──────────────────────────────────────────────────────────

/** "62%" for a share; one decimal below 10% so small shares don't read as 0. */
export function formatPercent(part: number, whole: number): string {
  if (!(whole > 0) || !(part > 0)) return "0%";
  const pct = (part / whole) * 100;
  return `${pct < 10 ? pct.toFixed(1).replace(/\.0$/, "") : Math.round(pct)}%`;
}

export function formatCount(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

/** "All food" total bar: green recovered vs lilac not recovered. */
export function RecoverySplit({ recoveredKg, notRecoveredKg, showLegend = true }: { recoveredKg: number; notRecoveredKg: number; showLegend?: boolean }) {
  const total = recoveredKg + notRecoveredKg;
  const parts = [
    { kg: recoveredKg, color: MFC.recovered },
    { kg: notRecoveredKg, color: MFC.notRecovered },
  ].filter((part) => part.kg > 0);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-between">
        <span className="font-saveful-bold text-sm" style={{ color: MFC.ink }}>
          All food
        </span>
        <span className="font-saveful-bold text-sm tabular-nums" style={{ color: MFC.ink }}>
          {formatKg(total)}
        </span>
      </div>
      <div
        className="flex h-3.5 overflow-hidden rounded-full"
        style={{ backgroundColor: "#EEE9F3" }}
        role="img"
        aria-label={`Recovered ${formatKg(recoveredKg)}, ${formatPercent(recoveredKg, total)}. Not recovered ${formatKg(notRecoveredKg)}, ${formatPercent(notRecoveredKg, total)}.`}
      >
        {parts.map((part, index) => (
          <div key={index} style={{ flex: part.kg, backgroundColor: part.color }} />
        ))}
      </div>
      <p className="font-saveful text-[13px] tabular-nums" style={{ color: MFC.muted }}>
        {`${formatKg(recoveredKg)} recovered · ${formatKg(notRecoveredKg)} not recovered`}
      </p>
      {showLegend ? (
        <div className="flex flex-wrap gap-4">
          <LegendItem color={MFC.recovered} label="Redistributed / recovered" />
          <LegendItem color={MFC.notRecovered} label="Not recovered" />
        </div>
      ) : null}
    </div>
  );
}

export function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
      <span className="font-saveful text-[13px]" style={{ color: MFC.muted }}>
        {label}
      </span>
    </span>
  );
}

type DestinationRow = { key: string; label: string; color: string; kg: number; description: string };

const DESTINATION_COPY: Record<string, string> = {
  FOOD_FOR_PEOPLE: "Edible food redistributed to people",
  LIVESTOCK_FEED: "Approved animal feed pathway",
  CIRCULAR_RECOVERY: "Organics processing",
  BIOENERGY: "Food recovered for energy generation",
};

function humanise(key: string): string {
  const text = key.replace(/_/g, " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Always the four destinations (zero-filled), largest first, plus any extra pathway the API sends. */
export function useDestinationRows(destinations: InsightsDestination[]): DestinationRow[] {
  return useMemo(() => {
    const totals = new Map<string, number>();
    for (const row of destinations) {
      const upper = row.pathway.toUpperCase();
      const key = MFC_PATHWAY_ALIASES[upper] ?? upper;
      totals.set(key, (totals.get(key) ?? 0) + row.kg);
    }
    const rows: DestinationRow[] = MFC_DESTINATIONS.map((meta) => ({
      ...meta,
      kg: totals.get(meta.key) ?? 0,
      description: DESTINATION_COPY[meta.key] ?? "",
    }));
    for (const [key, kg] of totals) {
      if (kg > 0 && !MFC_DESTINATIONS.some((meta) => meta.key === key)) {
        rows.push({ key, label: humanise(key), color: palette.stone, kg, description: "" });
      }
    }
    return rows.sort((a, b) => b.kg - a.kg);
  }, [destinations]);
}

export function DestinationList({ destinations, recoveredKg, hide = [] }: { destinations: InsightsDestination[]; recoveredKg: number; hide?: string[] }) {
  const rows = useDestinationRows(destinations).filter((row) => row.kg > 0 || !hide.includes(row.key));
  const denominator = Math.max(recoveredKg, rows.reduce((sum, row) => sum + row.kg, 0));
  return (
    <div>
      {rows.map((row, index) => (
        <div
          key={row.key}
          className={cn("flex items-start gap-3 py-3", index > 0 && "border-t")}
          style={{ borderColor: MFC.divider }}
          aria-label={`${row.label}: ${formatKg(row.kg)}, ${formatPercent(row.kg, denominator)} of recovered`}
        >
          <div className="min-w-0 flex-1">
            <p className="font-saveful-bold text-sm" style={{ color: MFC.ink }}>
              {row.label}
            </p>
            {row.description ? (
              <p className="font-saveful text-[13px]" style={{ color: MFC.muted }}>
                {row.description}
              </p>
            ) : null}
          </div>
          <div className="text-right">
            <p className="font-saveful-bold text-sm tabular-nums" style={{ color: MFC.ink }}>
              {formatKg(row.kg)}
            </p>
            <p className="font-saveful text-[13px] tabular-nums" style={{ color: MFC.muted }}>
              {`${formatPercent(row.kg, denominator)} of recovered`}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function EstimatedTag() {
  return (
    <span className="rounded-full px-2 py-0.5 font-saveful-semibold text-[11px]" style={{ backgroundColor: "#F1EEF5", color: palette.midgray }}>
      Estimated
    </span>
  );
}

export function BarRow({ label, detail, value, max, color = palette.kale }: { label: string; detail: string; value: number; max: number; color?: string }) {
  return (
    <div className="flex flex-col gap-1.5" aria-label={`${label}: ${detail}`}>
      <div className="flex justify-between gap-2">
        <span className="truncate font-saveful-bold text-[15px]" style={{ color: palette.black }}>
          {label}
        </span>
        <span className="font-saveful text-sm tabular-nums" style={{ color: palette.black }}>
          {detail}
        </span>
      </div>
      <ProgressBar value={value} total={max} color={color} />
    </div>
  );
}

export function MutedLine({ children }: { children: string }) {
  return (
    <p className="font-saveful text-sm" style={{ color: palette.stone }}>
      {children}
    </p>
  );
}

/** The taxonomy's label for a category key ("meat_poultry" → "Meat & Poultry"). */
export function useCategoryLabel(): (key: string, fallback: string) => string {
  const taxonomy = useMakeFoodCountStore((state) => state.taxonomy);
  useEffect(() => {
    if (!taxonomy) void useMakeFoodCountStore.getState().loadTaxonomy();
  }, [taxonomy]);
  return useCallback((key: string, fallback: string) => taxonomy?.entries.find((entry) => entry.key === key)?.label ?? fallback, [taxonomy]);
}

export function RecoveredByCategory({ rows }: { rows: InsightsCategoryRow[] }) {
  const labelFor = useCategoryLabel();
  const visible = rows.filter((row) => row.recoveredKg > 0).sort((a, b) => b.recoveredKg - a.recoveredKg);
  const total = visible.reduce((sum, row) => sum + row.recoveredKg, 0);
  if (visible.length === 0) return <MutedLine>Nothing collected in this period yet.</MutedLine>;
  return (
    <div className="flex flex-col gap-3.5">
      {visible.map((row) => {
        const label = labelFor(row.category, row.label);
        const share = formatPercent(row.recoveredKg, total);
        return (
          <div key={row.category} className="flex items-center gap-3" aria-label={`${label}: ${formatKg(row.recoveredKg)} recovered, ${share} of recovered`}>
            <MfcArt art={resolveMfcArt({ category: row.category })} size={36} />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex justify-between gap-2">
                <span className="truncate font-saveful-bold text-[15px]" style={{ color: palette.black }}>
                  {label}
                </span>
                <span className="font-saveful text-sm tabular-nums" style={{ color: palette.black }}>
                  {formatKg(row.recoveredKg)}
                  <span style={{ color: palette.stone }}>{` · ${share}`}</span>
                </span>
              </div>
              <ProgressBar value={row.recoveredKg} total={total} color={MFC_IMPACT_COLORS.recovered} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── Filter card ─────────────────────────────────────────────────────────────

const ALL = 0;

export function formatDisplayDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });
}

function todayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

type SelectField = { key: MfcFilterKey; label: string; allLabel: string; hint?: string; options: { value: number; label: string }[]; hidden?: boolean };

/** "Filter <Organisation> results" bar for Food Impact; all state lives in useMfcInsightsStore. */
export function InsightsFilterCard({ organisationName }: { organisationName: string }) {
  const preset = useMfcInsightsStore((s) => s.periodPreset);
  const from = useMfcInsightsStore((s) => s.from);
  const to = useMfcInsightsStore((s) => s.to);
  const groupId = useMfcInsightsStore((s) => s.groupId);
  const territoryId = useMfcInsightsStore((s) => s.territoryId);
  const clusterId = useMfcInsightsStore((s) => s.clusterId);
  const siteId = useMfcInsightsStore((s) => s.siteId);
  const filters = useMfcInsightsStore((s) => s.filters);
  const filtersLoading = useMfcInsightsStore((s) => s.filtersLoading);
  const setPreset = useMfcInsightsStore((s) => s.setPreset);
  const setRange = useMfcInsightsStore((s) => s.setRange);
  const setFilter = useMfcInsightsStore((s) => s.setFilter);
  const clearFilters = useMfcInsightsStore((s) => s.clearFilters);
  const [sheetOpen, setSheetOpen] = useState(false);
  const chipsRef = useRef<HTMLDivElement>(null);

  const options = useMemo(() => getInsightsOptions(filters, { groupId, territoryId, clusterId }), [filters, groupId, territoryId, clusterId]);

  const fields: SelectField[] = [
    { key: "groupId", label: "Group", hint: "Business unit", allLabel: "All", options: options.groups.map((row) => ({ value: row.id, label: row.name })), hidden: options.groups.length === 0 },
    { key: "territoryId", label: "Territory", hint: "Geography", allLabel: "All", options: options.territories.map((row) => ({ value: row.id, label: row.name })), hidden: options.territories.length === 0 },
    { key: "clusterId", label: "Cluster", allLabel: "All", options: options.clusters.map((row) => ({ value: row.id, label: row.name })), hidden: !filters || filters.clusters.length === 0 },
    { key: "siteId", label: "Site", allLabel: "All", options: options.sites.map((row) => ({ value: row.id, label: row.name })), hidden: options.sites.length === 0 && !filtersLoading },
  ];
  const selected: Record<MfcFilterKey, number | null> = { groupId, territoryId, clusterId, siteId };
  const visibleFields = fields.filter((field) => !field.hidden);
  const hasFilters = groupId != null || territoryId != null || clusterId != null || siteId != null || preset !== "this_month";

  const scopeLabel = (() => {
    const site = siteId != null ? options.sites.find((row) => row.id === siteId)?.name : null;
    if (site) return site;
    const territory = territoryId != null ? options.territories.find((row) => row.id === territoryId)?.name : null;
    if (territory) return territory;
    const group = groupId != null ? options.groups.find((row) => row.id === groupId)?.name : null;
    return group ?? "All sites";
  })();
  const filterTitle = organisationName ? `Filter ${organisationName} results` : "Filter results";
  const activeCount = [groupId, territoryId, clusterId, siteId].filter((value) => value != null).length;
  const rangeLabel = preset === "all_time" ? "All time" : `${formatDisplayDate(from)} – ${formatDisplayDate(to)}`;

  const choosePreset = (value: (typeof MFC_PERIOD_PRESETS)[number]["value"]) => {
    setPreset(value);
    if (value === "custom") setSheetOpen(true);
  };

  useEffect(() => {
    const el = chipsRef.current?.querySelector<HTMLElement>(`[data-preset="${preset}"]`);
    el?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }, [preset]);

  const max = todayIso();

  return (
    <div className="flex flex-col gap-3 rounded-[14px] border bg-white p-3.5" style={{ borderColor: MFC.panelBorder }}>
      <div ref={chipsRef} role="radiogroup" aria-label="Period" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5">
        {MFC_PERIOD_PRESETS.map((option) => {
          const on = preset === option.value;
          return (
            <button
              key={option.value}
              data-preset={option.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => choosePreset(option.value)}
              className="shrink-0 rounded-full border px-3.5 py-1.5 font-saveful-semibold text-[13px] transition"
              style={{ backgroundColor: on ? MFC.purple : MFC.white, borderColor: on ? MFC.purple : MFC.chipBorder, color: on ? MFC.white : MFC.purple }}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate font-saveful-bold text-sm" style={{ color: MFC.ink }}>
            {scopeLabel}
          </p>
          <p className="truncate font-saveful text-[13px]" style={{ color: MFC.muted }}>
            {rangeLabel}
          </p>
        </div>
        {hasFilters ? (
          <button type="button" onClick={clearFilters} className="px-2 font-saveful-semibold text-[13px] hover:underline" style={{ color: MFC.purple }}>
            Clear
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          aria-label={`${filterTitle}${activeCount ? `, ${activeCount} applied` : ""}`}
          className="flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-saveful-semibold text-[13px]"
          style={{ backgroundColor: activeCount > 0 ? MFC.purple : MFC.white, borderColor: activeCount > 0 ? MFC.purple : MFC.chipBorder, color: activeCount > 0 ? MFC.white : MFC.purple }}
        >
          <Icon name="options-outline" size={16} color={activeCount > 0 ? MFC.white : MFC.purple} />
          Filters
          {activeCount > 0 ? (
            <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-white px-1 text-[11px]" style={{ color: MFC.purple }}>
              {activeCount}
            </span>
          ) : null}
        </button>
      </div>

      <Modal
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Filters"
        subtitle={organisationName ? `${organisationName} · applies to every Food Tracking view` : "Applies to every Food Tracking view"}
      >
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <DateInput
              label="From"
              value={from}
              max={max}
              onChange={(picked) => setRange(picked, to < picked ? picked : to)}
            />
            <DateInput label="To" value={to} max={max} onChange={(picked) => setRange(from > picked ? picked : from, picked)} />
          </div>
          {visibleFields.map((field) => (
            <div key={field.key} className="flex flex-col gap-1.5">
              <div>
                <p className="font-saveful-bold text-[13px]" style={{ color: MFC.ink }}>
                  {field.label}
                </p>
                {field.hint ? (
                  <p className="font-saveful text-[12px]" style={{ color: MFC.muted }}>
                    {field.hint}
                  </p>
                ) : null}
              </div>
              <WhiteSelect<number>
                placeholder={filtersLoading && !filters ? "Loading…" : field.allLabel}
                value={selected[field.key] ?? ALL}
                options={[{ value: ALL, label: field.allLabel }, ...field.options]}
                onChange={(value) => setFilter(field.key, value === ALL ? null : value)}
                emptyText="No options"
              />
            </div>
          ))}
          <div className="flex gap-2.5 pt-1">
            <MfcCta label="Clear all" variant="secondary" onPress={clearFilters} disabled={!hasFilters} className="flex-1" />
            <MfcCta label="Show results" onPress={() => setSheetOpen(false)} className="flex-1" />
          </div>
        </div>
      </Modal>
    </div>
  );
}

function DateInput({ label, value, max, onChange }: { label: string; value: string; max: string; onChange: (iso: string) => void }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="font-saveful-bold text-[13px]" style={{ color: MFC.ink }}>
        {label}
      </span>
      <input
        type="date"
        value={value}
        max={max}
        onChange={(event) => {
          if (event.target.value) onChange(event.target.value);
        }}
        aria-label={`${label} date`}
        className="h-11 rounded-xl border bg-white px-3 font-saveful text-sm outline-none focus:ring-2"
        style={{ borderColor: MFC.inputBorder, color: MFC.ink }}
      />
    </label>
  );
}
