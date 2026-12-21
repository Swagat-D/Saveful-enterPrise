"use client";

/**
 * PF4 Commercial settings (D05): markets table, market editor (commission %, donation toggle, donated share,
 * recipient, applies from, reason), the $10 example line from the API `preview`, and change history linking to the
 * Platform Audit Log. Text is verbatim from D05; amounts are API values (no money maths here).
 */
import { useCallback, useState } from "react";
import Link from "next/link";
import { AdminSection } from "@/components/admin/AdminChrome";
import { Button } from "@/components/ui/button";
import { SaversError, SaversLoading, SaversNotice, StatusPill, useFlash, useLoadEffect } from "@/components/savers/ui";
import { ADMIN_COMMERCIAL as X, D05 } from "@/components/savers/admin/copy";
import {
  changedSettings,
  describeChanges,
  isConfigured,
  minEffectiveDate,
  statusLabel,
  useMarkets,
  type ConfiguredMarket,
} from "@/components/savers/admin/marketKit";
import {
  AdminTable,
  EmptyRow,
  REASON_MAX,
  Td,
  adminDate,
  adminErrorMessage,
  bpsToPercentText,
  isReasonValid,
  parsePercentToBps,
} from "@/components/savers/admin/shared";
import { getMarket, getMarketHistory, saveMarketSettings } from "@/lib/saversApi";
import { formatLocalDate, formatMoney, percent } from "@/lib/saversFormat";
import type { AdminMarket, MarketHistoryRow, MarketPreview } from "@/lib/saversTypes";
import { cn } from "@/lib/utils";

const labelClass = "font-saveful-semibold text-[10px] tracking-[0.11em] text-gray-500";
const boxClass =
  "flex h-9 items-center gap-1 rounded-lg border border-[#CFC9BF] bg-white px-2.5 focus-within:border-saveful-green";
const bareInput = "h-full min-w-0 flex-1 bg-transparent font-saveful-semibold text-sm text-gray-900 outline-none";

/** D05 "A $10.00 Saver Bag at these rates" + example line, from the API preview. */
export function ExampleLine({ preview, currency }: { preview: MarketPreview; currency: string }) {
  const m = (minor: number) => formatMoney(minor, currency);
  return (
    <div className="rounded-[9px] bg-savers-blue-tint px-3 py-2.5" data-testid="d05-example">
      <p className="font-saveful-bold text-[13px] text-savers-blue">{D05.exampleTitle(m(preview.grossMinor))}</p>
      <p className="font-saveful text-xs text-gray-900">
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
      <div className="grid gap-3 lg:grid-cols-[1fr_1.15fr]">
        <AdminSection title={D05.markets}>
          <AdminTable
            label={D05.markets}
            head={[D05.colMarket, D05.colCurrency, D05.colCommission, D05.colDonatedShare, D05.colStatus]}
          >
            {entries.length === 0 ? (
              <EmptyRow span={5}>–</EmptyRow>
            ) : (
              entries.map(({ row, market }) => {
                const status = statusLabel(row.status);
                const active = selected?.row.code === row.code;
                return (
                  <tr key={row.code} className={cn(active && "bg-[#F7F6F2]")}>
                    <Td strong>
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
                    </Td>
                    <Td>{row.currency}</Td>
                    <Td>{market?.current ? percent(market.current.commissionBps / 100) : D05.none}</Td>
                    <Td>
                      {market?.current?.donationEnabled
                        ? percent(market.current.donationShareBps / 100)
                        : D05.none}
                    </Td>
                    <Td>
                      <StatusPill tone={status.tone}>{status.text}</StatusPill>
                      {row.scheduledChanges > 0 ? (
                        <span className="mt-1 block text-[11px] text-gray-500">{X.scheduled(row.scheduledChanges)}</span>
                      ) : null}
                    </Td>
                  </tr>
                );
              })
            )}
          </AdminTable>
        </AdminSection>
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
      {selectedMarket ? <ChangeHistory key={`${selectedMarket.code}-${saves}`} market={selectedMarket} /> : null}
    </div>
  );
}

