"use client";

import { Suspense, use } from "react";
import { SaversDashboard } from "@/components/savers/dashboard/SaversDashboard";
import { SaversLoading } from "@/components/savers/ui";

/** Saveful Savers dashboard tab (PF1): overview · payments · sites · listing-sales · customers · food-donated. */
export default function SaversDashboardTabPage({ params }: { params: Promise<{ tab: string }> }) {
  const { tab } = use(params);
  return (
    <Suspense fallback={<SaversLoading rows={4} />}>
      <SaversDashboard slug={decodeURIComponent(tab)} />
    </Suspense>
  );
}
