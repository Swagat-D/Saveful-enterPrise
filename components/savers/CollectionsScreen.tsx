"use client";

/**
 * Collections in the browser (PF2 task 4; CONTRACT B.5): B11 board, B11.1 after the window, B12 preparation,
 * B13 code entry, B14 confirm handover, B15 complete. Copy from the B11–B15 design HTML; strings with no design
 * come from lib/savers/copy.ts. The board re-fetches every 15 s while the tab is visible; counts are the server's.
 */
import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, ChevronRight, ClipboardList, Clock, KeyRound, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SaversNav } from "@/components/savers/SaversNav";
import { useSaversWorkspace } from "@/components/savers/SaversWorkspace";
import {
  ConfirmDialog,
  SaversError,
  SaversLoading,
  SaversNotice,
  SaversPage,
  SaversSection,
  StatusPill,
  inputClass,
  usePolling,
  useLoadEffect,
} from "@/components/savers/ui";
import { collectionErrorMessage } from "@/lib/savers/collectionErrors";
import { COLLECTIONS_POLL_MS } from "@/lib/savers/collections";
import { saversCopy } from "@/lib/savers/copy";
import { isWriteRefused, saversErrorMessage } from "@/lib/savers/errors";
import {
  allowLate,
  createIdempotencyKey,
  getCollections,
  getPreparation,
  handOver,
  verifyCode,
} from "@/lib/saversApi";
import { formatInZone, formatLocalDate, formatWindow, localDateInZone } from "@/lib/saversFormat";
import type {
  AllowLateMinutes,
  CollectionsView,
  OrderLineSummary,
  PreparationSummary,
  VerifiedOrder,
} from "@/lib/saversTypes";
import { cn } from "@/lib/utils";

/** Design text (B11, B11.1, B12, B13, B14, B15). */
export const B11 = {
  title: "Collections",
  intro: "Customers show their live order, then swipe once they have their food.",
  justCollected: "Just collected",
  swipedAt: (time: string) => `Customer swiped at ${time}`,
  awaiting: "Awaiting collection",
  orders: (n: number) => (n === 1 ? "1 order" : `${n} orders`),
  paid: "Paid",
  prep: "Preparation Summary",
  prepLine: (orders: number, items: number) =>
    `${orders} ${orders === 1 ? "order" : "orders"}, ${items} ${items === 1 ? "item" : "items"} to prepare`,
  after: "After the window",
  afterLine: "Late arrivals and no-shows",
  enterCode: "Customer can’t swipe? Enter code",
};
export const B11_1 = {
  title: "After the window",
  grace: "Grace period",
  minLeft: (n: number) => `${n} min left`,
  notYet: "Not collected yet. You can let them collect late.",
  allowLate: "Allow late collection",
  noShows: "No-shows",
  noShowLine: "Not collected within 30 minutes. The code no longer works. Payment kept, so you’re still paid.",
  info: "No-shows aren’t counted as food saved. Only relist or donate food that’s still safe.",
  relist: (n: number) => `Relist or donate ${n} ${n === 1 ? "item" : "items"}`,
};
export const B12 = {
  title: "Preparation Summary",
  intro: "What to have ready for paid orders.",
  orders: "Orders",
  items: "Items",
  windowItems: (n: number) => (n === 1 ? "1 item" : `${n} items`),
  back: "Back to Collections",
};
export const B13 = {
  title: "Enter collection code",
  intro: "Use this only if the customer can’t swipe in their Saveful app.",
  helper: "Six-digit code from the customer’s order",
  verify: "Verify Code",
  how: "How collection normally works",
  steps: ["Customer shows you their live order.", "You hand over the food.", "Customer swipes to confirm. Done."],
  note: "Verifying a code does not complete the collection. You’ll confirm handover next.",
};
export const B14 = {
  title: "Confirm Handover",
  verified: "Order verified",
  ready: "Paid and ready for collection",
  qty: (n: number) => `Qty ${n}`,
  order: (ref: string) => `Order ${ref}`,
  collectAt: "Collect at",
  window: "Collection window",
  warning: "Hand the food to the customer first, then confirm. This can’t be undone.",
  confirm: "Confirm Handover",
  cancel: "Cancel",
};
export const B15 = {
  title: "Collection Complete",
  done: (ref: string) => `Order ${ref} has been collected.`,
  collectedAt: "Collected at",
  today: (time: string) => `Today, ${time}`,
  payment: "Your payment has been started.",
  receipt: "We’ve asked the customer to confirm receipt in their Saveful app.",
  back: "Back to Today’s Collections",
};

