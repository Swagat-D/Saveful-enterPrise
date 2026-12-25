"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ClipboardList, CreditCard, Layers, MapPin, Sparkles, Store, TrendingUp, User } from "lucide-react";
import { BillingExplained, type PlanCharge } from "@/components/business/BillingExplained";
import { BusinessGate } from "@/components/business/BusinessGate";
import { EnterpriseConsultModal } from "@/components/business/EnterpriseConsultForm";
import { ModuleBillingPanel } from "@/components/business/ModuleBillingPanel";
import { AskForSellMoreCard } from "@/components/sell-more/AskForSellMore";
import { PortalPageHeader, PortalPageShell } from "@/components/ui/Portal";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import {
  cancelBusinessSubscription,
  cancelPendingPlanChange,
  changeBusinessPlan,
  getAvailablePlans,
  getBusinessOrganisation,
  openBillingPortal,
  previewPlanChange,
  resumeBusinessSubscription,
  startBillingCheckout,
  startBillingTrial,
} from "@/lib/businessApi";
import { useBusinessSession } from "@/lib/businessAuth";
import { parseLiveSiteId } from "@/lib/businessHqSite";
import { useEntitlements } from "@/lib/businessBilling";
import { SAVERS_ENABLED } from "@/lib/moduleBilling";
import { SELL_MORE_ENABLED } from "@/lib/sellMoreFlag";
import {
  ANNUAL_PILL,
  COMPLETE_LIST_HEADING,
  ENTERPRISE_FALLBACK_FEATURES,
  MODULE_LABEL,
  MODULE_THEME,
  MULTI_SITE_INTRO,
  MULTI_SITE_SUCCESS_BANNER,
  TRUST_POINTS,
  UPGRADE_COPY,
  billingCycleLabel,
  billingUserMessage,
  formatBillingDate,
  formatPlanPrice,
  getPlanRelation,
  hasLiveSubscription,
  isAlreadyOnPlanError,
  isNoActiveSubscriptionError,
  isPlanChangeRequiredError,
  isTrialAlreadyUsedError,
  isTrialNotOfferedError,
  missingModule,
  perSiteEstimate,
  planCardCopy,
  planCtaLabel,
  planPriceForCycle,
  planUpgradeOffer,
  resolveCurrentPlanRef,
  type PlanRelation,
  type UpgradeOffer,
} from "@/lib/businessPlanCopy";
import {
  PRODUCT_MODULES,
  statusLabel,
  type AvailablePlan,
  type BillingCycle,
  type Entitlements,
} from "@/lib/businessTypes";

export default function BusinessPlansPage() {
  return (
    <BusinessGate>
      <PlansInner />
    </BusinessGate>
  );
}

type CardAction = {
  label: string;
  onClick: () => void;
  disabled: boolean;
  /** "Applies today" / "Applies at your next renewal" */
  hint: string | null;
};

/**
 * "Your Plan": Make Food Count and Saveful Connect side by side, Complete
 * Solution full width underneath, and Enterprise last for multi-site orgs.
 * Each card has its own CTA; the trial, checkout and change-plan rules match
 * the app and the backend.
 */
