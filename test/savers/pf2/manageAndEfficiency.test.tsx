/**
 * PF2 tasks 3, 7–9: Manage listing writes (BA4), site defaults, notification preferences, repeating listings and
 * bulk list (BA9). CONTRACT B.3, B.9.
 */
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import listingFx from "@/docs/savers/contracts/fixtures/business/listing.json";
import rulesFx from "@/docs/savers/contracts/fixtures/business/recurring-rules.json";
import bulkFx from "@/docs/savers/contracts/fixtures/business/listings-bulk.json";
import prefsFx from "@/docs/savers/contracts/fixtures/business/notification-preferences.json";
import { B10, ManageListingScreen } from "@/components/savers/ManageListingScreen";
import { SettingsScreen } from "@/components/savers/SettingsScreen";
import { RecurringRuleScreen } from "@/components/savers/RecurringScreens";
import { BULK_WEB_COPY, BulkListScreen } from "@/components/savers/BulkListScreen";
import { saversCopy } from "@/lib/savers/copy";
import { API, server } from "@/test/msw/server";
import { ACTIVE, SETTINGS, apiError, renderSavers } from "@/test/savers/harness";
import { resetNav, router, setSearch } from "@/test/savers/navMock";

vi.mock("next/navigation", () => import("@/test/savers/navMock"));

const LISTING = listingFx.publish200Live;
const ID = LISTING.id;

beforeEach(() => resetNav());

describe("B10 Manage listing writes", () => {
  function setup(patch: Parameters<typeof http.patch>[1]) {
    let gets = 0;
    server.use(
      http.get(`${API}/savers/listings/${ID}`, () => {
        gets += 1;
        return HttpResponse.json(LISTING);
      }),
      http.patch(`${API}/savers/listings/${ID}`, patch),
    );
    return { gets: () => gets };
  }

  it("saves price and quantity with the listing version (cents from the input, never maths on money shown)", async () => {
    const bodies: unknown[] = [];
    setup(async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json({ ...LISTING, saverPriceMinor: 400, version: 2 });
    });
    renderSavers(<ManageListingScreen listingId={ID} />);
    const price = await screen.findByLabelText(new RegExp(B10.saverPrice));
    fireEvent.change(price, { target: { value: "4.00" } });
    fireEvent.click(screen.getByRole("button", { name: B10.save }));
    expect(await screen.findByText(saversCopy.manage.saved)).toBeInTheDocument();
    expect(bodies).toEqual([{ version: 1, saverPriceMinor: 400 }]);
  });

  it("SAVERS_VERSION_CONFLICT reloads the listing and explains", async () => {
    const s = setup(() => apiError(409, "SAVERS_VERSION_CONFLICT"));
    renderSavers(<ManageListingScreen listingId={ID} />);
    fireEvent.change(await screen.findByLabelText(new RegExp(B10.saverPrice)), { target: { value: "4.00" } });
    fireEvent.click(screen.getByRole("button", { name: B10.save }));
    expect(await screen.findByText(saversCopy.errors.versionConflict)).toBeInTheDocument();
    await waitFor(() => expect(s.gets()).toBeGreaterThanOrEqual(2));
  });

  it("SAVERS_QTY_BELOW_COMMITTED shows the minimum from details", async () => {
    setup(() => apiError(409, "SAVERS_QTY_BELOW_COMMITTED", { minimum: 3 }));
    renderSavers(<ManageListingScreen listingId={ID} />);
    fireEvent.change(await screen.findByLabelText(new RegExp(B10.quantity)), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: B10.save }));
    expect(await screen.findByText(saversCopy.errors.qtyBelowCommitted(3))).toBeInTheDocument();
  });

  it("view-only: a refused save shows the view-only message", async () => {
    setup(() => apiError(403, "SAVERS_VIEW_ONLY"));
    renderSavers(<ManageListingScreen listingId={ID} />);
    fireEvent.change(await screen.findByLabelText(new RegExp(B10.saverPrice)), { target: { value: "4.00" } });
    fireEvent.click(screen.getByRole("button", { name: B10.save }));
    expect(await screen.findByText(saversCopy.activation.readOnly)).toBeInTheDocument();
  });

  it("links Repeat this listing to a new rule from this listing", async () => {
    setup(() => HttpResponse.json(LISTING));
    renderSavers(<ManageListingScreen listingId={ID} />);
    expect(await screen.findByRole("link", { name: new RegExp(saversCopy.recurring.link) })).toHaveAttribute(
      "href",
      `/business/savers/recurring/new?listing=${ID}`,
    );
  });
});

