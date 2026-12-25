import { notFound } from "next/navigation";
import { SellMoreBusinessLayout } from "@/components/sell-more/SellMoreLayouts";
import { SELL_MORE_ENABLED } from "@/lib/sellMoreFlag";

/**
 * Every /business/sell-more page (and /site/sell-more, which re-exports this layout). With NEXT_PUBLIC_SELL_MORE_ENABLED
 * off or on "admin" the server answers 404 before any Sell More code runs (proxy.ts does so first).
 */
export default function BusinessSellMoreLayout({ children }: { children: React.ReactNode }) {
  if (!SELL_MORE_ENABLED) notFound();
  return <SellMoreBusinessLayout>{children}</SellMoreBusinessLayout>;
}
