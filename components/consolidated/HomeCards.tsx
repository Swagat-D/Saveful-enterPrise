"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useConsolidatedHomeRefresh, useIsConsolidatedRole, useRunsConsolidatedCollections } from "@/lib/consolidated/hooks";
import { consolidatedService } from "@/lib/consolidated/service";
import { useConsolidatedStore } from "@/lib/consolidated/store";
import type { CollectionListItem } from "@/lib/consolidated/types";
import { formatDateInZone, formatTimeInZone, todayKey } from "@/lib/consolidated/utils";
import { openedToAllSub } from "@/lib/consolidated/preferred";
import { palette } from "@/lib/ui/palette";
import { Icon } from "@/components/consolidated/Icon";
import { CollectionStatusBadge } from "@/components/consolidated/parts";
import { IconBubble, ProgressBar, T, cc } from "@/components/consolidated/ui";
import { bizPath } from "@/lib/businessPaths";

const cardClass =
  "flex w-full min-w-0 flex-col gap-3 rounded-2xl border p-4 text-left shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition hover:border-[#D6D2C8] sm:p-5";

/** Home → Consolidated Collections, only for the people who run a collection (managers and the host site). */
export function ConsolidatedHomeCard({ className }: { className?: string }) {
  const { runs: hasAccess, loading, canManage } = useRunsConsolidatedCollections();
  const [next, setNext] = useState<CollectionListItem | null>(null);

  useEffect(() => {
    if (!hasAccess) return undefined;
    let cancelled = false;
    consolidatedService
      .listCollections({ tab: "active", limit: 1 })
      .then(async (page) => page.items[0] ?? (await consolidatedService.listCollections({ tab: "upcoming", limit: 1 })).items[0] ?? null)
      .then((item) => {
        if (!cancelled) setNext(item);
      })
      .catch(() => {
        if (!cancelled) setNext(null);
      });
    return () => {
      cancelled = true;
    };
  }, [hasAccess]);

  if (loading || !hasAccess) return null;

  const isToday = next?.scheduledDate === todayKey(next?.timezone);
  const participating = next?.counts?.participating ?? 0;
  const submitted = next?.counts?.submitted ?? 0;

  return (
    <Link href={bizPath("/business/collections")} className={`${cardClass} ${className ?? ""}`} style={{ backgroundColor: palette.white, borderColor: cc.hairline }}>
      <div className="flex items-center gap-3">
        <IconBubble name="git-merge-outline" />
        <div className="min-w-0 flex-1">
          <T variant="bodyBold">Consolidated Collections</T>
          <T variant="meta" color={palette.stone} clamp={1}>
            {next
              ? `${isToday ? "Today" : formatDateInZone(next.scheduledDate || next.times.pickupStartAt, next.timezone)} · ${next.point.name} · pickup ${formatTimeInZone(next.times.pickupStartAt, next.timezone)}`
              : canManage
                ? "No collections scheduled — click to schedule one"
                : "No collections scheduled yet"}
          </T>
        </div>
        <Icon name="chevron-forward" size={16} color={palette.primary} />
      </div>
      {next ? (
        <div className="flex items-center gap-3">
          <CollectionStatusBadge status={next.status} />
          {participating ? (
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <div className="flex-1">
                <ProgressBar value={submitted} total={participating} />
              </div>
              <T variant="meta" as="span" color={palette.midgray}>
                {submitted}/{participating} sites
              </T>
            </div>
          ) : null}
        </div>
      ) : null}
    </Link>
  );
}

/** Shown on Home only while a site this user runs has been invited to a collection group and nobody has answered yet. */
export function ConsolidatedInvitationsCard({ className }: { className?: string }) {
  const isBusiness = useIsConsolidatedRole();
  const featureOff = useConsolidatedStore((state) => state.featureOff);
  const invitations = useConsolidatedStore((state) => state.invitations);
  useConsolidatedHomeRefresh();

  const count = !isBusiness || featureOff ? 0 : invitations?.length ?? 0;
  if (!count) return null;
  return (
    <Link
      href={bizPath("/business/collections/invitations")}
      className={`flex w-full min-w-0 items-center gap-3 rounded-2xl border p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition hover:brightness-[0.985] sm:px-5 ${className ?? ""}`}
      style={{ backgroundColor: cc.tint, borderColor: cc.tintBorder }}
      aria-label="Collection group invitations"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: palette.kale }}>
        <Icon name="mail-unread-outline" size={20} color="#fff" />
      </span>
      <div className="min-w-0 flex-1">
        <T variant="bodyBold">{count === 1 ? "You have a collection invitation" : `You have ${count} collection invitations`}</T>
        <T variant="meta" color={palette.stone}>
          Review and accept to join a shared collection point
        </T>
      </div>
      <Icon name="chevron-forward" size={16} color={palette.primary} />
    </Link>
  );
}

/** A collection a charity has taken on: claimed, collected (item check under way) or completed. */
const CLAIMED_STATUSES = ["CLAIMED", "AWAITING_ITEM_CHECK", "COMPLETED"];
/** Completed collections stay in Updates for a week. */
const RECENT_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Preferred-charity events (SPEC §11: host Updates derive from `charitySummary`): who
 * accepted, who can't make it, when it opened to everyone, and an unclaimed exclusive.
 * null = nothing to tell the host about.
 */