describe("Settings: site defaults and notification preferences", () => {
  const d = saversCopy.defaults;
  const n = saversCopy.notificationPrefs;

  it("fills from the site's settings and saves the defaults", async () => {
    const bodies: unknown[] = [];
    server.use(
      http.get(`${API}/savers/notification-preferences`, () => HttpResponse.json(prefsFx.response200)),
      http.put(`${API}/savers/sites/1/settings`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        bodies.push(body);
        return HttpResponse.json({ ...SETTINGS, siteId: 1, ...body });
      }),
    );
    renderSavers(<SettingsScreen />);
    const start = await screen.findByLabelText(d.windowStart);
    await waitFor(() => expect(start).toHaveValue(SETTINGS.defaultWindowStartLocal ?? ""));
    fireEvent.change(start, { target: { value: "15:00" } });
    fireEvent.click(screen.getByRole("button", { name: d.save }));
    expect(await screen.findByText(d.saved)).toBeInTheDocument();
    expect(bodies[0]).toMatchObject({ defaultWindowStartLocal: "15:00" });
  });

  it.each([400, 403])("%s on save explains only a site admin can change defaults", async (status) => {
    server.use(
      http.get(`${API}/savers/notification-preferences`, () => HttpResponse.json(prefsFx.response200)),
      http.put(`${API}/savers/sites/1/settings`, () => apiError(status, status === 403 ? "SAVERS_VIEW_ONLY" : "SAVERS_FORBIDDEN_ROLE")),
    );
    renderSavers(<SettingsScreen />);
    await screen.findByLabelText(d.windowStart);
    fireEvent.click(await screen.findByRole("button", { name: d.save }));
    expect(await screen.findByText(d.notAllowed)).toBeInTheDocument();
  });

  it("saves one notification type at once and rolls back if the save fails", async () => {
    const bodies: unknown[] = [];
    let fail = false;
    server.use(
      http.get(`${API}/savers/notification-preferences`, () => HttpResponse.json(prefsFx.response200)),
      http.put(`${API}/savers/notification-preferences`, async ({ request }) => {
        const body = (await request.json()) as { types: Record<string, string> };
        bodies.push(body);
        if (fail) return apiError(500, "INTERNAL");
        return HttpResponse.json({ types: { ...prefsFx.response200.types, ...body.types } });
      }),
    );
    renderSavers(<SettingsScreen />);
    const group = await screen.findByRole("group", { name: n.types.SAVERS_NO_SHOW });
    fireEvent.click(within(group).getByRole("button", { name: n.channels.OFF }));
    await waitFor(() => expect(within(group).getByRole("button", { name: n.channels.OFF })).toHaveAttribute("aria-pressed", "true"));
    expect(bodies).toEqual([{ types: { SAVERS_NO_SHOW: "OFF" } }]);

    fail = true;
    fireEvent.click(within(group).getByRole("button", { name: n.channels.BOTH }));
    expect(await screen.findByText(n.saveFailed)).toBeInTheDocument();
    expect(within(group).getByRole("button", { name: n.channels.OFF })).toHaveAttribute("aria-pressed", "true");
  });
});

describe("Repeating listings", () => {
  const c = saversCopy.recurring;

  it("creates a rule from a listing: days, the listing's window in site time, then opens the rule", async () => {
    setSearch(`listing=${ID}`);
    const sent: { body: Record<string, unknown>; key: string | null }[] = [];
    server.use(
      http.get(`${API}/savers/listings/${ID}`, () => HttpResponse.json(LISTING)),
      http.post(`${API}/savers/recurring-rules`, async ({ request }) => {
        sent.push({ body: (await request.json()) as Record<string, unknown>, key: request.headers.get("Idempotency-Key") });
        return HttpResponse.json({ ...rulesFx.response201, id: "rule1" }, { status: 201 });
      }),
    );
    renderSavers(<RecurringRuleScreen />);
    await waitFor(() => expect(screen.getByLabelText(saversCopy.listing.windowStart)).toHaveValue("15:00"));
    expect(screen.getByLabelText(saversCopy.listing.windowEnd)).toHaveValue("17:00");
    const save = screen.getByRole("button", { name: c.save });
    expect(save).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: c.dayNames.FRI }));
    fireEvent.click(screen.getByRole("button", { name: c.dayNames.MON }));
    fireEvent.click(save);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/business/savers/recurring/rule1"));
    expect(sent[0].body).toMatchObject({
      siteId: 1,
      kind: LISTING.kind,
      name: LISTING.name,
      daysOfWeek: ["MON", "FRI"],
      windowStartLocal: "15:00",
      windowEndLocal: "17:00",
      autoPublish: false,
      saverPriceMinor: LISTING.saverPriceMinor,
    });
    expect(sent[0].key).toMatch(/[0-9a-f-]{36}/);
  });

  it("auto-publish needs the declaration, sent with the terms version", async () => {
    setSearch(`listing=${ID}`);
    const bodies: Record<string, unknown>[] = [];
    server.use(
      http.get(`${API}/savers/listings/${ID}`, () => HttpResponse.json(LISTING)),
      http.post(`${API}/savers/recurring-rules`, async ({ request }) => {
        bodies.push((await request.json()) as Record<string, unknown>);
        return HttpResponse.json({ ...rulesFx.response201, id: "rule1" }, { status: 201 });
      }),
    );
    renderSavers(<RecurringRuleScreen />);
    await waitFor(() => expect(screen.getByLabelText(saversCopy.listing.windowStart)).toHaveValue("15:00"));
    fireEvent.click(screen.getByRole("button", { name: c.dayNames.SAT }));
    fireEvent.click(screen.getByLabelText(new RegExp(c.autoPublish)));
    expect(screen.getByRole("button", { name: c.save })).toBeDisabled();
    fireEvent.click(screen.getByLabelText(c.declaration));
    fireEvent.click(screen.getByRole("button", { name: c.save }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ autoPublish: true, declarationAccepted: true, termsVersion: ACTIVE.termsVersion });
  });

  it("a blocked rule offers Renew, which sends the declaration", async () => {
    const bodies: unknown[] = [];
    const rule = { ...rulesFx.response201, id: "rule1", siteId: 1, autoPublish: true, autoPublishBlocked: true, active: true };
    server.use(
      http.get(`${API}/savers/recurring-rules/rule1`, () => HttpResponse.json(rule)),
      http.patch(`${API}/savers/recurring-rules/rule1`, async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json({ ...rule, autoPublishBlocked: false });
      }),
    );
    renderSavers(<RecurringRuleScreen ruleId="rule1" />);
    expect(await screen.findByText(c.blocked)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: c.renew }));
    expect(await screen.findByText(c.renewed)).toBeInTheDocument();
    expect(bodies).toEqual([{ declarationAccepted: true, termsVersion: ACTIVE.termsVersion }]);
  });
});

