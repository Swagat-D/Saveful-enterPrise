"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ModuleUpsellNotice } from "@/components/business/ModuleUpsellNotice";
import { Icon } from "@/components/consolidated/Icon";
import { MfcArt, SOURCE_ART } from "@/components/mfc/MfcArt";
import {
  BarRow,
  DestinationList,
  formatCount,
  formatDisplayDate,
  formatPercent,
  InsightsFilterCard,
  MFC_BASE,
  MutedLine,
  RecoveredByCategory,
  RecoverySplit,
} from "@/components/mfc/parts";
import { MfcCard, MfcCta, MfcEmpty, MfcNotice, MfcSkeleton, MfcTabs } from "@/components/mfc/ui";
import { useBusinessSession } from "@/lib/businessAuth";
import { useEntitlements } from "@/lib/businessBilling";
import { isModuleLocked } from "@/lib/businessPlanCopy";
import { MFC, MFC_IMPACT_COLORS, MFC_NOT_RECOVERED_BUCKETS, SOURCE_META } from "@/lib/mfc/constants";
import { insightsQueryKey, useMfcInsightsStore } from "@/lib/mfc/insightsStore";
import { formatKg } from "@/lib/mfc/summary";
import { FOOD_SOURCES, type InsightsPayload, type InsightsSourceRow } from "@/lib/mfc/types";
import { palette } from "@/lib/ui/palette";
import { bizPath } from "@/lib/businessPaths";
import { SaversMfcPanel } from "@/components/savers/SaversMfcPanel";
import { SAVERS_ENABLED } from "@/lib/saversFlag";

type ViewKey = FoodImpactViewKey;

const VIEW_OPTIONS: { value: ViewKey; label: string }[] = [
  { value: "overview", label: "Overview" },
  { value: "happened", label: "What happened" },
  { value: "redistributed", label: "Redistributed" },
];

export type FoodImpactViewKey = "overview" | "happened" | "redistributed";

/**
 * Make Food Count insights: filters, then Overview / What happened / Redistributed.
 * Rendered on the Food Tracking page and as the Make Food Count tab of Insights (`embedded`).
 */
export function FoodImpactView({ initialView, embedded = false }: { initialView?: string | null; embedded?: boolean }) {
  const user = useBusinessSession();
  const { entitlements } = useEntitlements();
  const connectLocked = isModuleLocked(entitlements, "CONNECT");
  const organisationName = (user?.organization ?? "").trim();
  const [view, setView] = useState<ViewKey>(
    initialView && VIEW_OPTIONS.some((option) => option.value === initialView) ? (initialView as ViewKey) : "overview",
  );

  const insights = useMfcInsightsStore((s) => s.insights);
  const loading = useMfcInsightsStore((s) => s.loading);
  const error = useMfcInsightsStore((s) => s.error);
  const filtersLoaded = useMfcInsightsStore((s) => s.filters != null);
  const clearFilters = useMfcInsightsStore((s) => s.clearFilters);
  const loadFilters = useMfcInsightsStore((s) => s.loadFilters);
  const loadInsights = useMfcInsightsStore((s) => s.loadInsights);
  const queryKey = useMfcInsightsStore(insightsQueryKey);

  useEffect(() => {
    if (!filtersLoaded) void loadFilters();
  }, [filtersLoaded, loadFilters]);

  // Every filter change reloads; one state feeds all three views.
  useEffect(() => {
    void loadInsights();
  }, [queryKey, loadInsights]);

  const showSkeleton = loading || (!insights && !error);
  const isEmpty = !!insights && insights.overview.recordedKg <= 0 && insights.whatHappened.recordedKg <= 0;

  return (
    <>
      {embedded ? null : <div className="flex items-start justify-between gap-3">
        <p className="font-saveful text-[15px]" style={{ color: MFC.muted }}>
          {`${organisationName || "Your organisation"} · Food insights and recovery outcomes`}
        </p>
        <button
          type="button"
          onClick={() => void Promise.all([loadFilters(), loadInsights()])}
          aria-label="Refresh food insights"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-black/5"
        >
          <Icon name="refresh-outline" size={18} color={MFC.purple} />
        </button>
      </div>}

      <InsightsFilterCard organisationName={organisationName} />
      <MfcTabs options={VIEW_OPTIONS} value={view} onChange={setView} />

      {error && !loading ? (
        <MfcNotice tone="danger" title="We couldn't load your food insights" body={error}>
          <MfcCta label="Try again" variant="secondary" compact onPress={() => void loadInsights()} className="self-start" />
        </MfcNotice>
      ) : null}

      {showSkeleton ? (
        <div className="flex flex-col gap-3" aria-label="Loading food insights" aria-live="polite">
          <MfcSkeleton lines={2} />
          <MfcSkeleton lines={3} />
          <MfcSkeleton lines={4} />
        </div>
      ) : null}

      {!showSkeleton && isEmpty ? (
        <MfcEmpty
          icon="stats-chart-outline"
          title="No food recorded for these filters"
          body="Try a longer reporting period or clear the filters. Recorded food appears here once records are saved."
          action={<MfcCta label="Clear filters" variant="secondary" onPress={clearFilters} />}
        />
      ) : null}

      {!showSkeleton && insights && !isEmpty ? (
        <>
          {view === "overview" ? <OverviewView insights={insights} /> : null}
          {view === "happened" ? <HappenedView insights={insights} /> : null}
          {view === "redistributed" ? (
            connectLocked ? <ModuleUpsellNotice module="CONNECT" canManage={Boolean(user?.isSuperAdmin)} /> : <RedistributedView insights={insights} />
          ) : null}
        </>
      ) : null}

      {/* Saveful Savers line (PF1, S11b): its own panel, never part of the MFC figures above. */}
      {!showSkeleton && view === "overview" && SAVERS_ENABLED && insights?.savers ? (
        <SaversMfcPanel savers={insights.savers} />
      ) : null}
    </>
  );
}

