"use client";

/**
 * "Who should collect?" on the Schedule Collection form (SPEC §7.1, screens S1, S3, S6, S7).
 * Controlled: the page owns the state and the picker.
 */

import { useRef } from "react";
import type { CharityRef, CollectorMode } from "@/lib/consolidated/types";
import { formatDistanceKm } from "@/lib/consolidated/preferred";
import { palette } from "@/lib/ui/palette";
import { Icon } from "@/components/consolidated/Icon";
import { ActionButton as Button, IconBubble, Notice, SectionTitle, Surface, T, cc } from "@/components/consolidated/ui";

type Props = {
  mode: CollectorMode;
  charities: CharityRef[];
  remember: boolean;
  /** Create and series edit only: an occurrence edit doesn't change the group's list. */
  showRemember: boolean;
  /** The form's "Sites must list food by" time, e.g. "1:30 pm" (updates live). */
  listByLabel: string;
  /** S7: the group's remembered charities, collapsed. */
  compact: boolean;
  /** §7.1.10: Preferred is unavailable (no eligible charities), with the explanation. */
  disabledReason: string | null;
  /** X6 / §6.4: read-only, with the reason. */
  locked: string | null;
  /** §7.1.13 inline validation. */
  error: string | null;
  /** §7.1.11 late-save warning (doesn't block saving). */
  lateWarning: string | null;
  /** §7.1.9 BR12 / point-change removals. */
  notices: string[];
  onModeChange: (mode: CollectorMode) => void;
  onRememberChange: (remember: boolean) => void;
  onExpand: () => void;
  onOpenPicker: () => void;
};

const OPTIONS: { value: CollectorMode; title: string; body: string; icon: string }[] = [
  {
    value: "PREFERRED_FIRST",
    title: "Preferred charities first",
    body: "We ask them when you save. The first to accept collects.",
    icon: "heart-outline",
  },
  {
    value: "ANY_NEARBY",
    title: "Any nearby charity",
    body: "Offered to everyone nearby. The first to claim collects.",
    icon: "people-outline",
  },
];

export function WhoShouldCollect(props: Props) {
  const { mode, charities, compact, locked, notices } = props;
  const showCompact = compact && !locked && mode === "PREFERRED_FIRST" && charities.length > 0;

  return (
    <section className="flex flex-col gap-2.5" aria-labelledby="who-should-collect">
      <div id="who-should-collect">
        <SectionTitle title="Who should collect?" />
      </div>
      {notices.map((text) => (
        <Notice key={text} tone="warn" icon="information-circle" title={text} />
      ))}
      {showCompact ? <CompactCard charities={charities} onChange={props.onExpand} /> : <FullCard {...props} />}
    </section>
  );
}

/** S7: the remembered charities, with Change to open the full section (AC10). */
function CompactCard({ charities, onChange }: { charities: CharityRef[]; onChange: () => void }) {
  return (
    <Surface className="flex items-start gap-3" style={{ backgroundColor: cc.tint, borderColor: palette.kale, borderWidth: 1.5 }}>
      <IconBubble name="heart-outline" size={38} color="#fff" background={palette.kale} />
      <div className="min-w-0 flex-1">
        <T variant="bodyBold">{charities.map((row) => row.name).join(", ")}</T>
        <T variant="meta" color={palette.stone}>
          Asked first, then any nearby charity
        </T>
      </div>
      <button
        type="button"
        onClick={onChange}
        className="shrink-0 rounded-lg px-2 py-1 font-saveful-semibold text-[15px] hover:bg-black/[0.04]"
        style={{ color: palette.primary }}
      >
        Change
      </button>
    </Surface>
  );
}

