"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { ModuleUpsellNotice } from "@/components/business/ModuleUpsellNotice";
import { Icon, type IconName } from "@/components/consolidated/Icon";
import { BlockedDraftNotice, MFC_BASE, OutcomeProgress } from "@/components/mfc/parts";
import { MfcCta, MfcEmpty, MfcNotice, MfcPageTitle, MfcSectionLabel, MfcSkeleton } from "@/components/mfc/ui";
import { useBusinessSession } from "@/lib/businessAuth";
import { useEntitlements } from "@/lib/businessBilling";
import { isModuleLocked } from "@/lib/businessPlanCopy";
import { MFC } from "@/lib/mfc/constants";
import { mfcListingHref, saveMfcListingHandoff } from "@/lib/mfc/handoff";
import { makeFoodCountService, readMfcError } from "@/lib/mfc/service";
import { useMakeFoodCountStore } from "@/lib/mfc/store";
import { buildSummaryTable, formatKg, kindAvailableKg, type SummaryRow } from "@/lib/mfc/summary";
import type { FoodListingKind, FoodSource, KindOutcome } from "@/lib/mfc/types";
import { showAppAlert } from "@/lib/ui/alerts";
import { cn } from "@/lib/utils";
import { bizPath } from "@/lib/businessPaths";

const SAVED_OFFLINE = "Your latest changes are saved in this browser and will sync. Try again once you're back online.";

export default function MfcSummaryPage() {
  return (
    <Suspense fallback={<MfcSkeleton lines={4} />}>
      <SummaryInner />
    </Suspense>
  );
}

