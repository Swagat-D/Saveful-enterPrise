"use client";

/**
 * M05, step 2: the ways to sell and their prices, the minimum order, and the saving. "You keep about" and the percent
 * off are always the server's: while a draft is priced, it is saved after a short pause and its answer is shown.
 */
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, CreditCard, Tag } from "lucide-react";
import { card, INK, MUTED } from "@/components/savers/dashboard/kit";
import {
  ActionError,
  CheckChips,
  MoneyInput,
  SmButton,
  SmCheckbox,
  SmField,
  SmInput,
  SmLink,
  SmNotice,
  SmPill,
  SmSection,
  SmSelect,
} from "@/components/sell-more/kit";
import { comparisonText } from "@/components/sell-more/buy/ListingScreen";
import type { StepProps } from "@/components/sell-more/sell/ListStockScreen";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { useAction } from "@/components/sell-more/useAction";
import { useDraft } from "@/components/sell-more/useDraft";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { isStale, sellMoreErrorMessage, type SellMoreError } from "@/lib/sell-more/errors";
import { FORMAT_LABEL, formatWord, parseCount } from "@/lib/sell-more/format";
import {
  formatHolds,
  formatsOf,
  hasMultiples,
  pricingBody,
  pricingFormOf,
  slot,
  validatePricing,
  type FormatForm,
  type PricingErrors,
  type PricingForm,
} from "@/lib/sell-more/listingSteps";
import type { BuyerCan, ComparisonType, FormatKey, SellerListing } from "@/lib/sellMoreTypes";
import { formatMoney, formatMoneyShort, percent } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

/** M05, verbatim. */
const M05 = {
  price: "Price",
  minimum: "Minimum",
  multiples: "Multiples of",
  unitHint: "Turn on if you can fulfil single-product orders.",
  buyersCan: "Buyers can",
  minimumOrder: "Minimum order value",
  minimumHint: (amount: string) => `Saveful’s minimum is ${amount}. You can set it higher.`,
  saving: "Show a saving",
  off: (value: string) => `${value} off`,
  comparedWith: "Compared with",
  our: (type: ComparisonType) => `Our ${comparisonText(type)}`,
  genuine: "This is a genuine price we have charged recently",
  genuineHint: "You may be asked for a price list or invoice.",
  keep: (amount: string, noun: string) => `You keep about ${amount} per ${noun}`,
  keepBody: (commission: string) => `After Saveful’s ${commission}, charged when the buyer confirms delivery.`,
  next: "Continue",
};
export const BUYER_CAN: { key: BuyerCan; label: string }[] = [
  { key: "BUY_NOW", label: "Buy Now" },
  { key: "OFFER", label: "Make an offer" },
  { key: "QUESTION", label: "Ask a question" },
];
const COMPARISONS: ComparisonType[] = ["NORMAL_WHOLESALE", "LAST_INVOICE", "LIST_PRICE"];
const T = sellMoreCopy.listing;
const PAUSE_MS = 900;

