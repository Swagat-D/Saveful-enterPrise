"use client";

import { useEffect } from "react";
import { useBusinessSession } from "@/lib/businessAuth";
import { useConsolidatedStore } from "@/lib/consolidated/store";
import { isBusinessRole } from "@/lib/consolidated/utils";

/** Consolidated Collections is offered to restaurant/business accounts only (not farms). */
export function useIsConsolidatedRole() {
  const user = useBusinessSession();
  return isBusinessRole(user?.role);
}

export function useConsolidatedAccess() {
  const isBusiness = useIsConsolidatedRole();
  const me = useConsolidatedStore((state) => state.me);
  const meLoaded = useConsolidatedStore((state) => state.meLoaded);
  const featureOff = useConsolidatedStore((state) => state.featureOff);
  const fetchMe = useConsolidatedStore((state) => state.fetchMe);

  useEffect(() => {
    if (!isBusiness) return;
    void fetchMe().catch(() => undefined);
  }, [fetchMe, isBusiness]);

  if (!isBusiness || featureOff) {
    return { canManage: false, isReceiver: false, inGroup: false, hasAccess: false, loading: false, siteIdsWithOpenCollections: [] as number[] };
  }

  const isReceiver = (me?.receiverGroupIds.length ?? 0) > 0;
  const canManage = Boolean(me?.canManage);
  // Actually runs or receives for a group. Org owners hold canManage implicitly,
  // so operations UI (Home card, report) waits until they are in a group.
  const inGroup = isReceiver || (me?.managedGroupIds.length ?? 0) > 0;
  return {
    canManage,
    isReceiver,
    inGroup,
    hasAccess: canManage || isReceiver,
    loading: !meLoaded,
    siteIdsWithOpenCollections: me?.siteIdsWithOpenCollections ?? [],
  };
}

/**
 * Keeps Home's Consolidated Collections cards current: re-reads invitations and
 * group access when the page is shown and whenever the tab comes back to the front.
 */
export function useConsolidatedHomeRefresh() {
  const enabled = useIsConsolidatedRole();
  useEffect(() => {
    if (!enabled) return undefined;
    void useConsolidatedStore.getState().refreshHome();
    const onVisible = () => {
      if (document.visibilityState === "visible") void useConsolidatedStore.getState().refreshHome();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [enabled]);
}

/**
 * Whether this user runs a consolidated collection: a manager of a group, or at
 * the host site. A group still waiting on this user's invitation never counts.
 */
export function useRunsConsolidatedCollections(): { runs: boolean; loading: boolean; canManage: boolean } {
  const { canManage, loading } = useConsolidatedAccess();
  const me = useConsolidatedStore((state) => state.me);
  const invitations = useConsolidatedStore((state) => state.invitations);

  const invitedGroupIds = new Set((invitations ?? []).map((invitation) => invitation.group.id));
  const groupIds = me?.hostedGroupIds
    ? [...(me.managedGroupIds ?? []), ...me.hostedGroupIds]
    : [...(me?.managedGroupIds ?? []), ...(me?.receiverGroupIds ?? [])];

  return {
    runs: groupIds.some((groupId) => !invitedGroupIds.has(groupId)),
    loading: loading || invitations == null,
    canManage,
  };
}
