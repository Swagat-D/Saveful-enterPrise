"use client";

import { Suspense, use } from "react";
import { notFound } from "next/navigation";
import { AdminSellMoreScreen } from "@/components/sell-more/admin/AdminSellMoreScreen";
import { SavefulPageLoader } from "@/components/ui/SavefulPageLoader";
import { isAdminSection } from "@/lib/sell-more/admin";
import { useAdminSellMoreAccess } from "@/lib/sellMoreAccess";

/** `/admin/sell-more/[tab]` (D09, D11). Unknown tab, switch off, or the preview and not a platform admin → 404. */
export default function AdminSellMoreTabPage({ params }: { params: Promise<{ tab: string }> }) {
  const { tab } = use(params);
  const access = useAdminSellMoreAccess();
  if (access === "pending") return <SavefulPageLoader />;
  if (access === "deny" || !isAdminSection(tab)) notFound();
  return (
    <Suspense fallback={<SavefulPageLoader message="Loading Sell More…" />}>
      <AdminSellMoreScreen section={tab} />
    </Suspense>
  );
}