function CardTitle({ children }: { children: string }) {
  return (
    <h2 className="mb-3 font-saveful-bold text-base" style={{ color: MFC.ink }}>
      {children}
    </h2>
  );
}

function kgNumber(kg: number): string {
  return kg.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function MetricCard({ label, kg, note, tone = "default", size = "large" }: { label: string; kg: number; note: string; tone?: "default" | "recovered" | "notRecovered"; size?: "large" | "small" }) {
  const colors =
    tone === "recovered" ? { bg: MFC.recoveredBg, border: "#D3EEDC" } : tone === "notRecovered" ? { bg: MFC.notRecoveredBg, border: MFC.panelBorder } : { bg: MFC.white, border: MFC.panelBorder };
  return (
    <div className="flex flex-1 flex-col gap-1 rounded-[14px] border p-4" style={{ backgroundColor: colors.bg, borderColor: colors.border }} aria-label={`${label}: ${formatKg(kg)}. ${note}`}>
      <span className="font-saveful text-[13px]" style={{ color: MFC.muted }}>
        {label}
      </span>
      <span className="flex items-baseline gap-1">
        <span className={`truncate font-saveful-bold tabular-nums ${size === "small" ? "text-2xl" : "text-[32px] leading-tight"}`} style={{ color: tone === "recovered" ? MFC.greenText : MFC.purple }}>
          {kgNumber(kg)}
        </span>
        <span className="font-saveful-bold text-sm" style={{ color: MFC.muted }}>
          kg
        </span>
      </span>
      <span className="font-saveful text-[13px]" style={{ color: MFC.muted }}>
        {note}
      </span>
    </div>
  );
}

function OverviewView({ insights }: { insights: InsightsPayload }) {
  const { overview, destinations, bySource } = insights;
  const rows = useMemo(
    () => FOOD_SOURCES.map((source) => bySource.find((row) => row.source === source) ?? { source, recordedKg: 0, recoveredKg: 0, notRecoveredKg: 0 }),
    [bySource],
  );
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 md:flex-row">
        <div className="flex md:flex-1">
          <MetricCard label="Total food recorded" kg={overview.recordedKg} note="Across all four sources" />
        </div>
        <div className="flex gap-3 md:flex-[2]">
          <MetricCard size="small" tone="recovered" label="Recovered" kg={overview.recoveredKg} note="Collected and verified" />
          <MetricCard size="small" tone="notRecovered" label="Not recovered" kg={overview.notRecoveredKg} note="Not collected" />
        </div>
      </div>

      <div
        className="flex flex-wrap items-center gap-3 rounded-[14px] border bg-white px-4 py-3"
        style={{ borderColor: MFC.panelBorder }}
        aria-label={`Estimated ${formatCount(overview.estimatedMeals)} meals and ${formatKg(overview.estimatedCo2Kg)} CO2 avoided`}
      >
        <span className="flex items-center gap-1.5">
          <Icon name="restaurant-outline" size={16} color={MFC.greenText} />
          <span className="font-saveful-bold text-sm tabular-nums" style={{ color: MFC.ink }}>{`≈ ${formatCount(overview.estimatedMeals)} meals`}</span>
        </span>
        <span className="h-4 w-px" style={{ backgroundColor: MFC.divider }} />
        <span className="flex items-center gap-1.5">
          <Icon name="leaf-outline" size={16} color={MFC.greenText} />
          <span className="font-saveful-bold text-sm tabular-nums" style={{ color: MFC.ink }}>{`≈ ${formatKg(overview.estimatedCo2Kg)} CO₂`}</span>
        </span>
        <span className="ml-auto font-saveful text-[12px]" style={{ color: MFC.muted }}>
          Estimated
        </span>
      </div>

      <div className="grid items-start gap-3 md:grid-cols-2">
        <MfcCard>
          <CardTitle>Where did the food go?</CardTitle>
          <RecoverySplit recoveredKg={overview.recoveredKg} notRecoveredKg={overview.notRecoveredKg} />
        </MfcCard>
        <MfcCard>
          <CardTitle>Redistribution destinations</CardTitle>
          <DestinationList destinations={destinations} recoveredKg={overview.recoveredKg} />
        </MfcCard>
      </div>

      <MfcCard>
        <CardTitle>Breakdown by category</CardTitle>
        <p className="-mt-2 mb-3 font-saveful text-[13px]" style={{ color: MFC.muted }}>
          Select a category for its recovered, not recovered and destination details.
        </p>
        <div className="flex flex-col">
          {rows.map((row) => (
            <SourceRow key={row.source} row={row} />
          ))}
        </div>
      </MfcCard>
    </div>
  );
}

