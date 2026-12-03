"use client";

import { ChevronRight, Info, Pencil, X } from "lucide-react";
import { LISTING_ICONS, ListingIcon } from "@/components/business/ListingIcon";
import { surface } from "@/components/business/kit";
import type { ApiFoodListing } from "@/lib/api";
import {
  buildInstructions,
  formatClaimedOn,
  formatCollectedOn,
  formatExpiredOn,
  formatKg,
  formatPickupDateRange,
  formatPickupTime,
  getClaimedKg,
  getImpactText,
  getListingAudience,
  getListingStatusLabel,
  getRemainingKg,
  getTotalKg,
  isListingActive,
  listingTitle,
  resolveListingStatus,
  type ListingStatus,
} from "@/lib/businessListings";
import { cn } from "@/lib/utils";

type Props = {
  listing: ApiFoodListing;
  cancelling?: boolean;
  onViewItems: () => void;
  onCancel?: () => void;
  onEdit?: () => void;
};

/** Status colours carry a label, never colour alone. */
export const LISTING_STATUS_TONE: Record<ListingStatus, { dot: string; badge: string }> = {
  ACTIVE: { dot: "bg-[#2E8B57]", badge: "bg-[#EAF4EE] text-[#1F6B43]" },
  PARTIAL: { dot: "bg-[#C98A12]", badge: "bg-[#FBF3E2] text-[#8A5A06]" },
  CLAIMED: { dot: "bg-[#2F6FED]", badge: "bg-[#EAF1FD] text-[#2457C5]" },
  COLLECTED: { dot: "bg-[#2D5F4F]", badge: "bg-[#EEF3F1] text-[#2D5F4F]" },
  EXPIRED: { dot: "bg-[#A8A49A]", badge: "bg-[#F1F0EB] text-[#6B6A65]" },
  CANCELLED: { dot: "bg-[#A8A49A]", badge: "bg-[#F1F0EB] text-[#6B6A65]" },
};

export function ListingStatusBadge({ listing }: { listing: ApiFoodListing }) {
  const tone = LISTING_STATUS_TONE[resolveListingStatus(listing)];
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 font-saveful-semibold text-xs", tone.badge)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", tone.dot)} aria-hidden />
      {getListingStatusLabel(listing)}
    </span>
  );
}

export function ListingCard({ listing, cancelling, onViewItems, onCancel, onEdit }: Props) {
  const animal = getListingAudience(listing) === "animal";
  const status = resolveListingStatus(listing);
  const active = isListingActive(listing);
  const partial = status === "PARTIAL";
  const totalKg = getTotalKg(listing);
  const claimedKg = getClaimedKg(listing);
  const itemCount = listing.foodItems?.length ?? 0;
  const instructions = buildInstructions(listing);

  const dateLabel =
    status === "COLLECTED" ? "Collected" : status === "CLAIMED" ? "Claimed" : status === "EXPIRED" ? "Expired" : "Pickup dates";
  const dateValue =
    status === "COLLECTED"
      ? formatCollectedOn(listing)
      : status === "CLAIMED"
        ? formatClaimedOn(listing)
        : status === "EXPIRED"
          ? formatExpiredOn(listing)
          : formatPickupDateRange(listing.pickupFromTime, listing.pickupByTime);

  return (
    <article className={cn(surface, "flex min-w-0 flex-col")}>
      <header className="flex items-start gap-3 p-4 sm:px-5">
        <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", animal ? "bg-[#FDF1E4]" : "bg-[#EEF5F1]")}>
          <ListingIcon src={animal ? LISTING_ICONS.animals : LISTING_ICONS.people} className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-saveful-semibold text-[15px] text-[#1A1A1B]">{listingTitle(listing)}</h3>
          <p className="mt-0.5 font-saveful text-[13px] text-[#6B6A65]">
            {animal ? "For animals" : "For people"}
            {totalKg > 0 ? ` · ${formatKg(totalKg)} kg` : ""}
            {itemCount > 0 ? ` · ${itemCount} ${itemCount === 1 ? "item" : "items"}` : ""}
          </p>
        </div>
        <ListingStatusBadge listing={listing} />
      </header>

      {partial && totalKg > 0 ? (
        <button type="button" onClick={onViewItems} className="mx-4 mb-3 flex flex-col gap-1.5 text-left sm:mx-5">
          <span className="flex items-baseline justify-between gap-2 font-saveful text-xs text-[#6B6A65]">
            <span>
              <span className="font-saveful-semibold text-[#1A1A1B]">{formatKg(claimedKg)} kg claimed</span> of {formatKg(totalKg)} kg
            </span>
            <span>{formatKg(getRemainingKg(listing))} kg left</span>
          </span>
          <span className="flex h-1.5 overflow-hidden rounded-full bg-[#F1F0EB]">
            <span className="h-full rounded-full bg-[#C98A12]" style={{ width: `${Math.min(100, (claimedKg / totalKg) * 100)}%` }} />
          </span>
        </button>
      ) : null}

      <dl className="grid grid-cols-2 border-y border-[#ECE9E1] bg-[#FBFAF7] sm:grid-cols-3">
        <Meta label={dateLabel} value={dateValue} />
        <Meta
          label={status === "COLLECTED" ? "Impact" : "Pickup time"}
          value={status === "COLLECTED" ? getImpactText(listing) : formatPickupTime(listing.pickupFromTime, listing.pickupByTime)}
        />
        <div className="col-span-2 flex items-center border-t border-[#ECE9E1] px-4 py-3 sm:col-span-1 sm:border-l sm:border-t-0 sm:px-5">
          <button
            type="button"
            onClick={onViewItems}
            className="inline-flex items-center gap-1 font-saveful-semibold text-sm text-saveful-green hover:underline"
          >
            {partial ? "Claim breakdown" : "View items"}
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </dl>

      {active ? (
        <div className="mt-auto flex flex-col gap-3 p-4 sm:px-5">
          {instructions !== "No special instructions" ? (
            <p className="flex items-start gap-2 font-saveful text-[13px] leading-snug text-[#4F4E4A]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8A877F]" />
              {instructions}
            </p>
          ) : null}
          {onEdit || onCancel ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-saveful text-xs text-[#8A877F]">{animal ? "Nearby farms have been notified" : "Nearby charities have been notified"}</p>
              <div className="flex gap-2">
                {onEdit ? (
                  <button
                    type="button"
                    onClick={onEdit}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#D6D2C8] bg-white px-3 font-saveful-semibold text-[13px] text-[#1A1A1B] transition hover:bg-[#F6F5F1]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </button>
                ) : null}
                {onCancel ? (
                  <button
                    type="button"
                    disabled={cancelling}
                    onClick={onCancel}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#EBC9C4] bg-white px-3 font-saveful-semibold text-[13px] text-[#B42318] transition hover:bg-[#FDF3F2] disabled:opacity-50"
                  >
                    <X className="h-3.5 w-3.5" />
                    {cancelling ? "Cancelling…" : "Cancel listing"}
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 px-4 py-3 even:border-l even:border-[#ECE9E1] sm:px-5">
      <dt className="font-saveful text-xs text-[#6B6A65]">{label}</dt>
      <dd className="mt-0.5 truncate font-saveful-semibold text-sm text-[#1A1A1B]">{value}</dd>
    </div>
  );
}
