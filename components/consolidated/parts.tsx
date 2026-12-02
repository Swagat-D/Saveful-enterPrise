"use client";

import { useState } from "react";
import { consolidatedService } from "@/lib/consolidated/service";
import type { CollectionDashboard, DashboardContribution, Declaration, HandoverMethod } from "@/lib/consolidated/types";
import {
  closesInLabel,
  collectionStatusColors,
  collectionStatusLabel,
  contributionStatusLabel,
  exceptionLabel,
  formatInTimezone,
  formatKg,
  formatTimeInZone,
  formatWindowInZone,
  handoverButtonLabel,
  handoverInstruction,
  handoverSuccessLabel,
  methodLabel,
  timeFieldLabel,
} from "@/lib/consolidated/utils";
import { showConfirmAlert, showErrorAlert, showSuccessAlert } from "@/lib/ui/alerts";
import { palette } from "@/lib/ui/palette";
import { Icon } from "@/components/consolidated/Icon";
import {
  ActionButton as Button,
  Divider,
  IconBubble,
  InfoRow,
  Pill,
  StepTrack,
  Surface,
  T,
  cc,
} from "@/components/consolidated/ui";

// ─── Status badge ────────────────────────────────────────────────────────────

function statusColorKey(status?: string | null): string {
  switch (status) {
    case "RECEIVED":
    case "COMPLETED":
      return "COMPLETED";
    case "HANDED_OVER":
      return "PUBLISHED";
    case "LATE_PENDING_APPROVAL":
      return "SUBMISSIONS_CLOSED";
    case "NOT_RECEIVED":
    case "REJECTED_LATE":
    case "EXCLUDED":
      return "EXPIRED";
    case "WITHDRAWN":
    case "CANCELLED":
    case "NO_CONTRIBUTION":
      return "CANCELLED";
    case "SUBMITTED":
      return "AWAITING_ITEM_CHECK";
    default:
      return "SCHEDULED";
  }
}

export function CollectionStatusBadge({
  status,
  kind = "collection",
  method,
}: {
  status?: string | null;
  kind?: "collection" | "contribution";
  method?: HandoverMethod | null;
}) {
  const colors = collectionStatusColors(kind === "collection" ? status : statusColorKey(status));
  const label = kind === "contribution" ? contributionStatusLabel(status, method) : collectionStatusLabel(status);
  return <Pill label={label} color={colors.color} background={colors.background} dot />;
}

// ─── Timeline card ───────────────────────────────────────────────────────────

/** The day's three deadlines, in the venue's timezone. */
export function CollectionTimesCard({
  method,
  timezone,
  times,
  status,
}: {
  method: HandoverMethod;
  timezone?: string | null;
  times: CollectionDashboard["times"];
  status?: string | null;
}) {
  const countdown = status === "OPEN" ? closesInLabel(times.submissionsCloseAt) : null;
  const internal = method === "INTERNAL_COLLECTION";
  return (
    <Surface className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <T variant="bodyBold">Timeline</T>
        {countdown ? <Pill label={countdown} color={palette.kale} background={cc.tint} icon="time-outline" /> : null}
      </div>
      <InfoRow icon="create-outline" label={timeFieldLabel("submissionsClose", method)} value={formatInTimezone(times.submissionsCloseAt, timezone)} />
      <Divider />
      <InfoRow
        icon={internal ? "walk-outline" : "archive-outline"}
        label={internal ? "Food ready → internal collection" : "Drop-off window"}
        value={formatWindowInZone(times.handoverStartAt, times.handoverEndAt, timezone)}
        sub={`${timeFieldLabel("handoverEnd", method)} ${formatInTimezone(times.handoverEndAt, timezone, { day: undefined, month: undefined })}`}
      />
      <Divider />
      <InfoRow icon="car-outline" label="Charity pickup window" value={formatWindowInZone(times.pickupStartAt, times.pickupEndAt, timezone)} />
      {times.reopenedUntil ? (
        <Pill
          label={`Reopened until ${formatInTimezone(times.reopenedUntil, timezone)}`}
          color={cc.warnText}
          background={cc.warnBg}
          icon="refresh"
        />
      ) : null}
    </Surface>
  );
}

