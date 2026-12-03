"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useConsolidatedAccess } from "@/lib/consolidated/hooks";
import { consolidatedService } from "@/lib/consolidated/service";
import type { ConsolidatedGroup } from "@/lib/consolidated/types";
import { formatDateInZone } from "@/lib/consolidated/utils";
import { showConfirmAlert, showErrorAlert, showSuccessAlert } from "@/lib/ui/alerts";
import { palette } from "@/lib/ui/palette";
import { Icon } from "@/components/consolidated/Icon";
import {
  ActionButton as Button,
  Divider,
  HeaderAction,
  Columns,
  HeroHeader,
  IconBubble,
  Notice,
  Page,
  Pill,
  SectionTitle,
  Stat,
  StatGrid,
  Surface,
  T,
  cc,
} from "@/components/consolidated/ui";
import { bizPath } from "@/lib/businessPaths";

type SiteState = "ACCEPTED" | "PENDING" | "DECLINED";

const SITE_STATE: Record<SiteState, { label: string; color: string; background: string }> = {
  ACCEPTED: { label: "Taking part", color: palette.kale, background: cc.tint },
  PENDING: { label: "Invited", color: cc.warnText, background: cc.warnBg },
  DECLINED: { label: "Declined", color: palette.danger, background: cc.dangerBg },
};

