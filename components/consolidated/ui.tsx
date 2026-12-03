"use client";

/**
 * Building blocks for the Consolidated Collections pages, on the portal's shared vocabulary:
 * warm off-white page, white cards with a hairline border, Saveful green for the primary
 * action and selection, kale for status and progress, sentence-case headings and badges.
 */

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Icon, type IconName } from "@/components/consolidated/Icon";
import { palette } from "@/lib/ui/palette";
import { cn } from "@/lib/utils";

export const cc = {
  hairline: "#E7E4DC",
  tint: "#EEF7F2",
  tintStrong: "#DCEFE3",
  tintBorder: "#C9E2D2",
  warnBg: "#FFF4E5",
  warnBorder: "#F2D2A4",
  warnText: "#94500A",
  dangerBg: "#FDECE8",
  dangerBorder: "#F1C4B7",
  muted: "#F6F5F1",
};

// ─── Text ────────────────────────────────────────────────────────────────────

export type TextVariant =
  | "h4"
  | "h5"
  | "h6"
  | "h8"
  | "subheading"
  | "bodyBold"
  | "body"
  | "bodySmall"
  | "meta"
  | "caption"
  | "label";

const VARIANT: Record<TextVariant, string> = {
  h4: "font-saveful-bold text-2xl leading-tight",
  h5: "font-saveful-bold text-[22px] leading-tight",
  h6: "font-saveful-bold text-lg leading-snug",
  h8: "font-saveful-bold text-base leading-snug",
  subheading: "font-saveful-bold text-[18px] leading-snug",
  bodyBold: "font-saveful-semibold text-[15px] leading-snug",
  body: "font-saveful text-[15px] leading-relaxed",
  bodySmall: "font-saveful text-sm leading-relaxed",
  meta: "font-saveful text-[13px] leading-snug",
  caption: "font-saveful-semibold text-[11px] uppercase tracking-[0.06em]",
  label: "font-saveful-bold text-[11px] uppercase tracking-[0.14em]",
};

const CLAMP: Record<number, string> = { 1: "truncate", 2: "line-clamp-2", 3: "line-clamp-3", 4: "line-clamp-4" };

export function T({
  variant = "body",
  color,
  className,
  children,
  as: As = "p",
  style,
  clamp,
}: {
  variant?: TextVariant;
  color?: string;
  className?: string;
  children?: React.ReactNode;
  as?: "p" | "span" | "h1" | "h2" | "h3" | "div";
  style?: React.CSSProperties;
  /** Number of lines before truncation (numberOfLines). */
  clamp?: number;
}) {
  return (
    <As
      className={cn(VARIANT[variant], clamp ? CLAMP[clamp] ?? "line-clamp-3" : undefined, className)}
      style={{ color: color ?? palette.black, ...style }}
    >
      {children}
    </As>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

/**
 * Page header: back link, title and subtitle on the left, actions on the right.
 * On narrow screens the actions drop below the title.
 */
export function HeroHeader({
  title,
  subtitle,
  backHref,
  backLabel = "Back",
  onBack,
  right,
}: {
  title: string;
  subtitle?: string | null;
  /** `null` for top-level pages (reached from the sidebar): no back link. */
  backHref?: string | null;
  backLabel?: string;
  onBack?: () => void;
  right?: React.ReactNode;
  /** Kept for older call sites; the header no longer has a coloured band. */
  tone?: "kale" | "eggplant";
}) {
  const router = useRouter();
  const back = () => {
    if (onBack) return onBack();
    if (backHref) return router.push(backHref);
    router.back();
  };
  return (
    <header className="flex flex-col gap-3">
      {backHref === null ? null : <button
        type="button"
        onClick={back}
        className="-ml-1 inline-flex items-center gap-1 self-start rounded-lg px-1 py-0.5 font-saveful-semibold text-sm transition hover:bg-black/[0.04]"
        style={{ color: palette.stone }}
      >
        <Icon name="chevron-back" size={16} color={palette.stone} />
        {backLabel}
      </button>}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="break-words font-saveful-bold text-[26px] leading-tight sm:text-3xl" style={{ color: palette.black }}>
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-1.5 max-w-2xl font-saveful text-sm leading-relaxed sm:text-[15px]" style={{ color: palette.stone }}>
              {subtitle}
            </p>
          ) : null}
        </div>
        {right ? <div className="flex shrink-0 flex-wrap items-center gap-2">{right}</div> : null}
      </div>
    </header>
  );
}

