"use client";

import { use } from "react";
import { ProductDetailScreen } from "@/components/savers/ProductDetailScreen";

export default function SaversProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <ProductDetailScreen productId={decodeURIComponent(id)} />;
}
