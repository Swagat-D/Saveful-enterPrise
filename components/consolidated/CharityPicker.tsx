"use client";

/**
 * Choose charities (SPEC §7.2, screen S2). Reusable (SPEC §13.4): it knows nothing about
 * the schedule form. Full-screen under 640 px, a centred modal from `sm` up.
 */

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { consolidatedService } from "@/lib/consolidated/service";
import type { CharityOptions, CharityRef } from "@/lib/consolidated/types";
import { MAX_PREFERRED_CHARITIES, charityDetail } from "@/lib/consolidated/preferred";
import { palette } from "@/lib/ui/palette";
import { Icon } from "@/components/consolidated/Icon";
import { ActionButton as Button, T, cc, inputClass } from "@/components/consolidated/ui";

type Props = {
  visible: boolean;
  groupId: number;
  pointId: number | null;
  /** Already chosen, in rank order. */
  initial: CharityRef[];
  max?: number;
  onClose: () => void;
  /** `[]` = "Use any nearby charity". */
  onConfirm: (charities: CharityRef[]) => void;
};

export function CharityPicker(props: Props) {
  if (!props.visible || typeof document === "undefined") return null;
  // Mounted only while open, so every opening starts from `initial`.
  return createPortal(<PickerDialog {...props} />, document.body);
}

/** The answer for one request (`key`); a different key means that request is still loading. */
type Load = { key: string; status: "error" } | { key: string; status: "ready"; data: CharityOptions };

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

