"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/consolidated/Icon";
import { MfcArt, SOURCE_ART } from "@/components/mfc/MfcArt";
import { MFC_BASE } from "@/components/mfc/parts";
import { MfcCta, MfcFooter, MfcNotice, MfcPageTitle, MfcStepper } from "@/components/mfc/ui";
import { useBusinessSession } from "@/lib/businessAuth";
import { MFC, MFC_SOURCE_TINT, MFC_STEP_INDEX, SOURCE_META } from "@/lib/mfc/constants";
import { isAllowedMfcSite, resolveMfcSiteId } from "@/lib/mfc/hooks";
import { currentUserId, useMakeFoodCountStore } from "@/lib/mfc/store";
import { FOOD_SOURCES, type FoodSource } from "@/lib/mfc/types";
import { bizPath } from "@/lib/businessPaths";

/** MFC-002: what would you like to track? (same choice-card template as Today's Surplus). */
export default function MfcSourcesPage() {
  const router = useRouter();
  const user = useBusinessSession();
  const storeSources = useMakeFoodCountStore((state) => state.sources);
  const [submitting, setSubmitting] = useState(false);
  // A finished (saved) record is not reopened here: a new recording starts empty.
  const [selected, setSelected] = useState<FoodSource[]>(() => (useMakeFoodCountStore.getState().status === "SAVED" ? [] : storeSources));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void useMakeFoodCountStore.getState().loadTaxonomy();
  }, []);

  // A new recording starts here: drop a finished record, and put the header on the site this
  // record will be for (never a site left over from another record or account).
  useEffect(() => {
    let live = true;
    const store = useMakeFoodCountStore.getState();
    if (store.status === "SAVED") store.clearDraft();
    const { siteId, recordId } = useMakeFoodCountStore.getState();
    if (recordId != null && siteId != null && isAllowedMfcSite(user, siteId)) return;
    void resolveMfcSiteId(user).then((id) => {
      if (!live || id == null || useMakeFoodCountStore.getState().recordId != null) return;
      if (useMakeFoodCountStore.getState().siteId !== id) {
        useMakeFoodCountStore.setState({ siteId: id, ownerUserId: currentUserId() });
      }
    });
    return () => {
      live = false;
    };
  }, [user]);

  const toggle = useCallback((source: FoodSource) => {
    setError(null);
    setSelected((current) => (current.includes(source) ? current.filter((entry) => entry !== source) : [...current, source]));
  }, []);

  const count = selected.length;

  const onContinue = async () => {
    if (count === 0 || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const ordered = FOOD_SOURCES.filter((source) => selected.includes(source));
      const siteId = await resolveMfcSiteId(user);
      if (siteId == null) {
        setError("We could not find a site for this record. Choose a site in the header and try again.");
        return;
      }
      if (useMakeFoodCountStore.getState().status === "SAVED") useMakeFoodCountStore.getState().clearDraft();
      const store = useMakeFoodCountStore.getState();
      store.setSources(ordered);
      const id = await store.createOrLoadDraft({ siteId, sources: ordered });
      const { syncStatus, lastError } = useMakeFoodCountStore.getState();
      if (id == null && syncStatus !== "offline") {
        setError(lastError ?? "We could not start this record. Try again.");
        return;
      }
      router.push(`${bizPath(MFC_BASE)}/record?source=${ordered[0]}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <MfcStepper activeIndex={MFC_STEP_INDEX.sources} />
      <MfcPageTitle title="What would you like to track?" subtitle="Select one or more categories." compact />

      <div role="list" className="grid gap-3 sm:grid-cols-2">
        {FOOD_SOURCES.map((source) => {
          const meta = SOURCE_META[source];
          const tint = MFC_SOURCE_TINT[source];
          const isOn = selected.includes(source);
          return (
            <button
              key={source}
              type="button"
              role="checkbox"
              aria-checked={isOn}
              aria-label={`${meta.label}. ${meta.description}`}
              onClick={() => toggle(source)}
              className="flex items-center gap-3 rounded-2xl border-2 p-3 text-left transition hover:brightness-[0.985]"
              style={{
                backgroundColor: isOn ? tint.bg : MFC.white,
                borderColor: isOn ? MFC.purple : MFC.panelBorder,
                boxShadow: isOn ? "0 2px 8px rgba(75,32,118,0.12)" : undefined,
              }}
            >
              <span className="flex h-[76px] w-[76px] shrink-0 items-center justify-center rounded-xl border" style={{ backgroundColor: isOn ? MFC.white : tint.bg, borderColor: tint.border }}>
                <MfcArt art={SOURCE_ART[source]} size={64} tile={false} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-saveful-bold text-base" style={{ color: MFC.ink }}>
                  {meta.label}
                </span>
                <span className="line-clamp-2 font-saveful text-sm" style={{ color: MFC.muted }}>
                  {meta.description}
                </span>
              </span>
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2"
                style={{ backgroundColor: isOn ? MFC.purple : MFC.white, borderColor: isOn ? MFC.purple : MFC.inputBorder }}
              >
                {isOn ? <Icon name="checkmark" size={15} color="#fff" strokeWidth={3} /> : null}
              </span>
            </button>
          );
        })}
      </div>

      {error ? <MfcNotice tone="danger" title={error} /> : null}

      <MfcFooter>
        <MfcCta
          label={`Continue (${count} selected)`}
          ariaLabel={`Continue, ${count} selected`}
          arrow
          disabled={count === 0}
          loading={submitting}
          onPress={() => void onContinue()}
          className="flex-1"
        />
      </MfcFooter>
    </>
  );
}