const PAGE_WIDTH = { narrow: "max-w-3xl", default: "max-w-5xl", wide: "max-w-[1200px]" } as const;

/** The page frame every consolidated page sits in: same padding and background as the rest of the portal. */
export function Page({
  children,
  className,
  width = "default",
}: {
  children: React.ReactNode;
  className?: string;
  width?: keyof typeof PAGE_WIDTH;
}) {
  return (
    <div className="min-h-full bg-[#F7F6F2] px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
      <div className="mx-auto w-full max-w-[1200px]">
        <div className={cn("flex w-full flex-col gap-4 pb-12 sm:gap-5", PAGE_WIDTH[width], className)}>{children}</div>
      </div>
    </div>
  );
}

/** Main column plus a side panel from `lg` up; stacked (main first) below. */
export function Columns({ children, aside, className }: { children: React.ReactNode; aside?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("grid items-start gap-4 sm:gap-5", aside && "lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]", className)}>
      <div className="flex min-w-0 flex-col gap-4 sm:gap-5">{children}</div>
      {aside ? <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-6">{aside}</aside> : null}
    </div>
  );
}

/** A titled block: heading close to its content, consistent spacing between blocks. */
export function Section({
  title,
  caption,
  action,
  children,
  className,
}: {
  title: string;
  caption?: string | null;
  action?: { label: string; onPress: () => void } | null;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("flex flex-col gap-2.5", className)}>
      <SectionTitle title={title} caption={caption} action={action} className="mt-0" />
      {children}
    </section>
  );
}

// ─── Surfaces ────────────────────────────────────────────────────────────────

type Tone = "default" | "tint" | "warn" | "danger" | "muted";

const toneStyle: Record<Tone, React.CSSProperties> = {
  default: { backgroundColor: palette.white, borderColor: cc.hairline },
  tint: { backgroundColor: cc.tint, borderColor: cc.tintBorder },
  warn: { backgroundColor: cc.warnBg, borderColor: cc.warnBorder },
  danger: { backgroundColor: cc.dangerBg, borderColor: cc.dangerBorder },
  muted: { backgroundColor: cc.muted, borderColor: "transparent" },
};

export function Surface({
  children,
  tone = "default",
  className,
  style,
  onPress,
  href,
  padded = true,
  label,
}: {
  children: React.ReactNode;
  tone?: Tone;
  className?: string;
  style?: React.CSSProperties;
  onPress?: () => void;
  href?: string;
  padded?: boolean;
  label?: string;
}) {
  const classes = cn(
    "block rounded-2xl border text-left",
    tone === "default" && "shadow-[0_1px_2px_rgba(16,24,40,0.04)]",
    padded && "p-4 sm:p-5",
    (onPress || href) && "w-full transition hover:brightness-[0.985] active:opacity-90",
    className,
  );
  const merged = { ...toneStyle[tone], ...style };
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
    <div className={classes} style={merged}>
      {children}
    </div>
  );
}

export function SectionTitle({
  title,
  caption,
  action,
  className,
}: {
  title: string;
  caption?: string | null;
  action?: { label: string; onPress: () => void } | null;
  className?: string;
}) {
  return (
    <div className={cn("-mb-1.5 mt-2 flex items-end gap-3 sm:-mb-2", className)}>
      <div className="min-w-0 flex-1">
        <T variant="h8">{title}</T>
        {caption ? (
          <T variant="meta" color={palette.stone} className="mt-0.5">
            {caption}
          </T>
        ) : null}
      </div>
      {action ? (
        <button type="button" onClick={action.onPress} className="py-1 pl-3 font-saveful-semibold text-[15px]" style={{ color: palette.primary }}>
          {action.label}
        </button>
      ) : null}
    </div>
  );
}

// ─── Buttons ─────────────────────────────────────────────────────────────────

