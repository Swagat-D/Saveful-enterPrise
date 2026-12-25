"use client";

/** M06, step 3: when the stock is there, how it gets to the buyer, and who can buy it. */
import { useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { MUTED } from "@/components/savers/dashboard/kit";
import {
  ActionError,
  CheckChips,
  RadioChips,
  SmButton,
  SmCheckbox,
  SmField,
  SmInput,
  SmLink,
  SmNotice,
  SmSection,
  SmTextarea,
} from "@/components/sell-more/kit";
import type { StepProps } from "@/components/sell-more/sell/ListStockScreen";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { useAction } from "@/components/sell-more/useAction";
import { useDraft } from "@/components/sell-more/useDraft";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { isStale, sellMoreErrorMessage, type SellMoreError } from "@/lib/sell-more/errors";
import { AU_STATES, browserZone, DAY_LABEL, DAYS, DELIVERY_LABEL, FREIGHT_LABEL, RESALE_LABEL } from "@/lib/sell-more/format";
import { deliveryBody, deliveryFormOf, validateDelivery, type DeliveryErrors, type DeliveryForm } from "@/lib/sell-more/listingSteps";
import type { DeliveryMethod, FreightPaidBy, ResaleLimit } from "@/lib/sellMoreTypes";
import { localDateInZone } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

/** M06, verbatim. */
const M06 = {
  location: "Stock location",
  from: "Available from",
  until: "Until",
  times: "Pickup or dispatch times",
  methods: "How it gets to the buyer",
  paidBy: "Freight paid by",
  notes: "Loading and storage",
  who: "Who can buy",
  hide: "Hide our name until an order is confirmed",
  hidePreview: (text: string) => `Buyers see “${text}”.`,
  limits: "Resale restrictions",
  next: "Continue",
};
const T = sellMoreCopy.listing;
const METHODS = (["BUYER_COLLECTS", "THIRD_PARTY_FREIGHT", "SELLER_DELIVERS"] as DeliveryMethod[]).map((key) => ({ key, label: DELIVERY_LABEL[key] }));
const PAID_BY = (["BUYER", "SELLER", "AGREE_PER_ORDER"] as FreightPaidBy[]).map((key) => ({ key, label: FREIGHT_LABEL[key] }));
const LIMITS = (["NOT_FOR_RETAIL", "FOOD_SERVICE_ONLY"] as ResaleLimit[]).map((key) => ({ key, label: RESALE_LABEL[key] }));

export function DeliveryStep({ listing, save, reload, go }: StepProps) {
  const ws = useSellMore();
  const params = useSearchParams();
  const isDraft = listing.status === "DRAFT";
  const [firstVersion] = useState(listing.version);
  const draft = useDraft<DeliveryForm>(`list-delivery-${listing.id}-${firstVersion}`, deliveryFormOf(listing));
  const { value: form, dirty } = draft;
  const today = localDateInZone(new Date(), listing.siteTimezone ?? browserZone());
  const check = () => validateDelivery(form, listing.lot, today);
  const [errors, setErrors] = useState<DeliveryErrors>(() => (params.get("fix") ? check() : {}));
  const { run, busy, error, clearError } = useAction();
  const top = useRef<HTMLDivElement>(null);
  const locked = busy !== null;
  const preview = listing.hiddenDescription ?? ws.setup?.descriptionPreview ?? null;

  const patch = (next: Partial<DeliveryForm>, ...fields: (keyof DeliveryErrors)[]) => {
    draft.patch(next);
    if (fields.length) {
      setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !fields.includes(key as keyof DeliveryErrors))) as DeliveryErrors);
    }
  };
  const refused = (e: SellMoreError) => {
    if (isStale(e)) void reload();
    if (e.code !== "SELL_MORE_INVALID_DATES" && e.code !== "SELL_MORE_CONTACT_IN_TEXT") return false;
    setErrors(e.code === "SELL_MORE_INVALID_DATES" ? { until: T.deliveryRefused } : { notes: sellMoreErrorMessage(e) });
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
    const body = { ...deliveryBody(form), ...(isDraft ? { step: 4 } : {}) };
    void run("save", { ...body, version: listing.version }, () => save(body), {
      onError: refused,
      onDone: () => {
        draft.clear();
        draft.settle(form);
        go(4);
      },
    });
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="flex flex-col gap-3"
    >
      <div ref={top} className="flex flex-col gap-3 empty:hidden">
        {Object.keys(errors).length ? <SmNotice tone="danger" title={sellMoreCopy.lot.checkFields} /> : null}
      </div>
      <fieldset disabled={locked} className="grid min-w-0 gap-3 lg:grid-cols-2 lg:items-start">
        <SmSection title={sellMoreCopy.listings.runs}>
          <div className="flex flex-col gap-4">
            <SmField label={M06.location}>
              {(control) => <SmInput {...control} readOnly disabled value={[listing.lot.siteName, listing.lot.locationNote].filter(Boolean).join(" · ")} />}
            </SmField>
            <div className="grid gap-3 sm:grid-cols-2">
              <SmField label={M06.from} required error={errors.from}>
                {(control) => <SmInput {...control} type="date" value={form.from} onChange={(event) => patch({ from: event.target.value }, "from", "until")} />}
              </SmField>
              <SmField label={M06.until} required error={errors.until}>
                {(control) => <SmInput {...control} type="date" min={today} value={form.until} onChange={(event) => patch({ until: event.target.value }, "until")} />}
              </SmField>
            </div>
            <div className="flex flex-col gap-3">
              <CheckChips
                label={M06.times}
                required
                options={DAYS.map((key) => ({ key, label: DAY_LABEL[key] }))}
                value={form.days}
                onChange={(days) => patch({ days: DAYS.filter((day) => days.includes(day)) }, "times")}
              />
              <div className="grid grid-cols-2 gap-3">
                <SmField label={T.from}>
                  {(control) => <SmInput {...control} type="time" value={form.opens} onChange={(event) => patch({ opens: event.target.value }, "times")} />}
                </SmField>
                <SmField label={T.to}>
                  {(control) => <SmInput {...control} type="time" value={form.closes} onChange={(event) => patch({ closes: event.target.value }, "times")} />}
                </SmField>
              </div>
              <FieldProblem text={errors.times} />
            </div>
          </div>
        </SmSection>
        <SmSection title={M06.methods}>
          <div className="flex flex-col gap-4">
            <CheckChips label={M06.methods} required options={METHODS} value={form.methods} onChange={(methods) => patch({ methods }, "methods")} error={errors.methods} />
            <RadioChips label={M06.paidBy} required options={PAID_BY} value={form.freightPaidBy} onChange={(freightPaidBy) => patch({ freightPaidBy }, "freightPaidBy")} error={errors.freightPaidBy} />
            <SmField label={`${M06.notes} ${sellMoreCopy.optional}`} hint={sellMoreCopy.buy.noContact} error={errors.notes}>
              {(control) => <SmTextarea {...control} rows={2} maxLength={500} placeholder={T.notesHint} value={form.notes} onChange={(event) => patch({ notes: event.target.value }, "notes")} />}
            </SmField>
          </div>
        </SmSection>
        <SmSection title={M06.who} className="lg:col-span-2">
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="flex flex-col gap-3">
              <RadioChips
                label={M06.who}
                required
                options={[
                  { key: "ALL" as const, label: T.everywhere },
                  { key: "SOME" as const, label: T.chooseStates },
                ]}
                value={form.someStates ? "SOME" : "ALL"}
                onChange={(value) => patch({ someStates: value === "SOME" }, "states")}
              />
              {form.someStates ? (
                <CheckChips
                  label={T.states}
                  required
                  options={AU_STATES.map((key) => ({ key: key as string, label: key as string }))}
                  value={form.states}
                  onChange={(states) => patch({ states }, "states")}
                  error={errors.states}
                />
              ) : null}
            </div>
            <div className="flex flex-col gap-4">
              <SmCheckbox checked={form.hideName} onChange={(hideName) => patch({ hideName })}>
                <span className="block font-saveful-semibold text-[12.5px]">{M06.hide}</span>
                {preview ? <span className={cn("block text-[11.5px]", MUTED)}>{M06.hidePreview(preview)}</span> : null}
              </SmCheckbox>
              <CheckChips label={`${M06.limits} ${sellMoreCopy.optional}`} options={LIMITS} value={form.limits} onChange={(limits) => patch({ limits })} />
            </div>
          </div>
        </SmSection>
      </fieldset>
      <ActionError error={error} />
      <div className="flex flex-wrap justify-end gap-2">
        <SmLink variant="secondary" href={ws.href(isDraft ? `/list/${encodeURIComponent(listing.id)}?step=2` : `/listings/${encodeURIComponent(listing.id)}`)}>
          {sellMoreCopy.back}
        </SmLink>
        <SmButton type="submit" busy={locked} busyLabel={sellMoreCopy.saving} disabled={!isDraft && !dirty}>
          {isDraft ? M06.next : T.saveChanges}
          {isDraft ? <ArrowRight className="h-3.5 w-3.5" aria-hidden /> : null}
        </SmButton>
      </div>
    </form>
  );
}

function FieldProblem({ text }: { text: string | undefined }) {
  return text ? (
    <p role="alert" className="font-saveful text-[11.5px] leading-[1.4] text-[#B3261E]">
      {text}
    </p>
  ) : null;
}
