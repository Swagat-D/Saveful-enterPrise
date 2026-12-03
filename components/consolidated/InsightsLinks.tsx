"use client";

import Link from "next/link";
import { ChevronRight, GitMerge } from "lucide-react";
import { useConsolidatedAccess } from "@/lib/consolidated/hooks";
import { bizPath } from "@/lib/businessPaths";

/** The Consolidated Collections report, for sites in a collection group (Make Food Count has its own Insights tab). */
export function InsightsModuleLinks() {
  const { inGroup } = useConsolidatedAccess();
  if (!inGroup) return null;
  return (
    <div>
      {inGroup ? (
        <Link
          href={bizPath("/business/collections/report")}
          className="flex items-center gap-3 rounded-2xl border border-[#E7E4DC] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition hover:border-[#B9C9C2] sm:px-5"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-saveful-green/10">
            <GitMerge className="h-5 w-5 text-saveful-green" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-saveful-semibold text-[15px] text-[#1A1A1B]">Consolidated Collections report</span>
            <span className="line-clamp-2 font-saveful text-[13px] text-[#6B6A65]">Food collected across your shared collections, by site and by collection.</span>
          </span>
          <ChevronRight className="h-4 w-4 text-[#8A877F]" />
        </Link>
      ) : null}
    </div>
  );
}
