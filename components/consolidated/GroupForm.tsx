"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useBusinessSession } from "@/lib/businessAuth";
import { isVirtualHqSiteId } from "@/lib/businessHqSite";
import { useConsolidatedAccess } from "@/lib/consolidated/hooks";
import { consolidatedService } from "@/lib/consolidated/service";
import type { CollectionPoint, ConsolidatedGroup, EligibleSite, EligibleUser } from "@/lib/consolidated/types";
import { showConfirmAlert, showErrorAlert, showSuccessAlert } from "@/lib/ui/alerts";
import { palette } from "@/lib/ui/palette";
import { Icon } from "@/components/consolidated/Icon";
import { SiteMultiSelect, UserMultiSelect } from "@/components/consolidated/forms";
import { PlacesSearchInput, WhiteSelect } from "@/components/consolidated/PlacesSearchInput";
import {
  ActionButton as Button,
  Divider,
  Field,
  HeroHeader,
  IconBubble,
  InfoRow,
  Notice,
  Page,
  Pill,
  SectionTitle,
  Surface,
  T,
  cc,
  inputClass,
} from "@/components/consolidated/ui";
import { bizPath } from "@/lib/businessPaths";

type Baseline = { sites: number[]; managers: number[]; receivers: number[]; name: string; description: string; host: number | null };

