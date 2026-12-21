/**
 * PF4 test data from docs/savers/contracts/fixtures/admin/*.json (PB2, S6, S11). The generated fixtures write
 * "<iso>" / "<orderId>" placeholders for volatile values; `real()` swaps them for fixed values so screens can
 * format them. Lists have no fixture: they are `{ rows, pagination }` (CONTRACT §E) around the fixture rows.
 */
import businessSuspend from "@/docs/savers/contracts/fixtures/admin/business-suspend.json";
import issuePropose from "@/docs/savers/contracts/fixtures/admin/issue-propose.json";
import listingRemove from "@/docs/savers/contracts/fixtures/admin/listing-remove.json";
import marketSettings from "@/docs/savers/contracts/fixtures/admin/market-settings.json";
import market from "@/docs/savers/contracts/fixtures/admin/market.json";
import orderDetail from "@/docs/savers/contracts/fixtures/admin/order-detail.json";
import outboxReplay from "@/docs/savers/contracts/fixtures/admin/outbox-replay.json";
import overview from "@/docs/savers/contracts/fixtures/admin/overview.json";
import recall from "@/docs/savers/contracts/fixtures/admin/recall.json";
import type { ConfiguredMarket } from "@/components/savers/admin/marketKit";
import type {
  AdminBusinessRow,
  AdminIssueRow,
  AdminListingRow,
  AdminMarketRow,
  AdminOrderDetail,
  AdminOutboxItem,
  AdminOverview,
  MarketSettingsResponse,
  RecallResponse,
} from "@/lib/saversTypes";

export const ISO = "2026-12-01T03:00:00.000Z";

export function real<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value)
      .replaceAll('"<iso>"', JSON.stringify(ISO))
      .replaceAll('"<orderId>"', '"ord_cmx1"')
      .replaceAll('"<issueId>"', '"iss_cmx1"')
      .replaceAll('"<listingId>"', '"lst_cmx1"'),
  ) as T;
}

export const page = <Row>(rows: Row[]) => ({
  rows,
  pagination: { page: 1, pageSize: 25, total: rows.length, totalPages: 1 },
});

const { listingsChanged: _changed, ...suspendedRow } = real(businessSuspend.response200);
void _changed;
export const SUSPENDED_BUSINESS = suspendedRow as AdminBusinessRow;
export const ACTIVE_BUSINESS: AdminBusinessRow = {
  ...SUSPENDED_BUSINESS,
  status: "ACTIVE",
  suspendedAt: null,
  suspendedReason: null,
  liveListings: 2,
};
export const SUSPEND_RESPONSE = real(businessSuspend.response200) as AdminBusinessRow & { listingsChanged: number };

export const REMOVED_LISTING = real(listingRemove.response200.listing) as AdminListingRow;
export const LIVE_LISTING: AdminListingRow = { ...REMOVED_LISTING, status: "LIVE", remaining: 3 };
export const REMOVE_RESPONSE = real(listingRemove.response200) as { listing: AdminListingRow; cancelledOrders: number };

export const ORDER = real(orderDetail.response200) as AdminOrderDetail;
export const REPLAY = outboxReplay;
export const REPLAY_RESPONSE = outboxReplay.response200 as AdminOutboxItem;

export const PROPOSED_ISSUE = real(issuePropose.response200) as AdminIssueRow;
export const OPEN_ISSUE: AdminIssueRow = {
  ...PROPOSED_ISSUE,
  status: "AWAITING_ADMIN",
  proposedRefundMinor: null,
  proposedAt: null,
};

/** A market with settings in effect (the fixture always has `current`). */
export const MARKET = market.response200 as ConfiguredMarket;
export const MARKET_ROW: AdminMarketRow = {
  code: MARKET.code,
  name: MARKET.name,
  currency: MARKET.currency,
  timezone: MARKET.timezone,
  status: MARKET.status,
  currentVersionId: MARKET.current.versionId,
  currentEffectiveFrom: MARKET.current.effectiveFrom,
  scheduledChanges: 0,
};
export const MARKET_SAVE = real(marketSettings.response201) as MarketSettingsResponse;

export const OVERVIEW = overview.response200 as AdminOverview;
export const RECALL = recall.response200 as RecallResponse;
