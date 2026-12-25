"use client";

/**
 * D07: what happens when the Sell More switch is changed, shown before saving. Every amount, rate and date comes from
 * the API (`sellMore.terms`, `sellMore.startsOn`); the listings to be paused come from the seller's own live list.
 */
import { useEffect, useState } from "react";
import { SaversNotice } from "@/components/savers/ui";
import { D07 } from "@/lib/savers/modulesCopy";
import { formatLocalDate, formatMoneyShort } from "@/lib/saversFormat";
import type { SaversModules } from "@/lib/saversTypes";
import { listSellerListings } from "@/lib/sellMoreApi";
import type { FeeTerms } from "@/lib/sellMoreTypes";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { commissionText } from "@/lib/sell-more/tiers";

const T = sellMoreCopy.modules;
const SHOWN = 5;

/**
 * "Organisation-wide: any site can list stock or buy. $99 a month, credited against 10% commission on sales. Buyers pay
 * nothing." (D07, verbatim for a flat rate.)
 */
export function sellMoreModuleText(terms: FeeTerms): string {
  const fee =
    terms.monthlyFeeMinor > 0 ? T.monthlyFee(formatMoneyShort(terms.monthlyFeeMinor, terms.currency)) : T.noMonthlyFee;
  return `${D07.sellMoreLead} ${fee} ${commissionText(terms.commission, terms.currency)} commission on sales. ${D07.sellMoreTail}`;
}

export function SellMoreSwitchNotice({ data, turningOn }: { data: SaversModules; turningOn: boolean }) {
  return turningOn ? <SwitchingOn data={data} /> : <SwitchingOff />;
}

function SwitchingOn({ data }: { data: SaversModules }) {
  const terms = data.sellMore.terms ?? null;
  const feeMinor = terms?.monthlyFeeMinor ?? data.sellMore.monthlyFeeMinor ?? data.prices.SELL_MORE;
  const fee = feeMinor == null ? null : formatMoneyShort(feeMinor, terms?.currency ?? data.currency);
  const lines = [
    T.onNoCharge,
    fee === null || feeMinor === null
      ? null
      : feeMinor === 0
        ? T.onNoFee
        : data.sellMore.startsOn
          ? T.onFee(fee, formatLocalDate(data.sellMore.startsOn, true))
          : T.onFeeNoDate(fee),
    terms ? T.onCommission(commissionText(terms.commission, terms.currency)) : null,
  ].filter(Boolean);
  return <SaversNotice tone="info" title={T.onTitle} body={lines.join(" ")} />;
}

type LiveListings = { count: number; titles: string[] };

function SwitchingOff() {
  const [live, setLive] = useState<LiveListings | null | "unknown">(null);
  useEffect(() => {
    let active = true;
    listSellerListings({ tab: "LIVE", page: 1 }).then(
      (page) => {
        if (!active) return;
        setLive({ count: page.counts?.live ?? page.pagination.total, titles: page.rows.slice(0, SHOWN).map((row) => row.title) });
      },
      // The list only adds detail; the sentence above it is always true.
      () => active && setLive("unknown"),
    );
    return () => {
      active = false;
    };
  }, []);
  return (
    <SaversNotice
      tone="warning"
      title={T.offTitle}
      body={
        <>
          {T.offBody}
          <span className="mt-1.5 block" role="status">
            {live === null ? T.offChecking : live === "unknown" ? null : live.count === 0 ? T.offNone : T.offCount(live.count)}
          </span>
          {live && live !== "unknown" && live.count > 0 ? (
            <span className="mt-1 block space-y-0.5">
              {live.titles.map((title, index) => (
                <span key={`${title}-${index}`} className="block break-words font-saveful-semibold">
                  {title}
                </span>
              ))}
              {live.count > live.titles.length ? (
                <span className="block">{T.offMore(live.count - live.titles.length)}</span>
              ) : null}
            </span>
          ) : null}
        </>
      }
    />
  );
}
