"use client";

import { Suspense } from "react";
import { RecurringRuleScreen } from "@/components/savers/RecurringScreens";

export default function SaversNewRecurringPage() {
  return (
    <Suspense fallback={null}>
      <RecurringRuleScreen />
    </Suspense>
  );
}
