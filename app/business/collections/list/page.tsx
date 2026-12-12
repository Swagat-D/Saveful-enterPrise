"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useConsolidatedAccess } from "@/lib/consolidated/hooks";
import { consolidatedService } from "@/lib/consolidated/service";
import type { CollectionListItem, ConsolidatedGroup } from "@/lib/consolidated/types";
import { summaryChip } from "@/lib/consolidated/preferred";
import { formatKg, formatWindowInZone, methodLabel, todayKey } from "@/lib/consolidated/utils";
import { showErrorAlert } from "@/lib/ui/alerts";
import { palette } from "@/lib/ui/palette";
import { Icon } from "@/components/consolidated/Icon";
import { CollectionStatusBadge } from "@/components/consolidated/parts";
import {
  ActionButton as Button,
  Chip,
  EmptyState,
  HeaderAction,
  HeroHeader,
  Page,
  Pill,
  ProgressBar,
  Segmented,
  SkeletonCard,
  Surface,
  T,
  cc,
} from "@/components/consolidated/ui";
import { bizPath } from "@/lib/businessPaths";

type Tab = "overdue" | "upcoming" | "active" | "past";
const TABS: Tab[] = ["overdue", "active", "upcoming", "past"];

const EMPTY: Record<Tab, { title: string; body: string }> = {
  overdue: { title: "Nothing overdue", body: "Collections that need a charity or a pickup confirmation show here." },
  active: { title: "Nothing happening right now", body: "Collections appear here on the day sites can list food." },
  upcoming: { title: "No upcoming collections", body: "Schedule a one-off or recurring collection for your group." },
  past: { title: "No past collections yet", body: "Completed, cancelled and expired collections are kept here." },
};

export default function ConsolidatedCollectionsPage() {
  return (
    <Suspense>
      <CollectionsInner />
    </Suspense>
  );
}

function CollectionsInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { canManage } = useConsolidatedAccess();
  const initialTab = params.get("tab");
  const initialGroup = Number(params.get("groupId"));
  // X4: Overdue · Active · Upcoming · Past, default Active.
  const [tab, setTab] = useState<Tab>(TABS.includes(initialTab as Tab) ? (initialTab as Tab) : "active");
  const [groupId, setGroupId] = useState<number | null>(Number.isFinite(initialGroup) && initialGroup > 0 ? initialGroup : null);
  const [groups, setGroups] = useState<ConsolidatedGroup[]>([]);
  const [rows, setRows] = useState<CollectionListItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const load = useCallback(
    async (nextPage = 1, append = false) => {
      try {
        const result = await consolidatedService.listCollections({ tab, groupId: groupId || undefined, page: nextPage, limit: 20 });
        setRows((current) => (append ? [...current, ...result.items] : result.items));
        setPage(result.page);
        setTotalPages(result.totalPages);
      } catch (error) {
        showErrorAlert(error, "Could not load collections");
      } finally {
        setLoading(false);
      }
    },
    [groupId, tab],
  );

  useEffect(() => {
    void consolidatedService.listGroups(false).then(setGroups).catch(() => undefined);
  }, []);

  useEffect(() => {
    setLoading(true);
    void load(1, false);
  }, [load]);

  const schedule = () =>
    router.push(bizPath(`/business/collections/schedule?mode=create${groupId ? `&groupId=${groupId}` : ""}`));
  const groupChips = useMemo(() => groups.map((group) => ({ id: group.id, name: group.name })), [groups]);

  return (
    <Page width="wide">
      <HeroHeader
        title="Consolidated Collections"
        subtitle="Several sites · one collection point · one charity pickup"
        backHref={bizPath("/business/collections")}
        right={canManage ? <HeaderAction icon="add" label="Schedule" onPress={schedule} /> : null}
      />
      <Segmented<Tab>
        value={tab}
        onChange={(value) => {
          setTab(value);
          // Keep ?tab= in step so a reload or a shared link opens the same tab.
          const next = new URLSearchParams(params.toString());
          next.set("tab", value);
          router.replace(`?${next.toString()}`, { scroll: false });
        }}
        options={[
          { value: "overdue", label: "Overdue" },
          { value: "active", label: "Active" },
          { value: "upcoming", label: "Upcoming" },
          { value: "past", label: "Past" },
        ]}
      />

      {groupChips.length > 1 ? (
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          <Chip label="All groups" selected={groupId == null} onPress={() => setGroupId(null)} />
          {groupChips.map((group) => (
            <Chip key={group.id} label={group.name} selected={groupId === group.id} onPress={() => setGroupId(group.id)} />
          ))}
        </div>
      ) : null}

      {loading ? (
        <>
          <SkeletonCard />
          <SkeletonCard />
        </>
      ) : null}

      {!loading && rows.length === 0 ? (
        <EmptyState
          icon={tab === "past" ? "archive-outline" : tab === "overdue" ? "checkmark-circle-outline" : "calendar-outline"}
          title={EMPTY[tab].title}
          body={EMPTY[tab].body}
          action={canManage && tab !== "past" && tab !== "overdue" ? <Button label="Schedule collection" variant="secondary" onPress={schedule} className="w-full" /> : null}
        />
      ) : null}

      {!loading ? rows.map((row) => <CollectionCard key={row.id} row={row} />) : null}

      {!loading && page < totalPages ? <Button label="Load more" variant="ghost" onPress={() => void load(page + 1, true)} /> : null}
    </Page>
  );
}

