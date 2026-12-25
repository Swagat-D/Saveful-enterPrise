"use client";

/**
 * The look of the Savers dashboard pages, with the exact sizes and colours of docs/savers/design/desktop/code/D01–D03
 * (portal green stays #2D5F4F where the design has #2C5545). Dashboard only: the rest of the portal keeps
 * `components/business/kit.tsx`. Presentation only, no data.
 */
import type { ReactNode } from "react";
import Link from "next/link";
import type { ChipTone } from "@/components/savers/ui";
import { cn } from "@/lib/utils";

export const INK = "text-[#1D1B20]";
export const MUTED = "text-[#77727A]";
export const LINE = "border-[#E6E2DA]";

/** Colours of a shared part: Savers blue (the default, as designed in D01–D03) or Sell More purple (D08, D10, D11). */
export type DashTone = "savers" | "sellMore";

/** White card: 12px corners, one line border, no shadow. */
export const card = "rounded-[12px] border border-[#E6E2DA] bg-white shadow-none";
/** Loading / error box inside a card that already has the border. */
export const bare = "rounded-none border-0 bg-transparent shadow-none";
/** Small caps label (KPI, totals, green cards). */
export const capsLabel = "font-saveful-semibold text-[10.5px] uppercase leading-[1.3] tracking-[0.11em]";
/** Green text action in a section strip ("View ↠", "Download Excel"). */
export const stripAction = "font-saveful-semibold text-[11px] leading-[1.3] text-saveful-green";
const focusRing = "outline-none focus-visible:ring-2 focus-visible:ring-savers-blue/40";
/** Header buttons: 32px high, 8px corners. */
export const headerButton = cn(
  "inline-flex h-8 items-center gap-[7px] whitespace-nowrap rounded-[8px] px-[13px] font-saveful-semibold text-[12.5px] transition disabled:cursor-not-allowed disabled:opacity-60",
  focusRing,
);

// ─── Icons (paths from the design HTML) ────────────────────────────────────────────────────────────

const ICONS = {
  download: <path d="M12 4v11M7 11l5 5 5-5M4 20h16" />,
  plus: <path d="M12 5v14M5 12h14" />,
  chevronDown: <path d="M6 9l6 6 6-6" />,
  chevronRight: <path d="M9 6l6 6-6 6" />,
  reset: <path d="M4 11a7 7 0 0112-4l3 3M19 5v5h-5M20 13a7 7 0 01-12 4l-3-3M5 19v-5h5" />,
  tag: (
    <>
      <path d="M3 12V3h9l9 9-9 9-9-9z" />
      <circle cx="7.5" cy="7.5" r="1.2" />
    </>
  ),
  card: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 10h18M7 15h4" />
    </>
  ),
  bag: <path d="M5 8h14l1 13H4L5 8zM9 11V7a3 3 0 016 0v4" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  users: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c0-3.5 2.5-5.5 6.5-5.5s6.5 2 6.5 5.5M16 5a3.5 3.5 0 010 6.5M18 15c2.2.7 3.5 2.3 3.5 5" />
    </>
  ),
  heart: <path d="M12 20s-8-5-8-11a4.5 4.5 0 018-2.8A4.5 4.5 0 0120 9c0 6-8 11-8 11z" />,
  chart: <path d="M3 3v18h18M7 17v-5h2.5v5zM12 17V8h2.5v9zM17 17v-7h2.5v7z" />,
  box: <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zM4 7.5l8 4.5 8-4.5M12 12v9" />,
  store: <path d="M4 10v11h16V10M3 10l2-6h14l2 6zM10 21v-6h4v6" />,
} satisfies Record<string, ReactNode>;

export type DashIconName = keyof typeof ICONS;

export function DashIcon({ name, size, className }: { name: DashIconName; size: number; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("shrink-0", className)}
    >
      {ICONS[name]}
    </svg>
  );
}

// ─── Page frame ────────────────────────────────────────────────────────────────────────────────────

