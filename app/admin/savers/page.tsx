"use client";

import { Suspense } from "react";
import { notFound } from "next/navigation";
import { AdminSaversScreen } from "@/components/savers/admin/AdminSaversScreen";
import { SavefulPageLoader } from "@/components/ui/SavefulPageLoader";
import { SAVERS_ENABLED } from "@/lib/saversFlag";

/** `/admin/savers` → the Marketplace tab (PF4). 404 while NEXT_PUBLIC_SAVERS_ENABLED is off. */
export default function AdminSaversPage() {
  if (!SAVERS_ENABLED) notFound();
  return (
    <Suspense fallback={<SavefulPageLoader message="Loading Saveful Savers…" />}>
      <AdminSaversScreen tab="marketplace" />
    </Suspense>
  );
}
