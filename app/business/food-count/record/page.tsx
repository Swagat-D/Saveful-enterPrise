"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Icon } from "@/components/consolidated/Icon";
import { MfcArt, resolveMfcArt, SOURCE_ART, type MfcArtKey } from "@/components/mfc/MfcArt";
import { BlockedDraftNotice, MFC_BASE } from "@/components/mfc/parts";
import { MfcChip, MfcCta, MfcEmpty, MfcFooter, MfcNotice, MfcPageTitle, MfcSkeleton } from "@/components/mfc/ui";
import { MFC, MFC_OFFLINE_NOTICE, MFC_OVERPRODUCTION_NOTICE, MFC_OVERPRODUCTION_SUBTITLE, SOURCE_META } from "@/lib/mfc/constants";
import { useMakeFoodCountStore } from "@/lib/mfc/store";
import { computeGroupKg, computeTotals, formatKgDisplay, isQtyParseError, mfcLineKey, parseQtyInput } from "@/lib/mfc/totals";
import { FOOD_SOURCES, type FoodSource, type MfcDraftLine, type MfcLineIdentity, type TaxonomyEntry, type TaxonomySubtype } from "@/lib/mfc/types";
import { palette } from "@/lib/ui/palette";
import { cn } from "@/lib/utils";
import { bizPath } from "@/lib/businessPaths";

function lineIdentity(entry: TaxonomyEntry, subtype?: TaxonomySubtype): MfcLineIdentity {
  return {
    clientKey: mfcLineKey(entry.source, entry.key, subtype?.key),
    source: entry.source,
    category: entry.key,
    subtype: subtype?.key ?? null,
  };
}

function pickSource(sources: FoodSource[], ...candidates: Array<FoodSource | null | undefined>): FoodSource | null {
  for (const candidate of candidates) {
    if (candidate && sources.includes(candidate)) return candidate;
  }
  return sources[0] ?? null;
}

function asSource(value: string | null): FoodSource | null {
  return value && (FOOD_SOURCES as readonly string[]).includes(value) ? (value as FoodSource) : null;
}

/** Server message for a listed line, shown under that line's field. */
function serverMessage(locked: { lineId: number | null; message: string } | null, line: MfcDraftLine | undefined): string | undefined {
  if (!locked || locked.lineId == null || line?.id == null) return undefined;
  return locked.lineId === line.id ? locked.message : undefined;
}

export default function MfcRecordPage() {
  return (
    <Suspense fallback={<MfcSkeleton lines={4} />}>
      <RecordInner />
    </Suspense>
  );
}

