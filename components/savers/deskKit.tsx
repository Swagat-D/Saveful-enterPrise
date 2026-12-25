"use client";

/**
 * Building blocks of the client's desktop design (D05–D07), with the exact sizes and colours of
 * docs/savers/design/desktop/code/D0{5,6,7}-*.html. Savers-only: AdminChrome and the shared kit serve other pages and
 * stay as they are. Corners are written in px because the app theme changes `rounded-lg` and friends. The one deliberate difference is the green, which stays the portal's #2D5F4F (DESIGN §1).
 */
import type { ButtonHTMLAttributes, ReactNode } from "react";
import Link from "next/link";
import type { ChipTone } from "@/lib/savers/listingStatus";
import { cn } from "@/lib/utils";

// ─── Icons (the design's own paths) ────────────────────────────────────────────────────────────────

const ICONS = {
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  calendar: <path d="M4 6h16v15H4zM4 10.5h16M8 3v4M16 3v4" />,
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8v.01" />
    </>
  ),
  card: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 10h18M7 15h4" />
    </>
  ),
  bag: <path d="M5 8h14l1 13H4L5 8zM9 11V7a3 3 0 016 0v4" />,
  heart: <path d="M12 20s-8-5-8-11a4.5 4.5 0 018-2.8A4.5 4.5 0 0120 9c0 6-8 11-8 11z" />,
  chart: <path d="M3 3v18h18M7 17v-5h2.5v5zM12 17V8h2.5v9zM17 17v-7h2.5v7z" />,
  box: <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zM4 7.5l8 4.5 8-4.5M12 12v9" />,
} as const;

export type DeskIconName = keyof typeof ICONS;