function describePreferred(row: CollectionListItem, overdue: boolean): { title: string; sub: string | null; icon: string } | null {
  const summary = row.charitySummary;
  if (row.collectorMode !== "PREFERRED_FIRST" || !summary) return null;
  switch (summary.stage) {
    case "EXCLUSIVE":
      // X2: the host is alerted from pickup start; overdue = pickup started, unclaimed.
      if (overdue) {
        return {
          title: `${summary.charityName || "Your charity"} hasn't claimed yet`,
          sub: "Call them, or release it to every nearby charity.",
          icon: "alert-circle",
        };
      }
      return { title: `${summary.charityName || "Your charity"} will collect`, sub: "Accepted", icon: "heart-outline" };
    case "ACCEPTED":
      return { title: `${summary.charityName || "Your charity"} will collect`, sub: "Accepted", icon: "heart-outline" };
    case "WAITING":
      return summary.declined > 0
        ? { title: "Waiting for a preferred charity", sub: `${summary.asked} asked, ${summary.declined} can't make it`, icon: "hourglass-outline" }
        : null;
    case "OPENED_TO_ALL":
      return { title: "Open to all nearby charities", sub: openedToAllSub(summary.openedToAllReason), icon: "megaphone-outline" };
    default:
      return null;
  }
}

function describe(row: CollectionListItem): { title: string; icon: string } {
  const charity = row.claim?.charityName || "A charity";
  if (row.status === "COMPLETED") return { title: `Collected by ${charity}`, icon: "checkmark-circle-outline" };
  if (row.status === "AWAITING_ITEM_CHECK") return { title: `${charity} collected it — checking items`, icon: "clipboard-outline" };
  return { title: `${charity} will collect`, icon: "heart-outline" };
}

/**
 * Updates for consolidated collections the user runs (managers and the host site):
 * who claimed it, then when it was collected.
 */
export function ConsolidatedUpdatesSection({ className, onCount }: { className?: string; onCount?: (count: number) => void }) {
  const { runs, loading } = useRunsConsolidatedCollections();
  useConsolidatedHomeRefresh();
  const [rows, setRows] = useState<{ row: CollectionListItem; overdue: boolean }[]>([]);

  useEffect(() => {
    if (!runs) return undefined;
    let cancelled = false;
    const none = { items: [] as CollectionListItem[] };
    Promise.all([
      consolidatedService.listCollections({ tab: "overdue", limit: 20 }).catch(() => none),
      consolidatedService.listCollections({ tab: "active", limit: 20 }).catch(() => none),
      // Charities reply days ahead, so preferred-charity news sits on upcoming dates too.
      consolidatedService.listCollections({ tab: "upcoming", limit: 20 }).catch(() => none),
      consolidatedService.listCollections({ tab: "past", limit: 20 }).catch(() => none),
    ]).then(([overdue, active, upcoming, past]) => {
      if (cancelled) return;
      const now = Date.now();
      const seen = new Set<number>();
      const overdueIds = new Set(overdue.items.map((row) => row.id));
      setRows(
        [...overdue.items, ...active.items, ...upcoming.items, ...past.items]
          .filter((row) => {
            if (seen.has(row.id)) return false;
            seen.add(row.id);
            if (!CLAIMED_STATUSES.includes(row.status)) return describePreferred(row, overdueIds.has(row.id)) != null;
            if (row.status !== "COMPLETED") return true;
            const at = Date.parse(row.claim?.collectedAt || row.times.pickupEndAt || row.scheduledDate);
            return Number.isFinite(at) && now - at < RECENT_MS;
          })
          .map((row) => ({ row, overdue: overdueIds.has(row.id) })),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [runs]);

  const visible = !loading && runs ? rows : [];
  useEffect(() => {
    onCount?.(visible.length);
  }, [onCount, visible.length]);

  if (!visible.length) return null;

  return (
    <section className={`flex flex-col gap-2.5 ${className ?? ""}`}>
      <T variant="h8">Shared collections</T>
      {visible.map(({ row, overdue }) => {
        const preferred = CLAIMED_STATUSES.includes(row.status) ? null : describePreferred(row, overdue);
        const { title, icon } = preferred ?? describe(row);
        const pickup = row.times.pickupStartAt ? `pickup ${formatTimeInZone(row.times.pickupStartAt, row.timezone)}` : null;
        return (
          <Link
            key={row.id}
            href={bizPath(`/business/collections/${row.id}`)}
            className="flex items-center gap-3 rounded-2xl border bg-white p-3.5 transition hover:brightness-[0.985]"
            style={{ borderColor: cc.hairline }}
            aria-label={`${title}. ${row.group.name}. Opens the collection`}
          >
            <IconBubble name={icon} />
            <div className="min-w-0 flex-1">
              <T variant="bodyBold" clamp={2}>
                {title}
              </T>
              <T variant="meta" color={palette.stone} clamp={1}>
                {[
                  preferred?.sub,
                  row.group.name,
                  formatDateInZone(row.scheduledDate || row.times.pickupStartAt, row.timezone),
                  row.status === "CLAIMED" || preferred ? pickup : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </T>
            </div>
            <Icon name="chevron-forward" size={16} color={palette.primary} />
          </Link>
        );
      })}
    </section>
  );
}
