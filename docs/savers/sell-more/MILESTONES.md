# Sell More milestones: Saveful-enterPrise (web portal)

Read `BASE_PROMPT.md`, then `DESIGN.md`, `SPEC.md`, `CONTRACT.md` and `TESTING.md`. Read `api/SMx.md` for each milestone
under "Needs". The browser never works out money, statuses or allowed actions: it shows what the server sends.
Read the Next.js note at the top of `AGENTS.md` before writing code.

**Every milestone also needs** the quality bar in `TESTING.md` §1: side-by-side pictures at 1280 and 1440 wide, every
state, keyboard use, and no broken layout at tablet width.

| # | Milestone | Pages | Needs | Status |
|---|---|---|---|---|
| PM0 | Foundation | none | SM0 | ✅ built and tested locally |
| PM5 | Plans and modules | D06, D07 | SM1 | ✅ built and tested locally |
| PM1 | Buyer marketplace | D10 | SM5, SM6, SM7 | ✅ built and tested locally |
| PM2 | Seller work in the browser | M-screens on web | SM2–SM9 | ✅ built and tested locally |
| PM3 | Seller reporting | D08 | SM11 | ✅ built and tested locally |
| PM4 | Saveful admin | D09, D11 | SM11 | ✅ built and tested locally |
| PM6 | QA and release | all | SM12 | 🔨 built, last checks open (README) |
| SG3 | Finish the open Savers items | D01–D07 | SG1 | 🔨 built, last checks open (README) |

---

## PM0: Foundation
Tasks
1. **Switch:** `lib/sellMoreFlag.ts` like `lib/saversFlag.ts` (`1`, `admin`, off).
2. **404 at the edge:** `proxy.ts` handles the Sell More paths with their own switch. `/settings/modules` opens when either
   switch is on. Extend `test/savers/flagProxy.test.ts` for the new paths and keep its Savers checks.
3. **Colours:** `sell-more`, `-light`, `-border`, `-tint` in `app/globals.css`, `tailwind.config.ts` and
   `lib/ui/palette.ts`. Replace the typed `#7E42FF` values with them.
4. **Shared parts get a tone option, default as today:** `KpiCard`, `ColumnChart`, `DashTabs`, `DashSection`,
   `CsvButton`, `NavBadge`. Snapshot today's look first; it must not change. `deskKit.tsx` is used as it is.
5. **API client:** move the private helpers of `lib/saversApi.ts` to a shared file with the switch as a parameter; new
   `lib/sellMoreApi.ts`, `lib/sellMoreTypes.ts`, `lib/sell-more/{errors,copy}.ts`.
6. **Side menus:** Sell More under Saveful Savers with a purple NEW badge in `config/businessSidebar.tsx` and
   `config/sidebar.tsx` (business, site, enterprise, admin). Update the menu tests. Growers (`farm_business`) see it too.
7. Tests in `test/sell-more/` with the existing harness and mock server.

Accept when all current tests and new snapshots pass, and with the switch off every Sell More address is a real 404.

---

## PM5: Plans and modules
Tasks
1. **D07:** the Sell More switch works for the enterprise Super Admin (today it is read-only in `SitesModulesScreen.tsx`).
   Switching on says what happens: no charge today, when the $99 starts, 10% commission. Switching off lists live
   listings that will be paused and that open orders continue.
2. **D06:** terms with flat or tiered commission, start date and reason, in the `SellMoreSection` of
   `AdminPlanModules.tsx`.
3. Single-site businesses can't switch modules themselves today: show "Ask Saveful to switch on Sell More" with the
   existing request flow.

Accept when D06 and D07 match, $981 = $882 + $99 is shown as in the design, and only changed values are sent.

---

## PM1: Buyer marketplace
Tasks
1. **D10:** filter panel with counts, search, sort, cards, list and map view buttons. Filters are in the address, so a search
   can be shared. The map shows suburbs, not exact places, for hidden sellers.
2. Listing page with order box, quote, documents, Buy Now, offer, question. Dialogs keep focus and close with Escape.
3. **My purchases:** list, detail, confirm delivery (M15), messages, recall alerts.
4. **Offers** and **Saved searches** tabs.
5. Setup and "waiting for approval" for buyers who arrive here first.

Accept when D10 matches, a hidden seller is never revealed in the page source or requests, and a buyer can do scenarios 1–3
completely in the browser.

---

## PM2: Seller work in the browser
**Sessions:** PM2a tasks 1–3 · PM2b tasks 4–6.
Tasks
1. Seller setup with the saved card (reuse `BackupCard.tsx`), people and permissions.
2. Inventory: products, lots, documents by drag and drop.
3. List stock in 4 steps, pattern `ListFoodScreen.tsx` with `lib/savers/listingForm.ts`; drafts shared with the app.
4. Listings, offers and questions, conversations.
5. Orders: list, detail, invoice, delivery, returns.
6. Leftovers and recalls.

Accept when everything a seller can do in the app also works here with the same wording, and the site workspace (`/site`)
shows only its own site.

---

## PM3: Seller reporting
Tasks
1. **D08** Overview: six figures, sales by week, where your food went, fees this month, recent orders, needs attention.
2. Tabs Listings, Offers & orders, Buyers, Fees & invoices, Food, with filters in the address, paging and CSV.
3. Enterprise: group, cluster and territory filters as in Savers. View-only roles can read and export.
4. Fees: invoices, failed charge with "Pay now".

Accept when D08 matches, every "needs attention" row opens the right filtered list, and CSV totals equal the page.

---

## PM4: Saveful admin
Tasks
1. **D11** with health checks that open the matching list; top sellers; exports.
2. **Businesses:** approval queue with all details needed to decide, approve, reject and suspend with a reason.
3. Listings with saving flags, Orders with timeline and delivery report, Recalls, failed charges with retry, waive, credit.
4. **D09** fees and settings: markets, values with date and reason, change history, overrides. Pattern
   `admin/marketKit.tsx`.
5. **Tier editor** (new): add, remove and edit brackets, no gaps or overlaps, live example for $8,000 from the server.
6. Buttons that move money or remove something need a reason and a second confirmation.

Accept when D09 and D11 match, every write needs a reason, and only platform admins can open them, also in the admin
preview mode.

---

## PM6: QA and release
Tasks
1. The final walk in `TESTING.md` §6 in Chrome and Safari with a phone as the other side.
2. Keyboard only, screen reader, 200% zoom, 1280 and 1440 wide, slow network, long names, large tables.
3. `[DRAFT]` wording and undesigned pages sent for approval; answers put in.
4. Code and security review; build is clean; release note with env names and order.

Accept when the walk has no open bug above cosmetic, and with the switch off the portal is the same as before Sell More.

---

## SG3: Finish the open Savers items
Needs SG1. No redesign beyond the client's pages.
1. D01: collected rate, no-shows, cancellations, **sales by week**, sell-through by category, bags and items together.
2. D02 site time zone · D03 total collected rate · D05 Add market · D06 amounts and market rate · D07 agreed commission
   and sites-only subtotal.
3. Do the manual checks still open: backup card with a Stripe test card, per-site billing switch, page walk.

Accept when each portal row in the app repo's `BACKEND_REQUESTS.md` is closed, and all Savers tests pass.
