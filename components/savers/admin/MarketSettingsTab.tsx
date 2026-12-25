"use client";

/**
 * PF4 Market settings (no design: the D05 editor layout). One form per SPEC §3 group: Timers, Limits, Flags,
 * Allergens, Date rules, Fee estimate. Each sends only its changed settings with `effectiveFrom` + `reason` to the
 * D05 endpoint (`POST /admin/savers/markets/:code/settings`, CONTRACT §E PB2).
 */
import type { ReactNode } from "react";
import { useId, useState } from "react";
import { Plus, X as XIcon } from "lucide-react";
import { DeskSection } from "@/components/savers/deskKit";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, SaversError, SaversLoading, SaversNotice, inputClass, useFlash } from "@/components/savers/ui";
import { MarketFilters, MarketSelect } from "@/components/savers/admin/frame";
import { ADMIN_COMMERCIAL, ADMIN_MARKET_SETTINGS as C, D05 } from "@/components/savers/admin/copy";
import { changedSettings, isConfigured, minEffectiveDate, useMarkets, type ConfiguredMarket } from "@/components/savers/admin/marketKit";
import {
  REASON_MAX,
  adminDate,
  adminErrorMessage,
  bpsToPercentText,
  isReasonValid,
  minorToAmountText,
  parsePercentToBps,
  parseWhole,
} from "@/components/savers/admin/shared";
import { parseMoneyInput } from "@/lib/savers/listingForm";
import { getMarket, saveMarketSettings } from "@/lib/saversApi";
import { formatLocalDate } from "@/lib/saversFormat";
import type { AdminMarket, MarketSettings, TaxonomyOption } from "@/lib/saversTypes";
import { cn } from "@/lib/utils";

/** The height of the filter bar's fields, so the forms stay short. */
const fieldClass = cn(inputClass, "h-9 text-[13px]");

type Saved = (market: AdminMarket | null, message: string) => void;

export function MarketSettingsTab() {
  const { entries, error, reload, replaceMarket } = useMarkets();
  const [picked, setPicked] = useState<string | null>(null);
  const [saves, setSaves] = useState(0);
  const [flash, setFlash] = useFlash();

  if (error) return <SaversError message={adminErrorMessage(error)} onRetry={reload} />;
  if (!entries) return <SaversLoading rows={4} />;
  // Markets without a settings version yet (current: null) have nothing to edit here.
  const available = entries.filter((entry) => isConfigured(entry.market));
  const selected =
    available.find((entry) => entry.row.code === picked) ??
    available.find((entry) => entry.row.status === "LIVE") ??
    available[0];
  const market = selected && isConfigured(selected.market) ? selected.market : null;

  const onSaved: Saved = (fresh, message) => {
    if (fresh) replaceMarket(fresh);
    setSaves((n) => n + 1);
    setFlash(message);
  };

  return (
    <div className="space-y-3">
      {flash ? <SaversNotice tone="success" title={flash} /> : null}
      <MarketFilters end={market ? C.inEffect(adminDate(market.current.effectiveFrom, market.timezone)) : null}>
        <MarketSelect
          label={C.market}
          value={market?.code ?? ""}
          onChange={setPicked}
          options={available.map((entry) => ({ id: entry.row.code, name: entry.row.name }))}
        />
      </MarketFilters>
      {market ? (
        <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-6" key={`${market.code}-${market.current.versionId}-${saves}`}>
          <TimersForm market={market} onSaved={onSaved} />
          <LimitsForm market={market} onSaved={onSaved} />
          <FlagsForm market={market} onSaved={onSaved} />
          <FeeForm market={market} onSaved={onSaved} />
          <DateRulesForm market={market} onSaved={onSaved} />
          <AllergensForm market={market} onSaved={onSaved} />
        </div>
      ) : null}
    </div>
  );
}

// ─── Group card: applies from + reason + save ─────────────────────────────────────────────────────

