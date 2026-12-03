"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useBusinessSession } from "@/lib/businessAuth";
import { consolidatedService } from "@/lib/consolidated/service";
import type { CollectionPoint, ConsolidatedGroup, HandoverMethod, Recurrence, ScheduleTimes } from "@/lib/consolidated/types";
import { formatDateKey, formatHHmmInZone, timeFieldLabel, todayKey, validateTimes } from "@/lib/consolidated/utils";
import { showConfirmAlert, showErrorAlert, showSuccessAlert } from "@/lib/ui/alerts";
import { palette } from "@/lib/ui/palette";
import { Icon } from "@/components/consolidated/Icon";
import { RecurrencePicker, SiteMultiSelect } from "@/components/consolidated/forms";
import { MethodSelector } from "@/components/consolidated/parts";
import { WhiteSelect } from "@/components/consolidated/PlacesSearchInput";
import {
  ActionButton as Button,
  Field,
  HeroHeader,
  IconBubble,
  Notice,
  Page,
  SectionTitle,
  Surface,
  T,
  cc,
  inputClass,
} from "@/components/consolidated/ui";
import { bizPath } from "@/lib/businessPaths";

const DEFAULT_TIMES: ScheduleTimes = {
  submissionsClose: "13:30",
  handoverStart: "13:40",
  handoverEnd: "14:00",
  pickupStart: "14:15",
  pickupEnd: "15:15",
};

type Mode = "create" | "editSeries" | "editOccurrence";

export default function ScheduleCollectionPage() {
  return (
    <Suspense>
      <ScheduleInner />
    </Suspense>
  );
}

