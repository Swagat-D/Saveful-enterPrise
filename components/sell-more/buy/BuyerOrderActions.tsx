"use client";

/** The buyer's main step on an order: confirm what arrived, or reject it (M15). */
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { emptyReceive, M15, ReceiveDialog, RejectDialog, useDeliveryPhotos, type ReceiveDraft } from "@/components/sell-more/buy/ReceiveDialogs";
import { SmButton } from "@/components/sell-more/kit";
import type { OrderActionProps } from "@/components/sell-more/trade/OrderScreen";
import { can } from "@/lib/sell-more/actions";
import { sellMoreCopy } from "@/lib/sell-more/copy";

export function BuyerOrderActions({ order, onDone, reload }: OrderActionProps) {
  const params = useSearchParams();
  const canReceive = can(order, "RECEIVE");
  const [step, setStep] = useState<"receive" | "reject" | null>(params.get("do") === "receive" && canReceive ? "receive" : null);
  // Kept here, so closing a dialog or going from one to the other loses nothing.
  const [draft, setDraft] = useState<ReceiveDraft>(emptyReceive);
  const photos = useDeliveryPhotos();
  if (!canReceive) return null;
  const common = { order, draft, setDraft, photos, reload };
  const finish = (message: string) => (next: typeof order) => {
    setStep(null);
    onDone(next, message);
  };
  return (
    <>
      <SmButton className="h-9 w-full" onClick={() => setStep("receive")}>
        {M15.title}
      </SmButton>
      {step === "receive" ? (
        <ReceiveDialog {...common} onReject={() => setStep("reject")} onClose={() => setStep(null)} onDone={finish(sellMoreCopy.receive.done)} />
      ) : null}
      {step === "reject" ? (
        <RejectDialog {...common} onClose={() => setStep("receive")} onDone={finish(sellMoreCopy.receive.rejected)} />
      ) : null}
    </>
  );
}
