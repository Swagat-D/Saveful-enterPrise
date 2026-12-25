/** Notifications for Savers and Sell More: Account page (business and enterprise) and Savers → Settings. */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotificationChoices } from "@/components/account/NotificationChoices";
import { notificationCopy as C, saversGroups, sellMoreGroups } from "@/lib/notificationGroups";
import { SAVERS_NOTIFICATION_TYPES, type NotificationChannel, type NotificationPreferences } from "@/lib/saversTypes";
import { API, server } from "@/test/msw/server";
import { apiError } from "@/test/savers/harness";

const flags = vi.hoisted(() => ({ savers: true, sellMore: true }));
vi.mock("@/lib/saversFlag", () => ({
  get SAVERS_ENABLED() {
    return flags.savers;
  },
  SAVERS_ADMIN_ONLY: false,
}));
vi.mock("@/lib/sellMoreFlag", () => ({
  get SELL_MORE_ENABLED() {
    return flags.sellMore;
  },
  SELL_MORE_ADMIN_ONLY: false,
}));

const URL = `${API}/savers/notification-preferences`;
const savers = (patch: Record<string, NotificationChannel> = {}) =>
  ({ ...Object.fromEntries(SAVERS_NOTIFICATION_TYPES.map((t) => [t, "PUSH"])), ...patch }) as NotificationPreferences["types"];
const row = (type: string, label: string, channel: NotificationChannel = "BOTH", locked = false) => ({ type, label, channel, locked });
const SELL_MORE = [row("SELL_MORE_OFFER_RECEIVED", "New offers"), row("SELL_MORE_MESSAGE", "Messages"), row("SELL_MORE_RECALL", "Recalls", "BOTH", true)];

const group = (title: string) => screen.getByRole("button", { name: new RegExp(`^${title}`) });
const pick = (label: string, channel: NotificationChannel) =>
  fireEvent.click(within(screen.getByRole("group", { name: label })).getByRole("button", { name: C.channels[channel] }));

/** Answers the page and records what it saves. */
function setup(prefs: NotificationPreferences, save: () => Response | Promise<Response> = () => HttpResponse.json(prefs)) {
  const bodies: unknown[] = [];
  let reads = 0;
  server.use(
    http.get(URL, () => {
      reads += 1;
      return HttpResponse.json(prefs);
    }),
    http.put(URL, async ({ request }) => {
      bodies.push(await request.json());
      return save();
    }),
  );
  return { bodies, reads: () => reads };
}

beforeEach(() => {
  flags.savers = true;
  flags.sellMore = true;
});

describe("groups", () => {
  it("every Savers type is in exactly one group", () => {
    const types = saversGroups({ types: savers() }).flatMap((g) => g.rows.map((r) => r.type));
    expect([...types].sort()).toEqual([...SAVERS_NOTIFICATION_TYPES].sort());
  });

  it("an unknown Sell More type is still shown, and always-on ones come last", () => {
    const groups = sellMoreGroups({ types: savers(), sellMore: [row("SELL_MORE_NEW_THING", "Something new"), ...SELL_MORE] });
    expect(groups.map((g) => g.title)).toEqual(["Offers and messages", "Other", "Important messages"]);
  });
});

describe("NotificationChoices", () => {
  it("one choice saves every type in the group, in one request", async () => {
    const s = setup({ types: savers(), sellMore: SELL_MORE });
    render(<NotificationChoices />);
    fireEvent.click(await screen.findByRole("button", { name: /^Offers and messages/ }));
    pick("Offers and messages", "EMAIL");
    expect(group("Offers and messages")).toHaveTextContent("Email");
    await waitFor(() => expect(s.bodies).toEqual([{ types: { SELL_MORE_OFFER_RECEIVED: "EMAIL", SELL_MORE_MESSAGE: "EMAIL" } }]));
  });

  it("different settings show as Custom; one type can be changed alone", async () => {
    const s = setup({ types: savers({ SAVERS_NO_SHOW: "EMAIL" }) });
    render(<NotificationChoices />);
    fireEvent.click(await screen.findByRole("button", { name: /^Orders and collections/ }));
    expect(group("Orders and collections")).toHaveTextContent(C.custom);
    fireEvent.click(screen.getByRole("button", { name: C.customise }));
    pick("New orders", "OFF");
    await waitFor(() => expect(s.bodies).toEqual([{ types: { SAVERS_NEW_ORDER: "OFF" } }]));
  });

  it("always-on messages have no choice", async () => {
    setup({ types: savers(), sellMore: SELL_MORE });
    render(<NotificationChoices />);
    fireEvent.click(await screen.findByRole("button", { name: /^Important messages/ }));
    expect(screen.getByText(C.alwaysNote)).toBeInTheDocument();
    expect(screen.queryByRole("group")).toBeNull();
  });

  it("goes back and explains when saving fails", async () => {
    setup({ types: savers() }, () => apiError(500, "INTERNAL"));
    render(<NotificationChoices />);
    fireEvent.click(await screen.findByRole("button", { name: /^Listings/ }));
    pick("Listings", "OFF");
    expect(await screen.findByText(C.saveFailed)).toBeInTheDocument();
    expect(group("Listings")).toHaveTextContent("Push");
  });

  it("quick clicks are saved in order, and a slow failure never undoes a newer choice", async () => {
    let failFirst: () => void = () => undefined;
    let calls = 0;
    const s = setup({ types: savers() }, () =>
      ++calls === 1
        ? new Promise<Response>((done) => {
            failFirst = () => done(apiError(500, "INTERNAL"));
          })
        : HttpResponse.json({ types: savers() }),
    );
    render(<NotificationChoices />);
    fireEvent.click(await screen.findByRole("button", { name: /^Listings/ }));
    pick("Listings", "OFF");
    pick("Listings", "EMAIL");
    await waitFor(() => expect(s.bodies).toHaveLength(1));
    failFirst();
    await waitFor(() => expect(s.bodies).toHaveLength(2));
    expect(group("Listings")).toHaveTextContent("Email");
    expect(screen.queryByText(C.saveFailed)).toBeNull();
  });

  it("can be loaded again after a failure", async () => {
    let first = true;
    server.use(
      http.get(URL, () => {
        if (!first) return HttpResponse.json({ types: savers() });
        first = false;
        return apiError(500, "INTERNAL");
      }),
    );
    render(<NotificationChoices />);
    fireEvent.click(await screen.findByRole("button", { name: C.retry }));
    expect(await screen.findByText("Orders and collections")).toBeInTheDocument();
  });

  it("nothing, frame included, for people without these settings", async () => {
    let asked = false;
    server.use(
      http.get(URL, () => {
        asked = true;
        return apiError(404, "NOT_FOUND");
      }),
    );
    const { container } = render(<NotificationChoices frame={(c) => <section>{c}</section>} />);
    await waitFor(() => expect(asked).toBe(true));
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it("a grower sees Sell More only", async () => {
    setup({ types: savers(), sellMore: SELL_MORE });
    render(<NotificationChoices savers={false} />);
    expect(await screen.findByText(C.sellMore)).toBeInTheDocument();
    expect(screen.queryByText(C.savers)).toBeNull();
  });

  it("works with only Sell More switched on, and asks nothing with both off", async () => {
    const s = setup({ types: savers(), sellMore: SELL_MORE });
    flags.savers = false;
    const { unmount } = render(<NotificationChoices />);
    expect(await screen.findByText(C.sellMore)).toBeInTheDocument();
    unmount();
    flags.sellMore = false;
    const { container } = render(<NotificationChoices />);
    expect(container).toBeEmptyDOMElement();
    expect(s.reads()).toBe(1);
  });
});
