"use client";

/**
 * Building blocks of the Savers dashboard tabs (PF1): one data hook, KPI cards, money and weight text, and the
 * per-tab error states (SAVERS_NOT_ACTIVATED → set-up link, SAVERS_MODULE_OFF → explanation). Every figure is an API
 * value shown as text; nothing is added up here.
 */
import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { SaversError, SaversNotice } from "@/components/savers/ui";
import {
  DashIcon,
  INK,
  MUTED,
  bare,
  capsLabel,
  card,
  headerButton,
  stripAction,
  type DashIconName,
  type DashTone,
} from "@/components/savers/dashboard/kit";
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

/** Cards side by side while each keeps a readable width (5 across at the design's 1060px). */
export const kpiGrid = "grid grid-cols-[repeat(auto-fit,minmax(min(100%,130px),1fr))] gap-2.5";

const KPI_TILE = {
  blue: "bg-[#E6F2FF] text-savers-blue",
  green: "bg-[#E7EFEA] text-saveful-green",
  purple: "bg-sell-more-tint text-sell-more",
} as const;

/** D01 KPI card: label in caps with an icon tile, big figure, one line under it. */
export function KpiCard({
  label,
  value,
  sub,
  subTone = "muted",
  icon,
  tone = "blue",
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  subTone?: "muted" | "up" | "down";
  icon?: DashIconName;
  tone?: "blue" | "green" | "purple";
}) {
  return (
    <div className={cn(card, "min-w-0 px-[13px] py-3")}>
      <div className={cn("flex items-start gap-1.5", icon && "min-h-7")}>
        <p className={cn(capsLabel, MUTED, "min-w-0 flex-1")}>{label}</p>
        {icon ? (
          <span
            className={cn(
              "flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px]",
              KPI_TILE[tone],
            )}
          >
            <DashIcon name={icon} size={15} />
          </span>
        ) : null}
      </div>
      <p className={cn("mt-3 font-saveful-bold text-[22px] leading-[1.3]", INK)}>{value}</p>
      {sub ? (
        <p
          className={cn(
            "mt-1.5 font-saveful text-[11px] leading-[1.3]",
            subTone === "up" ? "text-saveful-green" : subTone === "down" ? "text-savers-red" : MUTED,
          )}
        >
          {sub}
        </p>
      ) : null}
    </div>
  );
}

/** Bar colours of D01 "Food by outcome"; sell-through and windows use `ribbon`. */
const BAR = {
  ribbon: "bg-savers-ribbon",
  violet: "bg-sell-more",
  green: "bg-saveful-green",
  purple: "bg-[#4B2176]",
} as const;
export type BarColour = keyof typeof BAR;

/** A horizontal bar row (Food by outcome, sell-through): label, bar, value. `share` is 0–1, display only. */
export function BarRow({
  label,
  value,
  share,
  colour = "ribbon",
  size = "wide",
}: {
  label: string;
  value: string;
  share: number;
  colour?: BarColour;
  /** "wide" = Food by outcome (128 / 58px), "compact" = sell-through (88 / 34px). */
  size?: "wide" | "compact";
}) {
  const width = `${Math.max(0, Math.min(1, share)) * 100}%`;
  return (
    <div className={cn("flex items-center gap-2 text-[11.5px] leading-[1.3]", INK)}>
      <span className={cn("shrink-0 font-saveful", size === "wide" ? "w-32" : "w-[88px]")}>{label}</span>
      <span className="h-[7px] min-w-0 flex-1 rounded-[4px] bg-[#F5F3EE]" aria-hidden>
        <span className={cn("block h-full rounded-[4px]", BAR[colour])} style={{ width }} />
      </span>
      <span
        className={cn(
          "shrink-0 whitespace-nowrap text-right font-saveful-semibold",
          size === "wide" ? "min-w-[58px]" : "min-w-[34px]",
        )}
      >
        {value}
      </span>
    </div>
  );
}

/** Bar rows with the design's 15px spacing. */
export function BarList({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-[15px] pt-1.5">{children}</div>;
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className={cn("py-6 text-center font-saveful text-[12px] leading-[1.3]", MUTED)}>{children}</p>;
}

/** A panel's own loading / error, so one failing panel never blanks the page and never loads forever. */
export function Panel<T>({
  state,
  children,
}: {
  state: { data: T | null; error: SaversErrorValue | null; loading: boolean; reload: () => void };
  children: (data: T) => ReactNode;
}) {
  if (state.error) return <DashboardError error={state.error} onRetry={state.reload} activationHref={null} inPanel />;
  if (state.loading || !state.data) {
    return (
      <div aria-busy="true">
        <span className="block h-24 animate-pulse rounded-lg bg-[#F6F5F1]" />
      </div>
    );
  }
  return <>{children(state.data)}</>;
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
  inPanel = false,
}: {
  error: SaversErrorValue;
  onRetry: () => void;
  activationHref: string | null;
  /** Inside a card: no second border. */
  inPanel?: boolean;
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
      return <SaversError className={inPanel ? cn(bare, "py-6") : card} message={messageFor(error)} onRetry={onRetry} />;
  }
}

function messageFor(error: SaversErrorValue): string {
  if (error.kind === "network") return saversCopy.offline;
  if (error.kind === "unavailable") return saversCopy.notFound;
  return saversCopy.genericError;
}

// ─── Downloads ─────────────────────────────────────────────────────────────────────────────────────

function saversExportError(err: unknown): string {
  const e = getSaversError(err);
  return e.kind === "network" || e.kind === "unknown" ? saversCopy.insights.exportFailed : saversErrorMessage(err);
}

/**
 * Header "Export CSV" and per-row "Download CSV": fetches with the token, shows the export error inline. Sell More
 * passes its own `download`, `errorText` and `tone`; the defaults are the Savers ones.
 */
export function CsvButton({
  path,
  fallbackName,
  label = DASHBOARD_COPY.exportCsv,
  variant = "header",
  tone = "savers",
  download = downloadSaversCsv,
  errorText = saversExportError,
}: {
  path: string | null;
  fallbackName: string;
  label?: string;
  variant?: "header" | "link";
  tone?: DashTone;
  download?: (path: string, fallbackName: string) => Promise<unknown>;
  errorText?: (err: unknown) => string;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const run = async () => {
    if (!path) return;
    setBusy(true);
    setFailed(null);
    try {
      await download(path, fallbackName);
    } catch (err) {
      setFailed(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={!path || busy}
        onClick={run}
        aria-busy={busy}
        className={
          variant === "header"
            ? cn(headerButton, INK, "border border-[#E6E2DA] bg-white hover:bg-[#FAF9F6]")
            : cn(stripAction, tone === "sellMore" && "text-sell-more", "hover:underline disabled:opacity-60")
        }
      >
        {variant === "header" ? <DashIcon name="download" size={14} /> : null}
        {label}
      </button>
      {failed ? (
        <span role="alert" className="whitespace-normal font-saveful text-[11px] leading-[1.3] text-savers-red">
          {failed}
        </span>
      ) : null}
    </span>
  );
}

/** "List food" header button (→ PF2 List Food). */
export function ListFoodButton({ href }: { href: string }) {
  return (
    <Link href={href} className={cn(headerButton, "bg-saveful-green text-white hover:brightness-110")}>
      <DashIcon name="plus" size={14} />
      {DASHBOARD_COPY.listFood}
    </Link>
  );
}
