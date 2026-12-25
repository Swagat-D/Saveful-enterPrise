/**
 * Account → Notifications: how the single notification types are grouped, and the words on the page. The same groups and
 * words as the business app (`src/components/account/notificationGroups.ts` there): change both together.
 * No client design: every string here is a [DRAFT] awaiting sign-off. The names of the Sell More types come from the server.
 */
import {
  CircleAlert,
  FileText,
  Info,
  Layers,
  MessagesSquare,
  Package,
  ShieldCheck,
  ShoppingBag,
  Tag,
  type LucideIcon,
} from "lucide-react";
import type { NotificationChannel, NotificationPreferences } from "@/lib/saversTypes";

export const notificationCopy = {
  title: "Notifications",
  intro: "Choose how we tell you about each area. Select one to change it.",
  savers: "Saveful Savers",
  sellMore: "Sell More",
  channels: { PUSH: "Push", EMAIL: "Email", BOTH: "Both", OFF: "Off" } as Record<NotificationChannel, string>,
  /** The types in the group don't all have the same setting. */
  custom: "Custom",
  customNote: "You chose different settings below. Picking one here changes them all.",
  customise: "Customise each one",
  hide: "Hide details",
  always: "Always on",
  alwaysNote: "You always get these by push and email.",
  saveFailed: "We couldn’t save that change. Please try again.",
  loadFailed: "We couldn’t load your notification settings.",
  retry: "Try again",
  saversTypes: {
    SAVERS_NEW_ORDER: "New orders",
    SAVERS_ORDER_CANCELLED: "Orders cancelled",
    SAVERS_WINDOW_STARTING: "Collection window starting",
    SAVERS_NO_SHOW: "No-shows",
    SAVERS_ISSUE_RAISED: "Customer issues",
    SAVERS_PAYOUT_FAILED: "Payout problems",
    SAVERS_LISTING_EXPIRING: "Listings about to end",
    SAVERS_VERIFICATION_CHANGED: "Verification changes",
    SAVERS_RECURRING_CONFIRM: "Repeat listings to confirm",
  } as Record<string, string>,
};

export type NotificationRow = { type: string; label: string; channel: NotificationChannel };
export type NotificationGroup = {
  key: string;
  title: string;
  about: string;
  icon: LucideIcon;
  rows: NotificationRow[];
  /** Always sent: shown, but without a choice. */
  locked?: true;
};

type Definition = { key: string; title: string; about: string; icon: LucideIcon; types: string[] };

const SAVERS_GROUPS: Definition[] = [
  {
    key: "savers-orders",
    title: "Orders and collections",
    about: "New and cancelled orders, collections and no-shows",
    icon: ShoppingBag,
    types: ["SAVERS_NEW_ORDER", "SAVERS_ORDER_CANCELLED", "SAVERS_WINDOW_STARTING", "SAVERS_NO_SHOW"],
  },
  { key: "savers-listings", title: "Listings", about: "", icon: Tag, types: ["SAVERS_LISTING_EXPIRING", "SAVERS_RECURRING_CONFIRM"] },
  {
    key: "savers-problems",
    title: "Problems to fix",
    about: "",
    icon: CircleAlert,
    types: ["SAVERS_ISSUE_RAISED", "SAVERS_PAYOUT_FAILED", "SAVERS_VERIFICATION_CHANGED"],
  },
];

const SELL_MORE_GROUPS: Definition[] = [
  {
    key: "sell-more-orders",
    title: "Orders",
    about: "Requests, answers, cancellations and invoices",
    icon: FileText,
    types: [
      "SELL_MORE_ORDER_REQUESTED", "SELL_MORE_ORDER_CONFIRMED", "SELL_MORE_ORDER_DECLINED", "SELL_MORE_ORDER_EXPIRED",
      "SELL_MORE_ORDER_CANCELLED", "SELL_MORE_INVOICE_ADDED",
    ],
  },
  {
    key: "sell-more-offers",
    title: "Offers and messages",
    about: "New offers, prices, answers and messages",
    icon: MessagesSquare,
    types: [
      "SELL_MORE_OFFER_RECEIVED", "SELL_MORE_OFFER_COUNTERED", "SELL_MORE_OFFER_ACCEPTED", "SELL_MORE_OFFER_DECLINED",
      "SELL_MORE_OFFER_EXPIRED", "SELL_MORE_MESSAGE",
    ],
  },
  {
    key: "sell-more-deliveries",
    title: "Deliveries",
    about: "On their way, to check, late, confirmed or rejected",
    icon: Package,
    types: [
      "SELL_MORE_DISPATCHED", "SELL_MORE_DELIVERED", "SELL_MORE_CONFIRM_REMINDER", "SELL_MORE_DELIVERY_OVERDUE",
      "SELL_MORE_ORDER_COMPLETED", "SELL_MORE_REJECTED_DELIVERY",
    ],
  },
  {
    key: "sell-more-listings",
    title: "Listings and searches",
    about: "",
    icon: Layers,
    types: ["SELL_MORE_WHOLE_LOT_PRICE_NEEDED", "SELL_MORE_LISTING_ENDED", "SELL_MORE_SAVED_SEARCH"],
  },
];

/** Up to three types: name them, so nobody reads about something they never get. More: the short summary. */
function describe(rows: NotificationRow[], summary: string): string {
  if (rows.length > 3 && summary) return summary;
  return rows.map((r, i) => (i ? r.label.charAt(0).toLowerCase() + r.label.slice(1) : r.label)).join(", ");
}

function build(definitions: Definition[], rows: NotificationRow[]): NotificationGroup[] {
  return definitions.flatMap(({ types, ...group }) => {
    const mine = types.flatMap((type) => rows.filter((r) => r.type === type));
    return mine.length ? [{ ...group, about: describe(mine, group.about), rows: mine }] : [];
  });
}

export function saversGroups(prefs: NotificationPreferences): NotificationGroup[] {
  const rows = Object.entries(notificationCopy.saversTypes).map(([type, label]) => ({
    type,
    label,
    channel: (prefs.types as Record<string, NotificationChannel | undefined>)[type] ?? "PUSH",
  }));
  return build(SAVERS_GROUPS, rows);
}

/** Only what the server lists for this person. A type this app doesn't know yet gets its own group instead of disappearing. */
export function sellMoreGroups(prefs: NotificationPreferences): NotificationGroup[] {
  const all = prefs.sellMore ?? [];
  const open = all.filter((r) => !r.locked);
  const locked = all.filter((r) => r.locked);
  const known = new Set(SELL_MORE_GROUPS.flatMap((g) => g.types));
  const other = open.filter((r) => !known.has(r.type));
  const groups = build(SELL_MORE_GROUPS, open);
  if (other.length) {
    groups.push({ key: "sell-more-other", title: "Other", about: describe(other, "Everything else"), icon: Info, rows: other });
  }
  if (locked.length) {
    groups.push({
      key: "sell-more-always",
      title: "Important messages",
      about: describe(locked, "Recalls, unpaid fees and your approval"),
      icon: ShieldCheck,
      rows: locked,
      locked: true,
    });
  }
  return groups;
}

/** The one channel every type in the group has, or null when they differ. */
export function groupChannel(rows: NotificationRow[]): NotificationChannel | null {
  const first = rows[0]?.channel ?? null;
  return rows.every((r) => r.channel === first) ? first : null;
}
