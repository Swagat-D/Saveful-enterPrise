"use client";

/**
 * D06 Plan & modules (PF5): the platform-admin tab on an organisation. Enterprise prices (append-only, from the 1st of a
 * future month), the API's monthly fee preview (next vs now), Sell More terms and switch, modules by site with a
 * billing code per site (S16), billing model with "Move to module billing" (S16) and past-due status.
 * Every write needs a reason (CONTRACT §E, 3–500 characters). Every figure comes from the API.
 */
import { useCallback, useState, type ReactNode } from "react";
import { Box, Pencil } from "lucide-react";
import { Modal } from "@/components/consolidated/Modal";
import { Button } from "@/components/ui/button";
import { AdminPortalShell } from "@/components/layout/AdminPortalShell";
import {
  DeskBreadcrumb,
  DeskButton,
  DeskFrame,
  DeskHeader,
  DeskIcon,
  DeskPill,
  DeskSection,
  DeskTabs,
  deskBox,
  deskInput,
  deskLabel,
  deskSectionLink,
  deskSuffix,
} from "@/components/savers/deskKit";
import { feeText, ModulesBySiteTable, ModuleSwitch, OrgSwitchRow } from "@/components/savers/ModulesShared";
import { TierEditor } from "@/components/sell-more/TierEditor";
import { SaversError, SaversLoading, SaversNotice, useFlash, useLoadEffect } from "@/components/savers/ui";
import { getSaversError } from "@/lib/savers/errors";
import { parseMoneyInput } from "@/lib/savers/listingForm";
import {
  bpsToPercentText,
  buildModulesUpdate,
  EMPTY_DRAFT,
  futureFirstsOfMonth,
  minorToInput,
  monthlyFeeLines,
  orgValue,
  parsePercentToBps,
  setOrgSwitch,
  setSiteSwitch,
  type ModulesDraft,
} from "@/lib/savers/modules";
import { D06, D06_DRAFT, D07_DRAFT, MODULES_TABLE, S16 } from "@/lib/savers/modulesCopy";
import {
  adminSwitchToModuleBilling,
  getMonthlyFeePreview,
  getOrgModules,
  getOrgPrices,
  listPastDue,
  saveOrgPrices,
  setSiteBillingCode,
  updateOrgModules,
} from "@/lib/saversApi";
import { SAVERS_ADMIN_ONLY, SAVERS_ENABLED } from "@/lib/saversFlag";
import { currencySymbol, formatInZone, formatLocalDate, formatMoneyShort, localDateInZone, percent } from "@/lib/saversFormat";
import type {
  ModulePriceKey,
  ModulesSite,
  MonthlyFeePreview,
  OrgPrices,
  OrgPricesRequest,
  PastDueRow,
  SaversCommission,
  SaversModules,
  SellMoreAgreement,
  SiteId,
} from "@/lib/saversTypes";
import { SELL_MORE_MODE } from "@/lib/sellMoreFlag";
import type { Commission } from "@/lib/sellMoreTypes";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { commissionDraft, commissionText, readCommission, sameCommission, type CommissionDraft, type TierErrors } from "@/lib/sell-more/tiers";
import { cn } from "@/lib/utils";

/** Flat or tiered terms and their start date (PM5). Off = the terms form of PF5, unchanged. */
const SELL_MORE_TERMS = SELL_MORE_MODE !== "off";
/** The tab can be open for Sell More alone; Savers is then not mentioned on it. */
const SHOW_SAVERS = SAVERS_ENABLED || SAVERS_ADMIN_ONLY || !SELL_MORE_TERMS;

const fieldInput =
  "h-10 w-full rounded-lg border border-gray-200 bg-white px-3 font-saveful text-sm text-gray-900 outline-none focus:border-saveful-green/50 aria-[invalid=true]:border-savers-red";
const REASON_MIN = 3;
const REASON_MAX = 500;

// ─── Reason dialog (every admin write) ─────────────────────────────────────────────────────────────

