"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Handshake, History, List, Truck, type LucideIcon } from "lucide-react";
import { AdminSection, StatusPill } from "@/components/admin/AdminChrome";
import {
  CONNECTION_STATUSES,
  ConnectionDetail,
  ConnectionStatusPill,
  PartyCell,
  ReplyCell,
  formatDateTime,
} from "@/components/admin/AdminConnections";
import { getAdminConnectionsSummary, type AdminConnectionRow } from "@/lib/api";
import {
  AdminCollectionPanel,
  AdminListingPanel,
  collectionChipStatus,
  listingChipStatus,
  listingPillStatus,
  pickupWindow,
} from "@/components/admin/AdminRecordPanels";
import type { AdminCollection, AdminListing } from "@/lib/admin";
import { auditEntryConcernsSite, listAllAdminAudit, useAdminAuditVersion, type AdminAuditEntry } from "@/lib/adminAudit";
import { formatKg } from "@/lib/impact";
import { cn } from "@/lib/utils";

const PAGE_TABS = [
  { id: "all", label: "All activity" },
  { id: "listings", label: "Listings" },
  { id: "collections", label: "Collections" },
  { id: "connections", label: "Connections" },
] as const;

type ConnectionStatusFilter = "all" | (typeof CONNECTION_STATUSES)[number]["id"];

/** Every connection request this site sent or received, in any status (pending, declined, expired…). */
function useSiteConnections(orgId: string, siteId: string) {
  const [rows, setRows] = useState<AdminConnectionRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    if (/^\d+$/.test(orgId)) params.set("organisationId", orgId);
    getAdminConnectionsSummary(params)
      .then((data) => {
        if (cancelled) return;
        const id = Number(siteId);
        setRows(data.connections.filter((row) => row.donor.siteId === id || row.receiver.siteId === id));
        setError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Connections could not be loaded.");
      });
    return () => {
      cancelled = true;
    };
  }, [orgId, siteId]);
  return { rows, error };
}

const LISTING_STATUSES = [
  { id: "all", label: "All" },
  { id: "ACTIVE", label: "Active" },
  { id: "CLAIMED", label: "Claimed" },
  { id: "COLLECTED", label: "Collected" },
  { id: "EXPIRED", label: "Expired" },
  { id: "CANCELLED", label: "Cancelled" },
] as const;

const COLLECTION_STATUSES = [
  { id: "all", label: "All" },
  { id: "PENDING", label: "Pending" },
  { id: "CONFIRMED", label: "Confirmed" },
  { id: "COLLECTED", label: "Collected" },
  { id: "CANCELLED", label: "Cancelled" },
] as const;