export function ActionButton({
  label,
  onPress,
  href,
  variant = "primary",
  size = "default",
  icon,
  className,
  textColor,
  disabled = false,
  loading = false,
  type = "button",
}: {
  label: string;
  onPress?: () => void;
  href?: string;
  variant?: "primary" | "secondary" | "ghost";
  size?: "default" | "compact";
  icon?: IconName;
  className?: string;
  textColor?: string;
  disabled?: boolean;
  loading?: boolean;
  type?: "button" | "submit";
}) {
  const primary = variant === "primary";
  const compact = size === "compact";
  const inactive = disabled || loading;
  const color = inactive ? "#9A958C" : textColor ?? (primary ? "#FFFFFF" : palette.primary);
  const secondary = variant === "secondary";
  const style: React.CSSProperties = {
    color,
    backgroundColor: inactive
      ? variant === "ghost"
        ? "transparent"
        : "#E9E5DD"
      : primary
        ? palette.primary
        : variant === "secondary"
          ? palette.white
          : "transparent",
    borderColor: secondary ? (inactive ? "#E9E5DD" : "#D6D2C8") : "transparent",
  };
  const classes = cn(
    "inline-flex items-center justify-center gap-2 border transition disabled:cursor-not-allowed",
    primary && !inactive && "shadow-sm hover:brightness-110",
    secondary && !inactive && "shadow-sm hover:bg-[#F6F5F1]",
    variant === "ghost" && !inactive && "hover:bg-black/[0.04]",
    compact ? "min-h-9 rounded-lg px-3 font-saveful-semibold text-sm" : "min-h-10 rounded-xl px-4 font-saveful-semibold text-sm",
    className,
  );
  const content = (
    <>
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : icon ? <Icon name={icon} size={compact ? 16 : 18} color={color} /> : null}
      <span className="truncate">{label}</span>
    </>
  );
  if (href && !inactive) {
    return (
      <Link href={href} className={classes} style={style}>
        {content}
      </Link>
    );
  }
  return (
    <button type={type} onClick={inactive ? undefined : onPress} disabled={inactive} aria-busy={loading} className={classes} style={style}>
      {content}
    </button>
  );
}

/** A compact action for the green hero header. */
export function HeaderAction({ icon, label, onPress, href }: { icon: IconName; label: string; onPress?: () => void; href?: string }) {
  const classes = "inline-flex h-10 items-center gap-1.5 rounded-xl px-4 font-saveful-semibold text-sm text-white shadow-sm transition hover:opacity-90";
  if (href) {
    return (
      <Link href={href} className={classes} style={{ backgroundColor: palette.primary }}>
        <Icon name={icon} size={16} color="#fff" />
        {label}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onPress} className={classes} style={{ backgroundColor: palette.primary }}>
      <Icon name={icon} size={16} color="#fff" />
      {label}
    </button>
  );
}

// ─── Icons, pills, chips ─────────────────────────────────────────────────────

export function IconBubble({
  name,
  color = palette.kale,
  background = cc.tintStrong,
  size = 40,
}: {
  name: IconName;
  color?: string;
  background?: string;
  size?: number;
}) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full"
      style={{ width: size, height: size, backgroundColor: background }}
    >
      <Icon name={name} size={Math.round(size * 0.48)} color={color} />
    </span>
  );
}

export function Pill({
  label,
  color,
  background,
  icon,
  dot,
}: {
  label: string;
  color: string;
  background: string;
  icon?: IconName;
  dot?: boolean;
}) {
  return (
    <span
      className="inline-flex max-w-full items-center gap-1.5 self-start rounded-full px-2.5 py-0.5 font-saveful-semibold text-xs leading-5"
      style={{ backgroundColor: background, color }}
    >
      {dot ? <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} /> : null}
      {icon ? <Icon name={icon} size={12} color={color} /> : null}
      <span className="truncate">{label}</span>
    </span>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  icon,
  disabled,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: IconName;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onPress}
      disabled={disabled}
      aria-pressed={selected}
      className={cn(
        "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 font-saveful-semibold text-sm transition disabled:opacity-45",
        !selected && "hover:border-[#B9C9C2] hover:bg-[#FAF9F6]",
      )}
      style={{
        borderColor: selected ? palette.primary : "#E2DFD6",
        backgroundColor: selected ? palette.primary : palette.white,
        color: selected ? "#fff" : palette.midgray,
      }}
    >
      {icon ? <Icon name={icon} size={15} color={selected ? "#fff" : palette.stone} /> : null}
      {label}
    </button>
  );
}

export function Segmented<V extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: V; label: string; count?: number }[];
  value: V;
  onChange: (value: V) => void;
}) {
  return (
    <div role="tablist" className="flex gap-1 rounded-xl border p-1" style={{ backgroundColor: "#F1F0EB", borderColor: cc.hairline }}>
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
              "flex min-h-9 flex-1 items-center justify-center rounded-lg px-3 font-saveful-semibold text-sm transition",
              on ? "shadow-[0_1px_2px_rgba(16,24,40,0.08)]" : "hover:text-[#1A1A1B]",
            )}
            style={{ backgroundColor: on ? palette.white : "transparent", color: on ? palette.black : palette.stone }}
          >
            {option.label}
            {option.count ? ` · ${option.count}` : ""}
          </button>
        );
      })}
    </div>
  );
}