// ─── Contribution row (dashboard) ────────────────────────────────────────────

const STAGE: Record<string, number> = { SUBMITTED: 1, LATE_PENDING_APPROVAL: 0, HANDED_OVER: 2, RECEIVED: 3, COMPLETED: 3 };

export function ContributionRow({
  contribution,
  timezone,
  method,
  canReceive,
  canManage,
  onReceipt,
  onExclude,
}: {
  contribution: DashboardContribution;
  timezone?: string | null;
  method?: HandoverMethod | null;
  canReceive?: boolean;
  canManage?: boolean;
  onReceipt?: () => void;
  onExclude?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const internal = method === "INTERNAL_COLLECTION";
  const verified = contribution.items.reduce((sum, item) => sum + Number(item.verifiedQtyKg ?? 0), 0);
  const submitted = contribution.items.reduce((sum, item) => sum + Number(item.submittedQtyKg || 0), 0);
  const received = contribution.receipt?.status === "RECEIVED";
  const notReceived = contribution.receipt?.status === "NOT_RECEIVED";
  const pendingReceipt = canReceive && !received && !notReceived && ["SUBMITTED", "HANDED_OVER"].includes(contribution.status);
  const stage = STAGE[contribution.status] ?? 0;

  return (
    <Surface className="flex flex-col gap-3">
      <button type="button" onClick={() => setOpen((value) => !value)} className="flex w-full items-start gap-3 text-left" aria-expanded={open}>
        <IconBubble
          name={received ? "checkmark-done" : notReceived ? "close" : "storefront-outline"}
          color={notReceived ? palette.danger : palette.kale}
          background={notReceived ? cc.dangerBg : cc.tintStrong}
        />
        <div className="min-w-0 flex-1">
          <T variant="bodyBold" clamp={1}>
            {contribution.site.name}
          </T>
          <T variant="meta" color={palette.stone}>
            {formatKg(submitted)} kg listed
            {received ? ` · ${formatKg(verified)} kg verified` : ""}
          </T>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <CollectionStatusBadge status={contribution.status} kind="contribution" method={method} />
            {(contribution.exceptions || []).map((code) => (
              <Pill key={code} label={exceptionLabel(code)} color={cc.warnText} background={cc.warnBg} icon="alert-circle" />
            ))}
          </div>
        </div>
        <Icon name={open ? "chevron-up" : "chevron-down"} size={18} color={palette.stone} />
      </button>

      {pendingReceipt && onReceipt ? (
        <Button
          label={contribution.status === "HANDED_OVER" ? "Check what arrived" : "Record receipt"}
          size="compact"
          icon="clipboard-outline"
          onPress={onReceipt}
        />
      ) : null}

      {open ? (
        <div className="flex flex-col gap-3">
          <Divider />
          {!notReceived ? (
            <StepTrack
              current={stage}
              steps={["Listed by site", internal ? "Collected / in transit" : "Dropped off", "Received at central point"].map((label, index) => {
                if (index === 1 && contribution.handover?.at) {
                  return `${label} · ${formatInTimezone(contribution.handover.at, timezone, { day: undefined, month: undefined })}`;
                }
                if (index === 2 && contribution.receipt?.at && received) {
                  return `${label} · ${formatInTimezone(contribution.receipt.at, timezone, { day: undefined, month: undefined })}`;
                }
                return label;
              })}
            />
          ) : (
            <T variant="bodySmall" color={palette.danger}>
              Marked not received{contribution.receipt?.note ? ` — ${contribution.receipt.note}` : ""}
            </T>
          )}

          {contribution.items.map((item) => {
            const adjusted = item.verifiedQtyKg != null && item.verifiedQtyKg !== item.submittedQtyKg;
            return (
              <div key={item.foodItemId} className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <T variant="bodyBold">{item.name}</T>
                  {item.quantityDescription ? (
                    <T variant="meta" color={palette.stone}>
                      {item.quantityDescription}
                    </T>
                  ) : null}
                </div>
                <div className="text-right">
                  <T variant="bodyBold" color={adjusted ? palette.stone : palette.black} className={adjusted ? "line-through" : undefined}>
                    {formatKg(item.submittedQtyKg)} kg
                  </T>
                  {adjusted ? (
                    <T variant="bodyBold" color={palette.kale}>
                      {formatKg(item.verifiedQtyKg)} kg
                    </T>
                  ) : null}
                </div>
              </div>
            );
          })}

          {contribution.allergens?.length ? (
            <T variant="meta" color={palette.stone}>
              Allergens · {contribution.allergens.join(", ")}
            </T>
          ) : null}
          {contribution.submittedBy?.name ? (
            <T variant="meta" color={palette.stone}>
              Listed by {contribution.submittedBy.name}
              {contribution.submittedAt ? ` · ${formatInTimezone(contribution.submittedAt, timezone)}` : ""}
            </T>
          ) : null}

          <div className="flex gap-2">
            {canReceive && onReceipt && !pendingReceipt && !["COMPLETED", "EXCLUDED"].includes(contribution.status) ? (
              <Button label="Change receipt" size="compact" variant="secondary" onPress={onReceipt} className="flex-1" />
            ) : null}
            {canManage && onExclude && !["EXCLUDED", "COMPLETED"].includes(contribution.status) ? (
              <Button label="Exclude" size="compact" variant="ghost" icon="remove-circle-outline" onPress={onExclude} className="flex-1" />
            ) : null}
          </div>
        </div>
      ) : null}
    </Surface>
  );
}

// ─── Declaration ─────────────────────────────────────────────────────────────

/** The mandatory food-safety declaration, as a single clear card. */
export function DeclarationCheckbox({
  declaration,
  checked,
  onChange,
  error,
  title = "Food safety declaration",
}: {
  declaration?: Declaration | null;
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string | null;
  title?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className="flex w-full flex-col gap-2 rounded-[20px] border p-4 text-left transition"
        style={{
          backgroundColor: checked ? cc.tint : palette.white,
          borderColor: checked ? palette.kale : error ? palette.danger : cc.hairline,
          borderWidth: checked || error ? 1.5 : 1,
        }}
      >
        <div className="flex items-center gap-2.5">
          <Icon name="shield-checkmark" size={18} color={checked ? palette.kale : palette.stone} />
          <T variant="bodyBold" className="min-w-0 flex-1">
            {title}
          </T>
          <span
            className="flex h-6 w-6 items-center justify-center rounded-md border-2"
            style={{ borderColor: checked ? palette.kale : "#C9C2B4", backgroundColor: checked ? palette.kale : "#fff" }}
          >
            {checked ? <Icon name="checkmark" size={15} color="#fff" strokeWidth={3} /> : null}
          </span>
        </div>
        <T variant="bodySmall" color={palette.midgray}>
          {declaration?.text || "Please confirm before continuing."}
        </T>
        {declaration?.version ? (
          <T variant="meta" color={palette.stone}>
            Version {declaration.version} · stored with your confirmation
          </T>
        ) : null}
      </button>
      {error ? (
        <T variant="meta" color={palette.danger}>
          {error}
        </T>
      ) : null}
    </div>
  );
}

// ─── Method selector ─────────────────────────────────────────────────────────

const METHOD_OPTIONS: { value: HandoverMethod; title: string; body: string; preview: string; icon: string }[] = [
  {
    value: "SITE_DROP_OFF",
    title: "Dropped off by sites",
    body: "Each site brings its food to the collection point by the final drop-off deadline.",
    preview: "“Please drop off your food at the collection point by …”",
    icon: "archive-outline",
  },
  {
    value: "INTERNAL_COLLECTION",
    title: "Collected from sites",
    body: "Your team collects food from each outlet during an internal collection window.",
    preview: "“Your food will be collected from your outlet. Please have it ready by …”",
    icon: "walk-outline",
  },
];

/** "How will food reach the central collection point?" */
export function MethodSelector({ value, onChange }: { value: HandoverMethod; onChange: (method: HandoverMethod) => void }) {
  return (
    <div role="radiogroup" className="flex flex-col gap-2.5">
      {METHOD_OPTIONS.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className="flex w-full flex-col gap-3 rounded-[20px] border p-4 text-left transition"
            style={{
              backgroundColor: selected ? cc.tint : palette.white,
              borderColor: selected ? palette.kale : cc.hairline,
              borderWidth: selected ? 1.5 : 1,
            }}
          >
            <div className="flex items-start gap-3">
              <IconBubble
                name={option.icon}
                size={38}
                color={selected ? "#fff" : palette.kale}
                background={selected ? palette.kale : cc.tint}
              />
              <div className="min-w-0 flex-1">
                <T variant="bodyBold">{option.title}</T>
                <T variant="meta" color={palette.stone}>
                  {option.body}
                </T>
              </div>
              <span
                className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2"
                style={{ borderColor: selected ? palette.kale : "#C9C2B4" }}
              >
                {selected ? <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: palette.kale }} /> : null}
              </span>
            </div>
            {selected ? (
              <div className="rounded-xl bg-white/80 p-3">
                <T variant="meta" color={palette.kale} className="font-saveful-bold tracking-wide">
                  SITES WILL SEE
                </T>
                <T variant="bodySmall" color={palette.midgray}>
                  {option.preview}
                </T>
              </div>
            ) : null}
          </button>
        );
      })}
      <div className="flex items-center gap-1.5">
        <Icon name="information-circle-outline" size={14} color={palette.stone} />
        <T variant="meta" color={palette.stone}>
          One method applies to every site in the collection.
        </T>
      </div>
    </div>
  );
}

