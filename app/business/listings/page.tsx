"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Clock3, PackageOpen, Plus } from "lucide-react";
import { BusinessGate } from "@/components/business/BusinessGate";
import { LISTING_ICONS, ListingIcon } from "@/components/business/ListingIcon";
import { ListingCard } from "@/components/business/ListingCard";
import { CardGridSkeleton, EmptyPanel, Notice, Segmented, UnderlineTabs } from "@/components/business/kit";
import { ListingItemsModal } from "@/components/business/ListingItemsModal";
import { PortalPageHeader, PortalPageShell } from "@/components/ui/Portal";
import { Button } from "@/components/ui/button";
import type { ApiFoodItem, ApiFoodListing } from "@/lib/api";
import {
  cancelBusinessListing,
  getBusinessListing,
  listBusinessListings,
  listBusinessSiteListings,
  listWorkspaceSiteListings,
} from "@/lib/businessApi";
import { useBusinessSession } from "@/lib/businessAuth";
import { isBusinessMultiHeadOffice, parseLiveSiteId, pickDefaultSiteId } from "@/lib/businessHqSite";
import {
  LISTING_STATUS_PRIORITY,
  compareListingsByNewest,
  isAnimalListing,
  isListingActive,
  isPeopleListing,
  listingFromPayload,
  listingsFromPayload,
  matchesStatusFilter,
  resolveListingStatus,
  type ListingAudienceFilter,
  type ListingStatusFilter,
} from "@/lib/businessListings";
import { bizPath } from "@/lib/businessPaths";

const STATUS_FILTERS: { key: ListingStatusFilter; label: string }[] = [
  { key: "active", label: "Live" },
  { key: "claimed", label: "Claimed" },
  { key: "collected", label: "Collected" },
  { key: "expired", label: "Expired" },
  { key: "cancelled", label: "Cancelled" },
  { key: "all", label: "All" },
];

export default function BusinessListingsPage() {
  return (
    <BusinessGate>
      <ListingsInner />
    </BusinessGate>
  );
}

