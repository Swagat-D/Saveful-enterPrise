"use client";

import { Suspense } from "react";
import { notFound } from "next/navigation";
import { AdminSellMoreScreen } from "@/components/sell-more/admin/AdminSellMoreScreen";
import { SavefulPageLoader } from "@/components/ui/SavefulPageLoader";
import { useAdminSellMoreAccess } from "@/lib/sellMoreAccess";

/**
 * `/admin/sell-more` → the Marketplace tab (D11). 404 while NEXT_PUBLIC_SELL_MORE_ENABLED is off; in its admin-only
 * preview, 404 for anyone but a signed-in platform admin.
 */
export default function AdminSellMorePage() {
  const access = useAdminSellMoreAccess();
  if (access === "pending") return <SavefulPageLoader />;
  if (access === "deny") notFound();
  return (
    <Suspense fallback={<SavefulPageLoader message="Loading Sell More…" />}>
      <AdminSellMoreScreen section="marketplace" />
    </Suspense>
  );
}
