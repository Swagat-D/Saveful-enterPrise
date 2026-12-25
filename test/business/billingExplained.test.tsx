/** "How your billing works" on the Plans page: the plan, Savers and Sell More as separate charges. */
import { fireEvent, render, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BillingExplained, billingExplainedCopy as T } from "@/components/business/BillingExplained";
import type { SellMoreSetup } from "@/lib/sellMoreTypes";
import { API, server } from "@/test/msw/server";
import { SETUP } from "@/test/sell-more/harness";

const flags = vi.hoisted(() => ({ on: true }));
vi.mock("@/lib/saversFlag", () => ({
  get SAVERS_ENABLED() {
    return flags.on;
  },
  SAVERS_ADMIN_ONLY: false,
}));
vi.mock("@/lib/sellMoreFlag", () => ({
  get SELL_MORE_ENABLED() {
    return flags.on;
  },
  SELL_MORE_ADMIN_ONLY: false,
}));

const PLAN = { name: "Complete Solution", price: "A$99 per site/month", estimate: "4 sites · A$396/month", when: "In advance, every month." };
const answer = (setup: Partial<SellMoreSetup> = {}) =>
  server.use(
    http.get(`${API}/savers/activation`, () => HttpResponse.json({ status: "ACTIVE", market: { code: "AU", currency: "AUD", commissionBps: 2000 } })),
    http.get(`${API}/sell-more/setup`, () => HttpResponse.json({ ...SETUP, ...setup })),
  );
const row = async (name: string) => within(await screen.findByRole("row", { name: new RegExp(`^${name}`) }));

beforeEach(() => {
  flags.on = true;
  window.localStorage.clear();
});

describe("How your billing works", () => {
  it("keeps the plan's A$99 per site apart from Sell More's A$99 per business", async () => {
    answer();
    render(<BillingExplained plan={PLAN} />);
    expect((await row("Complete Solution")).getByText("4 sites · A$396/month")).toBeInTheDocument();
    const sellMore = await row("Sell More");
    expect(sellMore.getByText("10% commission on each sale")).toBeInTheDocument();
    expect(sellMore.getByText(T.sellMoreMinimum("A$99"))).toBeInTheDocument();
    expect(sellMore.getByText(T.byCard)).toBeInTheDocument();
    expect((await row("Saveful Savers")).getByText(T.saversRate("20%"))).toBeInTheDocument();
  });

  it("says nothing is due before Saveful approves the seller", async () => {
    answer({ status: "PENDING" });
    render(<BillingExplained plan={PLAN} />);
    expect((await row("Sell More")).getByText(T.notYet)).toBeInTheDocument();
  });

  it("follows a business's own terms: no minimum, on a monthly invoice", async () => {
    answer({ fees: { ...SETUP.fees!, monthlyFeeMinor: 0, invoicedMonthly: true } });
    render(<BillingExplained plan={null} />);
    const sellMore = await row("Sell More");
    expect(sellMore.getByText(T.sellMoreNoMinimum)).toBeInTheDocument();
    expect(sellMore.getByText(T.byInvoice)).toBeInTheDocument();
  });

  it("folds to its title and stays folded on the next visit", async () => {
    answer();
    const first = render(<BillingExplained plan={PLAN} />);
    const button = screen.getByRole("button", { name: new RegExp(T.title) });
    expect(button).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    first.unmount();
    render(<BillingExplained plan={PLAN} />);
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(T.title) }));
    expect(screen.getByRole("table")).toBeInTheDocument();
  });

  it("explains only the plan while Savers and Sell More are hidden", async () => {
    flags.on = false;
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    render(<BillingExplained plan={PLAN} />);
    expect(await screen.findByText("Complete Solution")).toBeInTheDocument();
    expect(screen.queryByText("Sell More")).not.toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