function positive(value: string | null) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function ScheduleInner() {
  const router = useRouter();
  const params = useSearchParams();
  const rawMode = params.get("mode");
  const mode: Mode = rawMode === "editSeries" || rawMode === "editOccurrence" ? rawMode : "create";
  const routeGroupId = positive(params.get("groupId"));
  const scheduleId = positive(params.get("scheduleId"));
  const collectionId = positive(params.get("collectionId"));
  const user = useBusinessSession();
  const [submitting, setSubmitting] = useState(false);
  const lock = useRef(false);

  const [loading, setLoading] = useState(true);
  const [groups, setGroups] = useState<ConsolidatedGroup[]>([]);
  const [groupId, setGroupId] = useState<number | null>(routeGroupId);
  const [pointId, setPointId] = useState<number | null>(null);
  const [siteIds, setSiteIds] = useState<number[]>([]);
  const [method, setMethod] = useState<HandoverMethod>("SITE_DROP_OFF");
  const [recurrence, setRecurrence] = useState<Recurrence>("ONE_OFF");
  const [startDate, setStartDate] = useState(todayKey());
  const [endDate, setEndDate] = useState("");
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([5]);
  const [customDates, setCustomDates] = useState<string[]>([]);
  const [opensDaysBefore, setOpensDaysBefore] = useState(0);
  const [times, setTimes] = useState<ScheduleTimes>(DEFAULT_TIMES);
  const [contactName, setContactName] = useState([user?.firstName, user?.lastName].filter(Boolean).join(" "));
  const [contactPhone, setContactPhone] = useState(String(user?.phoneNumber || user?.profile?.user?.phoneNumber || ""));
  const [instructions, setInstructions] = useState("");
  const [suitability, setSuitability] = useState("");
  const [timeError, setTimeError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const list = await consolidatedService.listGroups(false);
        if (cancelled) return;
        setGroups(list);
        const initial = routeGroupId || list[0]?.id || null;
        if (!groupId && initial) setGroupId(initial);
        if (mode === "editSeries" && scheduleId) {
          const schedule = await consolidatedService.getSchedule(scheduleId);
          if (cancelled) return;
          setGroupId(schedule.groupId);
          setPointId(schedule.collectionPointId);
          setMethod(schedule.method);
          setRecurrence(schedule.recurrence);
          setStartDate(schedule.startDate);
          setEndDate(schedule.endDate || "");
          setDaysOfWeek(schedule.daysOfWeek?.length ? schedule.daysOfWeek : [5]);
          setCustomDates(schedule.customDates || []);
          setOpensDaysBefore(schedule.opensDaysBefore || 0);
          setTimes(schedule.times);
          setContactName((current) => schedule.contactName || current);
          setContactPhone((current) => schedule.contactPhone || current);
          setInstructions(schedule.instructions || "");
          setSuitability(schedule.suitabilityNotes || "");
          setSiteIds(schedule.participatingSiteIds || []);
        }
        if (mode === "editOccurrence" && collectionId) {
          const collection = await consolidatedService.getCollection(collectionId);
          if (cancelled) return;
          setGroupId(collection.group.id);
          setPointId(collection.point.id);
          setMethod(collection.method);
          setStatus(collection.status);
          setStartDate(collection.scheduledDate || formatDateKey(collection.times.pickupStartAt, collection.timezone));
          setContactName(collection.contact?.name || "");
          setContactPhone(collection.contact?.phone || "");
          setInstructions(collection.instructions || "");
          setSuitability(collection.suitabilityNotes || "");
          setSiteIds(collection.participatingSiteIds || []);
          setTimes({
            submissionsClose: formatHHmmInZone(collection.times.submissionsCloseAt, collection.timezone) || DEFAULT_TIMES.submissionsClose,
            handoverStart: formatHHmmInZone(collection.times.handoverStartAt, collection.timezone) || DEFAULT_TIMES.handoverStart,
            handoverEnd: formatHHmmInZone(collection.times.handoverEndAt, collection.timezone) || DEFAULT_TIMES.handoverEnd,
            pickupStart: formatHHmmInZone(collection.times.pickupStartAt, collection.timezone) || DEFAULT_TIMES.pickupStart,
            pickupEnd: formatHHmmInZone(collection.times.pickupEndAt, collection.timezone) || DEFAULT_TIMES.pickupEnd,
          });
        }
      } catch (error) {
        showErrorAlert(error, "Could not load schedule");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
    // Prefill once from the URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The group list carries only counts; points and sites come from the group's detail.
  const [groupDetail, setGroupDetail] = useState<ConsolidatedGroup | null>(null);
  useEffect(() => {
    if (!groupId) return undefined;
    let cancelled = false;
    consolidatedService
      .getGroup(groupId)
      .then((detail) => {
        if (!cancelled) setGroupDetail(detail);
      })
      .catch((error) => {
        if (!cancelled) showErrorAlert(error, "Could not load this group");
      });
    return () => {
      cancelled = true;
    };
  }, [groupId]);

  const group = groupDetail && groupDetail.id === groupId ? groupDetail : null;

  // A new collection's contact comes from the host site's details; only fills what the manager hasn't typed.
  const contactTouched = useRef(false);
  useEffect(() => {
    if (mode !== "create" || contactTouched.current || !group) return;
    const host = group.hostSite;
    if (host.contactName?.trim()) setContactName(host.contactName.trim());
    if (host.contactMobile?.trim()) setContactPhone(host.contactMobile.trim());
  }, [group, mode]);
  const points = useMemo(() => (group?.points || []).filter((point) => point.isActive !== false), [group]);
  // Invited sites take part only once they accept.
  const sites = useMemo(
    () => (group?.sites || []).filter((site) => !site.removedAt && (site.invitationStatus ?? "ACCEPTED") === "ACCEPTED"),
    [group],
  );
  const awaitingSites = useMemo(() => (group?.sites || []).filter((site) => !site.removedAt && site.invitationStatus === "PENDING"), [group]);

  useEffect(() => {
    if (!group) return;
    if (!pointId || !points.some((point) => point.id === pointId)) {
      const first = points[0]?.id ?? null;
      if (first !== pointId) setPointId(first);
    }
    // Default to every accepted site, once — never replace an explicit choice.
    if (sites.length) setSiteIds((current) => (current.length ? current : sites.map((site) => site.id)));
  }, [group, pointId, points, sites]);

  const payloadBase = useMemo(
    () => ({
      groupId: groupId || 0,
      collectionPointId: pointId || 0,
      method,
      recurrence,
      startDate,
      endDate: endDate || undefined,
      daysOfWeek: recurrence === "WEEKLY" || recurrence === "SELECTED_WEEKDAYS" ? daysOfWeek : undefined,
      customDates: recurrence === "CUSTOM_DATES" ? customDates : undefined,
      opensDaysBefore,
      times,
      contactName: contactName.trim(),
      contactPhone: contactPhone.trim(),
      instructions: instructions.trim() || undefined,
      suitabilityNotes: suitability.trim(),
      participatingSiteIds: siteIds,
    }),
    [contactName, contactPhone, customDates, daysOfWeek, endDate, groupId, instructions, method, opensDaysBefore, pointId, recurrence, siteIds, startDate, suitability, times],
  );

  const submit = () => {
    const orderError = validateTimes(times);
    setTimeError(orderError);
    if (orderError) return;
    if (!groupId || !pointId) {
      showErrorAlert("Choose a group and collection point.", "Missing details");
      return;
    }
    if (!suitability.trim()) {
      showErrorAlert("Add food suitability requirements.", "Missing details");
      return;
    }
    if (!contactName.trim() || !contactPhone.trim()) {
      showErrorAlert("Add a contact name and phone.", "Missing details");
      return;
    }
    if ((recurrence === "WEEKLY" || recurrence === "SELECTED_WEEKDAYS") && !daysOfWeek.length) {
      showErrorAlert("Choose at least one weekday.", "Missing details");
      return;
    }
    if (recurrence === "CUSTOM_DATES" && !customDates.length) {
      showErrorAlert("Add at least one date.", "Missing details");
      return;
    }

    const send = async () => {
      if (lock.current) return;
      lock.current = true;
      setSubmitting(true);
      try {
        if (mode === "editSeries" && scheduleId) {
          await consolidatedService.updateSchedule(scheduleId, payloadBase);
          showSuccessAlert("Future collections were updated.", "Collection scheduled");
          router.back();
          return;
        }
        if (mode === "editOccurrence" && collectionId) {
          await consolidatedService.updateCollection(collectionId, {
            collectionPointId: pointId,
            times,
            contactName: contactName.trim(),
            contactPhone: contactPhone.trim(),
            instructions: instructions.trim() || undefined,
            suitabilityNotes: suitability.trim(),
          });
          showSuccessAlert("This collection was updated.", "Saved");
          router.push(bizPath(`/business/collections/${collectionId}`));
          return;
        }
        const created = await consolidatedService.createSchedule(payloadBase);
        showSuccessAlert(
          created.collectionsCreated === 1
            ? "One collection was created. Participating sites can now list food."
            : `${created.collectionsCreated} collections were created for the next two weeks.`,
          "Collection scheduled",
        );
        // Open the soonest occurrence's dashboard (open today, else the next scheduled one).
        const soonest = await consolidatedService
          .listCollections({ tab: "active", groupId: groupId || undefined, limit: 1 })
          .then((page) => page.items[0] ?? null)
          .then(
            async (row) =>
              row ??
              (await consolidatedService
                .listCollections({ tab: "upcoming", groupId: groupId || undefined, limit: 1 })
                .then((page) => page.items[0] ?? null)),
          )
          .catch(() => null);
        if (soonest) router.replace(bizPath(`/business/collections/${soonest.id}`));
        else router.push(bizPath(`/business/collections/list?tab=upcoming&groupId=${groupId}`));
      } catch (error) {
        showErrorAlert(error, "Could not save collection");
      } finally {
        lock.current = false;
        setSubmitting(false);
      }
    };

    if (mode === "editSeries") {
      showConfirmAlert({
        title: "Update this series?",
        message: "Changes apply to future collections that haven't closed yet.",
        confirmLabel: "Update series",
        onConfirm: send,
      });
      return;
    }
    if (mode === "editOccurrence" && status === "CLAIMED") {
      showConfirmAlert({
        title: "Charity will be asked to confirm",
        message: "The charity will be notified and asked to confirm.",
        confirmLabel: "Save change",
        onConfirm: send,
      });
      return;
    }
    void send();
  };

  const setTime = (field: keyof ScheduleTimes, value: string) => {
    if (!value) return;
    setTimes((prev) => ({ ...prev, [field]: value }));
    setTimeError(null);
  };

  const internal = method === "INTERNAL_COLLECTION";
  const selectedGroup = group ?? groups.find((item) => item.id === groupId);

  return (
    <Page width="narrow">
      <HeroHeader
        title={mode === "create" ? "Schedule collection" : mode === "editSeries" ? "Edit series" : "Edit this collection"}
        subtitle={mode === "editSeries" ? "Changes apply to future collections that have not closed" : "Where, how and when the food comes together"}
      />
      {loading ? (
        <Loader2 className="mx-auto my-6 h-6 w-6 animate-spin" color={palette.kale} />
      ) : (
        <>
          <Section title="Collection group" caption="Which sites, and where their food comes together.">
            {mode === "create" && groups.length > 1 ? (
              <WhiteSelect
                placeholder="Choose a collection group"
                value={groupId}
                options={groups.map((item) => ({ value: item.id, label: item.name }))}
                onChange={(id) => {
                  setGroupId(id);
                  setPointId(null);
                  setSiteIds([]);
                }}
              />
            ) : selectedGroup ? (
              <div className="flex items-center gap-3">
                <IconBubble name="git-merge-outline" size={36} />
                <T variant="bodyBold" className="min-w-0 flex-1">
                  {selectedGroup.name}
                </T>
              </div>
            ) : (
              <Notice tone="muted" title="No collection group yet" body="Create a collection group before scheduling a collection." />
            )}
            <WhiteSelect
              placeholder="Collection point"
              value={pointId}
              options={points.map((point: CollectionPoint) => ({ value: point.id, label: `${point.name} — ${point.address}` }))}
              onChange={setPointId}
              emptyText="This group has no collection point"
            />
          </Section>

          {mode !== "editOccurrence" ? (
            <Section title="How will food reach the collection point?">
              <MethodSelector value={method} onChange={setMethod} />
            </Section>
          ) : null}

          {mode !== "editOccurrence" ? (
            <Section title="One-off or recurring" caption="Each date becomes its own collection with its own deadlines, records and declarations.">
              <RecurrencePicker
                recurrence={recurrence}
                onRecurrence={setRecurrence}
                startDate={startDate}
                endDate={endDate}
                onStartDate={setStartDate}
                onEndDate={setEndDate}
                daysOfWeek={daysOfWeek}
                onDays={setDaysOfWeek}
                customDates={customDates}
                onCustomDates={setCustomDates}
              />
            </Section>
          ) : null}

          <Section
            title={internal ? "Food-ready deadline & collection window" : "Drop-off window & deadline"}
            caption="Times are in the venue's local time. Click a time to change it."
          >
            <TimeTile icon="create-outline" label={timeFieldLabel("submissionsClose", method)} value={times.submissionsClose} onChange={(v) => setTime("submissionsClose", v)} />
            <div className="grid grid-cols-2 gap-2.5">
              <TimeTile
                icon={internal ? "restaurant-outline" : "log-in-outline"}
                label={timeFieldLabel("handoverStart", method)}
                value={times.handoverStart}
                onChange={(v) => setTime("handoverStart", v)}
              />
              <TimeTile
                icon={internal ? "walk-outline" : "flag-outline"}
                label={timeFieldLabel("handoverEnd", method)}
                value={times.handoverEnd}
                onChange={(v) => setTime("handoverEnd", v)}
              />
            </div>
            <T variant="bodyBold" className="mt-1">
              Charity pickup window
            </T>
            <div className="grid grid-cols-2 gap-2.5">
              <TimeTile icon="car-outline" label="From" value={times.pickupStart} onChange={(v) => setTime("pickupStart", v)} />
              <TimeTile icon="car-outline" label="Until" value={times.pickupEnd} onChange={(v) => setTime("pickupEnd", v)} />
            </div>
            {timeError ? (
              <Notice tone="danger" title={timeError} />
            ) : (
              <div className="flex items-start gap-2 rounded-xl p-3" style={{ backgroundColor: cc.tint }}>
                <Icon name="time-outline" size={14} color={palette.kale} />
                <T variant="meta" color={palette.midgray} className="min-w-0 flex-1">
                  {`List by ${to12(times.submissionsClose)} · ${internal ? "ready" : "drop off"} ${to12(times.handoverStart)}–${to12(times.handoverEnd)} · charity ${to12(times.pickupStart)}–${to12(times.pickupEnd)}`}
                </T>
              </div>
            )}
          </Section>

          <Section title="Participating sites" caption="Only sites that have accepted the group can take part.">
            <SiteMultiSelect
              options={sites.map((site) => ({ id: site.id, name: site.name }))}
              selected={siteIds}
              onChange={setSiteIds}
              emptyText="No site has accepted this group yet"
            />
            {awaitingSites.length ? (
              <div className="flex items-start gap-2 rounded-xl p-3" style={{ backgroundColor: cc.warnBg }}>
                <Icon name="mail-unread-outline" size={16} color={cc.warnText} />
                <T variant="meta" color={palette.midgray} className="min-w-0 flex-1">
                  Waiting to accept: {awaitingSites.map((site) => site.name).join(", ")}. They join upcoming collections automatically once they accept.
                </T>
              </div>
            ) : null}
          </Section>

          <Section title="Suitability & contact" caption="Shown to every site when they list food.">
            <Field label="Food suitability requirements">
              <textarea
                value={suitability}
                onChange={(event) => setSuitability(event.target.value)}
                placeholder="e.g. Chilled food below 5°C; sealed and labelled"
                className={`${inputClass} min-h-20`}
              />
            </Field>
            <Field label="Instructions (optional)">
              <textarea
                value={instructions}
                onChange={(event) => setInstructions(event.target.value)}
                placeholder="e.g. Use the rear gate"
                className={`${inputClass} min-h-20`}
              />
            </Field>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Field label="Contact name">
                <input
                  value={contactName}
                  onChange={(event) => {
                    contactTouched.current = true;
                    setContactName(event.target.value);
                  }}
                  className={inputClass}
                />
              </Field>
              <Field label="Contact phone">
                <input
                  type="tel"
                  value={contactPhone}
                  onChange={(event) => {
                    contactTouched.current = true;
                    setContactPhone(event.target.value);
                  }}
                  className={inputClass}
                />
              </Field>
            </div>
          </Section>

          <div className="flex justify-end border-t pt-4" style={{ borderColor: cc.hairline }}>
            <Button label={mode === "create" ? "Save consolidated collection" : "Save changes"} icon="checkmark" onPress={submit} loading={submitting} className="w-full sm:w-auto" />
          </div>
        </>
      )}
    </Page>
  );
}

function to12(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h)) return hhmm;
  const suffix = h >= 12 ? "pm" : "am";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m || 0).padStart(2, "0")} ${suffix}`;
}

function Section({ title, caption, children }: { title: string; caption?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <SectionTitle title={title} caption={caption} />
      <Surface className="flex flex-col gap-3.5">{children}</Surface>
    </section>
  );
}

function TimeTile({ icon, label, value, onChange }: { icon: string; label: string; value: string; onChange: (value: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div
      className="relative flex cursor-pointer flex-col gap-1 rounded-2xl border bg-white p-3 transition hover:border-[#3A7E52]"
      style={{ borderColor: cc.hairline }}
      onClick={() => {
        try {
          ref.current?.showPicker();
        } catch {
          ref.current?.focus();
        }
      }}
    >
      <div className="flex items-start gap-1.5">
        <span className="mt-px shrink-0"><Icon name={icon} size={14} color={palette.kale} /></span>
        <T variant="meta" color={palette.stone} className="min-w-0 flex-1 leading-tight">
          {label}
        </T>
      </div>
      <T variant="subheading" className="tabular-nums">
        {to12(value)}
      </T>
      <input
        ref={ref}
        type="time"
        value={value}
        aria-label={label}
        onChange={(event) => onChange(event.target.value)}
        className="absolute inset-0 cursor-pointer opacity-0"
      />
    </div>
  );
}
