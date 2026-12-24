/**
 * Collections (B11) live patching from socket events (CONTRACT §J.1). Lists are patched in place so the
 * screen reacts at once; counts are never recomputed here: the screen re-fetches right after an event
 * (and every 15 s while open), and the server's numbers replace the patch.
 */
import type { CollectionsView, SaversSocketEvents } from "@/lib/saversTypes";

export type CollectionsEvent =
  | { type: "order.created"; payload: SaversSocketEvents["order.created"] }
  | { type: "order.collected"; payload: SaversSocketEvents["order.collected"] }
  | { type: "order.cancelled"; payload: SaversSocketEvents["order.cancelled"] }
  | { type: "order.no_show"; payload: SaversSocketEvents["order.no_show"] };

export const COLLECTIONS_POLL_MS = 15_000;

function withoutOrder(view: CollectionsView, orderId: string): CollectionsView {
  return {
    ...view,
    awaiting: view.awaiting
      .map((g) => ({ ...g, orders: g.orders.filter((o) => o.orderId !== orderId) }))
      .filter((g) => g.orders.length > 0),
    afterWindow: {
      inGrace: view.afterWindow.inGrace.filter((o) => o.orderId !== orderId),
      noShows: view.afterWindow.noShows.filter((o) => o.orderId !== orderId),
    },
  };
}

export function applyCollectionsEvent(view: CollectionsView, event: CollectionsEvent): CollectionsView {
  switch (event.type) {
    case "order.collected": {
      const p = event.payload;
      const rest = withoutOrder(view, p.orderId);
      return {
        ...rest,
        justCollected: [
          { orderId: p.orderId, shortRef: p.shortRef, lines: p.lines, collectedAt: p.collectedAt, method: p.method },
          ...view.justCollected.filter((o) => o.orderId !== p.orderId),
        ],
      };
    }
    case "order.cancelled":
      return withoutOrder(view, event.payload.orderId);
    case "order.no_show": {
      const p = event.payload;
      const rest = withoutOrder(view, p.orderId);
      return {
        ...rest,
        afterWindow: {
          ...rest.afterWindow,
          noShows: [...rest.afterWindow.noShows, { orderId: p.orderId, shortRef: p.shortRef, lines: p.lines }],
        },
      };
    }
    case "order.created":
    default:
      return view;
  }
}
