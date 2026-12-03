"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Clock, PackageOpen, Plus, Truck } from "lucide-react";
import { Card, CardLink, EmptyPanel, Kpi, KpiPanel, ListSkeleton } from "@/components/business/kit";
import { ListingStatusBadge } from "@/components/business/ListingCard";
import { LISTING_ICONS, ListingIcon } from "@/components/business/ListingIcon";
import { Button } from "@/components/ui/button";
import type { ApiFoodListing } from "@/lib/api";
import { listBusinessListings, listBusinessSiteListings, listWorkspaceSiteListings } from "@/lib/businessApi";
import { useBusinessSession } from "@/lib/businessAuth";
import { isBusinessMultiHeadOffice } from "@/lib/businessHqSite";
import { EMPTY_IMPACT_STATS, fetchBusinessLifetimeImpact, type ImpactDisplayStats } from "@/lib/businessImpact";
import {
  compareListingsByNewest,
  formatKg,
  formatPickupDateRange,
  formatPickupTime,
  getListingAudience,
  getRemainingKg,
  getTotalKg,
  isListingActive,
  isListingClaimed,
  listingTitle,
  listingsFromPayload,
} from "@/lib/businessListings";
import { bizPath } from "@/lib/businessPaths";

function formatNumber(value: number, digits = 0) {
  return value.toLocaleString("en-US", { maximumFractionDigits: digits });
}

/**
 * The top of Home: what is happening now (live and claimed listings) next to what it has added up
 * to (lifetime impact), then the listings that need attention.
 */
export function useHomeOverview() {
  const user = useBusinessSession();
  const [listings, setListings] = useState<ApiFoodListing[] | null>(null);
  const [impact, setImpact] = useState<ImpactDisplayStats | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const multi = isBusinessMultiHeadOffice(user) || user.role === "restaurant_multi";
    void (user.workspace === "site"
      ? listWorkspaceSiteListings(user.organisationId, user.siteId)
      : multi
        ? listBusinessListings(user.organisationId)
        : listBusinessSiteListings())
      .then((payload) => {
        if (!cancelled) setListings(listingsFromPayload(payload));
      })
      .catch(() => {
        if (!cancelled) setListings([]);
      });
    void fetchBusinessLifetimeImpact(user)
      .then((stats) => {
        if (!cancelled) setImpact(stats);
      })
      .catch(() => {
        if (!cancelled) setImpact(EMPTY_IMPACT_STATS);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const live = useMemo(() => (listings ?? []).filter(isListingActive), [listings]);
  const claimed = useMemo(() => (listings ?? []).filter(isListingClaimed), [listings]);
  return { listings, impact, live, claimed };
}

export function HomeKpis({ overview, isFarm }: { overview: ReturnType<typeof useHomeOverview>; isFarm?: boolean }) {
  const { listings, impact, live, claimed } = overview;
  const liveKg = live.reduce((sum, row) => sum + getRemainingKg(row), 0);
  const claimedKg = claimed.reduce((sum, row) => sum + getTotalKg(row), 0);
  return (
    <KpiPanel label="Overview">
      <Kpi
        icon={<PackageOpen className="h-4 w-4" />}
        label="Live listings"
        value={formatNumber(live.length)}
        note={live.length ? `${formatKg(liveKg)} kg available` : "Nothing listed right now"}
        loading={listings == null}
        href={bizPath("/business/listings")}
      />
      <Kpi
        icon={<Clock className="h-4 w-4" />}
        label="Awaiting pickup"
        value={formatNumber(claimed.length)}
        note={claimed.length ? `${formatKg(claimedKg)} kg claimed` : "No claims waiting"}
        loading={listings == null}
        href={bizPath("/business/updates")}
      />
      <Kpi
        icon={LISTING_ICONS.items}
        label={isFarm ? "Surplus recovered" : "Food redistributed"}
        value={formatNumber(impact?.redistributedKg ?? 0, 1)}
        unit="kg"
        note={impact ? `${formatNumber(impact.collectionsCompleted)} collections, all time` : undefined}
        loading={impact == null}
        href={bizPath("/business/insights")}
      />
      <Kpi
        icon={LISTING_ICONS.impact}
        label="CO₂ avoided"
        value={formatNumber(impact?.co2AvoidedKg ?? 0, 1)}
        unit="kg"
        note={impact ? `≈ ${formatNumber(impact.mealsCreated)} meals created` : undefined}
        loading={impact == null}
        href={bizPath("/business/insights")}
      />
    </KpiPanel>
  );
}

export function HomeListings({
  overview,
  createHref,
  locked,
}: {
  overview: ReturnType<typeof useHomeOverview>;
  createHref: string;
  locked?: boolean;
}) {
  const { listings, live, claimed } = overview;
  const rows = [...claimed, ...live].sort((a, b) => {
    // Claimed first (someone is on the way), then the newest live listings.
    const rank = Number(isListingActive(a)) - Number(isListingActive(b));
    return rank !== 0 ? rank : compareListingsByNewest(a, b);
  });
  const visible = rows.slice(0, 5);

  return (
    <Card
      title="Happening now"
      caption={listings == null ? "Loading…" : rows.length ? "Claimed and live listings" : "Your live and claimed listings appear here"}
      action={rows.length ? <CardLink href={bizPath("/business/listings")}>All listings</CardLink> : null}
      flush
    >
      {listings == null ? (
        <div className="px-4 pb-5 sm:px-5">
          <ListSkeleton />
        </div>
      ) : rows.length === 0 ? (
        <div className="px-4 pb-4 sm:px-5 sm:pb-5">
          <EmptyPanel
            bare
            icon={<Truck className="h-5 w-5" />}
            title="No food waiting for pickup"
            body="List surplus and nearby charities and farms are notified straight away. Pickups you arrange show up here."
            action={
              <Button href={createHref}>
                <Plus className="h-4 w-4" />
                {locked ? "Activate plan" : "List surplus"}
              </Button>
            }
          />
        </div>
      ) : (
        <ul className="border-t border-[#ECE9E1]">
          {visible.map((listing) => {
            const animal = getListingAudience(listing) === "animal";
            return (
              <li key={listing.id} className="border-b border-[#ECE9E1] last:border-b-0">
                <Link href={bizPath("/business/listings")} className="flex items-center gap-3 px-4 py-3 transition hover:bg-[#FBFAF7] sm:px-5">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${animal ? "bg-[#FDF1E4]" : "bg-[#EEF5F1]"}`}>
                    <ListingIcon src={animal ? LISTING_ICONS.animals : LISTING_ICONS.people} className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-saveful-semibold text-sm text-[#1A1A1B]">{listingTitle(listing)}</p>
                    <p className="truncate font-saveful text-xs text-[#6B6A65]">
                      {formatKg(getTotalKg(listing))} kg · {formatPickupDateRange(listing.pickupFromTime, listing.pickupByTime)} ·{" "}
                      {formatPickupTime(listing.pickupFromTime, listing.pickupByTime)}
                    </p>
                  </div>
                  <ListingStatusBadge listing={listing} />
                  <ChevronRight className="hidden h-4 w-4 shrink-0 text-[#8A877F] sm:block" />
                </Link>
              </li>
            );
          })}
          {rows.length > visible.length ? (
            <li className="px-4 py-3 font-saveful text-[13px] text-[#6B6A65] sm:px-5">
              and {rows.length - visible.length} more in{" "}
              <Link href={bizPath("/business/listings")} className="font-saveful-semibold text-saveful-green hover:underline">
                Listings
              </Link>
            </li>
          ) : null}
        </ul>
      )}
    </Card>
  );
}