function SummaryInner() {
  const router = useRouter();
  const params = useSearchParams();
  const user = useBusinessSession();
  const routeNotice = params.get("notice");
  /** Opened from Recent records on a finished record: show what happened, don't ask again. */
  const viewOnly = params.get("mode") === "view";
  const writeBlocked = useMakeFoodCountStore((state) => state.writeBlocked);
  const [notice, setNotice] = useState<string | null>(null);
  const { entitlements } = useEntitlements();
  // Listing a record's surplus is Saveful Connect: without it, only "save".
  const connectLocked = isModuleLocked(entitlements, "CONNECT");
  const [busyKind, setBusyKind] = useState<FoodListingKind | "SAVE" | null>(null);
  const submitting = busyKind != null;
  const lock = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [outcomesFresh, setOutcomesFresh] = useState(false);

  useEffect(() => {
    if (!routeNotice) return;
    setNotice(routeNotice);
    router.replace(`${bizPath(MFC_BASE)}/summary${viewOnly ? "?mode=view" : ""}`, { scroll: false });
  }, [routeNotice, router, viewOnly]);

  const sources = useMakeFoodCountStore((state) => state.sources);
  const lines = useMakeFoodCountStore((state) => state.lines);
  const recordId = useMakeFoodCountStore((state) => state.recordId);
  const detail = useMakeFoodCountStore((state) => state.detail);
  const lockedLine = useMakeFoodCountStore((state) => state.lockedLine);
  const conflictNotice = useMakeFoodCountStore((state) => state.conflictNotice);
  const syncStatus = useMakeFoodCountStore((state) => state.syncStatus);
  const dismissConflict = useMakeFoodCountStore((state) => state.dismissConflict);

  const table = useMemo(() => buildSummaryTable(sources, Object.values(lines)), [sources, lines]);
  const localTotals = useMemo(() => ({ fitKg: table.total.forPeopleKg, notFitKg: table.total.otherKg }), [table]);
  const availableKg = useMemo(
    () => ({
      EDIBLE: kindAvailableKg({ kind: "EDIBLE", localTotals, detail, recordId, outcomesFresh }),
      NON_EDIBLE: kindAvailableKg({ kind: "NON_EDIBLE", localTotals, detail, recordId, outcomesFresh }),
    }),
    [localTotals, detail, recordId, outcomesFresh],
  );
  const outcomes: Record<FoodListingKind, KindOutcome | null> = {
    EDIBLE: detail && recordId != null && detail.record.id === recordId ? detail.outcomes.EDIBLE : null,
    NON_EDIBLE: detail && recordId != null && detail.record.id === recordId ? detail.outcomes.NON_EDIBLE : null,
  };

  // On open: push any local edits first, then reload the server copy so outcomes are current.
  useEffect(() => {
    let cancelled = false;
    setOutcomesFresh(false);
    void (async () => {
      const synced = await useMakeFoodCountStore.getState().flushNow();
      const id = useMakeFoodCountStore.getState().recordId;
      if (!synced || id == null || cancelled) return;
      const loaded = await useMakeFoodCountStore.getState().loadRecord(id);
      if (!cancelled) setOutcomesFresh(loaded != null);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const openSource = (source?: FoodSource) => router.push(`${bizPath(MFC_BASE)}/record${source ? `?source=${source}` : ""}`);

  const withLock = async (fn: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    try {
      await fn();
    } finally {
      lock.current = false;
    }
  };

  const openListing = (kind: FoodListingKind) =>
    withLock(async () => {
      if (connectLocked) return;
      setError(null);
      setBusyKind(kind);
      try {
        const synced = await useMakeFoodCountStore.getState().flushNow();
        const id = useMakeFoodCountStore.getState().recordId;
        if (!synced || id == null) {
          setError(SAVED_OFFLINE);
          return;
        }
        let items;
        try {
          items = (await makeFoodCountService.getListingPrefill(id, kind)).items.filter((item) => item.availableKg > 0);
        } catch (e) {
          setError(readMfcError(e).message);
          return;
        }
        if (items.length === 0) {
          setError("Nothing is available to list for this group of food.");
          return;
        }
        const handoff = { recordId: id, kind, items };
        saveMfcListingHandoff(handoff);
        router.push(mfcListingHref(handoff));
      } finally {
        setBusyKind(null);
      }
    });

  const saveWithoutListing = () =>
    withLock(async () => {
      setError(null);
      setBusyKind("SAVE");
      try {
        const totalKg = table.total.totalKg;
        const ok = await useMakeFoodCountStore.getState().saveRecord();
        if (!ok) {
          const state = useMakeFoodCountStore.getState();
          if (state.syncStatus === "offline") setError(SAVED_OFFLINE);
          else if (state.lastError) setError(state.lastError);
          else if (!state.conflictNotice && !state.lockedLine) setError("We couldn't save this record. Please try again.");
          return;
        }
        // Saved: the next recording must start a fresh record.
        useMakeFoodCountStore.getState().clearDraft();
        router.push(bizPath("/business/home"));
        showAppAlert({
          variant: "success",
          title: "Record saved",
          message: `${formatKg(totalKg)} of food recorded. It's kept as a record only; nothing was listed.`,
          confirmLabel: "Ok",
          ...(connectLocked ? {} : { secondaryLabel: "List Surplus", onSecondary: () => router.push(bizPath("/business/listings/new")) }),
        });
      } finally {
        setBusyKind(null);
      }
    });

  return (
    <>
      <MfcPageTitle
        back={viewOnly ? { label: "Recent records", href: `${bizPath(MFC_BASE)}/records` } : { label: "Back to recording", onPress: () => openSource() }}
        eyebrow={viewOnly ? "Make Food Count / Saved record" : "Make Food Count / Food summary"}
        title={viewOnly ? "Record summary" : "Food summary"}
        subtitle={
          viewOnly
            ? "This record is complete. Here is what was recorded and what happened to it."
            : "Review the food recorded. Overproduction is shown as potentially available for people, subject to your review and food safety checks during listing. Other recorded sources are shown separately."
        }
      />

      {notice ? (
        <MfcNotice tone="tint" icon="checkmark-circle" title={notice}>
          <MfcCta label="Dismiss" variant="secondary" compact onPress={() => setNotice(null)} className="self-start" />
        </MfcNotice>
      ) : null}
      {conflictNotice ? (
        <MfcNotice tone="warn" icon="refresh-circle" title={conflictNotice}>
          <MfcCta label="Dismiss" variant="secondary" compact onPress={dismissConflict} className="self-start" />
        </MfcNotice>
      ) : null}
      {lockedLine ? <MfcNotice tone="warn" icon="lock-closed" title={lockedLine.message} /> : null}
      {syncStatus === "offline" ? <MfcNotice tone="muted" icon="cloud-offline-outline" title="Saved in this browser, will sync" /> : null}
      {!viewOnly ? <BlockedDraftNotice onClosed={() => router.push(`${bizPath(MFC_BASE)}/records`)} /> : null}
      {error && !(writeBlocked && !viewOnly) ? <MfcNotice tone="danger" title={error} /> : null}

      {sources.length === 0 ? (
        <MfcEmpty
          icon="nutrition-outline"
          title="Nothing recorded yet"
          body="Choose your food sources and add quantities to see the summary."
          action={<MfcCta label="Back to recording" arrow href={bizPath(MFC_BASE)} />}
        />
      ) : (
        <>
          <SummaryTable rows={table.rows} total={table.total} onOpen={viewOnly ? undefined : openSource} />

          {viewOnly ? (
            <ResultPanel outcomes={outcomes} />
          ) : (
            <section className="flex flex-col gap-3 rounded-2xl border p-4" style={{ backgroundColor: MFC.panel, borderColor: MFC.panelBorder }}>
              <div>
                <MfcSectionLabel>What would you like to do next?</MfcSectionLabel>
                <p className="mt-0.5 font-saveful text-sm" style={{ color: MFC.muted }}>
                  {connectLocked
                    ? "Save the record. Listing surplus for charities and recovery partners is part of Saveful Connect."
                    : "Create one or both listings, or save the record without listing."}
                </p>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                {connectLocked ? null : (
                  <>
                    <ActionCard
                      icon="people-outline"
                      tone="green"
                      title="List surplus for people"
                      detail={`${formatKg(availableKg.EDIBLE)} available`}
                      enabled={availableKg.EDIBLE > 0 && !submitting}
                      loading={busyKind === "EDIBLE"}
                      onPress={() => void openListing("EDIBLE")}
                      outcome={outcomes.EDIBLE}
                      outcomeLabel="People listing"
                    />
                    <ActionCard
                      icon="leaf-outline"
                      tone="orange"
                      title="List surplus not fit for human consumption"
                      detail={`${formatKg(availableKg.NON_EDIBLE)} available`}
                      enabled={availableKg.NON_EDIBLE > 0 && !submitting}
                      loading={busyKind === "NON_EDIBLE"}
                      onPress={() => void openListing("NON_EDIBLE")}
                      outcome={outcomes.NON_EDIBLE}
                      outcomeLabel="Not-fit listing"
                    />
                  </>
                )}
                <ActionCard
                  icon="document-text-outline"
                  tone="plain"
                  title="Save record without listing"
                  detail="Keep a record only"
                  enabled={!submitting}
                  loading={busyKind === "SAVE"}
                  onPress={() => void saveWithoutListing()}
                />
              </div>
              {connectLocked ? <ModuleUpsellNotice module="CONNECT" canManage={Boolean(user?.isSuperAdmin)} /> : null}
            </section>
          )}

          <MfcNotice tone="tint" title="Food is not counted as recovered until collection is verified." />
        </>
      )}
    </>
  );
}

function SummaryTable({
  rows,
  total,
  onOpen,
}: {
  rows: SummaryRow[];
  total: { totalKg: number; forPeopleKg: number; otherKg: number };
  onOpen?: (source: FoodSource) => void;
}) {
  const cell = "px-2 py-3 text-right font-saveful text-sm tabular-nums";
  return (
    <div className="overflow-x-auto rounded-2xl border bg-white" style={{ borderColor: MFC.panelBorder }}>
      <table className="w-full min-w-[520px] border-collapse">
        <thead>
          <tr style={{ backgroundColor: MFC.tableHead }}>
            {["Food source", "Total recorded", "Potential edible surplus", "Potential non-edible surplus"].map((label, index) => (
              <th
                key={label}
                scope="col"
                className={cn("px-2 py-2.5 font-saveful-bold text-[12px] leading-tight", index === 0 ? "pl-4 text-left" : "text-right", index === 3 && "pr-4")}
                style={{ color: MFC.label }}
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.source}
              onClick={onOpen ? () => onOpen(row.source) : undefined}
              onKeyDown={onOpen ? (event) => (event.key === "Enter" || event.key === " ") && onOpen(row.source) : undefined}
              tabIndex={onOpen ? 0 : undefined}
              role={onOpen ? "button" : undefined}
              aria-label={`${row.label}: ${formatKg(row.totalKg)} recorded${row.forPeopleKg != null ? `, ${formatKg(row.forPeopleKg)} for people` : ""}, ${formatKg(row.otherKg)} other recorded food${onOpen ? `. Open ${row.label}` : ""}`}
              className={cn("border-t", onOpen && "cursor-pointer hover:bg-black/[0.02]")}
              style={{ borderColor: MFC.divider, color: MFC.ink }}
            >
              <td className="py-3 pl-4 pr-2 font-saveful-bold text-sm">{row.label}</td>
              <td className={cell}>{formatKg(row.totalKg)}</td>
              <td className={cell}>{row.forPeopleKg == null ? "—" : formatKg(row.forPeopleKg)}</td>
              <td className={cn(cell, "pr-4")}>{formatKg(row.otherKg)}</td>
            </tr>
          ))}
          <tr className="border-t font-saveful-bold" style={{ borderColor: MFC.divider, backgroundColor: MFC.lilac, color: MFC.ink }}>
            <td className="py-3 pl-4 pr-2 font-saveful-bold text-sm">Total</td>
            <td className={cn(cell, "font-saveful-bold")}>{formatKg(total.totalKg)}</td>
            <td className={cn(cell, "font-saveful-bold")}>{formatKg(total.forPeopleKg)}</td>
            <td className={cn(cell, "pr-4 font-saveful-bold")}>{formatKg(total.otherKg)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

const ACTION_TONES = {
  green: { bg: MFC.greenBg, border: MFC.greenBorder, title: MFC.greenText },
  orange: { bg: MFC.orangeBg, border: MFC.orangeBorder, title: MFC.orangeText },
  plain: { bg: MFC.white, border: MFC.panelBorder, title: MFC.purple },
};

function ResultPanel({ outcomes }: { outcomes: Record<FoodListingKind, KindOutcome | null> }) {
  const listed = (["EDIBLE", "NON_EDIBLE"] as const).filter((kind) => (outcomes[kind]?.listedKg ?? 0) > 0);
  return (
    <section className="flex flex-col gap-3 rounded-2xl border p-4" style={{ backgroundColor: MFC.panel, borderColor: MFC.panelBorder }}>
      <MfcSectionLabel>What happened</MfcSectionLabel>
      {listed.length === 0 ? (
        <div className="rounded-[14px] border bg-white p-3.5" style={{ borderColor: MFC.panelBorder }}>
          <p className="flex items-center gap-2 font-saveful-bold text-sm" style={{ color: MFC.purple }}>
            <Icon name="document-text-outline" size={16} color={MFC.purple} />
            Saved without listing
          </p>
          <p className="mt-1 font-saveful text-[13px]" style={{ color: MFC.muted }}>
            Kept as a record only. Nothing was listed.
          </p>
        </div>
      ) : (
        listed.map((kind) => {
          const look = kind === "EDIBLE" ? ACTION_TONES.green : ACTION_TONES.orange;
          return (
            <div key={kind} className="flex flex-col gap-2 rounded-[14px] border p-3.5" style={{ backgroundColor: look.bg, borderColor: look.border }}>
              <p className="flex items-center gap-2 font-saveful-bold text-sm" style={{ color: look.title }}>
                <Icon name={kind === "EDIBLE" ? "people-outline" : "leaf-outline"} size={16} color={look.title} />
                {kind === "EDIBLE" ? "Listed for people" : "Listed as not fit for human consumption"}
              </p>
              <OutcomeProgress outcome={outcomes[kind]} label={kind === "EDIBLE" ? "People listing" : "Not-fit listing"} />
            </div>
          );
        })
      )}
    </section>
  );
}

function ActionCard({
  icon,
  tone,
  title,
  detail,
  enabled,
  loading,
  onPress,
  outcome,
  outcomeLabel,
}: {
  icon: IconName;
  tone: keyof typeof ACTION_TONES;
  title: string;
  detail: string;
  enabled: boolean;
  loading: boolean;
  onPress: () => void;
  outcome?: KindOutcome | null;
  outcomeLabel?: string;
}) {
  const look = ACTION_TONES[tone];
  return (
    <button
      type="button"
      onClick={enabled && !loading ? onPress : undefined}
      aria-disabled={!enabled}
      aria-busy={loading}
      aria-label={`${title}. ${detail}`}
      className={cn("flex flex-col gap-2 rounded-[14px] border p-3.5 text-left transition", enabled ? "hover:brightness-[0.98]" : "cursor-not-allowed", !enabled && !outcome?.listedKg && "opacity-55")}
      style={{ backgroundColor: look.bg, borderColor: look.border }}
    >
      <span className="flex items-start gap-2">
        <span className="mt-0.5">
          <Icon name={icon} size={16} color={look.title} />
        </span>
        <span className="flex-1 font-saveful-bold text-sm" style={{ color: look.title }}>
          {title}
        </span>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" color={look.title} /> : null}
        {enabled && !loading ? <Icon name="chevron-forward" size={16} color={look.title} /> : null}
      </span>
      <span className="font-saveful text-[13px] tabular-nums" style={{ color: MFC.muted }}>
        {detail}
      </span>
      {outcome && outcomeLabel ? <OutcomeProgress outcome={outcome} label={outcomeLabel} /> : null}
    </button>
  );
}
