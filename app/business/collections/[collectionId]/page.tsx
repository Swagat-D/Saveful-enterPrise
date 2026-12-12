"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { consolidatedService } from "@/lib/consolidated/service";
import type { AuditEntry, ChangeRequest, CollectionDashboard, DashboardContribution } from "@/lib/consolidated/types";
import { formatDistanceKm, invitationPill, openedToAllSentence, withdrawnCharityName } from "@/lib/consolidated/preferred";
import { errorStatus } from "@/lib/s4bClient";
import {
  exceptionLabel,
  formatDateInZone,
  formatInTimezone,
  formatKg,
  formatTimeInZone,
  formatWindowInZone,
  methodLabel,
  pickupInLabel,
  toHHmm,
  zonedDateTimeToUtc,
} from "@/lib/consolidated/utils";
import { showConfirmAlert, showErrorAlert, showInfoAlert, showSuccessAlert } from "@/lib/ui/alerts";
import { palette } from "@/lib/ui/palette";
import { Icon } from "@/components/consolidated/Icon";
import { Modal } from "@/components/consolidated/Modal";
import { ReceiptSheet } from "@/components/consolidated/forms";
import { CollectionStatusBadge, CollectionTimesCard, ContributionRow } from "@/components/consolidated/parts";
import {
  ActionButton as Button,
  Divider,
  Columns,
  HeroHeader,
  Section,
  IconBubble,
  InfoRow,
  Notice,
  Page,
  Pill,
  ProgressBar,
  SectionTitle,
  Stat,
  StatGrid,
  Surface,
  T,
  cc,
  inputClass,
} from "@/components/consolidated/ui";
import { bizPath } from "@/lib/businessPaths";

const POLL_STATUSES = ["OPEN", "SUBMISSIONS_CLOSED", "PUBLISHED", "CLAIMED"];
/** Charities reply days ahead, while the collection is still SCHEDULED. */
const POLL_STAGES = ["WAITING", "ACCEPTED", "EXCLUSIVE"];

type MenuItem = { icon: string; label: string; danger?: boolean; onPress: () => void };

