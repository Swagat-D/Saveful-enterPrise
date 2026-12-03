"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useConsolidatedAccess } from "@/lib/consolidated/hooks";
import { consolidatedService } from "@/lib/consolidated/service";
import type { ConsolidatedGroup } from "@/lib/consolidated/types";
import { formatDateInZone } from "@/lib/consolidated/utils";
import { showErrorAlert } from "@/lib/ui/alerts";
import { palette } from "@/lib/ui/palette";
import { Icon } from "@/components/consolidated/Icon";
import {
  ActionButton as Button,
  EmptyState,
  HeaderAction,
  HeroHeader,
  IconBubble,
  NavRow,
  Page,
  Pill,
  SectionTitle,
  Surface,
  T,
  cc,
} from "@/components/consolidated/ui";
import { bizPath } from "@/lib/businessPaths";

/** One-time setup: the groups of sites that share a collection point. */
export default function ConsolidatedGroupsPage() {
  const router = useRouter();
  const { canManage } = useConsolidatedAccess();
  const [groups, setGroups] = useState<ConsolidatedGroup[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setGroups(await consolidatedService.listGroups(true));
    } catch (error) {
      showErrorAlert(error, "Could not load groups");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const active = groups.filter((group) => group.isActive);
  const archived = groups.filter((group) => !group.isActive);
  const create = () => router.push(bizPath("/business/collections/groups/new"));

  return (
    <Page width="wide">
      <HeroHeader
        title="Consolidated Collections"
        subtitle="Bring surplus food from multiple outlets together at one shared collection point."
        backHref={null}
        right={canManage && groups.length ? <HeaderAction icon="add" label="New group" onPress={create} /> : null}
      />

      {loading ? <Loader2 className="mx-auto my-6 h-6 w-6 animate-spin" color={palette.kale} /> : null}

      {!loading && groups.length === 0 ? (
        <EmptyState
          icon="git-merge-outline"
          title="One collection point. Multiple outlets."
          body="Coordinate collections across multiple outlets, making it easier for your team and charity partners while tracking each outlet's contribution and your combined impact."
          action={canManage ? <Button label="Create group" icon="add-circle-outline" onPress={create} className="w-full" /> : null}
        />
      ) : null}

      {!loading && active.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {active.map((group) => (
            <GroupCard key={group.id} group={group} href={bizPath(`/business/collections/groups/${group.id}`)} />
          ))}
        </div>
      ) : null}

      {!loading && archived.length ? (
        <>
          <SectionTitle title="Archived" />
          {archived.map((group) => (
            <Surface
              key={group.id}
              tone="muted"
              label={`${group.name}, archived`}
              href={bizPath(`/business/collections/groups/${group.id}`)}
              className="flex items-center gap-2.5"
            >
              <Icon name="archive-outline" size={16} color={palette.stone} />
              <T variant="bodySmall" color={palette.stone} className="min-w-0 flex-1">
                {group.name}
              </T>
              <Icon name="chevron-forward" size={16} color={palette.stone} />
            </Surface>
          ))}
        </>
      ) : null}

      {!loading && groups.length ? (
        <NavRow
          icon="calendar-outline"
          title="Go to collections"
          subtitle="Schedule, monitor and publish collections"
          href={bizPath("/business/collections/list")}
        />
      ) : null}
    </Page>
  );
}

function GroupCard({ group, href }: { group: ConsolidatedGroup; href: string }) {
  const taking = group.acceptedSiteCount ?? group.sites.filter((site) => !site.removedAt).length;
  const invited = group.pendingSiteCount ?? 0;
  const point = group.points.find((row) => row.isActive !== false)?.name || group.points[0]?.name;
  return (
    <Surface href={href} className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <IconBubble name="git-merge-outline" />
        <div className="min-w-0 flex-1">
          <T variant="subheading" clamp={1}>
            {group.name}
          </T>
          {point ? (
            <div className="flex items-center gap-1">
              <Icon name="location-outline" size={13} color={palette.stone} />
              <T variant="meta" color={palette.stone} clamp={1}>
                {point}
              </T>
            </div>
          ) : null}
        </div>
        <Icon name="chevron-forward" size={16} color={palette.primary} />
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Pill label={`${taking} site${taking === 1 ? "" : "s"} taking part`} color={palette.kale} background={cc.tint} icon="storefront-outline" />
        {invited ? <Pill label={`${invited} invited`} color={cc.warnText} background={cc.warnBg} icon="mail-unread-outline" /> : null}
      </div>
      <div className="flex items-center gap-1.5 border-t pt-2.5" style={{ borderColor: cc.hairline }}>
        <Icon name="calendar-outline" size={14} color={palette.midgray} />
        <T variant="meta" color={palette.midgray}>
          {group.nextCollection
            ? `Next collection ${formatDateInZone(group.nextCollection.scheduledDate.slice(0, 10), group.timezone)}`
            : "No upcoming collections"}
        </T>
      </div>
    </Surface>
  );
}
