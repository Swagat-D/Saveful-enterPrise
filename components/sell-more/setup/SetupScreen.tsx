"use client";

/**
 * Setting up Sell More (SPEC §3): the business, the card, the terms, and every answer from Saveful. There is no client
 * design; it is laid out like the D pages. Steps, blockers and buttons come from the server.
 */
import { useEffect, useRef, useState } from "react";
import { Check, FileText } from "lucide-react";
import { INK, LINE, MUTED } from "@/components/savers/dashboard/kit";
import { BackupCard, type BackupCardSource } from "@/components/savers/BackupCard";
import { AskForSellMoreButton } from "@/components/sell-more/AskForSellMore";
import {
  ActionError,
  InfoRows,
  SmButton,
  SmCheckbox,
  SmEmpty,
  SmError,
  SmField,
  SmInput,
  SmLink,
  SmLoading,
  SmNotice,
  SmPage,
  SmPill,
  SmSection,
  SmSelect,
  useDone,
} from "@/components/sell-more/kit";
import { useSellMore } from "@/components/sell-more/SellMoreWorkspace";
import { useAction } from "@/components/sell-more/useAction";
import { useDraft } from "@/components/sell-more/useDraft";
import { usePolling } from "@/components/savers/ui";
import { abnDigits, formatAbn, isValidAbn } from "@/lib/sell-more/abn";
import { can } from "@/lib/sell-more/actions";
import { BUSINESS_TYPE_LABELS, sellMoreCopy } from "@/lib/sell-more/copy";
import { isRefusedWrite, isStale, sellMoreErrorIs, sellMoreErrorMessage } from "@/lib/sell-more/errors";
import { labelOf, STATE_NAME } from "@/lib/sell-more/format";
import { getPaymentMethod, saveSetup, setupPaymentMethod, submitSetup } from "@/lib/sellMoreApi";
import type { BusinessType, FeeTerms, SaveSetupRequest, SellMoreSetup, SetupSite, SetupStep } from "@/lib/sellMoreTypes";
import { formatMoneyShort, percent } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

const T = sellMoreCopy.setup;
const TYPES = Object.keys(BUSINESS_TYPE_LABELS) as BusinessType[];
const MAX_REGISTRATIONS = 8;

const CARD_SOURCE: BackupCardSource = {
  get: getPaymentMethod,
  setup: setupPaymentMethod,
  errorMessage: sellMoreErrorMessage,
  isRefused: isRefusedWrite,
};
const CARD_TEXT = { title: T.cardTitle, body: T.cardBody, none: T.cardNone, add: T.cardAdd, change: T.cardChange };

export function SetupScreen() {
  const ws = useSellMore();
  const { setup } = ws;
  // Saveful's answer shows by itself while the business waits for it.
  usePolling(() => void ws.refresh(), 60000, setup?.status === "PENDING");
  const mayLook = ws.headOffice || ws.viewOnly;
  return (
    <SmPage
      crumbs={[{ label: sellMoreCopy.dashboard, href: ws.homeHref }, { label: sellMoreCopy.nav.label, href: ws.href() }, { label: sellMoreCopy.nav.setup }]}
      title={T.title}
      subtitle={T.subtitle}
    >
      {setup ? (
        mayLook ? (
          <SetupView setup={setup} />
        ) : (
          <SmEmpty title={T.headOfficeOnly} action={<SmLink href={ws.href()}>{sellMoreCopy.back}</SmLink>} />
        )
      ) : ws.error ? (
        ws.error.kind === "unavailable" || ws.error.kind === "disabled" ? (
          <SmEmpty title={sellMoreCopy.gate.unavailableTitle}>{sellMoreCopy.gate.unavailableBody}</SmEmpty>
        ) : (
          <SmError error={ws.error} onRetry={() => void ws.refresh()} />
        )
      ) : (
        <SmLoading rows={6} />
      )}
    </SmPage>
  );
}