function FullCard({
  mode,
  charities,
  remember,
  showRemember,
  listByLabel,
  disabledReason,
  locked,
  error,
  lateWarning,
  onModeChange,
  onRememberChange,
  onOpenPicker,
}: Props) {
  const refs = useRef<Record<CollectorMode, HTMLButtonElement | null>>({ PREFERRED_FIRST: null, ANY_NEARBY: null });
  const isDisabled = (value: CollectorMode) => Boolean(locked) || (value === "PREFERRED_FIRST" && Boolean(disabledReason));

  // Arrow keys move between the two radios, like a native radio group.
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (!["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    const next: CollectorMode = mode === "PREFERRED_FIRST" ? "ANY_NEARBY" : "PREFERRED_FIRST";
    if (isDisabled(next)) return;
    onModeChange(next);
    refs.current[next]?.focus();
  };

  return (
    <Surface className="flex flex-col gap-3.5">
      {locked ? <Notice tone="muted" icon="lock-closed-outline" title={locked} /> : null}
      <div role="radiogroup" aria-label="Who should collect?" aria-disabled={Boolean(locked)} className="flex flex-col gap-2.5" onKeyDown={onKeyDown}>
        {OPTIONS.map((option) => {
          const selected = option.value === mode;
          const disabled = isDisabled(option.value);
          const preferred = option.value === "PREFERRED_FIRST";
          const expanded = preferred && selected && charities.length > 0;
          return (
            <div
              key={option.value}
              className="flex flex-col gap-3 rounded-[20px] border p-4 transition"
              style={{
                backgroundColor: selected ? cc.tint : palette.white,
                borderColor: selected ? palette.kale : preferred && error ? palette.danger : cc.hairline,
                borderWidth: selected || (preferred && error) ? 1.5 : 1,
                opacity: disabled && !selected ? 0.6 : 1,
              }}
            >
              <button
                ref={(node) => {
                  refs.current[option.value] = node;
                }}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-disabled={disabled}
                tabIndex={selected ? 0 : -1}
                onClick={() => {
                  if (!disabled && !selected) onModeChange(option.value);
                }}
                className={`flex w-full items-start gap-3 text-left ${disabled ? "cursor-not-allowed" : ""}`}
              >
                <IconBubble name={option.icon} size={38} color={selected ? "#fff" : palette.kale} background={selected ? palette.kale : cc.tint} />
                <span className="min-w-0 flex-1">
                  <T variant="bodyBold" as="span" className="block">
                    {option.title}
                  </T>
                  <T variant="meta" color={palette.stone} as="span" className="block">
                    {option.body}
                  </T>
                </span>
                <span
                  className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2"
                  style={{ borderColor: selected ? palette.kale : "#C9C2B4" }}
                  aria-hidden
                >
                  {selected ? <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: palette.kale }} /> : null}
                </span>
              </button>

              {preferred && disabledReason ? (
                <div className="flex items-start gap-2 rounded-xl bg-white/80 p-3">
                  <Icon name="information-circle-outline" size={16} color={palette.stone} />
                  <T variant="meta" color={palette.midgray} className="min-w-0 flex-1">
                    {disabledReason}
                  </T>
                </div>
              ) : null}

              {expanded ? (
                <div className="flex flex-col gap-3">
                  <ol className="flex flex-col divide-y overflow-hidden rounded-xl border bg-white" style={{ borderColor: cc.tintBorder }}>
                    {charities.map((row, index) => {
                      const meta = [row.suburb, formatDistanceKm(row.distanceKm)].filter(Boolean).join(" · ");
                      return (
                        <li key={row.siteId} className="flex items-center gap-3 px-3.5 py-2.5" style={{ borderColor: cc.hairline }}>
                          <span
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-saveful-bold text-xs tabular-nums"
                            style={{ backgroundColor: cc.tint, color: palette.kale }}
                            aria-label={`Asked ${index + 1}`}
                          >
                            {index + 1}
                          </span>
                          <T variant="bodySmall" className="min-w-0 flex-1 truncate font-saveful-semibold">
                            {row.name}
                          </T>
                          {meta ? (
                            <T variant="meta" color={palette.stone} as="span" className="shrink-0 tabular-nums">
                              {meta}
                            </T>
                          ) : null}
                        </li>
                      );
                    })}
                  </ol>
                  <div className="flex items-start gap-2">
                    <Icon name="time-outline" size={14} color={palette.kale} />
                    <T variant="meta" color={palette.midgray} className="min-w-0 flex-1">
                      <span className="font-saveful-semibold">If nobody accepts by {listByLabel},</span> it&apos;s offered to every nearby charity.
                    </T>
                  </div>
                  {lateWarning && !locked ? (
                    <div className="flex items-start gap-2 rounded-xl px-3 py-2.5" style={{ backgroundColor: cc.warnBg }} role="status">
                      <Icon name="warning" size={14} color={cc.warnText} />
                      <T variant="meta" color={cc.warnText} className="min-w-0 flex-1">
                        {lateWarning}
                      </T>
                    </div>
                  ) : null}
                  {!locked ? (
                    <div className="flex flex-col-reverse gap-3 border-t pt-3 sm:flex-row sm:items-center sm:justify-between" style={{ borderColor: cc.tintBorder }}>
                      {showRemember ? (
                        <label className="flex cursor-pointer items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={remember}
                            onChange={(event) => onRememberChange(event.target.checked)}
                            className="h-5 w-5 cursor-pointer"
                            style={{ accentColor: palette.kale }}
                          />
                          <T variant="bodySmall" as="span">
                            Remember for this group
                          </T>
                        </label>
                      ) : (
                        <span />
                      )}
                      <Button label="Change charities" variant="secondary" size="compact" icon="create-outline" onPress={onOpenPicker} className="self-start sm:self-auto" />
                    </div>
                  ) : null}
                </div>
              ) : null}

              {preferred && selected && !expanded && !locked ? (
                <Button label="Choose charities" variant="secondary" size="compact" icon="add" onPress={onOpenPicker} className="self-start" />
              ) : null}
              {preferred && error ? (
                <div role="alert">
                  <T variant="meta" color={palette.danger}>
                    {error}
                  </T>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </Surface>
  );
}