export default function CollectionDashboardPage() {
  const router = useRouter();
  const params = useParams<{ collectionId: string }>();
  const collectionId = Number(params.collectionId);
  const [data, setData] = useState<CollectionDashboard | null>(null);
  const [changes, setChanges] = useState<ChangeRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [menu, setMenu] = useState(false);
  const [receipt, setReceipt] = useState<DashboardContribution | null>(null);
  const [reason, setReason] = useState<{ title: string; onSubmit: (text: string) => Promise<void> } | null>(null);
  const [reasonText, setReasonText] = useState("");
  const [reasonBusy, setReasonBusy] = useState(false);
  const [audit, setAudit] = useState<AuditEntry[] | null>(null);
  const [reopen, setReopen] = useState(false);
  const [reopenTime, setReopenTime] = useState(() => toHHmm(new Date()));
  const statusRef = useRef<string | null>(null);
  const stageRef = useRef<string | null>(null);

  const load = useCallback(async () => {
    try {
      const dashboard = await consolidatedService.getCollection(collectionId);
      setData(dashboard);
      statusRef.current = dashboard.status;
      stageRef.current = dashboard.offer.stage;
      if (dashboard.permissions?.canManage) {
        const pending = await consolidatedService.listChangeRequests(collectionId).catch(() => [] as ChangeRequest[]);
        setChanges(pending.filter((row) => !row.status || row.status === "PENDING" || row.status === "PENDING_APPROVAL"));
      }
    } catch (error) {
      showErrorAlert(error, "Could not load collection");
    } finally {
      setLoading(false);
    }
  }, [collectionId]);

  useEffect(() => {
    void load();
    // Live while the collection is moving; paused while the tab is hidden.
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if ((statusRef.current && POLL_STATUSES.includes(statusRef.current)) || (stageRef.current && POLL_STAGES.includes(stageRef.current))) {
        void load();
      }
    }, 30000);
    return () => clearInterval(timer);
  }, [load]);

  const askReason = (title: string, onSubmit: (text: string) => Promise<void>) => {
    setReasonText("");
    setReason({ title, onSubmit });
  };

  if (loading || !data) {
    return (
      <Page>
        <HeroHeader title="Collection" backHref={bizPath("/business/collections/list")} />
        {loading ? <Loader2 className="mx-auto my-6 h-6 w-6 animate-spin" color={palette.kale} /> : null}
      </Page>
    );
  }

  const canManage = Boolean(data.permissions?.canManage);
  const canReceive = Boolean(data.permissions?.canReceive || canManage);
  const blockers = data.permissions?.publishBlockers || [];
  const internal = data.method === "INTERNAL_COLLECTION";
  // Decisions only while they can still change something.
  const closedForChanges = ["AWAITING_ITEM_CHECK", "COMPLETED", "CANCELLED", "EXPIRED"].includes(data.status);
  const late = closedForChanges ? [] : data.contributions.filter((row) => row.status === "LATE_PENDING_APPROVAL");
  const openChanges = closedForChanges ? [] : changes;
  const visibleRows = data.contributions.filter((row) => row.status !== "NO_CONTRIBUTION");
  const exceptionRows = data.contributions.flatMap((row) =>
    (row.exceptions || [])
      .filter((code) => code !== "LATE" || row.status !== "LATE_PENDING_APPROVAL")
      .map((code) => ({ id: row.id, site: row.site.name, label: exceptionText(code, data.method) })),
  );
  const participating = data.counts?.participating ?? 0;
  const listed = data.counts?.submitted ?? 0;
  // Sites that said "nothing this time" have responded too.
  const responded = data.counts?.responded ?? listed;
  const nothingSites = data.contributions.filter((row) => row.status === "NO_CONTRIBUTION" && row.submittedBy).map((row) => row.site.name);
  const receiptOpen = !["PUBLISHED", "CLAIMED", "AWAITING_ITEM_CHECK", "COMPLETED", "CANCELLED", "EXPIRED"].includes(data.status);

  const closeSubmissions = () => {
    const missing = data.sitesWithoutContribution?.length || 0;
    showConfirmAlert({
      title: "Close submissions now?",
      message: missing
        ? `${missing} site${missing === 1 ? " has" : "s have"} not listed food and will be recorded as no contribution.`
        : "Sites will not be able to add food after this.",
      confirmLabel: "Close submissions",
      onConfirm: async () => {
        try {
          await consolidatedService.closeSubmissions(data.id);
          showSuccessAlert("Submissions are closed. Record what arrives, then publish.", "Closed");
          await load();
        } catch (error) {
          showErrorAlert(error, "Could not close submissions");
        }
      },
    });
  };

  const menuItems: MenuItem[] = [
    {
      icon: "create-outline",
      label: "Edit this collection",
      onPress: () => router.push(bizPath(`/business/collections/schedule?mode=editOccurrence&collectionId=${data.id}&groupId=${data.group.id}`)),
    },
    ...(data.scheduleId
      ? [
          {
            icon: "repeat-outline",
            label: "Edit the whole series",
            onPress: () => router.push(bizPath(`/business/collections/schedule?mode=editSeries&scheduleId=${data.scheduleId}&groupId=${data.group.id}`)),
          },
        ]
      : []),
    ...(data.status === "SUBMISSIONS_CLOSED" ? [{ icon: "lock-open-outline", label: "Reopen submissions", onPress: () => setReopen(true) }] : []),
    {
      icon: "list-outline",
      label: "View audit trail",
      onPress: () => {
        void consolidatedService
          .getAudit(data.id)
          .then(setAudit)
          .catch((error) => showErrorAlert(error, "Could not load audit"));
      },
    },
    ...(!["COMPLETED", "CANCELLED", "EXPIRED"].includes(data.status)
      ? [
          {
            icon: "close-circle-outline",
            label: "Cancel collection",
            danger: true,
            onPress: () =>
              askReason("Cancel collection", async (text) => {
                await consolidatedService.cancelCollection(data.id, text);
                showSuccessAlert("Sites and any charity have been told. Listed food will not become direct listings.", "Cancelled");
                await load();
              }),
          },
        ]
      : []),
  ];

  return (
    <Page width="wide">
      <HeroHeader
        title={formatDateInZone(data.scheduledDate || data.times.pickupStartAt, data.timezone)}
        subtitle={`${data.group.name} · ${data.point.name}`}
        backHref={bizPath("/business/collections/list")}
        right={
          canManage ? (
            <button
              type="button"
              onClick={() => setMenu(true)}
              aria-label="Collection options"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border bg-white px-3.5 font-saveful-semibold text-sm transition hover:bg-black/[0.02]"
              style={{ borderColor: cc.hairline, color: palette.primary }}
            >
              <Icon name="ellipsis-horizontal" size={18} color={palette.primary} />
              Options
            </button>
          ) : null
        }
      />

      <Columns
        aside={
          <Section title="Logistics">
              <CollectionTimesCard method={data.method} timezone={data.timezone} times={data.times} status={data.status} />
              <Surface className="flex flex-col gap-2.5">
                <InfoRow
                  icon="location-outline"
                  label="Shared collection point"
                  value={data.point.name}
                  sub={[data.point.address, data.point.directions].filter(Boolean).join(" · ")}
                />
                {data.contact?.name ? (
                  <>
                    <Divider />
                    <InfoRow
                      icon="call-outline"
                      label="On-site contact"
                      value={
                        <div>
                          <T variant="bodyBold">{data.contact.name}</T>
                          {data.contact.phone ? (
                            <a href={`tel:${data.contact.phone}`} className="font-saveful text-sm underline-offset-2 hover:underline" style={{ color: palette.primary }}>
                              {data.contact.phone}
                            </a>
                          ) : null}
                        </div>
                      }
                    />
                  </>
                ) : null}
                {data.suitabilityNotes ? (
                  <>
                    <Divider />
                    <InfoRow icon="shield-checkmark-outline" label="Food suitability" value={data.suitabilityNotes} />
                  </>
                ) : null}
                {data.instructions ? (
                  <>
                    <Divider />
                    <InfoRow icon="document-text-outline" label="Instructions" value={data.instructions} />
                  </>
                ) : null}
              </Surface>
          </Section>
        }
      >
          <Surface className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CollectionStatusBadge status={data.status} />
              <Pill label={methodLabel(data.method)} color={palette.primary} background={palette.creme3} icon={internal ? "walk-outline" : "archive-outline"} />
            </div>
            {data.counts ? (
              <>
                <div className="flex items-center justify-between">
                  <T variant="bodyBold">Sites responded</T>
                  <T variant="bodyBold" color={palette.kale}>
                    {responded} of {participating}
                  </T>
                </div>
                <ProgressBar value={responded} total={participating} />
                {nothingSites.length ? (
                  <T variant="meta" color={palette.stone}>
                    {`Nothing to give this time: ${nothingSites.join(", ")}`}
                  </T>
                ) : null}
                <StatGrid>
                  <Stat label="Listed" value={formatKg(data.totals?.submittedKg)} unit="kg" icon="basket-outline" />
                  <Stat label="Verified at the point" value={formatKg(data.totals?.verifiedKg)} unit="kg" icon="shield-checkmark-outline" />
                  <Stat
                    label={internal ? "Collected from sites" : "Dropped off"}
                    value={String(data.counts.handedOver)}
                    unit={`of ${listed}`}
                    icon={internal ? "walk-outline" : "archive-outline"}
                    accent={palette.primary}
                  />
                  <Stat label="Received at point" value={String(data.counts.received)} unit={`of ${listed}`} icon="checkmark-done-outline" accent={palette.primary} />
                </StatGrid>
              </>
            ) : null}
          </Surface>

          {data.collectorMode === "PREFERRED_FIRST" ? (
            <CharityStep
              data={data}
              canManage={canManage}
              onUpdated={(next) => {
                setData(next);
                statusRef.current = next.status;
                stageRef.current = next.offer.stage;
              }}
              onRefresh={load}
            />
          ) : null}

          <NextStep
            data={data}
            canManage={canManage}
            blockers={blockers}
            onClose={closeSubmissions}
            reviewHref={bizPath(`/business/collections/${data.id}/publish`)}
            reportHref={bizPath(`/business/collections/report?groupId=${data.group.id}`)}
          />

          {(late.length || openChanges.length) && canManage ? (
            <div className="flex flex-col gap-3">
              <SectionTitle title="Needs your decision" />
              {late.map((row) => (
                <Notice
                  key={`late-${row.id}`}
                  icon="time-outline"
                  title={`${row.site.name} listed after the deadline`}
                  body={`${formatKg(row.items.reduce((sum, item) => sum + Number(item.submittedQtyKg || 0), 0))} kg — approve to include it in this collection.`}
                >
                  <div className="flex gap-2">
                    <Button
                      label="Approve"
                      size="compact"
                      icon="checkmark"
                      className="flex-1"
                      onPress={() => {
                        void consolidatedService
                          .approveLate(row.id)
                          .then(() => load())
                          .catch((error) => showErrorAlert(error, "Could not approve"));
                      }}
                    />
                    <Button
                      label="Reject"
                      size="compact"
                      variant="secondary"
                      className="flex-1"
                      onPress={() =>
                        askReason("Reject late listing", async (text) => {
                          await consolidatedService.rejectLate(row.id, text);
                          await load();
                        })
                      }
                    />
                  </div>
                </Notice>
              ))}
              {openChanges.map((change) => (
                <Notice key={`chg-${change.id}`} icon="git-compare-outline" title={`${change.siteName || "A site"} requested a change`} body={change.summary}>
                  <div className="flex gap-2">
                    <Button
                      label="Approve"
                      size="compact"
                      icon="checkmark"
                      className="flex-1"
                      onPress={() => {
                        void consolidatedService
                          .approveChangeRequest(change.id)
                          .then(() => load())
                          .catch((error) => showErrorAlert(error, "Could not approve"));
                      }}
                    />
                    <Button
                      label="Reject"
                      size="compact"
                      variant="secondary"
                      className="flex-1"
                      onPress={() =>
                        askReason("Reject change", async (text) => {
                          await consolidatedService.rejectChangeRequest(change.id, text);
                          await load();
                        })
                      }
                    />
                  </div>
                </Notice>
              ))}
            </div>
          ) : null}

          <SectionTitle
            title="Participating sites"
            caption={canReceive && receiptOpen ? "Click a site to see its food. Record what physically arrives at the point." : null}
          />
          {visibleRows.length === 0 ? (
            <Surface tone="muted">
              <T variant="bodySmall" color={palette.stone}>
                No site has listed food yet.
              </T>
            </Surface>
          ) : null}
          {visibleRows.map((row) => (
            <ContributionRow
              key={row.id}
              contribution={row}
              timezone={data.timezone}
              method={data.method}
              canReceive={canReceive && receiptOpen && !["COMPLETED", "CANCELLED", "EXCLUDED", "WITHDRAWN"].includes(row.status)}
              canManage={canManage && ["OPEN", "SUBMISSIONS_CLOSED"].includes(data.status)}
              onReceipt={() => setReceipt(row)}
              onExclude={() =>
                askReason(`Exclude ${row.site.name}`, async (text) => {
                  await consolidatedService.excludeContribution(row.id, text);
                  await load();
                })
              }
            />
          ))}

          {exceptionRows.length || data.sitesWithoutContribution?.length ? (
            <>
              <SectionTitle title="Exceptions and reminders" />
              <Surface tone="warn" className="flex flex-col gap-2.5">
                {exceptionRows.map((row) => (
                  <div key={`${row.id}-${row.label}`} className="flex items-start gap-2">
                    <Icon name="alert-circle" size={16} color={cc.warnText} />
                    <T variant="bodySmall" className="min-w-0 flex-1">
                      <span className="font-saveful-semibold">{row.site}</span> · {row.label}
                    </T>
                  </div>
                ))}
                {data.sitesWithoutContribution?.length ? (
                  <div className="flex items-start gap-2">
                    <Icon name="ellipse-outline" size={16} color={cc.warnText} />
                    <T variant="bodySmall" className="min-w-0 flex-1">
                      <span className="font-saveful-semibold">
                        {data.status === "OPEN" || data.status === "SCHEDULED" ? "Not listed yet" : "No contribution"}
                      </span>
                      {" · "}
                      {data.sitesWithoutContribution.map((site) => site.name).join(", ")}
                    </T>
                  </div>
                ) : null}
                {canManage && data.status === "OPEN" && data.sitesWithoutContribution?.length ? (
                  <Button
                    label="Send reminder"
                    size="compact"
                    variant="secondary"
                    icon="notifications-outline"
                    onPress={() => {
                      void consolidatedService
                        .remindSites(data.id)
                        .then(() => showSuccessAlert("Sites that have not listed food were reminded.", "Sent"))
                        .catch((error) => showErrorAlert(error, "Could not send reminder"));
                    }}
                  />
                ) : null}
              </Surface>
            </>
          ) : null}
      </Columns>

      <ReceiptSheet
        contribution={receipt}
        onClose={() => setReceipt(null)}
        onSubmit={async (payload) => {
          if (!receipt) return;
          try {
            await consolidatedService.recordReceipt(receipt.id, payload);
            setReceipt(null);
            showSuccessAlert("Receipt recorded.", "Saved");
            await load();
          } catch (error) {
            showErrorAlert(error, "Could not record receipt");
          }
        }}
      />

      <Modal visible={menu} onClose={() => setMenu(false)} title="Collection options">
        <div className="flex flex-col gap-1">
          {menuItems.map((item) => (
            <button
              key={item.label}
              type="button"
              className="flex items-center gap-3 rounded-2xl p-2.5 text-left hover:bg-black/[0.03]"
              onClick={() => {
                setMenu(false);
                item.onPress();
              }}
            >
              <IconBubble name={item.icon} size={36} color={item.danger ? palette.danger : palette.kale} background={item.danger ? cc.dangerBg : cc.tint} />
              <T variant="bodyBold" color={item.danger ? palette.danger : palette.black} className="min-w-0 flex-1">
                {item.label}
              </T>
              <Icon name="chevron-forward" size={16} color={palette.stone} />
            </button>
          ))}
        </div>
      </Modal>

      <Modal visible={reason != null} onClose={() => setReason(null)} title={reason?.title || "Reason"}>
        <div className="flex flex-col gap-3">
          <T variant="meta" color={palette.stone}>
            Saved in the audit trail and shared with the people affected.
          </T>
          <textarea value={reasonText} onChange={(event) => setReasonText(event.target.value)} placeholder="Add a reason" className={`${inputClass} min-h-24`} />
          <Button
            label="Confirm"
            disabled={!reasonText.trim()}
            loading={reasonBusy}
            onPress={() => {
              if (!reasonText.trim() || !reason) return;
              setReasonBusy(true);
              void reason
                .onSubmit(reasonText.trim())
                .then(() => setReason(null))
                .catch((error) => showErrorAlert(error, "Could not save"))
                .finally(() => setReasonBusy(false));
            }}
          />
        </div>
      </Modal>

      <Modal visible={audit != null} onClose={() => setAudit(null)} title="Audit trail">
        <div className="flex flex-col gap-3">
          {(audit || []).map((entry, index) => (
            <div key={`${entry.id || index}`} className="flex items-start gap-3">
              <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: palette.kale }} />
              <div className="min-w-0 flex-1">
                <T variant="bodySmall">{entry.action}</T>
                <T variant="meta" color={palette.stone}>
                  {[entry.actor, entry.at ? formatInTimezone(entry.at, data.timezone) : null].filter(Boolean).join(" · ")}
                </T>
              </div>
            </div>
          ))}
          {audit && audit.length === 0 ? (
            <T variant="bodySmall" color={palette.stone}>
              No audit entries yet.
            </T>
          ) : null}
        </div>
      </Modal>

      <Modal visible={reopen} onClose={() => setReopen(false)} title="Reopen submissions">
        <div className="flex flex-col gap-3">
          <T variant="bodySmall" color={palette.stone}>
            Sites can list food again until this time — no later than {formatTimeInZone(data.times.handoverEndAt, data.timezone)}.
          </T>
          <input type="time" value={reopenTime} onChange={(event) => setReopenTime(event.target.value)} className={inputClass} aria-label="Reopen until" />
          <Button
            label="Reopen"
            onPress={() => {
              void (async () => {
                try {
                  const key = (data.scheduledDate || data.times.handoverEndAt || "").slice(0, 10);
                  const until = zonedDateTimeToUtc(key, reopenTime, data.timezone);
                  if (data.times.handoverEndAt && new Date(until).getTime() > new Date(data.times.handoverEndAt).getTime()) {
                    showErrorAlert("Reopen time must be at or before handover ends.", "Too late");
                    return;
                  }
                  await consolidatedService.reopenSubmissions(data.id, until);
                  setReopen(false);
                  showSuccessAlert("Submissions reopened.", "Updated");
                  await load();
                } catch (error) {
                  showErrorAlert(error, "Could not reopen");
                }
              })();
            }}
          />
        </div>
      </Modal>
    </Page>
  );
}