describe("Bulk list from My Products", () => {
  const b = saversCopy.bulk;
  const products = Array.from({ length: 6 }, (_, i) => ({
    id: `p${i}`,
    kind: "BAG",
    name: `Bag ${i}`,
    description: "",
    categoryKey: "BAKERY",
    foodType: "READY_TO_EAT",
    imageUrl: null,
    referencePriceMinor: 1800,
    saverPriceMinor: 600,
    netWeightKg: null,
    storage: "AMBIENT",
    allergens: [],
    mayContainAllergens: false,
    typicalContents: [],
    scope: "SITE",
    siteId: 1,
    lastListedAt: null,
  }));

  async function pickAll() {
    setSearch("kind=BAG");
    server.use(
      http.get(`${API}/savers/products`, () =>
        HttpResponse.json({ rows: products, pagination: { page: 1, pageSize: 100, total: 6, totalPages: 1 } }),
      ),
    );
    renderSavers(<BulkListScreen />);
    for (const p of products) fireEvent.click(await screen.findByLabelText(p.name));
    fireEvent.click(screen.getByRole("button", { name: b.select(6) }));
    await screen.findByText(BULK_WEB_COPY.product);
  }

  it("site defaults prefill the shared window without overriding the user's edit", async () => {
    await pickAll();
    const start = screen.getByLabelText(new RegExp(`^${saversCopy.listing.windowStart}`));
    await waitFor(() => expect(start).toHaveValue(SETTINGS.defaultWindowStartLocal));
    fireEvent.change(start, { target: { value: "18:30" } });
    // a later settings render must not put the default back
    await new Promise((r) => setTimeout(r, 30));
    expect(start).toHaveValue("18:30");
  });

  it("shows each row's error and keeps published rows ticked", async () => {
    const bodies: { items: unknown[] }[] = [];
    server.use(
      http.post(`${API}/savers/listings/bulk`, async ({ request }) => {
        bodies.push((await request.json()) as { items: unknown[] });
        return HttpResponse.json(bulkFx.response200);
      }),
    );
    await pickAll();
    fireEvent.change(screen.getByLabelText(new RegExp(`^${saversCopy.listing.windowDate}`)), { target: { value: "2026-12-16" } });
    fireEvent.change(screen.getByLabelText(new RegExp(`^${saversCopy.listing.chooseDate}`)), { target: { value: "2026-12-17" } });
    fireEvent.click(screen.getByLabelText(/I confirm this listing is accurate/));
    fireEvent.click(screen.getByRole("button", { name: b.publish(6) }));
    expect(await screen.findByText(b.result(2, 4))).toBeInTheDocument();
    expect(bodies[0].items).toHaveLength(6);
    expect(screen.getAllByText(new RegExp(`^${b.listed}`))).toHaveLength(2);
    // index 4: NOT_FOUND → the not-found line; the other failed rows keep their inputs for another try
    expect(screen.getByText(saversCopy.notFound)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: b.remove })).toHaveLength(4);
    expect(screen.getByRole("button", { name: b.publish(4) })).toBeInTheDocument();
  });
});
