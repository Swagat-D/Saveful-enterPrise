"use client";

import { Suspense, use } from "react";
import { notFound } from "next/navigation";
import { AdminSaversScreen } from "@/components/savers/admin/AdminSaversScreen";
import { isAdminSaversTab } from "@/components/savers/admin/tabs";
import { SavefulPageLoader } from "@/components/ui/SavefulPageLoader";
import { SAVERS_ENABLED } from "@/lib/saversFlag";

/** `/admin/savers/[tab]` (PF4). Unknown tab or NEXT_PUBLIC_SAVERS_ENABLED off → 404. */
export default function AdminSaversTabPage({ params }: { params: Promise<{ tab: string }> }) {
  const { tab } = use(params);
  if (!SAVERS_ENABLED || !isAdminSaversTab(tab)) notFound();
  return (
    <Suspense fallback={<SavefulPageLoader message="Loading Saveful Savers…" />}>
      <AdminSaversScreen tab={tab} />
    </Suspense>
  );
}
