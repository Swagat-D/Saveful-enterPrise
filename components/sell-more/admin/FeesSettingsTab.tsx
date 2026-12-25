"use client";

/**
 * D09 Sell More fees & settings: every market's fees and rules, the editor of one market, the organisations with their
 * own terms, and who changed what. A change is always a new dated version; only the values that differ are sent.
 */
import { useId, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronDown, Plus, Save, X } from "lucide-react";
import { isKnownTimeZone } from "@/components/savers/admin/marketKit";
import { deskBox, deskInput, deskLabel, deskSuffix } from "@/components/savers/deskKit";
import { DashCell, DashTable, INK, LINE, MUTED, SectionLink } from "@/components/savers/dashboard/kit";
import { AdminPage, useAdminQuery, WriteError } from "@/components/sell-more/admin/adminKit";
import {
  CheckChips,
  ConfirmStep,
  focusRing,
  Loaded,
  SmButton,
  SmCheckbox,
  SmDialog,
  SmEmpty,
  SmField,
  SmInput,
  SmLink,
  SmNotice,
  SmPill,
  SmSection,
  SmTextarea,
  textLink,
  useDone,
  type SmTone,
} from "@/components/sell-more/kit";
import { TierEditor } from "@/components/sell-more/TierEditor";
import { useAction } from "@/components/sell-more/useAction";
import { useDraft } from "@/components/sell-more/useDraft";
import { useLoad } from "@/components/sell-more/useLoad";
import { parseMoneyInput } from "@/lib/savers/listingForm";
import { minorToInput, parsePercentToBps } from "@/lib/savers/modules";
import {
  adminHref,
  changedValues,
  changeText,
  firstDay,
  isReason,
  marketDay,
  organisationHref,
  parseDates,
  patchLines,
  plannedOn,
  REASON_MAX,
  valuesOn,
  type MarketValues,
} from "@/lib/sell-more/admin";
import { BUSINESS_TYPE_LABELS, sellMoreCopy } from "@/lib/sell-more/copy";
import { AU_STATES, labelOf } from "@/lib/sell-more/format";
import { commissionDraft, commissionShort, readCommission, type CommissionDraft, type TierErrors } from "@/lib/sell-more/tiers";
import { addSellMoreMarket, getSellMoreMarketHistory, listFeeOverrides, listSellMoreMarkets, saveSellMoreMarket } from "@/lib/sellMoreApi";
import type { BusinessType, FeeOverride, LocalDate, SellMoreMarket, SellMoreMarketValues, SettingsChange } from "@/lib/sellMoreTypes";
import { currencySymbol, formatLocalDate, formatMoneyShort } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

/** D09, verbatim. */
export const D09 = {
  title: "Sell More fees & settings",
  subtitle: "Fees, commission and marketplace rules by market. Only authorised admins can change them.",
  markets: "Markets",
  market: "Market",
  setup: "Setup",
  monthly: "Monthly",
  commission: "Commission",
  minOrder: "Min. order",
  status: "Status",
  addMarket: "Add market",
  onboardingFee: "Onboarding fee",
  onboardingUnit: "one-off",
  monthlyFee: "Monthly fee",
  monthlyUnit: "per selling org",
  freePeriod: "Free period",
  freeUnit: "months",
  commissionUnit: "% of goods",
  minimumOrder: "Minimum order (platform)",
  savingLimit: "Savings claims hidden above",
  savingUnit: "% off",
  appliesFrom: "Applies from",
  reason: "Reason for change (required)",
  note: "Applies to new orders and the next billing month. Enterprise overrides are set on each organisation.",
  cancel: "Cancel",
  save: "Save changes",
  overrides: "Enterprise overrides",
  organisations: "Organisations ↠",
  organisation: "Organisation",
  since: "Since",
  history: "Change history",
  audit: "Platform Audit Log ↠",
  when: "When",
  who: "Who",
  change: "Change",
  reasonShort: "Reason",
};
const T = sellMoreCopy.admin.fees;

const STATUS: Record<string, { label: string; tone: SmTone }> = {
  LIVE: { label: "Live", tone: "green" },
  DRAFT: { label: "Draft", tone: "orange" },
  PAUSED: { label: "Paused", tone: "orange" },
  NOT_SET_UP: { label: "Not set up", tone: "grey" },
};
const statusOf = (market: SellMoreMarket) => (market.current || market.scheduled.length ? market.status : "NOT_SET_UP");

