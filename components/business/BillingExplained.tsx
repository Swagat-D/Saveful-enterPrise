"use client";

/**
 * "How your billing works" on the Plans page: what the business pays Saveful for, how much and when. The plan, Saveful
 * Savers and Sell More are three separate charges, and two of them can be A$99, so each one says what it covers.
 * Savers and Sell More only show while their switch is fully on. Amounts come from the API.
 * It can be folded to its title; this browser remembers that.
 */
import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { formatPlanPrice } from "@/lib/businessPlanCopy";
import { SAVERS_ENABLED } from "@/lib/saversFlag";
import { getActivation } from "@/lib/saversApi";
import { percent } from "@/lib/saversFormat";
import { getSetup } from "@/lib/sellMoreApi";
import { SELL_MORE_ENABLED } from "@/lib/sellMoreFlag";
import type { FeeTerms, SellMoreSetup } from "@/lib/sellMoreTypes";

export type PlanCharge = {
  name: string;
  /** "A$99 per site/month"; null when the price isn't in the catalogue. */
  price: string | null;
  /** "4 sites · A$396/month" */
  estimate: string | null;
  when: string;
};

export const billingExplainedCopy = {
  title: "How your billing works",
  intro: "Each product is charged separately.",
  show: "Show",
  hide: "Hide",
  what: "What you pay for",
  howMuch: "How much",
  whenLabel: "When you pay",
  planCovers: "Your Saveful plan. It covers every site you’re billed for.",
  agreed: "The price agreed with Saveful",
  savers: "Saveful Savers",
  saversCovers: "Selling surplus food to the public. Not part of your plan.",
  saversRate: (rate: string) => `${rate} of each sale, after the card processing fee`,
  saversNoFee: "No monthly fee",
  saversWhen: "Taken from your payout, so there is no bill to pay.",
  sellMore: "Sell More",
  sellMoreCovers: "Selling surplus stock to other businesses. Not part of your plan.",
  sellMoreRate: (rate: string) => `${rate} commission on each sale`,
  sellMoreTiered: (rate: string) => `Commission on each sale: from ${rate}, lower on larger orders`,
  sellMoreMinimum: (fee: string) => `At least ${fee} a month for your whole business. Your commission counts towards it.`,
  sellMoreNoMinimum: "No monthly minimum",
  sellMoreGst: "GST is added to these fees. Buying is free.",
  byCard: "Commission when the buyer accepts the delivery. If it comes to less than the minimum, the difference is charged after the month ends.",
  byCardNoMinimum: "When the buyer accepts the delivery.",
  byInvoice: "On one invoice after each month.",
  notYet: "You pay nothing now. The minimum starts on the 1st of the month after Saveful approves you to sell.",
  notYetNoMinimum: "You pay nothing until you sell.",
} as const;
const T = billingExplainedCopy;

const FOLDED_KEY = "saveful:billing-explained-folded";
function readFolded(): boolean {
  try {
    return window.localStorage.getItem(FOLDED_KEY) === "1";
  } catch {
    return false; // on the server, or storage is blocked
  }
}

