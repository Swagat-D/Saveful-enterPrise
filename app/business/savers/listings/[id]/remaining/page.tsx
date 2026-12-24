"use client";

import { use } from "react";
import { RemainingScreen } from "@/components/savers/RemainingScreen";

export default function SaversRemainingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <RemainingScreen listingId={decodeURIComponent(id)} />;
}