function SourceRow({ row }: { row: InsightsSourceRow }) {
  const meta = SOURCE_META[row.source];
  const summary = `${formatKg(row.recordedKg)} total · ${formatKg(row.recoveredKg)} recovered · ${formatKg(row.notRecoveredKg)} not recovered`;
  return (
    <Link
      href={`${bizPath(MFC_BASE)}/impact/${row.source.toLowerCase()}`}
      aria-label={`${meta.label}: ${summary}`}
      className="flex items-center gap-3 border-t py-3 first:border-t-0 hover:bg-black/[0.015]"
      style={{ borderColor: MFC.divider }}
    >
      <MfcArt art={SOURCE_ART[row.source]} size={60} aspect={4 / 3} radius={8} />
      <span className="min-w-0 flex-1">
        <span className="block font-saveful-bold text-sm" style={{ color: MFC.purple }}>
          {meta.label}
        </span>
        <span className="font-saveful text-[13px] tabular-nums" style={{ color: MFC.muted }}>
          {summary}
        </span>
      </span>
      <Icon name="chevron-forward" size={16} color={MFC.purple} />
    </Link>
  );
}

function HappenedView({ insights }: { insights: InsightsPayload }) {
  const { whatHappened, overview } = insights;
  const base = whatHappened.recordedKg;
  const steps = [
    { label: "Recorded", kg: whatHappened.recordedKg },
    { label: "Listed", kg: whatHappened.listedKg },
    { label: "Claimed", kg: whatHappened.claimedKg },
    { label: "Collected", kg: whatHappened.collectedKg },
  ];
  const buckets = MFC_NOT_RECOVERED_BUCKETS.map((bucket) => ({ label: bucket.label, kg: whatHappened.notRecovered[bucket.key] }));
  const notRecoveredKg = overview.notRecoveredKg;
  return (
    <div className="grid items-start gap-3 md:grid-cols-2">
      <MfcCard className="flex flex-col gap-3.5">
        <CardTitle>From recorded to collected</CardTitle>
        {steps.map((step, index) => (
          <BarRow
            key={step.label}
            label={`${index + 1}. ${step.label}`}
            detail={index === 0 ? formatKg(step.kg) : `${formatKg(step.kg)} · ${formatPercent(step.kg, base)} of recorded`}
            value={step.kg}
            max={base}
            color={index === steps.length - 1 ? palette.kale : "#9DC7AB"}
          />
        ))}
        <MfcNotice tone="tint" title="Food is not counted as recovered until collection is verified." />
      </MfcCard>
      <MfcCard className="flex flex-col gap-3.5">
        <CardTitle>Not recovered</CardTitle>
        <p className="-mt-2 font-saveful text-sm" style={{ color: palette.midgray }}>
          {`${formatKg(notRecoveredKg)} was not collected. This is where it stopped:`}
        </p>
        {buckets.map((bucket) => (
          <BarRow
            key={bucket.label}
            label={bucket.label}
            detail={`${formatKg(bucket.kg)} · ${formatPercent(bucket.kg, notRecoveredKg)}`}
            value={bucket.kg}
            max={notRecoveredKg}
            color={MFC_IMPACT_COLORS.notRecovered}
          />
        ))}
      </MfcCard>
    </div>
  );
}