export function PricingStep({ listing, save, reload, go }: StepProps) {
  const ws = useSellMore();
  const params = useSearchParams();
  const isDraft = listing.status === "DRAFT";
  const [firstVersion] = useState(listing.version);
  const draft = useDraft<PricingForm>(`list-price-${listing.id}-${firstVersion}`, pricingFormOf(listing));
  const { value: form, dirty, settle } = draft;
  const { currency } = listing;
  const platformMinimum = listing.platformMinimumMinor ?? ws.setup?.fees?.minimumOrderMinor ?? 0;
  const minimumText = formatMoneyShort(platformMinimum, currency);
  const check = () => validatePricing(form, platformMinimum, minimumText);
  // "Fix" on the review page opens this step with what is wrong.
  const [errors, setErrors] = useState<PricingErrors>(() => (params.get("fix") ? check() : {}));
  const { run, busy, error, clearError } = useAction();
  const top = useRef<HTMLDivElement>(null);
  const locked = busy !== null;
  const formats = formatsOf(listing);
  const comparable = formats.filter((key) => form.formats[key]?.on);
  const compared = comparable.includes(form.saving.format) ? form.saving.format : (comparable[0] ?? form.saving.format);

  const priced = !Object.keys(check()).some((key) => /^(formats|price|min:|multiple|minimumOrder)/.test(key));
  useEffect(() => {
    if (!isDraft || !dirty || !priced || locked) return;
    const id = window.setTimeout(() => {
      const sent = form;
      // A failed attempt says nothing here: "Continue" sends the same again and shows the reason.
      save(pricingBody(sent)).then(
        () => settle(sent),
        () => undefined,
      );
    }, PAUSE_MS);
    return () => window.clearTimeout(id);
  }, [form, isDraft, dirty, priced, locked, save, settle]);

  const drop = (...keys: (keyof PricingErrors)[]) =>
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !keys.includes(key as keyof PricingErrors))) as PricingErrors);
  const setFormat = (key: FormatKey, change: Partial<FormatForm>) => {
    const now = form.formats[key];
    if (!now) return;
    draft.patch({ formats: { ...form.formats, [key]: { ...now, ...change } } });
    drop("formats", slot("price", key), slot("min", key), slot("multiple", key));
  };
  const setSaving = (change: Partial<PricingForm["saving"]>) => {
    draft.patch({ saving: { ...form.saving, format: compared, ...change } });
    drop("comparison", "genuine");
  };

  const refused = (e: SellMoreError) => {
    // What was typed stays; only the version behind it is new.
    if (isStale(e)) void reload();
    const at: keyof PricingErrors | null =
      e.code === "SELL_MORE_BELOW_MINIMUM"
        ? "minimumOrder"
        : e.code === "SELL_MORE_INVALID_PRICE" || e.code === "SELL_MORE_INVALID_QUANTITY" || e.code === "SELL_MORE_PACKAGING_REQUIRED"
          ? "formats"
          : null;
    if (!at) return false;
    setErrors({ [at]: at === "formats" && e.code !== "SELL_MORE_PACKAGING_REQUIRED" ? T.pricesRefused : sellMoreErrorMessage(e) });
    top.current?.scrollIntoView?.({ block: "nearest" });
    return true;
  };
  const submit = () => {
    clearError();
    const found = check();
    setErrors(found);
    if (Object.keys(found).length) {
      top.current?.scrollIntoView?.({ block: "nearest" });
      return;
    }
    const body = { ...pricingBody({ ...form, saving: { ...form.saving, format: compared } }), ...(isDraft ? { step: Math.max(3, Number(listing.step) || 1) } : {}) };
    void run("save", { ...body, version: listing.version }, () => save(body), {
      onError: refused,
      onDone: () => {
        draft.clear();
        settle(form);
        go(3);
      },
    });
  };

  const wrong = Object.keys(errors).length > 0;
  const saving = listing.saving;
  const limit = ws.setup?.fees?.savingLimitPercent ?? null;
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="flex flex-col gap-3 lg:flex-row lg:items-start"
    >
      <fieldset disabled={locked} className="flex min-w-0 flex-1 flex-col gap-3">
        <div ref={top} className="flex flex-col gap-3 empty:hidden">
          {wrong ? <SmNotice tone="danger" title={errors.formats ?? sellMoreCopy.lot.checkFields} /> : null}
        </div>
        {formats.map((key) => {
          const value = form.formats[key];
          return value ? (
            <FormatCard
              key={key}
              format={key}
              form={value}
              holds={formatHolds(key, listing.lot)}
              all={(isDraft ? listing.total : listing.available).label}
              currency={currency}
              errors={errors}
              onChange={(change) => setFormat(key, change)}
            />
          ) : null;
        })}
        <section className={cn(card, "flex flex-col gap-4 p-3.5")}>
          <CheckChips
            label={M05.buyersCan}
            required
            options={BUYER_CAN}
            value={form.buyersCan}
            onChange={(buyersCan) => {
              draft.patch({ buyersCan });
              drop("buyersCan");
            }}
            error={errors.buyersCan}
          />
          <SmField label={M05.minimumOrder} required error={errors.minimumOrder} hint={platformMinimum > 0 ? M05.minimumHint(minimumText) : null} className="max-w-[320px]">
            {(control) => (
              <MoneyInput
                {...control}
                currency={currency}
                value={form.minimumOrder}
                onChange={(event) => {
                  draft.patch({ minimumOrder: event.target.value });
                  drop("minimumOrder");
                }}
              />
            )}
          </SmField>
        </section>
      </fieldset>

      <div className="flex w-full shrink-0 flex-col gap-3 lg:w-[360px]">
        <SmSection
          title={M05.saving}
          action={form.saving.on && !dirty && saving?.shown && saving.percent !== null ? <SmPill tone="green">{M05.off(percent(saving.percent))}</SmPill> : null}
        >
          <fieldset disabled={locked} className="flex min-w-0 flex-col gap-3">
            <SmCheckbox checked={form.saving.on} onChange={(on) => setSaving({ on })}>
              <span className="flex items-center gap-1.5 font-saveful-semibold text-[13px]">
                <Tag className="h-4 w-4 text-saveful-green" aria-hidden />
                {T.savingSwitch}
              </span>
            </SmCheckbox>
            {form.saving.on ? (
              <>
                <SmField label={M05.comparedWith} required>
                  {(control) => (
                    <SmSelect {...control} value={form.saving.type} onChange={(event) => setSaving({ type: event.target.value as ComparisonType, genuine: false })}>
                      {COMPARISONS.map((type) => (
                        <option key={type} value={type}>
                          {M05.our(type)}
                        </option>
                      ))}
                    </SmSelect>
                  )}
                </SmField>
                <div className="grid grid-cols-2 gap-3">
                  <SmField label={T.comparisonPrice} required error={errors.comparison}>
                    {(control) => (
                      <MoneyInput {...control} currency={currency} value={form.saving.price} onChange={(event) => setSaving({ price: event.target.value })} />
                    )}
                  </SmField>
                  <SmField label={T.comparisonPer}>
                    {(control) => (
                      <SmSelect {...control} value={compared} onChange={(event) => setSaving({ format: event.target.value as FormatKey })}>
                        {(comparable.length ? comparable : formats).map((key) => (
                          <option key={key} value={key}>
                            {FORMAT_LABEL[key]}
                          </option>
                        ))}
                      </SmSelect>
                    )}
                  </SmField>
                </div>
                <SmCheckbox checked={form.saving.genuine} invalid={Boolean(errors.genuine)} onChange={(genuine) => setSaving({ genuine })}>
                  <span className="block font-saveful-semibold">{M05.genuine}</span>
                  <span className={cn("block text-[11.5px]", MUTED)}>{M05.genuineHint}</span>
                </SmCheckbox>
                {errors.genuine ? (
                  <p role="alert" className="font-saveful text-[11.5px] text-[#B3261E]">
                    {errors.genuine}
                  </p>
                ) : null}
                {!dirty && listing.comparison && saving && !saving.shown ? (
                  <p className="rounded-[9px] bg-[#FFF4E8] px-3 py-2 font-saveful text-[12px] leading-[1.45] text-[#7A3B00]">
                    {saving.reason === "HIDDEN_BY_SAVEFUL"
                      ? T.savingHidden
                      : saving.reason === "OVER_LIMIT"
                        ? limit === null
                          ? T.savingOver
                          : T.savingOverOf(percent(limit))
                        : T.savingNone}
                  </p>
                ) : null}
              </>
            ) : (
              <p className={cn("font-saveful text-[12px] leading-[1.45]", MUTED)}>{T.savingHint}</p>
            )}
          </fieldset>
        </SmSection>
        <KeepCard listing={listing} state={dirty ? (priced ? "waiting" : "unpriced") : "saved"} isDraft={isDraft} />
        <ActionError error={error} />
        <div className="flex flex-wrap justify-end gap-2">
          <SmLink variant="secondary" href={ws.href(isDraft ? `/list/${encodeURIComponent(listing.id)}?step=1` : `/listings/${encodeURIComponent(listing.id)}`)}>
            {sellMoreCopy.back}
          </SmLink>
          <SmButton type="submit" busy={locked} busyLabel={sellMoreCopy.saving} disabled={!isDraft && !dirty}>
            {isDraft ? M05.next : T.saveChanges}
            {isDraft ? <ArrowRight className="h-3.5 w-3.5" aria-hidden /> : null}
          </SmButton>
        </div>
      </div>
    </form>
  );
}

