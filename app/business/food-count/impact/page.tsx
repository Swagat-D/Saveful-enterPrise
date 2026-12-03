"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { FoodImpactView } from "@/components/mfc/FoodImpactView";
import { MfcSkeleton } from "@/components/mfc/ui";

export default function FoodImpactPage() {
  return (
    <Suspense fallback={<MfcSkeleton lines={3} />}>
      <FoodImpactRoute />
    </Suspense>
  );
}

function FoodImpactRoute() {
  const params = useSearchParams();
  return <FoodImpactView initialView={params.get("view")} />;
}
