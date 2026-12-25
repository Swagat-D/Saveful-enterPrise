"use client";

/**
 * PF4 Commercial settings (D05): markets table, market editor (commission %, donation toggle, donated share,
 * recipient, applies from, reason), the $10 example line from the API `preview`, and change history linking to the
 * Platform Audit Log. Text is verbatim from D05; amounts are API values (no money maths here).
 * SG1: "Add market" makes a draft market. It has no settings yet, so its first save sends every setting: the ones
 * edited here, and the rest copied from a market that has them (listed, so the admin sees what is saved).
 */
import { useCallback, useId, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  DeskButton,
  DeskPill,
  DeskSection,
  DeskTable,
  deskBox,
  deskInput,
  deskLabel,
  deskSectionLink,
  deskSuffix,
  deskTd,
} from "@/components/savers/deskKit";
import { Field, SaversError, SaversLoading, SaversNotice, inputClass, useFlash, useLoadEffect } from "@/components/savers/ui";
import { ADMIN_COMMERCIAL as X, D05 } from "@/components/savers/admin/copy";
import {
  allSettings,
  changedSettings,
  copiedSettings,
  describeChanges,
  isConfigured,
  isKnownTimeZone,
  minEffectiveDate,
  settingsInEffectOn,
  statusLabel,
  useMarkets,
  type ConfiguredMarket,
  type MarketEntry,
} from "@/components/savers/admin/marketKit";
import {
  EmptyRow,
  REASON_MAX,
  ReasonDialog,
  adminDate,
  adminErrorMessage,
  bpsToPercentText,
  isReasonValid,
  parsePercentToBps,
} from "@/components/savers/admin/shared";
import { getSaversError } from "@/lib/savers/errors";
import { addSaversMarket, getMarket, getMarketHistory, saveMarketSettings } from "@/lib/saversApi";
import { formatLocalDate, formatMoney, localDateInZone, percent } from "@/lib/saversFormat";
import type { AdminMarket, MarketHistoryRow, MarketPreview, MarketSettings, MarketSettingVersion } from "@/lib/saversTypes";
import { cn } from "@/lib/utils";

/** D05 "A $10.00 Saver Bag at these rates" + example line, from the API preview. */
export function ExampleLine({ preview, currency }: { preview: MarketPreview; currency: string }) {
  const m = (minor: number) => formatMoney(minor, currency);
  return (
    <div className="flex flex-col gap-[3px] rounded-[9px] bg-savers-blue-tint px-3 py-2.5" data-testid="d05-example">
      <p className="font-saveful-bold text-[12.5px] leading-[1.3] text-savers-blue">
        {D05.exampleTitle(m(preview.grossMinor))}
      </p>
      <p className="font-saveful text-[11.5px] leading-[1.3] text-[#1D1B20]">
        {D05.exampleLine(
          m(preview.estimatedFeeMinor),
          m(preview.businessMinor),
          m(preview.savefulMinor),
          preview.donationMinor > 0 ? m(preview.donationMinor) : null,
        )}
      </p>
    </div>
  );
}

