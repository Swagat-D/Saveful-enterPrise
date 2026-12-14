"use client";

import { Suspense } from "react";
import { RecallScreen } from "@/components/savers/RecallScreen";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <RecallScreen />
    </Suspense>
  );
}
