"use client";

import { use } from "react";
import { ManageListingScreen } from "@/components/savers/ManageListingScreen";

export default function SaversManageListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <ManageListingScreen listingId={decodeURIComponent(id)} />;
}
