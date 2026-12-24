"use client";

import { Suspense } from "react";
import { notFound } from "next/navigation";
import { AdminSaversScreen } from "@/components/savers/admin/AdminSaversScreen";
import { SavefulPageLoader } from "@/components/ui/SavefulPageLoader";
import { useAdminSaversAccess } from "@/lib/saversAccess";

/**
 * `/admin/savers` → the Marketplace tab (PF4). 404 while NEXT_PUBLIC_SAVERS_ENABLED is off; in its admin-only preview,
 * 404 for anyone but a signed-in platform admin.
 */
export default function AdminSaversPage() {
  const access = useAdminSaversAccess();
  if (access === "pending") return <SavefulPageLoader />;
  if (access === "deny") notFound();
  return (
    <Suspense fallback={<SavefulPageLoader message="Loading Saveful Savers…" />}>
      <AdminSaversScreen tab="marketplace" />
    </Suspense>
  );
}