function PickerDialog({ groupId, pointId, initial, max = MAX_PREFERRED_CHARITIES, onClose, onConfirm }: Props) {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [selected, setSelected] = useState<CharityRef[]>(initial);
  const [result, setResult] = useState<Load | null>(null);
  const [attempt, setAttempt] = useState(0);
  const requestKey = `${pointId}|${debounced}|${attempt}`;
  const load: Load | { status: "loading" } = result && result.key === requestKey ? result : { status: "loading" };
  const dialogRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const controller = new AbortController();
    const key = `${pointId}|${debounced}|${attempt}`;
    consolidatedService
      .getCharityOptions(groupId, { pointId, q: debounced }, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ key, status: "ready", data });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ key, status: "error" });
      });
    return () => controller.abort();
  }, [groupId, pointId, debounced, attempt]);

  // Focus stays inside the dialog (like the app's modal); Escape closes; the page doesn't scroll behind.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    searchRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const nodes = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [onClose]);

  const isSelected = (siteId: number) => selected.some((row) => row.siteId === siteId);
  const toggle = (ref: CharityRef) => {
    setSelected((current) => {
      if (current.some((row) => row.siteId === ref.siteId)) return current.filter((row) => row.siteId !== ref.siteId);
      if (current.length >= max) return current; // AC3
      // BR3: one site per charity organisation.
      return [...current.filter((row) => !ref.orgId || row.orgId !== ref.orgId), ref];
    });
  };

  const data = load.status === "ready" ? load.data : null;
  const shownIds = new Set([...(data?.collectedBefore || []), ...(data?.nearby || [])].map((row) => row.siteId));
  // Chosen charities stay visible while a search hides them.
  const hiddenSelected = data ? selected.filter((row) => !shownIds.has(row.siteId)) : [];
  const noneEligible = data != null && data.eligibleCount === 0;
  const noMatch = data != null && !noneEligible && shownIds.size === 0;
  const atMax = selected.length >= max;
  const confirmLabel = selected.length === 0 ? "Use any nearby charity" : selected.length === 1 ? "Use 1 charity" : `Use ${selected.length} charities`;

  const renderGroup = (title: string, rows: CharityRef[]) =>
    rows.length ? (
      <div className="flex flex-col gap-2" role="group" aria-label={title}>
        <T variant="caption" color={palette.stone}>
          {title}
        </T>
        {rows.map((ref) => (
          <CharityRow key={ref.siteId} charity={ref} checked={isSelected(ref.siteId)} disabled={atMax && !isSelected(ref.siteId)} onToggle={() => toggle(ref)} />
        ))}
      </div>
    ) : null;

  return (
    <div className="fixed inset-0 z-[90] flex bg-black/40 sm:items-center sm:justify-center sm:p-4" onMouseDown={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="charity-picker-title"
        onMouseDown={(event) => event.stopPropagation()}
        className="flex h-full w-full flex-col bg-white sm:h-auto sm:max-h-[88vh] sm:max-w-xl sm:rounded-3xl sm:shadow-2xl"
      >
        <div className="flex items-start gap-3 px-5 pb-3 pt-5 sm:px-6 sm:pt-6">
          <div className="min-w-0 flex-1">
            <h2 id="charity-picker-title" className="font-saveful-bold text-xl" style={{ color: palette.black }}>
              Choose charities
            </h2>
            <T variant="meta" color={palette.stone} className="mt-1">
              Choose up to {max}. They&apos;re all asked at the same time.
            </T>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-black/5">
            <X className="h-5 w-5" color={palette.midgray} />
          </button>
        </div>

        <div className="px-5 pb-3 sm:px-6">
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2">
              <Icon name="search" size={16} color={palette.stone} />
            </span>
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by name or suburb"
              aria-label="Search by name or suburb"
              className={`${inputClass} pl-10`}
            />
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pb-4 sm:px-6" aria-live="polite" aria-busy={load.status === "loading"}>
          {load.status === "loading" ? (
            <div className="flex animate-pulse flex-col gap-2" aria-label="Loading charities">
              {[0, 1, 2, 3].map((index) => (
                <div key={index} className="flex items-center gap-3 rounded-2xl border p-3.5" style={{ borderColor: cc.hairline }}>
                  <div className="h-5 w-5 rounded-md" style={{ backgroundColor: "#EFEAE0" }} />
                  <div className="flex flex-1 flex-col gap-1.5">
                    <div className="h-3.5 rounded-md" style={{ width: `${70 - index * 8}%`, backgroundColor: "#EFEAE0" }} />
                    <div className="h-2.5 w-1/3 rounded-md" style={{ backgroundColor: "#EFEAE0" }} />
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {load.status === "error" ? (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <Icon name="cloud-offline-outline" size={28} color={palette.stone} />
              <T variant="bodySmall" color={palette.midgray}>
                Couldn&apos;t load charities.
              </T>
              <Button label="Try again" variant="secondary" size="compact" icon="refresh" onPress={() => setAttempt((n) => n + 1)} />
            </div>
          ) : null}

          {data ? (
            <>
              {hiddenSelected.length ? renderGroup("Chosen", hiddenSelected) : null}
              {noneEligible ? (
                <T variant="bodySmall" color={palette.midgray} className="py-6 text-center">
                  No charities collect from here yet.
                </T>
              ) : noMatch ? (
                <T variant="bodySmall" color={palette.midgray} className="py-6 text-center">
                  No charities match &quot;{debounced}&quot;.
                </T>
              ) : (
                <>
                  {renderGroup("Collected from you before", data.collectedBefore)}
                  {renderGroup("Also nearby", data.nearby)}
                </>
              )}
            </>
          ) : null}
        </div>

        <div className="flex items-center gap-4 border-t px-5 py-4 sm:px-6" style={{ borderColor: cc.hairline }}>
          <T variant="meta" color={palette.stone} className="hidden flex-1 sm:block" as="span">
            {selected.length} of {max} chosen
          </T>
          <Button
            label={confirmLabel}
            onPress={() => onConfirm(selected)}
            className="w-full sm:w-auto sm:min-w-[200px]"
            icon={selected.length ? "checkmark" : undefined}
          />
        </div>
      </div>
    </div>
  );
}

function CharityRow({ charity, checked, disabled, onToggle }: { charity: CharityRef; checked: boolean; disabled: boolean; onToggle: () => void }) {
  const detail = charityDetail(charity);
  const id = `charity-${charity.siteId}`;
  return (
    <label
      htmlFor={id}
      className={`flex items-center gap-3 rounded-2xl border p-3.5 transition ${disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:brightness-[0.985]"}`}
      style={{
        backgroundColor: checked ? cc.tint : palette.white,
        borderColor: checked ? palette.kale : cc.hairline,
        borderWidth: checked ? 1.5 : 1,
      }}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={onToggle}
        className="h-5 w-5 shrink-0 cursor-pointer disabled:cursor-not-allowed"
        style={{ accentColor: palette.kale }}
      />
      <span className="min-w-0 flex-1">
        <T variant="bodyBold" as="span" className="block truncate">
          {charity.name}
        </T>
        {detail ? (
          <T variant="meta" color={palette.stone} as="span" className="block">
            {detail}
          </T>
        ) : null}
      </span>
    </label>
  );
}
