"use client";

/** Parts of an order both sides see: the status colour, the steps of M10, and the other business. */
import { Check } from "lucide-react";
import { INK, LINE, MUTED } from "@/components/savers/dashboard/kit";
import type { SmTone } from "@/components/sell-more/kit";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import type { DeliveryReason, OrderStatus, SellMoreOrder } from "@/lib/sellMoreTypes";
import { cn } from "@/lib/utils";

/** D08/M14: purple while it moves, orange while someone has to answer, green when done, red when rejected. */
export function orderTone(status: OrderStatus | string | undefined): SmTone {
  switch (status) {
    case "REQUESTED":
    case "DELIVERED":
      return "orange";
    case "CONFIRMED":
    case "INVOICED":
    case "DISPATCHED":
      return "purple";
    case "COMPLETED":
      return "green";
    case "REJECTED":
      return "red";
    default:
      return "grey";
  }
}

/** M15, verbatim. */
export const DELIVERY_REASONS: { key: DeliveryReason; label: string }[] = [
  { key: "SHORT", label: "Short" },
  { key: "DAMAGED", label: "Damaged" },
  { key: "QUALITY", label: "Quality" },
  { key: "WRONG_PRODUCT", label: "Wrong product" },
];
export const reasonLabel = (key: DeliveryReason | string | null | undefined) =>
  DELIVERY_REASONS.find((item) => item.key === key)?.label ?? "–";

/** M10 steps: a green tick, the current number on purple, or an outlined number. */
export function OrderSteps({ steps }: { steps: SellMoreOrder["steps"] }) {
  return (
    <ol aria-label={sellMoreCopy.order.progress} className="flex flex-col">
      {steps.map((step, index) => {
        const done = step.state === "DONE";
        const current = step.state === "CURRENT";
        return (
          <li key={step.key} aria-current={current ? "step" : undefined} className={cn("flex items-start gap-3 border-t py-2.5 first:border-t-0", LINE)}>
            <span
              aria-hidden
              className={cn(
                "mt-px flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-[1.5px] font-saveful-bold text-[11.5px]",
                done
                  ? "border-saveful-green bg-saveful-green text-white"
                  : current
                    ? "border-sell-more bg-sell-more text-white"
                    : "border-[#BDB6C2] bg-white text-[#5E5966]",
              )}
            >
              {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : index + 1}
            </span>
            <span className="min-w-0 flex-1">
              <span className={cn("block break-words font-saveful-semibold text-[13px] leading-[1.4]", done || current ? INK : "text-[#5E5966]")}>{step.title}</span>
              {step.detail ? <span className={cn("block break-words font-saveful text-[11.5px] leading-[1.4]", MUTED)}>{step.detail}</span> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