export function GroupForm({ groupId: rawGroupId }: { groupId?: number }) {
  const router = useRouter();
  const user = useBusinessSession();
  const groupId = Number(rawGroupId);
  const editing = Number.isFinite(groupId) && groupId > 0;
  const [submitting, setSubmitting] = useState(false);
  const lock = useRef(false);
  const withLock = async (task: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setSubmitting(true);
    try {
      await task();
    } finally {
      lock.current = false;
      setSubmitting(false);
    }
  };

  const [loading, setLoading] = useState(editing);
  const [isArchived, setIsArchived] = useState(false);
  const [archivedGroup, setArchivedGroup] = useState<ConsolidatedGroup | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const { canManage } = useConsolidatedAccess();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [pointName, setPointName] = useState("");
  const [address, setAddress] = useState("");
  const [postcode, setPostcode] = useState("");
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [directions, setDirections] = useState("");
  /** The point's address came from the host site (not searched), so a new host replaces it. */
  const [addressFromHost, setAddressFromHost] = useState(false);
  const [points, setPoints] = useState<CollectionPoint[]>([]);
  const [siteIds, setSiteIds] = useState<number[]>([]);
  const [hostSiteId, setHostSiteId] = useState<number | null>(null);
  const [managerIds, setManagerIds] = useState<number[]>([]);
  const [receiverIds, setReceiverIds] = useState<number[]>([]);
  const [eligibleSites, setEligibleSites] = useState<EligibleSite[]>([]);
  const [siteStatus, setSiteStatus] = useState<Record<number, string>>({});
  const [eligibleUsers, setEligibleUsers] = useState<EligibleUser[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [baseline, setBaseline] = useState<Baseline | null>(null);

  const myId = Number(user?.id);
  const firstName = user?.firstName;
  const lastName = user?.lastName;

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!editing) {
        if (Number.isFinite(myId) && myId > 0) setManagerIds([myId]);
        try {
          const [sites, users] = await Promise.all([
            consolidatedService.getEligibleSites().catch(() => [] as EligibleSite[]),
            consolidatedService.getEligibleUsers(),
          ]);
          if (!cancelled) {
            if (sites.length) setEligibleSites(sites);
            setEligibleUsers(users);
          }
        } catch {
          if (!cancelled && Number.isFinite(myId)) {
            setEligibleUsers([{ id: myId, name: [firstName, lastName].filter(Boolean).join(" ") || "You", canManage: true }]);
          }
        }
        return;
      }
      try {
        const [group, sites, users] = await Promise.all([
          consolidatedService.getGroup(groupId),
          consolidatedService.getEligibleSites().catch(() => [] as EligibleSite[]),
          consolidatedService.getEligibleUsers().catch(() => [] as EligibleUser[]),
        ]);
        if (cancelled) return;
        const activeSites = group.sites.filter((site) => !site.removedAt).map((site) => site.id);
        const managers = group.managers.map((row) => row.id);
        const receivers = group.receivers.map((row) => row.id);
        setName(group.name);
        setIsArchived(!group.isActive);
        setArchivedGroup(group.isActive ? null : group);
        setDescription(group.description || "");
        setSiteIds(activeSites);
        setSiteStatus(
          Object.fromEntries(
            group.sites.map((site) => [site.id, site.invitationStatus === "DECLINED" ? "DECLINED" : site.invitationStatus || "ACCEPTED"]),
          ),
        );
        setHostSiteId(group.hostSite.id || null);
        setManagerIds(managers);
        setReceiverIds(receivers);
        setPoints(group.points);
        const knownSites = [
          ...sites,
          ...group.sites.filter((site) => !sites.some((row) => row.id === site.id)).map((site) => ({ id: site.id, name: site.name })),
        ];
        setEligibleSites(knownSites);
        const knownUsers = [...users];
        for (const member of [...group.managers, ...group.receivers]) {
          if (!knownUsers.some((row) => row.id === member.id)) {
            knownUsers.push({ id: member.id, name: member.name, canManage: group.managers.some((row) => row.id === member.id) });
          }
        }
        setEligibleUsers(knownUsers);
        setBaseline({ sites: activeSites, managers, receivers, name: group.name, description: group.description || "", host: group.hostSite.id || null });
      } catch (error) {
        showErrorAlert(error, "Could not load group");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [firstName, lastName, editing, groupId, myId, reloadKey]);

  const localSites = useMemo(
    () =>
      (user?.profile?.sites ?? [])
        .map((site) => ({ id: Number(site?.id), name: site?.locationName || site?.name || `Site ${site?.id}` }))
        .filter((site) => Number.isFinite(site.id) && site.id > 0 && !isVirtualHqSiteId(site.id)),
    [user?.profile?.sites],
  );

  // The API knows which sites this manager may use; the local list is only a fallback.
  const siteOptions = (editing || eligibleSites.length ? eligibleSites : localSites).map((site) => ({
    id: site.id,
    name: site.name,
    hint: !siteIds.includes(site.id)
      ? siteStatus[site.id] === "DECLINED"
        ? "Declined — select to invite again"
        : undefined
      : siteStatus[site.id] === "PENDING"
        ? "Invited — waiting to accept"
        : siteStatus[site.id] === "ACCEPTED"
          ? "Taking part"
          : editing
            ? "Will be invited when you save"
            : undefined,
  }));
  const hostOptions = siteOptions.filter((site) => siteIds.includes(site.id)).map((site) => ({ value: site.id, label: site.name }));

  // A new group's collection point defaults to the host site's own address,
  // unless the manager has searched for a different one.
  useEffect(() => {
    if (editing || !hostSiteId) return;
    if (address && !addressFromHost) return;
    const host = eligibleSites.find((site) => site.id === hostSiteId);
    if (!host?.address || host.latitude == null || host.longitude == null) return;
    setAddress(host.address);
    setPostcode(host.postcode || "");
    setLat(host.latitude);
    setLng(host.longitude);
    setAddressFromHost(true);
    setErrors((prev) => (prev.point ? { ...prev, point: "" } : prev));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hostSiteId, eligibleSites, editing]);

  const managerOptions = eligibleUsers
    .filter((row) => row.canManage || managerIds.includes(row.id))
    .map((row) => ({ id: row.id, name: row.name, locked: row.id === myId && !editing }));
  const receiverOptions = eligibleUsers.map((row) => ({ id: row.id, name: row.name }));

  const sameSet = (a: number[], b: number[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join();
  const dirty =
    !editing ||
    !baseline ||
    baseline.name !== name.trim() ||
    baseline.description !== description.trim() ||
    baseline.host !== hostSiteId ||
    !sameSet(baseline.sites, siteIds) ||
    !sameSet(baseline.managers, managerIds) ||
    !sameSet(baseline.receivers, receiverIds);

  const save = () => {
    const nextErrors: Record<string, string> = {};
    if (!name.trim()) nextErrors.name = "Name is required.";
    if (name.trim().length > 80) nextErrors.name = "Name must be 80 characters or less.";
    if (!siteIds.length) nextErrors.sites = "Choose at least one site.";
    if (!hostSiteId || !siteIds.includes(hostSiteId)) nextErrors.host = "Choose a host site from the participating sites.";
    if (!managerIds.length) nextErrors.managers = "Choose at least one manager.";
    if (!editing && (!pointName.trim() || !address.trim() || lat == null || lng == null)) {
      nextErrors.point = "Add a collection point name and address.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    void withLock(async () => {
      try {
        if (!editing) {
          const created = await consolidatedService.createGroup({
            name: name.trim(),
            description: description.trim() || undefined,
            hostSiteId: hostSiteId!,
            siteIds,
            managerUserIds: managerIds,
            receiverUserIds: receiverIds,
            collectionPoint: {
              name: pointName.trim(),
              address: address.trim(),
              postcode: postcode || undefined,
              lat: lat!,
              lng: lng!,
              directions: directions.trim() || undefined,
            },
          });
          const invited = created.pendingSiteCount ?? 0;
          showSuccessAlert(
            invited
              ? `${invited} site${invited === 1 ? " has" : "s have"} been invited and will take part once they accept. Sites you run joined straight away.`
              : "All sites have joined the group.",
            "Group created",
          );
        } else {
          // Sites first: a new host site has to be in the group before it can host.
          let invited = 0;
          if (!baseline || baseline.sites.join() !== siteIds.join() || baseline.host !== hostSiteId) {
            const result = (await consolidatedService.setGroupSites(groupId, siteIds, hostSiteId ?? undefined)) as { invited?: number } | null;
            invited = Number(result?.invited) || 0;
          }
          if (!baseline || baseline.name !== name.trim() || baseline.description !== description.trim()) {
            await consolidatedService.updateGroup(groupId, { name: name.trim(), description: description.trim() });
          }
          if (!baseline || baseline.managers.join() !== managerIds.join() || baseline.receivers.join() !== receiverIds.join()) {
            await consolidatedService.setGroupMembers(groupId, managerIds, receiverIds);
          }
          showSuccessAlert(invited ? `Group updated. ${invited} new site${invited === 1 ? " was" : "s were"} invited.` : "Group updated.", "Saved");
        }
        // Back to the group's details after editing, the list after creating.
        router.push(editing ? bizPath(`/business/collections/groups/${groupId}`) : bizPath("/business/collections"));
      } catch (error) {
        showErrorAlert(error, "Could not save group");
      }
    });
  };

  const addPoint = () => {
    if (!editing) return;
    if (!pointName.trim() || lat == null || lng == null) {
      setErrors((prev) => ({ ...prev, point: "Name and address are required for a new point." }));
      return;
    }
    void withLock(async () => {
      try {
        const created = await consolidatedService.addPoint(groupId, {
          name: pointName.trim(),
          address: address.trim(),
          postcode: postcode || undefined,
          lat,
          lng,
          directions: directions.trim() || undefined,
        });
        setPoints((prev) => [...prev, created]);
        setPointName("");
        setAddress("");
        setDirections("");
        setLat(null);
        setLng(null);
        showSuccessAlert("Collection point added.", "Saved");
      } catch (error) {
        showErrorAlert(error, "Could not add collection point");
      }
    });
  };

  const restore = () => {
    showConfirmAlert({
      title: "Restore this group?",
      message:
        "Its sites, collection points and people come back exactly as they were. Past collections stay in history — schedule new ones afterwards.",
      confirmLabel: "Restore group",
      onConfirm: async () => {
        await withLock(async () => {
          try {
            await consolidatedService.restoreGroup(groupId);
            showSuccessAlert("The group is active again. Schedule a collection to start using it.", "Group restored");
            setLoading(true);
            setReloadKey((key) => key + 1);
          } catch (error) {
            showErrorAlert(error, "Could not restore group");
          }
        });
      },
    });
  };

  const archive = () => {
    showConfirmAlert({
      title: "Archive group",
      message: "Archived groups cannot be scheduled. Existing history is kept.",
      confirmLabel: "Archive",
      destructive: true,
      onConfirm: async () => {
        try {
          await consolidatedService.archiveGroup(groupId);
          showSuccessAlert("Group archived.", "Saved");
          router.push(bizPath("/business/collections"));
        } catch (error) {
          showErrorAlert(error, "Could not archive group");
        }
      },
    });
  };

  const error = (key: string) =>
    errors[key] ? (
      <T variant="meta" color={palette.danger}>
        {errors[key]}
      </T>
    ) : null;

  return (
    <Page width="narrow">
      <HeroHeader
        title={editing ? "Edit group" : "Create collection group"}
        subtitle={
          isArchived
            ? "Archived group · read only"
            : editing
              ? baseline?.name || name || "Collection group"
              : "Sites that share one collection point and one charity pickup"
        }
        backHref={editing ? bizPath(`/business/collections/groups/${groupId}`) : bizPath("/business/collections")}
      />
      {loading ? (
        <Loader2 className="mx-auto my-6 h-6 w-6 animate-spin" color={palette.kale} />
      ) : (
        <>
          {isArchived && archivedGroup ? (
            <ArchivedGroupSummary group={archivedGroup} canRestore={canManage} restoring={submitting} onRestore={restore} />
          ) : (
            <>
              <FormSection title="Group details" caption="Sites see this name when they list food.">
                <Field label="Group name" error={errors.name}>
                  <input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Stadium North" className={inputClass} maxLength={120} />
                </Field>
                <Field label="Description (optional)">
                  <textarea
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    placeholder="What this group is for"
                    className={`${inputClass} min-h-20`}
                  />
                </Field>
              </FormSection>

              <FormSection title="Shared collection point" caption="Where every site brings its food, and where the charity collects.">
                {editing && points.length
                  ? points.map((point) => {
                      const activePoint = point.isActive !== false;
                      return (
                        <div key={point.id} className="flex items-center gap-3" style={{ opacity: activePoint ? 1 : 0.7 }}>
                          <IconBubble
                            name="location"
                            size={36}
                            color={activePoint ? palette.kale : palette.stone}
                            background={activePoint ? cc.tintStrong : cc.muted}
                          />
                          <div className="min-w-0 flex-1">
                            <T variant="bodyBold">{point.name}</T>
                            <T variant="meta" color={palette.stone} clamp={2}>
                              {point.address}
                            </T>
                          </div>
                          <button
                            type="button"
                            aria-label={`${activePoint ? "Switch off" : "Switch on"} ${point.name}`}
                            onClick={() => {
                              void consolidatedService
                                .updatePoint(groupId, point.id, { isActive: !activePoint })
                                .then((updated) => setPoints((prev) => prev.map((row) => (row.id === updated.id ? updated : row))))
                                .catch((err) => showErrorAlert(err, "Could not update point"));
                            }}
                          >
                            <Pill
                              label={activePoint ? "Active" : "Inactive"}
                              color={activePoint ? palette.kale : palette.stone}
                              background={activePoint ? cc.tint : cc.muted}
                              dot
                            />
                          </button>
                        </div>
                      );
                    })
                  : null}
                {editing && points.length ? (
                  <T variant="meta" color={palette.stone}>
                    Click a point&apos;s status to switch it on or off. To add another point, fill in the fields below.
                  </T>
                ) : null}
                <Field label={editing ? "New point name" : "Point name"}>
                  <input value={pointName} onChange={(event) => setPointName(event.target.value)} placeholder="e.g. Loading Dock B" className={inputClass} />
                </Field>
                <PlacesSearchInput
                  placeholder="Search the address"
                  onPlaceSelected={(place) => {
                    setAddressFromHost(false);
                    setAddress(place.address);
                    setPostcode(place.postcode || "");
                    setLat(place.latitude);
                    setLng(place.longitude);
                    setErrors((prev) => ({ ...prev, point: "" }));
                  }}
                />
                {address ? (
                  <div className="flex items-start gap-2">
                    <Icon name="checkmark-circle" size={16} color={palette.kale} />
                    <T variant="meta" color={palette.midgray} className="min-w-0 flex-1">
                      {address}
                    </T>
                  </div>
                ) : null}
                {!editing && (addressFromHost || (!address && eligibleSites.some((site) => site.address && site.latitude != null))) ? (
                  <T variant="meta" color={palette.stone}>
                    {addressFromHost
                      ? "The host site's address. Search above to use a different one."
                      : "Leave this empty to use the host site's address."}
                  </T>
                ) : null}
                <Field label="Directions (optional)">
                  <textarea
                    value={directions}
                    onChange={(event) => setDirections(event.target.value)}
                    placeholder="e.g. Rear gate, next to the cool room"
                    className={`${inputClass} min-h-20`}
                  />
                </Field>
                {error("point")}
                {editing ? (
                  <Button label="Add collection point" icon="add" variant="secondary" size="compact" onPress={addPoint} loading={submitting} />
                ) : null}
              </FormSection>

              <FormSection
                title="Participating sites"
                caption="Sites you run join straight away. Any other site gets an invitation and takes part once it accepts."
              >
                <SiteMultiSelect options={siteOptions} selected={siteIds} onChange={setSiteIds} />
                {error("sites")}
                <T variant="bodyBold" className="mt-2">
                  Host site
                </T>
                <T variant="meta" color={palette.stone}>
                  Owns the single listing charities see. Must be one of the sites above.
                </T>
                <WhiteSelect
                  placeholder="Choose the host site"
                  value={hostSiteId}
                  options={hostOptions}
                  onChange={setHostSiteId}
                  emptyText="Select sites first"
                />
                {error("host")}
              </FormSection>

              <FormSection title="People" caption="Who runs the collection on the day.">
                <T variant="bodyBold">Managers</T>
                <T variant="meta" color={palette.stone}>
                  Set up groups, schedule collections, manage participating sites and publish consolidated listings.
                </T>
                <UserMultiSelect options={managerOptions} selected={managerIds} onChange={setManagerIds} />
                {error("managers")}
                <T variant="bodyBold" className="mt-2">
                  Collection point staff
                </T>
                <T variant="meta" color={palette.stone}>
                  Confirm what physically arrives at the collection point.
                </T>
                <UserMultiSelect options={receiverOptions} selected={receiverIds} onChange={setReceiverIds} />
              </FormSection>
            </>
          )}

          {!isArchived ? (
            <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row-reverse sm:items-center sm:justify-between" style={{ borderColor: cc.hairline }}>
              <div className="flex flex-col gap-1.5 sm:items-end">
                <Button label={editing ? "Save changes" : "Create group"} icon="checkmark" onPress={save} loading={submitting} disabled={!dirty} className="w-full sm:w-auto" />
                {editing && !dirty ? (
                  <T variant="meta" color={palette.stone} className="text-center sm:text-right">
                    Make a change above to save it.
                  </T>
                ) : null}
              </div>
              {editing ? <Button label="Archive group" variant="ghost" icon="archive-outline" onPress={archive} className="self-center sm:self-auto" /> : null}
            </div>
          ) : null}
        </>
      )}
    </Page>
  );
}

/** Archived groups are history: a clear summary, never a disabled form. */
function ArchivedGroupSummary({
  group,
  canRestore,
  restoring,
  onRestore,
}: {
  group: ConsolidatedGroup;
  canRestore: boolean;
  restoring: boolean;
  onRestore: () => void;
}) {
  const points = group.points.filter((point) => point.isActive !== false);
  const sites = group.sites.filter((site) => !site.removedAt || site.invitationStatus === "DECLINED");
  const names = (list: { name: string }[]) => (list.length ? list.map((row) => row.name).join(", ") : "None");
  return (
    <div className="flex flex-col gap-4">
      <Notice
        tone="muted"
        icon="archive-outline"
        title="This group is archived"
        body="It can't be scheduled or changed while archived. Its past collections, contributions and reports are kept."
      />
      <Surface className="flex flex-col gap-3.5">
        {group.description ? (
          <T variant="bodySmall" color={palette.midgray}>
            {group.description}
          </T>
        ) : null}
        <InfoRow
          icon="location-outline"
          label={points.length > 1 ? "Collection points" : "Collection point"}
          value={points.length ? points.map((point) => point.name).join(", ") : "None"}
          sub={points.length === 1 ? points[0].address : null}
        />
        <Divider />
        <div className="flex flex-col gap-2">
          <InfoRow icon="storefront-outline" label="Sites" value={`${sites.filter((site) => !site.removedAt).length} in the group`} />
          {sites.map((site) => (
            <div key={site.id} className="flex items-center gap-2 pl-8">
              <T variant="bodySmall" className="min-w-0 flex-1">
                {site.name}
              </T>
              <T
                variant="meta"
                as="span"
                color={site.invitationStatus === "DECLINED" ? palette.danger : site.invitationStatus === "PENDING" ? cc.warnText : palette.kale}
              >
                {site.invitationStatus === "DECLINED" ? "Declined" : site.invitationStatus === "PENDING" ? "Invited" : "Taking part"}
                {site.id === group.hostSite.id ? " · host" : ""}
              </T>
            </div>
          ))}
        </div>
        <Divider />
        <InfoRow icon="person-outline" label="Managers" value={names(group.managers)} />
        <InfoRow icon="clipboard-outline" label="Collection point staff" value={names(group.receivers)} />
      </Surface>
      {canRestore ? (
        <>
          <Button label="Restore group" icon="refresh-outline" onPress={onRestore} loading={restoring} />
          <T variant="meta" color={palette.stone} className="text-center">
            Restoring brings the group back exactly as it was. Then schedule new collections from Consolidated Collections.
          </T>
        </>
      ) : null}
    </div>
  );
}

function FormSection({ title, caption, children }: { title: string; caption?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <SectionTitle title={title} caption={caption} />
      <Surface className="flex flex-col gap-3.5">{children}</Surface>
    </section>
  );
}
