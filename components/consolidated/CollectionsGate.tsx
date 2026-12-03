"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useBusinessSession } from "@/lib/businessAuth";
import { useConsolidatedStore } from "@/lib/consolidated/store";
import { isBusinessRole } from "@/lib/consolidated/utils";
import { palette } from "@/lib/ui/palette";
import { EmptyState, Page } from "@/components/consolidated/ui";
import { bizPath } from "@/lib/businessPaths";

/**
 * Consolidated Collections is for restaurant / business accounts. Farms never see it,
 * and while the API reports the feature off (404 on /consolidated/me) its pages say so.
 */
export function CollectionsGate({ children }: { children: React.ReactNode }) {
  const user = useBusinessSession();
  const featureOff = useConsolidatedStore((state) => state.featureOff);
  const fetchMe = useConsolidatedStore((state) => state.fetchMe);
  const allowed = isBusinessRole(user?.role);

  useEffect(() => {
    if (allowed) void fetchMe().catch(() => undefined);
  }, [allowed, fetchMe]);

  if (!user) return null;
  if (!allowed || featureOff) {
    return (
      <Page>
        <EmptyState
          icon="git-merge-outline"
          title="Consolidated Collections isn't available"
          body={
            allowed
              ? "Consolidated Collections isn't switched on for your organisation yet."
              : "Consolidated Collections is for restaurant and hospitality businesses."
          }
          action={
            <Link href={bizPath("/business/home")} className="font-saveful-semibold text-sm underline" style={{ color: palette.primary }}>
              Back to Home
            </Link>
          }
        />
      </Page>
    );
  }
  return <>{children}</>;
}