function GroupCard({
  title,
  market,
  patch,
  onSaved,
  children,
  className,
}: {
  title: string;
  /** How wide the card is in the page's grid. */
  className: string;
  market: AdminMarket;
  /** Changed settings, or null while a field is invalid. */
  patch: Partial<MarketSettings> | null;
  onSaved: Saved;
  children: ReactNode;
}) {
  const id = useId();
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const minDate = minEffectiveDate(market.timezone);
  const dirty = patch !== null && Object.keys(patch).length > 0;
  const dateOk = Boolean(effectiveFrom) && effectiveFrom >= minDate;
  const ready = dirty && dateOk && isReasonValid(reason) && !busy;

  const save = async () => {
    if (!ready || !patch) return;
    setBusy(true);
    setError(null);
    try {
      await saveMarketSettings(market.code, { ...patch, effectiveFrom, reason: reason.trim() });
      const fresh = await getMarket(market.code).catch(() => null);
      onSaved(fresh, C.saved(title, formatLocalDate(effectiveFrom)));
    } catch (err) {
      setError(adminErrorMessage(err));
      setBusy(false);
    }
  };

  return (
    <section aria-label={title} className={cn("min-w-0", className)}>
      <DeskSection title={title} className="flex h-full flex-col">
        <form
          className="@container flex flex-1 flex-col gap-3 p-3.5 [&_label]:text-[12.5px]"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <div className="grid items-start gap-3 @md:grid-cols-2">{children}</div>
          <div className="mt-auto grid items-end gap-3 border-t border-[#E6E2DA] pt-3 @xs:grid-cols-2">
            <Field
              label={D05.appliesFrom}
              htmlFor={`${id}-from`}
              error={effectiveFrom && !dateOk ? ADMIN_COMMERCIAL.pickDate : null}
            >
              <input
                id={`${id}-from`}
                type="date"
                min={minDate}
                className={fieldClass}
                value={effectiveFrom}
                onChange={(event) => setEffectiveFrom(event.target.value)}
              />
            </Field>
            <Field label={D05.reason} htmlFor={`${id}-reason`}>
              <input
                id={`${id}-reason`}
                className={fieldClass}
                maxLength={REASON_MAX}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </Field>
          </div>
          {error ? (
            <p role="alert" className="font-saveful text-sm text-savers-red">
              {error}
            </p>
          ) : null}
          <div className="flex items-center gap-2">
            <span className="flex-1 font-saveful text-xs text-[#77727A]">{D05.appliesNote}</span>
            <Button type="submit" size="sm" disabled={!ready}>
              {D05.save}
            </Button>
          </div>
        </form>
      </DeskSection>
    </section>
  );
}

function TextField({
  label,
  hint,
  suffix,
  value,
  onChange,
  error,
  type = "text",
}: {
  label: string;
  hint?: string;
  suffix?: string;
  value: string;
  onChange: (next: string) => void;
  error?: string | null;
  type?: "text" | "time";
}) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id} hint={hint} error={error}>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type={type}
          inputMode={type === "text" ? "decimal" : undefined}
          className={fieldClass}
          value={value}
          aria-invalid={Boolean(error)}
          onChange={(event) => onChange(event.target.value)}
        />
        {suffix ? <span className="shrink-0 font-saveful text-xs text-[#77727A]">{suffix}</span> : null}
      </div>
    </Field>
  );
}

// ─── Groups ────────────────────────────────────────────────────────────────────────────────────────

function wholeOrError(text: string) {
  const value = parseWhole(text);
  return { value, error: value === null ? C.invalidWhole : null };
}

/** Empty → null (not enforced); otherwise parsed, or an error. */
function optional<T>(text: string, parse: (t: string) => T | null, message: string) {
  if (!text.trim()) return { value: null, error: null, ok: true };
  const value = parse(text);
  return { value, error: value === null ? message : null, ok: value !== null };
}

function TimersForm({ market, onSaved }: { market: ConfiguredMarket; onSaved: Saved }) {
  const c = market.current;
  const [cutoff, setCutoff] = useState(String(c.cancellationCutoffMinutes));
  const [grace, setGrace] = useState(String(c.noShowGraceMinutes));
  const [ttl, setTtl] = useState(String(c.reservationTtlSeconds));
  const [issueWindow, setIssueWindow] = useState(String(c.issueReportWindowHours));
  const f = { cutoff: wholeOrError(cutoff), grace: wholeOrError(grace), ttl: wholeOrError(ttl), window: wholeOrError(issueWindow) };
  const valid = Object.values(f).every((x) => x.value !== null);
  const patch = valid
    ? changedSettings(c, {
        cancellationCutoffMinutes: f.cutoff.value!,
        noShowGraceMinutes: f.grace.value!,
        reservationTtlSeconds: f.ttl.value!,
        issueReportWindowHours: f.window.value!,
      })
    : null;
  return (
    <GroupCard title={C.groups.timers} className="xl:col-span-3" market={market} patch={patch} onSaved={onSaved}>
      <TextField label={C.cancellationCutoffMinutes} hint={C.cancellationCutoffHint} suffix={C.minutes} value={cutoff} onChange={setCutoff} error={f.cutoff.error} />
      <TextField label={C.noShowGraceMinutes} hint={C.noShowGraceHint} suffix={C.minutes} value={grace} onChange={setGrace} error={f.grace.error} />
      <TextField label={C.reservationTtlSeconds} hint={C.reservationTtlHint} suffix={C.seconds} value={ttl} onChange={setTtl} error={f.ttl.error} />
      <TextField label={C.issueReportWindowHours} hint={C.issueReportWindowHint} suffix={C.hours} value={issueWindow} onChange={setIssueWindow} error={f.window.error} />
    </GroupCard>
  );
}

