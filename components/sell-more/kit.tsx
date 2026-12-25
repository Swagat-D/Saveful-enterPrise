"use client";

/**
 * Sell More building blocks, with the sizes and colours of docs/savers/design/desktop/code/D08–D11: purple for Sell More
 * actions, sections and tabs, the portal's green for verified, completed and links, orange for waiting, red only for
 * failures, rejections and recalls. Tables, charts and KPI cards are the shared ones of `components/savers/dashboard`.
 */
import {
  useEffect,
  useId,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Info, Loader2, Minus, Package, Plus, RotateCw, ShieldCheck } from "lucide-react";
import { Modal } from "@/components/consolidated/Modal";
import { card, INK, LINE, MUTED } from "@/components/savers/dashboard/kit";
import { currencySymbol } from "@/lib/saversFormat";
import { sellMoreCopy } from "@/lib/sell-more/copy";
import { getSellMoreError, sellMoreErrorMessage, type SellMoreError } from "@/lib/sell-more/errors";
import { partyName, partyPlace, timeLeftText } from "@/lib/sell-more/format";
import type { Deadline, Pagination, Party } from "@/lib/sellMoreTypes";
import { cn } from "@/lib/utils";

export const focusRing = "outline-none focus-visible:ring-2 focus-visible:ring-sell-more/40 focus-visible:ring-offset-1";

// ─── Page frame ────────────────────────────────────────────────────────────────────────────────────

export type Crumb = { label: string; href?: string };

/** The 1060px column: breadcrumb, header card, 12px between blocks (D08, D10, D11). */
export function SmPage({
  crumbs,
  title,
  subtitle,
  actions,
  children,
}: {
  crumbs: Crumb[];
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <nav aria-label="Breadcrumb" className={cn("font-saveful text-[10.5px] leading-[1.3]", MUTED)}>
        {crumbs.map((crumb, index) => (
          <span key={`${crumb.label}-${index}`}>
            {index > 0 ? " / " : null}
            {crumb.href ? (
              <Link href={crumb.href} className="hover:text-saveful-green hover:underline">
                {crumb.label}
              </Link>
            ) : (
              <span aria-current="page" className="break-words">
                {crumb.label}
              </span>
            )}
          </span>
        ))}
      </nav>
      <header className={cn(card, "flex flex-wrap items-center justify-between gap-3 px-4 py-[13px]")}>
        <div className="flex min-w-0 flex-1 basis-[240px] flex-col gap-[3px]">
          <h1 className={cn("break-words font-saveful-bold text-[17px] leading-[1.3]", INK)}>{title}</h1>
          {subtitle ? <div className={cn("font-saveful text-[11px] leading-[1.3]", MUTED)}>{subtitle}</div> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </header>
      {children}
    </>
  );
}

/** A card with the cream title strip and the purple marker; long content wraps, titles are real headings. */
export function SmSection({
  title,
  action,
  children,
  footer,
  className,
  flush = false,
  id,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  /** No padding around the body (lists with their own rows). */
  flush?: boolean;
  id?: string;
}) {
  return (
    <section id={id} className={cn(card, "flex min-w-0 scroll-mt-24 flex-col overflow-hidden", className)}>
      <div className={cn("flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b bg-[#F7F5F0] px-3.5 py-[11px]", LINE)}>
        <h2 className={cn("flex min-w-0 items-center gap-2 font-saveful-semibold text-[11px] uppercase leading-[1.3] tracking-[0.11em]", INK)}>
          <span className="h-3.5 w-[3px] shrink-0 rounded-[2px] bg-sell-more" aria-hidden />
          {title}
        </h2>
        {action}
      </div>
      <div className={cn("min-w-0 flex-1", flush ? "" : "px-3.5 py-3")}>{children}</div>
      {footer}
    </section>
  );
}

// ─── Buttons ───────────────────────────────────────────────────────────────────────────────────────

export type SmVariant = "primary" | "outline" | "secondary" | "green" | "danger" | "dangerOutline" | "quiet";
const VARIANT: Record<SmVariant, string> = {
  primary: "border-sell-more bg-sell-more text-white hover:brightness-110",
  outline: "border-sell-more bg-white text-sell-more hover:bg-sell-more-tint",
  secondary: "border-[#E6E2DA] bg-white text-[#1D1B20] hover:bg-[#F7F5F0]",
  green: "border-saveful-green bg-saveful-green text-white hover:brightness-110",
  danger: "border-[#B3261E] bg-[#B3261E] text-white hover:brightness-110",
  dangerOutline: "border-[#E9B9B5] bg-white text-[#B3261E] hover:bg-[#FCE8E6]",
  quiet: "border-transparent bg-transparent text-sell-more hover:bg-sell-more-tint",
};
const buttonClass = (variant: SmVariant, small: boolean, className?: string) =>
  cn(
    "inline-flex shrink-0 items-center justify-center gap-[7px] whitespace-nowrap rounded-[8px] border font-saveful-semibold transition motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50",
    "h-8 text-[12.5px]", // one height everywhere; `small` (rows and cards) only has less room at the sides
    small ? "px-3" : "px-[13px]",
    focusRing,
    VARIANT[variant],
    className,
  );

export function SmButton({
  variant = "primary",
  small = false,
  busy = false,
  busyLabel,
  icon,
  className,
  children,
  disabled,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: SmVariant;
  small?: boolean;
  busy?: boolean;
  busyLabel?: string;
  icon?: ReactNode;
}) {
  return (
    <button type={type} disabled={disabled || busy} aria-busy={busy || undefined} className={buttonClass(variant, small, className)} {...props}>
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden /> : icon}
      {busy && busyLabel ? busyLabel : children}
    </button>
  );
}

