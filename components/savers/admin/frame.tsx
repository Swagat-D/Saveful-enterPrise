"use client";

/**
 * The page frame of Saveful's two marketplace menus (Saveful Savers and Sell More) inside the admin portal: the width and
 * background of the other admin pages, the title and its tabs in one card, one filter bar and one strip of figures.
 * Only the admin pages use it, so the business portal keeps the client's own frames.
 */
import type { ReactNode } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { DashIcon, DashTabs, type DashIconName } from "@/components/savers/dashboard/kit";
import { DeskTabs } from "@/components/savers/deskKit";
import { cn } from "@/lib/utils";

/** One text size for both menus' tables, and no tinted tile behind the icon of an empty list. */
const SCALE =
  "[&_th]:text-[10.5px] [&_td]:py-[9px] [&_td]:text-[13px] [&_tbody_tr]:transition-colors [&_tbody_tr:hover]:bg-[#FAF9F6] [&_[data-icon-tile]]:h-8 [&_[data-icon-tile]]:bg-transparent";

export function MarketFrame({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-full bg-[#F7F6F2] px-4 py-4 sm:px-6 lg:px-8 lg:py-5">
      <div className={cn("mx-auto flex w-full max-w-[1200px] flex-col gap-3 pb-10", SCALE)}>{children}</div>
    </div>
  );
}

export const marketCard = "rounded-[12px] border border-[#E6E2DA] bg-white";

export function MarketHeader<V extends string>({
  crumbs,
  title,
  subtitle,
  actions,
  tabs,
  tab,
  onTab,
  tabsLabel,
  tone,
}: {
  crumbs: { label: string; href?: string }[];
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  tabs: { key: V; label: string }[];
  tab: V;
  onTab: (next: V) => void;
  tabsLabel: string;
  tone: "savers" | "sellMore";
}) {
  const Tabs = tone === "sellMore" ? DashTabs : DeskTabs;
  return (
    <>
      <nav aria-label="Breadcrumb" className="font-saveful text-xs leading-[1.3] text-[#77727A]">
        {crumbs.map((crumb, index) => (
          <span key={`${crumb.label}-${index}`}>
            {index > 0 ? " / " : null}
            {crumb.href ? (
              <Link href={crumb.href} className="hover:text-saveful-green">
                {crumb.label}
              </Link>
            ) : (
              <span aria-current="page" className="break-words text-[#1D1B20]">
                {crumb.label}
              </span>
            )}
          </span>
        ))}
      </nav>
      <header className={cn(marketCard, "min-w-0")}>
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0 flex-1 basis-[240px]">
            <h1 className="break-words font-saveful-bold text-xl leading-[1.25] text-[#1D1B20]">{title}</h1>
            {subtitle ? <div className="mt-0.5 font-saveful text-xs leading-[1.4] text-[#77727A]">{subtitle}</div> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
        <div className="border-t border-[#E6E2DA] px-3 py-2 [&_[role=tablist]]:flex-wrap">
          <Tabs label={tabsLabel} tabs={tabs} value={tab} onChange={onTab} {...(tone === "sellMore" ? { tone: "sellMore" as const } : {})} />
        </div>
      </header>
    </>
  );
}

// ─── Filter bar ────────────────────────────────────────────────────────────────────────────────────

export const marketField =
  "h-9 min-w-0 rounded-[8px] border border-[#D9D4CA] bg-white font-saveful text-[13px] text-[#1D1B20] outline-none transition placeholder:text-[#77727A] focus:border-saveful-green focus:ring-2 focus:ring-saveful-green/15";
const arrow =
  "cursor-pointer appearance-none truncate bg-[url('/icons/select-arrow.svg')] bg-[length:14px_14px] bg-[position:right_10px_center] bg-no-repeat pl-3 pr-8";

/** One white bar above a list. With `onSubmit` it is a search form. */
export function MarketFilters({ onSubmit, children, end }: { onSubmit?: () => void; children: ReactNode; end?: ReactNode }) {
  const className = cn(marketCard, "flex flex-wrap items-center gap-2 px-3 py-2.5");
  const body = (
    <>
      {children}
      {end ? <div className="ml-auto font-saveful text-xs text-[#77727A]">{end}</div> : null}
    </>
  );
  if (!onSubmit) return <div className={className}>{body}</div>;
  return (
    <form
      role="search"
      className={className}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {body}
    </form>
  );
}

export function MarketSearch({
  label,
  placeholder,
  value,
  onChange,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <div className="relative min-w-0 flex-1 basis-[220px]">
      <Search aria-hidden size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#77727A]" />
      <input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(marketField, "w-full pl-9 pr-3")}
      />
    </div>
  );
}

export function MarketSelect({
  label,
  value,
  onChange,
  options,
  small,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  options: { id: string; name: string }[];
  /** In a section's title strip. */
  small?: boolean;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={cn(marketField, arrow, "max-w-[220px]", small && "h-7 text-xs")}
    >
      {options.map((option) => (
        <option key={option.id} value={option.id}>
          {option.name}
        </option>
      ))}
    </select>
  );
}

// ─── Figures ───────────────────────────────────────────────────────────────────────────────────────

export type MarketFigure = {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  noteTone?: "muted" | "up" | "down";
  icon?: DashIconName;
};

const NOTE = { muted: "text-[#77727A]", up: "text-saveful-green", down: "text-[#B3261E]" } as const;

/** Six figures in one card: 2, 3 or 6 beside each other, so no cell is ever left empty. */
export function MarketFigures({ items, tone = "savers", quiet = false }: { items: MarketFigure[]; tone?: "savers" | "sellMore"; quiet?: boolean }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden bg-[#E6E2DA] md:grid-cols-3 xl:grid-cols-6">
      {items.map((item) => (
        <div key={item.label} className={cn("flex min-w-0 flex-col bg-white px-3.5", quiet ? "py-2.5" : "py-3")}>
          <dt className="flex items-center justify-between gap-2 font-saveful text-xs leading-[1.3] text-[#77727A]">
            <span className="min-w-0">{item.label}</span>
            {item.icon ? (
              <DashIcon name={item.icon} size={17} className={tone === "sellMore" ? "text-sell-more" : "text-saveful-green"} />
            ) : null}
          </dt>
          <dd
            className={cn(
              "tabular-nums leading-[1.2] text-[#1D1B20]",
              quiet ? "mt-1 font-saveful-semibold text-[15px]" : "mt-1.5 font-saveful-bold text-[22px]",
            )}
          >
            {item.value}
          </dd>
          {item.note ? <dd className={cn("mt-1 font-saveful text-xs leading-[1.35]", NOTE[item.noteTone ?? "muted"])}>{item.note}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

/** "Businesses ........ 12": a short list of figures in a section. */
export function MarketRows({ rows }: { rows: { label: string; value: ReactNode; href?: string | null; alert?: boolean }[] }) {
  return (
    <ul className="px-3.5 py-1">
      {rows.map((row) => {
        const line = "flex items-center gap-2 py-2 font-saveful text-[13px] leading-[1.35] text-[#1D1B20]";
        const body = (
          <>
            <span className="min-w-0 flex-1">{row.label}</span>
            <span className={cn("tabular-nums", row.alert ? "font-saveful-bold text-[#9A4A00]" : "font-saveful-semibold")}>{row.value}</span>
            {row.href ? <DashIcon name="chevronRight" size={13} className="text-[#77727A]" /> : null}
          </>
        );
        return (
          <li key={row.label} className="border-b border-[#EFECE5] last:border-0">
            {row.href ? (
              <Link href={row.href} className={cn(line, "rounded-[4px] outline-none hover:text-saveful-green focus-visible:ring-2 focus-visible:ring-saveful-green/40")}>
                {body}
              </Link>
            ) : (
              <div className={line}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
