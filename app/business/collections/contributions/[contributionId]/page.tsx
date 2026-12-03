"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { consolidatedService } from "@/lib/consolidated/service";
import type { ContributionDetail, ContributionItem } from "@/lib/consolidated/types";
import {
  canEditContribution,
  canHandoverContribution,
  canWithdrawContribution,
  formatInTimezone,
  formatKg,
  handoverInstruction,
} from "@/lib/consolidated/utils";
import { showConfirmAlert, showErrorAlert, showSuccessAlert } from "@/lib/ui/alerts";
import { palette } from "@/lib/ui/palette";
import { Icon } from "@/components/consolidated/Icon";
import { ReceiptSheet } from "@/components/consolidated/forms";
import { CollectionStatusBadge, CollectionTimesCard, HandoverButton } from "@/components/consolidated/parts";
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
  StepTrack,
  Surface,
  T,
  cc,
  inputClass,
} from "@/components/consolidated/ui";

type DraftItem = { name: string; category: string; qty: string; quantityDescription: string; foodItemId?: number };

export default function ContributionDetailPage() {
  return (
    <Suspense>
      <ContributionInner />
    </Suspense>
  );
}

function ContributionInner() {
  const router = useRouter();
  const params = useParams<{ contributionId: string }>();
  const search = useSearchParams();
  // /contributions/123 — or /contributions/456?by=listing for a listing's contribution.
  const byListing = search.get("by") === "listing";
  const id = Number(params.contributionId);
  const [detail, setDetail] = useState<ContributionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<DraftItem[]>([]);
  const [notes, setNotes] = useState("");
  const [banner, setBanner] = useState<string | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const next = byListing ? await consolidatedService.getContributionByListing(id) : await consolidatedService.getContribution(id);
      setDetail(next);
      setNotes(next.collectionNotes || "");
      setDraft(
        next.items.map((item) => ({
          foodItemId: item.foodItemId,
          name: item.name,
          category: item.category || item.name,
          qty: String(item.submittedQtyKg),
          quantityDescription: item.quantityDescription || "",
        })),
      );
      if (next.pendingChangeStatus === "PENDING_APPROVAL" || next.pendingChangeRequestId) {
        setBanner("Change waiting for manager approval");
      }
    } catch (error) {
      showErrorAlert(error, "Could not load contribution");
    } finally {
      setLoading(false);
    }
  }, [byListing, id]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    if (!detail || saving) return;
    const foodItems = draft
      .filter((item) => item.name.trim() && Number(item.qty) > 0)
      .map((item) => ({
        ...(item.foodItemId ? { foodItemId: item.foodItemId } : {}),
        name: item.name.trim(),
        category: item.category.trim() || item.name.trim(),
        totalQtyKg: Number(item.qty),
        quantityDescription: item.quantityDescription.trim() || undefined,
        unit: "kg",
      }));
    if (!foodItems.length) {
      showErrorAlert("Add at least one item with a weight.", "Missing food");
      return;
    }
    setSaving(true);
    try {
      const result = await consolidatedService.updateContribution(detail.id, { foodItems, collectionNotes: notes.trim() || undefined });
      if (result.status === "PENDING_APPROVAL" || result.changeRequestId) {
        setBanner("Change waiting for manager approval");
        showSuccessAlert("Sent for manager approval.", "Submitted");
      } else {
        showSuccessAlert("Contribution updated.", "Saved");
      }
      setEditing(false);
      await load();
    } catch (error) {
      showErrorAlert(error, "Could not update contribution");
    } finally {
      setSaving(false);
    }
  };

  if (loading || !detail) {
    return (
      <Page width="narrow">
        <HeroHeader title="Your contribution" />
        {loading ? <Loader2 className="mx-auto my-6 h-6 w-6 animate-spin" color={palette.kale} /> : null}
      </Page>
    );
  }

  const published = ["PUBLISHED", "CLAIMED", "AWAITING_ITEM_CHECK", "COMPLETED"].includes(detail.collectionStatus ?? "");
  const internal = detail.method === "INTERNAL_COLLECTION";
  const notReceived = detail.receipt?.status === "NOT_RECEIVED";
  const received = detail.receipt?.status === "RECEIVED";
  const when = (at?: string | null, by?: string | null) => (at ? `${formatInTimezone(at, detail.timezone)}${by ? ` · ${by}` : ""}` : null);
  const stage = detail.status === "COMPLETED" ? 4 : received ? 3 : detail.handover?.at ? 2 : 1;
  const listedKg = detail.items.reduce((sum, item) => sum + Number(item.submittedQtyKg || 0), 0);
  const acceptedKg = detail.items.reduce((sum, item) => sum + Number(item.acceptedQtyKg || 0), 0);
  const updateDraft = (index: number, patch: Partial<DraftItem>) => setDraft((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  return (
    <Page width="narrow">
      <HeroHeader title={detail.pointName} subtitle={`${detail.groupName || "Consolidated collection"} · ${formatKg(listedKg)} kg listed`} />
      {banner ? (
        <Notice tone="warn" icon="hourglass-outline" title={banner} body="Your manager will approve or reject it. Until then the published listing stays as it was." />
      ) : null}

      <Surface className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <T variant="bodyBold">Progress</T>
          <CollectionStatusBadge status={detail.status} kind="contribution" method={detail.method} />
        </div>
        {notReceived ? (
          <Notice tone="danger" icon="close-circle" title="Marked not received at the collection point" body={detail.receipt?.note || null} />
        ) : (
          <StepTrack
            current={stage}
            steps={[
              { label: "Listed", detail: when(detail.submittedAt, detail.submittedBy?.name) },
              {
                label: internal ? "Collected from your outlet" : "Dropped off at the collection point",
                detail: when(detail.handover?.at, detail.handover?.by?.name),
              },
              { label: `Received at ${detail.pointName}`, detail: received ? when(detail.receipt?.at, detail.receipt?.by?.name) : null },
              { label: "Collected by a charity", detail: detail.status === "COMPLETED" ? `${formatKg(acceptedKg)} kg accepted` : null },
            ]}
          />
        )}
        {received && detail.receipt?.note ? (
          <T variant="meta" color={palette.stone}>
            Collection point note: {detail.receipt.note}
          </T>
        ) : null}
      </Surface>

      {canHandoverContribution(detail.status) ? (
        <Surface tone="tint" className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <IconBubble name={internal ? "walk-outline" : "archive-outline"} color="#fff" background={palette.kale} />
            <T variant="subheading" className="min-w-0 flex-1">
              {internal ? "Have your food ready" : "Drop off your food"}
            </T>
          </div>
          <T variant="bodySmall" color={palette.midgray}>
            {handoverInstruction({
              method: detail.method,
              point: { name: detail.pointName },
              handoverStartAt: detail.times.handoverStartAt,
              handoverEndAt: detail.times.handoverEndAt,
              timezone: detail.timezone,
            })}
          </T>
          <HandoverButton contributionId={detail.id} method={detail.method} timezone={detail.timezone} size="default" onDone={() => void load()} />
        </Surface>
      ) : null}

      <div className="flex flex-col gap-3">
        <SectionTitle
          title="Your food"
          action={
            canEditContribution(detail.status, detail.collectionStatus) && !editing
              ? { label: published ? "Request a change" : "Edit", onPress: () => setEditing(true) }
              : null
          }
        />
        {!editing ? (
          <Surface className="flex flex-col gap-2.5">
            {detail.items.map((item: ContributionItem, index) => (
              <div key={item.foodItemId}>
                {index > 0 ? <Divider className="mb-2.5" /> : null}
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <T variant="bodyBold">{item.name}</T>
                    {item.quantityDescription ? (
                      <T variant="meta" color={palette.stone}>
                        {item.quantityDescription}
                      </T>
                    ) : null}
                  </div>
                  <T variant="bodyBold" as="span">
                    {formatKg(item.submittedQtyKg)} kg
                  </T>
                </div>
                {item.verifiedQtyKg != null || item.acceptedQtyKg != null ? (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {item.verifiedQtyKg != null ? <Pill label={`Verified ${formatKg(item.verifiedQtyKg)} kg`} color={palette.primary} background={palette.creme3} /> : null}
                    {item.acceptedQtyKg != null ? <Pill label={`Accepted ${formatKg(item.acceptedQtyKg)} kg`} color={palette.kale} background={cc.tint} /> : null}
                    {item.rejectedQtyKg ? <Pill label={`Not accepted ${formatKg(item.rejectedQtyKg)} kg`} color={cc.warnText} background={cc.warnBg} /> : null}
                    {item.unavailableQtyKg ? <Pill label={`Not available ${formatKg(item.unavailableQtyKg)} kg`} color={palette.stone} background={cc.muted} /> : null}
                  </div>
                ) : null}
              </div>
            ))}
            {detail.collectionNotes ? (
              <>
                <Divider />
                <T variant="meta" color={palette.stone}>
                  Notes · {detail.collectionNotes}
                </T>
              </>
            ) : null}
          </Surface>
        ) : (
          <Surface className="flex flex-col gap-3">
            {published ? (
              <Notice tone="tint" title="This collection is already published" body="Your change goes to the manager for approval before it reaches the charity." />
            ) : null}
            {draft.map((item, index) => (
              <div key={`${item.foodItemId || "new"}-${index}`} className="flex flex-col gap-2.5 rounded-2xl p-3.5" style={{ backgroundColor: cc.muted }}>
                <div className="flex items-center justify-between">
                  <T variant="bodyBold">Item {index + 1}</T>
                  <button type="button" onClick={() => setDraft((rows) => rows.filter((_, i) => i !== index))} aria-label={`Remove item ${index + 1}`}>
                    <Icon name="trash-outline" size={18} color={palette.danger} />
                  </button>
                </div>
                <Field label="Food">
                  <input value={item.name} onChange={(event) => updateDraft(index, { name: event.target.value, category: item.category || event.target.value })} className={inputClass} />
                </Field>
                <div className="grid grid-cols-2 gap-2.5">
                  <Field label="Weight (kg)">
                    <input type="number" inputMode="decimal" min={0} step={0.1} value={item.qty} onChange={(event) => updateDraft(index, { qty: event.target.value })} className={inputClass} />
                  </Field>
                  <Field label="Quantity (optional)">
                    <input value={item.quantityDescription} onChange={(event) => updateDraft(index, { quantityDescription: event.target.value })} placeholder="e.g. 3 trays" className={inputClass} />
                  </Field>
                </div>
              </div>
            ))}
            <Button
              label="Add item"
              icon="add"
              variant="secondary"
              size="compact"
              onPress={() => setDraft((rows) => [...rows, { name: "", category: "", qty: "", quantityDescription: "" }])}
            />
            <textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Notes for the collection point (optional)"
              className={`${inputClass} min-h-20`}
            />
            <div className="flex gap-2">
              <Button label="Cancel" variant="secondary" className="flex-1" onPress={() => setEditing(false)} />
              <Button label={published ? "Send for approval" : "Save"} className="flex-1" loading={saving} onPress={() => void save()} />
            </div>
          </Surface>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <SectionTitle title="Collection details" />
        <CollectionTimesCard method={detail.method} timezone={detail.timezone} times={detail.times} status={detail.collectionStatus} />
        <Surface className="flex flex-col gap-2.5">
          <InfoRow icon="location-outline" label="Collection point" value={detail.pointName} sub={[detail.pointAddress, detail.directions].filter(Boolean).join(" · ")} />
          {detail.suitabilityNotes ? (
            <>
              <Divider />
              <InfoRow icon="shield-checkmark-outline" label="Food suitability" value={detail.suitabilityNotes} />
            </>
          ) : null}
          {detail.instructions ? (
            <>
              <Divider />
              <InfoRow icon="document-text-outline" label="Instructions" value={detail.instructions} />
            </>
          ) : null}
        </Surface>
      </div>

      {detail.canReceive || detail.canManage ? (
        <>
          <SectionTitle title="Manager tools" />
          <div className="flex gap-2">
            {detail.canReceive ? (
              <Button label="Record receipt" icon="clipboard-outline" size="compact" className="flex-1" onPress={() => setReceiptOpen(true)} />
            ) : null}
            {detail.canManage ? (
              <Button
                label="Exclude"
                variant="secondary"
                size="compact"
                className="flex-1"
                onPress={() =>
                  showConfirmAlert({
                    title: "Exclude this site?",
                    message: "The site will not be included when this collection is published.",
                    confirmLabel: "Exclude",
                    destructive: true,
                    onConfirm: async () => {
                      try {
                        await consolidatedService.excludeContribution(detail.id, "Excluded by manager");
                        await load();
                      } catch (error) {
                        showErrorAlert(error, "Could not exclude");
                      }
                    },
                  })
                }
              />
            ) : null}
          </div>
        </>
      ) : null}

      {canWithdrawContribution(detail.status) && !published && !editing ? (
        <Button
          label="Withdraw from this collection"
          variant="ghost"
          icon="remove-circle-outline"
          onPress={() =>
            showConfirmAlert({
              title: "Withdraw this food?",
              message: "It will be removed from this collection. You can list it again while the collection is open.",
              confirmLabel: "Withdraw",
              destructive: true,
              onConfirm: async () => {
                try {
                  await consolidatedService.withdrawContribution(detail.id);
                  showSuccessAlert("Withdrawn.", "Updated");
                  router.back();
                } catch (error) {
                  showErrorAlert(error, "Could not withdraw");
                }
              },
            })
          }
        />
      ) : null}

      <ReceiptSheet
        contribution={receiptOpen ? detail : null}
        onClose={() => setReceiptOpen(false)}
        onSubmit={async (payload) => {
          try {
            await consolidatedService.recordReceipt(detail.id, payload);
            setReceiptOpen(false);
            await load();
          } catch (error) {
            showErrorAlert(error, "Could not record receipt");
          }
        }}
      />
    </Page>
  );
}