/** A dialog whose confirm button stays disabled until a reason (3–500 characters) is typed. Mount it only while open. */
export function ReasonDialog({
  title,
  body,
  confirmLabel,
  busy,
  error,
  reasonError,
  canConfirm = true,
  onConfirm,
  onClose,
  children,
}: {
  title: string;
  body?: ReactNode;
  confirmLabel: string;
  busy?: boolean;
  error?: string | null;
  reasonError?: boolean;
  canConfirm?: boolean;
  onConfirm: (reason: string) => void;
  onClose: () => void;
  children?: ReactNode;
}) {
  const [reason, setReason] = useState("");
  const trimmed = reason.trim();
  const ready = trimmed.length >= REASON_MIN && trimmed.length <= REASON_MAX && canConfirm && !busy;
  return (
    <Modal visible onClose={busy ? () => undefined : onClose} title={title}>
      {body ? <div className="font-saveful text-sm text-gray-600">{body}</div> : null}
      {children ? <div className="mt-4 space-y-3">{children}</div> : null}
      <div className="mt-4 flex flex-col gap-1.5">
        <label htmlFor="admin-reason" className="font-saveful-semibold text-sm text-gray-900">
          {D06_DRAFT.reasonLabel}
          <span className="ml-0.5 text-savers-red"> *</span>
        </label>
        <textarea
          id="admin-reason"
          rows={3}
          maxLength={REASON_MAX}
          value={reason}
          aria-invalid={reasonError || undefined}
          placeholder={D06_DRAFT.reasonPlaceholder}
          onChange={(event) => setReason(event.target.value)}
          className="w-full rounded-lg border border-gray-200 px-3 py-2 font-saveful text-sm outline-none focus:border-saveful-green/50 aria-[invalid=true]:border-savers-red"
        />
        <p className="font-saveful text-xs text-gray-500">{D06_DRAFT.reasonBody}</p>
      </div>
      {error ? (
        <p role="alert" className="mt-3 font-saveful text-sm text-savers-red">
          {error}
        </p>
      ) : null}
      <div className="mt-6 flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
          {D06.cancel}
        </Button>
        <Button type="button" onClick={() => onConfirm(trimmed)} disabled={!ready}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

// ─── Billing code (S16) ────────────────────────────────────────────────────────────────────────────

/** Edit one site's billing code (`PUT /admin/sites/:siteId/billing-code`, reason required). Mount only while open. */
export function BillingCodeDialog({
  siteId,
  siteName,
  current,
  onSaved,
  onClose,
}: {
  siteId: SiteId;
  siteName: string;
  current: string | null;
  onSaved: (code: string | null) => void;
  onClose: () => void;
}) {
  const [code, setCode] = useState(current ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState(false);
  const tooLong = code.trim().length > 40;

  const save = async (reason: string) => {
    setBusy(true);
    setError(null);
    setReasonError(false);
    try {
      const res = await setSiteBillingCode(siteId, { billingCode: code.trim() || null, reason });
      onSaved(res.billingCode);
    } catch (err) {
      const e = getSaversError(err);
      if (e.code === "SAVERS_REASON_REQUIRED") setReasonError(true);
      setError(e.code === "SAVERS_REASON_REQUIRED" ? D06_DRAFT.reasonBody : D06_DRAFT.saveError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ReasonDialog
      title={D06_DRAFT.codeTitle(siteName)}
      body={D06_DRAFT.codeBody}
      confirmLabel={D06_DRAFT.codeSave}
      busy={busy}
      error={error}
      reasonError={reasonError}
      canConfirm={!tooLong}
      onConfirm={(reason) => void save(reason)}
      onClose={onClose}
    >
      <div className="flex flex-col gap-1.5">
        <label htmlFor="billing-code" className="font-saveful-semibold text-sm text-gray-900">
          {D06_DRAFT.billingCode}
        </label>
        <input
          id="billing-code"
          value={code}
          maxLength={60}
          aria-invalid={tooLong || undefined}
          onChange={(event) => setCode(event.target.value)}
          className={fieldInput}
        />
        <p className={cn("font-saveful text-xs", tooLong ? "text-savers-red" : "text-gray-500")}>
          {tooLong ? D06_DRAFT.codeTooLong : D06_DRAFT.codeHint}
        </p>
      </div>
    </ReasonDialog>
  );
}

// ─── Prices form state ─────────────────────────────────────────────────────────────────────────────

type PriceForm = {
  CONNECT: string;
  MFC: string;
  MFC_CONNECT: string;
  commission: string;
  effectiveFrom: string;
  termsOpen: boolean;
  smFee: string;
  smCredited: boolean;
  smCommission: string;
  /** The same commission as flat or brackets; used instead of `smCommission` while Sell More is on here. */
  smTiers: CommissionDraft;
  smOnboarding: string;
};

const PRICE_KEYS: ModulePriceKey[] = ["CONNECT", "MFC", "MFC_CONNECT"];

function currentOrgPrice(prices: OrgPrices, key: ModulePriceKey): number | null {
  return prices.current.items.find((item) => item.priceKey === key && item.siteId == null)?.amountMinor ?? null;
}

/** The agreed commission: from the agreement's own brackets, the terms in effect, or its flat rate. */
function agreedCommission(prices: OrgPrices, modules: SaversModules): Commission | null {
  const sm = prices.current.sellMoreAgreement;
  if (!sm) return null;
  if (sm.tiers?.length) return { calc: "TIERED", rateBps: null, tiers: sm.tiers };
  const current = modules.sellMore.terms?.commission;
  return current?.calc === "TIERED" ? current : { calc: "FLAT", rateBps: sm.commissionBps, tiers: [] };
}

function formFrom(prices: OrgPrices, preview: MonthlyFeePreview, dates: string[], modules: SaversModules): PriceForm {
  const sm = prices.current.sellMoreAgreement;
  const commission = prices.current.saversCommissionBps;
  return {
    CONNECT: minorToInput(currentOrgPrice(prices, "CONNECT")),
    MFC: minorToInput(currentOrgPrice(prices, "MFC")),
    MFC_CONNECT: minorToInput(currentOrgPrice(prices, "MFC_CONNECT")),
    commission: commission ? bpsToPercentText(commission.rateBps) : "",
    effectiveFrom: dates.includes(preview.monthlyFeeFrom) ? preview.monthlyFeeFrom : (dates[0] ?? preview.monthlyFeeFrom),
    termsOpen: false,
    smFee: minorToInput(sm?.monthlyFeeMinor),
    smCredited: sm?.creditAgainstCommission ?? true,
    smCommission: sm ? bpsToPercentText(sm.commissionBps) : "",
    smTiers: commissionDraft(agreedCommission(prices, modules)),
    smOnboarding: minorToInput(sm?.onboardingFeeMinor),
  };
}

type PriceErrors = Partial<Record<"CONNECT" | "MFC" | "MFC_CONNECT" | "commission" | "smFee" | "smCommission" | "smOnboarding", string>> & {
  smTiers?: TierErrors;
};

/** The prices POST body without `reason` (only what changed), plus field errors. */
function buildPriceChange(
  prices: OrgPrices,
  form: PriceForm,
  agreed: Commission | null,
): { body: Omit<OrgPricesRequest, "reason"> | null; errors: PriceErrors } {
  const errors: PriceErrors = {};
  const items: NonNullable<OrgPricesRequest["items"]> = [];
  for (const key of PRICE_KEYS) {
    const text = form[key].trim();
    const current = currentOrgPrice(prices, key);
    if (!text) continue;
    const minor = parseMoneyInput(text);
    if (minor == null) errors[key] = D06_DRAFT.invalidAmount;
    else if (minor !== current) items.push({ priceKey: key, amountMinor: minor });
  }
  let saversCommissionBpsOverride: number | undefined;
  if (form.commission.trim()) {
    const bps = parsePercentToBps(form.commission);
    if (bps == null) errors.commission = D06_DRAFT.invalidPercent;
    else if (bps !== prices.current.saversCommissionBps?.rateBps) saversCommissionBpsOverride = bps;
  }
  let sellMoreAgreement: SellMoreAgreement | undefined;
  if (form.termsOpen) {
    const fee = parseMoneyInput(form.smFee.trim() || "0");
    const onboarding = parseMoneyInput(form.smOnboarding.trim() || "0");
    const typed = SELL_MORE_TERMS ? readCommission(form.smTiers) : null;
    const tiers = typed?.commission?.calc === "TIERED" ? typed.commission.tiers : undefined;
    // `commissionBps` is still required beside `tiers`, which replace it: the first bracket's rate is sent.
    const commissionBps = typed
      ? (typed.commission?.rateBps ?? tiers?.[0]?.rateBps ?? null)
      : parsePercentToBps(form.smCommission.trim() || "0");
    if (fee == null) errors.smFee = D06_DRAFT.invalidAmount;
    if (onboarding == null) errors.smOnboarding = D06_DRAFT.invalidAmount;
    if (typed && !typed.commission) errors.smTiers = typed.errors;
    else if (commissionBps == null) errors.smCommission = D06_DRAFT.invalidPercent;
    if (fee != null && onboarding != null && commissionBps != null) {
      const next: SellMoreAgreement = {
        monthlyFeeMinor: fee,
        creditAgainstCommission: form.smCredited,
        commissionBps,
        onboardingFeeMinor: onboarding,
        ...(tiers ? { tiers } : {}),
      };
      const cur = prices.current.sellMoreAgreement;
      const same =
        cur &&
        cur.monthlyFeeMinor === next.monthlyFeeMinor &&
        cur.creditAgainstCommission === next.creditAgainstCommission &&
        (typed ? sameCommission(typed.commission, agreed) : cur.commissionBps === next.commissionBps) &&
        cur.onboardingFeeMinor === next.onboardingFeeMinor;
      if (!same) sellMoreAgreement = next;
    }
  }
  if (Object.keys(errors).length) return { body: null, errors };
  if (!items.length && saversCommissionBpsOverride === undefined && !sellMoreAgreement) return { body: null, errors };
  const body: Omit<OrgPricesRequest, "reason"> = { effectiveFrom: form.effectiveFrom };
  if (items.length) body.items = items;
  if (saversCommissionBpsOverride !== undefined) body.saversCommissionBpsOverride = saversCommissionBpsOverride;
  if (sellMoreAgreement) body.sellMoreAgreement = sellMoreAgreement;
  return { body, errors };
}

/** Every past-due row (CONTRACT §E, pageSize ≤ 100) until this organisation's is found. */
async function findPastDue(orgId: number): Promise<PastDueRow | null> {
  for (let page = 1; page <= 20; page += 1) {
    const res = await listPastDue({ page, pageSize: 100 });
    const row = res.rows.find((item) => item.orgId === orgId);
    if (row) return row;
    if (page >= (res.pagination?.totalPages ?? 1)) return null;
  }
  return null;
}

// ─── The tab ───────────────────────────────────────────────────────────────────────────────────────

type Loaded = { modules: SaversModules; prices: OrgPrices; preview: MonthlyFeePreview; dates: string[] };
type Dialog = { kind: "save" } | { kind: "code"; site: ModulesSite } | { kind: "move" } | null;

/** The page around the tab: gets the header's Cancel / Save changes, the API's organisation facts and the tab body. */
type PlanModulesFrame = (parts: { actions: ReactNode; modules: SaversModules | null; body: ReactNode }) => ReactNode;

const plainFrame: PlanModulesFrame = ({ actions, body }) => (
  <div className="space-y-3">
    {actions ? <div className="flex flex-wrap items-center justify-end gap-2">{actions}</div> : null}
    {body}
  </div>
);

/** D06 as a page: breadcrumb, the organisation's header card with Cancel / Save changes, the tab row, the tab. */
export function AdminPlanModulesPage<T extends string>({
  orgId,
  orgName,
  orgType,
  status,
  organisationsHref,
  organisationHref,
  tabs,
  tab,
  onTab,
}: {
  orgId: string;
  orgName: string;
  /** Shown instead of "Enterprise" for an organisation that is not one. */
  orgType: string;
  status: string;
  organisationsHref: string;
  organisationHref: string;
  tabs: readonly { id: T; label: string }[];
  tab: T;
  onTab: (tab: T) => void;
}) {
  return (
    <AdminPortalShell>
      <DeskFrame>
        <DeskBreadcrumb
          items={[
            { href: "/admin", label: D06.crumbDashboard },
            { href: organisationsHref, label: D06.crumbOrganisations },
            { href: organisationHref, label: orgName },
            { label: D06.tab },
          ]}
        />
        <AdminPlanModules
          orgId={orgId}
          frame={({ actions, modules, body }) => (
            <>
              <DeskHeader
                title={orgName}
                subtitle={[
                  modules?.scope === "ENTERPRISE" ? D06.enterprise : orgType,
                  modules ? D06.sites(modules.sites.length) : null,
                  status,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                actions={actions}
              />
              <DeskTabs
                label={orgName}
                tabs={tabs.map((item) => ({ key: item.id, label: item.label }))}
                value={tab}
                onChange={onTab}
              />
              {body}
            </>
          )}
        />
      </DeskFrame>
    </AdminPortalShell>
  );
}

export function AdminPlanModules({ orgId, frame = plainFrame }: { orgId: string; frame?: PlanModulesFrame }) {
  const id = Number(orgId);
  const valid = Number.isInteger(id) && id > 0;
  const [data, setData] = useState<Loaded | null>(null);
  const [pastDue, setPastDue] = useState<PastDueRow | null | undefined>(undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState<ModulesDraft>(EMPTY_DRAFT);
  const [form, setForm] = useState<PriceForm | null>(null);
  const [formFor, setFormFor] = useState<Loaded | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [flash, setFlash] = useFlash(6000);

  const load = useCallback(async () => {
    if (!valid) return;
    try {
      const [modules, prices, preview] = await Promise.all([getOrgModules(id), getOrgPrices(id), getMonthlyFeePreview(id)]);
      const dates = futureFirstsOfMonth(localDateInZone(new Date(), prices.timezone || modules.timezone));
      setData({ modules, prices, preview, dates });
      setLoadError(null);
    } catch (err) {
      setLoadError(getSaversError(err).kind === "unavailable" ? D06_DRAFT.notSavers : D06_DRAFT.loadError);
    }
    try {
      setPastDue(await findPastDue(id));
    } catch {
      setPastDue(null);
    }
  }, [id, valid]);
  useLoadEffect(load);

  // Prefill the prices form whenever fresh data arrives (adjusting state during render, not in an effect).
  if (data && formFor !== data) {
    setFormFor(data);
    setForm(formFrom(data.prices, data.preview, data.dates, data.modules));
    setDraft(EMPTY_DRAFT);
  }

  const only = (body: ReactNode) => frame({ actions: null, modules: null, body });
  if (!valid) return only(<SaversNotice tone="info" title={D06_DRAFT.notSavers} />);
  if (loadError) return only(<SaversError message={loadError} onRetry={() => void load()} />);
  if (!data || !form) return only(<SaversLoading rows={5} />);

  const { modules, prices, preview } = data;
  const modulesUpdate = buildModulesUpdate(modules, draft);
  const agreed = agreedCommission(prices, modules);
  const priceChange = buildPriceChange(prices, form, agreed);
  const hasErrors = Object.keys(priceChange.errors).length > 0;
  const dirty = Boolean(modulesUpdate || priceChange.body);
  const setField = (patch: Partial<PriceForm>) => setForm({ ...form, ...patch });

  const closeDialog = () => {
    setDialog(null);
    setDialogError(null);
    setReasonError(false);
  };

  const fail = (err: unknown, fallback: string) => {
    const e = getSaversError(err);
    if (e.code === "SAVERS_REASON_REQUIRED") {
      setReasonError(true);
      setDialogError(D06_DRAFT.reasonBody);
    } else if (e.code === "SAVERS_INVALID_PRICE") {
      setDialogError(e.message || D06_DRAFT.invalidPrice);
    } else if (e.code === "SAVERS_FORBIDDEN_SITE") {
      closeDialog();
      setNotice(D06_DRAFT.siteGone);
      void load();
    } else {
      setDialogError(fallback);
    }
  };

  /** The switches are saved but the prices are not: show the saved switches and fees, and keep the typed prices. */
  const keepSavedModules = async (saved: SaversModules) => {
    const [freshModules, freshPreview] = await Promise.all([
      getOrgModules(id).catch(() => saved),
      getMonthlyFeePreview(id).catch(() => preview),
    ]);
    const next: Loaded = { ...data, modules: freshModules, preview: freshPreview };
    setData(next);
    setFormFor(next); // not a fresh prefill: the prices typed so far stay
    setDraft(EMPTY_DRAFT);
    setNotice(D06_DRAFT.partlySaved);
  };

  const save = async (reason: string) => {
    setBusy(true);
    setDialogError(null);
    setReasonError(false);
    let savedModules: SaversModules | null = null;
    try {
      if (modulesUpdate) savedModules = await updateOrgModules(id, { ...modulesUpdate, reason });
      if (priceChange.body) await saveOrgPrices(id, { ...priceChange.body, reason });
      closeDialog();
      setNotice(null);
      setFlash(D06_DRAFT.saved);
      await load();
    } catch (err) {
      if (savedModules) await keepSavedModules(savedModules);
      fail(err, D06_DRAFT.saveError);
    } finally {
      setBusy(false);
    }
  };

  const move = async (reason: string) => {
    setBusy(true);
    setDialogError(null);
    setReasonError(false);
    try {
      const res = await adminSwitchToModuleBilling(id, { reason, confirm: true });
      closeDialog();
      setFlash(D06_DRAFT.moved(formatLocalDate(res.startsOn)));
      await load();
    } catch (err) {
      const e = getSaversError(err);
      if (e.code === "SAVERS_ALREADY_MODULE_BILLING") {
        closeDialog();
        setNotice(D06_DRAFT.alreadyModules);
        await load();
      } else if (e.code === "SAVERS_MODULE_BILLING_UNAVAILABLE") {
        const why = typeof e.details.reason === "string" ? e.details.reason : "";
        setDialogError(D06_DRAFT.unavailable[why] ?? D06_DRAFT.moveError);
      } else {
        fail(err, D06_DRAFT.moveError);
      }
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setForm(formFrom(prices, preview, data.dates, modules));
    setDraft(EMPTY_DRAFT);
  };

  const actions = (
    <>
      {dirty ? <DeskPill tone="verify">{D06_DRAFT.unsaved}</DeskPill> : null}
      <DeskButton variant="secondary" icon="close" onClick={reset} disabled={!dirty || busy}>
        {D06.cancel}
      </DeskButton>
      <DeskButton icon="check" onClick={() => setDialog({ kind: "save" })} disabled={!dirty || hasErrors || busy}>
        {D06.save}
      </DeskButton>
    </>
  );

  const body = (
    <div className="space-y-3">
      {flash ? <SaversNotice tone="success" title={flash} /> : null}
      {notice ? <SaversNotice tone="warning" title={notice} /> : null}

      <div className="grid gap-2.5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.8fr)]">
        <PricesSection currency={modules.currency} prices={prices} form={form} errors={priceChange.errors} dates={data.dates} onChange={setField} />
        <MonthlyFeeSection preview={preview} prices={prices} commission={modules.saversCommission ?? null} />
      </div>

      <SellMoreSection
        modules={modules}
        prices={prices}
        draft={draft}
        agreed={agreed}
        dates={data.dates}
        form={form}
        errors={priceChange.errors}
        onToggle={(value) => setDraft((d) => setOrgSwitch(modules, d, "SELL_MORE", value))}
        onChange={setField}
      />

      <DeskSection
        title={MODULES_TABLE.title}
        action={<span className={deskSectionLink}>{D06.auditNote}</span>}
      >
        <div className="space-y-1.5 px-3.5 py-3">
          <OrgSwitchRow
            data={modules}
            draft={draft}
            canEdit
            showSavers={SHOW_SAVERS}
            onOrg={(module, value) => setDraft((d) => setOrgSwitch(modules, d, module, value))}
          />
          <ModulesBySiteTable
            data={modules}
            draft={draft}
            canEdit
            showSavers={SHOW_SAVERS}
            onSite={(site, module, value) => setDraft((d) => setSiteSwitch(site, d, module, value))}
            siteNote={(site) =>
              Object.entries(site.offFrom ?? {}).map(([module, at]) =>
                at ? (
                  <span key={module} className="mt-0.5 block font-saveful text-xs text-[#7A4B0C]">
                    {S16.offOn(module === "MFC" ? MODULES_TABLE.mfc : MODULES_TABLE.connect, formatInZone(at, modules.timezone, "date"))}
                  </span>
                ) : null,
              )
            }
            extraColumn={{
              header: D06_DRAFT.billingCode,
              render: (site) => (
                <span className="inline-flex items-center gap-2">
                  <span className={cn("break-all", site.billingCode ? "text-[#1D1B20]" : "text-[#77727A]")}>
                    {site.billingCode ?? D06_DRAFT.billingCodeNone}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDialog({ kind: "code", site })}
                    aria-label={`${D06_DRAFT.editCode} ${D06_DRAFT.billingCode}: ${site.name}`}
                    className="inline-flex items-center gap-1 font-saveful-semibold text-[11px] text-saveful-green hover:underline"
                  >
                    <Pencil className="h-3 w-3" aria-hidden />
                    {D06_DRAFT.editCode}
                  </button>
                </span>
              ),
            }}
          />
        </div>
      </DeskSection>

      <BillingSection modules={modules} pastDue={pastDue} busy={busy} onMove={() => setDialog({ kind: "move" })} />

      {dialog?.kind === "save" ? (
        <ReasonDialog
          title={D06_DRAFT.reasonTitle}
          confirmLabel={D06_DRAFT.confirmSave}
          busy={busy}
          error={dialogError}
          reasonError={reasonError}
          canConfirm={dirty && !hasErrors}
          onConfirm={(reason) => void save(reason)}
          onClose={closeDialog}
        />
      ) : null}
      {dialog?.kind === "move" ? (
        <ReasonDialog
          title={D06_DRAFT.moveTitle}
          body={D06_DRAFT.moveBody}
          confirmLabel={D06_DRAFT.moveToModules}
          busy={busy}
          error={dialogError}
          reasonError={reasonError}
          onConfirm={(reason) => void move(reason)}
          onClose={closeDialog}
        />
      ) : null}
      {dialog?.kind === "code" ? (
        <BillingCodeDialog
          siteId={dialog.site.siteId}
          siteName={dialog.site.name}
          current={dialog.site.billingCode}
          onClose={closeDialog}
          onSaved={() => {
            closeDialog();
            setFlash(D06_DRAFT.codeSaved);
            void load();
          }}
        />
      ) : null}
    </div>
  );

  return frame({ actions, modules, body });
}

// ─── Sections ──────────────────────────────────────────────────────────────────────────────────────

function AmountInput({
  id,
  value,
  suffix,
  prefix,
  error,
  disabled,
  onChange,
}: {
  id: string;
  value: string;
  suffix: string;
  prefix?: string;
  error?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <div className={deskBox}>
        {prefix ? <span className="-mr-1 font-saveful-semibold text-[13px] text-[#1D1B20]">{prefix}{prefix.length > 1 ? "\u00a0" : ""}</span> : null}
        <input
          id={id}
          inputMode="decimal"
          value={value}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          placeholder={D06_DRAFT.priceNotSet}
          onChange={(event) => onChange(event.target.value)}
          className={deskInput}
        />
        {suffix ? <span className={deskSuffix}>{suffix}</span> : null}
      </div>
      {error ? (
        <p role="alert" className="mt-1 font-saveful text-xs text-savers-red">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function PricesSection({
  currency,
  prices,
  form,
  errors,
  dates,
  onChange,
}: {
  currency: string;
  prices: OrgPrices;
  form: PriceForm;
  errors: PriceErrors;
  dates: string[];
  onChange: (patch: Partial<PriceForm>) => void;
}) {
  const market = prices.saversCommission;
  const commissionSuffix = market
    ? `${D06.percentSuffix} ${D06.marketRate(percent(market.marketRateBps / 100))}`
    : form.commission
      ? D06.percentSuffix
      : `${D06.percentSuffix} (${D06_DRAFT.marketRate})`;
  const scheduled = [...new Set(prices.scheduled.items.map((item) => String(item.effectiveFrom).slice(0, 10)))];
  const priceFields: { key: ModulePriceKey; text: string }[] = [
    { key: "CONNECT", text: D06.connect },
    { key: "MFC", text: D06.mfc },
    { key: "MFC_CONNECT", text: D06.both },
  ];
  return (
    <DeskSection title={D06.pricesTitle}>
      <div className="space-y-2.5 px-3.5 py-3">
        <div className="grid gap-2.5 sm:grid-cols-3">
          {priceFields.map((field) => (
            <div key={field.key} className="flex min-w-0 flex-col gap-[5px]">
              <label htmlFor={`price-${field.key}`} className={deskLabel}>
                {field.text}
              </label>
              <AmountInput
                id={`price-${field.key}`}
                value={form[field.key]}
                prefix={currencySymbol(currency)}
                suffix={D06.perSite}
                error={errors[field.key]}
                onChange={(value) => onChange({ [field.key]: value } as Partial<PriceForm>)}
              />
            </div>
          ))}
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {SHOW_SAVERS ? (
            <div className="flex min-w-0 flex-col gap-[5px]">
              <label htmlFor="price-commission" className={deskLabel}>
                {D06.commission}
              </label>
              <AmountInput
                id="price-commission"
                value={form.commission}
                suffix={commissionSuffix}
                error={errors.commission}
                onChange={(value) => onChange({ commission: value })}
              />
            </div>
          ) : null}
          <div className="flex min-w-0 flex-col gap-[5px]">
            <label htmlFor="price-from" className={deskLabel}>
              {D06.appliesFrom}
            </label>
            <div className={cn(deskBox, "relative")}>
              <select
                id="price-from"
                value={form.effectiveFrom}
                onChange={(event) => onChange({ effectiveFrom: event.target.value })}
                className={cn(deskInput, "cursor-pointer appearance-none pr-6")}
              >
                {dates.map((date) => (
                  <option key={date} value={date}>
                    {formatLocalDate(date)}
                  </option>
                ))}
              </select>
              <DeskIcon name="calendar" className="pointer-events-none absolute right-2.5 text-[#77727A]" />
            </div>
          </div>
        </div>
        {scheduled.length ? (
          <ul className="space-y-1">
            {scheduled.map((date) => (
              <li key={date} className="font-saveful text-xs text-gray-500">
                {D06_DRAFT.scheduled(formatLocalDate(date))}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </DeskSection>
  );
}

function MonthlyFeeSection({
  preview,
  prices,
  commission,
}: {
  preview: MonthlyFeePreview;
  prices: OrgPrices;
  /** From the 1st of next month, like the fees beside it (SG1); without it, the organisation's own rate now. */
  commission: SaversCommission | null;
}) {
  const next = preview.next;
  const lines = monthlyFeeLines(next);
  const sellMoreFee = next.sellMore.enabled && next.sellMore.monthlyFeeMinor ? next.sellMore.monthlyFeeMinor : null;
  const saversSites = next.sites.filter((site) => site.modules.SAVERS).length;
  const rate = commission?.rateBps ?? prices.current.saversCommissionBps?.rateBps;
  const lineText = (key: ModulePriceKey, count: number, fee: string) =>
    key === "MFC_CONNECT" ? D06.lineBoth(count, fee) : key === "MFC" ? D06.lineMfc(count, fee) : D06.lineConnect(count, fee);
  return (
    <DeskSection title={D06.monthlyFee}>
      <div className="flex flex-col gap-[3px] px-3.5 py-3">
        <p className="font-saveful-bold text-[30px] leading-[1.3] text-[#4B2176]" data-testid="d06-next-total">
          {feeText(next.totalMinor, preview.currency, D06_DRAFT.priceNotSet)}
        </p>
        <p className="font-saveful text-[11.5px] leading-[1.3] text-[#77727A]">
          {D06.perMonthFrom(formatLocalDate(preview.monthlyFeeFrom))}{" "}
          {D06.now(feeText(preview.current.totalMinor, preview.currency, D06_DRAFT.priceNotSet))} {D06.noPartMonth}
        </p>
        <ul className="mt-[5px] space-y-1.5 text-xs leading-[1.3] text-[#1D1B20]">
          {lines.map((line) => (
            <li key={`${line.priceKey}-${line.feeMinor}`} className="flex justify-between gap-3 font-saveful">
              <span>{lineText(line.priceKey, line.count, feeText(line.feeMinor, preview.currency, D06_DRAFT.priceNotSet))}</span>
              {line.totalMinor != null ? (
                <span className="font-saveful-semibold">{formatMoneyShort(line.totalMinor, preview.currency)}</span>
              ) : null}
            </li>
          ))}
          {sellMoreFee != null && next.sitesTotalMinor != null ? (
            // Without it the lines above don't add up to the fee shown.
            <li className="flex justify-between gap-3 font-saveful">
              <span>{D06.sellMoreTitle}</span>
              <span className="font-saveful-semibold">{formatMoneyShort(sellMoreFee, preview.currency)}</span>
            </li>
          ) : null}
          {SHOW_SAVERS ? (
            <li className="flex justify-between gap-3 font-saveful">
              <span>{D06.lineSavers(saversSites)}</span>
              <span className="font-saveful-semibold">{rate != null ? D06.ofSales(percent(rate / 100)) : D06_DRAFT.marketRate}</span>
            </li>
          ) : null}
        </ul>
      </div>
    </DeskSection>
  );
}

function SellMoreSection({
  modules,
  prices,
  draft,
  agreed,
  dates,
  form,
  errors,
  onToggle,
  onChange,
}: {
  modules: SaversModules;
  prices: OrgPrices;
  draft: ModulesDraft;
  agreed: Commission | null;
  dates: string[];
  form: PriceForm;
  errors: PriceErrors;
  onToggle: (value: boolean) => void;
  onChange: (patch: Partial<PriceForm>) => void;
}) {
  const sm = prices.current.sellMoreAgreement;
  const currency = modules.currency;
  const on = orgValue(modules, draft, "SELL_MORE");
  const text = sm
    ? D06.sellMoreAgreed(
        formatMoneyShort(sm.monthlyFeeMinor, currency),
        sm.creditAgainstCommission,
        agreed?.calc === "TIERED" ? commissionText(agreed, currency) : percent(sm.commissionBps / 100),
        formatMoneyShort(sm.onboardingFeeMinor, currency),
      )
    : D06_DRAFT.sellMoreNoTerms;
  const scheduled = SELL_MORE_TERMS
    ? [...new Set((prices.scheduled.sellMoreAgreements ?? []).map((item) => String(item.effectiveFrom).slice(0, 10)))]
    : [];
  return (
    <div className="rounded-xl border border-sell-more-border bg-sell-more-tint px-3.5 py-3">
      <div className="flex items-center gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sell-more">
          <Box className="h-4 w-4 text-white" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-saveful-bold text-sm text-gray-900">{D06.sellMoreTitle}</p>
          <p className="mt-0.5 font-saveful text-xs text-gray-600">{text}</p>
          {scheduled.map((date) => (
            <p key={date} className="mt-0.5 font-saveful text-xs text-gray-600">
              {sellMoreCopy.modules.termsScheduled(formatLocalDate(date))}
            </p>
          ))}
          <button
            type="button"
            aria-expanded={form.termsOpen}
            onClick={() => onChange({ termsOpen: !form.termsOpen })}
            className="mt-1 font-saveful-semibold text-xs text-sell-more hover:underline"
          >
            {form.termsOpen ? D06_DRAFT.hideTerms : D06_DRAFT.editTerms}
          </button>
        </div>
        <span className="font-saveful-semibold text-xs text-gray-900">{on ? MODULES_TABLE.onLabel : D07_DRAFT.off}</span>
        <ModuleSwitch checked={on} label={D06.sellMoreTitle} onChange={onToggle} />
      </div>
      {form.termsOpen ? (
        <div className="mt-3 grid gap-3 sm:grid-cols-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="sm-fee" className={deskLabel}>
              {D06_DRAFT.termsFee}
            </label>
            <AmountInput id="sm-fee" value={form.smFee} prefix={currencySymbol(currency)} suffix="" error={errors.smFee} onChange={(v) => onChange({ smFee: v })} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="sm-commission" className={deskLabel}>
              {D06_DRAFT.termsCommission}
            </label>
            {SELL_MORE_TERMS ? (
              <AmountInput
                id="sm-commission"
                value={form.smTiers.rate}
                suffix={D06.percentSuffix}
                disabled={form.smTiers.tiered}
                error={errors.smTiers?.rate}
                onChange={(rate) => onChange({ smTiers: { ...form.smTiers, rate } })}
              />
            ) : (
              <AmountInput
                id="sm-commission"
                value={form.smCommission}
                suffix={D06.percentSuffix}
                error={errors.smCommission}
                onChange={(v) => onChange({ smCommission: v })}
              />
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="sm-onboarding" className={deskLabel}>
              {D06_DRAFT.termsOnboarding}
            </label>
            <AmountInput
              id="sm-onboarding"
              value={form.smOnboarding}
              prefix={currencySymbol(currency)}
              suffix=""
              error={errors.smOnboarding}
              onChange={(v) => onChange({ smOnboarding: v })}
            />
          </div>
          <label className="flex items-center gap-2 self-end pb-2.5 font-saveful text-sm text-gray-900">
            <input
              type="checkbox"
              checked={form.smCredited}
              onChange={(event) => onChange({ smCredited: event.target.checked })}
              className="h-4 w-4 accent-sell-more"
            />
            {D06_DRAFT.termsCredited}
          </label>
          {SELL_MORE_TERMS ? (
            <>
              <div className="rounded-[10px] border border-[#E6E2DA] bg-white px-3 py-2.5 sm:col-span-4">
                <TierEditor
                  value={form.smTiers}
                  currency={currency}
                  errors={errors.smTiers}
                  onChange={(smTiers) => onChange({ smTiers })}
                />
              </div>
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <label htmlFor="sm-from" className={deskLabel}>
                  {sellMoreCopy.modules.termsFrom}
                </label>
                <div className={cn(deskBox, "relative")}>
                  <select
                    id="sm-from"
                    value={form.effectiveFrom}
                    onChange={(event) => onChange({ effectiveFrom: event.target.value })}
                    className={cn(deskInput, "cursor-pointer appearance-none pr-6")}
                  >
                    {dates.map((date) => (
                      <option key={date} value={date}>
                        {formatLocalDate(date)}
                      </option>
                    ))}
                  </select>
                  <DeskIcon name="calendar" className="pointer-events-none absolute right-2.5 text-[#77727A]" />
                </div>
                <p className="font-saveful text-xs text-gray-600">{sellMoreCopy.modules.termsFromHint}</p>
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function BillingSection({
  modules,
  pastDue,
  busy,
  onMove,
}: {
  modules: SaversModules;
  pastDue: PastDueRow | null | undefined;
  busy: boolean;
  onMove: () => void;
}) {
  const plan = modules.billingModel === "PLAN";
  return (
    <DeskSection title={D06_DRAFT.billingTitle}>
      <div className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <DeskPill tone="todo">{plan ? D06_DRAFT.modelPlan : D06_DRAFT.modelModules}</DeskPill>
            {pastDue ? (
              <DeskPill tone="danger">{D06_DRAFT.pastDue}</DeskPill>
            ) : pastDue === null ? (
              <DeskPill tone="done">{D06_DRAFT.paidUp}</DeskPill>
            ) : null}
          </div>
          <p className="font-saveful text-sm text-gray-600">{plan ? D06_DRAFT.modelPlanBody : D06_DRAFT.modelModulesBody}</p>
          {pastDue ? (
            <p className="font-saveful text-sm text-savers-red">
              {D06_DRAFT.pastDueBody(
                formatMoneyShort(pastDue.amountMinor, pastDue.currency),
                formatInZone(pastDue.since, modules.timezone, "dateYear"),
                pastDue.attempts,
              )}
            </p>
          ) : null}
        </div>
        {plan ? (
          <button
            type="button"
            onClick={onMove}
            disabled={busy}
            className="inline-flex h-8 shrink-0 items-center rounded-[8px] border border-saveful-green px-[13px] font-saveful-semibold text-[12.5px] text-saveful-green disabled:opacity-50"
          >
            {D06_DRAFT.moveToModules}
          </button>
        ) : null}
      </div>
    </DeskSection>
  );
}
