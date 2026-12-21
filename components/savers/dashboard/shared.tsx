"use client";

/**
 * Building blocks of the Savers dashboard tabs (PF1): one data hook, KPI cards, money and weight text, and the
 * per-tab error states (SAVERS_NOT_ACTIVATED → set-up link, SAVERS_MODULE_OFF → explanation). Every figure is an API
 * value shown as text; nothing is added up here.
 */
import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SaversError, SaversNotice } from "@/components/savers/ui";
import { surface } from "@/components/business/kit";
import { DASHBOARD_COPY } from "@/lib/savers/dashboardCopy";
import { saversCopy } from "@/lib/savers/copy";
import { getSaversError, saversErrorMessage, type SaversError as SaversErrorValue } from "@/lib/savers/errors";
import { formatMoney } from "@/lib/saversFormat";
import { downloadSaversCsv } from "@/lib/saversCsv";
import { cn } from "@/lib/utils";

// ─── Data ──────────────────────────────────────────────────────────────────────────────────────────

type Loaded<T> = { token: string; data: T | null; error: SaversErrorValue | null };

/**
 * Loads `fetcher()` whenever `key` changes (memoise `fetcher` on the same inputs as `key`). `loading` is true until
 * the answer for the current key arrives, so a filter change never shows the previous figures as current.
 */
export function useDashboardData<T>(key: string | null, fetcher: () => Promise<T>) {
  const [nonce, setNonce] = useState(0);
  const [loaded, setLoaded] = useState<Loaded<T> | null>(null);
  const token = key === null ? null : `${key}#${nonce}`;

  useEffect(() => {
    if (token === null) return;
    let live = true;
    fetcher().then(
      (data) => {
        if (live) setLoaded({ token, data, error: null });
      },
      (err: unknown) => {
        if (live) setLoaded({ token, data: null, error: getSaversError(err) });
      },
    );
    return () => {
      live = false;
    };
  }, [token, fetcher]);

  const current = loaded && loaded.token === token ? loaded : null;
  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return {
    data: current?.data ?? null,
    error: current?.error ?? null,
    loading: token !== null && current === null,
    reload,
  };
}

// ─── Text ──────────────────────────────────────────────────────────────────────────────────────────

const kgFormat = new Intl.NumberFormat("en-AU", { maximumFractionDigits: 1 });
const countFormat = new Intl.NumberFormat("en-AU");

/** "1,037 kg" (API kg, display only). */
export const kg = (value: number) => `${kgFormat.format(value)} kg`;
/** "1,248" */
export const count = (value: number) => countFormat.format(value);

/** A deduction as the design writes it: "−$0.48", and "$0.00" when there is none. */
export function minusMoney(minor: number, currency: string, format: (m: number, c: string) => string = formatMoney): string {
  if (minor === 0) return format(0, currency);
  return `−${format(Math.abs(minor), currency)}`;
}

/** "+$2,460" / "−$1,200" for a signed API difference. */
export function signedMoney(minor: number, currency: string, short: (m: number, c: string) => string): string {
  if (minor < 0) return `−${short(Math.abs(minor), currency)}`;
  return `+${short(minor, currency)}`;
}

// ─── Panels ────────────────────────────────────────────────────────────────────────────────────────

/** D01 KPI card: label in caps, big figure, one line under it. */
export function KpiCard({
  label,
  value,
  sub,
  subTone = "muted",
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  subTone?: "muted" | "up" | "down";
}) {
  return (
    <div className={cn(surface, "flex min-w-0 flex-col gap-1.5 p-4")}>
      <p className="font-saveful-semibold text-[11px] uppercase tracking-[0.12em] text-[#6B6A65]">{label}</p>
      <p className="font-saveful-bold text-2xl tabular-nums text-[#1A1A1B]">{value}</p>
      {sub ? (
        <p
          className={cn(
            "font-saveful text-xs",
            subTone === "up" ? "text-savers-green" : subTone === "down" ? "text-savers-red" : "text-[#6B6A65]",
          )}
        >
          {sub}
        </p>
      ) : null}
    </div>
  );
}