export function SmLink({
  href,
  variant = "primary",
  small = false,
  icon,
  className,
  children,
  label,
}: {
  href: string;
  variant?: SmVariant;
  small?: boolean;
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
  /** Full name for a screen reader when the text alone is not clear ("View & buy, Greek Yoghurt"). */
  label?: string;
}) {
  return (
    <Link href={href} aria-label={label} className={buttonClass(variant, small, className)}>
      {icon}
      {children}
    </Link>
  );
}

export const textLink = cn("rounded-[4px] font-saveful-semibold text-[12px] text-sell-more hover:underline", focusRing);

// ─── Pills and notices ─────────────────────────────────────────────────────────────────────────────

export type SmTone = "purple" | "green" | "orange" | "red" | "grey";
const PILL: Record<SmTone, string> = {
  purple: "bg-sell-more-tint text-sell-more",
  green: "bg-[#E7EFEA] text-saveful-green",
  orange: "bg-[#FFEBD6] text-[#9A4A00]",
  red: "bg-[#FCE8E6] text-[#B3261E]",
  grey: "bg-[#EFECE5] text-[#5E5966]",
};
export function SmPill({ tone, children, className }: { tone: SmTone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-block rounded-[6px] px-[7px] py-0.5 font-saveful-semibold text-[10.5px] leading-[1.35]", PILL[tone], className)}>
      {children}
    </span>
  );
}

const NOTICE = {
  info: "border-sell-more-border bg-sell-more-tint text-[#3B1D8F]",
  success: "border-[#CFE3D7] bg-[#E7EFEA] text-saveful-green",
  warning: "border-[#F3D5B5] bg-[#FFF4E8] text-[#7A3B00]",
  danger: "border-[#F2C7C2] bg-[#FCE8E6] text-[#B3261E]",
} as const;
const NOTICE_ICON = { info: Info, success: CheckCircle2, warning: AlertTriangle, danger: AlertTriangle } as const;

export function SmNotice({
  tone = "info",
  title,
  children,
  action,
}: {
  tone?: keyof typeof NOTICE;
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
}) {
  const Icon = NOTICE_ICON[tone];
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn("flex flex-col gap-2.5 rounded-[12px] border px-3.5 py-2.5 sm:flex-row sm:items-center", NOTICE[tone])}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <div className="min-w-0">
          <p className="break-words font-saveful-semibold text-[13px] leading-[1.4]">{title}</p>
          {children ? <div className="mt-0.5 break-words font-saveful text-[12px] leading-[1.45]">{children}</div> : null}
        </div>
      </div>
      {action ? <div className="flex shrink-0 flex-wrap gap-2">{action}</div> : null}
    </div>
  );
}