export function DeskIcon({ name, size = 14, className }: { name: DeskIconName; size?: number; className?: string }) {
  return (
    <svg
      aria-hidden
      data-icon={name}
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

/** The page column: 1060px on #F5F3EE, 12px between blocks. */
export function DeskFrame({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-full bg-[#F5F3EE] px-4 py-4 sm:px-6">
      <div className="mx-auto flex w-full max-w-[1060px] flex-col gap-3 pb-12">{children}</div>
    </div>
  );
}

/** "Dashboard / Saveful Savers / Commercial settings". */
export function DeskBreadcrumb({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="font-saveful text-[10.5px] leading-[1.3] text-[#77727A]">
      {items.map((item, index) => (
        <span key={`${item.label}-${index}`}>
          {index > 0 ? " / " : null}
          {item.href ? (
            <Link href={item.href} className="hover:text-saveful-green">
              {item.label}
            </Link>
          ) : (
            <span aria-current="page">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export const deskCard = "rounded-[12px] border border-[#E6E2DA] bg-white";

export function DeskHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className={cn(deskCard, "flex flex-col gap-3 px-4 py-[13px] sm:flex-row sm:items-center")}>
      <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <h1 className="font-saveful-bold text-[17px] leading-[1.3] text-[#1D1B20]">{title}</h1>
        {subtitle ? <p className="font-saveful text-[11px] leading-[1.3] text-[#77727A]">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

/** Separate buttons, the open tab filled green. */
export function DeskTabs<V extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: readonly { key: V; label: string }[];
  value: V;
  onChange: (value: V) => void;
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap items-center gap-1.5">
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
              "whitespace-nowrap rounded-[8px] px-3 py-1.5 font-saveful-semibold text-xs leading-[1.3]",
              active
                ? "bg-saveful-green text-white"
                : "border border-[#E6E2DA] bg-white text-[#1D1B20] hover:bg-[#F7F5F0]",
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

/** A card with the grey title bar and the green marker. Children bring their own padding. */
export function DeskSection({
  title,
  action,
  children,
  className,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn(deskCard, "min-w-0 overflow-hidden", className)}>
      <div className="flex items-center gap-2 border-b border-[#E6E2DA] bg-[#F7F5F0] px-3.5 py-[11px]">
        <span className="h-3.5 w-[3px] shrink-0 rounded-[2px] bg-saveful-green" aria-hidden />
        <h2 className="min-w-0 flex-1 truncate font-saveful-semibold text-[11px] uppercase leading-[1.3] tracking-[0.11em] text-[#1D1B20]">
          {title}
        </h2>
        {action ? <div className="shrink-0 text-[11px] leading-[1.3]">{action}</div> : null}
      </div>
      {children}
    </section>
  );
}

/** Text or link on the right of a section title ("Platform Audit Log ↠", "Download Excel"). */
export const deskSectionLink = "font-saveful-semibold text-[11px] leading-[1.3] text-saveful-green";

// ─── Controls ──────────────────────────────────────────────────────────────────────────────────────

export function DeskButton({
  variant = "primary",
  icon,
  className,
  children,
  type,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary"; icon?: DeskIconName }) {
  return (
    <button
      type={type ?? "button"}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-[7px] whitespace-nowrap rounded-[8px] border px-[13px] font-saveful-semibold text-[12.5px] transition disabled:cursor-not-allowed disabled:opacity-50",
        variant === "primary"
          ? "border-saveful-green bg-saveful-green text-white hover:brightness-110"
          : "border-[#E6E2DA] bg-white text-[#1D1B20] hover:bg-[#F7F5F0]",
        className,
      )}
      {...props}
    >
      {icon ? <DeskIcon name={icon} /> : null}
      {children}
    </button>
  );
}

export const deskLabel = "font-saveful-semibold text-[9.5px] uppercase leading-[1.3] tracking-[0.11em] text-[#77727A]";
/** The bordered 34px box around an input and its unit. */
export const deskBox =
  "flex h-[34px] items-center gap-1 rounded-[8px] border border-[#CFC9BF] bg-white px-2.5 focus-within:border-saveful-green has-[[aria-invalid=true]]:border-savers-red";
export const deskInput =
  "h-full min-w-0 flex-1 bg-transparent font-saveful-semibold text-[13px] text-[#1D1B20] outline-none placeholder:font-saveful placeholder:text-[#77727A]";
export const deskSuffix = "shrink-0 font-saveful text-[11.5px] text-[#77727A]";

// ─── Status and tables ─────────────────────────────────────────────────────────────────────────────

const PILL: Record<ChipTone, string> = {
  done: "bg-[#E7EFEA] text-saveful-green",
  verify: "bg-[#FFEBD6] text-[#9A4A00]",
  todo: "bg-[#EFECE5] text-[#5E5966]",
  danger: "bg-[#FBE9E7] text-savers-red",
};

export function DeskPill({ tone, children }: { tone: ChipTone; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-block whitespace-nowrap rounded-[6px] px-[7px] py-0.5 font-saveful-semibold text-[10.5px] leading-[1.3]",
        PILL[tone],
      )}
    >
      {children}
    </span>
  );
}

export type DeskAlign = "left" | "center" | "right";
const ALIGN: Record<DeskAlign, string> = { left: "text-left", center: "text-center", right: "text-right" };

export const deskTh = (align: DeskAlign = "left") =>
  cn(
    "px-2 py-[7px] align-bottom font-saveful-semibold text-[9.5px] uppercase leading-[1.3] tracking-[0.1em] text-[#77727A]",
    ALIGN[align],
  );
export const deskTd = (align: DeskAlign = "left") =>
  cn("border-t border-[#E6E2DA] px-2 py-[7px] font-saveful text-xs leading-[1.3] text-[#1D1B20]", ALIGN[align]);

/** A fixed-layout table: columns share the card's width, so nothing is pushed out of view. */
export function DeskTable({
  label,
  head,
  children,
}: {
  label: string;
  head: { label: string; width: string; align?: DeskAlign }[];
  children: ReactNode;
}) {
  return (
    <table className="w-full table-fixed border-collapse" aria-label={label}>
      <thead>
        <tr>
          {head.map((cell) => (
            <th key={cell.label} scope="col" style={{ width: cell.width }} className={deskTh(cell.align)}>
              {cell.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}
