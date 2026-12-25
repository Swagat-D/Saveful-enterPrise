import { notFound } from "next/navigation";
import { SellMoreEnterpriseLayout } from "@/components/sell-more/SellMoreLayouts";
import { SELL_MORE_ENABLED } from "@/lib/sellMoreFlag";

/** Sell More for a whole enterprise. Hidden (404) while NEXT_PUBLIC_SELL_MORE_ENABLED is off or on "admin". */
export default function EnterpriseSellMoreLayout({ children }: { children: React.ReactNode }) {
  if (!SELL_MORE_ENABLED) notFound();
  return <SellMoreEnterpriseLayout>{children}</SellMoreEnterpriseLayout>;
}