function SetupView({ setup }: { setup: SellMoreSetup }) {
  const ws = useSellMore();
  const editable = can(setup, "EDIT_SETUP");
  const [dirty, setDirty] = useState(false);
  const [done, setDone] = useDone();
  const cardStep = setup.steps.find((step) => step.key === "PAYMENT_CARD");
  const showCard = Boolean(cardStep && cardStep.state !== "NOT_NEEDED");
  return (
    <>
      <StatusNotice setup={setup} />
      {done ? <SmNotice tone="success" title={done} /> : null}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          {editable ? (
            // A saved answer from the server starts the form again with what is stored now.
            <DetailsForm key={formKey(setup)} setup={setup} onDirty={setDirty} onSaved={() => setDone(T.detailsSaved)} />
          ) : (
            <DetailsView setup={setup} />
          )}
          {showCard ? (
            <div className="rounded-[12px] bg-white">
              <BackupCard
                canWrite={can(setup, "SAVE_CARD")}
                onRefused={() => void ws.refresh()}
                source={CARD_SOURCE}
                text={CARD_TEXT}
                tone="sellMore"
                buttonClassName="h-8 rounded-[8px] px-[13px] text-[12.5px]"
                onSaved={() => void ws.refresh()}
              />
            </div>
          ) : null}
          {can(setup, "SUBMIT_SETUP") ? <TermsAndSubmit key={setup.terms.version} setup={setup} dirty={dirty} /> : null}
        </div>
        <div className="flex w-full shrink-0 flex-col gap-3 lg:w-[330px]">
          {setup.status === "NONE" ? (
            <div className="hidden justify-center rounded-[12px] bg-[#DAD0FF] py-3 lg:flex">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/sell-more/sell-more-home.png" alt="" width={190} height={190} className="h-[190px] w-[190px] object-contain" />
            </div>
          ) : null}
          {setup.status === "SUSPENDED" ? null : <Steps steps={setup.steps} />}
          <Fees fees={setup.fees} seller={setup.roles.seller || setup.status === "NONE"} />
          <Sites sites={setup.sites} fixHref={ws.enterprise && ws.headOffice ? "/sites" : null} />
        </div>
      </div>
    </>
  );
}

function StatusNotice({ setup }: { setup: SellMoreSetup }) {
  const ws = useSellMore();
  const submittable = can(setup, "SUBMIT_SETUP");
  const go =
    setup.canSell && setup.moduleOn ? (
      <SmLink small href={ws.href("/list")}>
        {T.goSell}
      </SmLink>
    ) : setup.canBuy ? (
      <SmLink small href={ws.href("/market")}>
        {T.goBuy}
      </SmLink>
    ) : null;
  switch (setup.status) {
    case "PENDING":
      return (
        <SmNotice title={T.pendingTitle}>{T.pendingBody}</SmNotice>
      );
    case "REJECTED":
      return (
        <SmNotice tone="warning" title={T.rejectedTitle}>
          {setup.reason ? T.rejectedBody(setup.reason) : T.rejectedNoReason}
        </SmNotice>
      );
    case "SUSPENDED":
      return (
        <SmNotice tone="danger" title={T.suspendedTitle}>
          {setup.reason ? `${T.rejectedBody(setup.reason)} ${T.suspendedNoReason}` : T.suspendedNoReason}
        </SmNotice>
      );
    case "APPROVED": {
      if (setup.roles.seller && setup.blockers.includes("SELL_MORE_NOT_APPROVED")) {
        return <SmNotice title={submittable ? T.addSelling : T.sellingPending} action={go} />;
      }
      if (!setup.terms.accepted && submittable) return <SmNotice tone="warning" title={T.newTerms} />;
      if (setup.roles.seller && !setup.moduleOn) {
        return (
          <SmNotice
            tone="warning"
            title={T.moduleOff}
            action={
              ws.enterprise ? (
                ws.headOffice ? (
                  <SmLink small variant="outline" href="/settings/modules">
                    {sellMoreCopy.gate.openModules}
                  </SmLink>
                ) : null
              ) : (
                <AskForSellMoreButton sites={setup.sites.length || null} variant="outlined" />
              )
            }
          />
        );
      }
      return (
        <SmNotice tone="success" title={T.approvedTitle} action={go}>
          {T.approvedBody}
        </SmNotice>
      );
    }
    default:
      return null;
  }
}

// ─── Business details ──────────────────────────────────────────────────────────────────────────────