function ListingsInner() {
  const user = useBusinessSession();
  const [rows, setRows] = useState<ApiFoodListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [audience, setAudience] = useState<ListingAudienceFilter>("all");
  const [status, setStatus] = useState<ListingStatusFilter>("active");
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [itemsOpen, setItemsOpen] = useState<ApiFoodListing | null>(null);
  const [detailItems, setDetailItems] = useState<ApiFoodItem[] | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (!user) return;
    if (!opts?.silent) setLoading(true);
    setError("");
    const hq = isBusinessMultiHeadOffice(user) || user.role === "restaurant_multi";
    try {
      if (user.workspace === "site") {
        setRows(listingsFromPayload(await listWorkspaceSiteListings(user.organisationId, user.siteId)));
      } else if (hq) {
        const hqId = pickDefaultSiteId(user.profile?.sites) ?? parseLiveSiteId(user.siteId);
        const all = listingsFromPayload(await listBusinessListings(user.organisationId));
        setRows(hqId == null ? all : all.filter((row) => Number(row.siteId) === hqId));
      } else {
        setRows(listingsFromPayload(await listBusinessSiteListings()));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load listings.");
      setRows([]);
    } finally {
      if (!opts?.silent) setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  const peopleCount = rows.filter((row) => isPeopleListing(row)).length;
  const animalCount = rows.filter((row) => isAnimalListing(row)).length;

  const audienceRows = useMemo(
    () => (audience === "people" ? rows.filter(isPeopleListing) : audience === "animals" ? rows.filter(isAnimalListing) : rows),
    [audience, rows],
  );
  const statusTabs = STATUS_FILTERS.map((item) => ({
    key: item.key,
    label: item.label,
    count: loading || item.key === "all" ? undefined : audienceRows.filter((row) => matchesStatusFilter(row, item.key)).length,
  }));

  const filtered = useMemo(() => {
    let result = rows;
    if (audience === "people") result = result.filter((row) => isPeopleListing(row));
    if (audience === "animals") result = result.filter((row) => isAnimalListing(row));
    result = result.filter((row) => matchesStatusFilter(row, status));
    if (status === "all") {
      return [...result].sort((a, b) => {
        const order = LISTING_STATUS_PRIORITY[resolveListingStatus(a)] - LISTING_STATUS_PRIORITY[resolveListingStatus(b)];
        return order !== 0 ? order : compareListingsByNewest(a, b);
      });
    }
    return [...result].sort(compareListingsByNewest);
  }, [audience, rows, status]);

  const openItems = async (listing: ApiFoodListing) => {
    setItemsOpen(listing);
    setDetailItems(listing.foodItems ?? []);
    if (resolveListingStatus(listing) !== "PARTIAL") return;
    setDetailLoading(true);
    try {
      const detail = listingFromPayload(await getBusinessListing(listing.id));
      setDetailItems(detail?.foodItems ?? listing.foodItems ?? []);
    } catch {
      setDetailItems(listing.foodItems ?? []);
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <PortalPageShell>
      <PortalPageHeader
        title="Listings"
        description="Food you've listed for pickup. Charities and recovery partners see live listings in the Saveful app."
        actions={
          <>
            <Button href={bizPath("/business/listings/history")} variant="secondary">
              <Clock3 className="h-4 w-4" />
              History
            </Button>
            <Button href={bizPath("/business/listings/new")}>
              <Plus className="h-4 w-4" />
              List surplus
            </Button>
          </>
        }
      />

      <UnderlineTabs label="Listing status" tabs={statusTabs} value={status} onChange={setStatus} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="font-saveful text-[13px] text-[#6B6A65]">
          {loading ? "Loading listings…" : `${filtered.length} ${filtered.length === 1 ? "listing" : "listings"}`}
        </p>
        <Segmented
          label="Audience"
          className="self-start sm:self-auto"
          value={audience}
          onChange={setAudience}
          options={[
            { key: "all", label: "Everyone", count: rows.length },
            { key: "people", label: "For people", count: peopleCount, icon: <ListingIcon src={LISTING_ICONS.people} className="h-3.5 w-3.5" /> },
            { key: "animals", label: "For animals", count: animalCount, icon: <ListingIcon src={LISTING_ICONS.animals} className="h-3.5 w-3.5" /> },
          ]}
        />
      </div>

      {error ? <Notice tone="warning">{error}</Notice> : null}

      {loading ? (
        <CardGridSkeleton />
      ) : filtered.length === 0 ? (
        <EmptyPanel
          icon={<PackageOpen className="h-5 w-5" />}
          title={rows.length === 0 ? "No listings yet" : `No ${status === "all" ? "" : `${STATUS_FILTERS.find((item) => item.key === status)?.label.toLowerCase()} `}listings`}
          body={
            rows.length === 0
              ? "List surplus food and nearby charities and farms are notified straight away."
              : status === "active"
                ? "Nothing is live right now. List surplus whenever you have food to give."
                : "Try another status or audience."
          }
          action={
            rows.length === 0 || status === "active" ? (
              <Button href={bizPath("/business/listings/new")}>
                <Plus className="h-4 w-4" />
                List surplus
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filtered.map((listing) => (
            <ListingCard
              key={listing.id}
              listing={listing}
              cancelling={cancellingId === listing.id}
              onViewItems={() => void openItems(listing)}
              onCancel={
                isListingActive(listing)
                  ? () => {
                      if (!window.confirm("Are you sure you want to cancel this listing? This cannot be undone.")) return;
                      setCancellingId(listing.id);
                      void cancelBusinessListing(listing.id)
                        .then(() => {
                          setRows((prev) =>
                            prev.map((row) => (row.id === listing.id ? { ...row, status: "CANCELLED" } : row)),
                          );
                          void load({ silent: true });
                        })
                        .catch((err) => setError(err instanceof Error ? err.message : "Could not cancel listing."))
                        .finally(() => setCancellingId(null));
                    }
                  : undefined
              }
            />
          ))}
        </div>
      )}

      {itemsOpen ? (
        <ListingItemsModal
          listing={itemsOpen}
          items={detailItems ?? itemsOpen.foodItems ?? []}
          loading={detailLoading}
          onClose={() => setItemsOpen(null)}
        />
      ) : null}
    </PortalPageShell>
  );
}
