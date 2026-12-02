"use client";

import Link from "next/link";
import { ChevronRight, GitMerge } from "lucide-react";
import { FoodImpactEntryCard } from "@/components/mfc/parts";
import { useConsolidatedAccess } from "@/lib/consolidated/hooks";
import { useMfcGate } from "@/lib/mfc/hooks";

/** Insights entries for Make Food Count (Food Impact) and the Consolidated Collections report. */
export function InsightsModuleLinks() {
  const { hidden, locked } = useMfcGate();
  const { inGroup } = useConsolidatedAccess();
  if (hidden && !inGroup) return null;
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {!hidden && !locked ? <FoodImpactEntryCard /> : null}
      {inGroup ? (
        <Link
          href="/business/collections/report"
          className="flex items-center gap-3 rounded-2xl border border-[#C8E0D2] bg-white p-4 transition hover:border-saveful-green/40"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-saveful-green">
            <GitMerge className="h-5 w-5 text-white" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-saveful-bold text-[15px] text-gray-900">Consolidated Collections report</span>
            <span className="line-clamp-2 font-saveful text-[13px] text-gray-500">Food collected across your shared collections, by site and by collection.</span>
          </span>
          <ChevronRight className="h-4 w-4 text-saveful-green" />
        </Link>
      ) : null}
    </div>
  );
}
