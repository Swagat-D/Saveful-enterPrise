"use client";

/**
 * Make Food Count: Saveful Savers line (PF1, svforb S11b, R-MFC-03, api/S11.md "savers block"). Its own panel on the
 * MFC impact page, never added to Recorded / Recovered / Not recovered. kg are estimates ("about"); no-shows are a
 * count. Copy: `saversCopy.mfc` (shared with the business app, BA7 task 5).
 */
import { BarRow } from "@/components/mfc/parts";
import { MfcCard } from "@/components/mfc/ui";
import { formatKg } from "@/lib/mfc/summary";
import type { InsightsSavers } from "@/lib/mfc/types";
import { saversCopy } from "@/lib/savers/copy";
import { saversPalette } from "@/lib/ui/palette";

export function SaversMfcPanel({ savers }: { savers: InsightsSavers }) {
  const copy = saversCopy.mfc;
  const about = (kg: number) => copy.about(formatKg(kg));
  const rows = [
    { label: copy.sold, value: savers.soldToCustomersKg },
    { label: copy.donated, value: savers.donatedKg },
    { label: copy.discarded, value: savers.discardedKg },
  ];
  const max = Math.max(...rows.map((r) => r.value), ...savers.bySite.map((s) => s.kg), 0);
  return (
    <MfcCard className="flex flex-col gap-4" label={copy.title}>
      <div>
        <h3 className="font-saveful-bold text-lg" style={{ color: saversPalette.blue }}>
          {copy.title}
        </h3>
        <p className="mt-1 font-saveful text-sm text-[#4F4E4A]">{copy.label}</p>
      </div>
      <div>
        <p className="font-saveful-bold text-3xl tabular-nums text-[#1A1A1B]" data-testid="savers-food-saved">
          {about(savers.foodSavedKg)}
        </p>
        {savers.unknownWeightUnits > 0 ? (
          <p className="font-saveful text-sm text-[#6B6A65]">{copy.unknownWeight(savers.unknownWeightUnits)}</p>
        ) : null}
      </div>
      <div className="flex flex-col gap-3">
        {rows.map((row) => (
          <BarRow key={row.label} label={row.label} detail={about(row.value)} value={row.value} max={max || 1} color={saversPalette.ribbon} />
        ))}
        <div className="flex justify-between gap-2 font-saveful text-sm">
          <span className="font-saveful-bold text-[15px]">{copy.noShows}</span>
          <span className="tabular-nums">{savers.noShowUnits}</span>
        </div>
      </div>
      {savers.bySite.length > 1 ? (
        <div className="flex flex-col gap-3">
          <p className="font-saveful-semibold text-xs uppercase tracking-[0.12em] text-[#6B6A65]">{copy.bySite}</p>
          {savers.bySite.map((site) => (
            <BarRow key={site.siteId} label={site.siteName} detail={about(site.kg)} value={site.kg} max={max || 1} color={saversPalette.ribbon} />
          ))}
        </div>
      ) : null}
    </MfcCard>
  );
}