const LATE_OPTIONS: AllowLateMinutes[] = [15, 30, 60];

export const linesText = (lines: OrderLineSummary[]) => lines.map((l) => `${l.name} × ${l.quantity}`).join(", ");

/** Whole minutes left until `endsAt` (rounded up, never below 0). */
export function graceMinutesLeft(endsAt: string, now: number): number {
  return Math.max(0, Math.ceil((new Date(endsAt).getTime() - now) / 60_000));
}

function RefChip({ shortRef }: { shortRef: string }) {
  return (
    <span className="inline-flex shrink-0 items-center rounded-lg bg-savers-blue-tint px-2 py-1 font-saveful-bold text-sm text-savers-blue">
      {shortRef}
    </span>
  );
}

function LinkRow({ href, icon, title, line }: { href: string; icon: ReactNode; title: string; line: string }) {
  return (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-2xl border border-[#E7E4DC] bg-white p-4 transition hover:border-savers-blue"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-savers-blue-tint text-savers-blue">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-saveful-semibold text-[15px] text-[#1A1A1B]">{title}</span>
        <span className="block font-saveful text-sm text-[#6B6A65]">{line}</span>
      </span>
      <ChevronRight className="h-5 w-5 text-[#9A988F]" aria-hidden />
    </Link>
  );
}

/** Loads the collections view for the current site, re-fetching every 15 s. */
function useCollections(date: string | null) {
  const ws = useSaversWorkspace();
  const siteId = ws.currentSite?.siteId ?? null;
  // Tagged with its site + date, so another day's board is never shown while the next load runs.
  const key = `${siteId}|${date ?? ""}`;
  const [state, setState] = useState<{ key: string; view: CollectionsView | null; error: unknown } | null>(null);

  const refresh = useCallback(async () => {
    if (siteId == null) return;
    const k = `${siteId}|${date ?? ""}`;
    try {
      const next = await getCollections({ siteId, ...(date ? { date } : {}) });
      setState({ key: k, view: next, error: null });
    } catch (err) {
      setState((prev) => ({ key: k, view: prev?.key === k ? prev.view : null, error: err }));
    }
  }, [siteId, date]);

  useLoadEffect(refresh);
  const current = state?.key === key ? state : null;
  const view = current?.view ?? null;
  const error = current?.error ?? null;
  usePolling(() => void refresh(), COLLECTIONS_POLL_MS, siteId != null);
  return { view, error, refresh, siteId };
}

// ─── B11 + B11.1 ───────────────────────────────────────────────────────────────────────────────────

/** [DRAFT] Browser-only: the portal board takes a date (PF2 task 4: "for a site + date"). */
export const COLLECTIONS_WEB_COPY = { date: "Date", today: "Today" };

export function CollectionsScreen() {
  const ws = useSaversWorkspace();
  const router = useRouter();
  const params = useSearchParams();
  const date = params.get("date");
  const setDate = (next: string | null) => {
    const q = new URLSearchParams(params.toString());
    if (next) q.set("date", next);
    else q.delete("date");
    router.replace(`${ws.href("/collections")}${q.toString() ? `?${q}` : ""}`);
  };
  const { view, error, refresh } = useCollections(date);
  const site = ws.currentSite?.name ?? "";

  if (!ws.currentSite && !ws.loading) {
    return (
      <SaversPage title={B11.title} subtitle={B11.intro}>
        <SaversNav />
        <SaversNotice tone="info" title={saversCopy.collections.noOrders} />
      </SaversPage>
    );
  }

  return (
    <SaversPage title={B11.title} subtitle={B11.intro} width="wide">
      <SaversNav />
      {!view ? (
        error ? (
          <SaversError message={saversErrorMessage(error)} onRetry={() => void refresh()} />
        ) : (
          <SaversLoading rows={4} />
        )
      ) : (
        <CollectionsBoard view={view} site={site} date={date} setDate={setDate} refresh={refresh} />
      )}
    </SaversPage>
  );
}

function CollectionsBoard({
  view,
  site,
  date,
  setDate,
  refresh,
}: {
  view: CollectionsView;
  site: string;
  date: string | null;
  setDate: (next: string | null) => void;
  refresh: () => Promise<void>;
}) {
  const ws = useSaversWorkspace();
  const tz = view.siteTimezone;
  const today = localDateInZone(new Date(), tz);
  const day = date ?? today;
  const dayLabel = formatLocalDate(day, false);
  const nothing = view.awaiting.length === 0 && view.justCollected.length === 0;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex min-w-0 flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-saveful-semibold text-sm text-[#4F4E4A]">
            {site} <span className="text-[#9A988F]">·</span> {dayLabel}
          </p>
          <div className="flex items-center gap-2">
            <label className="font-saveful text-sm text-[#6B6A65]" htmlFor="collections-date">
              {COLLECTIONS_WEB_COPY.date}
            </label>
            <input
              id="collections-date"
              type="date"
              className={cn(inputClass, "w-auto")}
              value={day}
              onChange={(e) => setDate(e.target.value && e.target.value !== today ? e.target.value : null)}
            />
            {date && date !== today ? (
              <Button type="button" variant="secondary" size="sm" onClick={() => setDate(null)}>
                {COLLECTIONS_WEB_COPY.today}
              </Button>
            ) : null}
          </div>
        </div>

        {view.justCollected.length > 0 ? (
          <SaversSection title={B11.justCollected} flush>
            <ul className="divide-y divide-[#EFEDE7]">
              {view.justCollected.map((o) => (
                <li key={o.orderId} className="flex items-center gap-3 px-5 py-3.5">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-savers-green" aria-hidden />
                  <div className="min-w-0">
                    <p className="font-saveful-semibold text-[15px] text-[#1A1A1B]">
                      {o.shortRef} {linesText(o.lines)}
                    </p>
                    <p className="font-saveful text-sm text-[#6B6A65]">
                      {o.method === "RETAILER_CODE"
                        ? saversCopy.collections.handedOverAt(formatInZone(o.collectedAt, tz, "time"))
                        : B11.swipedAt(formatInZone(o.collectedAt, tz, "time"))}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </SaversSection>
        ) : null}

        <SaversSection
          title={B11.awaiting}
          action={<span className="font-saveful-semibold text-sm text-[#4F4E4A]">{B11.orders(view.counts.awaitingOrders)}</span>}
          flush
        >
          {nothing ? (
            <p className="px-5 py-6 font-saveful text-sm text-[#6B6A65]">{saversCopy.collections.noOrders}</p>
          ) : view.awaiting.length === 0 ? null : (
            <div className="divide-y divide-[#EFEDE7]">
              {view.awaiting.map((g) => (
                <div key={g.windowStart}>
                  <div className="flex items-center justify-between bg-[#FAF9F6] px-5 py-2.5">
                    <span className="font-saveful-semibold text-sm text-[#1A1A1B]">
                      {formatWindow(g.windowStart, g.windowEnd, tz, { withDay: false })}
                    </span>
                    <span className="font-saveful text-sm text-[#6B6A65]">{B11.orders(g.orders.length)}</span>
                  </div>
                  <ul className="divide-y divide-[#EFEDE7]">
                    {g.orders.map((o) => (
                      <li key={o.orderId} className="flex items-center gap-3 px-5 py-3">
                        <RefChip shortRef={o.shortRef} />
                        <span className="min-w-0 flex-1 font-saveful text-[15px] text-[#1A1A1B]">{linesText(o.lines)}</span>
                        <StatusPill tone="done">{o.paymentStatus === "PAID" ? B11.paid : o.paymentStatus}</StatusPill>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </SaversSection>

        <AfterWindow view={view} refresh={refresh} />
      </div>

      <aside className="flex flex-col gap-3">
        <LinkRow
          href={ws.href("/collections/verify")}
          icon={<KeyRound className="h-5 w-5" aria-hidden />}
          title={B11.enterCode}
          line={B13.intro}
        />
        <LinkRow
          href={ws.href(`/collections/preparation${date ? `?date=${date}` : ""}`)}
          icon={<ClipboardList className="h-5 w-5" aria-hidden />}
          title={B11.prep}
          line={B11.prepLine(view.counts.awaitingOrders, view.counts.itemsToPrepare)}
        />
        <LinkRow
          href={ws.href("/issues")}
          icon={<MessageCircle className="h-5 w-5" aria-hidden />}
          title={saversCopy.issues.linkTitle}
          line={saversCopy.issues.linkLine}
        />
      </aside>
    </div>
  );
}

function AfterWindow({ view, refresh }: { view: CollectionsView; refresh: () => Promise<void> }) {
  const ws = useSaversWorkspace();
  const tz = view.siteTimezone;
  const { inGrace, noShows } = view.afterWindow;
  const [now, setNow] = useState(() => Date.now());
  const [choosingFor, setChoosingFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "info" | "danger"; text: string } | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const allow = async (orderId: string, minutes: AllowLateMinutes) => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await allowLate(orderId, { minutes });
      setChoosingFor(null);
      setMessage({ tone: "info", text: saversCopy.collections.lateUntil(formatInZone(res.lateUntil, tz, "time")) });
    } catch (err) {
      if (isWriteRefused(err)) ws.setReadOnly(true);
      setMessage({
        tone: "danger",
        text: isWriteRefused(err) ? saversCopy.activation.readOnly : collectionErrorMessage(err, tz),
      });
    } finally {
      await refresh();
      setBusy(false);
    }
  };

  const soonest = inGrace.map((o) => o.graceEndsAt).sort()[0];
  const left = soonest ? graceMinutesLeft(soonest, now) : 0;
  // A unit count to label the button, not money.
  const noShowItems = noShows.reduce((n, o) => n + o.lines.reduce((m, l) => m + l.quantity, 0), 0);

  return (
    <SaversSection title={B11.after} action={<span className="font-saveful text-sm text-[#6B6A65]">{B11.afterLine}</span>}>
      <div className="flex flex-col gap-4">
        {message ? <SaversNotice tone={message.tone} title={message.text} /> : null}
        {inGrace.length === 0 && noShows.length === 0 ? (
          <p className="font-saveful text-sm text-[#6B6A65]">{saversCopy.collections.nothingAfterWindow}</p>
        ) : null}

        {inGrace.length > 0 ? (
          <div className="overflow-hidden rounded-2xl border border-[#E7E4DC]">
            <div className="flex items-center gap-2 bg-savers-orange-tint px-4 py-3">
              <Clock className="h-5 w-5 text-[#8A4B00]" aria-hidden />
              <span className="flex-1 font-saveful-bold text-[15px] text-[#1A1A1B]">{B11_1.grace}</span>
              <span data-testid="savers-grace-left" className="font-saveful-semibold text-sm text-[#8A4B00]">
                {left > 0 ? B11_1.minLeft(left) : saversCopy.collections.graceOver}
              </span>
            </div>
            <ul className="divide-y divide-[#EFEDE7]">
              {inGrace.map((o) => (
                <li key={o.orderId} className="flex flex-col gap-3 p-4">
                  <div className="flex items-center gap-3">
                    <RefChip shortRef={o.shortRef} />
                    <div className="min-w-0">
                      <p className="font-saveful-semibold text-[15px] text-[#1A1A1B]">{linesText(o.lines)}</p>
                      <p className="font-saveful text-sm text-[#6B6A65]">{B11_1.notYet}</p>
                    </div>
                  </div>
                  {choosingFor === o.orderId ? (
                    <div className="flex flex-col gap-2">
                      <p className="font-saveful-semibold text-sm text-[#1A1A1B]">{saversCopy.collections.allowLateTitle}</p>
                      <div className="flex gap-2">
                        {LATE_OPTIONS.map((m) => (
                          <Button
                            key={m}
                            type="button"
                            variant="secondary"
                            disabled={busy}
                            onClick={() => void allow(o.orderId, m)}
                          >
                            {saversCopy.collections.minutes(m)}
                          </Button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="secondary"
                      className="w-fit"
                      disabled={ws.readOnly || left === 0}
                      onClick={() => setChoosingFor(o.orderId)}
                    >
                      {B11_1.allowLate}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {noShows.length > 0 ? (
          <div className="overflow-hidden rounded-2xl border border-[#E7E4DC]">
            <div className="flex items-center gap-2 bg-[#F9DEDC] px-4 py-3">
              <span className="flex-1 font-saveful-bold text-[15px] text-[#1A1A1B]">{B11_1.noShows}</span>
              <span className="font-saveful-semibold text-sm text-savers-red">{B11.orders(noShows.length)}</span>
            </div>
            <ul className="divide-y divide-[#EFEDE7]">
              {noShows.map((o) => (
                <li key={o.orderId} className="flex items-center gap-3 p-4">
                  <RefChip shortRef={o.shortRef} />
                  <div className="min-w-0">
                    <p className="font-saveful-semibold text-[15px] text-[#1A1A1B]">{linesText(o.lines)}</p>
                    <p className="font-saveful text-sm text-[#6B6A65]">{B11_1.noShowLine}</p>
                  </div>
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-3 border-t border-[#EFEDE7] p-4">
              <p className="font-saveful text-sm text-[#4F4E4A]">{B11_1.info}</p>
              <Link
                href={ws.href("/listings")}
                className="inline-flex w-fit items-center rounded-full bg-savers-green px-4 py-2 font-saveful-semibold text-sm text-white hover:brightness-110"
              >
                {B11_1.relist(noShowItems)}
              </Link>
            </div>
          </div>
        ) : null}
      </div>
    </SaversSection>
  );
}

// ─── B12 ───────────────────────────────────────────────────────────────────────────────────────────

export function PreparationScreen() {
  const ws = useSaversWorkspace();
  const params = useSearchParams();
  const date = params.get("date");
  const siteId = ws.currentSite?.siteId ?? null;
  const [summary, setSummary] = useState<PreparationSummary | null>(null);
  const [tz, setTz] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    if (siteId == null) return;
    setError(null);
    try {
      const q = { siteId, ...(date ? { date } : {}) };
      // The preparation summary has no timezone; the collections view carries the site's.
      const [prep, view] = await Promise.all([getPreparation(q), getCollections(q)]);
      setSummary(prep);
      setTz(view.siteTimezone);
    } catch (err) {
      setError(err);
    }
  }, [siteId, date]);

  useLoadEffect(load);
  usePolling(() => void load(), COLLECTIONS_POLL_MS, siteId != null);

  const back = { href: ws.href(`/collections${date ? `?date=${date}` : ""}`), label: B12.back };
  return (
    <SaversPage title={B12.title} subtitle={B12.intro} back={back} width="narrow">
      {error ? (
        <SaversError message={saversErrorMessage(error)} onRetry={() => void load()} />
      ) : !summary || !tz ? (
        <SaversLoading rows={3} />
      ) : (
        <>
          <p className="font-saveful-semibold text-sm text-[#4F4E4A]">
            {ws.currentSite?.name} <span className="text-[#9A988F]">·</span>{" "}
            {formatLocalDate(date ?? localDateInZone(new Date(), tz), false)}
          </p>
          <div className="grid grid-cols-2 gap-3">
            {[
              [summary.orders, B12.orders],
              [summary.items, B12.items],
            ].map(([n, label]) => (
              <div key={label} className="rounded-2xl border border-[#E7E4DC] bg-white p-4">
                <p className="font-saveful-bold text-3xl text-savers-blue">{n}</p>
                <p className="font-saveful text-sm text-[#6B6A65]">{label}</p>
              </div>
            ))}
          </div>
          {summary.windows.length === 0 ? (
            <SaversNotice tone="info" title={saversCopy.collections.noOrders} />
          ) : (
            summary.windows.map((w) => (
              <SaversSection
                key={w.windowStart}
                title={formatWindow(w.windowStart, w.windowEnd, tz, { withDay: false })}
                action={<span className="font-saveful text-sm text-[#6B6A65]">{B12.windowItems(w.items)}</span>}
                flush
              >
                <ul className="divide-y divide-[#EFEDE7]">
                  {w.products.map((p) => (
                    <li key={p.name} className="flex items-center justify-between px-5 py-3">
                      <span className="font-saveful text-[15px] text-[#1A1A1B]">{p.name}</span>
                      <span className="font-saveful-bold text-[15px] text-[#1A1A1B]">× {p.quantity}</span>
                    </li>
                  ))}
                </ul>
              </SaversSection>
            ))
          )}
          <Link href={back.href} className="w-fit font-saveful-semibold text-sm text-savers-blue hover:underline">
            {B12.back}
          </Link>
        </>
      )}
    </SaversPage>
  );
}

// ─── B13 → B14 → B15 ───────────────────────────────────────────────────────────────────────────────

type Step =
  | { kind: "code" }
  | { kind: "handover"; order: VerifiedOrder; timeZone: string | null }
  | { kind: "done"; order: VerifiedOrder; collectedAt: string; timeZone: string | null };

export function VerifyCodeScreen() {
  const ws = useSaversWorkspace();
  const router = useRouter();
  const siteId = ws.currentSite?.siteId ?? null;
  const site = ws.currentSite?.name ?? "";
  const [code, setCode] = useState("");
  const [step, setStep] = useState<Step>({ kind: "code" });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [timeZone, setTimeZone] = useState<string | null>(null);
  const [handoverKey, setHandoverKey] = useState(createIdempotencyKey);
  const [confirmOpen, setConfirmOpen] = useState(false);

  // The site timezone (for "locked until" and the window) comes from the collections view.
  useEffect(() => {
    if (siteId == null) return;
    getCollections({ siteId })
      .then((v) => setTimeZone(v.siteTimezone))
      .catch(() => setTimeZone(null));
  }, [siteId]);

  const back = { href: ws.href("/collections"), label: B12.back };

  const verify = async () => {
    if (busy || siteId == null || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setProblem(null);
    try {
      const order = await verifyCode({ siteId, code });
      setHandoverKey(createIdempotencyKey());
      setStep({ kind: "handover", order, timeZone });
    } catch (err) {
      if (isWriteRefused(err)) ws.setReadOnly(true);
      setProblem(isWriteRefused(err) ? saversCopy.activation.readOnly : collectionErrorMessage(err, timeZone));
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    if (step.kind !== "handover" || busy || siteId == null) return;
    setBusy(true);
    setProblem(null);
    try {
      const res = await handOver(step.order.orderId, { siteId }, handoverKey);
      setConfirmOpen(false);
      setStep({ kind: "done", order: step.order, collectedAt: res.collectedAt, timeZone: step.timeZone });
    } catch (err) {
      setConfirmOpen(false);
      setProblem(collectionErrorMessage(err, step.timeZone));
    } finally {
      setBusy(false);
    }
  };

  if (step.kind === "code") {
    return (
      <SaversPage title={B13.title} subtitle={B13.intro} back={back} width="narrow">
        <SaversSection>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void verify();
            }}
          >
            <label className="flex flex-col gap-2">
              <span className="font-saveful-semibold text-sm text-[#1A1A1B]">{B13.helper}</span>
              <input
                className={cn(inputClass, "max-w-xs text-center font-saveful-bold text-2xl tracking-[0.5em]")}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                  setProblem(null);
                }}
                aria-label={B13.helper}
              />
            </label>
            {problem ? <SaversNotice tone="danger" title={problem} /> : null}
            <Button type="submit" className="w-fit" disabled={busy || code.length !== 6 || ws.readOnly || siteId == null}>
              {B13.verify}
            </Button>
          </form>
        </SaversSection>
        <SaversSection title={B13.how}>
          <ol className="flex flex-col gap-3">
            {B13.steps.map((s, i) => (
              <li key={s} className="flex items-center gap-3 font-saveful text-[15px] text-[#1A1A1B]">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-savers-blue-tint font-saveful-bold text-sm text-savers-blue">
                  {i + 1}
                </span>
                {s}
              </li>
            ))}
          </ol>
        </SaversSection>
        <SaversNotice tone="info" title={B13.note} />
      </SaversPage>
    );
  }

  const o = step.order;
  const tz = step.timeZone;
  const units = o.lines.reduce((n, l) => n + l.quantity, 0);
  const summary = (
    <SaversSection>
      <div className="flex flex-col gap-4">
        <div>
          <p className="font-saveful-semibold text-sm text-[#6B6A65]">{B14.qty(units)}</p>
          <p className="font-saveful-bold text-lg text-[#1A1A1B]">{o.lines.map((l) => l.name).join(", ")}</p>
          <p className="font-saveful text-sm text-[#6B6A65]">{B14.order(o.shortRef)}</p>
        </div>
        <dl className="grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="font-saveful text-sm text-[#6B6A65]">{B14.collectAt}</dt>
            <dd className="font-saveful-semibold text-[15px] text-[#1A1A1B]">{site}</dd>
          </div>
          <div>
            <dt className="font-saveful text-sm text-[#6B6A65]">
              {step.kind === "done" ? B15.collectedAt : B14.window}
            </dt>
            <dd className="font-saveful-semibold text-[15px] text-[#1A1A1B]">
              {tz
                ? step.kind === "done"
                  ? B15.today(formatInZone(step.collectedAt, tz, "time"))
                  : formatWindow(o.collectionStart, o.collectionEnd, tz)
                : "—"}
            </dd>
          </div>
        </dl>
      </div>
    </SaversSection>
  );

  if (step.kind === "handover") {
    return (
      <SaversPage title={B14.title} back={back} width="narrow">
        <SaversNotice tone="success" title={B14.verified} body={B14.ready} />
        {summary}
        {problem ? <SaversNotice tone="danger" title={problem} /> : null}
        <SaversNotice tone="warning" title={B14.warning} />
        <div className="flex gap-2">
          <Button type="button" disabled={busy} onClick={() => setConfirmOpen(true)}>
            {B14.confirm}
          </Button>
          <Button type="button" variant="secondary" disabled={busy} onClick={() => router.push(back.href)}>
            {B14.cancel}
          </Button>
        </div>
        <ConfirmDialog
          open={confirmOpen}
          title={B14.confirm}
          body={B14.warning}
          confirmLabel={B14.confirm}
          cancelLabel={B14.cancel}
          busy={busy}
          onConfirm={() => void confirm()}
          onClose={() => setConfirmOpen(false)}
        />
      </SaversPage>
    );
  }

  return (
    <SaversPage title={B15.title} subtitle={B15.done(o.shortRef)} width="narrow">
      {summary}
      <SaversNotice tone="success" title={B15.payment} body={B15.receipt} />
      <Link
        href={back.href}
        className="inline-flex w-fit items-center rounded-full bg-savers-blue px-5 py-2.5 font-saveful-semibold text-sm text-white hover:brightness-110"
      >
        {B15.back}
      </Link>
    </SaversPage>
  );
}