type SetupForm = {
  seller: boolean;
  buyer: boolean;
  businessType: BusinessType | "";
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  abn: string;
  registrations: Record<string, string>;
};
type SetupErrors = Partial<Record<"roles" | "businessType" | "contactName" | "contactPhone" | "contactEmail" | "abn", string>>;

export const formOf = (setup: SellMoreSetup): SetupForm => ({
  seller: setup.roles.seller,
  buyer: setup.roles.buyer,
  businessType: setup.businessType ?? "",
  contactName: setup.contactName ?? "",
  contactPhone: setup.contactPhone ?? "",
  contactEmail: setup.contactEmail ?? "",
  abn: formatAbn(setup.abn),
  registrations: Object.fromEntries((setup.foodRegistrations ?? []).map((item) => [item.state, item.number])),
});
const formKey = (setup: SellMoreSetup) => JSON.stringify(formOf(setup));

/** The same rules as svforb, so a mistake is shown beside its field. The server still decides. */
export function setupErrors(form: SetupForm): SetupErrors {
  const required = sellMoreCopy.required;
  const name = form.contactName.trim();
  const phone = form.contactPhone.trim();
  const email = form.contactEmail.trim();
  return {
    ...(form.seller || form.buyer ? {} : { roles: T.rolesRequired }),
    ...(form.businessType ? {} : { businessType: required }),
    ...(name.length >= 2 ? {} : { contactName: name ? T.nameInvalid : required }),
    ...(/^[+()\d\s-]{6,20}$/.test(phone) ? {} : { contactPhone: phone ? T.phoneInvalid : required }),
    ...(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? {} : { contactEmail: email ? T.emailInvalid : required }),
    ...(isValidAbn(form.abn) ? {} : { abn: form.abn.trim() ? T.abnInvalid : required }),
  };
}

export function setupBody(form: SetupForm, setup: SellMoreSetup): SaveSetupRequest {
  const abn = abnDigits(form.abn);
  return {
    roles: { seller: form.seller, buyer: form.buyer },
    businessType: form.businessType as BusinessType,
    contactName: form.contactName.trim(),
    contactPhone: form.contactPhone.trim(),
    contactEmail: form.contactEmail.trim(),
    // Sent only when it changed: another ABN puts an approved business back to waiting (R-SM-VER-08).
    ...(abn !== abnDigits(setup.abn) ? { abn } : {}),
    ...(form.seller
      ? {
          foodRegistrations: Object.entries(form.registrations)
            .map(([state, number]) => ({ state, number: number.trim() }))
            .filter((item) => item.number)
            .slice(0, MAX_REGISTRATIONS),
        }
      : {}),
  };
}

