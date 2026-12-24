"use client";

import { Suspense } from "react";
import { CollectionsScreen } from "@/components/savers/CollectionsScreen";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <CollectionsScreen />
    </Suspense>
  );
}
