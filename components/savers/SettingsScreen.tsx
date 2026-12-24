"use client";

/**
 * Savers settings in the browser (PF2 tasks 7–8; CONTRACT B.3 site settings, B.9 notification preferences).
 * No design: copy is [DRAFT] in lib/savers/copy.ts `defaults` and `notificationPrefs`.
 * - Site defaults (current site): default collection window and instructions. STAFF → 400, view-only → 403.
 * - Notification preferences (this user): PUSH / EMAIL / BOTH / OFF per type, saved at once with a partial PUT
 *   and rolled back if the save fails.
 */
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useSiteSettings } from "@/components/savers/hooks";
import { SAVERS_NAV_COPY, SaversNav } from "@/components/savers/SaversNav";
import { useSaversWorkspace } from "@/components/savers/SaversWorkspace";
import {
  ChipGroup,
  Field,
  SaversError,
  SaversLoading,
  SaversNotice,
  SaversPage,
  SaversSection,
  inputClass,
} from "@/components/savers/ui";
import { saversCopy } from "@/lib/savers/copy";
import { getSaversError, saversErrorMessage } from "@/lib/savers/errors";
import { getNotificationPreferences, saveNotificationPreferences, saveSiteSettings } from "@/lib/saversApi";
import { formatLocalTimeRange } from "@/lib/saversFormat";
import {
  SAVERS_NOTIFICATION_TYPES,
  type NotificationChannel,
  type NotificationPreferences,
  type SaversNotificationType,
} from "@/lib/saversTypes";
import { cn } from "@/lib/utils";

const CHANNELS: NotificationChannel[] = ["PUSH", "EMAIL", "BOTH", "OFF"];

export function SettingsScreen() {
  return (
    <SaversPage title={SAVERS_NAV_COPY.settings}>
      <SaversNav />
      <SiteDefaults />
      <NotificationPrefs />
    </SaversPage>
  );
}

function SiteDefaults() {
  const ws = useSaversWorkspace();
  const siteId = ws.currentSite?.siteId ?? null;
  const { settings, failed, reload, setSettings } = useSiteSettings(siteId);
  const c = saversCopy.defaults;
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [instructions, setInstructions] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "danger" | "info"; text: string } | null>(null);

  // Fill the form whenever new settings arrive (adjusting state during render, not in an effect).
  const [shown, setShown] = useState<typeof settings>(null);
  if (settings && settings !== shown) {
    setShown(settings);
    setStart(settings.defaultWindowStartLocal ?? "");
    setEnd(settings.defaultWindowEndLocal ?? "");
    setInstructions(settings.collectionInstructions ?? "");
  }

  const save = async () => {
    if (siteId == null || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const next = await saveSiteSettings(siteId, {
        defaultWindowStartLocal: start || null,
        defaultWindowEndLocal: end || null,
        collectionInstructions: instructions.trim() || null,
      });
      setSettings(next);
      setNotice({ tone: "success", text: c.saved });
    } catch (e) {
      const err = getSaversError(e);
      // STAFF → 400, view-only → 403 (api/S14).
      if (err.status === 403 || err.status === 400) {
        if (err.status === 403) ws.setReadOnly(true);
        setNotice({ tone: "info", text: c.notAllowed });
      } else setNotice({ tone: "danger", text: saversErrorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SaversSection title={c.title}>
      <p className="mb-4 font-saveful text-sm text-[#6B6A65]">
        {c.intro} {ws.currentSite ? <span className="font-saveful-semibold text-[#1A1A1B]">{ws.currentSite.name}</span> : null}
      </p>
      {notice ? (
        <div className="mb-4">
          <SaversNotice tone={notice.tone} title={notice.text} />
        </div>
      ) : null}
      {!settings ? (
        failed ? (
          <SaversError message={saversCopy.genericError} onRetry={() => void reload()} />
        ) : (
          <SaversLoading rows={2} />
        )
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={c.windowStart} htmlFor="defaults-start">
              <input id="defaults-start" type="time" className={inputClass} value={start} onChange={(e) => setStart(e.target.value)} />
            </Field>
            <Field label={c.windowEnd} htmlFor="defaults-end">
              <input id="defaults-end" type="time" className={inputClass} value={end} onChange={(e) => setEnd(e.target.value)} />
            </Field>
          </div>
          {start && end ? (
            <p className="font-saveful text-sm text-[#6B6A65]">{formatLocalTimeRange(`${start}-${end}`)}</p>
          ) : null}
          <Field label={c.instructions} optional="" htmlFor="defaults-instructions">
            <textarea
              id="defaults-instructions"
              className={cn(inputClass, "min-h-24")}
              maxLength={500}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
            />
          </Field>
          <Button type="submit" className="w-fit" disabled={busy || ws.readOnly || siteId == null}>
            {c.save}
          </Button>
        </form>
      )}
    </SaversSection>
  );
}

function NotificationPrefs() {
  const c = saversCopy.notificationPrefs;
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    getNotificationPreferences()
      .then(setPrefs)
      .catch(() => setUnavailable(true));
  }, []);

  // Not available for this user (404) or still loading: the app shows nothing; so does the browser.
  if (unavailable) return null;

  const change = async (type: SaversNotificationType, channel: NotificationChannel) => {
    if (!prefs) return;
    const before = prefs;
    setPrefs({ types: { ...prefs.types, [type]: channel } });
    setFailed(false);
    try {
      setPrefs(await saveNotificationPreferences({ types: { [type]: channel } }));
    } catch {
      setPrefs(before);
      setFailed(true);
    }
  };

  return (
    <SaversSection title={c.title}>
      <p className="mb-4 font-saveful text-sm text-[#6B6A65]">{c.intro}</p>
      {failed ? (
        <div className="mb-4">
          <SaversNotice tone="danger" title={c.saveFailed} />
        </div>
      ) : null}
      {!prefs ? (
        <SaversLoading rows={3} />
      ) : (
        <ul className="divide-y divide-[#EFEDE7]">
          {SAVERS_NOTIFICATION_TYPES.map((type) => (
            <li key={type} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="font-saveful-semibold text-[15px] text-[#1A1A1B]">{c.types[type] ?? type}</span>
              <ChipGroup
                label={c.types[type] ?? type}
                options={CHANNELS.map((ch) => ({ key: ch, label: c.channels[ch] }))}
                value={[prefs.types[type] ?? "PUSH"]}
                onToggle={(ch) => void change(type, ch)}
              />
            </li>
          ))}
        </ul>
      )}
    </SaversSection>
  );
}