/** One clear "what happens now" card, driven by the collection's status. */
function NextStep({
  data,
  canManage,
  blockers,
  onClose,
  reviewHref,
  reportHref,
}: {
  data: CollectionDashboard;
  canManage: boolean;
  blockers: string[];
  onClose: () => void;
  reviewHref: string;
  reportHref: string;
}) {
  const tz = data.timezone;
  switch (data.status) {
    case "SCHEDULED":
      return <StepCard icon="calendar-outline" title="Scheduled" body={`Sites can start listing food from ${formatInTimezone(data.times.opensAt, tz)}.`} />;
    case "OPEN":
      return (
        <StepCard
          icon="restaurant-outline"
          title="Sites are listing food"
          body={`Listing closes at ${formatTimeInZone(data.times.submissionsCloseAt, tz)}. Then record what arrives and publish.`}
        >
          {canManage ? <Button label="Close submissions now" variant="secondary" icon="lock-closed-outline" onPress={onClose} className="sm:self-start" /> : null}
        </StepCard>
      );
    case "SUBMISSIONS_CLOSED":
      return (
        <StepCard
          icon="clipboard-outline"
          title={canManage ? "Check the food, then publish" : "Record what arrived"}
          body={
            canManage
              ? "Record what arrived from each site. When nothing is blocking, review the food and publish one listing to charities."
              : "Confirm what physically arrived from each site below."
          }
        >
          {canManage ? (
            <>
              {blockers.length ? (
                <div className="flex flex-col gap-2 rounded-xl bg-white/80 p-3">
                  {blockers.map((message) => (
                    <div key={message} className="flex items-start gap-2">
                      <Icon name="close-circle" size={16} color={palette.danger} />
                      <T variant="bodySmall" color={palette.midgray} className="min-w-0 flex-1">
                        {message}
                      </T>
                    </div>
                  ))}
                </div>
              ) : null}
              <Button label="Review food & publish" icon="megaphone-outline" href={reviewHref} disabled={blockers.length > 0} className="sm:self-start" />
            </>
          ) : null}
        </StepCard>
      );
    case "PUBLISHED":
      // X1: published exclusive to the accepted charity; CharityStep says so.
      if (data.collectorMode === "PREFERRED_FIRST" && data.offer.stage === "EXCLUSIVE") return null;
      return (
        <StepCard
          icon="megaphone-outline"
          title="Published — waiting for a charity"
          body={`Charities nearby can now claim ${formatKg(data.totals?.verifiedKg)} kg. Pickup ${formatTimeInZone(data.times.pickupStartAt, tz)} – ${formatTimeInZone(data.times.pickupEndAt, tz)}.`}
        />
      );
    case "CLAIMED":
      return (
        <StepCard icon="heart-outline" title={`${data.claim?.charityName || "A charity"} will collect`}>
          <InfoRow
            icon="time-outline"
            label="Pickup window"
            value={`${formatTimeInZone(data.times.pickupStartAt, tz)} – ${formatTimeInZone(data.times.pickupEndAt, tz)}`}
            sub={pickupInLabel(data.times.pickupStartAt)}
          />
          {data.claim?.driverPickup?.status ? (
            <InfoRow
              icon="car-outline"
              label="Driver"
              value={data.claim.driverPickup.driverName || "Assigned"}
              sub={data.claim.driverPickup.status.charAt(0) + data.claim.driverPickup.status.slice(1).toLowerCase().replace(/_/g, " ")}
            />
          ) : (
            <InfoRow icon="walk-outline" label="Collection" value="The charity is collecting in person" />
          )}
          {data.collectorMode === "PREFERRED_FIRST" ? <ContactButtons phone={data.claim?.charityPhone} /> : null}
        </StepCard>
      );
    case "AWAITING_ITEM_CHECK":
      return (
        <StepCard
          icon="hourglass-outline"
          title="Collected — waiting for the charity's check"
          body="The charity is confirming what it accepted. Site impact is recorded once it does."
        />
      );
    case "COMPLETED":
      return (
        <StepCard icon="trophy-outline" title="Completed">
          <StatGrid>
            <Stat label="Accepted" value={formatKg(data.totals?.acceptedKg)} unit="kg" icon="checkmark-circle-outline" />
            <Stat label="Not accepted" value={formatKg(data.totals?.rejectedKg)} unit="kg" icon="close-circle-outline" accent={cc.warnText} />
            <Stat label="Not available" value={formatKg(data.totals?.unavailableKg)} unit="kg" icon="help-circle-outline" accent={palette.stone} />
          </StatGrid>
          <Surface href={reportHref} padded={false} className="flex items-center gap-2 rounded-xl px-3 py-3 shadow-none" style={{ borderColor: cc.tintBorder }}>
            <Icon name="bar-chart-outline" size={18} color={palette.primary} />
            <T variant="bodyBold" color={palette.primary} className="min-w-0 flex-1">
              View full report
            </T>
            <Icon name="chevron-forward" size={16} color={palette.primary} />
          </Surface>
        </StepCard>
      );
    case "CANCELLED":
      return <Notice tone="muted" icon="close-circle-outline" title="Cancelled" body={data.cancelReason || null} />;
    case "EXPIRED":
      return <Notice tone="muted" icon="time-outline" title="Expired" body="The pickup window ended without a charity collection." />;
    default:
      return null;
  }
}