const CHIP_TONE = {
  green: { color: palette.kale, background: cc.tintStrong },
  orange: { color: cc.warnText, background: cc.warnBg },
  grey: { color: palette.midgray, background: "#EFEDE7" },
} as const;

function CollectionCard({ row }: { row: CollectionListItem }) {
  const date = row.scheduledDate ? new Date(`${row.scheduledDate}T12:00:00Z`) : null;
  const isToday = row.scheduledDate === todayKey(row.timezone);
  const participating = row.counts?.participating ?? 0;
  const submitted = row.counts?.submitted ?? 0;
  const chip = summaryChip(row.charitySummary, row.collectorMode);
  return (
    <Surface href={bizPath(`/business/collections/${row.id}`)} className="flex items-stretch gap-3.5">
      <div className="flex w-12 shrink-0 flex-col items-center justify-center">
        <T variant="caption" color={isToday ? palette.kale : palette.stone}>
          {isToday ? "Today" : date ? date.toLocaleDateString("en-AU", { weekday: "short", timeZone: "UTC" }) : ""}
        </T>
        <T variant="subheading" className="tabular-nums">
          {date ? date.getUTCDate() : "–"}
        </T>
        <T variant="meta" color={palette.stone}>
          {date ? date.toLocaleDateString("en-AU", { month: "short", timeZone: "UTC" }) : ""}
        </T>
      </div>
      <div className="w-px" style={{ backgroundColor: cc.hairline }} />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <T variant="bodyBold" clamp={1} className="min-w-0 flex-1">
            {row.group.name}
          </T>
          <Icon name="chevron-forward" size={16} color={palette.primary} />
        </div>
        <div className="flex items-center gap-1.5">
          <Icon name="location-outline" size={13} color={palette.stone} />
          <T variant="meta" color={palette.stone} clamp={1} className="min-w-0 flex-1">
            {row.point.name}
          </T>
        </div>
        <div className="flex items-center gap-1.5">
          <Icon name="car-outline" size={13} color={palette.stone} />
          <T variant="meta" color={palette.stone}>
            Pickup {formatWindowInZone(row.times.pickupStartAt, row.times.pickupEndAt, row.timezone)} · {methodLabel(row.method)}
          </T>
        </div>
        {chip ? (
          // AC11: who is collecting, per SPEC §7.5.
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Pill label={chip.label} color={CHIP_TONE[chip.tone].color} background={CHIP_TONE[chip.tone].background} icon="heart-outline" />
            <T variant="meta" color={palette.stone} as="span">
              {chip.sub}
            </T>
          </div>
        ) : null}
        {participating ? (
          <div className="flex items-center gap-2.5">
            <div className="flex-1">
              <ProgressBar value={submitted} total={participating} />
            </div>
            <T variant="meta" color={palette.midgray} as="span">
              {submitted}/{participating} sites
              {row.totals?.verifiedKg != null
                ? ` · ${formatKg(row.totals.verifiedKg)} kg`
                : row.totals?.submittedKg
                  ? ` · ${formatKg(row.totals.submittedKg)} kg`
                  : ""}
            </T>
          </div>
        ) : null}
        <CollectionStatusBadge status={row.status} />
      </div>
    </Surface>
  );
}