function RecordInner() {
  const router = useRouter();
  const params = useSearchParams();
  const routeSource = asSource(params.get("source"));

  const sources = useMakeFoodCountStore((state) => state.sources);
  const lines = useMakeFoodCountStore((state) => state.lines);
  const taxonomy = useMakeFoodCountStore((state) => state.taxonomy);
  const selectedSource = useMakeFoodCountStore((state) => state.selectedSource);
  const syncStatus = useMakeFoodCountStore((state) => state.syncStatus);
  const conflictNotice = useMakeFoodCountStore((state) => state.conflictNotice);
  const lockedLine = useMakeFoodCountStore((state) => state.lockedLine);
  const lastError = useMakeFoodCountStore((state) => state.lastError);
  const writeBlocked = useMakeFoodCountStore((state) => state.writeBlocked);
  const setLineQty = useMakeFoodCountStore((state) => state.setLineQty);
  const setLineDescription = useMakeFoodCountStore((state) => state.setLineDescription);
  const selectSource = useMakeFoodCountStore((state) => state.selectSource);
  const flushNow = useMakeFoodCountStore((state) => state.flushNow);
  const dismissConflict = useMakeFoodCountStore((state) => state.dismissConflict);
  const loadTaxonomy = useMakeFoodCountStore((state) => state.loadTaxonomy);

  const [taxonomyLoading, setTaxonomyLoading] = useState(taxonomy == null);
  const [busy, setBusy] = useState(false);
  /** What the user has typed, by clientKey: keeps "5." and invalid text on screen while the store holds the last valid number. */
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [active, setActive] = useState<FoodSource | null>(() => pickSource(sources, routeSource, selectedSource));
  const [openGroups, setOpenGroups] = useState<Partial<Record<FoodSource, string[]>>>({});
  const chipsRef = useRef<HTMLDivElement>(null);

  const current = pickSource(sources, active);
  const meta = current ? SOURCE_META[current] : null;
  const index = current ? sources.indexOf(current) : -1;
  const isLast = index === sources.length - 1;

  useEffect(() => {
    if (routeSource && sources.includes(routeSource)) setActive(routeSource);
  }, [routeSource, sources]);

  // Keep the store's current source in step with what is on screen, and the chip in view.
  useEffect(() => {
    if (!current) return;
    if (current !== useMakeFoodCountStore.getState().selectedSource) useMakeFoodCountStore.setState({ selectedSource: current });
    chipsRef.current?.querySelector<HTMLElement>(`[data-source="${current}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [current]);

  useEffect(() => {
    let alive = true;
    setTaxonomyLoading(useMakeFoodCountStore.getState().taxonomy == null);
    void loadTaxonomy().finally(() => {
      if (alive) setTaxonomyLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [loadTaxonomy]);

  // Every row of the selected sources gets a line with a stable clientKey (no autosave queued).
  useEffect(() => {
    if (!taxonomy || sources.length === 0) return;
    const existing = useMakeFoodCountStore.getState().lines;
    const added: Record<string, MfcDraftLine> = {};
    for (const entry of taxonomy.entries) {
      if (!sources.includes(entry.source)) continue;
      const targets = entry.subtypes?.length ? entry.subtypes : [undefined];
      for (const subtype of targets) {
        const identity = lineIdentity(entry, subtype);
        if (existing[identity.clientKey]) continue;
        added[identity.clientKey] = { ...identity, qtyKg: null, fitForHumans: entry.fitAllowed };
      }
    }
    for (const line of Object.values(existing)) {
      if (line.source === "OVERPRODUCTION" && !line.fitForHumans) added[line.clientKey] = { ...line, fitForHumans: true };
    }
    if (Object.keys(added).length > 0) useMakeFoodCountStore.setState({ lines: { ...existing, ...added } });
  }, [taxonomy, sources]);

  // A server reload (409) replaces the lines: drop what was typed so the fields show the server copy.
  useEffect(() => {
    if (!conflictNotice) return;
    setTexts({});
    setErrors({});
  }, [conflictNotice]);

  // Leaving the page flushes the autosave.
  useEffect(() => () => void useMakeFoodCountStore.getState().flushNow(), []);

  const lineList = useMemo(() => Object.values(lines), [lines]);
  const totals = useMemo(() => computeTotals(lineList.filter((line) => sources.includes(line.source))), [lineList, sources]);
  const finished = useMemo(() => {
    const done = new Set<FoodSource>();
    for (const line of lineList) if ((line.qtyKg ?? 0) > 0) done.add(line.source);
    return done;
  }, [lineList]);

  const groups = useMemo(() => {
    const entries = taxonomy && current ? taxonomy.entries.filter((entry) => entry.source === current) : [];
    return entries.map((entry) => ({ key: entry.key, label: entry.label, dropdown: Boolean(entry.subtypes?.length), entries: [entry] }));
  }, [taxonomy, current]);

  const openForCurrent = current ? openGroups[current] ?? [] : [];
  const sourceErrors = useCallback((source: FoodSource) => Object.keys(errors).filter((key) => key.startsWith(`${source}:`)), [errors]);

  const changeSource = (next: FoodSource) => {
    if (next === current) return;
    void flushNow();
    selectSource(next);
    setActive(next);
    router.replace(`${bizPath(MFC_BASE)}/record?source=${next}`, { scroll: false });
  };

  const toggleGroup = (key: string) => {
    if (!current) return;
    setOpenGroups((previous) => {
      const open = previous[current] ?? [];
      return { ...previous, [current]: open.includes(key) ? open.filter((entry) => entry !== key) : [...open, key] };
    });
  };

  const onChangeQty = (identity: MfcLineIdentity, text: string) => {
    setTexts((previous) => ({ ...previous, [identity.clientKey]: text }));
    const parsed = parseQtyInput(text);
    if (isQtyParseError(parsed)) {
      setErrors((previous) => ({ ...previous, [identity.clientKey]: parsed.error }));
      return;
    }
    setErrors((previous) => {
      if (!(identity.clientKey in previous)) return previous;
      const rest = { ...previous };
      delete rest[identity.clientKey];
      return rest;
    });
    setLineQty(identity, parsed);
  };

  const goBack = () => {
    if (index > 0) {
      changeSource(sources[index - 1]);
      return;
    }
    void flushNow();
    router.push(bizPath(MFC_BASE));
  };

  const goNext = async () => {
    if (busy || !current) return;
    if (sourceErrors(current).length > 0) {
      setOpenGroups((previous) => ({ ...previous, [current]: groups.map((group) => group.key) }));
      return;
    }
    if (!isLast) {
      changeSource(sources[index + 1]);
      return;
    }
    setBusy(true);
    try {
      await flushNow(); // offline or failed: the draft stays in this browser and syncs later
    } finally {
      setBusy(false);
    }
    router.push(`${bizPath(MFC_BASE)}/summary`);
  };

  if (sources.length === 0 || !current || !meta) {
    return (
      <MfcEmpty
        icon="leaf-outline"
        title="No food sources chosen yet"
        body="Choose where your food waste came from, then record the quantities."
        action={<MfcCta label="Choose sources" arrow href={bizPath(MFC_BASE)} />}
      />
    );
  }

  const sourceKg = totals.bySource[current];
  const hasErrors = sourceErrors(current).length > 0;

  const rowProps = (identity: MfcLineIdentity) => ({
    identity,
    line: lines[identity.clientKey],
    text: texts[identity.clientKey],
    error: errors[identity.clientKey] ?? serverMessage(lockedLine, lines[identity.clientKey]),
    onChangeQty,
  });

  const renderEntry = (entry: TaxonomyEntry) => {
    const art = resolveMfcArt({ category: entry.key, iconKey: entry.listingIconKey });
    if (entry.subtypes?.length) {
      const groupKg = computeGroupKg(lineList, entry.source, entry.key);
      return (
        <div key={entry.key}>
          {entry.subtypes.map((subtype) => {
            const identity = lineIdentity(entry, subtype);
            return (
              <FoodRow
                key={identity.clientKey}
                {...rowProps(identity)}
                label={subtype.label}
                accessibleName={subtype.key === "other" ? `Other ${entry.label}` : subtype.label}
                art={resolveMfcArt({ category: entry.key, subtype: subtype.key, iconKey: subtype.listingIconKey })}
              />
            );
          })}
          <div className="mt-1 flex items-center rounded-lg px-3 py-2.5" style={{ backgroundColor: MFC.lilac }}>
            <span className="flex-1 truncate font-saveful-bold text-sm" style={{ color: MFC.ink }}>{`${entry.label} total`}</span>
            <span className="font-saveful-bold text-sm tabular-nums" style={{ color: MFC.ink }}>{`${formatKgDisplay(groupKg)} kg`}</span>
          </div>
        </div>
      );
    }
    const identity = lineIdentity(entry);
    const row = <FoodRow key={entry.key} {...rowProps(identity)} label={entry.label} accessibleName={entry.label} art={art} />;
    if (!entry.describable) return row;
    // "Other": an open field for what the food was. It also names the item if it is listed later.
    return (
      <div key={entry.key}>
        {row}
        <input
          value={lines[identity.clientKey]?.description ?? ""}
          onChange={(event) => setLineDescription(identity, event.target.value)}
          placeholder="What was it? e.g. sushi rolls"
          maxLength={taxonomy?.limits.maxDescriptionLength ?? 80}
          aria-label={`${entry.label}: what was it?`}
          className="mb-2 ml-[60px] h-10 w-[calc(100%-60px)] rounded-lg border bg-white px-3 font-saveful text-sm outline-none focus:ring-2"
          style={{ borderColor: MFC.inputBorder, color: MFC.ink }}
        />
      </div>
    );
  };

  const groupKgOf = (entries: TaxonomyEntry[]) =>
    entries.reduce((sum, entry) => {
      const keys = new Set((entry.subtypes?.length ? entry.subtypes : [undefined]).map((subtype) => lineIdentity(entry, subtype).clientKey));
      return sum + lineList.filter((line) => keys.has(line.clientKey)).reduce((t, line) => t + (line.qtyKg ?? 0), 0);
    }, 0);

  const pill = hasErrors
    ? { bg: "#FDECE8", dot: palette.danger, text: palette.danger, label: "Check quantities" }
    : finished.has(current)
      ? { bg: MFC.doneBg, dot: "#2E9E5B", text: MFC.greenText, label: `${formatKgDisplay(sourceKg)} kg recorded` }
      : { bg: "#F1EEF5", dot: "#B3A5C4", text: MFC.muted, label: "Not started" };

  return (
    <>
      {/* One page per source; the chips jump between them. */}
      <div ref={chipsRef} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {sources.map((source) => {
          const isCurrent = source === current;
          return (
            <span key={source} data-source={source} className="shrink-0">
              <MfcChip
                label={SOURCE_META[source].label}
                selected={isCurrent}
                done={finished.has(source)}
                leading={<MfcArt art={SOURCE_ART[source]} size={30} tile={false} />}
                onPress={() => changeSource(source)}
                ariaLabel={`${SOURCE_META[source].label}${finished.has(source) ? ", quantities entered" : ""}${isCurrent ? ", current source" : ""}`}
              />
            </span>
          );
        })}
      </div>

      <MfcPageTitle title={`Record ${meta.label}`} subtitle={current === "OVERPRODUCTION" ? MFC_OVERPRODUCTION_SUBTITLE : "Enter the food types and quantities."} />

      {conflictNotice ? (
        <MfcNotice tone="warn" icon="refresh-circle" title={conflictNotice}>
          <MfcCta label="OK" compact variant="secondary" onPress={dismissConflict} className="self-start" />
        </MfcNotice>
      ) : null}
      {syncStatus === "offline" ? <MfcNotice tone="muted" icon="cloud-offline-outline" title={MFC_OFFLINE_NOTICE.replace("this phone", "this browser")} /> : null}
      <BlockedDraftNotice onClosed={() => router.push(`${bizPath(MFC_BASE)}/records`)} />
      {lastError && syncStatus !== "offline" && !writeBlocked ? <MfcNotice tone="danger" title={lastError} /> : null}
      {lockedLine && lockedLine.lineId == null ? <MfcNotice tone="danger" title={lockedLine.message} /> : null}

      <section className="overflow-hidden rounded-2xl border bg-white" style={{ borderColor: hasErrors ? palette.danger : MFC.panelBorder }}>
        <div className="flex items-center gap-3 border-b p-4" style={{ borderColor: MFC.divider, backgroundColor: MFC.panel }}>
          <MfcArt art={SOURCE_ART[current]} size={60} tile={false} label={`${meta.label} illustration`} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-saveful-bold text-[17px]" style={{ color: MFC.ink }}>
              {meta.label}
            </p>
            <p className="line-clamp-2 font-saveful text-sm" style={{ color: MFC.muted }}>
              {meta.description}
            </p>
            <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5" style={{ backgroundColor: pill.bg }}>
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: pill.dot }} />
              <span className="font-saveful-semibold text-[12px]" style={{ color: pill.text }}>
                {pill.label}
              </span>
            </span>
          </div>
        </div>

        <div className="p-3 sm:p-4">
          {taxonomyLoading && groups.length === 0 ? (
            <MfcSkeleton lines={4} />
          ) : groups.length === 0 ? (
            <MfcEmpty
              icon="cloud-offline-outline"
              title="Couldn't load the food list"
              body="Check your connection and try again."
              action={
                <MfcCta
                  label="Try again"
                  variant="secondary"
                  onPress={() => {
                    setTaxonomyLoading(true);
                    void loadTaxonomy(true).finally(() => setTaxonomyLoading(false));
                  }}
                />
              }
            />
          ) : (
            <>
              <div className="flex items-center rounded-lg px-3 py-2" style={{ backgroundColor: MFC.tableHead }}>
                <span className="flex-1 font-saveful-bold text-[13px]" style={{ color: MFC.purple }}>
                  Food item
                </span>
                <span className="w-[104px] text-right font-saveful-bold text-[13px]" style={{ color: MFC.purple }}>
                  Quantity (kg)
                </span>
              </div>
              {groups.map((group) => {
                if (!group.dropdown) return <div key={group.key}>{group.entries.map(renderEntry)}</div>;
                const isOpen = openForCurrent.includes(group.key);
                const kg = groupKgOf(group.entries);
                const groupHasError = group.entries.some((entry) => Object.keys(errors).some((key) => key.startsWith(`${entry.source}:${entry.key}`)));
                return (
                  <div key={group.key} className="mt-2 overflow-hidden rounded-xl border" style={{ borderColor: isOpen ? MFC.purple : MFC.panelBorder }}>
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.key)}
                      aria-expanded={isOpen}
                      aria-label={`${group.label}, ${formatKgDisplay(kg)} kilograms`}
                      className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:brightness-[0.985]"
                      style={{ backgroundColor: isOpen ? MFC.lilac : MFC.white }}
                    >
                      <MfcArt art={resolveMfcArt({ category: group.entries[0].key, iconKey: group.entries[0].listingIconKey })} size={36} tile={false} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-saveful-bold text-[15px]" style={{ color: MFC.ink }}>
                          {group.label}
                        </span>
                        {group.entries.length === 1 && group.entries[0].subtypes?.length ? (
                          <span className="block truncate font-saveful text-[12px]" style={{ color: MFC.muted }}>
                            Enter each type separately
                          </span>
                        ) : null}
                      </span>
                      {groupHasError ? (
                        <Icon name="alert-circle" size={18} color={palette.danger} />
                      ) : kg > 0 ? (
                        <span className="rounded-full px-2 py-0.5 font-saveful-bold text-[12px] tabular-nums" style={{ backgroundColor: MFC.doneBg, color: MFC.greenText }}>
                          {`${formatKgDisplay(kg)} kg`}
                        </span>
                      ) : null}
                      <span className="flex h-7 w-7 items-center justify-center rounded-full" style={{ backgroundColor: isOpen ? MFC.purple : MFC.backPill }}>
                        <Icon name={isOpen ? "chevron-up" : "chevron-down"} size={16} color={isOpen ? "#fff" : MFC.purple} />
                      </span>
                    </button>
                    {isOpen ? <div className="border-t px-2 pb-2" style={{ borderColor: MFC.divider }}>{group.entries.map(renderEntry)}</div> : null}
                  </div>
                );
              })}
            </>
          )}

          <div className="mt-3 flex items-center rounded-lg px-3 py-3" style={{ backgroundColor: MFC.lilac }}>
            <span className="flex-1 font-saveful-bold text-sm" style={{ color: MFC.ink }}>{`Total ${meta.label}`}</span>
            <span className="font-saveful-bold text-base tabular-nums" style={{ color: MFC.ink }}>{`${formatKgDisplay(sourceKg)} kg`}</span>
          </div>
        </div>
      </section>

      {current === "OVERPRODUCTION" ? <MfcNotice tone="tint" title={MFC_OVERPRODUCTION_NOTICE} /> : null}
      {hasErrors ? <MfcNotice tone="danger" title="Fix the highlighted quantities to continue" /> : null}

      <MfcFooter>
        <MfcCta label="Back" icon="chevron-back" variant="secondary" onPress={goBack} />
        <MfcCta label={isLast ? "Review food summary" : "Next food source"} arrow onPress={() => void goNext()} loading={busy} className="flex-1" />
      </MfcFooter>
    </>
  );
}

function FoodRow({
  identity,
  label,
  accessibleName,
  art,
  line,
  text,
  error,
  onChangeQty,
}: {
  identity: MfcLineIdentity;
  label: string;
  accessibleName: string;
  art: MfcArtKey;
  line: MfcDraftLine | undefined;
  text: string | undefined;
  error: string | undefined;
  onChangeQty: (identity: MfcLineIdentity, text: string) => void;
}) {
  const value = text ?? (line?.qtyKg != null ? String(line.qtyKg) : "");
  return (
    <div className="border-b py-2 last:border-b-0" style={{ borderColor: MFC.divider }}>
      <div className="flex items-center gap-3 px-1">
        <MfcArt art={art} size={48} aspect={4 / 3} tile={false} />
        <span className="line-clamp-2 min-w-0 flex-1 font-saveful text-[15px]" style={{ color: MFC.ink }}>
          {label}
        </span>
        <input
          value={value}
          onChange={(event) => onChangeQty(identity, event.target.value)}
          onFocus={(event) => event.target.select()}
          inputMode="decimal"
          placeholder="0"
          maxLength={9}
          aria-label={`${accessibleName}, kilograms`}
          aria-invalid={Boolean(error)}
          className={cn("h-11 w-[72px] rounded-lg border bg-white px-2 text-right font-saveful-semibold text-[15px] tabular-nums outline-none focus:ring-2")}
          style={{ borderColor: error ? palette.danger : MFC.inputBorder, color: MFC.ink }}
        />
        <span className="w-6 font-saveful text-sm" style={{ color: MFC.ink }}>
          kg
        </span>
      </div>
      {error ? (
        <p role="alert" className="mt-1 pl-[64px] font-saveful text-[12px]" style={{ color: palette.danger }}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