function LimitsForm({ market, onSaved }: { market: ConfiguredMarket; onSaved: Saved }) {
  const c = market.current;
  const [enabled, setEnabled] = useState(c.purchaseLimitsEnabled);
  const [max, setMax] = useState(c.defaultMaxPerCustomer === null ? "" : String(c.defaultMaxPerCustomer));
  const [minBag, setMinBag] = useState(bpsToPercentText(c.minBagDiscountBps));
  const [minItem, setMinItem] = useState(bpsToPercentText(c.minItemDiscountBps));
  const [minOrder, setMinOrder] = useState(minorToAmountText(c.minOrderTotalMinor));
  const f = {
    max: optional(max, parseWhole, C.invalidWhole),
    minBag: optional(minBag, parsePercentToBps, ADMIN_COMMERCIAL.invalidPercent),
    minItem: optional(minItem, parsePercentToBps, ADMIN_COMMERCIAL.invalidPercent),
    minOrder: optional(minOrder, (t) => {
      const v = parseMoneyInput(t);
      return v !== null && v > 0 ? v : null;
    }, C.invalidMoney),
  };
  const valid = Object.values(f).every((x) => x.ok);
  const patch = valid
    ? changedSettings(c, {
        purchaseLimitsEnabled: enabled,
        defaultMaxPerCustomer: f.max.value,
        minBagDiscountBps: f.minBag.value,
        minItemDiscountBps: f.minItem.value,
        minOrderTotalMinor: f.minOrder.value,
      })
    : null;
  return (
    <GroupCard title={C.groups.limits} className="xl:col-span-3" market={market} patch={patch} onSaved={onSaved}>
      <div className="@md:col-span-2">
        <Checkbox checked={enabled} onChange={setEnabled} label={C.purchaseLimitsEnabled} />
      </div>
      <TextField label={C.defaultMaxPerCustomer} hint={C.emptyMeansOff} value={max} onChange={setMax} error={f.max.error} />
      <TextField label={C.minBagDiscount} hint={C.emptyMeansOff} suffix={C.percentSuffix} value={minBag} onChange={setMinBag} error={f.minBag.error} />
      <TextField label={C.minItemDiscount} hint={C.emptyMeansOff} suffix={C.percentSuffix} value={minItem} onChange={setMinItem} error={f.minItem.error} />
      <TextField label={C.minOrderTotal} hint={C.emptyMeansOff} suffix={market.currency} value={minOrder} onChange={setMinOrder} error={f.minOrder.error} />
    </GroupCard>
  );
}

function FlagsForm({ market, onSaved }: { market: ConfiguredMarket; onSaved: Saved }) {
  const c = market.current;
  const [noShow, setNoShow] = useState(String(c.noShowFlagThreshold));
  const [issue, setIssue] = useState(String(c.issueFlagThreshold));
  const [days, setDays] = useState(String(c.flagWindowDays));
  const f = { noShow: wholeOrError(noShow), issue: wholeOrError(issue), days: wholeOrError(days) };
  const valid = Object.values(f).every((x) => x.value !== null);
  const patch = valid
    ? changedSettings(c, {
        noShowFlagThreshold: f.noShow.value!,
        issueFlagThreshold: f.issue.value!,
        flagWindowDays: f.days.value!,
      })
    : null;
  return (
    <GroupCard title={C.groups.flags} className="xl:col-span-2" market={market} patch={patch} onSaved={onSaved}>
      <TextField label={C.noShowFlagThreshold} value={noShow} onChange={setNoShow} error={f.noShow.error} />
      <TextField label={C.issueFlagThreshold} value={issue} onChange={setIssue} error={f.issue.error} />
      <TextField label={C.flagWindowDays} hint={C.flagWindowHint} suffix={C.days} value={days} onChange={setDays} error={f.days.error} />
    </GroupCard>
  );
}