function PlansInner() {
  const user = useBusinessSession();
  const { entitlements, loading: entitlementsLoading, refresh } = useEntitlements();
  const [plans, setPlans] = useState<AvailablePlan[]>([]);
  const [plansLoading, setPlansLoading] = useState(true);
  const [cycle, setCycle] = useState<BillingCycle>("MONTHLY");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState<number | "portal" | "cancel" | "pending" | null>(null);
  const [salesOpen, setSalesOpen] = useState(false);
  const [locationCount, setLocationCount] = useState<number | null>(null);

  const isMulti = user?.role === "restaurant_multi";
  const canManage = Boolean(user?.isSuperAdmin);

  useEffect(() => {
    void getAvailablePlans()
      .then((payload) => setPlans(payload.plans ?? []))
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load plans."))
      .finally(() => setPlansLoading(false));
  }, []);

  useEffect(() => {
    void getBusinessOrganisation()
      .then((payload) => {
        const live = (payload.sites ?? []).filter((site) => parseLiveSiteId(site.id) && site.isActive !== false);
        setLocationCount(live.length);
      })
      .catch(() => setLocationCount(null));
  }, []);

  useEffect(() => {
    if (entitlements?.billingCycle) setCycle(entitlements.billingCycle);
  }, [entitlements?.billingCycle]);

  // Design order: Make Food Count, Saveful Connect, then Complete, then Enterprise.
  const moduleCards = useMemo(
    () =>
      plans
        .filter((plan) => !plan.contactSalesOnly && plan.module !== "COMPLETE")
        .sort((a, b) => (a.module === b.module ? 0 : a.module === "MFC" ? -1 : 1)),
    [plans],
  );
  const completeCards = useMemo(
    () => plans.filter((plan) => !plan.contactSalesOnly && plan.module === "COMPLETE"),
    [plans],
  );
  const enterpriseCards = useMemo(
    () => (isMulti ? plans.filter((plan) => plan.contactSalesOnly) : []),
    [isMulti, plans],
  );

  const live = hasLiveSubscription(entitlements);
  // May be a legacy plan (Single Site +, Multi Site) that is no longer listed.
  const currentPlan = resolveCurrentPlanRef(plans, entitlements);
  const currentCycle = entitlements?.billingCycle ?? "MONTHLY";
  // Stripe bills per real site, at least one.
  const siteCount = Math.max(1, locationCount ?? 0, entitlements?.quantity ?? 0);

  // On one module: pitch Complete Solution as the upgrade (the plans upgrade design).
  const upgradeOffer = useMemo(
    () => planUpgradeOffer({ plans, currentPlan, cycle, siteCount: isMulti ? siteCount : 1 }),
    [plans, currentPlan, cycle, isMulti, siteCount],
  );
  // What the org pays now: its plan on the cycle it is billed on, times its billed sites.
  const currentCharge = (() => {
    if (!upgradeOffer) return null;
    // An older plan's price is not in the catalogue: show the sites and billing, not a guessed amount.
    const unit = upgradeOffer.legacy
      ? null
      : currentCycle === "ANNUAL"
        ? upgradeOffer.current.priceAnnual
        : upgradeOffer.current.priceMonthly;
    if (unit == null && !upgradeOffer.legacy) return null;
    const sites = upgradeOffer.current.isPerSite || upgradeOffer.legacy ? siteCount : 1;
    return {
      amount: unit == null ? null : formatPlanPrice(Number(unit) * sites, upgradeOffer.current.currency),
      period: currentCycle === "ANNUAL" ? "year" : "month",
      summary: [
        upgradeOffer.current.isPerSite || upgradeOffer.legacy ? `${sites} ${sites === 1 ? "site" : "sites"}` : null,
        `${currentCycle === "ANNUAL" ? "Annual" : "Monthly"} billing`,
      ]
        .filter(Boolean)
        .join(" - "),
    };
  })();

  /** Per plan: Make Food Count is never trialled, and each org gets one trial. */
  const trialFor = (plan: AvailablePlan) =>
    !live && plan.trialDays > 0 && (plan.trialAvailable ?? Boolean(entitlements?.freeTrialAvailable));

  const startCheckout = async (plan: AvailablePlan, billingCycle: BillingCycle) => {
    const useTrial = trialFor(plan);
    try {
      const session = useTrial
        ? await startBillingTrial(plan.id, billingCycle)
        : await startBillingCheckout(plan.id, billingCycle);
      if (session.checkoutUrl) {
        window.location.href = session.checkoutUrl;
        return;
      }
      await refresh();
      setNotice(useTrial ? "Your free trial has started." : "Your plan is now active.");
    } catch (err) {
      // Trial already used, or this plan is sold without one: paid checkout.
      if (useTrial && (isTrialAlreadyUsedError(err) || isTrialNotOfferedError(err))) {
        const paid = await startBillingCheckout(plan.id, billingCycle);
        if (paid.checkoutUrl) window.location.href = paid.checkoutUrl;
        return;
      }
      throw err;
    }
  };

  const startChange = async (plan: AvailablePlan, billingCycle: BillingCycle) => {
    const quote = await previewPlanChange(plan.id, billingCycle);
    const recurring = `${formatPlanPrice(quote.recurringAmount, quote.currency)} ${billingCycleLabel(quote.billingCycle)}`;
    const effective = formatBillingDate(quote.effectiveAt);
    const nextBilling = formatBillingDate(quote.nextBillingDate);
    // Saveful Connect trial → Complete: the trial carries over, nothing is billed.
    const keepsTrial =
      quote.direction === "UPGRADE" &&
      quote.endsTrialEarly === false &&
      String(entitlements?.status ?? "").toUpperCase() === "TRIALING";
    const isSwitch = quote.changeType === "SWITCH";
    const appliesNow = quote.direction === "UPGRADE";
    // Same cycle keeps the renewal date (only the difference is charged); a new
    // billing interval starts a new period today.
    const sameCycle = !entitlements?.billingCycle || quote.billingCycle === entitlements.billingCycle;
    const dueToday = formatPlanPrice(quote.amountDueToday, quote.currency);
    const message = keepsTrial
      ? `Nothing is charged today. Your free trial continues on ${quote.planDisplayName}${nextBilling ? ` until ${nextBilling}` : ""}, then it renews at ${recurring}.`
      : appliesNow && isSwitch
        ? `Nothing is charged today. You'll move to ${quote.planDisplayName} now${nextBilling ? `, and your plan renews on ${nextBilling} at ${recurring}` : ""}.`
        : appliesNow && sameCycle
          ? `You'll be charged ${dueToday} today for the rest of this billing period.\n\nThen ${quote.planDisplayName} renews at ${recurring}${nextBilling ? ` on ${nextBilling}, your usual date` : ""}.`
          : appliesNow
            ? `You'll be charged ${dueToday} today — the cost of ${quote.planDisplayName} less credit for the unused part of your current plan. A new billing period starts today.\n\n${quote.planDisplayName} then renews at ${recurring}${nextBilling ? ` from ${nextBilling}` : ""}.`
            : `Nothing is charged today. You keep your current plan until ${effective ?? "the end of this billing period"}, then ${isSwitch ? "switch" : "move"} to ${quote.planDisplayName} at ${recurring}.`;
    if (!window.confirm(message)) return;
    const result = await changeBusinessPlan(plan.id, billingCycle);
    await refresh();
    setNotice(result.message);
  };

  const start = async (plan: AvailablePlan) => {
    if (plan.contactSalesOnly) {
      setSalesOpen(true);
      return;
    }
    if (!canManage) {
      setError("Only an organisation Super Admin can start a trial, checkout or plan change.");
      return;
    }
    setError("");
    setNotice("");
    setBusyId(plan.id);
    try {
      if (live) {
        try {
          await startChange(plan, cycle);
        } catch (err) {
          if (isNoActiveSubscriptionError(err)) {
            await startCheckout(plan, cycle);
            return;
          }
          throw err;
        }
        return;
      }
      try {
        await startCheckout(plan, cycle);
      } catch (err) {
        if (isPlanChangeRequiredError(err)) {
          await startChange(plan, cycle);
          return;
        }
        throw err;
      }
    } catch (err) {
      if (isAlreadyOnPlanError(err)) {
        setNotice("You are already on this plan.");
        return;
      }
      setError(billingUserMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const actionFor = (plan: AvailablePlan): CardAction => {
    const relation: PlanRelation = live
      ? getPlanRelation({ plan, currentPlan, targetCycle: cycle, currentCycle })
      : "NEW";
    const busy = busyId === plan.id;
    return {
      label: busy ? "Opening…" : planCtaLabel(plan, { relation, currentPlan, trialAvailable: trialFor(plan), cycle }),
      onClick: () => void start(plan),
      disabled: busy || relation === "CURRENT" || !canManage,
      hint:
        relation === "UPGRADE"
          ? "Applies today"
          : relation === "SWITCH"
            ? // A legacy plan's price is unknown here; the confirm dialog shows the charge.
              currentPlan?.priceMonthly != null
              ? "Applies today · no charge"
              : null
            : relation === "DOWNGRADE"
              ? "Applies at your next renewal"
              : null,
    };
  };
  const isCurrent = (plan: AvailablePlan) => currentPlan?.id === plan.id;
  const estimateFor = (plan: AvailablePlan) => (isMulti ? perSiteEstimate(plan, cycle, siteCount) : null);

  const loading = plansLoading || entitlementsLoading;
  const billingBusy = busyId === "cancel" || busyId === "portal";
  const showCurrent = Boolean(entitlements?.entitled && entitlements.billingRequired);
  const anyTrial = plans.some((plan) => !plan.contactSalesOnly && trialFor(plan));

  const openPortal = async () => {
    setBusyId("portal");
    try {
      const portal = await openBillingPortal();
      if (portal.portalUrl) window.location.href = portal.portalUrl;
    } catch (err) {
      setError(billingUserMessage(err, "Could not open the billing portal."));
    } finally {
      setBusyId(null);
    }
  };

  const cancelPlan = async () => {
    if (!window.confirm("Cancel this plan at the end of the current billing period?")) return;
    setBusyId("cancel");
    try {
      const result = await cancelBusinessSubscription();
      await refresh();
      setNotice(result.message);
    } catch (err) {
      setError(billingUserMessage(err, "Could not cancel this plan."));
    } finally {
      setBusyId(null);
    }
  };

  const resumePlan = async () => {
    setBusyId("cancel");
    try {
      const result = await resumeBusinessSubscription();
      await refresh();
      setNotice(result.message);
    } catch (err) {
      setError(billingUserMessage(err, "Could not resume this plan."));
    } finally {
      setBusyId(null);
    }
  };

  // S16: once billed per site, the plan routes refuse (409 MODULE_BILLING_ACTIVE): no plan picker.
  const perSite = entitlements?.billingModel === "MODULES";
  const planCharge = ((): PlanCharge | null => {
    if (!showCurrent || !entitlements) return null;
    const listed = plans.find((plan) => plan.id === entitlements.planId && !plan.contactSalesOnly) ?? null;
    const price = listed && !perSite ? planPriceForCycle(listed, currentCycle) : null;
    const status = String(entitlements.status ?? "").toUpperCase();
    const trialEnds = formatBillingDate(entitlements.trialEndsAt);
    const next = formatBillingDate(entitlements.currentPeriodEnd);
    const every = currentCycle === "ANNUAL" ? "year" : "month";
    return {
      name: entitlements.planDisplayName || entitlements.planName || "Your plan",
      price: perSite ? "A price for each site, by the modules it uses" : price ? `${price.amount} ${price.suffix}` : null,
      estimate: listed && !perSite ? perSiteEstimate(listed, currentCycle, siteCount) : null,
      when: perSite
        ? "On one invoice, on the 1st of each month."
        : entitlements.cancelAtPeriodEnd
          ? next
            ? `Nothing more. Your plan ends on ${next}.`
            : "Nothing more. Your plan ends after this period."
          : status === "TRIALING"
            ? trialEnds
              ? `Free until ${trialEnds}, then every ${every}.`
              : `Free during your trial, then every ${every}.`
            : next
              ? `In advance, every ${every}. The next payment is on ${next}.`
              : `In advance, every ${every}.`,
    };
  })();
  const noPlans = !loading && !perSite && moduleCards.length + completeCards.length + enterpriseCards.length === 0;

  return (
    <PortalPageShell>
      <PortalPageHeader
        title="Plans"
        description={
          <>
            <span className="font-saveful-semibold text-[#1A1A1B]">{isMulti ? "Multi-site" : "Single site"}</span>
            {" · "}
            {currentPlan
              ? "Review your plan, add a module or change how you're billed."
              : isMulti
                ? MULTI_SITE_INTRO
                : "Choose the plan that's right for your kitchen."}
          </>
        }
        actions={perSite ? undefined : <BillingCycleToggle cycle={cycle} onChange={setCycle} />}
      />
      <section className="flex flex-col gap-4">
        {(showCurrent && entitlements) || entitlements?.pendingPlanDisplayName ? (
        <div className="overflow-hidden rounded-2xl border border-[#E7E4DC] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        {showCurrent && entitlements ? (
          <CurrentPlanBar
            entitlements={entitlements}
            locationCount={locationCount}
            canManage={canManage}
            busy={billingBusy}
            onPortal={() => void openPortal()}
            onCancel={() => void cancelPlan()}
            onResume={() => void resumePlan()}
          />
        ) : null}

        {entitlements?.pendingPlanDisplayName ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D9E4F8] bg-[#F3F7FE] px-4 py-2.5 sm:px-5">
            <p className="font-saveful text-[13px] text-[#2457C5]">
              Scheduled: {entitlements.pendingPlanDisplayName} ({billingCycleLabel(entitlements.pendingBillingCycle)})
              {entitlements.pendingChangeEffectiveAt
                ? ` on ${formatBillingDate(entitlements.pendingChangeEffectiveAt)}`
                : ""}
            </p>
            {canManage ? (
              <button
                type="button"
                disabled={busyId === "pending"}
                className="font-saveful-semibold text-[13px] text-[#2457C5] hover:underline disabled:opacity-50"
                onClick={async () => {
                  if (!window.confirm("Keep your current plan and cancel the scheduled change?")) return;
                  setBusyId("pending");
                  try {
                    const result = await cancelPendingPlanChange();
                    await refresh();
                    setNotice(result.message);
                  } catch (err) {
                    setError(billingUserMessage(err, "Could not cancel the scheduled change."));
                  } finally {
                    setBusyId(null);
                  }
                }}
              >
                {busyId === "pending" ? "Cancelling…" : "Keep current plan"}
              </button>
            ) : null}
          </div>
        ) : null}
        </div>
        ) : null}

        <div className="space-y-4">
          {isMulti ? (
            <p className="flex items-center gap-2 font-saveful text-[13px] text-[#6B6A65]">
              <Sparkles className="h-4 w-4 text-saveful-green" />
              {MULTI_SITE_SUCCESS_BANNER}
            </p>
          ) : null}

          {loading ? null : <BillingExplained plan={planCharge} />}

          {SELL_MORE_ENABLED && canManage && !loading ? <AskForSellMoreCard sites={locationCount} /> : null}

          {SAVERS_ENABLED && entitlements && !loading ? (
            <ModuleBillingPanel
              entitlements={entitlements}
              canManage={canManage}
              onChanged={async (message) => {
                await refresh();
                if (message) setNotice(message);
              }}
            />
          ) : null}

          {!canManage && !perSite ? (
            <p className="rounded-xl border border-[#E7E4DC] bg-[#F6F5F1] px-4 py-3 font-saveful text-sm text-[#4F4E4A]">
              Only your organisation&apos;s Super Admin can start or change a plan.
            </p>
          ) : null}

          {error ? <p className="font-saveful text-sm text-amber-700">{error}</p> : null}
          {notice ? <p className="font-saveful text-sm text-saveful-green">{notice}</p> : null}

          {loading ? (
            <div className="flex items-center justify-center py-10">
              <div className="h-7 w-7 animate-spin rounded-full border-[3px] border-[#E8E2D6] border-t-saveful-green" />
            </div>
          ) : null}

          {noPlans ? (
            <p className="py-8 text-center font-saveful text-sm text-gray-500">
              No plans are available for your organisation right now.
            </p>
          ) : null}

          {perSite ? null : !loading && upgradeOffer ? (
            <UpgradeLayout
              offer={upgradeOffer}
              charge={currentCharge}
              plans={plans}
              cycle={cycle}
              actionFor={actionFor}
              isCurrent={isCurrent}
            />
          ) : (
            // No plan yet, or already on Complete: the same cards, without the "only A$30 more" pitch.
            !loading && moduleCards.length + completeCards.length ? (
              <div className="grid items-stretch gap-4 lg:grid-cols-3">
                {moduleCards.map((plan) => (
                  <ModulePlanCard
                    key={plan.id}
                    plan={plan}
                    cycle={cycle}
                    action={actionFor(plan)}
                    current={isCurrent(plan)}
                    estimate={estimateFor(plan)}
                    upgradeLayout
                  />
                ))}
                {completeCards.map((plan) => (
                  <UpgradeCompleteCard
                    key={plan.id}
                    offer={null}
                    plan={plan}
                    cycle={cycle}
                    action={actionFor(plan)}
                    current={isCurrent(plan)}
                    estimate={estimateFor(plan)}
                  />
                ))}
              </div>
            ) : null
          )}

          {!loading && !perSite
            ? enterpriseCards.map((plan) => (
                <EnterprisePlanCard
                  key={plan.id}
                  plan={plan}
                  current={isCurrent(plan)}
                  onContactSales={() => setSalesOpen(true)}
                />
              ))
            : null}

          {!loading && !noPlans && !perSite ? (
            <div className="flex flex-wrap gap-2">
              {TRUST_POINTS.filter((point) => point.key !== "trial" || anyTrial).map((point) => (
                <span
                  key={point.key}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#F0F8F3] px-2.5 py-1 font-saveful-semibold text-[11px] text-saveful-green"
                >
                  <Check className="h-3 w-3" />
                  {point.label}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </section>

      {salesOpen ? <EnterpriseConsultModal onClose={() => setSalesOpen(false)} /> : null}
    </PortalPageShell>
  );
}

// ─── Cards ───────────────────────────────────────────────────────────────────

/** Module identity: an icon and the name, so cards can share one neutral surface. */
function ModuleIcon({ module }: { module: AvailablePlan["module"] }) {
  const Icon = module === "MFC" ? ClipboardList : module === "CONNECT" ? Store : Layers;
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF5F1] text-saveful-green">
      <Icon className="h-5 w-5" />
    </span>
  );
}

function Tick({ label, color }: { label: string; color: string }) {
  return (
    <li className="flex items-start gap-2.5 font-saveful text-sm text-[#1A1A1B]">
      <span
        className="mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-[#EAF4EE]"
        style={{ color }}
      >
        <Check className="h-3 w-3" strokeWidth={3} />
      </span>
      {label}
    </li>
  );
}

function Allowances({ rows, color }: { rows: { label: string; kind: string }[]; color: string }) {
  if (!rows.length) return null;
  return (
    <ul className="space-y-2">
      {rows.map((row) => {
        const Icon = row.kind === "users" ? User : MapPin;
        return (
          <li key={row.label} className="flex items-center gap-2.5 font-saveful text-sm text-[#1A1A1B]">
            <Icon className="h-[18px] w-[18px] shrink-0" style={{ color }} />
            {row.label}
          </li>
        );
      })}
    </ul>
  );
}

function Cta({ action, buttonClass }: { action: CardAction; buttonClass: string }) {
  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={action.onClick}
        disabled={action.disabled}
        className={`flex min-h-10 w-full items-center justify-center rounded-xl px-4 py-2 text-center font-saveful-semibold text-sm text-white transition disabled:cursor-not-allowed disabled:bg-[#E2DFD6] disabled:text-[#6B6A65] ${buttonClass}`}
      >
        {action.label}
      </button>
      {action.hint ? <p className="text-center font-saveful text-xs text-[#6B6A65]">{action.hint}</p> : null}
    </div>
  );
}

function Price({ plan, cycle, color, estimate }: { plan: AvailablePlan; cycle: BillingCycle; color: string; estimate?: string | null }) {
  const price = planPriceForCycle(plan, cycle);
  return (
    <div>
      <p className="font-saveful-bold text-[34px] leading-none tracking-[-0.01em] text-[#1A1A1B]" data-accent={color}>
        {price.amount}
        <span className="ml-1.5 font-saveful text-sm font-normal text-[#6B6A65]">{price.suffix}</span>
      </p>
      {estimate ? <p className="mt-1.5 font-saveful text-xs text-[#6B6A65]">{estimate}</p> : null}
    </div>
  );
}

function YourPlanPill({ color }: { color: string }) {
  return (
    <span className="rounded-full px-2.5 py-1 font-saveful-semibold text-xs text-white" style={{ backgroundColor: color }}>
      Your plan
    </span>
  );
}

/** Make Food Count / Saveful Connect card from the design. CTA at the top and bottom. */
function ModulePlanCard({
  plan,
  cycle,
  action,
  current,
  estimate,
  upgradeLayout = false,
}: {
  plan: AvailablePlan;
  cycle: BillingCycle;
  action: CardAction;
  current: boolean;
  estimate: string | null;
  /** The upgrade design: "Your current plan" / "Standalone Module" above a left title, one CTA. */
  upgradeLayout?: boolean;
}) {
  const theme = MODULE_THEME[plan.module];
  const copy = planCardCopy(plan);
  return (
    <article
      className={`flex flex-col gap-4 rounded-2xl border p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] sm:p-6 ${theme.tint} ${current ? "border-2" : theme.border}`}
      style={current ? { borderColor: theme.color } : undefined}
    >
      {upgradeLayout ? (
        <div className="space-y-1.5">
          {current ? (
            <span className="inline-block rounded-md px-2 py-0.5 font-saveful-bold text-[11px] text-white" style={{ backgroundColor: theme.color }}>
              {UPGRADE_COPY.currentPill}
            </span>
          ) : (
            <p className="font-saveful-semibold text-xs text-gray-700">{UPGRADE_COPY.standaloneLabel}</p>
          )}
          <h2 className={`font-saveful-bold text-lg ${theme.text}`}>{plan.displayName}</h2>
        </div>
      ) : (
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <ModuleIcon module={plan.module} />
            <h2 className={`font-saveful-bold text-lg leading-tight ${theme.text}`}>{plan.displayName}</h2>
          </div>
          {current ? <YourPlanPill color={theme.color} /> : null}
        </div>
      )}
      <p className="font-saveful-semibold text-sm text-[#4F4E4A]">{copy.tagline}</p>
      <Price plan={plan} cycle={cycle} color={theme.color} estimate={estimate} />
      <p className="font-saveful text-sm leading-relaxed text-[#6B6A65]">{copy.description}</p>
      {upgradeLayout ? null : <Cta action={action} buttonClass={theme.button} />}
      <div className="h-px bg-[#ECE9E1]" />
      <Allowances rows={copy.allowances} color={theme.color} />
      <ul className="space-y-2.5">
        {copy.ticks.map((tick) => (
          <Tick key={tick} label={tick} color={theme.color} />
        ))}
      </ul>
      <div className="flex-1" />
      <p className="font-saveful text-[13px] text-[#6B6A65]">{copy.closingLine}</p>
      {upgradeLayout ? <Cta action={action} buttonClass={theme.button} /> : null}
    </article>
  );
}

/**
 * The upgrade design for an org on one module: current plan in brief and the
 * pitch for the missing module, then the current module, the other module and
 * Complete Solution as the recommended upgrade, side by side on wide screens.
 */
function UpgradeLayout({
  offer,
  charge,
  plans,
  cycle,
  actionFor,
  isCurrent,
}: {
  offer: UpgradeOffer;
  charge: { amount: string | null; period: string; summary: string } | null;
  plans: AvailablePlan[];
  cycle: BillingCycle;
  actionFor: (plan: AvailablePlan) => CardAction;
  isCurrent: (plan: AvailablePlan) => boolean;
}) {
  const heldTheme = MODULE_THEME[offer.current.module];
  const gainTheme = MODULE_THEME[offer.missing];
  const modules = plans.filter(
    (plan) => !plan.contactSalesOnly && plan.module !== "COMPLETE" && plan.scope === offer.current.scope,
  );
  const ordered = [
    ...modules.filter((plan) => plan.id === offer.current.id),
    ...modules.filter((plan) => plan.id !== offer.current.id),
  ];
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className={`flex items-center gap-4 rounded-2xl border px-4 py-3 ${heldTheme.tint} ${heldTheme.border}`}>
          <div className="min-w-0 flex-1">
            <p className="font-saveful text-xs text-gray-500">Your current plan</p>
            <p className={`font-saveful-bold text-base ${heldTheme.text}`}>{offer.current.displayName}</p>
            {charge?.summary ? <p className="font-saveful text-xs text-gray-500">{charge.summary}</p> : null}
          </div>
          {charge?.amount ? (
            <div className="border-l pl-4" style={{ borderColor: heldTheme.color }}>
              <p className={`font-saveful-bold text-2xl leading-none ${heldTheme.text}`}>{charge.amount}</p>
              <p className="mt-1 font-saveful text-xs text-gray-500">per {charge.period}</p>
            </div>
          ) : null}
        </div>
        <div className={`flex items-center gap-4 rounded-2xl border px-4 py-3 ${gainTheme.tint} ${gainTheme.border}`}>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white">
            <TrendingUp className="h-6 w-6" style={{ color: gainTheme.color }} />
          </span>
          <div className="min-w-0">
            <p className={`font-saveful-bold text-base ${gainTheme.text}`}>
              {UPGRADE_COPY.bannerTitle(MODULE_LABEL[offer.missing], offer.extra, offer.unit)}
            </p>
            <p className="mt-0.5 font-saveful text-sm text-gray-500">{UPGRADE_COPY.bannerBody[offer.missing]}</p>
          </div>
        </div>
      </div>

      <div className="grid items-stretch gap-4 lg:grid-cols-3">
        {ordered.map((plan) => (
          <ModulePlanCard
            key={plan.id}
            plan={plan}
            cycle={cycle}
            action={
              // On an older plan, today's plan for the same module is the one they hold.
              offer.legacy && plan.id === offer.current.id
                ? { label: "Current plan", onClick: () => undefined, disabled: true, hint: null }
                : actionFor(plan)
            }
            current={isCurrent(plan) || (offer.legacy && plan.id === offer.current.id)}
            estimate={null}
            upgradeLayout
          />
        ))}
        <UpgradeCompleteCard offer={offer} plan={offer.complete} cycle={cycle} action={actionFor(offer.complete)} />
      </div>
    </div>
  );
}

/** Complete Solution as the upgrade: "Only A$30 more per site/month", the saving, and the new total. */
/**
 * Complete Solution in the plans design. With an upgrade offer (the org holds one
 * module): "Only A$30 more", the saving and the new total. Without one (no plan
 * yet, or already on Complete): its price alone, the rest of the card the same.
 */
function UpgradeCompleteCard({
  offer,
  plan,
  cycle,
  action,
  current = false,
  estimate = null,
}: {
  offer: UpgradeOffer | null;
  plan: AvailablePlan;
  cycle: BillingCycle;
  action: CardAction;
  current?: boolean;
  estimate?: string | null;
}) {
  const theme = MODULE_THEME.COMPLETE;
  const copy = planCardCopy(plan);
  const price = planPriceForCycle(plan, cycle);
  const period = cycle === "ANNUAL" ? "year" : "month";
  const unit = offer?.unit ?? (plan.isPerSite ? `per site/${period}` : `per ${period}`);
  const ticks = offer?.saving ? [...copy.ticks, UPGRADE_COPY.saving(offer.saving, offer.unit)] : copy.ticks;
  return (
    <article
      className={`flex flex-col gap-4 rounded-2xl border p-5 ${theme.tint} ${current ? "border-2" : theme.border}`}
      style={current ? { borderColor: theme.color } : undefined}
    >
      <div className="space-y-1.5">
        {current ? (
          <YourPlanPill color={theme.color} />
        ) : (
          <span className="inline-block rounded-md px-2 py-0.5 font-saveful-bold text-[11px] text-white" style={{ backgroundColor: theme.color }}>
            {offer ? UPGRADE_COPY.completeBadge : plan.badge || "Recommended"}
          </span>
        )}
        <h2 className={`font-saveful-bold text-lg leading-tight ${theme.text}`}>
          {plan.displayName}
          <span className="block">
            {offer
              ? UPGRADE_COPY.completeSubtitle(MODULE_LABEL[offer.current.module], MODULE_LABEL[offer.missing])
              : UPGRADE_COPY.completeSubtitle(MODULE_LABEL.CONNECT, MODULE_LABEL.MFC)}
          </span>
        </h2>
        <p className={`font-saveful-bold text-sm ${theme.text}`}>{copy.tagline}</p>
      </div>
      <div className="flex items-stretch gap-4">
        <div>
          <p className="font-saveful-bold text-3xl leading-none" style={{ color: theme.color }}>{price.amount}</p>
          <p className="mt-1 font-saveful text-sm text-gray-500">{unit}</p>
          {estimate ? <p className="mt-1.5 font-saveful text-xs text-[#6B6A65]">{estimate}</p> : null}
        </div>
        {offer ? (
          <>
            <div className="w-px bg-[#FF623A]/40" />
            <div className="flex flex-col justify-end">
              <p className="font-saveful-bold text-xl leading-none" style={{ color: theme.color }}>{UPGRADE_COPY.onlyMore(offer.extra)}</p>
              <p className="mt-1 font-saveful text-sm text-gray-500">{offer.unit}</p>
            </div>
          </>
        ) : null}
      </div>
      <p className="font-saveful text-sm leading-relaxed text-gray-500">{copy.description}</p>
      <p className={`font-saveful-bold text-sm ${theme.text}`}>{COMPLETE_LIST_HEADING}</p>
      <ul className="space-y-2.5">
        {ticks.map((tick) => (
          <Tick key={tick} label={tick} color={theme.color} />
        ))}
      </ul>
      <div className="flex-1" />
      <p className={`font-saveful-bold text-sm ${theme.text}`}>{copy.closingLine}</p>
      {offer?.perSite ? (
        <div>
          <p className="font-saveful-semibold text-sm text-gray-500">
            {UPGRADE_COPY.newTotal(offer.period, offer.sites, offer.perSite)}
          </p>
          <p className="font-saveful-bold text-2xl" style={{ color: theme.color }}>
            {offer.newTotal}
            <span className="ml-1.5 font-saveful text-sm font-normal text-gray-500">per {offer.period}</span>
          </p>
        </div>
      ) : null}
      <Cta action={action} buttonClass={theme.button} />
    </article>
  );
}

/** Enterprise (10+ locations): quote-based, opens the sales enquiry. */
function EnterprisePlanCard({
  plan,
  current,
  onContactSales,
}: {
  plan: AvailablePlan;
  current: boolean;
  onContactSales: () => void;
}) {
  const features = plan.features.length ? plan.features : ENTERPRISE_FALLBACK_FEATURES;
  return (
    <article className={`rounded-2xl border bg-white p-5 ${current ? "border-2 border-gray-900" : "border-black/[0.08]"}`}>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-2">
          {current ? <YourPlanPill color="#111827" /> : null}
          <h2 className="font-saveful-bold text-lg text-gray-900">{plan.displayName}</h2>
          <p className="font-saveful-bold text-sm text-gray-500">{plan.tagline ?? "10+ locations"}</p>
          <p className="font-saveful-bold text-2xl text-gray-900">Custom Pricing</p>
          {plan.description ? <p className="font-saveful text-sm leading-relaxed text-gray-500">{plan.description}</p> : null}
        </div>
        <ul className="space-y-2.5">
          {features.map((feature) => (
            <Tick key={feature} label={feature} color="#111827" />
          ))}
        </ul>
      </div>
      {current ? null : (
        <div className="mt-5 flex justify-end">
          <Button type="button" variant="secondary" onClick={onContactSales} className="w-full lg:w-auto">
            Talk to Sales Team
          </Button>
        </div>
      )}
    </article>
  );
}

function BillingCycleToggle({
  cycle,
  onChange,
}: {
  cycle: BillingCycle;
  onChange: (cycle: BillingCycle) => void;
}) {
  return (
    <div role="radiogroup" aria-label="Billing cycle" className="inline-flex h-10 shrink-0 rounded-lg border border-[#E7E4DC] bg-[#F1F0EB] p-0.5">
      {(["MONTHLY", "ANNUAL"] as const).map((value) => {
        const on = cycle === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(value)}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3.5 font-saveful-semibold text-sm transition ${
              on ? "bg-white text-[#1A1A1B] shadow-[0_1px_2px_rgba(16,24,40,0.08)]" : "text-[#6B6A65] hover:text-[#1A1A1B]"
            }`}
          >
            {value === "MONTHLY" ? "Monthly" : "Annual"}
            {value === "ANNUAL" ? (
              <span className="rounded-full bg-[#EAF4EE] px-2 py-0.5 font-saveful-semibold text-[11px] text-[#1F6B43]">{ANNUAL_PILL}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

function CurrentPlanBar({
  entitlements,
  locationCount,
  canManage,
  busy,
  onPortal,
  onCancel,
  onResume,
}: {
  entitlements: Entitlements;
  locationCount: number | null;
  canManage: boolean;
  busy: boolean;
  onPortal: () => void;
  onCancel: () => void;
  onResume: () => void;
}) {
  const status = String(entitlements.status ?? "").toUpperCase();
  const pill =
    status === "TRIALING"
      ? { label: "Free trial", detail: entitlements.trialEndsAt ? `Trial ends ${formatBillingDate(entitlements.trialEndsAt)}` : null }
      : status === "PAST_DUE"
        ? { label: "Payment due", detail: "Update your card to keep your plan active." }
        : { label: statusLabel(entitlements.status), detail: null };
  const periodEnd = formatBillingDate(entitlements.currentPeriodEnd);
  const missing = missingModule(entitlements);
  const locations =
    locationCount == null ? null : `${locationCount} ${locationCount === 1 ? "location" : "locations"}`;
  const meta = [
    pill.label,
    pill.detail,
    entitlements.billingCycle ? `Billed ${billingCycleLabel(entitlements.billingCycle)}` : null,
    locations,
    entitlements.cancelAtPeriodEnd
      ? periodEnd
        ? `Access ends ${periodEnd}`
        : "Cancels at the end of this period"
      : periodEnd
        ? `Renews ${periodEnd}`
        : null,
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-2.5 border-b border-gray-100 bg-[#F7F6F2]/70 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
      <div className="min-w-0 space-y-1.5">
        <p className="font-saveful text-xs text-gray-600">
          <span className="font-saveful-semibold text-gray-900">
            {entitlements.planDisplayName || entitlements.planName || "Your plan"}
          </span>
          {meta.map((item) => (
            <span key={String(item)}>
              <span className="text-gray-400"> · </span>
              {item}
            </span>
          ))}
        </p>
        {entitlements.modules.length ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {PRODUCT_MODULES.filter((module) => entitlements.modules.includes(module)).map((module) => (
              <span
                key={module}
                className={`rounded-full border px-2 py-0.5 font-saveful-semibold text-[11px] ${MODULE_THEME[module].tint} ${MODULE_THEME[module].border} ${MODULE_THEME[module].text}`}
              >
                {MODULE_LABEL[module]}
              </span>
            ))}
            {missing ? (
              <span className="font-saveful text-[11px] text-gray-500">
                {MODULE_LABEL[missing]} isn&apos;t in your plan — Complete Solution includes both.
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
      {canManage && entitlements.hasBillingAccount === false ? (
        // Set up by Saveful directly (no Stripe customer): no portal, and no
        // self-serve cancel — that would end the plan immediately.
        <p className="max-w-xs font-saveful text-[11px] text-gray-500 sm:text-right">
          This plan is managed by Saveful. Contact Saveful support to change or cancel it.
        </p>
      ) : canManage ? (
        <div className="flex shrink-0 items-center gap-2">
          <Button type="button" size="sm" disabled={busy} onClick={onPortal}>
            <CreditCard className="h-3.5 w-3.5" />
            {busy ? "Opening…" : "Manage billing"}
          </Button>
          {entitlements.cancelAtPeriodEnd ? (
            <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={onResume}>
              Resume
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={onCancel}
              className="border-red-200 text-red-700 hover:bg-red-50"
            >
              Cancel
            </Button>
          )}
        </div>
      ) : (
        <p className="font-saveful text-[11px] text-gray-400">Only Super Admin can change the plan</p>
      )}
    </div>
  );
}
