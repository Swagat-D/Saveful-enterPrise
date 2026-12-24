"use client";

import { Suspense, use } from "react";
import { notFound } from "next/navigation";
import { AdminSaversScreen } from "@/components/savers/admin/AdminSaversScreen";
import { isAdminSaversTab } from "@/components/savers/admin/tabs";
import { SavefulPageLoader } from "@/components/ui/SavefulPageLoader";
import { useAdminSaversAccess } from "@/lib/saversAccess";

/** `/admin/savers/[tab]` (PF4). Unknown tab, flag off, or admin-only preview and not a platform admin → 404. */
export default function AdminSaversTabPage({ params }: { params: Promise<{ tab: string }> }) {
  const { tab } = use(params);
  const access = useAdminSaversAccess();
  if (access === "pending") return <SavefulPageLoader />;
  if (access === "deny" || !isAdminSaversTab(tab)) notFound();
  return (
    <Suspense fallback={<SavefulPageLoader message="Loading Saveful Savers…" />}>
      <AdminSaversScreen tab={tab} />
    </Suspense>
  );
}
