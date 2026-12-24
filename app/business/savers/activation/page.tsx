"use client";

import { Suspense } from "react";
import { ActivationScreen } from "@/components/savers/ActivationScreen";

export default function SaversActivationPage() {
  return (
    <Suspense fallback={null}>
      <ActivationScreen />
    </Suspense>
  );
}
