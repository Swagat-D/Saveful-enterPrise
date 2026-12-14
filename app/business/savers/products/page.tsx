"use client";

import { Suspense } from "react";
import { ProductsScreen } from "@/components/savers/ProductsScreen";

export default function SaversProductsPage() {
  return (
    <Suspense fallback={null}>
      <ProductsScreen />
    </Suspense>
  );
}