export function FeesSettingsTab() {
  const query = useAdminQuery("fees-settings");
  const markets = useLoad("sell-more-markets", listSellMoreMarkets);
  const [done, setDone] = useDone(9000);
  const [adding, setAdding] = useState(false);
  const rows = markets.data ?? [];
  const selected = rows.find((market) => market.code === query.get("market")) ?? rows[0] ?? null;
  const put = (next: SellMoreMarket) =>
    markets.setData(rows.some((row) => row.code === next.code) ? rows.map((row) => (row.code === next.code ? next : row)) : [...rows, next]);
  const add = (
    <SmButton variant="secondary" icon={<Plus className="h-3.5 w-3.5" aria-hidden />} onClick={() => setAdding(true)}>
      {D09.addMarket}
    </SmButton>
  );
  return (
    <AdminPage
      section="fees-settings"
      title={D09.title}
      subtitle={D09.subtitle}
      actions={
        <SmLink variant="secondary" href={adminHref("charges")}>
          {sellMoreCopy.admin.charges.title}
        </SmLink>
      }
    >
      {done ? <SmNotice tone="success" title={done} /> : null}
      <Loaded state={markets} rows={6}>
        {(list) =>
          selected === null ? (
            <SmEmpty title={D09.markets} action={add}>
              {T.addBody}
            </SmEmpty>
          ) : (
            <>
              <div className="flex flex-col gap-2.5 lg:flex-row lg:items-stretch">
                <SmSection title={D09.markets} className="lg:flex-[.95_1_0%]">
                  <Markets rows={list} selected={selected.code} hrefOf={(code) => query.href({ market: code })} />
                  <div className="mt-2.5">{add}</div>
                </SmSection>
                <SmSection title={selected.name} className="lg:flex-[1.25_1_0%]">
                  <MarketEditor
                    key={selected.code}
                    market={selected}
                    onSaved={(next, from) => {
                      put(next);
                      setDone(T.saved(next.name, formatLocalDate(from)));
                    }}
                    reload={() => void markets.reload()}
                  />
                </SmSection>
              </div>
              <div className="flex flex-col gap-2.5 lg:flex-row lg:items-stretch">
                <Overrides />
                <History markets={list} />
              </div>
            </>
          )
        }
      </Loaded>
      {adding ? (
        <AddMarket
          taken={rows.map((row) => row.code)}
          onClose={() => setAdding(false)}
          onAdded={(market) => {
            setAdding(false);
            put(market);
            setDone(T.added(market.name));
            query.set({ market: market.code });
          }}
        />
      ) : null}
    </AdminPage>
  );
}

// ─── Markets ───────────────────────────────────────────────────────────────────────────────────────

function Markets({ rows, selected, hrefOf }: { rows: SellMoreMarket[]; selected: string; hrefOf: (code: string) => string }) {
  return (
    <DashTable
      testId="sell-more-markets"
      minWidth={430}
      columns={[
        { label: D09.market, width: "20%" },
        { label: D09.setup, width: "15%", right: true },
        { label: D09.monthly, width: "16%", right: true },
        { label: D09.commission, width: "16%", right: true },
        { label: D09.minOrder, width: "15%", right: true },
        { label: D09.status, width: "18%", right: true },
      ]}
    >
      {rows.map((market) => {
        const { current, currency } = market;
        const money = (minor: number | null | undefined) => (minor == null ? "–" : formatMoneyShort(minor, currency));
        const status = STATUS[statusOf(market)] ?? { label: labelOf({}, market.status), tone: "grey" as const };
        const open = market.code === selected;
        return (
          <tr key={market.code} className={open ? "bg-sell-more-tint/60" : "hover:bg-[#FAF9F6]"}>
            <DashCell lead>
              <Link
                href={hrefOf(market.code)}
                scroll={false}
                aria-current={open ? "true" : undefined}
                aria-label={T.edit(market.name)}
                title={market.name}
                className={cn("rounded-[4px] hover:underline", focusRing)}
              >
                {/* The design's "NZ" and "UK": the column is narrow. */}
                {market.name.includes(" ") ? (market.code === "GB" ? "UK" : market.code) : market.name}
              </Link>
              {market.scheduled.length ? <span className={cn("block truncate font-saveful text-[10.5px]", MUTED)}>{T.planned(market.scheduled.length)}</span> : null}
            </DashCell>
            <DashCell right>{money(current?.onboardingFeeMinor)}</DashCell>
            <DashCell right>{money(current?.monthlyFeeMinor)}</DashCell>
            <DashCell right>{commissionShort(current?.commission)}</DashCell>
            <DashCell right>{money(current?.minimumOrderMinor)}</DashCell>
            <DashCell right>
              <SmPill tone={status.tone}>{status.label}</SmPill>
            </DashCell>
          </tr>
        );
      })}
    </DashTable>
  );
}