/** "View ↠" style link in a section header. */
export function SectionLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 font-saveful-semibold text-xs text-savers-blue hover:underline">
      {children}
    </Link>
  );
}

/** A horizontal bar row (Food by outcome, sell-through): label, bar, value. `share` is 0–1, display only. */
export function BarRow({ label, value, share }: { label: string; value: string; share: number }) {
  const width = `${Math.max(0, Math.min(1, share)) * 100}%`;
  return (
    <div className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3">
      <span className="truncate font-saveful text-sm text-[#4F4E4A]">{label}</span>
      <span className="h-2 overflow-hidden rounded-full bg-savers-blue-tint" aria-hidden>
        <span className="block h-full rounded-full bg-savers-ribbon" style={{ width }} />
      </span>
      <span className="font-saveful-semibold text-sm tabular-nums text-[#1A1A1B]">{value}</span>
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center font-saveful text-sm text-[#6B6A65]">{children}</p>;
}

// ─── Errors ────────────────────────────────────────────────────────────────────────────────────────

/**
 * One tab's error: the codes the dashboard owns get their own message, everything else the shared copy and a retry.
 * `activationHref` is null where the set-up pages don't exist (the enterprise dashboard).
 */
export function DashboardError({
  error,
  onRetry,
  activationHref,
}: {
  error: SaversErrorValue;
  onRetry: () => void;
  activationHref: string | null;
}) {
  const copy = DASHBOARD_COPY.states;
  switch (error.code) {
    case "SAVERS_NOT_ACTIVATED":
      return (
        <SaversNotice
          tone="info"
          title={copy.notActivated}
          action={
            activationHref ? (
              <Link
                href={activationHref}
                className="inline-flex h-9 items-center rounded-lg bg-savers-blue px-3.5 font-saveful-semibold text-sm text-white"
              >
                {copy.setUp}
              </Link>
            ) : undefined
          }
        />
      );
    case "SAVERS_MODULE_OFF":
      return <SaversNotice tone="warning" title={copy.moduleOff} />;
    case "SAVERS_MULTI_SITE_ONLY":
      return <SaversNotice tone="info" title={saversCopy.insights.multiSiteOnly} />;
    case "SAVERS_ENTERPRISE_ONLY":
      return <SaversNotice tone="warning" title={copy.enterpriseOnly} />;
    case "SAVERS_FORBIDDEN_SITE":
      return <SaversNotice tone="warning" title={copy.forbiddenSite} />;
    default:
      if (error.status === 403) return <SaversNotice tone="info" title={saversCopy.insights.notAllowed} />;
      return <SaversError message={messageFor(error)} onRetry={onRetry} />;
  }
}

function messageFor(error: SaversErrorValue): string {
  if (error.kind === "network") return saversCopy.offline;
  if (error.kind === "unavailable") return saversCopy.notFound;
  return saversCopy.genericError;
}

// ─── Downloads ─────────────────────────────────────────────────────────────────────────────────────

/** Header "Export CSV" and per-row "Download CSV": fetches with the token, shows the export error inline. */
export function CsvButton({
  path,
  fallbackName,
  label = DASHBOARD_COPY.exportCsv,
  variant = "secondary",
}: {
  path: string | null;
  fallbackName: string;
  label?: string;
  variant?: "secondary" | "ghost";
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const run = async () => {
    if (!path) return;
    setBusy(true);
    setFailed(null);
    try {
      await downloadSaversCsv(path, fallbackName);
    } catch (err) {
      const e = getSaversError(err);
      setFailed(e.kind === "network" || e.kind === "unknown" ? saversCopy.insights.exportFailed : saversErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <Button type="button" variant={variant} size="sm" disabled={!path || busy} onClick={run} aria-busy={busy}>
        <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden />
        {label}
      </Button>
      {failed ? (
        <span role="alert" className="font-saveful text-xs text-savers-red">
          {failed}
        </span>
      ) : null}
    </span>
  );
}

/** "List food" header button (→ PF2 List Food). */
export function ListFoodButton({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-savers-blue px-3.5 font-saveful-semibold text-sm text-white hover:bg-savers-blue/90"
    >
      {DASHBOARD_COPY.listFood}
      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
    </Link>
  );
}
