"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { consolidatedService } from "@/lib/consolidated/service";
import { useConsolidatedStore } from "@/lib/consolidated/store";
import type { SiteInvitation } from "@/lib/consolidated/types";
import { formatInTimezone } from "@/lib/consolidated/utils";
import { showErrorAlert, showSuccessAlert } from "@/lib/ui/alerts";
import { palette } from "@/lib/ui/palette";
import { Icon } from "@/components/consolidated/Icon";
import { Modal } from "@/components/consolidated/Modal";
import {
  ActionButton as Button,
  EmptyState,
  HeroHeader,
  IconBubble,
  InfoRow,
  Page,
  Pill,
  Surface,
  T,
  cc,
  inputClass,
} from "@/components/consolidated/ui";
import { bizPath } from "@/lib/businessPaths";

/** A site only takes part in a collection group once someone who runs it accepts here. */
export default function ConsolidatedInvitationsPage() {
  const [rows, setRows] = useState<SiteInvitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [declining, setDeclining] = useState<SiteInvitation | null>(null);
  const [reason, setReason] = useState("");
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

  const load = useCallback(async () => {
    try {
      setRows(await consolidatedService.listInvitations());
    } catch (error) {
      showErrorAlert(error, "Could not load invitations");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const afterAnswer = async () => {
    await load();
    // Access (e.g. open collections for this site) may have changed; the Home cards update too.
    void useConsolidatedStore.getState().refreshHome();
  };

  const accept = (row: SiteInvitation) =>
    void withLock(async () => {
      try {
        await consolidatedService.acceptInvitation(row.id);
        showSuccessAlert(
          `${row.site.name} is now part of ${row.group.name}. You'll be able to add food to its collections from List Surplus.`,
          "Invitation accepted",
        );
        await afterAnswer();
      } catch (error) {
        showErrorAlert(error, "Could not accept");
      }
    });

  const decline = () => {
    const row = declining;
    if (!row) return;
    void withLock(async () => {
      try {
        await consolidatedService.declineInvitation(row.id, reason.trim() || undefined);
        setDeclining(null);
        showSuccessAlert("The group manager has been told.", "Invitation declined");
        await afterAnswer();
      } catch (error) {
        showErrorAlert(error, "Could not decline");
      }
    });
  };

  return (
    <Page width="narrow">
      <HeroHeader title="Collection invitations" subtitle="Join a shared collection point" backHref={bizPath("/business/home")} />
      {loading ? <Loader2 className="mx-auto my-6 h-6 w-6 animate-spin" color={palette.kale} /> : null}
      {!loading && rows.length === 0 ? (
        <EmptyState icon="mail-open-outline" title="You're all caught up" body="When a manager invites one of your sites to a shared collection, it appears here." />
      ) : null}
      {rows.map((row) => (
        <Surface key={row.id} className="flex flex-col gap-4">
          <div className="flex items-start gap-3">
            <IconBubble name="git-merge-outline" size={44} />
            <div className="min-w-0 flex-1">
              <Pill label={`For ${row.site.name}`} color={palette.kale} background={cc.tint} icon="storefront-outline" />
              <T variant="subheading" className="mt-1.5">
                {row.group.name}
              </T>
              {row.group.description ? (
                <T variant="bodySmall" color={palette.midgray}>
                  {row.group.description}
                </T>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col gap-3">
            {row.group.point ? (
              <InfoRow
                icon="location-outline"
                label="Shared collection point"
                value={row.group.point.name}
                sub={[row.group.point.address, row.group.point.directions].filter(Boolean).join(" · ")}
              />
            ) : null}
            <InfoRow
              icon="people-outline"
              label="Who's involved"
              value={`${row.group.siteCount} site${row.group.siteCount === 1 ? "" : "s"}`}
              sub={row.group.managers.length ? `Managed by ${row.group.managers.join(", ")}` : null}
            />
            {row.invitedBy || row.invitedAt ? (
              <InfoRow
                icon="mail-outline"
                label="Invited"
                value={row.invitedBy || "A manager"}
                sub={row.invitedAt ? formatInTimezone(row.invitedAt, undefined) : null}
              />
            ) : null}
          </div>

          <div className="flex items-start gap-2 rounded-xl p-3" style={{ backgroundColor: cc.tint }}>
            <Icon name="information-circle-outline" size={16} color={palette.kale} />
            <T variant="meta" color={palette.midgray} className="min-w-0 flex-1">
              If you accept, your site can add surplus food to this group&apos;s collections from List Surplus. Your food still counts in your own site&apos;s impact.
            </T>
          </div>

          <div className="flex gap-2">
            <Button
              label="Decline"
              variant="secondary"
              onPress={() => {
                setReason("");
                setDeclining(row);
              }}
              disabled={submitting}
              className="flex-1"
            />
            <Button label="Accept" icon="checkmark" onPress={() => accept(row)} disabled={submitting} className="flex-1" />
          </div>
        </Surface>
      ))}

      <Modal visible={declining != null} onClose={() => setDeclining(null)} title="Decline invitation">
        <div className="flex flex-col gap-3">
          <T variant="meta" color={palette.stone}>
            Optional — tell the manager why.
          </T>
          <textarea value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Reason (optional)" className={`${inputClass} min-h-24`} />
          <Button label="Decline" onPress={decline} loading={submitting} />
        </div>
      </Modal>
    </Page>
  );
}