// ─── Editor ────────────────────────────────────────────────────────────────────────────────────────

type Form = {
  onboardingFee: string;
  monthlyFee: string;
  freeMonths: string;
  commission: CommissionDraft;
  minimumOrder: string;
  savingLimit: string;
  answerHours: string;
  maxRounds: string;
  confirmDays: string;
  openRequests: string;
  holidays: string;
  termsVersion: string;
  termsUrl: string;
  notHuman: boolean;
  notHumanStates: string[];
  notHumanTypes: BusinessType[];
};
/** Only what was changed here is kept, so every other field follows the values in effect on the chosen date. */
type Draft = { edits: Partial<Form>; date: LocalDate; reason: string };
const EMPTY: Draft = { edits: {}, date: "", reason: "" };

const text = (value: number | null | undefined) => (value == null ? "" : String(value));
function formOf(values: SellMoreMarketValues | null): Form {
  return {
    onboardingFee: minorToInput(values?.onboardingFeeMinor),
    monthlyFee: minorToInput(values?.monthlyFeeMinor),
    freeMonths: text(values?.freeMonths),
    commission: commissionDraft(values?.commission),
    minimumOrder: minorToInput(values?.minimumOrderMinor),
    savingLimit: text(values?.savingLimitPercent),
    answerHours: text(values?.answerHours),
    maxRounds: text(values?.maxRounds),
    confirmDays: text(values?.confirmBusinessDays),
    openRequests: text(values?.openRequestLimit),
    holidays: (values?.holidays ?? []).join("\n"),
    termsVersion: values?.termsVersion ?? "",
    termsUrl: values?.termsUrl ?? "",
    notHuman: values?.notHumanEnabled ?? false,
    notHumanStates: values?.notHumanStates ?? [],
    notHumanTypes: values?.notHumanBusinessTypes ?? [],
  };
}

type Errors = Partial<Record<Exclude<keyof Form, "commission">, string>> & { commission?: TierErrors };
/** Fields under "More rules": a mistake there opens them. */
const MORE: (keyof Errors)[] = ["answerHours", "maxRounds", "confirmDays", "openRequests", "holidays", "termsVersion", "termsUrl", "notHumanStates"];
/** svforb's limits (SM1). */
const MAX_FEE = 10_000_000;
const MAX_MINIMUM = 100_000_000;

