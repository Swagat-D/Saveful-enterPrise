"use client";

import { Suspense } from "react";
import { PreparationScreen } from "@/components/savers/CollectionsScreen";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <PreparationScreen />
    </Suspense>
  );
}