// ─── Data display ────────────────────────────────────────────────────────────

export function InfoRow({
  icon,
  label,
  value,
  sub,
  valueColor = palette.black,
}: {
  icon: IconName;
  label: string;
  value: React.ReactNode;
  sub?: string | null;
  valueColor?: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 w-5 shrink-0 text-center">
        <Icon name={icon} size={18} color={palette.kale} />
      </span>
      <div className="min-w-0 flex-1">
        <T variant="meta" color={palette.stone}>
          {label}
        </T>
        {typeof value === "string" || typeof value === "number" ? (
          <T variant="bodyBold" color={valueColor} className="mt-px break-words">
            {value}
          </T>
        ) : (
          value
        )}
        {sub ? (
          <T variant="meta" color={palette.midgray}>
            {sub}
          </T>
        ) : null}
      </div>
    </div>
  );
}

const STAT_COLS: Record<number, string> = { 1: "", 2: "@xs:grid-cols-2", 3: "@md:grid-cols-3", 4: "@lg:grid-cols-4" };

/** Figures as small tiles: two per row in a narrow column, all in one row once the column has room (max four). */
export function StatGrid({ children }: { children: React.ReactNode }) {
  const items = React.Children.toArray(children).filter(Boolean);
  const cols = Math.min(4, items.length);
  return (
    <div className="@container">
      <div className={cn("grid grid-cols-2 gap-2.5", STAT_COLS[cols], items.length % 2 === 1 && "[&>*:last-child]:col-span-2 @md:[&>*:last-child]:col-span-1")}>
        {items.map((cell, index) => (
          <div key={index} className="min-w-0 rounded-xl px-3.5 py-3" style={{ backgroundColor: cc.muted }}>
            {cell}
          </div>
        ))}
      </div>
    </div>
  );
}

export function Stat({
  label,
  value,
  unit,
  icon,
  accent = palette.kale,
}: {
  label: string;
  value: string;
  unit?: string;
  icon?: IconName;
  accent?: string;
}) {
  const empty = value === "—";
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-start gap-1.5">
        {icon ? <span className="mt-0.5 shrink-0"><Icon name={icon} size={14} color={accent} /></span> : null}
        <T variant="meta" color={palette.stone} className="min-w-0 flex-1 leading-tight">
          {label}
        </T>
      </div>
      <div className="flex items-baseline gap-1">
        <T variant="subheading" color={empty ? palette.stone : palette.black} className="tabular-nums">
          {value}
        </T>
        {unit && !empty ? (
          <T variant="meta" color={palette.stone} as="span">
            {unit}
          </T>
        ) : null}
      </div>
    </div>
  );
}

export function ProgressBar({ value, total, color = palette.kale }: { value: number; total: number; color?: string }) {
  const pct = total > 0 ? Math.max(0, Math.min(1, value / total)) : 0;
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={value}
      className="h-1.5 overflow-hidden rounded-full"
      style={{ backgroundColor: "#E8E2D5" }}
    >
      <div className="h-full rounded-full" style={{ width: `${pct * 100}%`, backgroundColor: color }} />
    </div>
  );
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn("h-px", className)} style={{ backgroundColor: cc.hairline }} />;
}