function MarketEditor({
  market,
  onSaved,
}: {
  market: ConfiguredMarket;
  onSaved: (market: AdminMarket, message: string) => void;
}) {
  const current = market.current;
  const [donationEnabled, setDonationEnabled] = useState(current.donationEnabled);
  const [commission, setCommission] = useState(bpsToPercentText(current.commissionBps));
  const [share, setShare] = useState(bpsToPercentText(current.donationShareBps));
  const [recipient, setRecipient] = useState(current.donationRecipientName ?? "");
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedPreview, setSavedPreview] = useState<MarketPreview | null>(null);

  const minDate = minEffectiveDate(market.timezone);
  const commissionBps = parsePercentToBps(commission);
  const shareBps = parsePercentToBps(share);
  const recipientName = recipient.trim() || null;
  const recipientMissing = donationEnabled && !recipientName;
  const valid = commissionBps !== null && shareBps !== null && !recipientMissing;
  const patch = valid
    ? changedSettings(current, {
        commissionBps,
        donationEnabled,
        donationShareBps: shareBps,
        donationRecipientName: recipientName,
      })
    : {};
  const dirty = Object.keys(patch).length > 0;
  const dateOk = Boolean(effectiveFrom) && effectiveFrom >= minDate;
  const ready = valid && dirty && dateOk && isReasonValid(reason) && !busy;

  const reset = () => {
    setDonationEnabled(current.donationEnabled);
    setCommission(bpsToPercentText(current.commissionBps));
    setShare(bpsToPercentText(current.donationShareBps));
    setRecipient(current.donationRecipientName ?? "");
    setEffectiveFrom("");
    setReason("");
    setError(null);
  };

  const save = async () => {
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      const result = await saveMarketSettings(market.code, { ...patch, effectiveFrom, reason: reason.trim() });
      setSavedPreview(result.preview);
      const fresh = await getMarket(market.code).catch(() => null);
      onSaved(fresh ?? market, X.saved(formatLocalDate(effectiveFrom)));
      setBusy(false);
      setReason("");
    } catch (err) {
      setError(adminErrorMessage(err));
      setBusy(false);
    }
  };

  const preview = savedPreview ?? market.preview;

  return (
    <AdminSection title={market.name.toUpperCase()}>
      <form
        className="flex flex-col gap-3 p-3.5"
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
            onClick={() => setDonationEnabled((on) => !on)}
            className={cn(
              "relative inline-flex h-5 w-[34px] shrink-0 rounded-full transition",
              donationEnabled ? "bg-saveful-green" : "bg-gray-300",
            )}
          >
            <span
              className={cn(
                "absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all",
                donationEnabled ? "right-0.5" : "left-0.5",
              )}
            />
          </button>
          <span className="flex-1 font-saveful-semibold text-[13px] text-gray-900">{D05.donateToggle}</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className={labelClass}>{D05.commission}</span>
            <span className={boxClass}>
              <input
                className={bareInput}
                inputMode="decimal"
                value={commission}
                aria-invalid={commissionBps === null}
                onChange={(event) => setCommission(event.target.value)}
              />
              <span className="font-saveful text-xs text-gray-500">{D05.commissionSuffix}</span>
            </span>
            {commissionBps === null ? <span className="text-xs text-savers-red">{X.invalidPercent}</span> : null}
          </label>
          <label className="flex flex-col gap-1.5">
            <span className={labelClass}>{D05.donatedShare}</span>
            <span className={boxClass}>
              <input
                className={bareInput}
                inputMode="decimal"
                value={share}
                aria-invalid={shareBps === null}
                onChange={(event) => setShare(event.target.value)}
              />
              <span className="font-saveful text-xs text-gray-500">{D05.donatedShareSuffix}</span>
            </span>
            {shareBps === null ? <span className="text-xs text-savers-red">{X.invalidPercent}</span> : null}
          </label>
          <label className="flex flex-col gap-1.5">
            <span className={labelClass}>{D05.recipient}</span>
            <span className={boxClass}>
              <input className={bareInput} value={recipient} onChange={(event) => setRecipient(event.target.value)} />
            </span>
            {recipientMissing ? <span className="text-xs text-savers-red">{X.recipientRequired}</span> : null}
          </label>
          <label className="flex flex-col gap-1.5">
            <span className={labelClass}>{D05.appliesFrom}</span>
            <span className={boxClass}>
              <input
                type="date"
                className={bareInput}
                min={minDate}
                value={effectiveFrom}
                onChange={(event) => setEffectiveFrom(event.target.value)}
              />
            </span>
            {effectiveFrom && !dateOk ? <span className="text-xs text-savers-red">{X.pickDate}</span> : null}
          </label>
        </div>
        <label className="flex flex-col gap-1.5">
          <span className={labelClass}>{D05.reason}</span>
          <span className={boxClass}>
            <input
              className={bareInput}
              value={reason}
              maxLength={REASON_MAX}
              onChange={(event) => setReason(event.target.value)}
            />
          </span>
        </label>
        <ExampleLine preview={preview} currency={market.currency} />
        {dirty && !savedPreview ? <p className="font-saveful text-xs text-gray-500">{X.exampleIsCurrent}</p> : null}
        {error ? (
          <p role="alert" className="font-saveful text-sm text-savers-red">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex-1 font-saveful text-xs text-gray-500">{D05.appliesNote}</span>
          <Button type="button" variant="secondary" onClick={reset} disabled={busy}>
            {D05.cancel}
          </Button>
          <Button type="submit" disabled={!ready}>
            {D05.save}
          </Button>
        </div>
      </form>
    </AdminSection>
  );
}

function ChangeHistory({ market }: { market: AdminMarket }) {
  const [rows, setRows] = useState<MarketHistoryRow[] | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const history = await getMarketHistory(market.code);
      setRows(history.rows);
    } catch (err) {
      setError(err);
    }
  }, [market.code]);
  useLoadEffect(load);

  return (
    <AdminSection
      title={D05.history}
      action={
        <Link href="/admin/audit" className="font-saveful-semibold text-xs text-saveful-green hover:underline">
          {D05.auditLink}
        </Link>
      }
    >
      {error ? (
        <div className="p-3">
          <SaversError message={adminErrorMessage(error)} onRetry={load} />
        </div>
      ) : (
        <AdminTable label={D05.history} head={[D05.colWhen, D05.colWho, D05.colChange, D05.colReason]}>
          {!rows ? (
            <EmptyRow span={4}>…</EmptyRow>
          ) : rows.length === 0 ? (
            <EmptyRow span={4}>{X.noHistory}</EmptyRow>
          ) : (
            rows.map((row) => (
              <tr key={row.versionId}>
                <Td strong>{adminDate(row.changedAt, market.timezone)}</Td>
                <Td>{row.changedBy?.name ?? "–"}</Td>
                <Td className="break-words">{describeChanges(row, market.name, market.currency)}</Td>
                <Td className="break-words">{row.reason ?? "–"}</Td>
              </tr>
            ))
          )}
        </AdminTable>
      )}
    </AdminSection>
  );
}