// ─── Quantity stepper ────────────────────────────────────────────────────────

function round(value: number) {
  return Math.round(value * 100) / 100;
}

export function QuantityInput({
  label,
  value,
  max,
  step: increment = 0.5,
  onChange,
}: {
  label?: string;
  value: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  const step = (delta: number) => {
    let next = round(value + delta);
    if (next < 0) next = 0;
    if (max != null && next > max) next = round(max);
    onChange(next);
  };
  const atMin = value <= 0;
  const atMax = max != null && value >= max;
  const btn = "flex h-9 w-9 items-center justify-center rounded-full border bg-white transition disabled:opacity-35";
  return (
    <div className="flex items-center gap-3">
      {label ? (
        <T variant="bodySmall" color={palette.midgray} clamp={2} className="min-w-0 flex-1">
          {label}
        </T>
      ) : null}
      <div className="flex items-center gap-2">
        <button type="button" className={btn} style={{ borderColor: palette.strokecream }} onClick={() => step(-increment)} disabled={atMin} aria-label="Decrease">
          <Icon name="remove" size={18} color={palette.primary} />
        </button>
        <T variant="bodyBold" as="span" className="min-w-[64px] text-center tabular-nums">
          {formatKg(value)} kg
        </T>
        <button type="button" className={btn} style={{ borderColor: palette.strokecream }} onClick={() => step(increment)} disabled={atMax} aria-label="Increase">
          <Icon name="add" size={18} color={palette.primary} />
        </button>
      </div>
    </div>
  );
}

// ─── Handover ────────────────────────────────────────────────────────────────

export function HandoverButton({
  contributionId,
  method,
  timezone,
  disabled,
  size = "compact",
  onDone,
}: {
  contributionId: number;
  method?: HandoverMethod | null;
  timezone?: string | null;
  disabled?: boolean;
  size?: "default" | "compact";
  onDone?: (at?: string) => void;
}) {
  const label = handoverButtonLabel(method);
  const confirm = () => {
    showConfirmAlert({
      title: label,
      message:
        method === "INTERNAL_COLLECTION"
          ? "Confirm this food has been collected from the site."
          : "Confirm this food has been dropped off at the collection point.",
      confirmLabel: "Confirm",
      cancelLabel: "Not yet",
      onConfirm: async () => {
        try {
          await consolidatedService.confirmHandover(contributionId);
          const at = new Date().toISOString();
          showSuccessAlert(
            `${handoverSuccessLabel(method)} at ${formatTimeInZone(at, timezone)}. Collection point staff will now check it.`,
            "Recorded",
          );
          onDone?.(at);
        } catch (error) {
          showErrorAlert(error, "Could not confirm handover");
        }
      },
    });
  };
  return (
    <Button
      label={label}
      icon={method === "INTERNAL_COLLECTION" ? "walk-outline" : "archive-outline"}
      onPress={confirm}
      disabled={disabled}
      size={size}
    />
  );
}

// ─── Logistics card (listing form) ───────────────────────────────────────────

export type LogisticsView = {
  method: HandoverMethod;
  pointName: string;
  address?: string | null;
  directions?: string | null;
  submissionsCloseAt?: string | null;
  handoverStartAt?: string | null;
  handoverEndAt?: string | null;
  pickupStartAt?: string | null;
  pickupEndAt?: string | null;
  suitabilityNotes?: string | null;
  instructions?: string | null;
  timezone?: string | null;
};

export function ConsolidatedLogisticsCard({ collection }: { collection: LogisticsView }) {
  const internal = collection.method === "INTERNAL_COLLECTION";
  return (
    <Surface tone="tint" className="flex flex-col gap-3.5">
      <div className="flex items-center gap-3">
        <IconBubble name={internal ? "walk-outline" : "archive-outline"} color="#fff" background={palette.kale} />
        <div className="min-w-0 flex-1">
          <T variant="subheading">{collection.pointName}</T>
          <T variant="meta" color={palette.midgray}>
            Consolidated collection · {methodLabel(collection.method)}
          </T>
        </div>
      </div>
      <div className="flex items-start gap-2 rounded-xl bg-white/80 p-3">
        <Icon name="information-circle" size={18} color={palette.kale} />
        <T variant="bodyBold" className="min-w-0 flex-1">
          {handoverInstruction({
            method: collection.method,
            point: { name: collection.pointName },
            handoverStartAt: collection.handoverStartAt,
            handoverEndAt: collection.handoverEndAt,
            timezone: collection.timezone,
          })}
        </T>
      </div>
      <div className="flex flex-col gap-3">
        {collection.address ? <InfoRow icon="location-outline" label="Address" value={collection.address} sub={collection.directions} /> : null}
        <InfoRow
          icon="create-outline"
          label={timeFieldLabel("submissionsClose", collection.method)}
          value={formatInTimezone(collection.submissionsCloseAt, collection.timezone)}
        />
        <InfoRow
          icon={internal ? "walk-outline" : "archive-outline"}
          label={internal ? "Internal collection window" : "Drop-off window"}
          value={formatWindowInZone(collection.handoverStartAt, collection.handoverEndAt, collection.timezone)}
        />
        <InfoRow
          icon="car-outline"
          label="Charity pickup"
          value={formatWindowInZone(collection.pickupStartAt, collection.pickupEndAt, collection.timezone)}
        />
        {collection.suitabilityNotes ? (
          <InfoRow icon="shield-checkmark-outline" label="Food storage & suitability" value={collection.suitabilityNotes} />
        ) : null}
        {collection.instructions ? <InfoRow icon="document-text-outline" label="Instructions" value={collection.instructions} /> : null}
      </div>
      <T variant="meta" color={palette.stone}>
        Set by your collection manager — you don&apos;t need to enter pickup details.
      </T>
    </Surface>
  );
}