function FormatCard({
  format,
  form,
  holds,
  all,
  currency,
  errors,
  onChange,
}: {
  format: FormatKey;
  form: FormatForm;
  holds: string;
  /** Everything there is ("20 pallets"), the fixed minimum of a whole lot. */
  all: string;
  currency: string;
  errors: PricingErrors;
  onChange: (change: Partial<FormatForm>) => void;
}) {
  const name = FORMAT_LABEL[format];
  const digits = (text: string) => text.replace(/\D/g, "");
  return (
    <section
      aria-label={name}
      className={cn("rounded-[12px] border p-3.5 transition motion-reduce:transition-none", form.on ? "border-sell-more-border bg-sell-more-tint" : "border-[#E6E2DA] bg-white")}
    >
      <SmCheckbox checked={form.on} onChange={(on) => onChange({ on })} end={holds || undefined}>
        <span className="font-saveful-bold text-[14px]" aria-hidden>
          {name}
        </span>
        <span className="sr-only">{T.sellBy(name)}</span>
      </SmCheckbox>
      {!form.on && format === "UNIT" ? <p className={cn("ml-6 mt-1 font-saveful text-[12px]", MUTED)}>{M05.unitHint}</p> : null}
      {form.on ? (
        <div className={cn("mt-3 grid gap-3", hasMultiples(format) ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
          <SmField label={M05.price} required error={errors[slot("price", format)]}>
            {(control) => <MoneyInput {...control} aria-label={`${name}, ${M05.price}`} currency={currency} value={form.price} onChange={(event) => onChange({ price: event.target.value })} />}
          </SmField>
          <SmField label={M05.minimum} error={errors[slot("min", format)]}>
            {(control) =>
              format === "WHOLE_LOT" ? (
                <SmInput {...control} readOnly disabled value={`All ${all}`} aria-label={`${name}, ${M05.minimum}`} />
              ) : (
                <span className="flex items-center gap-2">
                  <SmInput {...control} aria-label={`${name}, ${M05.minimum}`} inputMode="numeric" maxLength={9} value={form.min} onChange={(event) => onChange({ min: digits(event.target.value) })} />
                  <span className={cn("shrink-0 font-saveful text-[12px]", MUTED)}>{formatWord(format, parseCount(form.min) ?? 2)}</span>
                </span>
              )
            }
          </SmField>
          {hasMultiples(format) ? (
            <SmField label={M05.multiples} error={errors[slot("multiple", format)]}>
              {(control) => (
                <SmInput {...control} aria-label={`${name}, ${M05.multiples}`} inputMode="numeric" maxLength={9} placeholder="1" value={form.multiple} onChange={(event) => onChange({ multiple: digits(event.target.value) })} />
              )}
            </SmField>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function KeepCard({ listing, state, isDraft }: { listing: SellerListing; state: "saved" | "waiting" | "unpriced"; isDraft: boolean }) {
  // Only formats that are on; the first is the headline, as on the design.
  const [first, ...rest] = listing.youKeep.filter((item) => listing.formats.some((f) => f.format === item.format && f.enabled));
  const money = (minor: number) => formatMoney(minor, listing.currency);
  if (state === "waiting" && !isDraft) return null;
  const show = state === "saved" && first;
  return (
    <section aria-live="polite" className="flex items-start gap-3 rounded-[12px] border border-sell-more-border bg-sell-more-tint p-3.5">
      <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-white text-sell-more">
        <CreditCard className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <p className={cn("font-saveful-bold text-[13.5px] leading-[1.4]", show ? "text-sell-more" : INK)}>
          {show ? M05.keep(money(first.amountMinor), formatWord(first.format, 1)) : state === "waiting" ? T.keepChecking : T.keepLater}
        </p>
        {show && rest.length ? (
          <p className={cn("font-saveful text-[12px] leading-[1.45]", INK)}>{T.keepAlso(rest.map((item) => `${money(item.amountMinor)} per ${formatWord(item.format, 1)}`).join(", "))}</p>
        ) : null}
        {listing.commissionText ? <p className={cn("font-saveful text-[12px] leading-[1.45]", MUTED)}>{M05.keepBody(listing.commissionText)}</p> : null}
      </div>
    </section>
  );
}
