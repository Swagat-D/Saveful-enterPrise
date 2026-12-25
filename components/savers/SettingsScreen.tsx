"use client";

/**
 * Savers settings in the browser (PF2 tasks 7–8; CONTRACT B.3 site settings, B.9 notification preferences).
 * No design: copy is [DRAFT] in lib/savers/copy.ts `defaults`.
 * - Site defaults (current site): default collection window and instructions. STAFF → 400, view-only → 403.
 * - Notifications (this user): the same groups as on the Account page.
 */
import { useState } from "react";
import { NotificationChoices } from "@/components/account/NotificationChoices";
import { Button } from "@/components/ui/button";
import { useSiteSettings } from "@/components/savers/hooks";
import { SAVERS_NAV_COPY, SaversNav } from "@/components/savers/SaversNav";
import { useSaversWorkspace } from "@/components/savers/SaversWorkspace";
import {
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
import { notificationCopy } from "@/lib/notificationGroups";
import { saveSiteSettings } from "@/lib/saversApi";
import { formatLocalTimeRange } from "@/lib/saversFormat";
import { cn } from "@/lib/utils";

export function SettingsScreen() {
  return (
    <SaversPage title={SAVERS_NAV_COPY.settings}>
      <SaversNav />
      <SiteDefaults />
      <NotificationChoices
        frame={(choices) => <SaversSection title={notificationCopy.title}>{choices}</SaversSection>}
      />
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