export function AdminSiteActivity({
  siteId,
  orgId,
  siteName,
  query = "",
  listings,
  collections,
}: {
  siteId: string;
  orgId: string;
  siteName: string;
  query?: string;
  listings: AdminListing[];
  collections: AdminCollection[];
}) {
  const [tab, setTab] = useState<(typeof PAGE_TABS)[number]["id"]>("all");
  const connections = useSiteConnections(orgId, siteId);
  useAdminAuditVersion();
  const auditEntries = listAllAdminAudit().filter((row) => auditEntryConcernsSite(row, siteId));
  const timeline = buildTimeline({ siteId, listings, collections, connections: connections.rows ?? [], audit: auditEntries });
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatusFilter>("all");
  const [openConnectionId, setOpenConnectionId] = useState<number | null>(null);
  const [listingStatus, setListingStatus] = useState<(typeof LISTING_STATUSES)[number]["id"]>("all");
  const [collectionStatus, setCollectionStatus] = useState<(typeof COLLECTION_STATUSES)[number]["id"]>("all");
  const [openListingId, setOpenListingId] = useState<string | null>(null);
  const [openCollectionId, setOpenCollectionId] = useState<string | null>(null);

  const listingCounts = useMemo(() => {
    const counts: Record<string, number> = { all: listings.length };
    for (const item of LISTING_STATUSES) {
      if (item.id === "all") continue;
      counts[item.id] = listings.filter((row) => listingChipStatus(row) === item.id).length;
    }
    return counts;
  }, [listings]);

  const collectionCounts = useMemo(() => {
    const counts: Record<string, number> = { all: collections.length };
    for (const item of COLLECTION_STATUSES) {
      if (item.id === "all") continue;
      counts[item.id] = collections.filter((row) => collectionChipStatus(row) === item.id).length;
    }
    return counts;
  }, [collections]);

  const visibleListings =
    listingStatus === "all" ? listings : listings.filter((row) => listingChipStatus(row) === listingStatus);
  const visibleCollections =
    collectionStatus === "all" ? collections : collections.filter((row) => collectionChipStatus(row) === collectionStatus);

  const connectionRows = connections.rows ?? [];
  if (!listings.length && !collections.length && !auditEntries.length && connections.rows && !connectionRows.length && !connections.error) {
    return <p className="font-saveful text-sm text-gray-500">No listings, collections or connection requests recorded for this site yet.</p>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {PAGE_TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cn(
              "h-8 rounded-lg px-3 font-saveful-semibold text-xs transition",
              tab === item.id ? "bg-saveful-green text-white" : "bg-[#F7F6F2] text-gray-600 hover:bg-[#EFEDE6]",
            )}
          >
            {item.label}
            {item.id === "all" ? ` · ${timeline.length}` : null}
            {item.id === "listings" ? ` · ${listings.length}` : null}
            {item.id === "collections" ? ` · ${collections.length}` : null}
            {item.id === "connections" ? ` · ${connections.rows ? connectionRows.length : "…"}` : null}
          </button>
        ))}
      </div>

      {tab === "all" ? (
        <AllActivity
          events={timeline}
          loadingConnections={!connections.rows && !connections.error}
          onOpen={(event) => {
            if (event.kind === "listing") {
              setListingStatus("all");
              setOpenListingId(event.refId);
              setTab("listings");
            } else if (event.kind === "collection") {
              setCollectionStatus("all");
              setOpenCollectionId(event.refId);
              setTab("collections");
            } else if (event.kind === "connection") {
              setConnectionStatus("all");
              setOpenConnectionId(Number(event.refId));
              setTab("connections");
            }
          }}
        />
      ) : tab === "connections" ? (
        <Connections
          siteId={siteId}
          query={query}
          rows={connections.rows}
          error={connections.error}
          status={connectionStatus}
          onStatus={setConnectionStatus}
          openId={openConnectionId}
          onToggle={setOpenConnectionId}
        />
      ) : tab === "listings" ? (
        <Listings
          siteName={siteName}
          listings={visibleListings}
          counts={listingCounts}
          status={listingStatus}
          onStatus={setListingStatus}
          openId={openListingId}
          onToggle={setOpenListingId}
        />
      ) : (
        <Collections
          siteName={siteName}
          rows={visibleCollections}
          counts={collectionCounts}
          status={collectionStatus}
          onStatus={setCollectionStatus}
          openId={openCollectionId}
          onToggle={setOpenCollectionId}
        />
      )}
    </div>
  );
}