export function CommercialSettingsTab() {
  const { entries, error, reload, replaceMarket, insertMarket } = useMarkets();
  const [picked, setPicked] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  /** Kept while the page is open, so closing the dialog loses nothing. */
  const [newMarket, setNewMarket] = useState<NewMarket>(EMPTY_MARKET);
  const [saves, setSaves] = useState(0);
  const [flash, setFlash] = useFlash();

  if (error) return <SaversError message={adminErrorMessage(error)} onRetry={reload} />;
  if (!entries) return <SaversLoading rows={4} />;

  const configured = entries.flatMap(({ market }) => (isConfigured(market) ? [market] : []));
  // A market without settings can be edited once there is something to copy its first settings from.
  const canEdit = (market: AdminMarket | null): market is AdminMarket =>
    market !== null && (isConfigured(market) || market.scheduled.length > 0 || configured.length > 0);
  const selected =
    entries.find((entry) => entry.row.code === picked && canEdit(entry.market)) ??
    entries.find((entry) => isConfigured(entry.market) && entry.row.status === "LIVE") ??
    entries.find((entry) => isConfigured(entry.market)) ??
    null;
  const selectedMarket = selected && canEdit(selected.market) ? selected.market : null;

  return (
    <div className="space-y-3">
      {flash ? <SaversNotice tone="success" title={flash} /> : null}
      <div className="grid gap-2.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <DeskSection title={D05.markets}>
          <div className="px-3.5 py-3">
            <DeskTable
              label={D05.markets}
              head={[
                { label: D05.colMarket, width: "27%" },
                { label: D05.colCurrency, width: "15%", align: "right" },
                { label: D05.colCommission, width: "17%", align: "right" },
                { label: D05.colDonatedShare, width: "20%", align: "right" },
                { label: D05.colStatus, width: "21%", align: "right" },
              ]}
            >
              {entries.length === 0 ? (
                <EmptyRow span={5}>–</EmptyRow>
              ) : (
                entries.map(({ row, market }) => {
                  const status = statusLabel(row.status);
                  const active = selected?.row.code === row.code;
                  return (
                    <tr key={row.code} className={cn(active && "bg-[#F7F5F0]")}>
                      <td className={cn(deskTd(), "break-words font-saveful-semibold text-saveful-green")}>
                        {canEdit(market) ? (
                          <button
                            type="button"
                            onClick={() => setPicked(row.code)}
                            aria-pressed={active}
                            aria-label={X.editMarket(row.name)}
                            className="text-left hover:underline"
                          >
                            {row.name}
                          </button>
                        ) : (
                          row.name
                        )}
                      </td>
                      <td className={deskTd("right")}>{row.currency}</td>
                      <td className={deskTd("right")}>
                        {market?.current ? percent(market.current.commissionBps / 100) : D05.none}
                      </td>
                      <td className={deskTd("right")}>
                        {market?.current?.donationEnabled ? percent(market.current.donationShareBps / 100) : D05.none}
                      </td>
                      <td className={deskTd("right")}>
                        <DeskPill tone={status.tone}>{status.text}</DeskPill>
                        {row.scheduledChanges > 0 ? (
                          <span className="mt-1 block text-[10.5px] text-[#77727A]">{X.scheduled(row.scheduledChanges)}</span>
                        ) : null}
                      </td>
                    </tr>
                  );
                })
              )}
            </DeskTable>
            <DeskButton variant="secondary" icon="plus" className="mt-2.5" onClick={() => setAdding(true)}>
              {D05.addMarket}
            </DeskButton>
          </div>
        </DeskSection>
        {selectedMarket ? (
          <MarketEditor
            key={`${selectedMarket.code}-${selectedMarket.current?.versionId ?? "new"}`}
            market={selectedMarket}
            sources={configured}
            onSaved={(market, message) => {
              replaceMarket(market);
              setSaves((n) => n + 1);
              setFlash(message);
            }}
          />
        ) : null}
      </div>
      <ChangeHistory key={saves} entries={entries} />
      {adding ? (
        <AddMarketDialog
          draft={newMarket}
          onChange={(patch) => setNewMarket((current) => ({ ...current, ...patch }))}
          taken={entries.map((entry) => entry.row.code)}
          onRefused={reload}
          onAdded={(market) => {
            insertMarket(market);
            setPicked(market.code);
            setNewMarket(EMPTY_MARKET);
            setAdding(false);
            setFlash(X.added(market.name));
          }}
          onClose={() => setAdding(false)}
        />
      ) : null}
    </div>
  );
}

type NewMarket = { code: string; name: string; currency: string; timezone: string; taxName: string; taxRate: string; reason: string };
const EMPTY_MARKET: NewMarket = { code: "", name: "", currency: "", timezone: "", taxName: "", taxRate: "", reason: "" };