/** A collection group, read only. Managers change it from Edit. */
export default function GroupDetailPage() {
  const params = useParams<{ groupId: string }>();
  const groupId = Number(params.groupId);
  const { canManage } = useConsolidatedAccess();
  const [submitting, setSubmitting] = useState(false);
  const lock = useRef(false);
  const [group, setGroup] = useState<ConsolidatedGroup | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setGroup(await consolidatedService.getGroup(groupId));
    } catch (error) {
      showErrorAlert(error, "Could not load group");
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    void load();
  }, [load]);

  const archived = group ? !group.isActive : false;
  const editable = canManage && !archived;
  const editHref = bizPath(`/business/collections/groups/${groupId}/edit`);

  const restore = () => {
    showConfirmAlert({
      title: "Restore this group?",
      message:
        "Its sites, collection points and people come back exactly as they were. Past collections stay in history — schedule new ones afterwards.",
      confirmLabel: "Restore group",
      onConfirm: async () => {
        if (lock.current) return;
        lock.current = true;
        setSubmitting(true);
        try {
          await consolidatedService.restoreGroup(groupId);
          showSuccessAlert("The group is active again. Schedule a collection to start using it.", "Group restored");
          await load();
        } catch (error) {
          showErrorAlert(error, "Could not restore group");
        } finally {
          lock.current = false;
          setSubmitting(false);
        }
      },
    });
  };

  if (loading || !group) {
    return (
      <Page>
        <HeroHeader title="Collection group" backHref={bizPath("/business/collections")} />
        {loading ? <Loader2 className="mx-auto my-6 h-6 w-6 animate-spin" color={palette.kale} /> : null}
      </Page>
    );
  }

  // Removed sites are history; a declined site still shows so the manager can invite it again.
  const sites = group.sites.filter((site) => !site.removedAt || site.invitationStatus === "DECLINED");
  const stateOf = (site: ConsolidatedGroup["sites"][number]): SiteState =>
    site.invitationStatus === "DECLINED" ? "DECLINED" : site.invitationStatus === "PENDING" ? "PENDING" : "ACCEPTED";
  const taking = sites.filter((site) => stateOf(site) === "ACCEPTED").length;
  const invited = sites.filter((site) => stateOf(site) === "PENDING").length;
  const activePoints = group.points.filter((point) => point.isActive !== false);
  const orderedPoints = [...activePoints, ...group.points.filter((point) => point.isActive === false)];
  const managerIds = new Set(group.managers.map((person) => person.id));

  return (
    <Page width="wide">
      <HeroHeader
        title={group.name}
        subtitle={archived ? "Archived group · read only" : "Collection group"}
        backHref={bizPath("/business/collections")}
        right={editable ? <HeaderAction icon="create-outline" label="Edit" href={editHref} /> : null}
      />

      {archived ? (
        <Notice
          tone="muted"
          icon="archive-outline"
          title="This group is archived"
          body="It can't be scheduled or changed while archived. Its past collections, contributions and reports are kept."
        />
      ) : null}

      <Columns
        aside={
          <>
            <section className="flex flex-col gap-2.5">
              <SectionTitle title="People" caption="Who runs the collection on the day." />
              <Surface className="flex flex-col gap-3">
                <PeopleGroup
                  icon="briefcase-outline"
                  title="Managers"
                  hint="Set up groups, schedule collections, manage participating sites and publish consolidated listings."
                  people={group.managers}
                />
                <Divider />
                <PeopleGroup
                  icon="clipboard-outline"
                  title="Collection point staff"
                  hint="Confirm what arrives at the collection point."
                  people={group.receivers}
                  alsoManager={managerIds}
                />
              </Surface>
            </section>

            {archived ? (
              canManage ? (
                <Button label="Restore group" icon="refresh-outline" onPress={restore} loading={submitting} />
              ) : null
            ) : (
              <Surface className="flex flex-col gap-2">
                {canManage ? (
                  <Button label="Schedule a collection" icon="calendar-outline" href={bizPath(`/business/collections/schedule?mode=create&groupId=${groupId}`)} />
                ) : null}
                <Button label="View collections" variant="secondary" icon="list-outline" href={bizPath(`/business/collections/list?groupId=${groupId}`)} />
                {editable ? <Button label="Edit group" variant="ghost" icon="create-outline" href={editHref} /> : null}
              </Surface>
            )}
          </>
        }
      >
        <Surface className="flex flex-col gap-3">
          {group.description ? (
            <T variant="bodySmall" color={palette.midgray}>
              {group.description}
            </T>
          ) : null}
          <StatGrid>
            <Stat label="Sites taking part" value={String(taking)} icon="storefront-outline" />
            <Stat label="Invited" value={String(invited)} icon="mail-unread-outline" accent={cc.warnText} />
            <Stat label={activePoints.length === 1 ? "Collection point" : "Collection points"} value={String(activePoints.length)} icon="location-outline" />
          </StatGrid>
          <Divider />
          <div className="flex items-center gap-2">
            <Icon name="calendar-outline" size={16} color={palette.kale} />
            <T variant="bodySmall" color={palette.midgray} className="min-w-0 flex-1">
              {group.nextCollection
                ? `Next collection ${formatDateInZone(group.nextCollection.scheduledDate.slice(0, 10), group.timezone)}`
                : "No collections scheduled yet"}
            </T>
          </div>
        </Surface>

        <section className="flex flex-col gap-2.5">
          <SectionTitle
            title={orderedPoints.length > 1 ? "Collection points" : "Collection point"}
            caption="Where every site brings its food, and where the charity collects."
          />
          <Surface className="flex flex-col">
            {orderedPoints.length === 0 ? (
              <T variant="bodySmall" color={palette.stone}>
                No collection point yet.
              </T>
            ) : null}
            {orderedPoints.map((point, index) => {
              const active = point.isActive !== false;
              return (
                <div key={point.id}>
                  {index > 0 ? <Divider className="my-3" /> : null}
                  <div className="flex items-start gap-3">
                    <IconBubble name="location" size={36} color={active ? palette.kale : palette.stone} background={active ? cc.tintStrong : cc.muted} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <T variant="bodyBold" color={active ? palette.black : palette.stone} className="min-w-0 flex-1">
                          {point.name}
                        </T>
                        {!active ? <Pill label="Inactive" color={palette.stone} background={cc.muted} /> : null}
                      </div>
                      <T variant="meta" color={palette.stone}>
                        {point.address}
                      </T>
                      {point.directions ? (
                        <div className="mt-1 flex items-start gap-1.5">
                          <Icon name="navigate-outline" size={13} color={palette.midgray} />
                          <T variant="meta" color={palette.midgray} className="min-w-0 flex-1">
                            {point.directions}
                          </T>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </Surface>
        </section>

        <section className="flex flex-col gap-2.5">
          <SectionTitle title="Sites" caption="The host site owns the one listing charities see." />
          <Surface className="flex flex-col">
            {sites.length === 0 ? (
              <T variant="bodySmall" color={palette.stone}>
                No sites yet.
              </T>
            ) : null}
            {sites.map((site, index) => {
              const state = SITE_STATE[stateOf(site)];
              const host = site.id === group.hostSite.id;
              return (
                <div key={site.id}>
                  {index > 0 ? <Divider className="my-3" /> : null}
                  <div className="flex items-center gap-3">
                    <IconBubble name="storefront-outline" size={34} />
                    <div className="min-w-0 flex-1">
                      <T variant="bodyBold" clamp={2}>
                        {site.name}
                      </T>
                      {host ? (
                        <T variant="meta" color={palette.kale}>
                          Host site
                        </T>
                      ) : null}
                    </div>
                    <Pill label={state.label} color={state.color} background={state.background} dot />
                  </div>
                </div>
              );
            })}
          </Surface>
        </section>
      </Columns>
    </Page>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

function PeopleGroup({
  icon,
  title,
  hint,
  people,
  alsoManager,
}: {
  icon: string;
  title: string;
  hint: string;
  people: { id: number; name: string }[];
  alsoManager?: Set<number>;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <Icon name={icon} size={16} color={palette.kale} />
        <T variant="bodyBold" className="min-w-0 flex-1">
          {title}
        </T>
        <T variant="meta" as="span" color={palette.stone}>
          {people.length}
        </T>
      </div>
      <T variant="meta" color={palette.stone}>
        {hint}
      </T>
      {people.length ? (
        <div className="mt-1 flex flex-col gap-2">
          {people.map((person) => (
            <div key={person.id} className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-full font-saveful-bold text-[11px]" style={{ backgroundColor: cc.tintStrong, color: palette.kale }}>
                {initials(person.name)}
              </span>
              <T variant="bodySmall" clamp={1} className="min-w-0 flex-shrink">
                {person.name}
              </T>
              {alsoManager?.has(person.id) ? (
                <T variant="meta" as="span" color={palette.stone}>
                  · also a manager
                </T>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <T variant="bodySmall" color={palette.stone}>
          No one yet.
        </T>
      )}
    </div>
  );
}
