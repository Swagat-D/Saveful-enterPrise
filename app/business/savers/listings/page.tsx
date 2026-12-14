"use client";

import { Suspense } from "react";
import { ListingsScreen } from "@/components/savers/ListingsScreen";

export default function SaversListingsPage() {
  return (
    <Suspense fallback={null}>
      <ListingsScreen />
    </Suspense>
  );
}
