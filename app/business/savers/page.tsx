"use client";

import { Suspense } from "react";
import { SaversDashboard } from "@/components/savers/dashboard/SaversDashboard";
import { SaversLoading } from "@/components/savers/ui";

/** Saveful Savers dashboard, Overview tab (PF1, D01). */
export default function SaversDashboardPage() {
  return (
    <Suspense fallback={<SaversLoading rows={4} />}>
      <SaversDashboard />
    </Suspense>
  );
}
