"use client";

import { Suspense } from "react";
import { BusinessGate } from "@/components/business/BusinessGate";
import { BusinessInsightsView } from "@/components/business/BusinessInsightsView";

export default function BusinessInsightsPage() {
  return (
    <BusinessGate>
      <Suspense fallback={null}>
        <BusinessInsightsView />
      </Suspense>
    </BusinessGate>
  );
}