/** Re-render on a timer, for "from pickup start" checks. */
function useNow(intervalMs = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

const PILL_TONE = {
  orange: { color: cc.warnText, background: cc.warnBg },
  grey: { color: palette.midgray, background: "#EFEDE7" },
  green: { color: palette.kale, background: cc.tintStrong },
} as const;

/** Call / Message the charity (X5). A button is hidden when there's no phone. */
function ContactButtons({ phone }: { phone?: string | null }) {
  if (!phone) return null;
  const linkClass =
    "inline-flex min-h-9 flex-1 items-center justify-center gap-2 rounded-lg border bg-white px-4 font-saveful-semibold text-sm shadow-sm transition hover:bg-[#F6F5F1] sm:flex-none";
  return (
    <div className="flex gap-2">
      <a href={`tel:${phone}`} className={linkClass} style={{ borderColor: "#D6D2C8", color: palette.primary }}>
        <Icon name="call-outline" size={18} color={palette.primary} />
        Call
      </a>
      <a href={`sms:${phone}`} className={linkClass} style={{ borderColor: "#D6D2C8", color: palette.primary }}>
        <Icon name="chatbubble-outline" size={18} color={palette.primary} />
        Message
      </a>
    </div>
  );
}

/**
 * Preferred charities on the dashboard (SPEC §7.4, screen S5). Release is host-only:
 * nothing releases an exclusive listing on a timer (X2).
 */
function CharityStep({
  data,
  canManage,
  onUpdated,
  onRefresh,
}: {
  data: CollectionDashboard;
  canManage: boolean;
  onUpdated: (next: CollectionDashboard) => void;
  onRefresh: () => Promise<void>;
}) {
  const [busy, setBusy] = useState<"offer" | "release" | null>(null);
  const lock = useRef(false);
  const now = useNow();
  const tz = data.timezone;
  const { offer } = data;
  const pickup = `Pickup ${formatWindowInZone(data.times.pickupStartAt, data.times.pickupEndAt, tz)}`;
  const listByTime = formatTimeInZone(offer.listByAt ?? data.times.reopenedUntil ?? data.times.submissionsCloseAt, tz);
  const charityName =
    data.acceptedCharity?.name || data.invitations.find((row) => row.status === "ACCEPTED")?.charity?.name || "Your charity";

  // Double-submit guarded; a 409 means someone (or the sweep) moved it on, so show the latest.
  const run = async (kind: "offer" | "release", action: () => Promise<CollectionDashboard>, failure: string) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(kind);
    try {
      onUpdated(await action());
    } catch (error) {
      if (errorStatus(error) === 409) {
        showInfoAlert("This collection has changed — showing the latest.");
        await onRefresh();
      } else {
        showErrorAlert(error, failure);
      }
    } finally {
      lock.current = false;
      setBusy(null);
    }
  };

  const offerNow = () =>
    showConfirmAlert({
      title: "Offer to everyone now",
      message: "Offer this collection to every nearby charity now? Your preferred charities' invitations will close.",
      confirmLabel: "Offer to everyone",
      onConfirm: () => run("offer", () => consolidatedService.offerToEveryone(data.id), "Could not offer to everyone"),
    });

  const release = () =>
    showConfirmAlert({
      title: "Release to everyone",
      message: `Release this collection to every nearby charity? ${charityName} may already be on the way. Check with them first.`,
      confirmLabel: "Release",
      destructive: true,
      onConfirm: () => run("release", () => consolidatedService.releaseToEveryone(data.id), "Could not release"),
    });

  const actionClass = "w-full sm:w-auto";
  switch (offer.stage) {
    case "WAITING": {
      // Closed rows (removed, ineligible) are no longer asked; the rest show their reply.
      const rows = data.invitations.filter((row) => row.status !== "CLOSED");
      return (
        <CharityCard icon="hourglass-outline" title="Waiting for a charity" sub={pickup} pill={{ label: "Waiting", tone: "orange" }}>
          {rows.length ? (
            <div className="flex flex-col divide-y overflow-hidden rounded-xl border" style={{ borderColor: cc.hairline }}>
              {rows.map((row) => {
                const pill = invitationPill(row.status);
                return (
                  <CharityRowView
                    key={row.id}
                    name={row.charity?.name || "Charity"}
                    meta={[row.charity?.suburb, formatDistanceKm(row.charity?.distanceKm)].filter(Boolean).join(" · ") || null}
                    right={pill ? <Pill label={pill.label} color={PILL_TONE[pill.tone].color} background={PILL_TONE[pill.tone].background} /> : null}
                  />
                );
              })}
            </div>
          ) : null}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2">
              <Icon name="time-outline" size={14} color={palette.kale} />
              <T variant="meta" color={palette.midgray} className="min-w-0 flex-1">
                At {listByTime} on the day, this opens to every nearby charity.
              </T>
            </div>
            {canManage ? (
              <Button
                label="Offer to everyone now"
                variant="secondary"
                size="compact"
                icon="megaphone-outline"
                onPress={offerNow}
                loading={busy === "offer"}
                disabled={busy != null}
                className={`${actionClass} shrink-0`}
              />
            ) : null}
          </div>
        </CharityCard>
      );
    }
    case "ACCEPTED":
      return (
        <CharityCard icon="heart-outline" title={`${charityName} will collect`} sub={pickup} pill={{ label: "Accepted", tone: "green" }}>
          <ContactButtons phone={data.acceptedCharity?.phone} />
        </CharityCard>
      );
    case "EXCLUSIVE": {
      const started = data.times.pickupStartAt ? Date.parse(data.times.pickupStartAt) <= now : false;
      return (
        <CharityCard
          icon="heart-outline"
          title={`${charityName} will collect`}
          sub={pickup}
          pill={started ? { label: "Not claimed yet", tone: "orange" } : { label: "Published to them", tone: "green" }}
        >
          <T variant="bodySmall" color={palette.midgray}>
            {`Published to ${charityName}. Only they can see it until you release it.`}
          </T>
          {started ? <Notice tone="warn" title={`${charityName} hasn't claimed yet. Call them, or release it to every nearby charity.`} /> : null}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <ContactButtons phone={data.acceptedCharity?.phone} />
            {canManage ? (
              <Button
                label="Release to everyone"
                variant="secondary"
                size="compact"
                icon="megaphone-outline"
                onPress={release}
                loading={busy === "release"}
                disabled={busy != null}
                className={actionClass}
              />
            ) : null}
          </div>
        </CharityCard>
      );
    }
    case "OPENED_TO_ALL":
      return (
        <Notice
          tone="tint"
          icon="megaphone-outline"
          title={openedToAllSentence(offer.openedToAllReason, { listByTime, charityName: withdrawnCharityName(data.invitations) })}
        />
      );
    default:
      return null;
  }
}