/** The message of a refused or failed action, beside the button that caused it. */
export function ActionError({ error, className }: { error: SellMoreError | null; className?: string }) {
  return error ? (
    <p role="alert" className={cn("font-saveful text-[12px] leading-[1.45] text-[#B3261E]", className)}>
      {sellMoreErrorMessage(error)}
    </p>
  ) : null;
}

/** "Offer sent. The seller has 24 hours to answer." Shown until the next action or for a few seconds. */
export function useDone(ms = 7000) {
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    if (!message) return;
    const id = window.setTimeout(() => setMessage(null), ms);
    return () => window.clearTimeout(id);
  }, [message, ms]);
  return [message, setMessage] as const;
}

// ─── Loading, errors, empty ────────────────────────────────────────────────────────────────────────

export function SmLoading({ rows = 4, inPanel = false }: { rows?: number; inPanel?: boolean }) {
  return (
    <div className={cn(!inPanel && cn(card, "p-4"), "flex flex-col gap-4")} aria-busy="true" role="status">
      <span className="sr-only">{sellMoreCopy.loading}</span>
      {Array.from({ length: rows }, (_, index) => (
        <span key={index} className="block space-y-2" aria-hidden>
          <span className="block h-3.5 w-2/5 animate-pulse rounded bg-[#EFECE5] motion-reduce:animate-none" />
          <span className="block h-3 w-3/5 animate-pulse rounded bg-[#F5F3EE] motion-reduce:animate-none" />
        </span>
      ))}
    </div>
  );
}

export function SmEmpty({
  title,
  children,
  action,
  icon,
  inPanel = false,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  inPanel?: boolean;
}) {
  return (
    <div className={cn(!inPanel && card, "flex flex-col items-center gap-2 px-6 py-10 text-center")}>
      <span data-icon-tile className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-sell-more-tint text-sell-more" aria-hidden>
        {icon ?? <Package className="h-5 w-5" />}
      </span>
      <p className={cn("mt-1 font-saveful-bold text-[14px] leading-[1.35]", INK)}>{title}</p>
      {children ? <div className={cn("max-w-md font-saveful text-[12.5px] leading-[1.5]", MUTED)}>{children}</div> : null}
      {action ? <div className="mt-2 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </div>
  );
}

export function SmError({
  error,
  onRetry,
  back,
  inPanel = false,
}: {
  error: SellMoreError | string;
  onRetry?: () => void;
  back?: { href: string; label: string };
  inPanel?: boolean;
}) {
  const missing =
    typeof error !== "string" && (error.code === "SELL_MORE_NOT_FOUND" || error.kind === "unavailable" || error.kind === "disabled");
  return (
    <div className={cn(!inPanel && card, "flex flex-col items-center gap-3 px-6 py-10 text-center")} role="alert">
      <AlertTriangle className="h-5 w-5 text-[#B3261E]" aria-hidden />
      <p className={cn("max-w-md font-saveful text-[13px] leading-[1.5]", INK)}>
        {typeof error === "string" ? error : sellMoreErrorMessage(error)}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        {onRetry && !missing ? (
          <SmButton variant="secondary" icon={<RotateCw className="h-3.5 w-3.5" aria-hidden />} onClick={onRetry}>
            {sellMoreCopy.retry}
          </SmButton>
        ) : null}
        {back ? (
          <SmLink variant="secondary" href={back.href}>
            {back.label}
          </SmLink>
        ) : null}
      </div>
    </div>
  );
}

/** Loading, error or the data; and a note above the data when a refresh failed. */
export function Loaded<T>({
  state,
  children,
  rows,
  back,
  inPanel,
}: {
  state: { data: T | null; error: SellMoreError | null; loading: boolean; reload: () => unknown };
  children: (data: T) => ReactNode;
  rows?: number;
  back?: { href: string; label: string };
  inPanel?: boolean;
}) {
  if (state.data === null) {
    return state.error ? (
      <SmError error={state.error} onRetry={() => void state.reload()} back={back} inPanel={inPanel} />
    ) : (
      <SmLoading rows={rows} inPanel={inPanel} />
    );
  }
  return (
    <>
      {state.error ? <OutOfDate error={state.error} onRetry={() => void state.reload()} /> : null}
      {children(state.data)}
    </>
  );
}

function OutOfDate({ error, onRetry }: { error: SellMoreError; onRetry: () => void }) {
  return (
    <SmNotice
      tone="warning"
      title={sellMoreCopy.outOfDate}
      action={
        <SmButton variant="secondary" small onClick={onRetry}>
          {sellMoreCopy.retry}
        </SmButton>
      }
    >
      {getSellMoreError(error).kind === "network" ? sellMoreCopy.offline : null}
    </SmNotice>
  );
}

// ─── Form controls ─────────────────────────────────────────────────────────────────────────────────

export const smInput =
  "h-[38px] w-full min-w-0 rounded-[9px] border border-[#CFC9BF] bg-white px-3 font-saveful text-[13px] text-[#1D1B20] outline-none transition placeholder:text-[#77727A] focus:border-sell-more focus:ring-2 focus:ring-sell-more/20 disabled:bg-[#F7F5F0] disabled:text-[#77727A] aria-[invalid=true]:border-[#B3261E]";

/** A label, its control and its hint or error, tied together for a screen reader. */
export function SmField({
  label,
  required,
  hint,
  error,
  className,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: ReactNode;
  error?: string | null;
  className?: string;
  children: (control: { id: string; "aria-invalid"?: true; "aria-describedby"?: string; "aria-required"?: true }) => ReactNode;
}) {
  const id = useId();
  const noteId = `${id}-note`;
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={id} className={cn("font-saveful-semibold text-[12.5px] leading-[1.35]", INK)}>
        {label}
        {required ? <span aria-hidden>*</span> : null}
      </label>
      {children({
        id,
        ...(error ? { "aria-invalid": true as const } : {}),
        ...(error || hint ? { "aria-describedby": noteId } : {}),
        ...(required ? { "aria-required": true as const } : {}),
      })}
      {error ? (
        <p id={noteId} role="alert" className="font-saveful text-[11.5px] leading-[1.4] text-[#B3261E]">
          {error}
        </p>
      ) : hint ? (
        <div id={noteId} className={cn("font-saveful text-[11.5px] leading-[1.4]", MUTED)}>
          {hint}
        </div>
      ) : null}
    </div>
  );
}

