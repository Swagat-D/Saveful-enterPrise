"use client";

/**
 * Make Food Count building blocks, ported from the Saveful for Business app
 * (components/makeFoodCount/MfcAppUi.tsx, MfcStepper.tsx): cream page, purple
 * sentence-case titles, lilac panels with hairline lilac borders, purple pill
 * buttons with a lilac Back pill, chips that turn green with a tick when done.
 */

import React from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { MFC, MFC_STEPS } from "@/lib/mfc/constants";
import { palette } from "@/lib/ui/palette";
import { cn } from "@/lib/utils";
import { Icon, type IconName } from "@/components/consolidated/Icon";

export const mfcUi = {
  kaleTint: MFC.greenBg,
  orangeTint: MFC.orangeBg,
  eggplantTint: MFC.lilac,
  eggplantBorder: MFC.panelBorder,
  warnBg: "#FFF6EC",
  dangerBg: "#FDECE8",
  dangerBorder: "#F1C4B7",
  fieldBorder: MFC.inputBorder,
  track: "#EEE9F3",
} as const;

/** The column every Make Food Count page sits in (the cream frame comes from the food-count layout). */
export function MfcPage({ children, className, wide }: { children: React.ReactNode; className?: string; wide?: boolean }) {
  return (
    <div className={cn("flex w-full flex-col gap-5 pb-6", wide && "gap-5", className)}>{children}</div>
  );
}

// ─── Text ────────────────────────────────────────────────────────────────────

export function MfcText({
  children,
  className,
  color = MFC.ink,
  as: As = "p",
  style,
}: {
  children?: React.ReactNode;
  className?: string;
  color?: string;
  as?: "p" | "span" | "h1" | "h2" | "h3" | "div";
  style?: React.CSSProperties;
}) {
  return (
    <As className={className} style={{ color, ...style }}>
      {children}
    </As>
  );
}

// ─── Cards ───────────────────────────────────────────────────────────────────

export function MfcCard({
  children,
  className,
  style,
  tone = "default",
  padded = true,
  onPress,
  href,
  label,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  tone?: "default" | "tint";
  padded?: boolean;
  onPress?: () => void;
  href?: string;
  label?: string;
}) {
  const classes = cn(
    "block rounded-2xl border text-left",
    padded && "p-4",
    (onPress || href) && "w-full transition hover:brightness-[0.985] active:opacity-90",
    className,
  );
  const merged: React.CSSProperties = {
    backgroundColor: tone === "tint" ? MFC.panel : MFC.white,
    borderColor: MFC.panelBorder,
    ...style,
  };
  if (href) {
    return (
      <Link href={href} className={classes} style={merged} aria-label={label}>
        {children}
      </Link>
    );
  }
  if (onPress) {
    return (
      <button type="button" onClick={onPress} className={classes} style={merged} aria-label={label}>
        {children}
      </button>
    );
  }
  return (
    <div className={classes} style={merged} aria-label={label}>
      {children}
    </div>
  );
}

export function MfcSectionLabel({ children, color = MFC.ink, className }: { children: string; color?: string; className?: string }) {
  return (
    <h2 className={cn("font-saveful-bold text-lg leading-snug", className)} style={{ color }}>
      {children}
    </h2>
  );
}

export function MfcBackLink({ label = "Back", onPress, href }: { label?: string; onPress?: () => void; href?: string }) {
  const classes = "self-start font-saveful-semibold text-sm hover:underline";
  if (href) {
    return (
      <Link href={href} className={classes} style={{ color: MFC.purple }}>
        {`‹ ${label}`}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onPress} className={classes} style={{ color: MFC.purple }}>
      {`‹ ${label}`}
    </button>
  );
}

/** Title block: optional "‹ Back" link, grey breadcrumb, big purple title, grey intro line. */
export function MfcPageTitle({
  title,
  compact = false,
  subtitle,
  eyebrow,
  back,
  right,
}: {
  title: string;
  compact?: boolean;
  subtitle?: string | null;
  eyebrow?: string | null;
  back?: { label?: string; onPress?: () => void; href?: string } | null;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      {back ? <MfcBackLink label={back.label} onPress={back.onPress} href={back.href} /> : null}
      {eyebrow ? (
        <p className="font-saveful text-[13px]" style={{ color: MFC.muted }}>
          {eyebrow}
        </p>
      ) : null}
      <div className="flex items-start justify-between gap-3">
        <h1 className={cn("font-saveful-bold leading-tight", compact ? "text-xl sm:text-[22px]" : "text-2xl sm:text-[28px]")} style={{ color: MFC.ink }}>
          {title}
        </h1>
        {right}
      </div>
      {subtitle ? (
        <p className={cn("font-saveful", compact ? "text-sm" : "mt-0.5 text-[15px]")} style={{ color: MFC.muted }}>
          {subtitle}
        </p>
      ) : null}
    </div>
  );
}

// ─── Buttons ─────────────────────────────────────────────────────────────────

