"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Icon } from "@/components/consolidated/Icon";
import { MFC_BASE } from "@/components/mfc/parts";
import { MfcCta, MfcEmpty, MfcNotice, MfcSkeleton } from "@/components/mfc/ui";
import { useMfcSites } from "@/lib/mfc/hooks";
import { makeFoodCountService, readMfcError } from "@/lib/mfc/service";
import { useMakeFoodCountStore } from "@/lib/mfc/store";
import { formatKg, MFC_SOURCE_LABELS } from "@/lib/mfc/summary";
import type { FoodRecord } from "@/lib/mfc/types";
import { MFC } from "@/lib/mfc/constants";
import { showConfirmAlert } from "@/lib/ui/alerts";
import { palette } from "@/lib/ui/palette";
import { bizPath } from "@/lib/businessPaths";

const PAGE_SIZE = 20;

function formatRecordedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function recordSubtitle(record: FoodRecord): string {
  const parts = [formatRecordedAt(record.recordedAt)];
  if (record.sources.length) parts.push(record.sources.map((source) => MFC_SOURCE_LABELS[source]).join(", "));
  return parts.filter(Boolean).join(" · ");
}

/** Records for the current site. Opens a draft for editing, or a saved record on its Summary. */
export default function MfcRecentRecordsPage() {
  const router = useRouter();
  const draftSiteId = useMakeFoodCountStore((state) => state.siteId);
  const { sites, loading: sitesLoading } = useMfcSites();
  const siteId = draftSiteId ?? (sites.length === 1 ? sites[0].id : undefined);

  const [records, setRecords] = useState<FoodRecord[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [openingId, setOpeningId] = useState<number | null>(null);
  const lock = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const page = await makeFoodCountService.listRecords({ siteId, limit: PAGE_SIZE });
      setRecords(page.items);
      setNextCursor(page.nextCursor);
    } catch (e) {
      setError(readMfcError(e).message);
    } finally {
      setLoading(false);
    }
  }, [siteId]);

  useEffect(() => {
    if (draftSiteId == null && sitesLoading) return; // wait to know which site to list
    void load();
  }, [load, draftSiteId, sitesLoading]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await makeFoodCountService.listRecords({ siteId, limit: PAGE_SIZE, cursor: nextCursor });
      setRecords((current) => [...current, ...page.items.filter((item) => !current.some((row) => row.id === item.id))]);
      setNextCursor(page.nextCursor);
    } catch (e) {
      setError(readMfcError(e).message);
    } finally {
      setLoadingMore(false);
    }
  };

  const open = async (record: FoodRecord) => {
    if (lock.current) return;
    lock.current = true;
    setOpeningId(record.id);
    setError(null);
    try {
      // Opening a record replaces the open draft, so make sure the server has the draft first.
      const synced = await useMakeFoodCountStore.getState().flushNow();
      if (!synced) {
        const draft = useMakeFoodCountStore.getState();
        if (draft.writeBlocked === "unpaid") {
          setError(draft.lastError);
          return;
        } else if (draft.writeBlocked) {
          draft.clearDraft();
        } else if (draft.syncStatus === "offline") {
          setError("Your current draft hasn't synced yet. Try again once you're back online.");
          return;
        } else {
          setError(draft.lastError ?? "Your current draft couldn't be saved. Open it to check it, then try again.");
          return;
        }
      }
      const detail = await useMakeFoodCountStore.getState().loadRecord(record.id);
      if (!detail) {
        setError(useMakeFoodCountStore.getState().lastError ?? "We couldn't open that record. Please try again.");
        return;
      }
      if (detail.record.status === "DRAFT") router.push(`${bizPath(MFC_BASE)}/record`);
      else router.push(`${bizPath(MFC_BASE)}/summary?mode=view`);
    } finally {
      lock.current = false;
      setOpeningId(null);
    }
  };

  const deleteDraft = async (record: FoodRecord) => {
    setError(null);
    setDeletingId(record.id);
    try {
      await makeFoodCountService.deleteRecord(record.id);
      setRecords((current) => current.filter((row) => row.id !== record.id));
      if (useMakeFoodCountStore.getState().recordId === record.id) useMakeFoodCountStore.getState().clearDraft();
    } catch (e) {
      const info = readMfcError(e);
      const routeMissing = info.status === 404 && /^Cannot DELETE/i.test(info.message);
      if (info.status === 404 && !routeMissing) {
        setRecords((current) => current.filter((row) => row.id !== record.id));
        if (useMakeFoodCountStore.getState().recordId === record.id) useMakeFoodCountStore.getState().clearDraft();
        return;
      }
      setError(
        info.status === 403
          ? `Only people who work at ${record.siteName || "this site"} can delete its drafts. You can still open it to look at it.`
          : routeMissing
            ? "Deleting drafts needs the latest server update. Please try again after it's deployed."
            : info.message,
      );
    } finally {
      setDeletingId(null);
    }
  };

  const confirmDelete = (record: FoodRecord) =>
    showConfirmAlert({
      title: "Delete this draft?",
      message: `${formatKg(record.totals?.totalKg ?? 0)} recorded on ${formatRecordedAt(record.recordedAt)}. This can't be undone.`,
      confirmLabel: "Delete",
      cancelLabel: "Keep draft",
      destructive: true,
      onConfirm: () => deleteDraft(record),
    });

  return (
    <>
      <p className="font-saveful text-[15px]" style={{ color: MFC.muted }}>
        Open a record to review it or keep editing. Drafts can be deleted with the bin button.
      </p>

      {error ? <MfcNotice tone="danger" title={error} /> : null}

      {loading && records.length === 0 ? (
        <>
          <MfcSkeleton lines={2} />
          <MfcSkeleton lines={2} />
        </>
      ) : records.length === 0 && !error ? (
        <MfcEmpty
          icon="document-text-outline"
          title="No records yet"
          body="Records you save or start will show up here."
          action={<MfcCta label="Record Food Waste" arrow href={bizPath(MFC_BASE)} />}
        />
      ) : (
        <div className="flex flex-col gap-2.5">
          {records.map((record) => {
            const draft = record.status === "DRAFT";
            const totalKg = record.totals?.totalKg ?? 0;
            const busy = deletingId === record.id || openingId === record.id;
            return (
              <div key={record.id} className="flex items-stretch overflow-hidden rounded-[14px] border bg-white" style={{ borderColor: MFC.panelBorder }}>
                <button
                  type="button"
                  onClick={() => void open(record)}
                  disabled={openingId != null}
                  aria-label={`${formatKg(totalKg)} recorded, ${recordSubtitle(record)}, ${draft ? "draft" : "saved"}`}
                  className="flex min-w-0 flex-1 items-center gap-3 p-3.5 text-left hover:bg-black/[0.015]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: MFC.lilac }}>
                    <Icon name={draft ? "create-outline" : "document-text-outline"} size={20} color={MFC.purple} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-saveful-bold text-[15px]" style={{ color: MFC.purple }}>{`${formatKg(totalKg)} recorded`}</span>
                    <span className="line-clamp-2 font-saveful text-[13px]" style={{ color: MFC.muted }}>
                      {recordSubtitle(record)}
                    </span>
                    <span className="mt-1 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5" style={{ backgroundColor: draft ? "#FFF6EC" : MFC.doneBg }}>
                      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: draft ? "#E8932B" : "#2E9E5B" }} />
                      <span className="font-saveful-semibold text-[12px]" style={{ color: draft ? "#94500A" : MFC.greenText }}>
                        {draft ? "Draft · click to continue" : "Saved"}
                      </span>
                    </span>
                  </span>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" color={MFC.purple} /> : <Icon name="chevron-forward" size={16} color={MFC.purple} />}
                </button>
                {draft ? (
                  <button
                    type="button"
                    onClick={() => confirmDelete(record)}
                    disabled={deletingId != null}
                    aria-label="Delete draft"
                    title="Delete draft"
                    className="flex w-14 shrink-0 items-center justify-center border-l hover:bg-red-50"
                    style={{ borderColor: MFC.divider }}
                  >
                    <Icon name="trash-outline" size={19} color={palette.danger} />
                  </button>
                ) : null}
              </div>
            );
          })}
          {nextCursor ? <MfcCta label="Load more" variant="secondary" loading={loadingMore} onPress={() => void loadMore()} /> : null}
        </div>
      )}
    </>
  );
}
