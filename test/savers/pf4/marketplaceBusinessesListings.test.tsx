/** PF4a: Marketplace KPIs, Businesses suspend / unsuspend, Listings search + remove (CONTRACT §E PB2). */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessesTab } from "@/components/savers/admin/BusinessesTab";
import { ListingsTab } from "@/components/savers/admin/ListingsTab";
import { MarketplaceTab } from "@/components/savers/admin/MarketplaceTab";
import { ADMIN_BUSINESSES, ADMIN_COMMON, ADMIN_LISTINGS, ADMIN_MARKETPLACE } from "@/components/savers/admin/copy";
import { API, server } from "@/test/msw/server";
import { apiError } from "@/test/savers/harness";
import { resetNav, setSearch } from "@/test/savers/navMock";
import {
  ACTIVE_BUSINESS,
  LIVE_LISTING,
  OVERVIEW,
  REMOVE_RESPONSE,
  SUSPEND_RESPONSE,
  SUSPENDED_BUSINESS,
  page,
} from "@/test/savers/pf4/fixtures";

vi.mock("next/navigation", () => import("@/test/savers/navMock"));

beforeEach(() => resetNav());

describe("Marketplace", () => {
  it("renders the overview fixture per currency and links attention counts to the tabs", async () => {
    server.use(http.get(`${API}/admin/savers/overview`, () => HttpResponse.json(OVERVIEW)));
    render(<MarketplaceTab />);
    expect(await screen.findByText(ADMIN_MARKETPLACE.money("AUD"))).toBeInTheDocument();
    expect(screen.getAllByText("$12.00").length).toBeGreaterThan(0);
    expect(screen.getByText("$2.34")).toBeInTheDocument();
    expect(screen.getByText("20%")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: new RegExp(ADMIN_MARKETPLACE.openFlags) })).toHaveAttribute(
      "href",
      "/admin/savers/refunds-issues",
    );
    expect(screen.getByRole("link", { name: new RegExp(ADMIN_MARKETPLACE.suspended) })).toHaveAttribute(
      "href",
      "/admin/savers/businesses?status=SUSPENDED",
    );
  });
});

describe("Businesses", () => {
  it("suspends only once a reason is typed, sending { reason }", async () => {
    const sent: unknown[] = [];
    server.use(
      http.get(`${API}/admin/savers/businesses`, () => HttpResponse.json(page([ACTIVE_BUSINESS]))),
      http.post(`${API}/admin/savers/businesses/1/suspend`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json(SUSPEND_RESPONSE);
      }),
    );
    render(<BusinessesTab />);
    fireEvent.click(await screen.findByRole("button", { name: ADMIN_BUSINESSES.suspend }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(ADMIN_BUSINESSES.suspendBody)).toBeInTheDocument();
    const submit = within(dialog).getByRole("button", { name: ADMIN_BUSINESSES.suspend });
    expect(submit).toBeDisabled();
    const reason = within(dialog).getByLabelText(ADMIN_COMMON.reasonLabel);
    fireEvent.change(reason, { target: { value: "  ab " } });
    expect(submit).toBeDisabled();
    fireEvent.change(reason, { target: { value: "Confirmed with the business" } });
    expect(submit).toBeEnabled();
    fireEvent.click(submit);
    expect(await screen.findByText(ADMIN_BUSINESSES.suspended(2))).toBeInTheDocument();
    expect(sent).toEqual([{ reason: "Confirmed with the business" }]);
    expect(screen.getByRole("button", { name: ADMIN_BUSINESSES.unsuspend })).toBeInTheDocument();
  });

  it("reads ?status=SUSPENDED and unsuspends; SAVERS_REASON_REQUIRED shows the reason message", async () => {
    setSearch("status=SUSPENDED");
    const queries: string[] = [];
    server.use(
      http.get(`${API}/admin/savers/businesses`, ({ request }) => {
        queries.push(new URL(request.url).searchParams.get("status") ?? "");
        return HttpResponse.json(page([SUSPENDED_BUSINESS]));
      }),
      http.post(`${API}/admin/savers/businesses/1/unsuspend`, () => apiError(400, "SAVERS_REASON_REQUIRED")),
    );
    render(<BusinessesTab />);
    fireEvent.click(await screen.findByRole("button", { name: ADMIN_BUSINESSES.unsuspend }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(ADMIN_COMMON.reasonLabel), { target: { value: "Fixed now" } });
    fireEvent.click(within(dialog).getByRole("button", { name: ADMIN_BUSINESSES.unsuspend }));
    expect(await within(dialog).findByText(ADMIN_COMMON.reasonRequired)).toBeInTheDocument();
    expect(queries[0]).toBe("SUSPENDED");
  });
});

describe("Listings", () => {
  it("searches, then removes with reason + businessCaused", async () => {
    const queries: string[] = [];
    const sent: unknown[] = [];
    server.use(
      http.get(`${API}/admin/savers/listings`, ({ request }) => {
        queries.push(new URL(request.url).searchParams.get("q") ?? "");
        return HttpResponse.json(page([LIVE_LISTING]));
      }),
      http.post(`${API}/admin/savers/listings/${LIVE_LISTING.id}/remove`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json(REMOVE_RESPONSE);
      }),
    );
    render(<ListingsTab />);
    expect(await screen.findByText("Bakery Bag")).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(ADMIN_LISTINGS.searchPlaceholder), { target: { value: "Bakery" } });
    fireEvent.click(screen.getByRole("button", { name: ADMIN_COMMON.search }));
    await waitFor(() => expect(queries).toContain("Bakery"));

    fireEvent.click(await screen.findByRole("button", { name: ADMIN_LISTINGS.remove }));
    const dialog = await screen.findByRole("dialog");
    const submit = within(dialog).getByRole("button", { name: ADMIN_LISTINGS.remove });
    fireEvent.click(within(dialog).getByLabelText(new RegExp(ADMIN_COMMON.businessCaused)));
    expect(submit).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText(ADMIN_COMMON.reasonLabel), { target: { value: "Unsafe food" } });
    fireEvent.click(submit);
    expect(await screen.findByText(ADMIN_LISTINGS.removed(1))).toBeInTheDocument();
    expect(sent).toEqual([{ reason: "Unsafe food", businessCaused: true }]);
    expect(screen.getByRole("button", { name: ADMIN_LISTINGS.remove })).toBeDisabled();
  });

  it("409 (already ended) shows the listing message", async () => {
    server.use(
      http.get(`${API}/admin/savers/listings`, () => HttpResponse.json(page([LIVE_LISTING]))),
      http.post(`${API}/admin/savers/listings/${LIVE_LISTING.id}/remove`, () =>
        HttpResponse.json({ statusCode: 409, message: "ended" }, { status: 409 }),
      ),
    );
    render(<ListingsTab />);
    fireEvent.click(await screen.findByRole("button", { name: ADMIN_LISTINGS.remove }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(ADMIN_COMMON.reasonLabel), { target: { value: "Unsafe food" } });
    fireEvent.click(within(dialog).getByRole("button", { name: ADMIN_LISTINGS.remove }));
    expect(await within(dialog).findByText(ADMIN_LISTINGS.alreadyEnded)).toBeInTheDocument();
  });
});