function FeeForm({ market, onSaved }: { market: ConfiguredMarket; onSaved: Saved }) {
  const c = market.current;
  const [bps, setBps] = useState(bpsToPercentText(c.estimatedFeeBps));
  const [fixed, setFixed] = useState(minorToAmountText(c.estimatedFeeFixedMinor));
  const feeBps = parsePercentToBps(bps);
  const fixedMinor = parseMoneyInput(fixed);
  const patch =
    feeBps !== null && fixedMinor !== null
      ? changedSettings(c, { estimatedFeeBps: feeBps, estimatedFeeFixedMinor: fixedMinor })
      : null;
  return (
    <GroupCard title={C.groups.fee} className="xl:col-span-2" market={market} patch={patch} onSaved={onSaved}>
      <p className="font-saveful text-xs text-[#77727A] @md:col-span-2">{C.feeHint}</p>
      <TextField
        label={C.estimatedFeePercent}
        suffix={C.percentSuffix}
        value={bps}
        onChange={setBps}
        error={feeBps === null ? ADMIN_COMMERCIAL.invalidPercent : null}
      />
      <TextField
        label={C.estimatedFeeFixed}
        suffix={market.currency}
        value={fixed}
        onChange={setFixed}
        error={fixedMinor === null ? C.invalidMoney : null}
      />
    </GroupCard>
  );
}

function DateRulesForm({ market, onSaved }: { market: ConfiguredMarket; onSaved: Saved }) {
  const c = market.current;
  const initial = typeof c.dateRules.noTimeUseByMeans === "string" ? c.dateRules.noTimeUseByMeans : "";
  const [time, setTime] = useState(initial);
  const ok = /^\d{2}:\d{2}$/.test(time);
  const patch = ok ? changedSettings(c, { dateRules: { ...c.dateRules, noTimeUseByMeans: time } }) : null;
  return (
    <GroupCard title={C.groups.dateRules} className="lg:col-span-2" market={market} patch={patch} onSaved={onSaved}>
      <TextField label={C.noTimeUseByMeans} hint={C.noTimeUseByHint} type="time" value={time} onChange={setTime} />
    </GroupCard>
  );
}

function AllergensForm({ market, onSaved }: { market: ConfiguredMarket; onSaved: Saved }) {
  const c = market.current;
  const [rows, setRows] = useState<TaxonomyOption[]>(() => c.allergenLabels.map((a) => ({ ...a })));
  const cleaned = rows.map((r) => ({ key: r.key.trim(), label: r.label.trim() }));
  const keys = new Set(cleaned.map((r) => r.key));
  const ok = cleaned.length > 0 && cleaned.every((r) => r.key && r.label) && keys.size === cleaned.length;
  const patch = ok ? changedSettings(c, { allergenLabels: cleaned }) : null;
  const update = (index: number, change: Partial<TaxonomyOption>) =>
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...change } : row)));
  return (
    <GroupCard title={C.groups.allergens} className="lg:col-span-2 xl:col-span-6" market={market} patch={patch} onSaved={onSaved}>
      <ul className="grid gap-x-5 gap-y-2 @md:col-span-2 @2xl:grid-cols-2 @5xl:grid-cols-3">
        {rows.map((row, index) => (
          <li key={index} className="grid grid-cols-[1fr_1.4fr_auto] items-center gap-2">
            <input
              aria-label={`${C.allergenKey} ${index + 1}`}
              className={fieldClass}
              value={row.key}
              onChange={(event) => update(index, { key: event.target.value })}
            />
            <input
              aria-label={`${C.allergenLabel} ${index + 1}`}
              className={fieldClass}
              value={row.label}
              onChange={(event) => update(index, { label: event.target.value })}
            />
            <button
              type="button"
              aria-label={C.removeAllergen(row.label)}
              onClick={() => setRows((prev) => prev.filter((_, i) => i !== index))}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[#77727A] hover:bg-[#F7F6F2]"
            >
              <XIcon className="h-4 w-4" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      {!ok ? <p className="font-saveful text-xs text-savers-red @md:col-span-2">{C.allergenInvalid}</p> : null}
      <div>
        <Button type="button" variant="secondary" size="sm" onClick={() => setRows((prev) => [...prev, { key: "", label: "" }])}>
          <Plus className="mr-1 h-3.5 w-3.5" aria-hidden />
          {C.addAllergen}
        </Button>
      </div>
    </GroupCard>
  );
}