/** The preferred-charity card: white, so it reads apart from the green "what happens now" card. */
function CharityCard({
  icon,
  title,
  sub,
  pill,
  children,
}: {
  icon: string;
  title: string;
  sub: string;
  pill: { label: string; tone: keyof typeof PILL_TONE };
  children?: React.ReactNode;
}) {
  return (
    <Surface className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <IconBubble name={icon} />
        <div className="min-w-0 flex-1">
          <T variant="caption" color={palette.stone}>
            Preferred charities
          </T>
          <T variant="subheading" className="mt-0.5">
            {title}
          </T>
          <T variant="meta" color={palette.stone} className="mt-0.5">
            {sub}
          </T>
        </div>
        <Pill label={pill.label} color={PILL_TONE[pill.tone].color} background={PILL_TONE[pill.tone].background} dot />
      </div>
      {children}
    </Surface>
  );
}

function CharityRowView({ name, meta, right }: { name: string; meta: string | null; right?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 bg-white px-3.5 py-3" style={{ borderColor: cc.hairline }}>
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-saveful-bold text-sm"
        style={{ backgroundColor: cc.tint, color: palette.kale }}
        aria-hidden
      >
        {name.trim().charAt(0).toUpperCase()}
      </span>
      <div className="min-w-0 flex-1">
        <T variant="bodySmall" className="truncate font-saveful-semibold">
          {name}
        </T>
        {meta ? (
          <T variant="meta" color={palette.stone} className="truncate">
            {meta}
          </T>
        ) : null}
      </div>
      {right}
    </div>
  );
}

function StepCard({ icon, title, body, children }: { icon: string; title: string; body?: string; children?: React.ReactNode }) {
  return (
    <Surface tone="tint" className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <IconBubble name={icon} color="#fff" background={palette.kale} />
        <T variant="subheading" className="min-w-0 flex-1">
          {title}
        </T>
      </div>
      {body ? (
        <T variant="bodySmall" color={palette.midgray}>
          {body}
        </T>
      ) : null}
      {children}
    </Surface>
  );
}

function exceptionText(code: string, method: CollectionDashboard["method"]): string {
  switch (code.toUpperCase()) {
    case "OVERDUE":
      return method === "INTERNAL_COLLECTION" ? "Not collected by the deadline" : "Not dropped off by the deadline";
    case "LATE_HANDOVER":
      return method === "INTERNAL_COLLECTION" ? "Collected after the deadline" : "Dropped off after the deadline";
    case "NOT_RECEIVED":
      return "Not received at the collection point";
    case "LATE":
      return "Listed after the deadline";
    case "CHANGE_REQUESTED":
      return "Change requested";
    default:
      return exceptionLabel(code);
  }
}