export function BillingExplained({ plan }: { plan: PlanCharge | null }) {
  const [saversBps, setSaversBps] = useState<number | null>(null);
  const [setup, setSetup] = useState<SellMoreSetup | null>(null);
  // The page renders this only after its data has loaded, so never on the server.
  const [folded, setFolded] = useState(readFolded);
  const toggle = () => {
    setFolded(!folded);
    try {
      window.localStorage.setItem(FOLDED_KEY, folded ? "0" : "1");
    } catch {
      // Not remembered, still works.
    }
  };
  useEffect(() => {
    let active = true;
    // A business that can't use one of them gets an error here: its row stays away.
    if (SAVERS_ENABLED) {
      getActivation().then(
        (answer) => active && setSaversBps(answer.market?.commissionBps ?? null),
        () => undefined,
      );
    }
    if (SELL_MORE_ENABLED) {
      getSetup().then(
        (answer) => active && setSetup(answer),
        () => undefined,
      );
    }
    return () => {
      active = false;
    };
  }, []);

  const fees = setup?.fees ?? null;
  if (!plan && saversBps === null && !fees) return null;
  return (
    <section
      aria-labelledby="billing-explained"
      className="overflow-hidden rounded-2xl border border-[#E7E4DC] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
    >
      <h2 id="billing-explained">
        <button
          type="button"
          aria-expanded={!folded}
          aria-controls="billing-explained-table"
          onClick={toggle}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left outline-none transition-colors hover:bg-[#FAF9F6] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-saveful-green/40 sm:px-5"
        >
          <span className="min-w-0">
            <span className="block font-saveful-bold text-base text-[#1A1A1B]">{T.title}</span>
            {folded ? null : <span className="mt-0.5 block font-saveful text-sm font-normal text-[#6B6A65]">{T.intro}</span>}
          </span>
          <span className="flex shrink-0 items-center gap-1 font-saveful-semibold text-[13px] text-saveful-green">
            {folded ? T.show : T.hide}
            <ChevronDown className={`h-4 w-4 transition-transform motion-reduce:transition-none ${folded ? "" : "rotate-180"}`} aria-hidden />
          </span>
        </button>
      </h2>
      <table id="billing-explained-table" hidden={folded} className={folded ? "hidden" : "block w-full text-left md:table"}>
        <thead className="sr-only md:not-sr-only md:table-header-group">
          <tr className="border-t border-[#EFEDE7] font-saveful-semibold text-xs text-[#6B6A65]">
            <th scope="col" className="w-[34%] px-5 py-2">{T.what}</th>
            <th scope="col" className="w-[33%] px-5 py-2">{T.howMuch}</th>
            <th scope="col" className="px-5 py-2">{T.whenLabel}</th>
          </tr>
        </thead>
        <tbody className="block md:table-row-group">
          {plan ? (
            <Row name={plan.name} covers={T.planCovers} amount={plan.price ?? T.agreed} details={plan.estimate ? [plan.estimate] : []} when={plan.when} />
          ) : null}
          {saversBps !== null ? (
            <Row name={T.savers} covers={T.saversCovers} amount={T.saversRate(percent(saversBps / 100))} details={[T.saversNoFee]} when={T.saversWhen} />
          ) : null}
          {setup && fees ? (
            <Row
              name={T.sellMore}
              covers={T.sellMoreCovers}
              amount={commissionText(fees)}
              details={[fees.monthlyFeeMinor > 0 ? T.sellMoreMinimum(formatPlanPrice(fees.monthlyFeeMinor / 100, fees.currency)) : T.sellMoreNoMinimum, T.sellMoreGst]}
              when={sellMoreWhen(setup, fees)}
            />
          ) : null}
        </tbody>
      </table>
    </section>
  );
}

function commissionText({ commission }: FeeTerms): string {
  if (commission.calc === "FLAT" && commission.rateBps !== null) return T.sellMoreRate(percent(commission.rateBps / 100));
  return T.sellMoreTiered(percent((commission.tiers[0]?.rateBps ?? 0) / 100));
}

function sellMoreWhen(setup: SellMoreSetup, fees: FeeTerms): string {
  const minimum = fees.monthlyFeeMinor > 0;
  const approvedSeller = setup.status === "APPROVED" && setup.roles.seller && !setup.blockers.some((code) => String(code).endsWith("NOT_APPROVED"));
  if (!approvedSeller) return minimum ? T.notYet : T.notYetNoMinimum;
  if (fees.invoicedMonthly) return T.byInvoice;
  return minimum ? T.byCard : T.byCardNoMinimum;
}

function Row({ name, covers, amount, details, when }: { name: string; covers: string; amount: ReactNode; details: string[]; when: string }) {
  const cell = "block px-4 sm:px-5 md:table-cell md:py-3.5";
  return (
    <tr className="block border-t border-[#EFEDE7] py-3 align-top md:table-row md:py-0">
      <th scope="row" className={cell}>
        <span className="block font-saveful-semibold text-sm text-[#1A1A1B]">{name}</span>
        <span className="mt-0.5 block font-saveful text-[13px] font-normal leading-[1.45] text-[#6B6A65]">{covers}</span>
      </th>
      <td className={`${cell} mt-2 md:mt-0`}>
        <span className="block font-saveful-semibold text-sm text-[#1A1A1B]">{amount}</span>
        {details.map((line) => (
          <span key={line} className="mt-0.5 block font-saveful text-[13px] leading-[1.45] text-[#6B6A65]">
            {line}
          </span>
        ))}
      </td>
      <td className={`${cell} mt-2 font-saveful text-[13px] leading-[1.45] text-[#4F4E4A] md:mt-0`}>{when}</td>
    </tr>
  );
}