function Listings({
  siteName,
  listings,
  counts,
  status,
  onStatus,
  openId,
  onToggle,
}: {
  siteName: string;
  listings: AdminListing[];
  counts: Record<string, number>;
  status: (typeof LISTING_STATUSES)[number]["id"];
  onStatus: (next: (typeof LISTING_STATUSES)[number]["id"]) => void;
  openId: string | null;
  onToggle: (id: string | null) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {LISTING_STATUSES.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onStatus(item.id)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 font-saveful-semibold text-xs transition",
              status === item.id ? "bg-saveful-green text-white" : "bg-[#F7F6F2] text-gray-600 hover:bg-[#EFEDE6]",
            )}
          >
            {item.label}
            <span className={cn("tabular-nums", status === item.id ? "text-white/80" : "text-gray-400")}>
              {counts[item.id] ?? 0}
            </span>
          </button>
        ))}
      </div>

      <AdminSection title="Listings" action={<span className="font-saveful text-xs text-gray-500">{listings.length}</span>}>
        {listings.length === 0 ? (
          <p className="px-3.5 py-8 text-center font-saveful text-sm text-gray-500">No listings in this status.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {listings.map((listing) => {
              const open = openId === listing.id;
              return (
                <article key={listing.id} className={cn(open && "bg-[#FAF7F0]/70")}>
                  <button
                    type="button"
                    onClick={() => onToggle(open ? null : listing.id)}
                    className="grid w-full grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto_auto_auto] items-center gap-3 px-3.5 py-3 text-left hover:bg-[#FAF7F0] sm:gap-4"
                  >
                    <div className="min-w-0">
                      <p className="font-saveful-semibold text-sm text-gray-900">{listing.code}</p>
                      <p className="truncate font-saveful text-xs text-gray-500">{listing.food}</p>
                    </div>
                    <div className="hidden min-w-0 sm:block">
                      <p className="truncate font-saveful text-sm text-gray-800">{siteName}</p>
                      <p className="truncate font-saveful text-[11px] text-gray-400">{listing.pickupAddress || "—"}</p>
                    </div>
                    <p className="hidden font-saveful text-xs text-gray-500 lg:block">
                      {pickupWindow(listing.pickupFromTime, listing.pickupByTime)}
                    </p>
                    <p className="font-saveful-semibold text-sm tabular-nums text-gray-800">{formatKg(listing.quantityKg)}</p>
                    <span className="flex items-center justify-end gap-2">
                      <StatusPill status={listingPillStatus(listing)} />
                      <ChevronDown className={cn("h-4 w-4 text-gray-400 transition", open && "rotate-180")} />
                    </span>
                  </button>
                  {open ? (
                    <div className="border-t border-gray-100 px-3.5 py-3.5">
                      <AdminListingPanel listing={listing} siteName={siteName} />
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </AdminSection>
    </div>
  );
}

function Collections({
  siteName,
  rows,
  counts,
  status,
  onStatus,
  openId,
  onToggle,
}: {
  siteName: string;
  rows: AdminCollection[];
  counts: Record<string, number>;
  status: (typeof COLLECTION_STATUSES)[number]["id"];
  onStatus: (next: (typeof COLLECTION_STATUSES)[number]["id"]) => void;
  openId: string | null;
  onToggle: (id: string | null) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {COLLECTION_STATUSES.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onStatus(item.id)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 font-saveful-semibold text-xs transition",
              status === item.id ? "bg-saveful-green text-white" : "bg-[#F7F6F2] text-gray-600 hover:bg-[#EFEDE6]",
            )}
          >
            {item.label}
            <span className={cn("tabular-nums", status === item.id ? "text-white/80" : "text-gray-400")}>
              {counts[item.id] ?? 0}
            </span>
          </button>
        ))}
      </div>

      <AdminSection title="Collections" action={<span className="font-saveful text-xs text-gray-500">{rows.length}</span>}>
        {rows.length === 0 ? (
          <p className="px-3.5 py-8 text-center font-saveful text-sm text-gray-500">No collections in this status.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {rows.map((row) => {
              const open = openId === row.id;
              return (
                <article key={row.id} className={cn(open && "bg-[#FAF7F0]/70")}>
                  <button
                    type="button"
                    onClick={() => onToggle(open ? null : row.id)}
                    className="grid w-full grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto_auto_auto] items-center gap-3 px-3.5 py-3 text-left hover:bg-[#FAF7F0] sm:gap-4"
                  >
                    <div className="min-w-0">
                      <p className="font-saveful-semibold text-sm text-gray-900">{row.recipientName}</p>
                      <p className="truncate font-saveful text-xs text-gray-500">{row.food}</p>
                    </div>
                    <div className="hidden min-w-0 sm:block">
                      <p className="truncate font-saveful text-sm text-gray-800">{row.siteName || siteName}</p>
                      <p className="truncate font-saveful text-[11px] text-gray-400">{row.pickupAddress || "—"}</p>
                    </div>
                    <p className="hidden font-saveful text-xs text-gray-500 lg:block">
                      {pickupWindow(row.pickupFromTime, row.pickupByTime)}
                    </p>
                    <p className="font-saveful-semibold text-sm tabular-nums text-gray-800">{formatKg(row.quantityKg)}</p>
                    <span className="flex items-center justify-end gap-2">
                      <StatusPill status={collectionChipStatus(row)} />
                      <ChevronDown className={cn("h-4 w-4 text-gray-400 transition", open && "rotate-180")} />
                    </span>
                  </button>
                  {open ? (
                    <div className="border-t border-gray-100 px-3.5 py-3.5">
                      <AdminCollectionPanel row={row} siteName={siteName} />
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </AdminSection>
    </div>
  );
}

function Connections({
  siteId,
  query,
  rows,
  error,
  status,
  onStatus,
  openId,
  onToggle,
}: {
  siteId: string;
  query: string;
  rows: AdminConnectionRow[] | null;
  error: string | null;
  status: ConnectionStatusFilter;
  onStatus: (next: ConnectionStatusFilter) => void;
  openId: number | null;
  onToggle: (id: number | null) => void;
}) {
  if (error) {
    return <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 font-saveful text-sm text-red-700">{error}</p>;
  }
  if (!rows) {
    return <p className="px-1 py-6 font-saveful text-sm text-gray-500">Loading connection requests…</p>;
  }
  const filters: { id: ConnectionStatusFilter; label: string }[] = [{ id: "all", label: "All" }, ...CONNECTION_STATUSES];
  const count = (id: ConnectionStatusFilter) => (id === "all" ? rows.length : rows.filter((row) => row.status === id).length);
  const visible = status === "all" ? rows : rows.filter((row) => row.status === status);
  const id = Number(siteId);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {filters.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onStatus(item.id)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 font-saveful-semibold text-xs transition",
              status === item.id ? "bg-saveful-green text-white" : "bg-[#F7F6F2] text-gray-600 hover:bg-[#EFEDE6]",
            )}
          >
            {item.label}
            <span className={cn("tabular-nums", status === item.id ? "text-white/80" : "text-gray-400")}>{count(item.id)}</span>
          </button>
        ))}
      </div>

      <AdminSection title="Connection requests" action={<span className="font-saveful text-xs text-gray-500">{visible.length}</span>}>
        {visible.length === 0 ? (
          <p className="px-3.5 py-8 text-center font-saveful text-sm text-gray-500">
            {rows.length === 0 ? "This site has not sent or received any connection requests." : "No connection requests in this status."}
          </p>
        ) : (
          <div className="divide-y divide-gray-100">
            {visible.map((row) => {
              const open = openId === row.id;
              const sent = row.donor.siteId === id;
              const other = sent ? row.receiver : row.donor;
              return (
                <article key={row.id} className={cn(open && "bg-[#FAF7F0]/70")}>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => onToggle(open ? null : row.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onToggle(open ? null : row.id);
                      }
                    }}
                    className="grid w-full cursor-pointer grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-3 px-3.5 py-3 text-left hover:bg-[#FAF7F0] sm:gap-4"
                  >
                    <div className="min-w-0">
                      <p className="font-saveful text-[11px] uppercase tracking-[0.12em] text-gray-400">
                        {sent ? "Request sent to" : "Request from"}
                      </p>
                      <PartyCell party={other} query={query} />
                    </div>
                    <div className="hidden min-w-0 font-saveful text-sm text-gray-800 sm:block">
                      {formatDateTime(row.createdAt)}
                      <p className="truncate font-saveful text-[11px] text-gray-400">
                        {row.invitedBy ? `by ${row.invitedBy.name}` : "Requested"}
                      </p>
                    </div>
                    <div className="hidden min-w-0 font-saveful text-sm text-gray-800 lg:block">
                      <ReplyCell row={row} />
                    </div>
                    <span className="flex items-center justify-end gap-2">
                      <ConnectionStatusPill status={row.status} />
                      <ChevronDown className={cn("h-4 w-4 text-gray-400 transition", open && "rotate-180")} />
                    </span>
                  </div>
                  {open ? (
                    <div className="border-t border-gray-100 px-3.5 py-3.5">
                      <ConnectionDetail row={row} periodLower="all time" />
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </AdminSection>
    </div>
  );
}

// ─── All activity ──────────────────────────────────────────────────────────────

type TimelineKind = "listing" | "collection" | "connection" | "change";

type TimelineEvent = {
  id: string;
  kind: TimelineKind;
  /** Record to open when the row is clicked (listing, collection or connection id). */
  refId: string;
  at: string;
  title: string;
  detail: string;
  actor?: string;
  status?: string;
};

const TIMELINE_KINDS: { id: "all" | TimelineKind; label: string; icon?: LucideIcon }[] = [
  { id: "all", label: "All" },
  { id: "listing", label: "Listings", icon: List },
  { id: "collection", label: "Collections", icon: Truck },
  { id: "connection", label: "Connections", icon: Handshake },
  { id: "change", label: "Changes", icon: History },
];

const TIMELINE_DAY = new Intl.DateTimeFormat("en-AU", {
  timeZone: "Australia/Sydney",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});

const TIMELINE_TIME = new Intl.DateTimeFormat("en-AU", {
  timeZone: "Australia/Sydney",
  hour: "numeric",
  minute: "2-digit",
});

function validDate(value: string | null | undefined): value is string {
  return Boolean(value) && !Number.isNaN(new Date(value as string).getTime());
}

function buildTimeline(input: {
  siteId: string;
  listings: AdminListing[];
  collections: AdminCollection[];
  connections: AdminConnectionRow[];
  audit: AdminAuditEntry[];
}): TimelineEvent[] {
  const events: TimelineEvent[] = [];
  const siteNumber = Number(input.siteId);

  for (const listing of input.listings) {
    if (!validDate(listing.createdAt)) continue;
    events.push({
      id: `listing-${listing.id}`,
      kind: "listing",
      refId: listing.id,
      at: listing.createdAt,
      title: "Listing published",
      detail: [listing.code, listing.food, formatKg(listing.quantityKg)].filter(Boolean).join(" · "),
      status: listingPillStatus(listing),
    });
  }

  for (const row of input.collections) {
    const chip = collectionChipStatus(row);
    const at = chip === "COLLECTED" && validDate(row.collectedAt) ? row.collectedAt : row.occurredAt;
    if (!validDate(at)) continue;
    const who = row.recipientName || "a recipient";
    events.push({
      id: `collection-${row.id}`,
      kind: "collection",
      refId: row.id,
      at,
      title:
        chip === "COLLECTED"
          ? `Collected by ${who}`
          : chip === "CANCELLED"
            ? `Collection by ${who} cancelled`
            : chip === "CONFIRMED"
              ? `Pickup confirmed with ${who}`
              : `Claimed by ${who}`,
      detail: [row.code, row.food, formatKg(row.quantityKg)].filter(Boolean).join(" · "),
      actor: row.driverName ?? undefined,
      status: chip,
    });
  }

  for (const row of input.connections) {
    const sent = row.donor.siteId === siteNumber;
    const other = sent ? row.receiver : row.donor;
    const otherLabel = other.siteName && other.siteName !== other.orgName ? `${other.orgName} (${other.siteName})` : other.orgName;
    const base = { kind: "connection" as const, refId: String(row.id), status: row.status };
    if (validDate(row.createdAt)) {
      events.push({
        ...base,
        id: `connection-${row.id}-sent`,
        at: row.createdAt,
        title: sent ? `Connection request sent to ${otherLabel}` : `Connection request received from ${otherLabel}`,
        detail: row.typicalSurplus ? `Usual food: ${row.typicalSurplus}` : "Regular pickup request",
        actor: row.invitedBy?.name,
      });
    }
    if (validDate(row.respondedAt)) {
      const declined = row.status === "DECLINED";
      events.push({
        ...base,
        id: `connection-${row.id}-reply`,
        at: row.respondedAt,
        title: `${declined ? "Request declined" : "Request accepted"} by ${row.receiver.orgName}`,
        detail: `Connection with ${otherLabel}`,
        actor: row.respondedBy?.name,
      });
    }
    if (row.status === "EXPIRED" && validDate(row.invitationExpiresAt)) {
      events.push({
        ...base,
        id: `connection-${row.id}-expired`,
        at: row.invitationExpiresAt,
        title: "Request expired with no reply",
        detail: `Connection with ${otherLabel}`,
      });
    }
    if (validDate(row.endedAt)) {
      events.push({
        ...base,
        id: `connection-${row.id}-ended`,
        at: row.endedAt,
        title: "Connection ended",
        detail: `Connection with ${otherLabel}`,
        actor: row.endedBy?.name,
      });
    }
  }

  for (const entry of input.audit) {
    if (!validDate(entry.at)) continue;
    events.push({
      id: `change-${entry.id}`,
      kind: "change",
      refId: entry.entityId,
      at: entry.at,
      title: entry.action,
      detail: entry.detail || entry.entity,
      actor: entry.actor,
    });
  }

  return events.sort((a, b) => b.at.localeCompare(a.at));
}

function AllActivity({
  events,
  loadingConnections,
  onOpen,
}: {
  events: TimelineEvent[];
  loadingConnections: boolean;
  onOpen: (event: TimelineEvent) => void;
}) {
  const [kind, setKind] = useState<"all" | TimelineKind>("all");
  const visible = kind === "all" ? events : events.filter((event) => event.kind === kind);
  const count = (id: "all" | TimelineKind) => (id === "all" ? events.length : events.filter((event) => event.kind === id).length);

  const days: { day: string; rows: TimelineEvent[] }[] = [];
  for (const event of visible) {
    const day = TIMELINE_DAY.format(new Date(event.at));
    const last = days[days.length - 1];
    if (last && last.day === day) last.rows.push(event);
    else days.push({ day, rows: [event] });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {TIMELINE_KINDS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setKind(item.id)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 font-saveful-semibold text-xs transition",
              kind === item.id ? "bg-saveful-green text-white" : "bg-[#F7F6F2] text-gray-600 hover:bg-[#EFEDE6]",
            )}
          >
            {item.label}
            <span className={cn("tabular-nums", kind === item.id ? "text-white/80" : "text-gray-400")}>{count(item.id)}</span>
          </button>
        ))}
      </div>

      <AdminSection
        title="All activity"
        action={
          <span className="font-saveful text-xs text-gray-500">
            {loadingConnections ? "Loading connections…" : `${visible.length} events`}
          </span>
        }
      >
        {visible.length === 0 ? (
          <p className="px-3.5 py-8 text-center font-saveful text-sm text-gray-500">
            {loadingConnections ? "Loading activity…" : "No activity of this kind for this site yet."}
          </p>
        ) : (
          <div className="divide-y divide-gray-100">
            {days.map((group) => (
              <section key={group.day}>
                <h3 className="bg-[#FAF8F3] px-3.5 py-1.5 font-saveful-semibold text-[11px] uppercase tracking-[0.12em] text-gray-500">
                  {group.day}
                </h3>
                <ul className="divide-y divide-gray-50">
                  {group.rows.map((event) => {
                    const Icon = TIMELINE_KINDS.find((item) => item.id === event.kind)?.icon ?? History;
                    const clickable = event.kind !== "change";
                    const body = (
                      <>
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-saveful-green/10 text-saveful-green">
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-saveful-semibold text-sm text-gray-900">{event.title}</span>
                          <span className="block truncate font-saveful text-xs text-gray-500">
                            {event.detail}
                            {event.actor ? ` · by ${event.actor}` : ""}
                          </span>
                        </span>
                        <span className="hidden shrink-0 font-saveful text-xs tabular-nums text-gray-400 sm:block">
                          {TIMELINE_TIME.format(new Date(event.at))}
                        </span>
                        {event.status ? (
                          <span className="hidden shrink-0 md:block">
                            {event.kind === "connection" ? (
                              <ConnectionStatusPill status={event.status} />
                            ) : (
                              <StatusPill status={event.status} />
                            )}
                          </span>
                        ) : null}
                      </>
                    );
                    return (
                      <li key={event.id}>
                        {clickable ? (
                          <button
                            type="button"
                            onClick={() => onOpen(event)}
                            className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-[#FAF7F0]"
                          >
                            {body}
                          </button>
                        ) : (
                          <div className="flex items-center gap-3 px-3.5 py-2.5">{body}</div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </AdminSection>
    </div>
  );
}
