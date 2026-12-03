"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/consolidated/Modal";
import { useBusinessSession } from "@/lib/businessAuth";
import { consolidatedService } from "@/lib/consolidated/service";
import { useConsolidatedStore } from "@/lib/consolidated/store";
import type { OpenCollection } from "@/lib/consolidated/types";
import { formatDateInZone, formatTimeInZone, handoverInstruction, isBusinessRole } from "@/lib/consolidated/utils";
import { useMfcSites } from "@/lib/mfc/hooks";
import { showConfirmAlert, showErrorAlert } from "@/lib/ui/alerts";
import { bizPath } from "@/lib/businessPaths";

export type SiteOpenCollection = OpenCollection & { siteId: number; siteName: string | null };

export function consolidatedListingHref(row: { id: number; siteId: number }) {
  return bizPath(`/business/listings/new/people?consolidatedCollectionId=${row.id}&consolidatedSiteId=${row.siteId}`);
}

/** Shared (consolidated) collections each of this person's sites has been invited to, still taking food. */
export function useOpenCollections() {
  const user = useBusinessSession();
  const allowed = isBusinessRole(user?.role);
  const { sites, loading: sitesLoading } = useMfcSites();
  const [rows, setRows] = useState<SiteOpenCollection[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!allowed || sitesLoading || sites.length === 0) return;
    setLoading(true);
    try {
      const results = await Promise.all(sites.map((site) => consolidatedService.getOpenCollectionsForSite(site.id).catch(() => [] as OpenCollection[])));
      setRows(sites.flatMap((site, index) => (results[index] || []).map((row) => ({ ...row, siteId: site.id, siteName: site.name }))));
      // The listing form reads a collection's logistics from here instead of fetching it again.
      useConsolidatedStore.setState((state) => ({
        openBySite: { ...state.openBySite, ...Object.fromEntries(sites.map((site, index) => [site.id, results[index] || []])) },
      }));
    } finally {
      setLoading(false);
    }
  }, [allowed, sites, sitesLoading]);

  useEffect(() => {
    void load();
  }, [load]);

  const markNothing = (row: SiteOpenCollection) =>
    setRows((current) => current.map((item) => (item.id === row.id && item.siteId === row.siteId ? { ...item, respondedNothing: true } : item)));

  return { rows, loading, reload: load, markNothing };
}

/** "SHARED COLLECTION": list food for one, or tell the organiser there's nothing this time. */
export function SharedCollectionCard({ rows, onNothing }: { rows: SiteOpenCollection[]; onNothing: (row: SiteOpenCollection) => void }) {
  const router = useRouter();
  const open = rows.filter((row) => !row.lateAllowed);
  if (open.length === 0) return null;
  const multiSite = new Set(rows.map((item) => item.siteId)).size > 1;

  const declareNothing = (row: SiteOpenCollection) =>
    showConfirmAlert({
      title: "Nothing to give this time?",
      message: `We'll let the ${row.groupName} organiser know. You can still list food for this collection until ${formatTimeInZone(row.submissionsCloseAt, row.timezone)}.`,
      confirmLabel: "Nothing this time",
      cancelLabel: "Cancel",
      onConfirm: async () => {
        try {
          await consolidatedService.declareNoContribution(row.id, row.siteId);
          onNothing(row);
        } catch (error) {
          showErrorAlert(error, "Could not update");
        }
      },
    });

  return (
    <section className="mt-5 rounded-2xl border border-[#C8E0D2] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <p className="font-saveful-bold text-[11px] uppercase tracking-[0.16em] text-saveful-green">Shared collection</p>
      <p className="mt-1 font-saveful text-xs text-gray-500">List your food for the collection, or let the organiser know you have nothing this time.</p>
      <ul className="mt-2 divide-y divide-gray-100">
        {open.map((row) => (
          <li key={`${row.id}-${row.siteId}`} className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-saveful-bold text-sm text-gray-900">{row.groupName}</p>
              <p className="truncate font-saveful text-xs text-gray-500">
                {formatDateInZone(row.scheduledDate || row.handoverStartAt, row.timezone)}
                {row.siteName && multiSite ? ` · ${row.siteName}` : ""}
                {` · list by ${formatTimeInZone(row.submissionsCloseAt, row.timezone)}`}
              </p>
              {row.respondedNothing ? (
                <p className="mt-0.5 font-saveful text-xs text-saveful-green">You told the organiser you have nothing this time.</p>
              ) : (
                <button type="button" onClick={() => declareNothing(row)} className="mt-0.5 font-saveful-semibold text-xs text-[#4B2176] underline">
                  Nothing to give this time
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => router.push(consolidatedListingHref(row))}
              className="inline-flex h-9 shrink-0 items-center rounded-lg bg-saveful-green px-3.5 font-saveful-semibold text-xs text-white hover:bg-green-700"
            >
              {row.respondedNothing ? "List food instead" : "List food"}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "Choose collection method": straight to nearby charities, or into a shared collection (late ones need approval). */
export function CollectionMethodChooser({
  visible,
  rows,
  onClose,
  onDirect,
}: {
  visible: boolean;
  rows: SiteOpenCollection[];
  onClose: () => void;
  onDirect: () => void;
}) {
  const router = useRouter();
  const multiSite = new Set(rows.map((item) => item.siteId)).size > 1;
  return (
    <Modal visible={visible} onClose={onClose} title="Choose collection method" subtitle="Send this food straight to a charity, or add it to a shared collection.">
      <div className="flex flex-col gap-2.5">
        <button
          type="button"
          onClick={() => {
            onClose();
            onDirect();
          }}
          className="rounded-xl border border-gray-200 bg-white p-3.5 text-left hover:border-saveful-green/40"
        >
          <p className="font-saveful-bold text-sm text-gray-900">Direct charity collection</p>
          <p className="font-saveful text-xs text-gray-500">Nearby charities are notified and collect from your site</p>
        </button>
        <p className="mt-1 font-saveful-bold text-[11px] uppercase tracking-[0.16em] text-saveful-green">Or</p>
        {rows.map((row) => (
          <button
            key={`${row.id}-${row.siteId}`}
            type="button"
            onClick={() => {
              onClose();
              router.push(consolidatedListingHref(row));
            }}
            className="rounded-xl border border-[#C8E0D2] bg-[#F0F8F3] p-3.5 text-left hover:border-saveful-green/50"
          >
            <p className="font-saveful-bold text-sm text-gray-900">{row.groupName} Consolidated Collection</p>
            <p className="font-saveful text-xs text-gray-600">
              {formatDateInZone(row.scheduledDate || row.handoverStartAt, row.timezone)}
              {multiSite && row.siteName ? ` · for ${row.siteName}` : ""}
            </p>
            <p className="mt-0.5 font-saveful text-xs text-saveful-green">{handoverInstruction(row)}</p>
            {row.lateAllowed ? (
              <p className="font-saveful text-xs text-amber-700">Listing has closed — your food will need manager approval</p>
            ) : (
              <p className="font-saveful text-xs text-gray-500">List by {formatTimeInZone(row.submissionsCloseAt, row.timezone)}</p>
            )}
          </button>
        ))}
      </div>
    </Modal>
  );
}
