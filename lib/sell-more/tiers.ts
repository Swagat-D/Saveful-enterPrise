/**
 * Commission brackets as an admin edits them (D06, D09) and as text. A bracket is stored by its upper edge only
 * (`upToMinor`, null on the last one), so brackets can't have gaps or overlap: each one starts where the one before
 * ends. Reading and checking typed input only; the commission itself is always worked out by the server.
 */
import { formatMoneyShort } from "@/lib/saversFormat";
import { parseMoneyInput } from "@/lib/savers/listingForm";
import { bpsToPercentText, minorToInput, parsePercentToBps } from "@/lib/savers/modules";
import type { Commission, CommissionTier } from "@/lib/sellMoreTypes";

/** svforb's limit (`ArrayMaxSize(10)`). */
export const MAX_TIERS = 10;

export type TierDraft = { upTo: string; rate: string };
export type CommissionDraft = { tiered: boolean; rate: string; tiers: TierDraft[] };
export type TierErrors = { rate?: string; rows: { upTo?: string; rate?: string }[] };

export const TIER_COPY = {
  /** [DRAFT] */
  rateInvalid: "Enter a percentage between 0 and 100.",
  amountInvalid: "Enter an amount.",
  notHigher: "Must be higher than the bracket before.",
};

export function commissionDraft(commission: Commission | null | undefined): CommissionDraft {
  const tiers = commission?.tiers ?? [];
  return {
    tiered: commission?.calc === "TIERED",
    rate: commission?.rateBps == null ? "" : bpsToPercentText(commission.rateBps),
    tiers: tiers.length
      ? tiers.map((tier) => ({ upTo: minorToInput(tier.upToMinor), rate: bpsToPercentText(tier.rateBps) }))
      : [{ upTo: "", rate: commission?.rateBps == null ? "" : bpsToPercentText(commission.rateBps) }],
  };
}

/** Adds a bracket before the open-ended last one, which keeps "No limit". */
export function addTier(tiers: TierDraft[]): TierDraft[] {
  if (tiers.length >= MAX_TIERS) return tiers;
  const last = tiers[tiers.length - 1] ?? { upTo: "", rate: "" };
  return [...tiers.slice(0, -1), { upTo: "", rate: last.rate }, { upTo: "", rate: "" }];
}

/** Removes one bracket; the next one then starts where the removed one did, and the last is always open-ended. */
export function removeTier(tiers: TierDraft[], index: number): TierDraft[] {
  if (tiers.length <= 1) return tiers;
  const next = tiers.filter((_, i) => i !== index);
  return next.map((tier, i) => (i === next.length - 1 ? { ...tier, upTo: "" } : tier));
}

/** The commission to send, or the errors beside the fields. */
export function readCommission(draft: CommissionDraft): { commission: Commission | null; errors: TierErrors } {
  if (!draft.tiered) {
    const rateBps = parsePercentToBps(draft.rate);
    return rateBps === null
      ? { commission: null, errors: { rate: TIER_COPY.rateInvalid, rows: [] } }
      : { commission: { calc: "FLAT", rateBps, tiers: [] }, errors: { rows: [] } };
  }
  const tiers: CommissionTier[] = [];
  const rows: TierErrors["rows"] = [];
  let previous = 0;
  let failed = false;
  draft.tiers.forEach((tier, index) => {
    const row: { upTo?: string; rate?: string } = {};
    const last = index === draft.tiers.length - 1;
    const rateBps = parsePercentToBps(tier.rate);
    if (rateBps === null) row.rate = TIER_COPY.rateInvalid;
    let upToMinor: number | null = null;
    if (!last) {
      upToMinor = parseMoneyInput(tier.upTo);
      if (upToMinor === null || upToMinor <= 0) row.upTo = TIER_COPY.amountInvalid;
      else if (upToMinor <= previous) row.upTo = TIER_COPY.notHigher;
      else previous = upToMinor;
    }
    if (row.rate || row.upTo) failed = true;
    rows.push(row);
    tiers.push({ upToMinor, rateBps: rateBps ?? 0 });
  });
  return failed || !tiers.length
    ? { commission: null, errors: { rows } }
    : { commission: { calc: "TIERED", rateBps: null, tiers }, errors: { rows } };
}

export function sameCommission(a: Commission | null | undefined, b: Commission | null | undefined): boolean {
  if (!a || !b || a.calc !== b.calc) return false;
  if (a.calc === "FLAT") return a.rateBps === b.rateBps;
  return (
    a.tiers.length === b.tiers.length &&
    a.tiers.every((tier, i) => tier.upToMinor === b.tiers[i]?.upToMinor && tier.rateBps === b.tiers[i]?.rateBps)
  );
}

const rateText = (bps: number) => `${bpsToPercentText(bps)}%`;

/** "10%", or "10% up to $5,000, 7.5% to $20,000, then 5%" (the wording svforb uses). */
export function commissionText(commission: Commission, currency: string): string {
  if (commission.calc === "FLAT") return rateText(commission.rateBps ?? 0);
  if (commission.tiers.length === 1) return rateText(commission.tiers[0]?.rateBps ?? 0);
  return commission.tiers
    .map((tier, index) =>
      tier.upToMinor === null
        ? `then ${rateText(tier.rateBps)}`
        : `${rateText(tier.rateBps)} ${index === 0 ? "up to" : "to"} ${formatMoneyShort(tier.upToMinor, currency)}`,
    )
    .join(", ");
}

/** "10% flat" or "Tiered", the table text of D09. */
export function commissionShort(commission: Commission | null | undefined): string {
  if (!commission) return "–";
  return commission.calc === "TIERED" ? "Tiered" : `${rateText(commission.rateBps ?? 0)} flat`;
}
