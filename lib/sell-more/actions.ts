/**
 * The `actions[]` words (CONTRACT §A: "Everything a person can do next is in `actions[]`").
 *
 * The contract does not list the words, so this file is the only place that knows them. Each action is named after its
 * route, in capitals; the other spellings are accepted too. The same list as the business app
 * (`src/services/sellMore/actions.ts`): when svforb settles the words, change only this list.
 */
const WORDS = {
  // Setup
  EDIT_SETUP: ["EDIT_SETUP", "EDIT", "SAVE"],
  SUBMIT_SETUP: ["SUBMIT_SETUP", "SUBMIT"],
  SAVE_CARD: ["SAVE_CARD", "CARD"],
  MANAGE_MEMBERS: ["MANAGE_MEMBERS", "MEMBERS"],
  // Home
  LIST_STOCK: ["LIST_STOCK", "CREATE_LISTING", "SELL"],
  // Lots and listings
  EDIT: ["EDIT", "UPDATE"],
  DELETE: ["DELETE"],
  CREATE_LISTING: ["CREATE_LISTING", "LIST", "LIST_STOCK"],
  PUBLISH: ["PUBLISH"],
  PAUSE: ["PAUSE"],
  RESUME: ["RESUME"],
  END: ["END"],
  WHOLE_LOT_PRICE: ["WHOLE_LOT_PRICE", "SET_WHOLE_LOT_PRICE", "CONFIRM_PRICE"],
  LEFTOVER: ["LEFTOVER", "WHATS_LEFT", "HANDLE_LEFTOVER"],
  // Marketplace
  BUY_NOW: ["BUY_NOW", "BUY"],
  OFFER: ["OFFER", "MAKE_OFFER"],
  QUESTION: ["QUESTION", "ASK_QUESTION", "ASK"],
  FLAG_SAVING: ["FLAG_SAVING"],
  // Offers
  ACCEPT: ["ACCEPT"],
  COUNTER: ["COUNTER"],
  DECLINE: ["DECLINE"],
  WITHDRAW: ["WITHDRAW"],
  // Conversations
  REPLY: ["REPLY", "MESSAGE", "SEND", "SEND_MESSAGE"],
  // Orders
  CONFIRM: ["CONFIRM"],
  INVOICE: ["INVOICE", "ADD_INVOICE", "UPLOAD_INVOICE", "REPLACE_INVOICE"],
  COLLECTED: ["COLLECTED", "MARK_COLLECTED"],
  DISPATCHED: ["DISPATCHED", "MARK_DISPATCHED"],
  DELIVERED: ["DELIVERED", "MARK_DELIVERED"],
  RETURNS: ["RETURNS", "RECORD_RETURNS"],
  RECEIVE: ["RECEIVE", "CONFIRM_DELIVERY"],
  REJECT: ["REJECT", "REJECT_DELIVERY"],
  CANCEL: ["CANCEL"],
  MESSAGE: ["MESSAGE", "REPLY", "SEND_MESSAGE"],
  RECALL: ["RECALL", "FLAG_RECALL"],
  // Recalls
  ACKNOWLEDGE: ["ACKNOWLEDGE"],
  ADD_UPDATE: ["ADD_UPDATE", "UPDATE", "UPDATES"],
  // Fees
  PAY_NOW: ["PAY_NOW", "PAY"],
  // Saveful admin (svforb SM2, SM5, SM8, SM11)
  APPROVE: ["APPROVE"],
  SUSPEND: ["SUSPEND"],
  UNSUSPEND: ["UNSUSPEND"],
  REMOVE: ["REMOVE"],
  HIDE: ["HIDE"],
  KEEP: ["KEEP"],
  RETRY: ["RETRY"],
  WAIVE: ["WAIVE"],
  CREDIT: ["CREDIT"],
} as const;

export type SellMoreAction = keyof typeof WORDS;

/** True when the server allows this action now. A missing list allows nothing. */
export function can(record: { actions?: readonly unknown[] | null } | null | undefined, action: SellMoreAction): boolean {
  const list = record?.actions;
  if (!Array.isArray(list)) return false;
  const words = WORDS[action] as readonly string[];
  return list.some((item: unknown) => {
    const word = typeof item === "string" ? item : (item as { key?: unknown } | null)?.key;
    return typeof word === "string" && words.includes(word.trim().toUpperCase());
  });
}
