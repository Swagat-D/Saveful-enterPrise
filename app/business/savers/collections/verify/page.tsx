"use client";

import { Suspense } from "react";
import { VerifyCodeScreen } from "@/components/savers/CollectionsScreen";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <VerifyCodeScreen />
    </Suspense>
  );
}