const CTA_TONES = {
  eggplant: { fill: MFC.purple, text: "#FFFFFF" },
  kale: { fill: MFC.greenText, text: "#FFFFFF" },
  orange: { fill: MFC.orangeText, text: "#FFFFFF" },
} as const;

export function MfcCta({
  label,
  onPress,
  href,
  variant = "primary",
  tone = "eggplant",
  arrow = false,
  icon,
  loading = false,
  disabled = false,
  compact = false,
  className,
  ariaLabel,
}: {
  label: string;
  onPress?: () => void;
  href?: string;
  variant?: "primary" | "secondary";
  tone?: keyof typeof CTA_TONES;
  arrow?: boolean;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  const primary = variant === "primary";
  const inactive = disabled || loading;
  const fill = primary ? (inactive ? MFC.disabled : CTA_TONES[tone].fill) : MFC.backPill;
  const color = primary ? "#FFFFFF" : inactive ? MFC.disabled : MFC.purple;
  const classes = cn(
    "inline-flex items-center justify-center gap-2 rounded-xl font-saveful-semibold transition disabled:cursor-not-allowed",
    primary && !inactive && "shadow-sm hover:brightness-110",
    !primary && !inactive && "hover:brightness-[0.97]",
    compact ? "min-h-9 px-3.5 text-sm" : "min-h-11 px-5 text-sm",
    className,
  );
  const content = (
    <>
      {loading ? <Loader2 className="h-4 w-4 animate-spin" color={color} /> : null}
      {icon && !loading ? <Icon name={icon} size={17} color={color} /> : null}
      <span className="truncate">{label}</span>
      {arrow && !loading ? <Icon name="arrow-forward" size={17} color={color} /> : null}
    </>
  );
  if (href && !inactive) {
    return (
      <Link href={href} className={classes} style={{ backgroundColor: fill, color }} aria-label={ariaLabel ?? label}>
        {content}
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={inactive ? undefined : onPress}
      disabled={inactive}
      aria-busy={loading}
      aria-label={ariaLabel ?? label}
      className={classes}
      style={{ backgroundColor: fill, color }}
    >
      {content}
    </button>
  );
}

// ─── Chips / tabs / badges ───────────────────────────────────────────────────

export function MfcChip({
  label,
  selected = false,
  done = false,
  onPress,
  leading,
  ariaLabel,
  className,
}: {
  label: string;
  selected?: boolean;
  done?: boolean;
  onPress: () => void;
  leading?: React.ReactNode;
  ariaLabel?: string;
  className?: string;
}) {
  const fill = selected ? MFC.lilac : done ? MFC.doneBg : MFC.white;
  const border = selected ? MFC.purple : done ? MFC.doneBorder : MFC.chipBorder;
  return (
    <button
      type="button"
      onClick={onPress}
      aria-label={ariaLabel ?? label}
      aria-pressed={selected}
      className={cn("inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 transition hover:brightness-[0.98]", className)}
      style={{ backgroundColor: fill, borderColor: border }}
    >
      {leading}
      <span className="truncate font-saveful-semibold text-[13px]" style={{ color: MFC.purple }}>
        {label}
      </span>
      {done ? <Icon name="checkmark" size={14} color={MFC.purple} /> : null}
    </button>
  );
}

export function MfcBadge({ label, color, background }: { label: string; color: string; background: string }) {
  return (
    <span className="inline-flex items-center rounded-full px-2.5 py-0.5 font-saveful-semibold text-[12px]" style={{ backgroundColor: background, color }}>
      {label}
    </span>
  );
}

export function MfcTabs<V extends string>({ options, value, onChange }: { options: { value: V; label: string }[]; value: V; onChange: (value: V) => void }) {
  return (
    <div role="tablist" className="flex gap-1 rounded-xl border p-1" style={{ backgroundColor: "#F1F0EB", borderColor: MFC.panelBorder }}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(option.value)}
            className={cn(
              "flex min-h-9 flex-1 items-center justify-center truncate rounded-lg px-2 font-saveful-semibold text-sm transition",
              on && "shadow-[0_1px_2px_rgba(16,24,40,0.08)]",
            )}
            style={{ backgroundColor: on ? "#FFFFFF" : "transparent", color: on ? MFC.ink : MFC.muted }}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

// ─── Notices / states ────────────────────────────────────────────────────────

type NoticeTone = "warn" | "danger" | "tint" | "muted";

const NOTICE: Record<NoticeTone, { bg: string; color: string }> = {
  tint: { bg: MFC.notice, color: MFC.purple },
  muted: { bg: MFC.panel, color: MFC.ink },
  warn: { bg: "#FFF6EC", color: "#94500A" },
  danger: { bg: "#FDECE8", color: palette.danger },
};

export function MfcNotice({
  tone = "warn",
  icon,
  title,
  body,
  children,
  className,
}: {
  tone?: NoticeTone;
  icon?: IconName;
  title: string;
  body?: string | null;
  children?: React.ReactNode;
  className?: string;
}) {
  const colors = NOTICE[tone];
  return (
    <div className={cn("flex flex-col gap-2.5 rounded-[14px] p-3.5", className)} style={{ backgroundColor: colors.bg }} role={tone === "danger" ? "alert" : undefined}>
      <div className="flex items-start gap-2.5">
        {icon || tone === "danger" || tone === "warn" ? (
          <span className="mt-px">
            <Icon name={icon ?? (tone === "danger" ? "alert-circle" : "warning")} size={17} color={colors.color} />
          </span>
        ) : null}
        <div className="min-w-0 flex-1">
          <p className={cn("font-saveful text-sm", body && "font-saveful-semibold")} style={{ color: colors.color }}>
            {title}
          </p>
          {body ? (
            <p className="mt-0.5 font-saveful text-sm" style={{ color: MFC.muted }}>
              {body}
            </p>
          ) : null}
        </div>
      </div>
      {children}
    </div>
  );
}

export function MfcEmpty({ icon, title, body, action }: { icon: IconName; title: string; body?: string; action?: React.ReactNode }) {
  return (
    <MfcCard tone="tint" className="flex flex-col items-center gap-2 px-5 py-7 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full" style={{ backgroundColor: MFC.lilac }}>
        <Icon name={icon} size={24} color={MFC.purple} />
      </span>
      <p className="font-saveful-semibold text-[15px]" style={{ color: MFC.ink }}>
        {title}
      </p>
      {body ? (
        <p className="max-w-sm font-saveful text-sm" style={{ color: MFC.muted }}>
          {body}
        </p>
      ) : null}
      {action ? <div className="mt-2 w-full">{action}</div> : null}
    </MfcCard>
  );
}

export function MfcSkeleton({ lines = 3 }: { lines?: number }) {
  return (
    <MfcCard tone="tint" className="flex animate-pulse flex-col gap-2.5">
      <div className="h-4 rounded-md" style={{ width: "45%", backgroundColor: mfcUi.track }} />
      {Array.from({ length: lines }).map((_, index) => (
        <div key={index} className="h-2.5 rounded-md" style={{ width: `${90 - index * 15}%`, backgroundColor: mfcUi.track }} />
      ))}
    </MfcCard>
  );
}

export function MfcNavRow({
  icon,
  leading,
  title,
  subtitle,
  right,
  onPress,
  href,
}: {
  icon?: IconName;
  leading?: React.ReactNode;
  title: string;
  subtitle?: string | null;
  right?: React.ReactNode;
  onPress?: () => void;
  href?: string;
}) {
  return (
    <MfcCard onPress={onPress} href={href} label={title} className="flex items-center gap-3">
      {leading ?? (
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: MFC.lilac }}>
          <Icon name={icon ?? "document-text-outline"} size={20} color={MFC.purple} />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate font-saveful-semibold text-[15px]" style={{ color: MFC.purple }}>
          {title}
        </p>
        {subtitle ? (
          <p className="line-clamp-2 font-saveful text-[13px]" style={{ color: MFC.muted }}>
            {subtitle}
          </p>
        ) : null}
      </div>
      {right}
      <Icon name="chevron-forward" size={16} color={MFC.purple} />
    </MfcCard>
  );
}

// ─── Stepper ─────────────────────────────────────────────────────────────────

const GREY = "#E2DFD6";

/** The four-step progress row: Select sources · Add quantities · Review · Finish. */
export function MfcStepper({ activeIndex, steps = MFC_STEPS }: { activeIndex: number; steps?: readonly string[] }) {
  const current = Math.max(0, Math.min(steps.length - 1, activeIndex));
  return (
    <div
      className="flex"
      role="progressbar"
      aria-label={`Step ${current + 1} of ${steps.length}: ${steps[current]}`}
      aria-valuemin={1}
      aria-valuemax={steps.length}
      aria-valuenow={current + 1}
    >
      {steps.map((label, index) => {
        const done = index < current;
        const active = index === current;
        const on = done || active;
        return (
          <div key={label} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
            <div className="flex w-full items-center">
              <span className="h-0.5 flex-1" style={{ backgroundColor: index === 0 ? "transparent" : index <= current ? MFC.purple : GREY }} />
              <span
                className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full font-saveful-bold text-[13px]"
                style={{ backgroundColor: on ? MFC.purple : GREY, color: on ? "#fff" : palette.stone }}
              >
                {done ? <Icon name="checkmark" size={14} color="#fff" strokeWidth={3} /> : index + 1}
              </span>
              <span className="h-0.5 flex-1" style={{ backgroundColor: index === steps.length - 1 ? "transparent" : index < current ? MFC.purple : GREY }} />
            </div>
            <span className="line-clamp-2 px-1 text-center font-saveful-semibold text-[12px] leading-tight" style={{ color: on ? MFC.purple : MFC.muted }}>
              {label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Sticky action bar at the foot of a step (Back · Next). */
export function MfcFooter({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="sticky bottom-0 z-10 -mx-4 -mb-6 mt-2 flex flex-wrap justify-end gap-2.5 border-t px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 [&>*]:flex-1 sm:[&>*]:min-w-[180px] sm:[&>*]:flex-none"
      style={{ backgroundColor: MFC.page, borderColor: MFC.divider }}
    >
      {children}
    </div>
  );
}
