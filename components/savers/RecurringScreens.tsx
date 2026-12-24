"use client";

/**
 * Repeating listings in the browser (PF2 task 7; CONTRACT B.3 recurring rules, SPEC §5.8). No design: copy is
 * [DRAFT] in lib/savers/copy.ts `recurring`.
 * - RecurringRulesScreen: every rule at the current site → open one.
 * - RecurringRuleScreen: create from a listing (`/recurring/new?listing=<id>`) or edit a rule: days, window,
 *   food-date offset, auto-publish (needs the food-safety declaration, renewed every 7 days), renew, stop.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RepeatListingsToConfirm } from "@/components/savers/ConfirmRepeatListing";
import { SaversNav } from "@/components/savers/SaversNav";
import { useSaversWorkspace } from "@/components/savers/SaversWorkspace";
import {
  Checkbox,
  ChipGroup,
  ConfirmDialog,
  Field,
  SaversError,
  SaversLoading,
  SaversNotice,
  SaversPage,
  SaversSection,
  StatusPill,
  inputClass,
  useLoadEffect,
} from "@/components/savers/ui";
import { saversCopy } from "@/lib/savers/copy";
import { getSaversError, isWriteRefused, saversErrorMessage } from "@/lib/savers/errors";
import { publishErrorTarget } from "@/lib/savers/listingForm";
import type { ChipTone } from "@/lib/savers/listingStatus";
import {
  createIdempotencyKey,
  createRecurringRule,
  deleteRecurringRule,
  getListing,
  getRecurringRule,
  listRecurringRules,
  updateRecurringRule,
} from "@/lib/saversApi";
import { formatLocalDate, formatLocalTimeRange, formatMoney, formatWindow, localTimeInZone } from "@/lib/saversFormat";
import type { DayOfWeek, Paginated, RecurringRule, RecurringRuleRequest, SaversListing } from "@/lib/saversTypes";
import { useSiteSettings } from "@/components/savers/hooks";

/** [DRAFT] Browser-only labels (the app pauses from its own rule screen): for sign-off. */
export const RECURRING_WEB_COPY = { pause: "Pause repeat", resume: "Resume repeat" };

const WEEK: DayOfWeek[] = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
const PAGE_SIZE = 25;

/** Rule state: stopped, auto-publish blocked by an expired declaration, or repeating. */
export function ruleChip(rule: Pick<RecurringRule, "active" | "autoPublishBlocked">): { label: string; tone: ChipTone } {
  const c = saversCopy.recurring;
  if (!rule.active) return { label: c.paused, tone: "todo" };
  if (rule.autoPublishBlocked) return { label: c.renew, tone: "verify" };
  return { label: c.active, tone: "done" };
}

/** "Mon, Wed, Fri" in week order, whatever order the API sends. */
export function dayList(days: DayOfWeek[]): string {
  return WEEK.filter((d) => days.includes(d))
    .map((d) => saversCopy.recurring.dayNames[d] ?? d)
    .join(", ");
}

// ─── List ──────────────────────────────────────────────────────────────────────────────────────────

