"use client";

/** M04, step 1: which stock, how much of it, and what the food is for. */
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Info, Package } from "lucide-react";
import { INK, MUTED } from "@/components/savers/dashboard/kit";
import { ActionError, InfoRows, ProductImage, RadioChips, SmButton, SmInput, SmLink, SmNotice, SmSection, SmSelect } from "@/components/sell-more/kit";
import type { StepProps } from "@/components/sell-more/sell/ListStockScreen";
import { LotPicker } from "@/components/sell-more/sell/pickers";
import { SiteFilter } from "@/components/sell-more/sell/parts";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { useAction } from "@/components/sell-more/useAction";
import { useDraft } from "@/components/sell-more/useDraft";
import { can } from "@/lib/sell-more/actions";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { isStale, sellMoreErrorMessage, type SellMoreError } from "@/lib/sell-more/errors";
import { CONDITION_LABEL, DATE_TYPE_LABEL, dayText, formatWord, labelOf, parseCount } from "@/lib/sell-more/format";
import { splitUnits, stockSum, stockUnits, validateQuantity, type StockUnit } from "@/lib/sell-more/listingSteps";
import { createSellerListing, deleteSellerListing } from "@/lib/sellMoreApi";
import type { Lot, SellerListing } from "@/lib/sellMoreTypes";
import { enumLabel } from "@/lib/savers/taxonomy";
import { cn } from "@/lib/utils";

/** M04, verbatim. */
const M04 = {
  product: "Product",
  lot: "Stock lot",
  quantity: "Quantity to list",
  foodUse: "This food is",
  human: "For people to eat",
  notHuman: "Not for human consumption",
  foodUseNote:
    "Not for human consumption listings are only shown to bioenergy and recovery businesses, and farmers buying animal feed where that’s legal.",
  condition: "Condition",
  storage: "Storage",
  next: "Continue",
};
const T = sellMoreCopy.listing;

type StockForm = { amount: string; unit: StockUnit; foodUse: SellerListing["foodUse"] };