export function SmInput({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(smInput, className)} {...props} />;
}
export function SmTextarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={3} className={cn(smInput, "h-auto py-2 leading-[1.45]", className)} {...props} />;
}
/** Our own arrow: the browser's sits against the edge and indents the text more than the other fields. */
export const smSelect =
  "cursor-pointer appearance-none truncate bg-[url('/icons/select-arrow.svg')] bg-[length:14px_14px] bg-[position:right_11px_center] bg-no-repeat pr-8";

export function SmSelect({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(smInput, smSelect, className)} {...props}>
      {children}
    </select>
  );
}

/** An amount in the listing's currency, with the unit after it ("$ 12.00 a carton"). */
export function MoneyInput({
  currency,
  suffix,
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { currency: string; suffix?: string }) {
  return (
    <span
      className={cn(
        "flex h-[38px] min-w-0 items-center gap-1 rounded-[9px] border border-[#CFC9BF] bg-white px-3 focus-within:border-sell-more focus-within:ring-2 focus-within:ring-sell-more/20 has-[[aria-invalid=true]]:border-[#B3261E] has-[input:disabled]:bg-[#F7F5F0]",
        className,
      )}
    >
      <span className="font-saveful-semibold text-[13px] text-[#1D1B20]">{currencySymbol(currency)}</span>
      <input
        inputMode="decimal"
        autoComplete="off"
        className="h-full min-w-0 flex-1 bg-transparent font-saveful-semibold text-[13px] text-[#1D1B20] outline-none placeholder:font-saveful placeholder:text-[#77727A]"
        {...props}
      />
      {suffix ? <span className="shrink-0 font-saveful text-[11.5px] text-[#77727A]">{suffix}</span> : null}
    </span>
  );
}

/** D10 checkbox: 16px, 4px corners, purple when on. */
export function SmCheckbox({
  checked,
  onChange,
  children,
  end,
  disabled,
  invalid,
  className,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  children: ReactNode;
  /** Right-aligned text (a count). */
  end?: ReactNode;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
}) {
  return (
    <label className={cn("flex items-start gap-2", disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer", className)}>
      <span className="relative mt-px flex h-4 w-4 shrink-0">
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          onChange={(event) => onChange(event.target.checked)}
          className="peer h-4 w-4 cursor-[inherit] appearance-none rounded-[4px] border-[1.5px] border-[#BDB6C2] bg-white outline-none transition checked:border-sell-more checked:bg-sell-more focus-visible:ring-2 focus-visible:ring-sell-more/40 focus-visible:ring-offset-1 aria-[invalid=true]:border-[#B3261E] motion-reduce:transition-none"
        />
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className="pointer-events-none absolute inset-0 h-4 w-4 p-[2px] text-white opacity-0 peer-checked:opacity-100"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </span>
      <span className="min-w-0 flex-1 font-saveful text-[12px] leading-[1.4] text-[#1D1B20]">{children}</span>
      {end !== undefined ? <span className="shrink-0 font-saveful text-[11px] leading-[1.5] text-[#77727A]">{end}</span> : null}
    </label>
  );
}

/** One choice of several, as chips (radio buttons underneath, so arrow keys work). */
export function RadioChips<V extends string>({
  label,
  hideLabel = false,
  options,
  value,
  onChange,
  required,
  error,
  disabled,
}: {
  label: string;
  hideLabel?: boolean;
  options: { key: V; label: string; disabled?: boolean; note?: string }[];
  value: V | null;
  onChange: (value: V) => void;
  required?: boolean;
  error?: string | null;
  disabled?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className="min-w-0" disabled={disabled}>
      <legend className={cn("mb-1.5 font-saveful-semibold text-[12.5px] leading-[1.35]", INK, hideLabel && "sr-only")}>
        {label}
        {required ? <span aria-hidden>*</span> : null}
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.key}
            title={option.note}
            className={cn(
              "relative inline-flex min-h-8 items-center rounded-[9px] border px-3 py-1.5 font-saveful-semibold text-[12.5px] leading-[1.35] transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-sell-more/40 has-[:focus-visible]:ring-offset-1 motion-reduce:transition-none",
              value === option.key
                ? "border-sell-more bg-sell-more-tint text-sell-more"
                : "border-[#CFC9BF] bg-white text-[#1D1B20] hover:border-[#BDB6C2]",
              option.disabled || disabled ? "cursor-not-allowed opacity-55" : "cursor-pointer",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.key}
              checked={value === option.key}
              disabled={option.disabled}
              onChange={() => onChange(option.key)}
              className="absolute inset-0 cursor-[inherit] appearance-none rounded-[9px] outline-none"
            />
            {option.label}
          </label>
        ))}
      </div>
      {error ? (
        <p role="alert" className="mt-1.5 font-saveful text-[11.5px] leading-[1.4] text-[#B3261E]">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

/** Several choices as chips. */
export function CheckChips<V extends string>({
  label,
  options,
  value,
  onChange,
  required,
  error,
}: {
  label: string;
  options: { key: V; label: string }[];
  value: readonly V[];
  onChange: (value: V[]) => void;
  required?: boolean;
  error?: string | null;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className={cn("mb-1.5 font-saveful-semibold text-[12.5px] leading-[1.35]", INK)}>
        {label}
        {required ? <span aria-hidden>*</span> : null}
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const on = value.includes(option.key);
          return (
            <button
              key={option.key}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((key) => key !== option.key) : [...value, option.key])}
              className={cn(
                "min-h-8 rounded-[9px] border px-3 py-1.5 font-saveful-semibold text-[12.5px] leading-[1.35] transition motion-reduce:transition-none",
                focusRing,
                on ? "border-sell-more bg-sell-more-tint text-sell-more" : "border-[#CFC9BF] bg-white text-[#1D1B20] hover:border-[#BDB6C2]",
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      {error ? (
        <p role="alert" className="mt-1.5 font-saveful text-[11.5px] leading-[1.4] text-[#B3261E]">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

/** A whole number with − and + (M12 "Your order"). `step` is the listing's "multiples of". */
export function QuantityStepper({
  value,
  onChange,
  min,
  max,
  step = 1,
  label,
  invalid,
  disabled,
}: {
  /** The typed text, so the field can be empty while typing. */
  value: string;
  onChange: (value: string) => void;
  min: number;
  max: number;
  step?: number;
  label: string;
  invalid?: boolean;
  disabled?: boolean;
}) {
  const current = /^\d+$/.test(value) ? Number(value) : null;
  const move = (direction: 1 | -1) => {
    const next = current === null ? min : current + direction * step;
    onChange(String(Math.min(max, Math.max(min, next))));
  };
  const side = cn(
    "flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] border border-[#CFC9BF] bg-white text-[#1D1B20] hover:bg-[#F7F5F0] disabled:cursor-not-allowed disabled:opacity-40",
    focusRing,
  );
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}>
      <button type="button" aria-label={sellMoreCopy.less} disabled={disabled || (current !== null && current <= min)} onClick={() => move(-1)} className={side}>
        <Minus className="h-4 w-4" aria-hidden />
      </button>
      <input
        inputMode="numeric"
        aria-label={label}
        aria-invalid={invalid || undefined}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, "").slice(0, 9))}
        className={cn(smInput, "h-9 w-[84px] text-center font-saveful-bold text-[15px]")}
      />
      <button type="button" aria-label={sellMoreCopy.more} disabled={disabled || (current !== null && current >= max)} onClick={() => move(1)} className={side}>
        <Plus className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}

// ─── Dialog ────────────────────────────────────────────────────────────────────────────────────────

/** A dialog that can't be closed while its action is on the way. Focus stays inside; Escape closes. */
export function SmDialog({
  title,
  subtitle,
  busy = false,
  wide = false,
  onClose,
  footer,
  children,
}: {
  title: string;
  subtitle?: string | null;
  busy?: boolean;
  wide?: boolean;
  onClose: () => void;
  footer: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Modal visible wide={wide} title={title} subtitle={subtitle} onClose={busy ? noop : onClose}>
      {children ? <div className="flex flex-col gap-4">{children}</div> : null}
      <div className="mt-5 flex flex-wrap justify-end gap-2">{footer}</div>
    </Modal>
  );
}
const noop = () => undefined;

/** Asks once more before something that can't be undone. */
export function ConfirmStep({
  title,
  children,
  confirmLabel,
  tone = "primary",
  busy,
  error,
  canConfirm = true,
  onConfirm,
  onClose,
}: {
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  tone?: "primary" | "danger" | "green";
  busy: boolean;
  error?: SellMoreError | null;
  canConfirm?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <SmDialog
      title={title}
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <SmButton variant="secondary" onClick={onClose} disabled={busy}>
            {sellMoreCopy.back}
          </SmButton>
          <SmButton variant={tone} busy={busy} disabled={!canConfirm} onClick={onConfirm}>
            {confirmLabel}
          </SmButton>
        </>
      }
    >
      {children ? <div className="font-saveful text-[13px] leading-[1.5] text-[#4F4E4A]">{children}</div> : null}
      <ActionError error={error ?? null} />
    </SmDialog>
  );
}

// ─── Small parts ───────────────────────────────────────────────────────────────────────────────────

export function ProductImage({ url, className }: { url: string | null | undefined; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <span
      className={cn("flex shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-[#F5F3EE] text-[#BDB6C2]", className)}
      aria-hidden
    >
      {url && failed !== url ? (
        // eslint-disable-next-line @next/next/no-img-element -- signed URLs from the API, no optimisation
        <img src={url} alt="" loading="lazy" onError={() => setFailed(url)} className="h-full w-full object-contain p-1.5" />
      ) : (
        <Package className="h-1/3 w-1/3" strokeWidth={1.5} />
      )}
    </span>
  );
}

/** The other business with its verified mark. A hidden seller shows only the server's description. */
export function PartyLine({ party, distanceKm, className }: { party: Party; distanceKm?: number | null; className?: string }) {
  const place = partyPlace(party);
  return (
    <span className={cn("flex min-w-0 items-start gap-1 font-saveful text-[11px] leading-[1.4]", MUTED, className)}>
      {party.verified ? <ShieldCheck className="mt-px h-3 w-3 shrink-0 text-saveful-green" aria-label={sellMoreCopy.verified} /> : null}
      <span className="min-w-0 break-words">
        {partyName(party)}
        {place ? ` · ${place}` : ""}
        {distanceKm != null ? ` · ${distanceKm} km` : ""}
      </span>
    </span>
  );
}

export type InfoRow = { label: string; value: ReactNode };
/** Label on the left, value on the right; long values wrap. */
export function InfoRows({ rows }: { rows: (InfoRow | null | false | undefined)[] }) {
  return (
    <dl className="flex flex-col">
      {rows.filter((row): row is InfoRow => Boolean(row)).map((row) => (
        <div key={row.label} className={cn("flex items-start justify-between gap-4 border-t py-2 first:border-t-0", LINE)}>
          <dt className={cn("shrink-0 font-saveful text-[12px] leading-[1.45]", MUTED)}>{row.label}</dt>
          <dd className={cn("min-w-0 break-words text-right font-saveful-semibold text-[12.5px] leading-[1.4]", INK)}>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A share of 0–100 as a purple bar; the text beside it says the same in words. */
export function Progress({ percent: value, label }: { percent: number; label: string }) {
  const width = Math.max(0, Math.min(100, value));
  return (
    <div className="flex flex-col gap-1">
      <span className="h-1.5 w-full rounded-full bg-[#EFECE5]" aria-hidden>
        <span className="block h-full rounded-full bg-sell-more" style={{ width: `${width}%` }} />
      </span>
      <span className={cn("font-saveful text-[11.5px] leading-[1.35]", MUTED)}>{label}</span>
    </div>
  );
}

/**
 * Seconds left of a deadline. Counted down from the server's `secondsLeft` with the browser's running clock, so a wrong
 * computer time changes nothing.
 */
export function useSecondsLeft(deadline: Deadline | null | undefined): number | null {
  const at = deadline?.at ?? null;
  const total = deadline?.secondsLeft ?? null;
  const [state, setState] = useState<{ at: string | null; total: number | null; passed: number }>({ at, total, passed: 0 });
  if (state.at !== at || state.total !== total) setState({ at, total, passed: 0 });
  useEffect(() => {
    if (total === null) return;
    const start = performance.now();
    const id = window.setInterval(() => {
      const passed = Math.floor((performance.now() - start) / 1000);
      setState((previous) => ({ ...previous, passed }));
    }, 15000);
    return () => window.clearInterval(id);
  }, [at, total]);
  return total === null ? null : Math.max(0, total - state.passed);
}

/** "18 h left" on orange; red when the time is up. */
export function TimeLeft({ deadline }: { deadline: Deadline | null | undefined }) {
  const seconds = useSecondsLeft(deadline);
  if (seconds === null) return null;
  return <SmPill tone={seconds <= 0 ? "red" : "orange"}>{timeLeftText(seconds)}</SmPill>;
}

export function Pager({ pagination, onPage }: { pagination: Pagination | undefined; onPage: (page: number) => void }) {
  if (!pagination || pagination.totalPages <= 1) return null;
  const { page, totalPages } = pagination;
  return (
    <nav aria-label={sellMoreCopy.pages} className="flex items-center justify-end gap-2">
      <SmButton
        variant="secondary"
        small
        disabled={page <= 1}
        icon={<ChevronLeft className="h-3.5 w-3.5" aria-hidden />}
        onClick={() => onPage(page - 1)}
      >
        {sellMoreCopy.previous}
      </SmButton>
      <span className={cn("font-saveful text-[12px]", MUTED)} aria-live="polite">
        {sellMoreCopy.pageOf(page, totalPages)}
      </span>
      <SmButton variant="secondary" small disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
        {sellMoreCopy.next}
        <ChevronRight className="h-3.5 w-3.5" aria-hidden />
      </SmButton>
    </nav>
  );
}

/** Small tabs inside a page ("Live (3)", "Drafts (1)"), linked to the address. */
export function SubTabs<V extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: { key: V; label: string }[];
  value: V;
  onChange: (value: V) => void;
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex max-w-full gap-1 self-start overflow-x-auto rounded-[10px] border border-[#E6E2DA] bg-white p-1">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          role="tab"
          aria-selected={tab.key === value}
          onClick={() => onChange(tab.key)}
          className={cn(
            "shrink-0 whitespace-nowrap rounded-[7px] px-3 py-1.5 font-saveful-semibold text-[12px] leading-[1.3]",
            focusRing,
            tab.key === value ? "bg-sell-more-tint text-sell-more" : "text-[#5E5966] hover:bg-[#F7F5F0]",
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
