"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { consolidatedService } from "@/lib/consolidated/service";
import type { ConsolidatedGroup, ReportCollectionRow, ReportSummary } from "@/lib/consolidated/types";
import { formatDateInZone, formatKg } from "@/lib/consolidated/utils";
import { showErrorAlert } from "@/lib/ui/alerts";
import { palette } from "@/lib/ui/palette";
import { Icon } from "@/components/consolidated/Icon";
import { ImpactDateFilter, type ImpactFilter } from "@/components/consolidated/ImpactDateFilter";
import { CollectionStatusBadge } from "@/components/consolidated/parts";
import { Chip, Divider, EmptyState, HeroHeader, Page, Pill, SectionTitle, Stat, StatGrid, Surface, T, cc } from "@/components/consolidated/ui";
import { bizPath } from "@/lib/businessPaths";

function rangeFor(filter: ImpactFilter): { from: string; to: string } {
  const to = filter.endDate || new Date().toISOString().slice(0, 10);
  if (filter.mode === "custom" && filter.startDate) return { from: filter.startDate, to };
  return { from: "2020-01-01", to };
}

export default function ConsolidatedReportPage() {
  return (
    <Suspense>
      <ReportInner />
    </Suspense>
  );
}

function ReportInner() {
  const params = useSearchParams();
  const initialGroup = Number(params.get("groupId"));
  const [groups, setGroups] = useState<ConsolidatedGroup[]>([]);
  const [groupId, setGroupId] = useState<number | null>(Number.isFinite(initialGroup) && initialGroup > 0 ? initialGroup : null);
  const [siteId, setSiteId] = useState<number | null>(null);
  const [filter, setFilter] = useState<ImpactFilter>({ mode: "all_time" });
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [rows, setRows] = useState<ReportCollectionRow[]>([]);
  const [groupDetail, setGroupDetail] = useState<ConsolidatedGroup | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const range = rangeFor(filter);
    try {
      const [nextSummary, nextRows, nextGroups] = await Promise.all([
        consolidatedService.getReportSummary({ groupId: groupId || undefined, siteId: siteId || undefined, from: range.from, to: range.to }),
        consolidatedService.getReportCollections({ groupId: groupId || undefined, siteId: siteId || undefined, from: range.from, to: range.to, limit: 30 }),
        consolidatedService.listGroups(false),
      ]);
      setSummary(nextSummary);
      setRows(nextRows.items);
      setGroups(nextGroups);
    } catch (error) {
      showErrorAlert(error, "Could not load report");
    } finally {
      setLoading(false);
    }
  }, [filter, groupId, siteId]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load]);

  // Group rows in the list may not carry their sites; read the chosen group's detail for the site chips.
  useEffect(() => {
    if (!groupId) return;
    let cancelled = false;
    consolidatedService
      .getGroup(groupId)
      .then((detail) => {
        if (!cancelled) setGroupDetail(detail);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [groupId]);

  const group = groupDetail?.id === groupId ? groupDetail : groups.find((item) => item.id === groupId);
  const sites = (group?.sites || []).filter((site) => !site.removedAt);
  const totals = summary?.totals;
  const acceptRate = totals && totals.verifiedKg > 0 ? Math.round((totals.acceptedKg / totals.verifiedKg) * 100) : null;
  const maxSite = Math.max(1, ...(summary?.sites || []).map((site) => site.listedKg || 0));
  const maxCategory = Math.max(1, ...(summary?.categories || []).map((row) => row.acceptedKg || 0));
  const reasonLabel = (value: string) => value.charAt(0) + value.slice(1).toLowerCase().replace(/_/g, " ");

  return (
    <Page width="wide">
      <HeroHeader title="Consolidated Collections" subtitle="Each site's food and the combined total — counted once" />
      {groups.length > 1 ? (
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          <Chip
            label="All groups"
            selected={groupId == null}
            onPress={() => {
              setGroupId(null);
              setSiteId(null);
            }}
          />
          {groups.map((item) => (
            <Chip
              key={item.id}
              label={item.name}
              selected={groupId === item.id}
              onPress={() => {
                setGroupId(item.id);
                setSiteId(null);
              }}
            />
          ))}
        </div>
      ) : null}
      {groupId && sites.length ? (
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          <Chip label="All sites" icon="layers-outline" selected={siteId == null} onPress={() => setSiteId(null)} />
          {sites.map((site) => (
            <Chip key={site.id} label={site.name} icon="storefront-outline" selected={siteId === site.id} onPress={() => setSiteId(site.id)} />
          ))}
        </div>
      ) : null}
      <ImpactDateFilter filter={filter} onChange={setFilter} />

      {loading ? <Loader2 className="mx-auto my-6 h-6 w-6 animate-spin" color={palette.kale} /> : null}

      {!loading && totals ? (
        <>
          <Surface className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <T variant="bodyBold">Accepted by charities</T>
              {acceptRate != null ? (
                <T variant="meta" as="span" color={palette.stone}>
                  {acceptRate}% of verified food
                </T>
              ) : null}
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="font-saveful-bold text-4xl tabular-nums" style={{ color: palette.black }}>
                {formatKg(totals.acceptedKg)}
              </span>
              <T variant="bodyBold" as="span" color={palette.stone}>
                kg
              </T>
            </div>
            <div className="flex h-3 overflow-hidden rounded-full" style={{ backgroundColor: "#EFEAE0" }}>
              {[
                { kg: totals.acceptedKg, color: palette.kale },
                { kg: totals.rejectedKg, color: palette.orange },
                { kg: totals.unavailableKg, color: "#C9C2B3" },
              ]
                .filter((part) => part.kg > 0)
                .map((part, index) => (
                  <div key={index} style={{ flex: part.kg, backgroundColor: part.color }} />
                ))}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <Legend color={palette.kale} label="Accepted" value={totals.acceptedKg} />
              <Legend color={palette.orange} label="Not accepted" value={totals.rejectedKg} />
              <Legend color="#C9C2B3" label="Not available" value={totals.unavailableKg} />
            </div>
            <Divider />
            <StatGrid>
              <Stat label="Listed by sites" value={formatKg(totals.listedKg)} unit="kg" icon="basket-outline" />
              <Stat label="Verified at the point" value={formatKg(totals.verifiedKg)} unit="kg" icon="shield-checkmark-outline" />
            </StatGrid>
            <T variant="meta" color={palette.stone}>
              Only accepted food counts towards impact, once for the site that gave it.
            </T>
          </Surface>

          {summary?.sites.length ? (
            <>
              <SectionTitle title="By site" caption="Listed vs accepted, per outlet" />
              <Surface className="flex flex-col gap-3.5">
                {summary.sites.map((site) => (
                  <div key={site.siteId} className="flex flex-col gap-1.5">
                    <div className="flex items-center gap-2">
                      <T variant="bodyBold" clamp={1} className="min-w-0 flex-1">
                        {site.siteName}
                      </T>
                      <T variant="bodyBold" as="span" color={palette.kale}>
                        {formatKg(site.acceptedKg)} kg
                      </T>
                    </div>
                    <div className="relative h-2.5 overflow-hidden rounded-full" style={{ backgroundColor: "#F3EFE6" }}>
                      <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(site.listedKg / maxSite) * 100}%`, backgroundColor: cc.tintStrong }} />
                      <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(site.acceptedKg / maxSite) * 100}%`, backgroundColor: palette.kale }} />
                    </div>
                    <T variant="meta" color={palette.stone}>
                      Listed {formatKg(site.listedKg)} · verified {formatKg(site.verifiedKg)}
                      {site.rejectedKg ? ` · not accepted ${formatKg(site.rejectedKg)}` : ""}
                    </T>
                  </div>
                ))}
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: palette.kale }} />
                  <T variant="meta" as="span" color={palette.stone}>
                    Accepted
                  </T>
                  <span className="ml-3 h-2 w-2 rounded-full" style={{ backgroundColor: cc.tintStrong }} />
                  <T variant="meta" as="span" color={palette.stone}>
                    Listed
                  </T>
                </div>
              </Surface>
            </>
          ) : null}

          {summary?.categories.length ? (
            <>
              <SectionTitle title="By food category" />
              <Surface className="flex flex-col gap-3">
                {summary.categories.map((row) => (
                  <div key={row.category} className="flex items-center gap-3">
                    <T variant="bodySmall" clamp={1} className="w-32 shrink-0">
                      {row.category}
                    </T>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full" style={{ backgroundColor: "#F3EFE6" }}>
                      <div className="h-full rounded-full" style={{ width: `${(row.acceptedKg / maxCategory) * 100}%`, backgroundColor: palette.kale }} />
                    </div>
                    <T variant="bodyBold" as="span" className="w-20 text-right tabular-nums">
                      {formatKg(row.acceptedKg)} kg
                    </T>
                  </div>
                ))}
              </Surface>
            </>
          ) : null}

          {summary?.rejectionReasons.length ? (
            <>
              <SectionTitle title="Not accepted — why" />
              <Surface className="flex flex-wrap gap-2">
                {summary.rejectionReasons.map((reason) => (
                  <Pill
                    key={reason.reason}
                    label={`${reasonLabel(reason.reason)}${reason.kg != null ? ` · ${formatKg(reason.kg)} kg` : ""}${reason.count != null ? ` · ${reason.count}` : ""}`}
                    color={cc.warnText}
                    background={cc.warnBg}
                  />
                ))}
              </Surface>
            </>
          ) : null}

          <SectionTitle title="Collections" />
          {rows.length === 0 ? <EmptyState icon="bar-chart-outline" title="No collections in this period" body="Completed collections appear here with their totals." /> : null}
          {rows.map((row) => (
            <Surface key={row.id} href={bizPath(`/business/collections/${row.id}`)} className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <T variant="bodyBold">{formatDateInZone(row.scheduledDate.slice(0, 10))}</T>
                <T variant="meta" color={palette.stone} clamp={1}>
                  {[row.groupName, row.pointName].filter(Boolean).join(" · ")}
                </T>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <CollectionStatusBadge status={row.status} />
                  {row.acceptedKg != null ? <Pill label={`${formatKg(row.acceptedKg)} kg accepted`} color={palette.kale} background={cc.tint} /> : null}
                </div>
              </div>
              <Icon name="chevron-forward" size={16} color={palette.primary} />
            </Surface>
          ))}
        </>
      ) : null}
    </Page>
  );
}

function Legend({ color, label, value }: { color: string; label: string; value: number }) {
  return (
    <div className="flex items-start gap-1.5">
      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
      <div>
        <T variant="meta" color={palette.stone}>
          {label}
        </T>
        <T variant="bodyBold" className="tabular-nums">
          {formatKg(value)} kg
        </T>
      </div>
    </div>
  );
}
