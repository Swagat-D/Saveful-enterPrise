"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "motion/react";
import { ChevronLeft, TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type PortalStatAccent =
  | "green"
  | "amber"
  | "teal"
  | "orange"
  | "red"
  | "slate"
  | "purple";

const accentMap: Record<PortalStatAccent, string> = {
  green: "bg-saveful-green/10 text-saveful-green",
  amber: "bg-amber-50 text-amber-700",
  teal: "bg-teal-50 text-teal-700",
  orange: "bg-orange-50 text-orange-600",
  red: "bg-red-50 text-red-600",
  slate: "bg-slate-100 text-slate-600",
  purple: "bg-violet-50 text-violet-700",
};

const SHELL_WIDTH = { narrow: "max-w-3xl", default: "max-w-5xl", wide: "max-w-[1200px]" } as const;

/**
 * The frame every portal page sits in. Header and content share one column, so their
 * left edges always line up: pick the width for the page, never narrow the content alone.
 */
export function PortalPageShell({
  children,
  className = "",
  width = "wide",
}: {
  children: ReactNode;
  className?: string;
  width?: keyof typeof SHELL_WIDTH;
}) {
  return (
    <div className="relative min-h-full bg-[#F7F6F2] px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
      <div className="mx-auto w-full max-w-[1200px]">
        <div className={cn("relative z-10 w-full space-y-5 pb-12", SHELL_WIDTH[width], className)}>
          {children}
        </div>
      </div>
    </div>
  );
}

export function BrandMark({
  name,
  caption,
}: {
  name: string;
  caption?: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5">
        <Image
          src="/notification_icon.png"
          alt="Saveful"
          fill
          className="object-contain p-1.5"
          sizes="44px"
        />
      </div>
      <div className="min-w-0">
        <p className="truncate font-saveful-semibold text-sm text-gray-900">{name}</p>
        {caption ? (
          <p className="truncate font-saveful text-xs text-gray-500">{caption}</p>
        ) : null}
      </div>
    </div>
  );
}

/** Page title row: title and one-line description on the left, page actions on the right. */
export function PortalPageHeader({
  brand,
  title,
  description,
  actions,
  back,
}: {
  /** Accepted for older call sites; section labels above titles are no longer shown. */
  eyebrow?: string;
  brand?: ReactNode;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label?: string };
}) {
  return (
    <header className="flex flex-col gap-3">
      {back ? (
        <Link
          href={back.href}
          className="-ml-1 inline-flex items-center gap-1 self-start rounded-lg px-1 py-0.5 font-saveful-semibold text-sm text-[#6B6A65] transition hover:bg-black/[0.04]"
        >
          <ChevronLeft className="h-4 w-4" />
          {back.label ?? "Back"}
        </Link>
      ) : null}
      {brand}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="break-words font-saveful-bold text-[26px] leading-tight text-[#1A1A1B] sm:text-3xl">
            {title}
          </h1>
          {description ? (
            <div className="mt-1.5 max-w-2xl font-saveful text-sm leading-relaxed text-[#6B6A65] sm:text-[15px]">
              {description}
            </div>
          ) : null}
        </div>
        {actions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
            {actions}
          </div>
        ) : null}
      </div>
    </header>
  );
}

export function PortalSectionLabel({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="mb-3">
      <h2 className="font-saveful-bold text-sm text-gray-900">{title}</h2>
      {subtitle ? (
        <p className="mt-0.5 font-saveful text-xs text-gray-500">{subtitle}</p>
      ) : null}
    </div>
  );
}

export function PortalStatCard({
  label,
  value,
  hint,
  icon: Icon,
  accent = "green",
  trend,
  href,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: LucideIcon;
  accent?: PortalStatAccent;
  trend?: { value: number; label?: string };
  href?: string;
}) {
  const card = (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        "h-full w-full rounded-2xl border border-[#E7E4DC] bg-white p-4 text-left shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition",
        href && "hover:border-saveful-green/25 hover:shadow-md",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-saveful text-[13px] text-[#6B6A65]">
            {label}
          </p>
          <p className="mt-2 font-saveful-bold text-xl tabular-nums leading-none text-gray-900 sm:text-2xl">
            {value}
          </p>
          {trend ? (
            <p
              className={`mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-saveful text-[11px] ${
                trend.value >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600"
              }`}
            >
              {trend.value >= 0 ? (
                <TrendingUp className="h-3 w-3" />
              ) : (
                <TrendingDown className="h-3 w-3" />
              )}
              {trend.value >= 0 ? "+" : ""}
              {trend.value}%
              {trend.label ? (
                <span className="hidden text-current/60 sm:inline"> {trend.label}</span>
              ) : null}
            </p>
          ) : hint ? (
            <p className="mt-1 truncate font-saveful text-xs text-gray-500">{hint}</p>
          ) : null}
        </div>
        <div className={`shrink-0 rounded-xl p-2.5 ${accentMap[accent]}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
    </motion.div>
  );

  return href ? <Link href={href} className="block h-full">{card}</Link> : card;
}

export function PortalPanel({
  title,
  subtitle,
  children,
  action,
  className = "",
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        "rounded-2xl border border-[#E7E4DC] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)] sm:p-5",
        className,
      )}
    >
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="font-saveful-bold text-base text-gray-900 sm:text-lg">{title}</h2>
          {subtitle ? (
            <p className="mt-0.5 font-saveful text-xs leading-relaxed text-gray-500">{subtitle}</p>
          ) : null}
        </div>
        {action ? <div className="shrink-0 self-start">{action}</div> : null}
      </div>
      {children}
    </motion.div>
  );
}

export function PortalChip({
  active,
  children,
  onClick,
}: {
  active?: boolean;
  children: ReactNode;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex min-h-9 shrink-0 items-center rounded-full border px-3.5 font-saveful-semibold text-sm transition",
        active
          ? "border-saveful-green bg-saveful-green text-white"
          : "border-[#E2DFD6] bg-white text-[#4F4E4A] hover:border-[#B9C9C2] hover:bg-[#FAF9F6]",
      )}
    >
      {children}
    </button>
  );
}

export function StatusBadge({
  tone,
  children,
}: {
  tone: "green" | "amber" | "blue" | "red" | "slate";
  children: ReactNode;
}) {
  const tones = {
    green: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-700",
    blue: "bg-blue-50 text-blue-700",
    red: "bg-red-50 text-red-700",
    slate: "bg-gray-100 text-gray-600",
  };

  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-saveful-semibold text-xs leading-5 ${tones[tone]}`}>
      {children}
    </span>
  );
}
