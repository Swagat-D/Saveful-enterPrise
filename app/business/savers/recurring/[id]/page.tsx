"use client";

import { Suspense, use } from "react";
import { RecurringRuleScreen } from "@/components/savers/RecurringScreens";

export default function SaversRecurringRulePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <Suspense fallback={null}>
      <RecurringRuleScreen ruleId={decodeURIComponent(id)} />
    </Suspense>
  );
}
