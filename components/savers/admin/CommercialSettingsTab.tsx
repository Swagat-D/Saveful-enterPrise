"use client";

/**
 * PF4 Commercial settings (D05): markets table, market editor (commission %, donation toggle, donated share,
 * recipient, applies from, reason), the $10 example line from the API `preview`, and change history linking to the
 * Platform Audit Log. Text is verbatim from D05; amounts are API values (no money maths here).
 */
import { useCallback, useState, type ReactNode } from "react";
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
import { SaversError, SaversLoading, SaversNotice, useFlash, useLoadEffect } from "@/components/savers/ui";
import { ADMIN_COMMERCIAL as X, D05 } from "@/components/savers/admin/copy";
import {
  changedSettings,
  describeChanges,
  isConfigured,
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
  adminDate,
  adminErrorMessage,
  bpsToPercentText,
  isReasonValid,
  parsePercentToBps,
} from "@/components/savers/admin/shared";
import { getMarket, getMarketHistory, saveMarketSettings } from "@/lib/saversApi";
import { formatLocalDate, formatMoney, localDateInZone, percent } from "@/lib/saversFormat";
import type { AdminMarket, MarketHistoryRow, MarketPreview, MarketSettings } from "@/lib/saversTypes";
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
  const { entries, error, reload, replaceMarket } = useMarkets();
  const [picked, setPicked] = useState<string | null>(null);
  const [saves, setSaves] = useState(0);
  const [flash, setFlash] = useFlash();

  if (error) return <SaversError message={adminErrorMessage(error)} onRetry={reload} />;
  if (!entries) return <SaversLoading rows={4} />;

  const selected =
    entries.find((entry) => entry.row.code === picked && isConfigured(entry.market)) ??
    entries.find((entry) => isConfigured(entry.market) && entry.row.status === "LIVE") ??
    entries.find((entry) => isConfigured(entry.market)) ??
    null;
  // A market without a settings version yet (current: null) is listed but has nothing to edit.
  const selectedMarket = selected && isConfigured(selected.market) ? selected.market : null;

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
                        {isConfigured(market) ? (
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
          </div>
        </DeskSection>
        {selectedMarket ? (
          <MarketEditor
            key={`${selectedMarket.code}-${selectedMarket.current.versionId}`}
            market={selectedMarket}
            onSaved={(market, message) => {
              replaceMarket(market);
              setSaves((n) => n + 1);
              setFlash(message);
            }}
          />
        ) : null}
      </div>
      <ChangeHistory key={saves} entries={entries} />
    </div>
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
  onSaved,
}: {
  market: ConfiguredMarket;
  onSaved: (market: AdminMarket, message: string) => void;
}) {
  const [edits, setEdits] = useState<Edits>({});
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The preview returned by the last save, with the rates it was worked out for. */
  const [saved, setSaved] = useState<{ preview: MarketPreview; rates: ExampleRates } | null>(null);

  const base = settingsInEffectOn(market, effectiveFrom);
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
  const patch = valid
    ? changedSettings(base, {
        commissionBps,
        donationEnabled,
        donationShareBps: shareBps,
        donationRecipientName: recipientName,
      })
    : {};
  const dirty = Object.keys(patch).length > 0;
  const dateOk = Boolean(effectiveFrom) && effectiveFrom >= minDate;
  const ready = valid && dirty && dateOk && isReasonValid(reason) && !busy;

  const exampleRates: ExampleRates = saved?.rates ?? market.current;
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
              base === market.current
                ? null
                : X.includesScheduled(formatLocalDate(localDateInZone(new Date(base.effectiveFrom), market.timezone)))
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
        <div className="flex flex-col gap-1.5">
          <ExampleLine preview={saved?.preview ?? market.preview} currency={market.currency} />
          {exampleDiffers ? (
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