/** Weekly and daily buckets read as "3 Nov"; monthly ones as "Nov 2026". */
function formatBucket(iso: string, monthly: boolean): string {
  const date = iso.length >= 10 ? iso.slice(0, 10) : iso;
  if (!monthly) return formatDisplayDate(date).replace(/ \d{4}$/, "");
  const [y, m] = date.split("-").map(Number);
  if (!y || !m) return date;
  return new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "short", year: "numeric" });
}

function RedistributedView({ insights }: { insights: InsightsPayload }) {
  const { redistributed, destinations, overview } = insights;
  const from = useMfcInsightsStore((s) => s.from);
  const to = useMfcInsightsStore((s) => s.to);
  const monthly = useMemo(() => (new Date(to).getTime() - new Date(from).getTime()) / 86_400_000 > 183, [from, to]);
  const sites = redistributed.bySite.filter((row) => row.recordedKg > 0 || row.recoveredKg > 0);
  const maxSite = Math.max(0, ...sites.map((row) => row.recoveredKg));
  const maxTrend = Math.max(0, ...redistributed.trend.map((point) => point.recordedKg));
  return (
    <div className="grid items-start gap-3 md:grid-cols-2">
      <MfcCard>
        <CardTitle>By destination</CardTitle>
        <DestinationList destinations={destinations} recoveredKg={overview.recoveredKg} />
      </MfcCard>
      <MfcCard>
        <CardTitle>By food category</CardTitle>
        <RecoveredByCategory rows={redistributed.byCategory} />
      </MfcCard>
      <MfcCard className="flex flex-col gap-3.5">
        <CardTitle>By site</CardTitle>
        {sites.length === 0 ? (
          <MutedLine>No sites have redistributed food in this period yet.</MutedLine>
        ) : (
          sites.map((row) => (
            <BarRow key={row.siteId} label={row.siteName} detail={`${formatKg(row.recoveredKg)} of ${formatKg(row.recordedKg)}`} value={row.recoveredKg} max={maxSite} />
          ))
        )}
      </MfcCard>
      <MfcCard className="flex flex-col gap-3.5">
        <CardTitle>Trend over time</CardTitle>
        {redistributed.trend.length === 0 ? (
          <MutedLine>No trend yet for this period.</MutedLine>
        ) : (
          redistributed.trend.map((point) => (
            <BarRow
              key={point.bucketStart}
              label={formatBucket(point.bucketStart, monthly)}
              detail={`${formatKg(point.recoveredKg)} of ${formatKg(point.recordedKg)}`}
              value={point.recoveredKg}
              max={maxTrend}
            />
          ))
        )}
        <p className="font-saveful text-[13px]" style={{ color: palette.stone }}>
          Recovered food as a share of what was recorded.
        </p>
      </MfcCard>
    </div>
  );
}