/** Vertical progress through a sequence, e.g. Listed → Dropped off → Received. */
export function StepTrack({ steps, current }: { steps: (string | { label: string; detail?: string | null })[]; current: number }) {
  return (
    <div>
      {steps.map((raw, index) => {
        const step = typeof raw === "string" ? { label: raw, detail: null } : raw;
        const done = index < current;
        const active = index === current;
        return (
          <div key={step.label} className="flex gap-3">
            <div className="flex w-[18px] flex-col items-center">
              <span
                className="flex h-[18px] w-[18px] items-center justify-center rounded-full"
                style={{
                  borderWidth: active ? 5 : 2,
                  borderStyle: "solid",
                  borderColor: done || active ? palette.kale : "#D3CCBE",
                  backgroundColor: done ? palette.kale : palette.white,
                }}
              >
                {done ? <Icon name="checkmark" size={11} color="#fff" strokeWidth={3} /> : null}
              </span>
              {index < steps.length - 1 ? (
                <span className="my-0.5 min-h-3.5 w-0.5 flex-1" style={{ backgroundColor: done ? palette.kale : "#E5DFD2" }} />
              ) : null}
            </div>
            <div className="flex flex-1 flex-col gap-0.5 pb-3.5">
              <T variant={active ? "bodyBold" : "bodySmall"} color={done || active ? palette.black : palette.stone}>
                {step.label}
              </T>
              {step.detail ? (
                <T variant="meta" color={palette.stone}>
                  {step.detail}
                </T>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── States ──────────────────────────────────────────────────────────────────

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: IconName;
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  return (
    <Surface className="flex flex-col items-center gap-2.5 px-5 py-10 text-center sm:py-12">
      <IconBubble name={icon} size={52} />
      <T variant="subheading" className="text-center">
        {title}
      </T>
      {body ? (
        <T variant="bodySmall" color={palette.stone} className="max-w-md text-center">
          {body}
        </T>
      ) : null}
      {action ? <div className="mt-2 w-full max-w-xs">{action}</div> : null}
    </Surface>
  );
}

export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <Surface className="flex animate-pulse flex-col gap-2.5">
      <div className="h-4 rounded-md" style={{ width: "45%", backgroundColor: "#EFEAE0" }} />
      {Array.from({ length: lines }).map((_, index) => (
        <div key={index} className="h-2.5 rounded-md" style={{ width: `${90 - index * 15}%`, backgroundColor: "#EFEAE0" }} />
      ))}
    </Surface>
  );
}

export function Notice({
  tone = "warn",
  icon,
  title,
  body,
  children,
}: {
  tone?: "warn" | "danger" | "tint" | "muted";
  icon?: IconName;
  title: string;
  body?: string | null;
  children?: React.ReactNode;
}) {
  const color = tone === "danger" ? palette.danger : tone === "warn" ? cc.warnText : tone === "tint" ? palette.kale : palette.midgray;
  return (
    <Surface tone={tone} className="flex flex-col gap-2.5">
      <div className="flex items-start gap-2.5">
        <span className="mt-px">
          <Icon
            name={icon ?? (tone === "danger" ? "alert-circle" : tone === "tint" ? "information-circle" : "warning")}
            size={18}
            color={color}
          />
        </span>
        <div className="min-w-0 flex-1">
          <T variant="bodyBold" color={tone === "muted" ? palette.black : color}>
            {title}
          </T>
          {body ? (
            <T variant="bodySmall" color={palette.midgray} className="mt-0.5">
              {body}
            </T>
          ) : null}
        </div>
      </div>
      {children}
    </Surface>
  );
}

/** A tappable list row with icon, text and chevron. */
export function NavRow({
  icon,
  title,
  subtitle,
  right,
  onPress,
  href,
}: {
  icon: IconName;
  title: string;
  subtitle?: string | null;
  right?: React.ReactNode;
  onPress?: () => void;
  href?: string;
}) {
  return (
    <Surface onPress={onPress} href={href} label={title} className="flex items-center gap-3 py-3.5">
      <IconBubble name={icon} />
      <div className="min-w-0 flex-1">
        <T variant="bodyBold" clamp={1}>
          {title}
        </T>
        {subtitle ? (
          <T variant="meta" color={palette.stone} clamp={2}>
            {subtitle}
          </T>
        ) : null}
      </div>
      {right}
      <Icon name="chevron-forward" size={16} color={palette.primary} />
    </Surface>
  );
}

/** Text input styled like the app's form fields. */
export function Field({
  label,
  hint,
  error,
  children,
}: {
  label?: string;
  hint?: string | null;
  error?: string | null;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      {label ? (
        <T variant="bodyBold" as="span" className="mb-1.5 block">
          {label}
        </T>
      ) : null}
      {children}
      {hint && !error ? (
        <T variant="meta" color={palette.stone} className="mt-1">
          {hint}
        </T>
      ) : null}
      {error ? (
        <T variant="meta" color={palette.danger} className="mt-1">
          {error}
        </T>
      ) : null}
    </label>
  );
}

export const inputClass =
  "w-full rounded-xl border bg-white px-3.5 py-2.5 font-saveful text-[15px] text-[#1A1A1B] outline-none transition placeholder:text-[#9A958C] focus:border-[#2D5F4F] focus:ring-2 focus:ring-[#2D5F4F]/15 border-[#D6D2C8]";

export function Toggle({ value, onChange, disabled, label }: { value: boolean; onChange: (next: boolean) => void; disabled?: boolean; label?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!value)}
      className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition disabled:opacity-50"
      style={{ backgroundColor: value ? palette.kale : "#D9D9D9" }}
    >
      <span className={cn("inline-block h-6 w-6 rounded-full bg-white shadow transition", value ? "translate-x-[22px]" : "translate-x-0.5")} />
    </button>
  );
}
