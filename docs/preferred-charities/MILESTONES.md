# Preferred Charities — Enterprise web milestones (Saveful-enterPrise)

Product rules: `SPEC.md` (this folder; v2, built from the client brief; canonical copy in `svforb`).
Prompts: `PROMPTS.md`, each of which starts with `BASE_PROMPT.md`. Testing: `QA.md` §2.

**This web app is host-only** (the business/enterprise side). It has no charity screens. Charities use the
mobile app.

**Prerequisite:** backend B1–B7 are live on the dev API this app points at.

## Status
| # | Milestone | Brief coverage | Status |
|---|---|---|---|
| E1 | Types & service layer | SPEC §9 | ✅ Built (tsc/lint/build pass; shapes checked against svforb source) |
| E2 | Schedule form "Who should collect?" + Choose charities | S1, S2, S3, S6, S7; AC1–AC3, AC9, AC10; BR1, BR2, BR10, BR12 | 🟡 Built — browser QA pending |
| E3 | Collection dashboard | S5; US4, US5; AC8; X2, X5 | 🟡 Built — browser QA pending |
| E4 | Collections list + Updates | S8; AC11; X4 | 🟡 Built — browser QA pending |
| E5 | End-to-end QA | QA.md §2 | 🟡 Partly run 13 Dec — see QA.md §2 notes |

---

## E1 — Types & service layer
**Files:** `lib/consolidated/types.ts`, `lib/consolidated/service.ts`.
- Types named as in SPEC §9:
  - Enums: `CollectorMode`, `PreferredStatus`, `OpenToAllReason`, `InvitationStatus`, `InvitationClosedReason`, `OfferStage`.
  - Shapes: `CharityRef`, `CharityOptions` (+ `selected`), `Invitation`, `CollectionOffer`, `CharitySummary`.
- Extended types:
  - `CollectionDashboard`, `CollectionListItem`, `ConsolidatedGroup`, `ConsolidatedSchedule` and `SchedulePayload`.
  - The `updateCollection` input and its `removedCharities` response.
- Normalisers tolerate an older backend: missing values become `ANY_NEARBY`, `[]` or `null`, with the comment "Absent from an older backend".
- Service:
  - New methods: `getCharityOptions(groupId, {pointId?, q?, siteIds?})`, `offerToEveryone(id)` and `releaseToEveryone(id)`.
  - `listCollections` accepts `'overdue'`.
  - Parse `PC_*` error codes, including `siteIds`, `reason` and `listingId`.
- **Accept when:** `npx tsc --noEmit`, `npm run lint` and `npm run build` pass, and the live API JSON matches SPEC §9 (or you stopped and asked).

## E2 — Schedule form + Choose charities
**Files:**
- `app/business/collections/schedule/page.tsx`
- new `components/consolidated/WhoShouldCollect.tsx`
- new `components/consolidated/CharityPicker.tsx`, a reusable component (SPEC §13.4).

Every point of SPEC §7.1 and §7.2, specifically:
- **Placement and layout**:
  - The section sits **after "Drop-off window & deadline", before "Participating sites"**.
  - It is one white card; Preferred is on top; the selected option gets the green border and tint of "How will food reach the collection point?".
- **Defaults and memory**:
  - Default is Any nearby. Preferred is pre-selected when the group has remembered charities.
  - Choosing Preferred with none chosen opens the picker immediately.
  - Switching to Any nearby collapses the section but keeps the charities until saved.
- **Expanded state**: the list with distances, **Change charities**, the live "If nobody accepts by {list-by}" line, and **Remember for this group** ticked by default.
- **Remembered group** (S7): the compact card with **Change**. The BR12 re-check goes through `getCharityOptions({siteIds})`, and dropped charities show a notice.
- **Picker**:
  - Full-screen on mobile widths and a modal on desktop, with search and the helper text.
  - Two groups, sorted by distance. Rows show distance plus the chilled-food text, and there's no radius line.
  - At 3 selections the rest are disabled.
  - The button reads Use 1 / Use N / **Use any nearby charity**, and the last one reverts the form.
  - Loading, empty, no-eligible and error states.
- **Edge states**: no eligible charities → Preferred disabled with the explanation. The late-save warning shows under 60 min. Preferred with 0 charities shows an inline error.
- **Payloads**:
  - create/editSeries send `collectorMode`, `preferredCharitySiteIds` and `rememberForGroup`.
  - editOccurrence sends the first two.
- **BR10**: the confirm when changing date, window or point with an accepted charity, then show `removedCharities` after saving.
- **X6**: the section is locked after publish.

## E3 — Collection dashboard
**File:** `app/business/collections/[collectionId]/page.tsx` (`NextStep()` / `StepCard`).
- SPEC §7.4 exactly:
  - **WAITING**: "Waiting for a charity" with the reply pills, the fallback line, and **Offer to everyone now** (confirm).
  - **ACCEPTED**: "{Charity} will collect" with **Call** / **Message**.
  - **EXCLUSIVE**: the published note, the "hasn't claimed yet" notice once pickup starts, and **Release to everyone** (confirm with the late-charity warning). It is **host-only**; nothing releases automatically.
  - **OPENED_TO_ALL**: the sentence for each reason.
  - **ANY_NEARBY**: unchanged.
- Actions are double-submit guarded. On success, render the returned payload. On a 409, show an info alert and refresh.

## E4 — Collections list + Updates
**Files:** `app/business/collections/list/page.tsx`; `components/business/BusinessUpdatesView.tsx`, if it shows consolidated updates.
- Tabs are Overdue · Active · Upcoming · Past (default Active), and `?tab=overdue` works. The empty state for Overdue reads "Nothing overdue" / "Collections that need a charity or a pickup confirmation show here."
- The chip and sub-line on each card follow the SPEC §7.5 table (AC11).
- The host Updates on the web show the preferred-charity events, when that view lists consolidated activity. Ask if it's unclear whether it should.

## E5 — End-to-end QA
Walk every row of `QA.md` §2 in Chrome against the dev API, at desktop and 375 px. Fix web bugs, and report backend bugs precisely. Finish with `tsc`, `lint` and `build`.
