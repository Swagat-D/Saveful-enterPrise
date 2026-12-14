"use client";

import { Suspense } from "react";
import { BulkListScreen } from "@/components/savers/BulkListScreen";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <BulkListScreen />
    </Suspense>
  );
}