function DetailsForm({ setup, onDirty, onSaved }: { setup: SellMoreSetup; onDirty: (dirty: boolean) => void; onSaved: () => void }) {
  const ws = useSellMore();
  const draft = useDraft<SetupForm>(`setup-${ws.orgId ?? "enterprise"}`, formOf(setup));
  const form = draft.value;
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useAction();
  const box = useRef<HTMLFormElement>(null);
  const errors = tried ? setupErrors(form) : {};
  const { patch, dirty } = draft;
  // Also true when input from an earlier visit was put back.
  useEffect(() => onDirty(dirty), [dirty, onDirty]);
  const states = [...new Set([...setup.sites.map((site) => site.state), ...Object.keys(form.registrations)])]
    .filter((state): state is string => Boolean(state))
    .sort();

  const save = () => {
    setTried(true);
    if (Object.keys(setupErrors(form)).length) {
      window.requestAnimationFrame(() => box.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    const body = setupBody(form, setup);
    void run("save", body, () => saveSetup(body), {
      onDone: (next) => {
        draft.clear();
        ws.setSetup(next);
        onSaved();
      },
      onError: (e) => {
        if (isRefusedWrite(e) || sellMoreErrorIs(e, "SELL_MORE_SUSPENDED")) void ws.refresh();
      },
    });
  };

  return (
    <SmSection title={T.detailsTitle}>
      <form
        ref={box}
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <p className={cn("font-saveful text-[12px] leading-[1.45]", MUTED)}>{T.detailsSubtitle}</p>
        <fieldset className="flex flex-col gap-2" disabled={busy !== null}>
          <legend className={cn("mb-2 font-saveful-semibold text-[12.5px]", INK)}>
            {T.roles}
            <span aria-hidden>*</span>
          </legend>
          <SmCheckbox checked={form.seller} invalid={Boolean(errors.roles)} onChange={(seller) => patch({ seller })}>
            {T.roleSell}
          </SmCheckbox>
          <SmCheckbox checked={form.buyer} invalid={Boolean(errors.roles)} onChange={(buyer) => patch({ buyer })}>
            {T.roleBuy}
          </SmCheckbox>
          {errors.roles ? (
            <p role="alert" className="font-saveful text-[11.5px] text-[#B3261E]">
              {errors.roles}
            </p>
          ) : null}
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <SmField label={T.businessType} required error={errors.businessType}>
            {(control) => (
              <SmSelect {...control} disabled={busy !== null} value={form.businessType} onChange={(event) => patch({ businessType: event.target.value as BusinessType | "" })}>
                <option value="" disabled>
                  {T.businessTypeChoose}
                </option>
                {TYPES.map((type) => (
                  <option key={type} value={type}>
                    {BUSINESS_TYPE_LABELS[type]}
                  </option>
                ))}
              </SmSelect>
            )}
          </SmField>
          <SmField label={T.abn} required error={errors.abn} hint={setup.status === "APPROVED" ? T.abnApproved : T.abnHint}>
            {(control) => (
              <SmInput
                {...control}
                inputMode="numeric"
                maxLength={20}
                disabled={busy !== null}
                value={form.abn}
                onChange={(event) => patch({ abn: event.target.value.replace(/[^\d ]/g, "") })}
                onBlur={() => {
                  if (formatAbn(form.abn) !== form.abn) patch({ abn: formatAbn(form.abn) });
                }}
              />
            )}
          </SmField>
          <SmField label={T.contactName} required error={errors.contactName}>
            {(control) => (
              <SmInput {...control} autoComplete="name" maxLength={100} disabled={busy !== null} value={form.contactName} onChange={(event) => patch({ contactName: event.target.value })} />
            )}
          </SmField>
          <SmField label={T.contactPhone} required error={errors.contactPhone}>
            {(control) => (
              <SmInput {...control} type="tel" autoComplete="tel" maxLength={20} disabled={busy !== null} value={form.contactPhone} onChange={(event) => patch({ contactPhone: event.target.value })} />
            )}
          </SmField>
          <SmField label={T.contactEmail} required error={errors.contactEmail} className="sm:col-span-2">
            {(control) => (
              <SmInput {...control} type="email" autoComplete="email" maxLength={254} disabled={busy !== null} value={form.contactEmail} onChange={(event) => patch({ contactEmail: event.target.value })} />
            )}
          </SmField>
        </div>
        {form.seller ? (
          <div className="flex flex-col gap-3">
            <div>
              <h3 className={cn("font-saveful-semibold text-[12.5px]", INK)}>{T.steps.FOOD_REGISTRATION.title}</h3>
              <p className={cn("font-saveful text-[11.5px] leading-[1.45]", MUTED)}>{states.length ? T.steps.FOOD_REGISTRATION.body : T.registrationNoState}</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {states.map((state) => (
                <SmField key={state} label={T.registrationState(labelOf(STATE_NAME, state))}>
                  {(control) => (
                    <SmInput
                      {...control}
                      maxLength={64}
                      disabled={busy !== null}
                      value={form.registrations[state] ?? ""}
                      onChange={(event) => patch({ registrations: { ...form.registrations, [state]: event.target.value } })}
                    />
                  )}
                </SmField>
              ))}
            </div>
          </div>
        ) : null}
        {form.seller && setup.descriptionPreview ? <p className={cn("font-saveful text-[12px] leading-[1.45]", MUTED)}>{T.namePreview(setup.descriptionPreview)}</p> : null}
        <ActionError error={error} />
        {tried && Object.keys(errors).length ? (
          <p role="alert" className="font-saveful text-[12px] text-[#B3261E]">
            {T.checkFields}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center justify-end gap-3">
          {dirty ? <span className={cn("font-saveful text-[12px]", MUTED)}>{T.unsaved}</span> : null}
          <SmButton type="submit" busy={busy !== null}>
            {T.saveDetails}
          </SmButton>
        </div>
      </form>
    </SmSection>
  );
}

function DetailsView({ setup }: { setup: SellMoreSetup }) {
  const roles = [setup.roles.seller ? T.roleSell : "", setup.roles.buyer ? T.roleBuy : ""].filter(Boolean).join(", ");
  return (
    <SmSection title={T.detailsTitle}>
      <InfoRows
        rows={[
          { label: T.roles, value: roles || "–" },
          { label: T.businessType, value: setup.businessType ? BUSINESS_TYPE_LABELS[setup.businessType] : "–" },
          { label: T.abn, value: formatAbn(setup.abn) || "–" },
          { label: T.contactName, value: setup.contactName ?? "–" },
          { label: T.contactPhone, value: setup.contactPhone ?? "–" },
          { label: T.contactEmail, value: setup.contactEmail ?? "–" },
          ...(setup.foodRegistrations ?? []).map((item) => ({ label: T.registrationState(labelOf(STATE_NAME, item.state)), value: item.number })),
        ]}
      />
    </SmSection>
  );
}

// ─── Terms ─────────────────────────────────────────────────────────────────────────────────────────

function TermsAndSubmit({ setup, dirty }: { setup: SellMoreSetup; dirty: boolean }) {
  const ws = useSellMore();
  const [accepted, setAccepted] = useState(false);
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useAction();
  const { version, url } = setup.terms;
  const cardOpen = setup.steps.some((step) => step.key === "PAYMENT_CARD" && step.state === "TO_DO");
  const approved = setup.status === "APPROVED";
  const send = () => {
    setTried(true);
    if (!accepted || dirty) return;
    const body = { termsVersion: version, accepted: true as const };
    void run("submit", body, (key) => submitSetup(body, key), {
      onDone: (next) => {
        ws.setSetup(next);
        window.scrollTo({ top: 0, behavior: "smooth" });
      },
      onError: (e) => {
        if (isStale(e) || sellMoreErrorIs(e, "SELL_MORE_TERMS_REQUIRED")) void ws.refresh();
      },
    });
  };
  return (
    <SmSection title={T.steps.TERMS.title}>
      {version ? (
        <div className="flex flex-col gap-3">
          {url ? (
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 self-start rounded-[4px] font-saveful-semibold text-[12.5px] text-sell-more outline-none hover:underline focus-visible:ring-2 focus-visible:ring-sell-more/40"
            >
              <FileText className="h-4 w-4" aria-hidden />
              {T.termsRead}
              <span className="sr-only">{sellMoreCopy.newTab}</span>
            </a>
          ) : null}
          <SmCheckbox checked={accepted} invalid={tried && !accepted} onChange={setAccepted}>
            {T.termsTick}
          </SmCheckbox>
          {cardOpen ? <p className={cn("font-saveful text-[12px] leading-[1.45]", MUTED)}>{T.cardStepOpen}</p> : null}
          <ActionError error={error} />
          {tried && (dirty || !accepted) ? (
            <p role="alert" className="font-saveful text-[12px] text-[#B3261E]">
              {dirty ? T.submitDirty : T.submitTick}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className={cn("font-saveful text-[12px]", MUTED)}>{approved ? null : T.submitNote}</span>
            <SmButton busy={busy !== null} onClick={send}>
              {approved ? T.acceptTerms : setup.status === "REJECTED" ? T.resubmit : T.submit}
            </SmButton>
          </div>
        </div>
      ) : (
        <p className={cn("font-saveful text-[12.5px] leading-[1.5]", MUTED)}>{T.termsNotReady}</p>
      )}
    </SmSection>
  );
}

// ─── The side column ───────────────────────────────────────────────────────────────────────────────

function Steps({ steps }: { steps: SetupStep[] }) {
  const needed = steps.filter((step) => step.state !== "NOT_NEEDED");
  const done = needed.filter((step) => step.state === "DONE").length;
  return (
    <SmSection title={T.stepsTitle} action={<span className={cn("font-saveful-semibold text-[11px]", MUTED)}>{T.progress(done, needed.length)}</span>}>
      <ol className="flex flex-col">
        {steps.map((step, index) => {
          const text = T.steps[step.key] ?? { title: step.key, body: "" };
          return (
            <li key={step.key} className={cn("flex items-start gap-3 border-t py-2.5 first:border-t-0 first:pt-0", LINE)}>
              <span
                aria-hidden
                className={cn(
                  "mt-px flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-[1.5px] font-saveful-bold text-[11.5px]",
                  step.state === "DONE" ? "border-saveful-green bg-saveful-green text-white" : "border-[#BDB6C2] bg-white text-[#5E5966]",
                )}
              >
                {step.state === "DONE" ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn("block font-saveful-semibold text-[13px] leading-[1.35]", INK)}>{text.title}</span>
                <span className={cn("block font-saveful text-[11.5px] leading-[1.45]", MUTED)}>{step.message ?? text.body}</span>
              </span>
              <SmPill tone={step.state === "DONE" ? "green" : step.state === "TO_DO" ? "orange" : "grey"}>{T.chip[step.state]}</SmPill>
            </li>
          );
        })}
      </ol>
    </SmSection>
  );
}

function Fees({ fees, seller }: { fees: FeeTerms | null; seller: boolean }) {
  if (!fees) {
    return (
      <SmSection title={T.feesTitle}>
        <p className={cn("font-saveful text-[12.5px] leading-[1.5]", MUTED)}>{T.noFees}</p>
      </SmSection>
    );
  }
  const money = (minor: number) => (minor > 0 ? formatMoneyShort(minor, fees.currency) : T.free);
  const rate = (bps: number) => percent(bps / 100);
  const { commission } = fees;
  const firstTier = commission.tiers[0];
  const commissionText =
    commission.calc === "FLAT" && commission.rateBps !== null ? rate(commission.rateBps) : firstTier ? T.feeTiered(rate(firstTier.rateBps)) : "–";
  return (
    <SmSection title={T.feesTitle}>
      <InfoRows
        rows={[
          seller && { label: T.feeCommission, value: commissionText },
          seller && { label: T.feeMonthly, value: money(fees.monthlyFeeMinor) },
          seller && fees.onboardingFeeMinor > 0 && { label: T.feeOnboarding, value: money(fees.onboardingFeeMinor) },
          { label: T.feeMinimum, value: money(fees.minimumOrderMinor) },
        ]}
      />
      <div className={cn("flex flex-col gap-1 font-saveful text-[11.5px] leading-[1.45]", MUTED)}>
        {seller && fees.monthlyFeeMinor > 0 ? <p>{T.feeMonthlyNote}</p> : null}
        {seller && fees.invoicedMonthly ? <p>{T.feeInvoiced}</p> : null}
        <p>{T.feeGst}</p>
      </div>
    </SmSection>
  );
}

function Sites({ sites, fixHref }: { sites: SetupSite[]; fixHref: string | null }) {
  const fix = fixHref !== null && sites.some((site) => !site.ready);
  return (
    <SmSection title={T.sitesTitle}>
      {sites.length ? (
        <ul className="flex flex-col">
          {sites.map((site) => (
            <li key={site.siteId} className={cn("flex items-start justify-between gap-3 border-t py-2 first:border-t-0 first:pt-0", LINE)}>
              <span className="min-w-0">
                <span className={cn("block break-words font-saveful-semibold text-[12.5px] leading-[1.4]", INK)}>{site.name}</span>
                {site.missing.length ? (
                  <span className="block font-saveful text-[11.5px] leading-[1.45] text-[#9A4A00]">
                    {T.siteNeeds(site.missing.map((key) => labelOf(T.siteMissing, key)).join(", "))}
                  </span>
                ) : null}
              </span>
              {site.ready ? <SmPill tone="green">{T.siteReady}</SmPill> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className={cn("font-saveful text-[12.5px]", MUTED)}>{T.noSites}</p>
      )}
      {fix && fixHref ? (
        <SmLink small variant="secondary" className="mt-2" href={fixHref}>
          {T.siteFix}
        </SmLink>
      ) : null}
    </SmSection>
  );
}