/** Reads the form. An empty field of a market without that value is left out, so the server uses its own default. */
function read(form: Form, base: SellMoreMarketValues | null): { values: MarketValues; errors: Errors } {
  const values: MarketValues = {};
  const errors: Errors = {};
  const money = (field: "onboardingFee" | "monthlyFee" | "minimumOrder", known: number | null | undefined, max: number, needed = false) => {
    if (!form[field].trim() && known == null && !needed) return undefined;
    const minor = parseMoneyInput(form[field]);
    if (minor === null || minor > max) {
      errors[field] = T.money;
      return undefined;
    }
    return minor;
  };
  const whole = (field: "freeMonths" | "savingLimit" | "answerHours" | "maxRounds" | "confirmDays" | "openRequests", min: number, max: number) => {
    const typed = form[field].trim();
    if (!typed && base === null) return undefined;
    const value = /^\d{1,5}$/.test(typed) ? Number(typed) : NaN;
    if (!(value >= min && value <= max)) {
      errors[field] = T.wholeNumber(min, max);
      return undefined;
    }
    return value;
  };
  values.onboardingFeeMinor = money("onboardingFee", base?.onboardingFeeMinor, MAX_FEE);
  values.monthlyFeeMinor = money("monthlyFee", base?.monthlyFeeMinor, MAX_FEE);
  values.minimumOrderMinor = money("minimumOrder", base?.minimumOrderMinor, MAX_MINIMUM, true);
  values.freeMonths = whole("freeMonths", 0, 24);
  values.savingLimitPercent = whole("savingLimit", 0, 100);
  values.answerHours = whole("answerHours", 1, 168);
  values.maxRounds = whole("maxRounds", 1, 10);
  values.confirmBusinessDays = whole("confirmDays", 1, 30);
  values.openRequestLimit = whole("openRequests", 1, 1000);

  if (base?.commission || form.commission.tiered || form.commission.rate.trim()) {
    const { commission, errors: wrong } = readCommission(form.commission);
    if (commission) values.commission = commission;
    else errors.commission = wrong;
  }
  const dates = parseDates(form.holidays);
  if (dates === null || dates.length > 200) errors.holidays = T.dates;
  else if (dates.length || base) values.holidays = dates;

  const version = form.termsVersion.trim();
  if (!version) errors.termsVersion = T.required;
  else values.termsVersion = version;
  const url = form.termsUrl.trim();
  if (url && !/^https:\/\/\S+$/.test(url)) errors.termsUrl = T.url;
  else if (url || base) values.termsUrl = url || null;

  if (base || form.notHuman) {
    values.notHumanEnabled = form.notHuman;
    values.notHumanStates = form.notHumanStates;
    values.notHumanBusinessTypes = form.notHumanTypes;
  }
  if (form.notHuman && !form.notHumanStates.length) errors.notHumanStates = T.stateNeeded;
  return { values, errors };
}

