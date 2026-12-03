"use client";

import { use, useEffect } from "react";
import { MfcArt, SOURCE_ART } from "@/components/mfc/MfcArt";
import { DestinationList, formatDisplayDate, MFC_BASE, RecoveredByCategory, RecoverySplit } from "@/components/mfc/parts";
import { MfcBackLink, MfcCard, MfcCta, MfcEmpty, MfcNotice, MfcSkeleton } from "@/components/mfc/ui";
import { MFC, SOURCE_META } from "@/lib/mfc/constants";
import { insightsQueryKey, useMfcInsightsStore } from "@/lib/mfc/insightsStore";
import { formatKg } from "@/lib/mfc/summary";
import { FOOD_SOURCES, type FoodSource } from "@/lib/mfc/types";
import { palette } from "@/lib/ui/palette";
import { bizPath } from "@/lib/businessPaths";

function toSource(value: string): FoodSource | null {
  const upper = decodeURIComponent(value).toUpperCase();
  return (FOOD_SOURCES as readonly string[]).includes(upper) ? (upper as FoodSource) : null;
}

/** One source: its categories, recovered vs not recovered, and where the recovered food went. */
export default function SourceDrilldownPage({ params }: { params: Promise<{ source: string }> }) {
  const { source: raw } = use(params);
  const source = toSource(raw);
  if (!source) {
    return (
      <MfcEmpty
        icon="nutrition-outline"
        title="We couldn't find that category"
        action={<MfcCta label="Back to Food Tracking" variant="secondary" href={`${bizPath(MFC_BASE)}/impact`} />}
      />
    );
  }
  return <Drilldown source={source} />;
}

function Drilldown({ source }: { source: FoodSource }) {
  const meta = SOURCE_META[source];
  const entry = useMfcInsightsStore((s) => s.drilldowns[source]);
  const from = useMfcInsightsStore((s) => s.from);
  const to = useMfcInsightsStore((s) => s.to);
  const preset = useMfcInsightsStore((s) => s.periodPreset);
  const loadSourceDrilldown = useMfcInsightsStore((s) => s.loadSourceDrilldown);
  const queryKey = useMfcInsightsStore(insightsQueryKey);

  useEffect(() => {
    void loadSourceDrilldown(source);
  }, [source, queryKey, loadSourceDrilldown]);

  const data = entry?.data ?? null;
  const loading = entry?.loading ?? !entry;
  const error = entry?.error ?? null;
  const isEmpty = !!data && data.recordedKg <= 0;

  return (
    <>
      <MfcBackLink label="Food Tracking" href={`${bizPath(MFC_BASE)}/impact`} />
      <div className="flex items-center gap-3">
        <MfcArt art={SOURCE_ART[source]} size={72} aspect={4 / 3} radius={8} label={`${meta.label} illustration`} />
        <div className="min-w-0 flex-1">
          <h1 className="font-saveful-bold text-2xl" style={{ color: MFC.purple }}>
            {meta.label}
          </h1>
          <p className="font-saveful text-sm" style={{ color: MFC.muted }}>
            {meta.description}
          </p>
        </div>
      </div>
      <p className="font-saveful text-[13px]" style={{ color: palette.stone }}>
        {`${preset === "all_time" ? "All time" : `${formatDisplayDate(from)} – ${formatDisplayDate(to)}`}, with your Food Tracking filters`}
      </p>

      {error && !loading ? (
        <MfcNotice tone="danger" title="We couldn't load this category" body={error}>
          <MfcCta label="Try again" variant="secondary" compact onPress={() => void loadSourceDrilldown(source)} className="self-start" />
        </MfcNotice>
      ) : null}

      {loading ? (
        <div className="flex flex-col gap-3" aria-label="Loading category" aria-live="polite">
          <MfcSkeleton lines={2} />
          <MfcSkeleton lines={4} />
        </div>
      ) : null}

      {!loading && isEmpty ? (
        <MfcEmpty
          icon="nutrition-outline"
          title={`No ${meta.label.toLowerCase()} recorded`}
          body="Nothing in this category matches the current filters."
          action={<MfcCta label="Back to Food Tracking" variant="secondary" href={`${bizPath(MFC_BASE)}/impact`} />}
        />
      ) : null}

      {!loading && data && !isEmpty ? (
        <div className="flex flex-col gap-3">
          <MfcCard className="flex flex-col gap-4">
            <div className="grid grid-cols-3 gap-3">
              <Total label="Recorded" kg={data.recordedKg} />
              <Total label="Recovered" kg={data.recoveredKg} color={palette.kale} />
              <Total label="Not recovered" kg={data.notRecoveredKg} color={palette.eggplant} />
            </div>
            <RecoverySplit recoveredKg={data.recoveredKg} notRecoveredKg={data.notRecoveredKg} />
          </MfcCard>
          <div className="grid items-start gap-3 md:grid-cols-2">
            <MfcCard>
              <h2 className="mb-3 font-saveful-bold text-base" style={{ color: MFC.purple }}>
                Recovered by category
              </h2>
              <RecoveredByCategory rows={data.categories} />
            </MfcCard>
            <MfcCard>
              <h2 className="mb-3 font-saveful-bold text-base" style={{ color: MFC.purple }}>
                Redistribution destinations
              </h2>
              {/* Only overproduction can go to charities; the other sources leave that row out. */}
              <DestinationList destinations={data.destinations} recoveredKg={data.recoveredKg} hide={source === "OVERPRODUCTION" ? [] : ["FOOD_FOR_PEOPLE"]} />
            </MfcCard>
          </div>
        </div>
      ) : null}
    </>
  );
}

function Total({ label, kg, color = palette.black }: { label: string; kg: number; color?: string }) {
  return (
    <div aria-label={`${label}: ${formatKg(kg)}`}>
      <p className="font-saveful text-[13px]" style={{ color: palette.stone }}>
        {label}
      </p>
      <p className="font-saveful-bold text-xl tabular-nums" style={{ color }}>
        {formatKg(kg)}
      </p>
    </div>
  );
}
