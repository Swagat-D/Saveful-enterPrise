"use client";

import { Suspense } from "react";
import { ListFoodScreen } from "@/components/savers/ListFoodScreen";

export default function SaversListFoodPage() {
  return (
    <Suspense fallback={null}>
      <ListFoodScreen />
    </Suspense>
  );
}
