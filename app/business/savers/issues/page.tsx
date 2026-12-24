"use client";

import { Suspense } from "react";
import { IssuesScreen } from "@/components/savers/IssuesScreen";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <IssuesScreen />
    </Suspense>
  );
}
