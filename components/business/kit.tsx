"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Lock } from "lucide-react";
import { ListingIcon } from "@/components/business/ListingIcon";
import { cn } from "@/lib/utils";

/**
 * The business portal's building blocks: one card surface, one segmented control, one tab bar,
 * one KPI panel, one empty state. Every page composes these so the portal reads as one product.
 */

export const surface = "rounded-2xl border border-[#E7E4DC] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]";

export function Card({
  title,
  caption,
  action,
  children,
  className,
  bodyClassName,
  flush = false,
}: {
  title?: ReactNode;
  caption?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  /** Body runs edge to edge (lists with their own dividers). */
  flush?: boolean;
}) {
  return (
    <section className={cn(surface, "flex min-w-0 flex-col", className)}>
      {title ? (
        <div className={cn("flex flex-wrap items-start justify-between gap-3 px-4 pt-4 sm:px-5 sm:pt-5", flush && "pb-3")}>
          <div className="min-w-0">
            <h2 className="font-saveful-bold text-base text-[#1A1A1B]">{title}</h2>
            {caption ? <p className="mt-0.5 font-saveful text-[13px] text-[#6B6A65]">{caption}</p> : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      ) : null}
      <div className={cn(flush ? "" : "p-4 sm:p-5", title && !flush && "pt-4 sm:pt-4", bodyClassName)}>{children}</div>
    </section>
  );
}

/** A quiet text link with an arrow, for "View all" style card actions. */
export function CardLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 font-saveful-semibold text-sm text-saveful-green hover:underline">
      {children}
      <ArrowRight className="h-3.5 w-3.5" />
    </Link>
  );
}

export type SegmentOption<V extends string> = { key: V; label: string; count?: number; icon?: ReactNode };