/** The first of next month that has no change yet: D09's note speaks of "the next billing month". */
function usualDate(market: SellMoreMarket): LocalDate {
  let day = firstDay(market);
  for (let i = 0; i < 400; i += 1) {
    if (day.endsWith("-01") && !plannedOn(market, day)) return day;
    const next = new Date(`${day}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    day = next.toISOString().slice(0, 10);
  }
  return firstDay(market);
}

function MarketEditor({
  market,
  onSaved,
  reload,
}: {
  market: SellMoreMarket;
  onSaved: (market: SellMoreMarket, from: LocalDate) => void;
  reload: () => void;
}) {
  const draft = useDraft<Draft>(`market-${market.code}`, EMPTY);
  const { edits, reason } = draft.value;
  const date = draft.value.date || usualDate(market);
  const base = valuesOn(market, date);
  const form: Form = { ...formOf(base), ...edits };
  const { currency } = market;
  const symbol = currencySymbol(currency);
  const [tried, setTried] = useState(false);
  const [more, setMore] = useState(base === null);
  const [sure, setSure] = useState(false);
  const { run, busy, error, clearError } = useAction();
  const moreId = useId();

  const { values, errors } = read(form, base);
  const patch = changedValues(base, values);
  const changed = Object.keys(patch).length > 0;
  const min = firstDay(market);
  const dateError = date < min ? T.pickDate : plannedOn(market, date) ? T.dateTaken : null;
  const shown: Errors = tried ? errors : {};
  const set = (next: Partial<Form>) => {
    clearError();
    draft.patch({ edits: { ...edits, ...next } });
  };
  const planned = base !== null && base !== market.current ? marketDay(base.effectiveFrom, market.timezone) : null;
  const commissionSame = !("commission" in patch);
  const example = base?.exampleOrder;

  const review = () => {
    setTried(true);
    clearError();
    if (MORE.some((field) => errors[field])) setMore(true);
    if (Object.keys(errors).length || dateError || !changed || !isReason(reason)) return;
    setSure(true);
  };
  const save = () => {
    const body = { ...patch, effectiveFrom: date, reason: reason.trim() };
    void run("save", { code: market.code, ...body }, () => saveSellMoreMarket(market.code, body), {
      onDone: (next) => {
        setSure(false);
        setTried(false);
        draft.clear();
        draft.reset(EMPTY);
        onSaved(next, date);
      },
      onError: (e) => {
        // Someone else may have planned a change in the meantime: the list behind the dialog shows it.
        if (e.status === 400 || e.status === 409) reload();
      },
    });
  };

  return (
    <form
      noValidate
      aria-label={T.edit(market.name)}
      onSubmit={(event) => {
        event.preventDefault();
        review();
      }}
      className="flex flex-col gap-[11px]"
    >
      {base === null ? <SmNotice title={T.notSetUp} /> : null}
      {base !== null && !market.feesActive ? <SmNotice tone="warning" title={T.feesOff} /> : null}
      {planned ? <p className={cn("font-saveful text-[11.5px] leading-[1.4]", MUTED)}>{T.includes(planned)}</p> : null}
      <div className="grid gap-2.5 sm:grid-cols-3">
        <Box label={D09.onboardingFee} prefix={symbol} suffix={D09.onboardingUnit} error={shown.onboardingFee} value={form.onboardingFee} onChange={(onboardingFee) => set({ onboardingFee })} />
        <Box label={D09.monthlyFee} prefix={symbol} suffix={D09.monthlyUnit} error={shown.monthlyFee} value={form.monthlyFee} onChange={(monthlyFee) => set({ monthlyFee })} />
        <Box label={D09.freePeriod} suffix={D09.freeUnit} error={shown.freeMonths} value={form.freeMonths} onChange={(freeMonths) => set({ freeMonths })} numeric />
        <Box
          label={D09.commission}
          suffix={D09.commissionUnit}
          disabled={form.commission.tiered}
          error={form.commission.tiered ? undefined : shown.commission?.rate}
          value={form.commission.tiered ? "" : form.commission.rate}
          placeholder={form.commission.tiered ? commissionShort({ calc: "TIERED", rateBps: null, tiers: [] }) : undefined}
          onChange={(rate) => set({ commission: { ...form.commission, rate } })}
        />
        <Box label={D09.minimumOrder} prefix={symbol} suffix={`excl. ${market.taxName}`} error={shown.minimumOrder} value={form.minimumOrder} onChange={(minimumOrder) => set({ minimumOrder })} />
        <Box label={D09.savingLimit} suffix={D09.savingUnit} error={shown.savingLimit} value={form.savingLimit} onChange={(savingLimit) => set({ savingLimit })} numeric />
      </div>
      <TierEditor
        value={form.commission}
        currency={currency}
        errors={shown.commission}
        onChange={(commission) => set({ commission })}
        example={commissionSame ? (example ? T.example(formatMoneyShort(example.goodsMinor, currency), formatMoneyShort(example.commissionMinor, currency)) : null) : T.exampleAfter}
      />

      <div className={cn("border-t pt-2.5", LINE)}>
        <button
          type="button"
          aria-expanded={more}
          aria-controls={moreId}
          onClick={() => setMore((open) => !open)}
          className={cn(textLink, "inline-flex items-center gap-1 text-[12px]")}
        >
          <ChevronDown className={cn("h-3.5 w-3.5 transition-transform motion-reduce:transition-none", more && "rotate-180")} aria-hidden />
          {more ? T.fewerRules : T.moreRules}
        </button>
        <div id={moreId} hidden={!more} className="mt-2.5">
          <div className="flex flex-col gap-[11px]">
            <div className="grid gap-2.5 sm:grid-cols-4">
              <Box label={T.answerHours} suffix={T.hours} error={shown.answerHours} value={form.answerHours} onChange={(answerHours) => set({ answerHours })} numeric />
              <Box label={T.maxRounds} suffix={T.rounds} error={shown.maxRounds} value={form.maxRounds} onChange={(maxRounds) => set({ maxRounds })} numeric />
              <Box label={T.confirmDays} suffix={T.businessDays} error={shown.confirmDays} value={form.confirmDays} onChange={(confirmDays) => set({ confirmDays })} numeric />
              <Box label={T.openRequests} suffix={T.atOnce} error={shown.openRequests} value={form.openRequests} onChange={(openRequests) => set({ openRequests })} numeric />
            </div>
            <div className="grid gap-2.5 sm:grid-cols-3">
              <Box label={T.termsVersion} hint={T.termsVersionHint} error={shown.termsVersion} value={form.termsVersion} maxLength={40} onChange={(termsVersion) => set({ termsVersion })} />
              <Box label={T.termsUrl} className="sm:col-span-2" error={shown.termsUrl} value={form.termsUrl} maxLength={500} type="url" placeholder="https://" onChange={(termsUrl) => set({ termsUrl })} />
            </div>
            <SmField label={T.holidays} hint={T.holidaysHint} error={shown.holidays}>
              {(control) => <SmTextarea {...control} rows={3} value={form.holidays} onChange={(event) => set({ holidays: event.target.value })} />}
            </SmField>
            <SmCheckbox checked={form.notHuman} onChange={(notHuman) => set({ notHuman })}>
              <span className="font-saveful-semibold text-[12.5px]">{T.notHuman}</span>
            </SmCheckbox>
            {form.notHuman ? (
              <>
                <CheckChips
                  label={T.notHumanStates}
                  options={AU_STATES.map((state) => ({ key: state as string, label: state }))}
                  value={form.notHumanStates}
                  error={shown.notHumanStates}
                  onChange={(notHumanStates) => set({ notHumanStates })}
                />
                <CheckChips
                  label={T.notHumanBuyers}
                  options={(Object.keys(BUSINESS_TYPE_LABELS) as BusinessType[]).map((key) => ({ key, label: BUSINESS_TYPE_LABELS[key] }))}
                  value={form.notHumanTypes}
                  onChange={(notHumanTypes) => set({ notHumanTypes })}
                />
              </>
            ) : null}
          </div>
        </div>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        <Box
          label={D09.appliesFrom}
          type="date"
          min={min}
          value={date}
          error={dateError && (tried || draft.value.date) ? dateError : undefined}
          onChange={(next) => {
            clearError();
            draft.patch({ date: next });
          }}
        />
        <Box
          label={D09.reason}
          maxLength={REASON_MAX}
          value={reason}
          error={tried && !isReason(reason) ? sellMoreCopy.admin.decide.reasonNeeded : undefined}
          onChange={(next) => draft.patch({ reason: next })}
        />
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <p className={cn("min-w-0 flex-1 font-saveful text-[11.5px] leading-[1.45]", MUTED)}>{D09.note}</p>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <SmButton
            variant="secondary"
            icon={<X className="h-3.5 w-3.5" aria-hidden />}
            disabled={!draft.dirty}
            onClick={() => {
              setTried(false);
              clearError();
              draft.clear();
              draft.reset(EMPTY);
            }}
          >
            {D09.cancel}
          </SmButton>
          <SmButton type="submit" icon={<Save className="h-3.5 w-3.5" aria-hidden />}>
            {D09.save}
          </SmButton>
        </div>
      </div>
      {tried && !changed && !Object.keys(errors).length ? (
        <p role="status" className="font-saveful text-[11.5px] text-[#9A4A00]">
          {T.nothing}
        </p>
      ) : null}
      {sure ? (
        <ConfirmStep
          title={T.sureTitle(market.name)}
          confirmLabel={D09.save}
          busy={busy !== null}
          onConfirm={save}
          onClose={() => {
            clearError();
            setSure(false);
          }}
        >
          <p>{T.sureFrom(formatLocalDate(date))}</p>
          <dl className={cn("mt-2 divide-y divide-[#E6E2DA] rounded-[9px] border", LINE)}>
            {patchLines(base, patch, currency).map((line) => (
              <div key={line.key} className="flex items-baseline justify-between gap-4 px-3 py-2 text-[12.5px] leading-[1.4]">
                <dt className={cn("first-letter:uppercase", MUTED)}>{line.label}</dt>
                <dd className={cn("min-w-0 break-words text-right font-saveful-semibold", INK)}>{line.from === line.to ? line.to : T.change(line.from, line.to)}</dd>
              </div>
            ))}
          </dl>
          <WriteError error={error} />
        </ConfirmStep>
      ) : null}
    </form>
  );
}

/** One field of D09: a small caps label above a 34px box with its unit. */
function Box({
  label,
  prefix,
  suffix,
  hint,
  error,
  numeric,
  className,
  value,
  onChange,
  ...input
}: {
  label: string;
  prefix?: string;
  suffix?: string;
  hint?: ReactNode;
  error?: string;
  numeric?: boolean;
  className?: string;
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "date" | "url";
  min?: string;
  maxLength?: number;
  placeholder?: string;
  disabled?: boolean;
}) {
  const id = useId();
  const noteId = `${id}-note`;
  return (
    <div className={cn("flex min-w-0 flex-col gap-[5px]", className)}>
      <label htmlFor={id} className={deskLabel}>
        {label}
      </label>
      <div className={cn(deskBox, "focus-within:border-sell-more focus-within:ring-2 focus-within:ring-sell-more/20", input.disabled && "bg-[#F7F5F0]")}>
        {prefix ? <span className="font-saveful-semibold text-[13px] text-[#1D1B20]">{prefix}</span> : null}
        <input
          {...input}
          id={id}
          inputMode={numeric ? "numeric" : prefix || suffix ? "decimal" : undefined}
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? noteId : undefined}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={deskInput}
        />
        {suffix ? <span className={deskSuffix}>{suffix}</span> : null}
      </div>
      {error ? (
        <p id={noteId} role="alert" className="font-saveful text-[11px] leading-[1.35] text-[#B3261E]">
          {error}
        </p>
      ) : hint ? (
        <p id={noteId} className={cn("font-saveful text-[11px] leading-[1.35]", MUTED)}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

// ─── Overrides and history ─────────────────────────────────────────────────────────────────────────

function Overrides() {
  const state = useLoad("sell-more-overrides", listFeeOverrides);
  const fee = (row: FeeOverride) => (row.terms ? formatMoneyShort(row.terms.monthlyFeeMinor, row.terms.currency) : "–");
  return (
    <SmSection title={D09.overrides} className="lg:flex-1" action={<SectionLink href="/admin/organisations">{D09.organisations}</SectionLink>}>
      <Loaded state={state} rows={2} inPanel>
        {(rows) =>
          rows.length === 0 ? (
            <SmEmpty title={T.noOverrides} inPanel />
          ) : (
            <DashTable
              testId="sell-more-overrides"
              minWidth={360}
              columns={[
                { label: D09.organisation, width: "34%" },
                { label: D09.monthlyFee, width: "20%", right: true },
                { label: D09.commission, width: "26%", right: true },
                { label: D09.since, width: "20%", right: true },
              ]}
            >
              {rows.map((row) => (
                <tr key={row.organisationId} title={row.reason ?? undefined} className="hover:bg-[#FAF9F6]">
                  <DashCell lead>
                    <Link href={`${organisationHref(row.organisationId)}?tab=modules`} title={row.name} className={cn("rounded-[4px] hover:underline", focusRing)}>
                      {row.name}
                    </Link>
                    {row.nextChangeAt ? (
                      <span className={cn("block truncate font-saveful text-[10.5px]", MUTED)}>{T.nextChange(marketDay(row.nextChangeAt, "Australia/Melbourne"))}</span>
                    ) : null}
                  </DashCell>
                  <DashCell right>{fee(row)}</DashCell>
                  <DashCell right>{commissionShort(row.terms?.commission)}</DashCell>
                  <DashCell right>{marketDay(row.since, "Australia/Melbourne")}</DashCell>
                </tr>
              ))}
            </DashTable>
          )
        }
      </Loaded>
    </SmSection>
  );
}

const SHOWN = 8;

function History({ markets }: { markets: SellMoreMarket[] }) {
  const [all, setAll] = useState(false);
  // A saved change adds a version, which is part of the key: the history then loads again.
  const key = markets.map((market) => `${market.code}:${market.current?.effectiveFrom ?? ""}:${market.scheduled.map((v) => v.effectiveFrom).join("+")}`).join("|");
  const state = useLoad(
    `sell-more-history|${key}`,
    async () => {
      const lists = await Promise.all(
        markets.map(async (market) => (await getSellMoreMarketHistory(market.code)).map((row) => ({ market, row }))),
      );
      return lists.flat().sort((a, b) => b.row.changedAt.localeCompare(a.row.changedAt));
    },
    { keepPrevious: true },
  );
  return (
    <SmSection title={D09.history} className="lg:flex-[1.3_1_0%]" action={<SectionLink href="/admin/audit">{D09.audit}</SectionLink>}>
      <Loaded state={state} rows={2} inPanel>
        {(rows) =>
          rows.length === 0 ? (
            <SmEmpty title={T.noHistory} inPanel />
          ) : (
            <>
              <DashTable
                testId="sell-more-history"
                minWidth={460}
                columns={[
                  { label: D09.when, width: "16%" },
                  { label: D09.who, width: "16%" },
                  { label: D09.change, width: "40%" },
                  { label: D09.reasonShort, width: "28%" },
                ]}
              >
                {(all ? rows : rows.slice(0, SHOWN)).map(({ market, row }) => (
                  <HistoryRow key={`${market.code}-${row.effectiveFrom}-${row.changedAt}`} market={market} row={row} />
                ))}
              </DashTable>
              {rows.length > SHOWN ? (
                <button type="button" aria-expanded={all} onClick={() => setAll((open) => !open)} className={cn(textLink, "mt-2 text-[12px]")}>
                  {all ? T.lessHistory : T.allHistory}
                </button>
              ) : null}
            </>
          )
        }
      </Loaded>
    </SmSection>
  );
}

function HistoryRow({ market, row }: { market: SellMoreMarket; row: SettingsChange }) {
  const change = changeText(row, market);
  return (
    <tr title={`${D09.appliesFrom} ${marketDay(row.effectiveFrom, market.timezone)}`} className="align-top hover:bg-[#FAF9F6]">
      <DashCell>{marketDay(row.changedAt, market.timezone)}</DashCell>
      <DashCell>{row.changedBy?.name ?? "–"}</DashCell>
      <DashCell className="whitespace-normal break-words">{change}</DashCell>
      <DashCell className="whitespace-normal break-words">{row.reason ?? "–"}</DashCell>
    </tr>
  );
}

// ─── Add a market ──────────────────────────────────────────────────────────────────────────────────

function AddMarket({ taken, onAdded, onClose }: { taken: string[]; onAdded: (market: SellMoreMarket) => void; onClose: () => void }) {
  const draft = useDraft("market-new", { code: "", name: "", currency: "", taxName: "", taxRate: "", timezone: "", reason: "" });
  const form = draft.value;
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useAction();
  const code = form.code.trim().toUpperCase();
  const currency = form.currency.trim().toUpperCase();
  const name = form.name.trim();
  const taxName = form.taxName.trim();
  const taxRateBps = parsePercentToBps(form.taxRate);
  const timezone = form.timezone.trim();
  const errors = {
    code: !/^[A-Z]{2}$/.test(code) ? T.codeInvalid : taken.includes(code) ? T.codeTaken : null,
    name: name.length < 2 || name.length > 60 ? T.nameInvalid : null,
    currency: /^[A-Z]{3}$/.test(currency) ? null : T.currencyInvalid,
    taxName: taxName.length < 2 || taxName.length > 10 ? T.taxNameInvalid : null,
    taxRate: taxRateBps === null ? T.percent : null,
    timezone: isKnownTimeZone(timezone) ? null : T.timezoneInvalid,
    reason: isReason(form.reason) ? null : sellMoreCopy.admin.decide.reasonNeeded,
  };
  const need = (field: keyof typeof errors) => (tried ? errors[field] : null);
  const submit = () => {
    setTried(true);
    if (taxRateBps === null || Object.values(errors).some(Boolean)) return;
    const body = { code, name, currency, taxName, taxRateBps, timezone, reason: form.reason.trim() };
    void run("add-market", body, () => addSellMoreMarket(body), {
      onDone: (market) => {
        draft.clear();
        onAdded(market);
      },
    });
  };
  const field = (key: keyof typeof form, label: string, hint: string | undefined, maxLength: number, className?: string) => (
    <SmField label={label} required hint={hint} error={need(key)} className={className}>
      {(control) => <SmInput {...control} autoComplete="off" maxLength={maxLength} value={form[key]} onChange={(event) => draft.patch({ [key]: event.target.value })} />}
    </SmField>
  );
  return (
    <SmDialog
      title={T.addTitle}
      busy={busy !== null}
      wide
      onClose={onClose}
      footer={
        <>
          <SmButton variant="secondary" disabled={busy !== null} onClick={onClose}>
            {sellMoreCopy.cancel}
          </SmButton>
          <SmButton busy={busy !== null} onClick={submit}>
            {D09.addMarket}
          </SmButton>
        </>
      }
    >
      <p className={cn("font-saveful text-[13px] leading-[1.5]", MUTED)}>{T.addBody}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {field("code", T.code, T.codeHint, 2)}
        {field("name", T.name, undefined, 60)}
        {field("currency", T.currency, T.currencyHint, 3)}
        {field("timezone", T.timezone, T.timezoneHint, 64)}
        {field("taxName", T.taxName, T.taxNameHint, 10)}
        {field("taxRate", T.taxRate, "%", 6)}
      </div>
      {field("reason", sellMoreCopy.admin.decide.reason, sellMoreCopy.admin.decide.reasonHint, REASON_MAX)}
      <WriteError error={error} />
    </SmDialog>
  );
}