/** `POST /admin/savers/markets` (SG1). A field's own message shows once something is typed in it. */
function AddMarketDialog({
  draft,
  onChange,
  taken,
  onRefused,
  onAdded,
  onClose,
}: {
  draft: NewMarket;
  onChange: (patch: Partial<NewMarket>) => void;
  taken: string[];
  /** The server said no: the list may be out of date. */
  onRefused: () => void;
  onAdded: (market: AdminMarket) => void;
  onClose: () => void;
}) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const code = draft.code.trim().toUpperCase();
  const name = draft.name.trim();
  const currency = draft.currency.trim().toUpperCase();
  const timezone = draft.timezone.trim();
  const taxName = draft.taxName.trim();
  const taxRateBps = parsePercentToBps(draft.taxRate);
  const errors = {
    code: !/^[A-Z]{2}$/.test(code) ? X.codeInvalid : taken.includes(code) ? X.codeTaken : null,
    name: name.length < 2 || name.length > 60 ? X.nameInvalid : null,
    currency: /^[A-Z]{3}$/.test(currency) ? null : X.currencyInvalid,
    timezone: isKnownTimeZone(timezone) ? null : X.timezoneInvalid,
    taxName: taxName.length < 2 || taxName.length > 10 ? X.taxNameInvalid : null,
    taxRate: taxRateBps === null ? X.invalidPercent : null,
  };
  const valid = Object.values(errors).every((message) => message === null);

  const add = async () => {
    if (!valid || taxRateBps === null || busy) return;
    setBusy(true);
    setError(null);
    try {
      onAdded(await addSaversMarket({ code, name, currency, taxName, taxRateBps, timezone, reason: draft.reason.trim() }));
    } catch (err) {
      const e = getSaversError(err);
      if (e.kind === "unavailable" || e.status === 405) setError(X.addUnavailable);
      else if (e.status === 400 && !e.code) {
        setError(X.addRefused);
        onRefused();
      } else setError(adminErrorMessage(err));
      setBusy(false);
    }
  };

  const field = (key: keyof typeof errors, label: string, hint: string | undefined, maxLength: number) => {
    const message = draft[key].trim() ? errors[key] : null;
    return (
      <Field label={label} required htmlFor={`${id}-${key}`} hint={hint} error={message}>
        <input
          id={`${id}-${key}`}
          className={inputClass}
          autoComplete="off"
          inputMode={key === "taxRate" ? "decimal" : undefined}
          maxLength={maxLength}
          value={draft[key]}
          aria-invalid={message !== null}
          onChange={(event) => onChange({ [key]: event.target.value } as Partial<NewMarket>)}
        />
      </Field>
    );
  };

  return (
    <ReasonDialog
      title={X.addTitle}
      body={X.addBody}
      submitLabel={D05.addMarket}
      reason={draft.reason}
      onReason={(reason) => onChange({ reason })}
      canSubmit={valid}
      busy={busy}
      error={error}
      onSubmit={() => void add()}
      onClose={onClose}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {field("code", X.code, X.codeHint, 2)}
        {field("name", X.name, undefined, 60)}
        {field("currency", X.currency, X.currencyHint, 3)}
        {field("timezone", X.timezone, X.timezoneHint, 64)}
        {field("taxName", X.taxName, X.taxNameHint, 10)}
        {field("taxRate", X.taxRate, undefined, 6)}
      </div>
    </ReasonDialog>
  );
}

function EditorField({ label, error, note, children }: { label: string; error?: string | null; note?: string | null; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-[5px]">
      <span className={deskLabel}>{label}</span>
      <span className={deskBox}>{children}</span>
      {error ? <span className="font-saveful text-[11px] text-savers-red">{error}</span> : null}
      {note && !error ? <span className="font-saveful text-[11px] text-[#77727A]">{note}</span> : null}
    </label>
  );
}

