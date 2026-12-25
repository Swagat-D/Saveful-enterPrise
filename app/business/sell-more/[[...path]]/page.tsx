"use client";

import { Suspense, use } from "react";
import { SmLoading } from "@/components/sell-more/kit";
import { SellMoreRouter } from "@/components/sell-more/SellMoreRouter";

/** Every Sell More page of the business portal: components/sell-more/SellMoreRouter.tsx lists the addresses. */
export default function SellMorePage({ params }: { params: Promise<{ path?: string[] }> }) {
  const { path } = use(params);
  return (
    <Suspense fallback={<SmLoading rows={5} />}>
      <SellMoreRouter path={path} />
    </Suspense>
  );
}
