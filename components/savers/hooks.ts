"use client";

import { useCallback, useEffect, useState } from "react";
import { useLoadEffect } from "@/components/savers/ui";
import { getSiteSettings, getTaxonomy } from "@/lib/saversApi";
import type { SaversTaxonomy, SiteId, SiteSettings } from "@/lib/saversTypes";

const taxonomyCache = new Map<string, SaversTaxonomy>();

/** `GET /savers/taxonomy?siteId=` (market-aware), cached per site for the page's life. */
export function useTaxonomy(siteId: SiteId | null | undefined) {
  const key = String(siteId ?? "org");
  const [loaded, setLoaded] = useState<{ key: string; value: SaversTaxonomy } | null>(null);
  useEffect(() => {
    if (taxonomyCache.has(key)) return;
    let live = true;
    getTaxonomy(siteId ? { siteId } : {})
      .then((value) => {
        taxonomyCache.set(key, value);
        if (live) setLoaded({ key, value });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [key, siteId]);
  return taxonomyCache.get(key) ?? (loaded?.key === key ? loaded.value : null);
}

/** The site's Savers settings (S14b): `siteTimezone` for every local time, default window, instructions. */
export function useSiteSettings(siteId: SiteId | null | undefined) {
  // Tagged with the site it belongs to, so another site's settings are never shown while the next load runs.
  const [state, setState] = useState<{ siteId: SiteId; settings: SiteSettings | null; failed: boolean } | null>(null);
  const load = useCallback(async () => {
    if (!siteId) return;
    try {
      const settings = await getSiteSettings(siteId);
      setState({ siteId, settings, failed: false });
    } catch {
      setState((prev) => ({ siteId, settings: prev?.siteId === siteId ? prev.settings : null, failed: true }));
    }
  }, [siteId]);
  useLoadEffect(load);
  const current = state && state.siteId === siteId ? state : null;
  const settings = current?.settings ?? null;
  const setSettings = useCallback(
    (next: SiteSettings) => setState({ siteId: next.siteId, settings: next, failed: false }),
    [],
  );
  return { settings, timeZone: settings?.siteTimezone ?? null, failed: current?.failed ?? false, reload: load, setSettings };
}
