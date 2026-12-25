"use client";

import { useRouter } from "next/navigation";
import { DashTabs } from "@/components/savers/dashboard/kit";
import { smInput } from "@/components/sell-more/kit";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { cn } from "@/lib/utils";

/** D10, verbatim. */
const BUY_TABS = [
  { key: "market", label: "Marketplace" },
  { key: "purchases", label: "My purchases" },
  { key: "offers", label: "Offers" },
  { key: "saved-searches", label: "Saved searches" },
];

export function BuyTabs({ value }: { value: "market" | "purchases" | "offers" | "saved-searches" }) {
  const ws = useSellMore();
  const router = useRouter();
  return <DashTabs tone="sellMore" label={sellMoreCopy.nav.buying} tabs={BUY_TABS} value={value} onChange={(key) => router.push(ws.href(`/${key}`))} />;
}

/** The site that buys: distance, allowed states and delivery are worked out for it. Hidden when there is one site. */
export function BuyingFor() {
  const ws = useSellMore();
  if (ws.sites.length < 2) return null;
  return (
    <label className="flex min-w-0 items-center gap-2 font-saveful text-[12px] text-[#77727A]">
      <span className="shrink-0">{sellMoreCopy.buy.buyingFor}</span>
      <select
        value={ws.currentSite?.siteId ?? ""}
        onChange={(event) => ws.setSite(Number(event.target.value))}
        className={cn(smInput, "h-8 max-w-[210px] cursor-pointer truncate rounded-[8px] px-2.5 font-saveful-semibold text-[12.5px]")}
      >
        {ws.sites.map((site) => (
          <option key={site.siteId} value={site.siteId}>
            {site.name}
          </option>
        ))}
      </select>
    </label>
  );
}