/** What the admin typed. Fields left alone follow the settings in effect on the chosen date. */
type Edits = { donationEnabled?: boolean; commission?: string; share?: string; recipient?: string };
type ExampleRates = Pick<MarketSettings, "commissionBps" | "donationEnabled" | "donationShareBps">;

function MarketEditor({
  market,
  sources,
  onSaved,
}: {
  market: AdminMarket;
  /** Markets whose settings a new market can start from. */
  sources: ConfiguredMarket[];
  onSaved: (market: AdminMarket, message: string) => void;
}) {
  const [edits, setEdits] = useState<Edits>({});
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [reason, setReason] = useState("");
  const [sourceCode, setSourceCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The preview returned by the last save, with the rates it was worked out for. */
  const [saved, setSaved] = useState<{ preview: MarketPreview; rates: ExampleRates } | null>(null);

  const inEffect = settingsInEffectOn(market, effectiveFrom);
  const planned: MarketSettingVersion | undefined = market.scheduled[0];
  const source =
    sources.find((item) => item.code === sourceCode) ?? sources.find((item) => item.status === "LIVE") ?? sources[0];
  // The first settings of a market start from its own planned ones, else from another market's.
  const base = inEffect ?? planned ?? source?.current;
  // The caller opens the editor only when there is something to start from.
  if (!base) return null;
  const first = inEffect === null;
  const donationEnabled = edits.donationEnabled ?? base.donationEnabled;
  const commission = edits.commission ?? bpsToPercentText(base.commissionBps);
  const share = edits.share ?? bpsToPercentText(base.donationShareBps);
  const recipient = edits.recipient ?? base.donationRecipientName ?? "";
  const edit = (patch: Edits) => setEdits((current) => ({ ...current, ...patch }));

  const minDate = minEffectiveDate(market.timezone);
  const commissionBps = parsePercentToBps(commission);
  const shareBps = parsePercentToBps(share);
  const recipientName = recipient.trim() || null;
  const recipientMissing = donationEnabled && !recipientName;
  const valid = commissionBps !== null && shareBps !== null && !recipientMissing;
  const typed = valid
    ? { commissionBps, donationEnabled, donationShareBps: shareBps, donationRecipientName: recipientName }
    : null;
  const patch: Partial<MarketSettings> = !typed ? {} : first ? { ...allSettings(base), ...typed } : changedSettings(base, typed);
  const dirty = Object.keys(patch).length > 0;
  const dateOk = Boolean(effectiveFrom) && effectiveFrom >= minDate;
  const ready = valid && dirty && dateOk && isReasonValid(reason) && !busy;

  const example = saved?.preview ?? market.preview;
  const exampleRates: ExampleRates = saved?.rates ?? market.current ?? base;
  const exampleDiffers =
    commissionBps !== exampleRates.commissionBps ||
    donationEnabled !== exampleRates.donationEnabled ||
    shareBps !== exampleRates.donationShareBps;

  const reset = () => {
    setEdits({});
    setEffectiveFrom("");
    setReason("");
    setError(null);
    setSaved(null);
  };

  const save = async () => {
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      const result = await saveMarketSettings(market.code, { ...patch, effectiveFrom, reason: reason.trim() });
      const fresh = await getMarket(market.code).catch(() => null);
      setSaved({ preview: result.preview, rates: result.version });
      setEdits({});
      setReason("");
      onSaved(fresh ?? { ...market, scheduled: [...market.scheduled, result.version] }, X.saved(formatLocalDate(effectiveFrom)));
    } catch (err) {
      setError(adminErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <DeskSection title={market.name.toUpperCase()}>
      <form
        className="flex flex-col gap-3 px-3.5 py-3"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={donationEnabled}
            aria-label={D05.donateToggle}
            onClick={() => edit({ donationEnabled: !donationEnabled })}
            className={cn(
              "relative inline-flex h-5 w-[34px] shrink-0 rounded-full transition",
              donationEnabled ? "bg-saveful-green" : "bg-[#D8D3CB]",
            )}
          >
            <span
              className={cn(
                "absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all",
                donationEnabled ? "right-0.5" : "left-0.5",
              )}
            />
          </button>
          <span className="flex-1 font-saveful-semibold text-[12.5px] leading-[1.3] text-[#1D1B20]">{D05.donateToggle}</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <EditorField label={D05.commission} error={commissionBps === null ? X.invalidPercent : null}>
            <input
              className={deskInput}
              inputMode="decimal"
              value={commission}
              aria-invalid={commissionBps === null}
              onChange={(event) => edit({ commission: event.target.value })}
            />
            <span className={deskSuffix}>{D05.commissionSuffix}</span>
          </EditorField>
          <EditorField label={D05.donatedShare} error={shareBps === null ? X.invalidPercent : null}>
            <input
              className={deskInput}
              inputMode="decimal"
              value={share}
              aria-invalid={shareBps === null}
              onChange={(event) => edit({ share: event.target.value })}
            />
            <span className={deskSuffix}>{D05.donatedShareSuffix}</span>
          </EditorField>
          <EditorField label={D05.recipient} error={recipientMissing ? X.recipientRequired : null}>
            <input
              className={deskInput}
              value={recipient}
              aria-invalid={recipientMissing}
              onChange={(event) => edit({ recipient: event.target.value })}
            />
          </EditorField>
          <EditorField
            label={D05.appliesFrom}
            error={effectiveFrom && !dateOk ? X.pickDate : null}
            note={
              inEffect === null || inEffect === market.current
                ? null
                : X.includesScheduled(formatLocalDate(localDateInZone(new Date(inEffect.effectiveFrom), market.timezone)))
            }
          >
            <input
              type="date"
              className={deskInput}
              min={minDate}
              value={effectiveFrom}
              onChange={(event) => setEffectiveFrom(event.target.value)}
            />
          </EditorField>
        </div>
        <EditorField label={D05.reason}>
          <input
            className={deskInput}
            value={reason}
            maxLength={REASON_MAX}
            onChange={(event) => setReason(event.target.value)}
          />
        </EditorField>
        {first && (effectiveFrom || !planned) ? (
          <FirstSettings
            market={market}
            from={planned ? X.plannedChange : source.name}
            base={base}
            sources={planned ? [] : sources}
            sourceCode={planned ? "" : source.code}
            onSource={setSourceCode}
          />
        ) : null}
        <div className="flex flex-col gap-1.5">
          {example ? (
            <ExampleLine preview={example} currency={market.currency} />
          ) : (
            <p className="font-saveful text-[11.5px] text-[#77727A]">{X.exampleAfterSave}</p>
          )}
          {example && exampleDiffers ? (
            <p className="font-saveful text-[11.5px] text-[#77727A]">{saved ? X.exampleIsSaved : X.exampleIsCurrent}</p>
          ) : null}
        </div>
        {error ? (
          <p role="alert" className="font-saveful text-sm text-savers-red">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-48 flex-1 font-saveful text-[11.5px] leading-[1.3] text-[#77727A]">{D05.appliesNote}</span>
          <DeskButton variant="secondary" icon="close" onClick={reset} disabled={busy}>
            {D05.cancel}
          </DeskButton>
          <DeskButton type="submit" icon="check" disabled={!ready}>
            {D05.save}
          </DeskButton>
        </div>
      </form>
    </DeskSection>
  );
}

/** What a market's first save sends besides the fields above: copied settings, listed in the market's own currency. */
function FirstSettings({
  market,
  from,
  base,
  sources,
  sourceCode,
  onSource,
}: {
  market: AdminMarket;
  from: string;
  base: MarketSettingVersion;
  sources: ConfiguredMarket[];
  sourceCode: string;
  onSource: (code: string) => void;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2 rounded-[9px] bg-[#F7F5F0] px-3 py-2.5" data-testid="d05-first-settings">
      <h3 id={id} className="font-saveful-bold text-[12.5px] leading-[1.3] text-[#1D1B20]">
        {X.firstTitle(market.name)}
      </h3>
      <p className="font-saveful text-[11.5px] leading-[1.4] text-[#5E5966]">{X.firstBody(from)}</p>
      {sources.length > 1 ? (
        <EditorField label={X.copyFrom}>
          <select className={cn(deskInput, "cursor-pointer")} value={sourceCode} onChange={(event) => onSource(event.target.value)}>
            {sources.map((item) => (
              <option key={item.code} value={item.code}>
                {item.name}
              </option>
            ))}
          </select>
        </EditorField>
      ) : null}
      <dl className="grid gap-x-4 gap-y-1 text-[11.5px] leading-[1.4] sm:grid-cols-2">
        {copiedSettings(base, market.currency).map((setting) => (
          <div
            key={setting.key}
            className={cn(
              "flex min-w-0 justify-between gap-2",
              (setting.key === "allergenLabels" || setting.key === "dateRules") && "sm:col-span-2",
            )}
          >
            <dt className="shrink-0 font-saveful text-[#77727A] first-letter:uppercase">{setting.label}</dt>
            <dd className="min-w-0 break-words text-right font-saveful-semibold text-[#1D1B20]">{setting.text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

type HistoryLine = { market: AdminMarket; row: MarketHistoryRow };

/** Every market's changes in one list, newest first (D05). The API keeps history per market. */
function ChangeHistory({ entries }: { entries: MarketEntry[] }) {
  const [lines, setLines] = useState<HistoryLine[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  // Read once per mount: the parent remounts this list after a save.
  const [markets] = useState(() =>
    entries.flatMap(({ market }) => (market && (market.current || market.scheduled.length > 0) ? [market] : [])),
  );

  const load = useCallback(async () => {
    setError(null);
    try {
      const histories = await Promise.all(markets.map((market) => getMarketHistory(market.code)));
      setLines(
        histories
          .flatMap((history, index) => history.rows.map((row) => ({ market: markets[index], row })))
          .sort((a, b) => b.row.changedAt.localeCompare(a.row.changedAt)),
      );
    } catch (err) {
      setError(err);
    }
  }, [markets]);
  useLoadEffect(load);

  return (
    <DeskSection
      title={D05.history}
      action={
        <Link href="/admin/audit" className={cn(deskSectionLink, "hover:underline")}>
          {D05.auditLink}
        </Link>
      }
    >
      {error ? (
        <div className="p-3">
          <SaversError message={adminErrorMessage(error)} onRetry={load} />
        </div>
      ) : (
        <div className="px-3.5 py-3">
          <DeskTable
            label={D05.history}
            head={[
              { label: D05.colWhen, width: "14%" },
              { label: D05.colWho, width: "16%" },
              { label: D05.colChange, width: "40%" },
              { label: D05.colReason, width: "30%" },
            ]}
          >
            {!lines ? (
              <EmptyRow span={4}>…</EmptyRow>
            ) : lines.length === 0 ? (
              <EmptyRow span={4}>{X.noHistory}</EmptyRow>
            ) : (
              lines.map(({ market, row }) => (
                <tr key={`${market.code}-${row.versionId}`}>
                  <td className={cn(deskTd(), "font-saveful-semibold text-saveful-green")}>
                    {adminDate(row.changedAt, market.timezone)}
                  </td>
                  <td className={cn(deskTd(), "break-words")}>{row.changedBy?.name ?? "–"}</td>
                  <td className={cn(deskTd(), "break-words")}>{describeChanges(row, market.name, market.currency)}</td>
                  <td className={cn(deskTd(), "break-words")}>{row.reason ?? "–"}</td>
                </tr>
              ))
            )}
          </DeskTable>
        </div>
      )}
    </DeskSection>
  );
}