export function StockStep({ draft: step, lot, reloadLot }: { draft: StepProps | null; lot: Lot | null; reloadLot: () => Promise<Lot | null> }) {
  const ws = useSellMore();
  const router = useRouter();
  const params = useSearchParams();
  const listing = step?.listing ?? null;
  const editing = listing !== null && listing.status !== "DRAFT";
  const sameLot = listing !== null && lot?.id === listing.lot.id;
  // A public listing can only go down; a draft can take what the lot still has.
  const most = lot ? (editing && listing ? listing.total : lot.available) : null;
  const start = (): StockForm => {
    const units = sameLot && listing ? listing.total.units : (lot?.available.units ?? 0);
    const split = lot ? splitUnits(units, lot) : { unit: "PALLET" as StockUnit, amount: 0 };
    return { amount: split.amount ? String(split.amount) : "", unit: split.unit, foodUse: listing?.foodUse ?? "HUMAN" };
  };
  const { value: form, patch, clear } = useDraft<StockForm>(`list-stock-${listing ? `${listing.id}-${listing.version}` : "new"}-${lot?.id ?? "none"}`, start());
  const askUse = params.get("ask") === "use";
  const [picking, setPicking] = useState(false);
  const [siteId, setSiteId] = useState(ws.currentSite?.siteId);
  const [problem, setProblem] = useState<{ lot?: string; quantity?: string }>({});
  const { run, busy, error, clearError } = useAction();
  const listable = lot !== null && (sameLot || can(lot, "CREATE_LISTING"));
  const units = lot && most ? stockUnits(lot, Math.max(most.units, 1)) : [];
  const typed = parseCount(form.amount);

  const refused = (e: SellMoreError) => {
    if (isStale(e)) void (step ? step.reload() : reloadLot());
    if (e.code === "SELL_MORE_INSUFFICIENT_STOCK" || e.code === "SELL_MORE_INVALID_QUANTITY") {
      setProblem({ quantity: sellMoreErrorMessage(e) });
      return true;
    }
    if (e.code === "SELL_MORE_LOT_IN_USE") {
      setProblem({ lot: sellMoreErrorMessage(e) });
      return true;
    }
    return false;
  };

  const next = () => {
    clearError();
    if (!lot || !listable || !most) {
      setProblem({ lot: T.lotNeeded });
      return;
    }
    const wrong = validateQuantity(form.amount, form.unit, lot, most);
    setProblem(wrong ? { quantity: wrong } : {});
    if (wrong || typed === null) return;
    const quantity = { format: form.unit, amount: typed };
    if (step && listing && sameLot) {
      const body = {
        quantity,
        ...(listing.notHumanAvailable && !editing ? { foodUse: form.foodUse } : {}),
        ...(editing ? {} : { step: Math.max(2, Number(listing.step) || 1) }),
      };
      void run("save", { ...body, version: listing.version }, () => step.save(body), {
        onError: refused,
        onDone: () => {
          clear();
          step.go(2);
        },
      });
      return;
    }
    void run("save", { lotId: lot.id, quantity }, (key) => createSellerListing({ lotId: lot.id, quantity }, key), {
      onError: refused,
      onDone: (created) => {
        clear();
        // The draft of the other lot is replaced. If this fails, it simply stays under Drafts.
        if (listing) void deleteSellerListing(listing.id).catch(() => undefined);
        // Only now does the server say whether there is a choice about what the food is for.
        router.push(ws.href(`/list/${encodeURIComponent(created.id)}?step=${created.notHumanAvailable ? "1&ask=use" : "2"}`));
      },
    });
  };

  const choose = (picked: Lot) => {
    setPicking(false);
    setProblem({});
    const base = listing ? `/list/${encodeURIComponent(listing.id)}?step=1&` : "/list?";
    router.replace(ws.href(`${base}lot=${encodeURIComponent(picked.id)}`), { scroll: false });
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        next();
      }}
      className="flex flex-col gap-3"
    >
      {askUse && listing?.notHumanAvailable ? <SmNotice title={T.foodUseNeeded} /> : null}
      {listing && lot && !sameLot ? <SmNotice tone="warning" title={T.otherLot} /> : null}
      {lot && !listable ? (
        <SmNotice
          tone="warning"
          title={T.lotUnavailable}
          action={
            lot.openListingId ? (
              <SmLink small variant="outline" href={ws.href(`/listings/${encodeURIComponent(lot.openListingId)}`)}>
                {sellMoreCopy.lot.viewListing}
              </SmLink>
            ) : null
          }
        />
      ) : null}
      <SmSection
        title={M04.lot}
        action={
          !lot && !ws.siteOnly ? <SiteFilter siteId={siteId} onChange={(id) => setSiteId(id ?? undefined)} /> : null
        }
      >
        <div className="flex flex-wrap items-center gap-3.5">
          <ProductImage url={lot?.product.imageUrl} className="h-16 w-16 border border-[#E6E2DA] bg-white" />
          <div className="min-w-0 flex-1 basis-[220px]">
            <p className={cn("break-words font-saveful-bold text-[15px] leading-[1.35]", lot ? INK : MUTED)}>{lot ? lot.product.name : T.chooseLot}</p>
            {lot ? <p className={cn("break-words font-saveful text-[12px]", MUTED)}>{[`${M04.lot} ${lot.batchNumber}`, ws.siteOnly ? "" : lot.siteName].filter(Boolean).join(" · ")}</p> : null}
          </div>
          {editing ? null : (
            <SmButton variant="outline" icon={<Package className="h-3.5 w-3.5" aria-hidden />} disabled={busy !== null} onClick={() => setPicking(true)}>
              {lot ? sellMoreCopy.change : T.chooseLot}
            </SmButton>
          )}
        </div>
        {problem.lot ? (
          <p role="alert" className="mt-2 font-saveful text-[11.5px] text-[#B3261E]">
            {problem.lot}
          </p>
        ) : null}
        {lot ? (
          <div className="mt-2">
            <InfoRows
              rows={[
                { label: M04.condition, value: labelOf(CONDITION_LABEL, lot.condition) },
                lot.foodDate && lot.foodDateType !== "NOT_APPLICABLE"
                  ? { label: DATE_TYPE_LABEL[lot.foodDateType], value: dayText(lot.foodDate, { year: true }) }
                  : { label: sellMoreCopy.lot.note, value: lot.conditionNote ?? "–" },
                { label: M04.storage, value: [enumLabel(lot.product.storage), lot.product.storageNotes ?? ""].filter(Boolean).join(", ") },
              ]}
            />
          </div>
        ) : null}
      </SmSection>

      {lot && most && listable ? (
        <SmSection title={M04.quantity}>
          <div className="flex flex-wrap items-center gap-2.5">
            <SmInput
              aria-label={`${M04.quantity}, ${formatWord(form.unit, typed ?? 2)}`}
              aria-required
              aria-invalid={Boolean(problem.quantity) || undefined}
              inputMode="numeric"
              maxLength={9}
              disabled={busy !== null}
              value={form.amount}
              onChange={(event) => {
                patch({ amount: event.target.value.replace(/\D/g, "") });
                setProblem({});
              }}
              className="w-[120px] font-saveful-bold text-[15px]"
            />
            {units.length > 1 ? (
              <SmSelect aria-label={T.countIn} value={form.unit} disabled={busy !== null} onChange={(event) => patch({ unit: event.target.value as StockUnit })} className="w-auto">
                {units.map((unit) => (
                  <option key={unit} value={unit}>
                    {formatWord(unit, typed ?? 2)}
                  </option>
                ))}
              </SmSelect>
            ) : (
              <span className={cn("font-saveful-semibold text-[13px]", INK)}>{formatWord(form.unit, typed ?? 2)}</span>
            )}
            <span aria-live="polite" className={cn("font-saveful text-[12.5px]", MUTED)}>
              {typed ? stockSum(typed, form.unit, lot) : ""}
            </span>
          </div>
          {problem.quantity ? (
            <p role="alert" className="mt-1.5 font-saveful text-[11.5px] text-[#B3261E]">
              {problem.quantity}
            </p>
          ) : (
            <p className={cn("mt-1.5 font-saveful text-[11.5px]", MUTED)}>{editing ? T.lowerOnly : T.canList(most.label)}</p>
          )}
        </SmSection>
      ) : null}

      {listing?.notHumanAvailable && !editing && sameLot ? (
        <SmSection title={M04.foodUse}>
          <RadioChips
            label={M04.foodUse}
            hideLabel
            required
            options={[
              { key: "HUMAN" as const, label: M04.human },
              { key: "NOT_HUMAN" as const, label: M04.notHuman },
            ]}
            value={form.foodUse}
            onChange={(foodUse) => patch({ foodUse })}
          />
          <p className="mt-3 flex items-start gap-2 rounded-[10px] bg-sell-more-tint px-3 py-2.5 font-saveful text-[12px] leading-[1.5] text-[#1D1B20]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-sell-more" aria-hidden />
            {M04.foodUseNote}
          </p>
        </SmSection>
      ) : null}

      <ActionError error={error} />
      <div className="flex flex-wrap justify-end gap-2">
        <SmLink variant="secondary" href={ws.href(editing && listing ? `/listings/${encodeURIComponent(listing.id)}` : "/listings")}>
          {sellMoreCopy.cancel}
        </SmLink>
        <SmButton type="submit" busy={busy !== null} busyLabel={sellMoreCopy.saving}>
          {editing ? T.saveChanges : M04.next}
          {editing ? null : <ArrowRight className="h-3.5 w-3.5" aria-hidden />}
        </SmButton>
      </div>
      {picking ? <LotPicker siteId={siteId} onPick={choose} onClose={() => setPicking(false)} /> : null}
    </form>
  );
}