export function RecurringRulesScreen() {
  const ws = useSaversWorkspace();
  const c = saversCopy.recurring;
  const siteId = ws.currentSite?.siteId;
  const currency = ws.activation?.market.currency ?? null;
  const { timeZone } = useSiteSettings(siteId);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paginated<RecurringRule> | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    if (siteId == null) return;
    setData(null);
    setError(null);
    try {
      setData(await listRecurringRules({ siteId, page, pageSize: PAGE_SIZE }));
    } catch (err) {
      setError(err);
    }
  }, [siteId, page]);

  useLoadEffect(load);

  return (
    <SaversPage title={c.listTitle} subtitle={c.listIntro} back={{ href: ws.href("/listings"), label: saversCopy.header.back }}>
      <SaversNav />
      <RepeatListingsToConfirm siteId={siteId} timeZone={timeZone} />
      {error ? (
        <SaversError message={saversErrorMessage(error)} onRetry={() => void load()} />
      ) : !data ? (
        <SaversLoading rows={3} />
      ) : data.rows.length === 0 ? (
        <SaversNotice tone="info" title={c.listEmpty} />
      ) : (
        <SaversSection flush>
          <ul className="divide-y divide-[#EFEDE7]">
            {data.rows.map((r) => {
              const chip = ruleChip(r);
              return (
                <li key={r.id}>
                  <Link
                    href={ws.href(`/recurring/${encodeURIComponent(r.id)}`)}
                    className="flex items-center gap-4 px-5 py-4 hover:bg-[#FAF9F6]"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-savers-blue-tint text-savers-blue">
                      <Repeat className="h-5 w-5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-saveful-semibold text-[15px] text-[#1A1A1B]">{r.name}</span>
                      <span className="block font-saveful text-sm text-[#6B6A65]">
                        {dayList(r.daysOfWeek)} · {formatLocalTimeRange(`${r.windowStartLocal}-${r.windowEndLocal}`)}
                        {currency ? ` · ${formatMoney(r.saverPriceMinor, currency)}` : ""}
                      </span>
                      <span className="block font-saveful text-xs text-[#6B6A65]">
                        {r.autoPublish ? c.autoPublishOn : c.autoPublishOff}
                      </span>
                    </span>
                    <StatusPill tone={chip.tone}>{chip.label}</StatusPill>
                    <ChevronRight className="h-5 w-5 text-[#9A988F]" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        </SaversSection>
      )}
      {data && data.pagination.totalPages > 1 ? (
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            ‹
          </Button>
          <span className="font-saveful text-sm text-[#4F4E4A]">
            {page} / {data.pagination.totalPages}
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={page >= data.pagination.totalPages}
            onClick={() => setPage(page + 1)}
          >
            ›
          </Button>
        </div>
      ) : null}
    </SaversPage>
  );
}

// ─── Create / edit ─────────────────────────────────────────────────────────────────────────────────

/** A rule body from a listing (the browser's "Repeat this listing" starts from an existing listing). */
export function ruleFromListing(
  l: SaversListing,
  choice: { days: DayOfWeek[]; start: string; end: string; offsetDays: number; autoPublish: boolean },
): RecurringRuleRequest {
  return {
    siteId: l.siteId,
    productId: l.productId,
    kind: l.kind,
    name: l.name,
    description: l.description,
    categoryKey: l.categoryKey,
    foodType: l.foodType,
    imageUrl: l.imageUrl,
    allergens: l.allergens,
    mayContainAllergens: l.mayContainAllergens,
    dietary: l.dietary,
    typicalContents: l.kind === "BAG" ? l.typicalContents : [],
    storage: l.storage,
    instructions: l.instructions,
    referencePriceMinor: l.referencePriceMinor,
    saverPriceMinor: l.saverPriceMinor,
    quantityTotal: l.quantityTotal,
    maxPerCustomer: l.maxPerCustomer,
    foodDateType: l.foodDateType,
    ...(l.foodDateType !== "NOT_APPLICABLE" ? { foodDateOffsetDays: choice.offsetDays } : {}),
    ...(l.foodDateTime ? { foodDateTime: l.foodDateTime } : {}),
    daysOfWeek: choice.days,
    windowStartLocal: choice.start,
    windowEndLocal: choice.end,
    autoPublish: choice.autoPublish,
  };
}

export function RecurringRuleScreen({ ruleId }: { ruleId?: string }) {
  const ws = useSaversWorkspace();
  const router = useRouter();
  const search = useSearchParams();
  const listingId = ruleId ? null : search.get("listing");
  const c = saversCopy.recurring;

  const [rule, setRule] = useState<RecurringRule | null>(null);
  const [listing, setListing] = useState<SaversListing | null>(null);
  const [days, setDays] = useState<DayOfWeek[]>([]);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [offset, setOffset] = useState("0");
  const [autoPublish, setAutoPublish] = useState(false);
  const [declared, setDeclared] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [confirmStop, setConfirmStop] = useState(false);
  const [key, setKey] = useState(createIdempotencyKey);
  const { timeZone } = useSiteSettings(listing?.siteId ?? rule?.siteId);

  const applyRule = (r: RecurringRule) => {
    setRule(r);
    setDays(r.daysOfWeek);
    setStart(r.windowStartLocal);
    setEnd(r.windowEndLocal);
    setOffset(String(r.foodDateOffsetDays));
    setAutoPublish(r.autoPublish);
    setDeclared(false);
  };

  useEffect(() => {
    if (ruleId) {
      getRecurringRule(ruleId).then(applyRule).catch(setLoadError);
    } else if (listingId) {
      getListing(listingId).then(setListing).catch(setLoadError);
    }
  }, [ruleId, listingId]);

  // Start from the listing's own window, in the site's time (once, adjusting state during render).
  const [windowFilled, setWindowFilled] = useState(false);
  if (!windowFilled && listing && timeZone) {
    setWindowFilled(true);
    if (!start && !end) {
      setStart(localTimeInZone(listing.collectionStart, timeZone));
      setEnd(localTimeInZone(listing.collectionEnd, timeZone));
    }
  }

  const termsVersion = ws.activation?.termsVersion;
  const declaration = autoPublish && declared && termsVersion ? { declarationAccepted: true, termsVersion } : {};
  const valid =
    days.length > 0 &&
    Boolean(start && end) &&
    (!autoPublish || declared || Boolean(rule && rule.autoPublish && !rule.autoPublishBlocked));
  const canWrite = !ws.readOnly;

  const onFail = (e: unknown) => {
    if (isWriteRefused(e)) {
      ws.setReadOnly(true);
      setError(saversCopy.activation.readOnly);
      return;
    }
    const err = getSaversError(e);
    if (err.code === "SAVERS_IDEMPOTENCY_CONFLICT") setKey(createIdempotencyKey());
    setError(err.code ? publishErrorTarget(err.code, err.details).message : saversErrorMessage(e));
  };

  const save = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const offsetDays = Math.min(30, Math.max(0, Number(offset) || 0));
    try {
      if (rule) {
        applyRule(
          await updateRecurringRule(rule.id, {
            daysOfWeek: days,
            windowStartLocal: start,
            windowEndLocal: end,
            foodDateOffsetDays: offsetDays,
            autoPublish,
            ...declaration,
          }),
        );
        setNotice(c.saved);
      } else if (listing && timeZone) {
        const body = { ...ruleFromListing(listing, { days, start, end, offsetDays, autoPublish }), ...declaration };
        const created = await createRecurringRule(body, key);
        router.replace(ws.href(`/recurring/${encodeURIComponent(created.id)}`));
      }
    } catch (e) {
      onFail(e);
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async () => {
    if (!rule || busy) return;
    setBusy(true);
    setError(null);
    try {
      applyRule(await updateRecurringRule(rule.id, { active: !rule.active }));
      setNotice(c.saved);
    } catch (e) {
      onFail(e);
    } finally {
      setBusy(false);
    }
  };

  const renew = async () => {
    if (!rule || !termsVersion || busy) return;
    setBusy(true);
    setError(null);
    try {
      applyRule(await updateRecurringRule(rule.id, { declarationAccepted: true, termsVersion }));
      setNotice(c.renewed);
    } catch (e) {
      onFail(e);
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    if (!rule || busy) return;
    setBusy(true);
    try {
      await deleteRecurringRule(rule.id);
      router.push(ws.href("/recurring"));
    } catch (e) {
      setConfirmStop(false);
      onFail(e);
      setBusy(false);
    }
  };

  const back = { href: ws.href("/recurring"), label: saversCopy.header.back };
  if ((ruleId && !rule) || (listingId && !listing) || (!ruleId && !listingId)) {
    return (
      <SaversPage title={c.title} back={back} width="narrow">
        {loadError ? (
          <SaversError message={saversErrorMessage(loadError)} />
        ) : !ruleId && !listingId ? (
          <SaversNotice tone="info" title={c.listEmpty} />
        ) : (
          <SaversLoading rows={3} />
        )}
      </SaversPage>
    );
  }

  const name = rule?.name ?? listing?.name ?? "";
  const tz = rule?.siteTimezone ?? timeZone;

  return (
    <SaversPage title={c.title} subtitle={c.intro} back={back} width="narrow">
      {notice ? <SaversNotice tone="success" title={notice} /> : null}
      {error ? <SaversNotice tone="danger" title={error} /> : null}
      {rule?.autoPublishBlocked ? (
        <SaversNotice
          tone="warning"
          title={c.blocked}
          action={
            <Button type="button" size="sm" disabled={busy || !canWrite} onClick={() => void renew()}>
              {c.renew}
            </Button>
          }
        />
      ) : null}

      <SaversSection>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-saveful-bold text-lg text-[#1A1A1B]">{name}</p>
          {rule ? <StatusPill tone={ruleChip(rule).tone}>{ruleChip(rule).label}</StatusPill> : null}
        </div>
        {rule?.nextOccurrence && tz ? (
          <p className="mt-1 font-saveful text-sm text-[#6B6A65]">
            {c.next(
              `${formatLocalDate(rule.nextOccurrence.date)}, ${formatWindow(rule.nextOccurrence.collectionStart, rule.nextOccurrence.collectionEnd, tz, { withDay: false })}`,
            )}
          </p>
        ) : null}
      </SaversSection>

      <SaversSection>
        <form
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <ChipGroup
            label={c.days}
            options={WEEK.map((d) => ({ key: d, label: c.dayNames[d] }))}
            value={days}
            onToggle={(d) => setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : WEEK.filter((x) => x === d || prev.includes(x))))}
          />
          <Field label={c.window} required hint={start && end ? formatLocalTimeRange(`${start}-${end}`) : undefined}>
            <div className="flex items-center gap-2">
              <input type="time" className={inputClass} value={start} onChange={(e) => setStart(e.target.value)} aria-label={saversCopy.listing.windowStart} />
              <span className="font-saveful text-sm text-[#6B6A65]">–</span>
              <input type="time" className={inputClass} value={end} onChange={(e) => setEnd(e.target.value)} aria-label={saversCopy.listing.windowEnd} />
            </div>
          </Field>
          <Field label={c.foodDateOffset} optional="" htmlFor="rule-offset">
            <input
              id="rule-offset"
              className={`${inputClass} max-w-24`}
              inputMode="numeric"
              value={offset}
              onChange={(e) => setOffset(e.target.value.replace(/\D/g, "").slice(0, 2))}
            />
          </Field>
          <div className="flex flex-col gap-3 rounded-2xl border border-[#E7E4DC] p-4">
            <Checkbox checked={autoPublish} onChange={setAutoPublish} label={c.autoPublish} hint={c.autoPublishHint} />
            {autoPublish ? <Checkbox checked={declared} onChange={setDeclared} label={c.declaration} /> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={!valid || busy || !canWrite}>
              {c.save}
            </Button>
            {rule ? (
              <Button type="button" variant="secondary" disabled={busy || !canWrite} onClick={() => void toggleActive()}>
                {rule.active ? RECURRING_WEB_COPY.pause : RECURRING_WEB_COPY.resume}
              </Button>
            ) : null}
            {rule ? (
              <Button type="button" variant="secondary" disabled={busy || !canWrite} onClick={() => setConfirmStop(true)}>
                {c.delete}
              </Button>
            ) : null}
          </div>
        </form>
      </SaversSection>

      <ConfirmDialog
        open={confirmStop}
        title={c.deleteTitle}
        body={c.deleteBody}
        confirmLabel={c.deleteConfirm}
        cancelLabel={c.cancel}
        danger
        busy={busy}
        onConfirm={() => void stop()}
        onClose={() => setConfirmStop(false)}
      />
    </SaversPage>
  );
}
