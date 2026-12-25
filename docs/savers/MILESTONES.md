<!-- Synced copy of ~/Documents/saveful/savers-milestones/milestones/3-saveful-enterprise.md. Edit the master, then run scripts/sync-docs.sh. -->

# Saveful-enterPrise portal: Saveful Savers milestones (frontend)

> ## Live API — svforb is done and deployed (2026-12-14)
> All Saveful Savers backend in svforb (S0–S16, PB1–PB3) is built, tested and **live in Stripe test mode**.
> Build straight against it — you do not need to run svforb locally.
>
> | What | Where |
> |---|---|
> | API base URL | `https://s4b.saveful.app/api/v1` |
> | Swagger (try calls in the browser, "Authorize" with your JWT) | `https://s4b.saveful.app/api/docs` |
> | OpenAPI JSON (Postman import, type generation) | `https://s4b.saveful.app/api/docs/openapi.json` |
> | Per-endpoint handoff notes (request, response, errors → what the screen shows) | `docs/savers/api/<milestone>.md` |
> | Response fixtures for mocks/tests | `docs/savers/contracts/fixtures/` |
> | Field contract and error codes | `docs/savers/CONTRACT.md` (§I error codes) |
>
> **Rules while testing:** this is the production server and database with Stripe in **test mode** (no real money).
> Use only the test organisation and logins Basir gives you; never create data in a real customer's organisation.
> Stripe test card `4242 4242 4242 4242` (any future date, any CVC); decline card `4000 0000 0000 9995`;
> payout onboarding test bank BSB `110000`, account `000123456`. Found an API bug? Send Basir the request, the
> response body and the time.
>
> **Env for this repo** (`.env.local`, already filled in on Basir's machine; ask him for the file):
> `NEXT_PUBLIC_API_BASE_URL=https://s4b.saveful.app/api/v1` · `NEXT_PUBLIC_SAVERS_ENABLED=true` ·
> `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_…` (Stripe test publishable key, from Basir; same Stripe account as svforb).
> This portal's origin `https://enterprise.saveful.app` is svforb's `PORTAL_ORIGIN` (Stripe onboarding returns here).

**Owner:** portal frontend engineer. **Repo:** `Saveful-enterPrise` (`~/Documents/saveful/Saveful-enterPrise`,
Next.js 16.3.1 App Router, React 19, Tailwind v4, recharts, xlsx, jspdf, zustand; talks to svforb through
`lib/api.ts` `apiFetch`). Milestones **PF0–PF6**: build the screens and connect them to the APIs.

**All backend is Basir's** (decision Dec 2026), including the portal-only svforb endpoints PB1–PB3. You never write
svforb code. For each screen you get an **API handoff** from Basir (`docs/savers/API_HANDOFF.md` explains it):
- `docs/savers/api/<milestone>.md`: every endpoint you call, with request/response examples, errors and what the
  screen should show for each, the roles that can call it, and how to run it locally;
- live Swagger at `http://localhost:3000/api/docs` when you run svforb locally;
- real response fixtures in `docs/savers/contracts/fixtures/business/` and `…/admin/` for your MSW tests.

Until a handoff exists, build against MSW mocks written from `CONTRACT.md` (the shapes are binding), then swap to the
fixtures. If a field you need is missing or unclear, ask Basir; never work around it in the browser.
`docs/savers/SVFORB_MILESTONES.md` shows which backend milestones are done.

Read before any milestone: `docs/savers/BASE_PROMPT.md`, `API_HANDOFF.md`, `SPEC.md` (§11 modules, §12 reporting,
§13 admin), `CONTRACT.md` (§A conventions, §B.2, §B.7, §B.8, §B.11, §E, §I), `TESTING.md` §4 (portal), `DESIGN.md`.
Screens: `docs/savers/design/desktop/{png,code}/D01–D07`.

---

## Working rules: frontend (Saveful-enterPrise)
- The repo's `AGENTS.md` says this Next.js has breaking changes: read `node_modules/next/dist/docs/` before using
  any routing or data API.
- Copy verbatim from the D-screen HTML. Portal green stays **`#2D5F4F`** (live value; the design's `#2C5545` is
  not used). Savers blue only for the Savers menu icon, tabs, section markers and Savers figures (DESIGN §1).
- Reuse the existing kit: `components/business/kit.tsx` (`UnderlineTabs`, `KpiPanel`), AdminChrome
  (`AdminPage`, `AdminFiltersBar`, `TablePager`, `StatusPill`), `BusinessInsightsView.tsx` as the layout template.
- No client-side business sums: every figure, total and status comes from svforb.
- Do not extend the admin localStorage overlays in `lib/admin.ts` (`saveful_admin_org_overlay`, etc.). Savers
  admin screens read real APIs only.
- Never point `NEXT_PUBLIC_API_BASE_URL` at production while testing writes. For local end-to-end, run svforb on
  `localhost:3000` against local Docker and set the portal's API base to `http://localhost:3000/api/v1`.
- Frontend gate: `npm run check` (lint + typecheck + vitest, after PF0) and `npm run build`.
- Never commit, push or branch unless asked.

## Order of work
Each line starts when the backend handoff it needs exists (or earlier against CONTRACT mocks):

1. **PF0**: start immediately (MSW only).
2. **PF3 → PF5**: after the **PB3** handoff (modules; Basir builds it right after S2). PF5's billing fields need **S16**.
3. **PF2**: after the S4, S5, S8, S9, S11, S14 handoffs (same business APIs as the app). The CSV import UI needs **PB1**.
4. **PF1**: after the **S12 + PB1** handoffs.
5. **PF4**: after the **S13 + PB2** handoffs (recall and replay buttons: S11, S6).
6. **PF6**: last, together with S15.

## Build order and status

| # | Milestone | Screens | Needs (API handoff) | Status |
|---|---|---|---|---|
| PF0 | Portal foundation: tests, tokens, Savers API layer, sidebar NEW badge, design refs | — | — | ✅ 2026-12-15 `f55ce49`: vitest + MSW, Savers tokens, `lib/saversApi.ts`, NEW badge only with the flag on (test) |
| PF1 | Business/Enterprise Savers dashboard: six tabs + exports | D01, D02, D03 | S12, PB1, S13 (statements) | ✅ 2026-12-21 `edefd2e`: six tabs, URL filters, CSV/Excel, statements, MFC Savers line (`test/savers/pf1`) |
| PF2 | Browser workflows: full retailer parity on desktop (brief §4.3) | B-flows on web | S4, S5, S8, S9, S11, S14, PB1 (import) | ✅ 2026-12-15 `f55ce49`: items 1–9 built (`test/savers/pf2`); manual: backup card with a Stripe test SetupIntent still to do |
| PF3 | Sites & modules (enterprise admin) | D07 | PB3 | ✅ 2026-12-21 `714418e`: switches, off warning, changed-only save, view-only (`test/savers/pf3`) |
| PF4 | Platform admin: Saveful Savers menu (7 tabs) | D05 + admin tabs | PB2, S11, S6 | ✅ 2026-12-21 `9c3e509`: 7 tabs, reasons enforced, outbox replay, recall, `consumerRef` only (`test/savers/pf4`) |
| PF5 | Platform admin: org Plan & modules tab | D06 | PB3, S16 | ✅ 2026-12-21 `5e169db`: D06 fixture $882 / "now $1,032", billing codes, move to module billing (`test/savers/pf5`) |
| PF6 | QA, accessibility, release | all | S15 | ✅ code 2026-12-21 `c81d469`: dialog focus, build clean, flag documented; manual: `QA.md` portal walk (Chrome + Safari, 1280/1440) still to do |
| PF7 | Business billing: pay per site (opt-in), plan picker hidden under module billing | Plans page | S16 | ✅ 2026-12-14 `88b6a65`: reason messages, MODULES hides plans (tests); manual: signed-in Stripe test-mode switch still to do |
| PF8 | Match the client's portal pages (client PDF), plus the admin-only preview flag | D01–D03, D05–D07 | — | ✅ 2026-12-24 `2cf3428`, `08d2c2a`: pages restyled to the PDF; `NEXT_PUBLIC_SAVERS_ENABLED=admin` |

Tick ☐ → ✅ with a one-line note in the **master** file, then run `scripts/sync-docs.sh`.

---

## PF0: Portal foundation
0. **Baseline:** `npm ci` (no `node_modules` yet), then `npm run lint`, `npx tsc --noEmit`, `npm run build`; record results first.
1. **Tests**: add `vitest`, `@vitejs/plugin-react`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`,
   `msw` (API mocks). `vitest.config.ts` with `@/` alias. Scripts `"test": "vitest run"`, `"typecheck": "tsc --noEmit"`,
   `"check": "npm run lint && npm run typecheck && npm test"`. One smoke test.
2. **Tokens**: add DESIGN §2 Savers tokens to `app/globals.css` `@theme inline` **and** `tailwind.config.ts`
   (they mirror) and `lib/ui/palette.ts`. Do not touch existing tokens.
3. **API layer**: `lib/saversApi.ts` (typed functions for CONTRACT §B/§E via `apiFetch`; reuse `ApiError.code`),
   `lib/saversTypes.ts` (types copied from CONTRACT; error code union), `lib/saversFormat.ts` (`formatMoney(minor,
   currency)`, `formatInZone(iso, tz)` via `Intl`), `lib/saversCsv.ts` (download helper for `*.csv` endpoints with
   the bearer token; filename from `Content-Disposition`), `lib/saversExcel.ts` (xlsx from table rows).
4. **Sidebar NEW badge**: add optional `badge?: "NEW"` to `SidebarLink` (`types/sidebar.ts`) and render it in the
   sidebar component (small pill, Savers blue). Add **"Saveful Savers"** (`NEW`) to:
   `config/businessSidebar.tsx` (after Listings; hidden for `farm_business`), enterprise links in
   `config/sidebar.tsx` (after Listings/Connections position per D01), site workspace links (`/site/savers`), and
   admin links (`/admin/savers`, after Connections). Show only when `NEXT_PUBLIC_SAVERS_ENABLED === "1"`.
   "Sell More" menu is **not** added (later milestone).
5. **Design refs**: `docs/savers/design/desktop/` (PNG + HTML) — reference only, not imported.
Accept when `npm run check` passes and the sidebar renders the badge only with the flag on (test).

## PF1: Savers dashboard: six tabs (D01, D02, D03)
Routes: `app/business/savers/[tab]/page.tsx`, `app/savers/[tab]/page.tsx` (enterprise top-level), `app/site/savers/[tab]`
(site workspace, own site only). Tabs via `UnderlineTabs`: **Overview · Sales & payouts · Sites · Listings ·
Customers · Food donated** (Sites tab hidden for single-site orgs). Shared `SaversFilters` (Period: Today / 7 / 30 /
90 days / custom; Site; State/territory; **Group, Cluster, Territory** for enterprise orgs (R-RPT-14, reuse the
options and labels of `components/network/FilterBar.tsx` / `useNetworkFilters`); Category; Listing type; Status on
payments; Sort on sites) synced to the URL query string so links are shareable.
- **Overview (D01)**: 6 KPI panels (Gross sales + delta, Net earnings, Units sold of listed, Collected % with
  no-shows/cancelled, Unique buyers + repeat %, Food saved + donated after), Sales by week bar chart (recharts, bars
  `savers-ribbon`), Food by outcome, Sell-through by category, Top sellers table, Needs attention list (each row links
  to the relevant tab/workflow). Header buttons **Export CSV**, **List food** (→ PF2).
- **Sales & payouts (D02)**: totals strip (gross, processing fees, commission with %, refunds, net), green donation
  banner (copy verbatim with recipient + amount), payments table (Date, Site, Order, Food, Gross, Fees, Commission, Net,
  Status pill) paginated with `TablePager`; row click opens a breakdown drawer.
- **Sites (D03)**: summary text built from `summary` fields + the static tip copy from the screen; Sales by site chart;
  By site table with All sites total row; **Download Excel**.
- **Listings / Customers / Food donated**: tables from `/savers/listings`, `/savers/insights/customers`,
  `/savers/insights/donations` (customer data aggregate only).
- **Make Food Count: Savers line** (svforb S11b, R-MFC-03; `api/S11.md`): on the existing MFC impact page
  (`app/business/food-count/impact`), when `GET /mfc/insights` returns `savers` (not null), add a "Saveful Savers"
  panel: food saved (sold + donated), donated, discarded, no-shows (count), by site; same filters. Never add it to the
  MFC Recorded / Recovered figures; read it in `lib/mfc/service.ts` `normalizeInsights` as an optional field.
- **Statements** (on Sales & payouts): monthly list from `GET /savers/statements` (CONTRACT B.11) with a CSV download per row.
- Every tab: loading skeleton, empty state, error with retry, `SAVERS_NOT_ACTIVATED` → activation CTA (PF2),
  `SAVERS_MODULE_OFF` → explanation.
Accept when MSW tests per tab render the E16 fixture exactly; filters update the URL and refetch; Group/Cluster/
Territory selects show only for enterprise orgs and send the ids; single-site hides
Sites; Excel file has the same rows as the table; CSV button calls the right endpoint with filters.

## PF2: Browser workflows (retailer on desktop)
Brief §4.3: **every** retailer listing and management function also works in the browser. Same APIs as the app
(CONTRACT B.1–B.6, B.9, B.10, B.3 recurring/bulk/site settings). There are **no desktop designs** for these: use the
mobile B-screen copy verbatim from `docs/savers/design/business-app/code/` (HTML, synced here for copy) and the
portal's existing listing/collection page layouts.
**Sessions:** PF2a items 1–3 · PF2b items 4–6 · PF2c items 7–9.
1. Activation checklist (`/business/savers/activation`): payout link `target: "PORTAL"`; Stripe returns to this page
   with `?result=RETURN|REFRESH` → refetch / new link. **Backup card** section (`#backup-card`, CONTRACT B.10): Stripe
   Elements (`@stripe/stripe-js` + `@stripe/react-stripe-js`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`) confirms the
   SetupIntent; the business app links here.
2. List food: 3-step form (Food details · Price & collection · Confirm) with estimate panels; bulk list from My
   Products; product CSV import with error table (PB1).
3. My listings (tabs, manage, pause/resume, withdraw, duplicate, close for today with preview); My Products
   edit/archive, including head-office shared (ORG scope) products for ORG_ADMIN/SUPER_ADMIN (brief §8.3).
4. Collections board for a site + date (awaiting / just collected / after window), **preparation summary** (B12),
   verify 6-digit code → handover, **allow late collection** (15/30/60 min); polling every 15 s (no socket in the
   portal for v1).
5. Customer issues (reply, accept refund) and remaining food (relist / donate / no longer available).
6. Recalls (SITE_ADMIN+): batch number, reason, instructions → `POST /savers/recalls`; result list.
7. Recurring rules (create/edit/pause) and site defaults (windows, instructions).
8. Notification preferences (per type PUSH/EMAIL/BOTH/OFF).
9. Bulk list from My Products with per-row errors.
View-only roles see everything read-only. Accept when MSW tests cover each write's error codes (the same lists as
BA3–BA6 and BA9) and the view-only state, and the backup card form confirms a test SetupIntent (manual, Stripe test mode).

## PF3: Sites & modules (D07, enterprise SUPER_ADMIN)
Route `/settings/modules` (enterprise) linked from Sites. Monthly fee card, module summary cards, Sell More info
(read-only, "On/Off" as returned), Modules by site table with switches (org-wide toggles per module), info banner
verbatim, **Save changes** → `PUT /savers/modules` → recalculated preview; Download Excel. Prices are read-only.
Accept when tests cover switching Savers off showing the warning, save sending only changed switches, and
view-only hiding switches.

## PF4: Platform admin: Saveful Savers menu
Route `/admin/savers/[tab]`: **Marketplace · Businesses · Listings · Orders · Refunds & issues · Commercial settings ·
Market settings** (SPEC §13).
**Sessions:** PF4a Marketplace + Businesses + Listings · PF4b Orders + Refunds & issues (+ recall) · PF4c Commercial
settings + Market settings.
- Orders detail shows outbox delivery state; a **Replay** button (reason modal) on DEAD events calls
  `POST /admin/savers/outbox/:id/replay` (built by Basir in S6).
- **Issue a recall** (Refunds & issues tab): product, batch, reason, instructions, reason → `POST /admin/savers/recalls`.
- Marketplace KPIs (`/admin/savers/overview`); Businesses queue with suspend/unsuspend (reason modal); Listings search
  + remove (reason); Orders search by reference → detail with timeline, cancel, refund (amount, business-caused toggle,
  reason); Refunds & issues triage (propose, resolve) + flags review.
- **Commercial settings (D05)**: markets table, market editor (commission %, donation toggle, donated share,
  recipient, applies from, reason required), live example line from the preview, change history table linking to
  Platform Audit Log.
- Market settings (no design: reuse the D05 editor layout): one form per group from SPEC §3: **Timers**
  (cancellation cutoff, no-show grace, reservation TTL, issue window), **Limits** (purchase limits, max per customer,
  min discounts, min order), **Flags** (thresholds, window), **Allergens** (label list), **Date rules**, **Fee
  estimate**. `effectiveFrom` + reason required, same endpoint as D05.
Every write needs a reason (button disabled until filled). Accept when tests cover reason enforcement, D05 example
text, and that no consumer PII is rendered (only `consumerRef`).

## PF5: Platform admin: org Plan & modules (D06)
Add `{ id: "modules", label: "Plan & modules" }` to `ORG_DETAIL_TABS` (`lib/admin.ts:288`) and its panel: enterprise
prices (Connect, MFC, both, Savers commission override vs market rate, applies from), monthly fee breakdown lines,
Sell More agreement (monthly fee, credited against commission, commission %, onboarding fee: PB3 `sellMoreAgreement`), modules by site switches with a **Billing code** field per site (S16 `PUT /admin/sites/:siteId/billing-code`, reason required; also on the admin site form), billing model (`PLAN`/`MODULES`) with a "Move to module billing" action (S16 admin switch, reason) and past-due status, Cancel / Save changes with reason. `AdminPlans`
(`AdminNavPages.tsx`) stays read-only. Accept when the D06 fixture renders `$882` and "now $1,032" from the API.

## PF6: QA & release
- `docs/savers/QA.md` portal section walked on Chrome + Safari at 1280 and 1440 widths; keyboard navigation of tabs,
  tables and modals; focus trap in drawers; status pills have text, not colour only.
- `npm run build` clean; flag `NEXT_PUBLIC_SAVERS_ENABLED` documented in DEPLOYMENT; svforb `PORTAL_ORIGIN` set.

---

## PF7: Business billing: pay per site (svforb S16)
> Added 14 Dec 2026 in this repo's copy. **Port to the master `savers-milestones/milestones/3-saveful-enterprise.md`,
> then run `sync-docs.sh`**, or the next sync removes it.

**Why:** api/S16 lists "Billing → Switch to pay per site (app + portal)". Decision (product owner, 14 Dec 2026): the
business app does not handle payments, so this lives on the website only (Saveful-Business BA11 only routes the
billing pushes).

Tasks (built in `lib/moduleBilling.ts`, `components/business/ModuleBillingPanel.tsx`, `app/business/plans/page.tsx`)
1. Behind `NEXT_PUBLIC_SAVERS_ENABLED` ("1" or "true"); svforb 404s these routes while its own flag is off.
2. **On a plan** (`entitlements.billingModel` PLAN or absent), Super Admin, entitled: "Pay per site" card →
   `POST /billing/modules/switch { confirm: false }` → now vs per-site monthly (API values), table of sites (name,
   billing code, modules from `priceKey`, monthly or "Price not set"), "Prices exclude GST". Switch disabled while
   `complete: false`. Confirm dialog → `{ confirm: true }` → api/S16 message "From {startsOn} you'll be billed per
   site…", refetch entitlements.
3. Errors: 409 `SAVERS_MODULE_BILLING_UNAVAILABLE` by `details.reason` (TRIALING, PAST_DUE, NOT_CARD_BILLED,
   PRICES_INCOMPLETE, CURRENCY_MISMATCH, NO_SUBSCRIPTION, NOT_ACTIVE); `SAVERS_ALREADY_MODULE_BILLING` → refetch;
   403 / `SAVERS_VIEW_ONLY` → "Only your organisation's Super Admin…".
4. **Billed per site** (`billingModel` MODULES): "You pay per site" note; plan cards, enterprise card, trust pills
   and the billing-cycle toggle hidden; any plan route's 409 `MODULE_BILLING_ACTIVE` → "You're billed per site, so
   plans can't be changed here." Manage billing (Stripe portal) stays for card updates.
5. Failed payments: the existing "Payment due · Update your card" status on PAST_DUE stays; the S16 email links to
   Stripe's hosted invoice.

Not in PF7 (other milestones): D07 module switches with `chargedNowMinor` / `offFrom` "Keep it" (PF3); admin billing
code, admin opt-in, past-due list (PF5).

Accept when (after PF0 adds vitest): tests for each reason message, the MODULES state hiding the plan picker, the
switch disabled on `complete: false`; manual: on the test org (Stripe test mode) preview → switch → plan page shows
"You pay per site"; a trialing org sees "Available once your free trial ends."