export function Segmented<V extends string>({
  options,
  value,
  onChange,
  label,
  size = "md",
  className,
}: {
  options: SegmentOption<V>[];
  value: V;
  onChange: (value: V) => void;
  label: string;
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex max-w-full overflow-x-auto rounded-lg border border-[#E7E4DC] bg-[#F1F0EB] p-0.5", className)}>
      {options.map((option) => {
        const on = option.key === value;
        return (
          <button
            key={option.key}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(option.key)}
            className={cn(
              "inline-flex shrink-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-saveful-semibold transition",
              size === "sm" ? "h-7 px-2.5 text-xs" : "h-8 px-3 text-[13px]",
              on ? "bg-white text-[#1A1A1B] shadow-[0_1px_2px_rgba(16,24,40,0.08)]" : "text-[#6B6A65] hover:text-[#1A1A1B]",
            )}
          >
            {option.icon}
            {option.label}
            {option.count != null ? <span className={cn("tabular-nums", on ? "text-[#6B6A65]" : "text-[#8A877F]")}>{option.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

export type TabOption<V extends string> = { key: V; label: string; icon?: ReactNode; count?: number; locked?: boolean };

/** Page-level views. Scrolls sideways on narrow screens instead of wrapping. */
export function UnderlineTabs<V extends string>({
  tabs,
  value,
  onChange,
  label,
  className,
}: {
  tabs: TabOption<V>[];
  value: V;
  onChange: (value: V) => void;
  label: string;
  className?: string;
}) {
  return (
    <nav role="tablist" aria-label={label} className={cn("-mt-1 flex gap-1 overflow-x-auto border-b border-[#E7E4DC]", className)}>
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
              "relative -mb-px inline-flex h-11 shrink-0 items-center gap-2 border-b-2 px-3 font-saveful-semibold text-sm transition-colors",
              active ? "border-saveful-green text-[#1A1A1B]" : "border-transparent text-[#6B6A65] hover:text-[#1A1A1B]",
            )}
          >
            {tab.icon ? <span className={active ? "text-saveful-green" : undefined}>{tab.icon}</span> : null}
            {tab.label}
            {tab.count != null ? (
              <span
                className={cn(
                  "min-w-5 rounded-full px-1.5 py-px text-center text-[11px] tabular-nums",
                  active ? "bg-saveful-green/10 text-saveful-green" : "bg-[#F1F0EB] text-[#6B6A65]",
                )}
              >
                {tab.count}
              </span>
            ) : null}
            {tab.locked ? <Lock className="h-3.5 w-3.5 text-[#8A877F]" aria-label="Not on your plan" /> : null}
          </button>
        );
      })}
    </nav>
  );
}

// ─── KPI panel ───────────────────────────────────────────────────────────────

/** Headline numbers in one hairline grid; `facts` is an optional quieter row beneath. */
export function KpiPanel({ children, facts, label, columns = 4 }: { children: ReactNode; facts?: ReactNode; label: string; columns?: 3 | 4 }) {
  return (
    <section aria-label={label} className={cn(surface, "overflow-hidden")}>
      <div className={cn("grid grid-cols-2 gap-px bg-[#ECE9E1]", columns === 4 ? "lg:grid-cols-4" : "sm:grid-cols-3")}>{children}</div>
      {facts ? <div className="flex divide-x divide-[#ECE9E1] border-t border-[#ECE9E1] bg-[#FBFAF7] [&>*]:flex-1">{facts}</div> : null}
    </section>
  );
}

export function Kpi({
  icon,
  label,
  value,
  unit,
  note,
  loading,
  href,
}: {
  /** A listing icon path, or any node. */
  icon?: string | ReactNode;
  label: string;
  value: string;
  unit?: string;
  note?: ReactNode;
  loading?: boolean;
  href?: string;
}) {
  const body = (
    <>
      <div className="flex items-center gap-2">
        {icon ? (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EEF5F1] text-saveful-green">
            {typeof icon === "string" ? <ListingIcon src={icon} className="h-4 w-4" /> : icon}
          </span>
        ) : null}
        <span className="font-saveful text-[13px] leading-tight text-[#6B6A65]">{label}</span>
      </div>
      {loading ? (
        <span className="h-8 w-24 animate-pulse rounded-md bg-[#F1F0EB]" />
      ) : (
        <p className="flex items-baseline gap-1 truncate">
          <span className="font-saveful-bold text-[26px] leading-none tracking-[-0.01em] tabular-nums text-[#1A1A1B] sm:text-[30px]">{value}</span>
          {unit ? <span className="font-saveful-semibold text-sm text-[#6B6A65]">{unit}</span> : null}
        </p>
      )}
      {note ? <p className="-mt-1 font-saveful text-xs text-[#8A877F]">{note}</p> : null}
    </>
  );
  const className = "flex min-w-0 flex-col gap-3 bg-white p-4 sm:p-5";
  return href ? (
    <Link href={href} className={cn(className, "transition hover:bg-[#FBFAF7]")}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

export function Fact({ label, value, suffix, loading }: { label: string; value: string; suffix?: ReactNode; loading?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 px-4 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-2 sm:px-5">
      <span className="font-saveful text-[13px] leading-tight text-[#6B6A65]">{label}</span>
      {loading ? (
        <span className="h-4 w-10 animate-pulse rounded bg-[#ECE9E1]" />
      ) : (
        <span className="inline-flex items-center gap-1 font-saveful-bold text-[15px] tabular-nums text-[#1A1A1B]">
          {value}
          {suffix}
        </span>
      )}
    </div>
  );
}

// ─── States ──────────────────────────────────────────────────────────────────

export function EmptyPanel({
  icon,
  title,
  body,
  action,
  className,
  bare = false,
}: {
  icon?: ReactNode;
  title: string;
  body?: ReactNode;
  action?: ReactNode;
  className?: string;
  /** Without the card surface, for use inside a card. */
  bare?: boolean;
}) {
  return (
    <div className={cn(bare ? "rounded-xl border border-dashed border-[#E2DFD6]" : surface, "flex flex-col items-center px-6 py-10 text-center", className)}>
      {icon ? <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#EEF5F1] text-saveful-green">{icon}</span> : null}
      <p className="font-saveful-semibold text-[15px] text-[#1A1A1B]">{title}</p>
      {body ? <p className="mt-1 max-w-sm font-saveful text-sm text-[#6B6A65]">{body}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-4" aria-busy>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-3">
          <span className="h-9 w-9 animate-pulse rounded-lg bg-[#F1F0EB]" />
          <div className="flex-1 space-y-1.5">
            <span className="block h-3 w-2/5 animate-pulse rounded bg-[#F1F0EB]" />
            <span className="block h-2 w-3/5 animate-pulse rounded bg-[#F6F5F1]" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function CardGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2" aria-busy>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className={cn(surface, "h-44 animate-pulse bg-white")} />
      ))}
    </div>
  );
}

/** A one-line notice: neutral, success or warning. */
export function Notice({ tone = "neutral", children, action }: { tone?: "neutral" | "success" | "warning"; children: ReactNode; action?: ReactNode }) {
  const tones = {
    neutral: "border-[#E7E4DC] bg-white text-[#4F4E4A]",
    success: "border-[#CFE3D7] bg-[#F1F7F3] text-[#1F5C3E]",
    warning: "border-[#F0DDB8] bg-[#FDF7EC] text-[#7A4B0C]",
  } as const;
  return (
    <div className={cn("flex flex-col gap-3 rounded-xl border px-4 py-3 font-saveful text-sm sm:flex-row sm:items-center sm:justify-between", tones[tone])}>
      <div className="min-w-0">{children}</div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