/** 1060px column, breadcrumb, header card, 12px between blocks. */
export function DashPage({
  breadcrumb,
  title,
  subtitle,
  actions,
  children,
}: {
  breadcrumb: string;
  title: string;
  subtitle: string;
  actions: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-full bg-[#F5F3EE] leading-[normal]">
      <div className="mx-auto flex w-full max-w-[1108px] flex-col gap-3 px-4 py-4 sm:px-6">
        <p className={cn("font-saveful text-[10.5px] leading-[1.3]", MUTED)}>{breadcrumb}</p>
        <header className={cn(card, "flex flex-wrap items-center justify-between gap-3 px-4 py-[13px]")}>
          <div className="flex min-w-0 flex-col gap-[3px]">
            <h1 className={cn("font-saveful-bold text-[17px] leading-[1.3]", INK)}>{title}</h1>
            <p className={cn("font-saveful text-[11px] leading-[1.3]", MUTED)}>{subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        </header>
        {children}
      </div>
    </div>
  );
}

/** Pill tabs: Savers blue when active, white with a border otherwise. Scrolls sideways when there is no room. */
export function DashTabs<V extends string>({
  tabs,
  value,
  onChange,
  label,
  tone = "savers",
}: {
  tabs: { key: V; label: string }[];
  value: V;
  onChange: (value: V) => void;
  label: string;
  tone?: DashTone;
}) {
  const activeClass =
    tone === "sellMore" ? "border-sell-more bg-sell-more text-white" : "border-savers-blue bg-savers-blue text-white";
  return (
    <div role="tablist" aria-label={label} className="flex gap-1.5 overflow-x-auto">
      {tabs.map((tab) => {
        const active = tab.key === value;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.key)}
            className={cn(
              "shrink-0 whitespace-nowrap rounded-[8px] border px-3 py-1.5 font-saveful-semibold text-[12px] outline-none focus-visible:underline",
              active ? activeClass : cn(LINE, INK, "bg-white hover:bg-[#FAF9F6]"),
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

const MARKER = { blue: "bg-savers-blue", green: "bg-saveful-green", purple: "bg-sell-more" } as const;

/** Card with the cream title strip and the 3×14 marker. */
export function DashSection({
  title,
  action,
  marker = "blue",
  children,
  footer,
  className,
}: {
  title: string;
  action?: ReactNode;
  marker?: "blue" | "green" | "purple";
  children: ReactNode;
  /** Edge-to-edge row under the body (pager). */
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn(card, "flex min-w-0 flex-col overflow-hidden", className)}>
      <div className={cn("flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b bg-[#F7F5F0] px-3.5 py-[11px]", LINE)}>
        <h2 className={cn("flex items-center gap-2 font-saveful-semibold text-[11px] uppercase leading-[1.3] tracking-[0.11em]", INK)}>
          <span
            className={cn("h-3.5 w-[3px] shrink-0 rounded-[2px]", MARKER[marker])}
            aria-hidden
          />
          {title}
        </h2>
        {action}
      </div>
      <div className="min-w-0 px-3.5 py-3">{children}</div>
      {footer}
    </section>
  );
}

/** "View ↠" link in a section strip. */
export function SectionLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={cn(stripAction, "hover:underline")}>
      {children}
    </Link>
  );
}

/** Solid green card (D02 donation banner, D03 summary). */
export function GreenCard({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-[12px] bg-saveful-green text-white", className)}>{children}</div>;
}
export const greenLabel = cn(capsLabel, "text-[#CFE3D6]");

// ─── Pills ─────────────────────────────────────────────────────────────────────────────────────────

const pill = "inline-block whitespace-nowrap rounded-[6px] px-[7px] py-0.5 font-saveful-semibold text-[10.5px]";

const PILL_TONE: Record<ChipTone, string> = {
  done: "bg-[#E7EFEA] text-saveful-green",
  verify: "bg-[#FFEBD6] text-[#9A4A00]",
  danger: "bg-[#FCE8E6] text-[#B3261E]",
  todo: "bg-[#F1F0EB] text-[#4F4E4A]",
};

export function DashPill({ tone, children }: { tone: ChipTone; children: ReactNode }) {
  return <span className={cn(pill, PILL_TONE[tone])}>{children}</span>;
}

/** Bag (blue) or Item (purple), D01 Top sellers. */
export function KindPill({ kind, children }: { kind: "BAG" | "ITEM"; children: ReactNode }) {
  return (
    <span className={cn(pill, kind === "BAG" ? "bg-[#E6F2FF] text-savers-blue" : "bg-[#F1EAF8] text-[#4B2176]")}>{children}</span>
  );
}

// ─── Tables ────────────────────────────────────────────────────────────────────────────────────────

export type DashColumn = { label: string; /** CSS width, e.g. "36%". */ width?: string; right?: boolean; hideLabel?: boolean };

/** The design's table. It scrolls inside its card when narrower than `minWidth`, never the page. */
export function DashTable({
  columns,
  minWidth,
  testId,
  children,
}: {
  columns: DashColumn[];
  minWidth: number;
  testId?: string;
  children: ReactNode;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full table-fixed border-collapse" style={{ minWidth }} data-testid={testId}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.label}
                scope="col"
                aria-label={column.hideLabel ? column.label : undefined}
                style={column.width ? { width: column.width } : undefined}
                className={cn(
                  "px-2 py-[7px] font-saveful-semibold text-[9.5px] uppercase tracking-[0.1em]",
                  MUTED,
                  column.right ? "text-right" : "text-left",
                )}
              >
                {column.hideLabel ? null : column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

/** One cell. `lead` = the green first column. Long text is cut with "…" and shown in full on hover. */
export function DashCell({
  children,
  right = false,
  lead = false,
  bold = false,
  className,
}: {
  children: ReactNode;
  right?: boolean;
  lead?: boolean;
  bold?: boolean;
  className?: string;
}) {
  return (
    <td
      title={typeof children === "string" ? children : undefined}
      className={cn(
        "truncate border-t px-2 py-[7px] text-[12px]",
        LINE,
        right ? "text-right" : "text-left",
        bold ? "font-saveful-bold" : lead ? "font-saveful-semibold" : "font-saveful",
        lead ? "text-saveful-green" : INK,
        className,
      )}
    >
      {children}
    </td>
  );
}

// ─── Column chart ──────────────────────────────────────────────────────────────────────────────────

export type ChartColumn = { key: string; label: string; /** Text above the bar. */ text: string; value: number; title?: string };

/**
 * The design's bar chart: value above each bar, label under it, one darker bar, no axis. Bar heights are relative to
 * the largest value. With many columns it scrolls inside its card.
 */
export function ColumnChart({
  columns,
  height,
  barHeight,
  highlight,
  label,
  testId,
  tone = "savers",
}: {
  columns: ChartColumn[];
  /** Height of the whole chart and of its tallest bar, in px. */
  height: number;
  barHeight: number;
  highlight: "first" | "last";
  label: string;
  testId?: string;
  tone?: DashTone;
}) {
  const [darkBar, lightBar] =
    tone === "sellMore" ? ["bg-sell-more", "bg-sell-more-light"] : ["bg-savers-blue", "bg-savers-ribbon"];
  const max = Math.max(...columns.map((column) => column.value), 0);
  const dark = highlight === "first" ? 0 : columns.length - 1;
  return (
    <div className="overflow-x-auto">
      <ul aria-label={label} data-testid={testId} className="flex items-end gap-2.5" style={{ height }}>
        {columns.map((column, index) => (
          <li
            key={column.key}
            title={column.title}
            className="flex min-w-[34px] flex-1 flex-col items-center justify-end gap-[5px] text-[10.5px] leading-[1.3]"
          >
            <span className={cn("whitespace-nowrap font-saveful-semibold", INK)}>{column.text}</span>
            <span
              aria-hidden
              className={cn("block w-full rounded-[6px_6px_2px_2px]", index === dark ? darkBar : lightBar)}
              style={{ height: max > 0 ? Math.max(column.value > 0 ? 2 : 0, Math.round((column.value / max) * barHeight)) : 0 }}
            />
            <span className={cn("block w-full truncate text-center font-saveful", MUTED)}>{column.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
