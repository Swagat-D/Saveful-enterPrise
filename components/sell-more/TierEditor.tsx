"use client";

/**
 * Commission: one flat rate, or brackets applied like tax brackets (D09; also the terms of one organisation, D06). Each
 * bracket is typed by its upper edge, so there can be no gap or overlap, and the last bracket has no limit. The $8,000
 * example is the server's figure for saved settings; it is never worked out here.
 */
import { Plus, Trash2 } from "lucide-react";
import { ModuleSwitch } from "@/components/savers/ModulesShared";
import { deskBox, deskInput, deskSuffix, deskTd, deskTh } from "@/components/savers/deskKit";
import { currencySymbol } from "@/lib/saversFormat";
import { addTier, removeTier, MAX_TIERS, type CommissionDraft, type TierDraft, type TierErrors } from "@/lib/sell-more/tiers";
import { cn } from "@/lib/utils";

/** D09, verbatim. */
export const TIER_EDITOR = {
  title: "Tiered commission (applied like tax brackets)",
  offFlat: (rate: string) => `Off: flat ${rate || "–"}%`,
  bracket: "Bracket",
  from: "From",
  to: "To",
  rate: "Rate",
  noLimit: "No limit",
};
/** [DRAFT] */
export const TIER_EDITOR_DRAFT = {
  on: "On",
  add: "Add bracket",
  removeColumn: "Remove",
  remove: (n: number) => `Remove bracket ${n}`,
  toLabel: (n: number) => `Bracket ${n}, up to`,
  rateLabel: (n: number) => `Bracket ${n}, rate`,
};

const small = cn(deskBox, "ml-auto h-[30px] w-full max-w-[130px] focus-within:border-sell-more");

export function TierEditor({
  value,
  onChange,
  currency,
  errors,
  disabled,
  example,
}: {
  value: CommissionDraft;
  onChange: (next: CommissionDraft) => void;
  currency: string;
  errors?: TierErrors;
  disabled?: boolean;
  /** "On an $8,000 order: $725", from the server. */
  example?: string | null;
}) {
  const setTier = (index: number, patch: Partial<TierDraft>) =>
    onChange({ ...value, tiers: value.tiers.map((tier, i) => (i === index ? { ...tier, ...patch } : tier)) });
  const symbol = currencySymbol(currency);
  return (
    <div className="flex flex-col gap-[11px]">
      <div className="flex items-center gap-2">
        <ModuleSwitch
          checked={value.tiered}
          label={TIER_EDITOR.title}
          disabled={disabled}
          onChange={(tiered) => onChange({ ...value, tiered })}
        />
        <span className="min-w-0 flex-1 font-saveful-semibold text-[12.5px] leading-[1.3] text-[#1D1B20]">{TIER_EDITOR.title}</span>
        <span className="shrink-0 font-saveful text-[11.5px] text-[#77727A]">
          {value.tiered ? TIER_EDITOR_DRAFT.on : TIER_EDITOR.offFlat(value.rate)}
        </span>
      </div>
      <fieldset disabled={disabled || !value.tiered} className={cn("min-w-0", !value.tiered && "opacity-55")}>
        <legend className="sr-only">{TIER_EDITOR.title}</legend>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] table-fixed border-collapse">
            <thead>
              <tr>
                <th scope="col" className={cn(deskTh(), "w-[18%]")}>{TIER_EDITOR.bracket}</th>
                <th scope="col" className={cn(deskTh("right"), "w-[24%]")}>{TIER_EDITOR.from}</th>
                <th scope="col" className={cn(deskTh("right"), "w-[27%]")}>{TIER_EDITOR.to}</th>
                <th scope="col" className={cn(deskTh("right"), "w-[22%]")}>{TIER_EDITOR.rate}</th>
                <th scope="col" className={cn(deskTh("right"), "w-[9%]")}>
                  <span className="sr-only">{TIER_EDITOR_DRAFT.removeColumn}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {value.tiers.map((tier, index) => {
                const last = index === value.tiers.length - 1;
                const from = index === 0 ? "0" : value.tiers[index - 1]?.upTo || "–";
                const rowErrors = value.tiered ? errors?.rows[index] : undefined;
                return (
                  <tr key={index}>
                    <td className={cn(deskTd(), "font-saveful-semibold text-saveful-green")}>{index + 1}</td>
                    <td className={deskTd("right")}>{from === "–" ? from : `${symbol}${from}`}</td>
                    <td className={deskTd("right")}>
                      {last ? (
                        TIER_EDITOR.noLimit
                      ) : (
                        <>
                          <span className={small}>
                            <span className="font-saveful-semibold text-[13px] text-[#1D1B20]">{symbol}</span>
                            <input
                              inputMode="decimal"
                              aria-label={TIER_EDITOR_DRAFT.toLabel(index + 1)}
                              aria-invalid={rowErrors?.upTo ? true : undefined}
                              value={tier.upTo}
                              onChange={(event) => setTier(index, { upTo: event.target.value })}
                              className={cn(deskInput, "text-right")}
                            />
                          </span>
                          <CellError text={rowErrors?.upTo} />
                        </>
                      )}
                    </td>
                    <td className={deskTd("right")}>
                      <span className={small}>
                        <input
                          inputMode="decimal"
                          aria-label={TIER_EDITOR_DRAFT.rateLabel(index + 1)}
                          aria-invalid={rowErrors?.rate ? true : undefined}
                          value={tier.rate}
                          onChange={(event) => setTier(index, { rate: event.target.value })}
                          className={cn(deskInput, "text-right")}
                        />
                        <span className={deskSuffix}>%</span>
                      </span>
                      <CellError text={rowErrors?.rate} />
                    </td>
                    <td className={deskTd("right")}>
                      <button
                        type="button"
                        aria-label={TIER_EDITOR_DRAFT.remove(index + 1)}
                        disabled={value.tiers.length <= 1}
                        onClick={() => onChange({ ...value, tiers: removeTier(value.tiers, index) })}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] text-[#77727A] outline-none hover:bg-[#F7F5F0] hover:text-savers-red focus-visible:ring-2 focus-visible:ring-sell-more/40 disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={value.tiers.length >= MAX_TIERS}
            onClick={() => onChange({ ...value, tiers: addTier(value.tiers) })}
            className="inline-flex items-center gap-1 rounded-[6px] px-1 py-0.5 font-saveful-semibold text-[12px] text-sell-more outline-none hover:underline focus-visible:ring-2 focus-visible:ring-sell-more/40 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            {TIER_EDITOR_DRAFT.add}
          </button>
          {example ? <p className="font-saveful text-[11.5px] text-[#77727A]">{example}</p> : null}
        </div>
      </fieldset>
    </div>
  );
}

function CellError({ text }: { text?: string }) {
  return text ? (
    <span role="alert" className="mt-1 block font-saveful text-[11px] leading-[1.3] text-savers-red">
      {text}
    </span>
  ) : null;
}
