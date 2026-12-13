"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useBusinessSession } from "@/lib/businessAuth";
import { consolidatedService, preferredError } from "@/lib/consolidated/service";
import type {
  CharityRef,
  CollectionOffer,
  CollectionPoint,
  CollectorMode,
  ConsolidatedGroup,
  HandoverMethod,
  Recurrence,
  ScheduleTimes,
} from "@/lib/consolidated/types";
import { PREFERRED_LATE_SAVE_MINUTES, preferredErrorMessage, removedNotice } from "@/lib/consolidated/preferred";
import { formatDateInZone, formatDateKey, formatHHmmInZone, timeFieldLabel, todayKey, validateTimes, zonedDateTimeToUtc } from "@/lib/consolidated/utils";
import { errorStatus } from "@/lib/s4bClient";
import { showConfirmAlert, showErrorAlert, showInfoAlert, showSuccessAlert } from "@/lib/ui/alerts";
import { palette } from "@/lib/ui/palette";
import { Icon } from "@/components/consolidated/Icon";
import { RecurrencePicker, SiteMultiSelect } from "@/components/consolidated/forms";
import { CharityPicker } from "@/components/consolidated/CharityPicker";
import { MethodSelector } from "@/components/consolidated/parts";
import { WhoShouldCollect } from "@/components/consolidated/WhoShouldCollect";
import { WhiteSelect } from "@/components/consolidated/PlacesSearchInput";
import {
  ActionButton as Button,
  Columns,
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

  // ─── Preferred charities (SPEC §7.1) ───────────────────────────────────────
  const [collectorMode, setCollectorMode] = useState<CollectorMode>("ANY_NEARBY");
  const [charities, setCharities] = useState<CharityRef[]>([]);
  const [remember, setRemember] = useState(true);
  const [compact, setCompact] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  /** null = not checked yet (or the check failed): Preferred stays available. */
  const [eligibleCount, setEligibleCount] = useState<number | null>(null);
  /** false on an older backend without the feature, or without BR13 permission: the section is hidden. */
  const [preferredAvailable, setPreferredAvailable] = useState(true);
  const [charityNotices, setCharityNotices] = useState<string[]>([]);
  const [charityError, setCharityError] = useState<string | null>(null);
  /** Occurrence edit: what the collection had when the form opened. */
  const [offer, setOffer] = useState<CollectionOffer | null>(null);
  const [acceptedName, setAcceptedName] = useState<string | null>(null);
  const initialOccurrence = useRef<{ mode: CollectorMode; siteIds: string; pointId: number | null; pickupStart: string; pickupEnd: string } | null>(null);
  const charitiesRef = useRef<CharityRef[]>([]);
  useEffect(() => {
    charitiesRef.current = charities;
  }, [charities]);
  const seededGroup = useRef<number | null>(null);
  const checkedPoint = useRef<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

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
          setCollectorMode(schedule.collectorMode);
          setCharities(schedule.preferredCharities);
          // The series' own list, not the group's remembered one.
          seededGroup.current = schedule.groupId;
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
          // The current round's charities that are still in play (not closed), by rank.
          const current = collection.invitations
            .filter((row) => row.status !== "CLOSED" && row.charity)
            .map((row) => row.charity as CharityRef);
          setCollectorMode(collection.collectorMode);
          setCharities(current);
          setOffer(collection.offer);
          setAcceptedName(collection.acceptedCharity?.name ?? collection.invitations.find((row) => row.status === "ACCEPTED")?.charity?.name ?? null);
          seededGroup.current = collection.group.id;
          initialOccurrence.current = {
            mode: collection.collectorMode,
            siteIds: current.map((row) => row.siteId).join(","),
            pointId: collection.point.id,
            pickupStart: formatHHmmInZone(collection.times.pickupStartAt, collection.timezone),
            pickupEnd: formatHHmmInZone(collection.times.pickupEndAt, collection.timezone),
          };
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

  // SPEC §6.4 / X6: when the preferred-charity settings can't change on this occurrence.
  const listByIso = useMemo(() => {
    const date = mode !== "editOccurrence" && recurrence === "CUSTOM_DATES" ? [...customDates].sort()[0] || startDate : startDate;
    return date ? zonedDateTimeToUtc(date, times.submissionsClose, group?.timezone) : null;
  }, [customDates, group?.timezone, mode, recurrence, startDate, times.submissionsClose]);
  const listByPassed = listByIso ? Date.parse(listByIso) <= now : false;
  // A new schedule's first collection must still be ahead of its list-by time: otherwise sites can't
  // list food and preferred charities are never asked (the backend refuses it too).
  const firstListByPassed = useMemo(() => {
    if (mode !== "create") return false;
    const first = recurrence === "CUSTOM_DATES" ? [...customDates].sort()[0] : startDate;
    if (!first) return false;
    if (recurrence === "WEEKLY" || recurrence === "SELECTED_WEEKDAYS") {
      const isoDay = new Date(`${first}T00:00:00Z`).getUTCDay() || 7;
      if (!daysOfWeek.includes(isoDay)) return false; // the first collection is a later day
    }
    const at = zonedDateTimeToUtc(first, times.submissionsClose, group?.timezone);
    return at ? Date.parse(at) <= now : false;
  }, [customDates, daysOfWeek, group?.timezone, mode, now, recurrence, startDate, times.submissionsClose]);
  const listByPassedError = firstListByPassed
    ? `The time sites must list food by (${to12(times.submissionsClose)}) has already passed. Choose a later time or date.`
    : null;
  const lockReason = useMemo(() => {
    if (mode !== "editOccurrence" || !offer) return null;
    switch (offer.stage) {
      case "EXCLUSIVE":
        return "This collection has been published, so its charities can't be changed.";
      case "OPENED_TO_ALL":
        return "This collection is open to all nearby charities, so its charities can't be changed.";
      case "CLAIMED":
        return "A charity has claimed this collection, so its charities can't be changed.";
      case "CLOSED":
        return "This collection has closed, so its charities can't be changed.";
      case "ANY_NEARBY":
        if (status && !["SCHEDULED", "OPEN", "SUBMISSIONS_CLOSED"].includes(status)) {
          return "This collection has been published, so its charities can't be changed.";
        }
        // §6.4: switching to preferred needs a list-by time still ahead.
        return listByPassed ? "Sites have already listed their food, so it's offered to every nearby charity." : null;
      default:
        return null;
    }
  }, [listByPassed, mode, offer, status]);
  const lockRef = useRef<string | null>(null);
  useEffect(() => {
    lockRef.current = lockReason;
  }, [lockReason]);

  // BR1/BR12: on load and on every point change, ask which chosen charities still
  // collect from this point, and whether any charity does.
  useEffect(() => {
    if (loading || !group || !pointId) return undefined;
    const controller = new AbortController();
    const seeding = mode === "create" && seededGroup.current !== group.id;
    const source = seeding ? group.preferredCharities : charitiesRef.current;
    const firstCheck = checkedPoint.current == null;
    consolidatedService
      .getCharityOptions(group.id, { pointId, siteIds: source.map((row) => row.siteId) }, controller.signal)
      .then((options) => {
        if (controller.signal.aborted) return;
        checkedPoint.current = pointId;
        setPreferredAvailable(true);
        setEligibleCount(options.eligibleCount);
        if (seeding) seededGroup.current = group.id;
        // A locked occurrence, or the occurrence as it opened: the server owns its charities.
        if (lockRef.current || (mode === "editOccurrence" && firstCheck)) return;

        const pointName = points.find((row) => row.id === pointId)?.name || "this collection point";
        const fresh = new Map([...options.collectedBefore, ...options.nearby].map((row) => [row.siteId, row]));
        const eligible = options.selected ? new Set(options.selected.filter((row) => row.eligible).map((row) => row.siteId)) : null;
        const keep = source.filter((row) => !eligible || eligible.has(row.siteId)).map((row) => fresh.get(row.siteId) ?? row);
        const dropped = source.filter((row) => eligible && !eligible.has(row.siteId));
        if (dropped.length) {
          setCharityNotices((current) => [...new Set([...current, ...dropped.map((row) => removedNotice(row.name, pointName))])]);
        }
        setCharities(keep);

        if (seeding) {
          // §7.1.4: remembered charities pre-select Preferred, shown compact (S7). None left → the default.
          const preferred = keep.length > 0 && options.eligibleCount > 0;
          setCollectorMode(preferred ? "PREFERRED_FIRST" : "ANY_NEARBY");
          setCompact(preferred);
          return;
        }
        if (mode !== "editOccurrence" && (options.eligibleCount === 0 || (dropped.length && !keep.length))) {
          // §7.1.10 / §7.1.9: nobody left to ask.
          setCollectorMode("ANY_NEARBY");
          setCompact(false);
        }
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        // An older backend (404) or no schedule permission (403): no section, as before.
        const code = errorStatus(error);
        if (code === 404 || code === 403) setPreferredAvailable(false);
        if (seeding) seededGroup.current = group.id;
      });
    return () => controller.abort();
    // Re-run only when the group or point changes; the charities are read from the ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, group, pointId]);

  const preferredEditable = preferredAvailable && !lockReason;
  const pointName = points.find((row) => row.id === pointId)?.name || "this collection point";
  const noEligible =
    eligibleCount === 0 && !(mode === "editOccurrence" && collectorMode === "PREFERRED_FIRST")
      ? `No charities collect from ${pointName} yet, so this collection is offered to everyone nearby.`
      : null;
  const lateWarning =
    collectorMode === "PREFERRED_FIRST" &&
    !firstListByPassed &&
    listByIso &&
    Date.parse(listByIso) - now < PREFERRED_LATE_SAVE_MINUTES * 60000
      ? `Charities may not reply in time. If nobody accepts by ${to12(times.submissionsClose)}, it's offered to every nearby charity.`
      : null;

  const changeMode = (next: CollectorMode) => {
    setCharityError(null);
    setCompact(false);
    setCollectorMode(next);
    // §7.1.5 / AC2: nothing chosen yet → straight to the picker.
    if (next === "PREFERRED_FIRST" && charities.length === 0) setPickerOpen(true);
  };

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
      // SPEC §9.2. The list is sent only with Preferred; Any nearby keeps it in the form until saved (§7.1.7).
      ...(preferredAvailable
        ? {
            collectorMode,
            preferredCharitySiteIds: collectorMode === "PREFERRED_FIRST" ? charities.map((row) => row.siteId) : [],
            rememberForGroup: remember,
          }
        : {}),
    }),
    [charities, collectorMode, contactName, contactPhone, customDates, daysOfWeek, endDate, groupId, instructions, method, opensDaysBefore, pointId, preferredAvailable, recurrence, remember, siteIds, startDate, suitability, times],
  );

  const submit = () => {
    const orderError = validateTimes(times) ?? listByPassedError;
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
    // §7.1.13: Preferred with nobody chosen sends no request.
    if (preferredEditable && collectorMode === "PREFERRED_FIRST" && charities.length === 0) {
      setCharityError("Choose at least one charity");
      document.getElementById("who-should-collect")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const initial = initialOccurrence.current;
    const preferredChanged =
      initial != null &&
      (collectorMode !== initial.mode || (collectorMode === "PREFERRED_FIRST" && charities.map((row) => row.siteId).join(",") !== initial.siteIds));
    // BR10: a new pickup window or point asks the charities again.
    const detailsChanged =
      initial != null && (pointId !== initial.pointId || times.pickupStart !== initial.pickupStart || times.pickupEnd !== initial.pickupEnd);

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
          const result = await consolidatedService.updateCollection(collectionId, {
            collectionPointId: pointId,
            times,
            contactName: contactName.trim(),
            contactPhone: contactPhone.trim(),
            instructions: instructions.trim() || undefined,
            suitabilityNotes: suitability.trim(),
            // The form lets the manager change sites for this date, so send them.
            participatingSiteIds: siteIds,
            // Sent only when changed, so a plain edit never touches the invitations (§6.4).
            ...(preferredEditable && preferredChanged
              ? {
                  collectorMode,
                  preferredCharitySiteIds: collectorMode === "PREFERRED_FIRST" ? charities.map((row) => row.siteId) : [],
                }
              : {}),
          });
          const open = () => router.push(bizPath(`/business/collections/${collectionId}`));
          if (result.removedCharities.length) {
            // §7.1.12: charities dropped as ineligible by the change.
            showInfoAlert(result.removedCharities.map((row) => removedNotice(row.name, pointName)).join("\n"), "Charities removed", open);
            return;
          }
          showSuccessAlert("This collection was updated.", "Saved");
          open();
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
        const pc = preferredError(error);
        if (pc) {
          const message = preferredErrorMessage(pc, charities);
          if (pc.code !== "PC_LOCKED") setCharityError(message);
          showErrorAlert(message, "Could not save collection");
        } else {
          showErrorAlert(error, "Could not save collection");
        }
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
    if (mode === "editOccurrence" && detailsChanged && offer?.stage === "ACCEPTED") {
      // §7.1.12 BR10 warning.
      showConfirmAlert({
        title: "Ask your charities again?",
        message: `${acceptedName || "Your charity"} said they'll collect. Changing the date, time or place will ask your charities again.`,
        confirmLabel: "Save change",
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
    <Page width="wide">
      <HeroHeader
        title={mode === "create" ? "Schedule collection" : mode === "editSeries" ? "Edit series" : "Edit this collection"}
        subtitle={
          mode === "create" || loading
            ? "Where, how and when the food comes together"
            : mode === "editSeries"
              ? [selectedGroup?.name, `${RECURRENCE_LABEL[recurrence]} from ${formatDateInZone(startDate, null)}`].filter(Boolean).join(" · ")
              : [formatDateInZone(startDate, null), selectedGroup?.name].filter(Boolean).join(" · ")
        }
      />
      {!loading && mode !== "create" ? (
        // What an edit touches is the question managers ask first.
        <Notice
          tone="tint"
          icon="information-circle"
          title={mode === "editSeries" ? "Changes apply to future collections that haven't closed." : "Only this date changes."}
          body={
            mode === "editSeries"
              ? "Collections already open, closed or published keep their current details."
              : "Other dates in the series keep their details."
          }
        />
      ) : null}
      {loading ? (
        <Loader2 className="mx-auto my-6 h-6 w-6 animate-spin" color={palette.kale} />
      ) : (
        <Columns
          aside={
            <div className="hidden lg:flex lg:flex-col lg:gap-3">
              <ScheduleSummary
                title={mode === "create" ? "Summary" : "After saving"}
                groupName={selectedGroup?.name || null}
                pointName={points.find((row) => row.id === pointId)?.name || null}
                method={method}
                when={
                  mode === "editOccurrence" || recurrence === "ONE_OFF"
                    ? formatDateInZone(startDate, null)
                    : `${RECURRENCE_LABEL[recurrence]} from ${formatDateInZone(recurrence === "CUSTOM_DATES" ? [...customDates].sort()[0] || startDate : startDate, null)}`
                }
                times={times}
                collector={
                  !preferredAvailable
                    ? null
                    : collectorMode === "PREFERRED_FIRST" && charities.length
                      ? `Asked first: ${charities.map((row) => row.name).join(", ")}`
                      : "Any nearby charity"
                }
                sites={`${siteIds.length} of ${sites.length} sites`}
              />
              <Button
                label={mode === "create" ? "Save consolidated collection" : "Save changes"}
                icon="checkmark"
                onPress={submit}
                loading={submitting}
                className="w-full"
              />
              {mode !== "create" ? (
                <T variant="meta" color={palette.stone} className="text-center">
                  {mode === "editSeries" ? "Applies to future dates that haven't closed." : "Only this date changes."}
                </T>
              ) : null}
            </div>
          }
        >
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
                  // Another group: its own remembered charities apply.
                  setCharities([]);
                  setCollectorMode("ANY_NEARBY");
                  setCompact(false);
                  setCharityNotices([]);
                  setCharityError(null);
                  setEligibleCount(null);
                  checkedPoint.current = null;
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
            {timeError || listByPassedError ? (
              <Notice tone="danger" title={timeError ?? listByPassedError ?? ""} />
            ) : (
              <div className="flex items-start gap-2 rounded-xl p-3" style={{ backgroundColor: cc.tint }}>
                <Icon name="time-outline" size={14} color={palette.kale} />
                <T variant="meta" color={palette.midgray} className="min-w-0 flex-1">
                  {`List by ${to12(times.submissionsClose)} · ${internal ? "ready" : "drop off"} ${to12(times.handoverStart)}–${to12(times.handoverEnd)} · charity ${to12(times.pickupStart)}–${to12(times.pickupEnd)}`}
                </T>
              </div>
            )}
          </Section>

          {preferredAvailable && group ? (
            <WhoShouldCollect
              mode={collectorMode}
              charities={charities}
              remember={remember}
              showRemember={mode !== "editOccurrence"}
              listByLabel={to12(times.submissionsClose)}
              compact={compact}
              disabledReason={noEligible}
              locked={lockReason}
              error={charityError}
              lateWarning={lateWarning}
              notices={charityNotices}
              onModeChange={changeMode}
              onRememberChange={setRemember}
              onExpand={() => setCompact(false)}
              onOpenPicker={() => setPickerOpen(true)}
            />
          ) : null}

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

          {/* On desktop the save button sits in the summary panel. */}
          <div className="flex justify-end border-t pt-4 lg:hidden" style={{ borderColor: cc.hairline }}>
            <Button label={mode === "create" ? "Save consolidated collection" : "Save changes"} icon="checkmark" onPress={submit} loading={submitting} className="w-full sm:w-auto" />
          </div>

          {group ? (
            <CharityPicker
              visible={pickerOpen}
              groupId={group.id}
              pointId={pointId}
              initial={charities}
              onClose={() => {
                setPickerOpen(false);
                // Closed without choosing: back to the default rather than an empty Preferred.
                if (collectorMode === "PREFERRED_FIRST" && charities.length === 0) setCollectorMode("ANY_NEARBY");
              }}
              onConfirm={(chosen) => {
                setPickerOpen(false);
                setCharityError(null);
                setCharityNotices([]);
                setCompact(false);
                setCharities(chosen);
                // "Use any nearby charity" reverts the form (§7.2.7).
                setCollectorMode(chosen.length ? "PREFERRED_FIRST" : "ANY_NEARBY");
              }}
            />
          ) : null}
        </Columns>
      )}
    </Page>
  );
}

const RECURRENCE_LABEL: Record<Recurrence, string> = {
  ONE_OFF: "One-off",
  DAILY: "Daily",
  WEEKLY: "Weekly",
  SELECTED_WEEKDAYS: "Selected weekdays",
  CUSTOM_DATES: "Custom dates",
};

/** Desktop only: what will be saved, so the manager can check it without scrolling back up. */
function ScheduleSummary({
  title,
  groupName,
  pointName,
  method,
  when,
  times,
  collector,
  sites,
}: {
  title: string;
  groupName: string | null;
  pointName: string | null;
  method: HandoverMethod;
  when: string;
  times: ScheduleTimes;
  collector: string | null;
  sites: string;
}) {
  const internal = method === "INTERNAL_COLLECTION";
  const rows: { icon: string; label: string; value: string }[] = [
    { icon: "location-outline", label: "Where", value: [groupName, pointName].filter(Boolean).join(" · ") || "Choose a group" },
    { icon: "calendar-outline", label: "When", value: when },
    { icon: "create-outline", label: "Sites list food by", value: to12(times.submissionsClose) },
    { icon: internal ? "walk-outline" : "archive-outline", label: internal ? "Collected from sites" : "Drop-off", value: `${to12(times.handoverStart)} – ${to12(times.handoverEnd)}` },
    { icon: "car-outline", label: "Charity pickup", value: `${to12(times.pickupStart)} – ${to12(times.pickupEnd)}` },
    ...(collector ? [{ icon: "heart-outline", label: "Who collects", value: collector }] : []),
    { icon: "storefront-outline", label: "Participating", value: sites },
  ];
  return (
    <Surface className="flex flex-col gap-3.5">
      <T variant="h8">{title}</T>
      {rows.map((row) => (
        <div key={row.label} className="flex items-start gap-3">
          <span className="mt-0.5 w-5 shrink-0 text-center">
            <Icon name={row.icon} size={16} color={palette.kale} />
          </span>
          <div className="min-w-0 flex-1">
            <T variant="meta" color={palette.stone}>
              {row.label}
            </T>
            <T variant="bodySmall" className="break-words font-saveful-semibold">
              {row.value}
            </T>
          </div>
        </div>
      ))}
    </Surface>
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
