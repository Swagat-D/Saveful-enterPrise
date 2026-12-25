"use client";

/**
 * Home card for Sell More, the same frame as Make Food Count's: picture, one line, one button. Draws nothing while the
 * switch is off, and when the server says Sell More is not available to this business.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/consolidated/Icon";
import { bizPath } from "@/lib/businessPaths";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { getSetup } from "@/lib/sellMoreApi";
import { SELL_MORE_ENABLED } from "@/lib/sellMoreFlag";
import type { SellMoreSetup } from "@/lib/sellMoreTypes";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.homeCard;

export function SellMoreHomeCard({ className }: { className?: string }) {
  return SELL_MORE_ENABLED ? <HomeCard className={className} /> : null;
}

function HomeCard({ className }: { className?: string }) {
  const [status, setStatus] = useState<SellMoreSetup["status"] | null>(null);
  useEffect(() => {
    let active = true;
    getSetup().then(
      (setup) => active && setStatus(setup.status),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, []);
  if (!status) return null;
  return (
    <section
      aria-labelledby="sell-more-home"
      className={cn("min-w-0 overflow-hidden rounded-2xl border border-[#E7E4DC] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]", className)}
    >
      <div className="flex gap-3 p-4 sm:p-5">
        <div className="min-w-0 flex-1">
          <span className="inline-flex rounded-full bg-sell-more px-2 py-0.5 font-saveful-semibold text-[11px] text-white">{T.badge}</span>
          <h2 id="sell-more-home" className="mt-2 font-saveful-bold text-base text-[#1D1B20]">
            {T.title}
          </h2>
          <p className="mt-1 font-saveful text-sm text-[#1D1B20]">{T.body}</p>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/sell-more/sell-more-home.png" alt="" width={96} height={96} className="h-24 w-24 shrink-0 object-contain" />
      </div>
      <div className="px-4 pb-4 sm:px-5 sm:pb-5">
        <Link
          href={bizPath("/business/sell-more")}
          className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-sell-more px-4 font-saveful-semibold text-sm text-white shadow-sm outline-none transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-sell-more/40 focus-visible:ring-offset-2"
        >
          {status === "NONE" ? T.setUp : T.open}
          <Icon name="arrow-forward" size={18} color="#fff" />
        </Link>
      </div>
    </section>
  );
}
