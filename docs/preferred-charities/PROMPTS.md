# Preferred Charities — Enterprise web prompts (host only)

Paste one prompt per new session, in order, starting in
`/Users/swagatkumardash/projects/Saveful-enterPrise`. Backend B1–B7 must be live on the dev API.

---

## E1 — Types & service layer

```
Read /Users/swagatkumardash/projects/Saveful-enterPrise/docs/preferred-charities/BASE_PROMPT.md and follow it.
You are implementing milestone E1 from docs/preferred-charities/MILESTONES.md.

Goal: the web can read and send every preferred-charities field in SPEC §9. No UI change.

Tasks:
1. Read lib/consolidated/types.ts and lib/consolidated/service.ts end to end (normalizeGroup,
   normalizeDashboard, normalizeListItem, normalizeSchedule, scheduleBody, listCollections,
   updateCollection, error handling in lib/s4bClient.ts).
2. Add the types listed in MILESTONES E1 with the exact enum values from SPEC §5/§9.
3. Normalisers: normalizeCharityRef, normalizeInvitation, normalizeOffer, normalizeCharitySummary;
   unknown enum values → safe fallback; missing → ANY_NEARBY / [] / null ("Absent from an older backend").
4. Service: getCharityOptions, offerToEveryone, releaseToEveryone; listCollections tab 'overdue';
   updateCollection accepts collectorMode + preferredCharitySiteIds and returns removedCharities;
   scheduleBody passes collectorMode, preferredCharitySiteIds, rememberForGroup. Add a small helper
   `preferredError(err)` → { code, siteIds?, reason?, listingId? } for PC_* errors.
5. Verify against the live dev API (logged in as a host in the running app, call each endpoint once)
   and compare raw JSON to SPEC §9. If anything differs, STOP and ask me which to follow.

Verify: npx tsc --noEmit, npm run lint, npm run build. Paste raw + normalised samples for dashboard,
list item, group and charity-options in the report.
```

---

## E2 — Schedule form + Choose charities

```
Read /Users/swagatkumardash/projects/Saveful-enterPrise/docs/preferred-charities/BASE_PROMPT.md and follow it.
You are implementing milestone E2 from docs/preferred-charities/MILESTONES.md.

Goal: SPEC §7.1 + §7.2 exactly (screens S1, S2, S3, S6, S7; AC1, AC2, AC3, AC9, AC10; BR10, BR12).
Open the brief's screens in SPEC for reference; copy every string from SPEC §7.

Tasks:
1. Read app/business/collections/schedule/page.tsx fully (modes, Section, payloadBase, the group
   defaults useEffect + contactTouched, submit/send/lock, validateTimes, to12, the time state for
   "Sites must list food by"), components/consolidated/parts.tsx MethodSelector (its selected
   green border/tint is the style to reuse), DeclarationCheckbox, forms.tsx SiteMultiSelect, Modal.tsx.
2. components/consolidated/CharityPicker.tsx — reusable (SPEC §13.4): props { visible, groupId, pointId,
   initial: CharityRef[], max = 3, onClose, onConfirm(CharityRef[]) }. Full-screen under 640 px, Modal
   on desktop. Search "Search by name or suburb" (300 ms debounce → getCharityOptions); helper text;
   sections "Collected from you before" / "Also nearby" (keep API order = by distance); rows
   "{name}" + "{d} km, chilled food OK" | ", no fridge" | nothing; selected row green border/tint +
   ticked box; at max, other boxes disabled; footer "Use 1 charity" / "Use {n} charities" / "Use any
   nearby charity" (0 → onConfirm([])); states per SPEC §7.2.8. Keep selected charities that aren't
   in the current search results visible at the top.
3. components/consolidated/WhoShouldCollect.tsx — controlled: { mode, charities, remember,
   showRemember, listByLabel, compact, disabledReason, locked, error, onModeChange, onCharitiesChange,
   onRememberChange, onExpand, onOpenPicker }. One white card with two radio options (real radios,
   keyboard accessible), expanded Preferred content per §7.1.6, compact card per §7.1.8, disabled
   Preferred per §7.1.10, locked read-only per X6.
4. Wire into the page AFTER "Drop-off window & deadline" and BEFORE "Participating sites", in create,
   editSeries and editOccurrence:
   - On group/point load call getCharityOptions({ pointId, siteIds: remembered }) once: eligibleCount
     drives §7.1.10; selected drives the BR12 drop + notice; remembered + eligible → Preferred
     pre-selected, compact card.
   - Selecting Preferred with 0 charities opens the picker; picker returning [] reverts to Any nearby.
   - Any nearby keeps charities in state; payload sends [] only when mode = ANY_NEARBY.
   - Remember ticked by default (create + editSeries only).
   - Point change → re-run eligibility for chosen charities, drop + notice.
   - Validation: Preferred + 0 → inline "Choose at least one charity", no request.
   - Late-save notice (X7, < 60 min to list-by) — not blocking.
   - editOccurrence: load from the dashboard (collectorMode + current-round invitations not CLOSED →
     CharityRef[]); lock per SPEC §6.4 using offer.stage; if date/window/point changed and
     offer.stage = ACCEPTED → showConfirmAlert with the §7.1.12 text; after save show
     removedCharities via showInfoAlert.
   - Map PC_* errors to friendly messages (PC_CHARITY_NOT_ELIGIBLE names the charities).

Browser QA (Claude in Chrome): QA.md §2 rows AC1, AC2, S2, AC3, S3, §7.1, AC10, BR12, BR10, X6 at
375 px and desktop; network bodies match SPEC §9.2; GIF "E2_who_should_collect.gif". Then tsc / lint
/ build and report.
```

---

## E3 — Collection dashboard

```
Read /Users/swagatkumardash/projects/Saveful-enterPrise/docs/preferred-charities/BASE_PROMPT.md and follow it.
You are implementing milestone E3 from docs/preferred-charities/MILESTONES.md.

Goal: SPEC §7.4 (screen S5; US4, US5, AC8; X2 host-only release; X5 Call/Message).

Tasks:
1. Read app/business/collections/[collectionId]/page.tsx fully: NextStep(), StepCard, action pattern
   (lock refs + showConfirmAlert), existing tel: link, how the dashboard state refreshes, and the
   existing PUBLISHED / CLAIMED cards.
2. A CharityStep component rendered by NextStep when collectorMode = PREFERRED_FIRST:
   - WAITING: "Waiting for a charity", "Pickup {window}", invitation rows (name + pill: No reply yet
     orange / Not this time grey / Accepted green / Can't make it grey), "At {list-by} on the day, this
     opens to every nearby charity.", "Offer to everyone now" → confirm (SPEC text) → offerToEveryone →
     render the returned dashboard.
   - ACCEPTED: "{Charity} will collect", "Pickup {window}", Call (tel:) / Message (sms:) — hide a
     button if no phone.
   - EXCLUSIVE: same title + "Published to {Charity}. Only they can see it until you release it.";
     from pickupStartAt while unclaimed, the warning Notice; "Release to everyone" → confirm (SPEC
     text, warns they may be on the way) → releaseToEveryone. No automatic release exists — never
     imply one in copy.
   - OPENED_TO_ALL: Notice with the reason sentence.
   - CLAIMED: existing card + Call / Message.
   Merge with the existing PUBLISHED/CLAIMED cards so nothing is duplicated; if the layout choice is
   unclear, ask me with 2 options and a recommendation.
3. 409 → showInfoAlert("This collection has changed — showing the latest.") + refetch.
4. ANY_NEARBY collections look exactly as before (compare in the browser).

Browser QA: QA.md §2 rows US4/S5, AC8, S5/X5, X2 (drive charity replies via the app or API — ask me
for charity accounts); GIF "E3_dashboard.gif". tsc / lint / build. Report.
```

---

## E4 — Collections list + Updates

```
Read /Users/swagatkumardash/projects/Saveful-enterPrise/docs/preferred-charities/BASE_PROMPT.md and follow it.
You are implementing milestone E4 from docs/preferred-charities/MILESTONES.md.

Goal: SPEC §7.5 (screen S8, AC11, X4) and host Updates.

Tasks:
1. Read app/business/collections/list/page.tsx (Tab, EMPTY, Segmented, CollectionCard), grep the repo
   for links into the list with ?tab=, and read components/business/BusinessUpdatesView.tsx to see
   whether it shows consolidated activity.
2. Tabs Overdue · Active · Upcoming · Past (default Active, rename "Today" → "Active"), ?tab=overdue,
   EMPTY.overdue copy from MILESTONES E4.
3. CollectionCard: chip (Pill: green / orange / grey from the palette) + sub-line under the
   "{point}, {window}" line, per the SPEC §7.5 table; none for CLOSED.
4. Updates: if BusinessUpdatesView lists consolidated collections, show preferred-charity events
   (accepted, declined, opened to all, not claimed). If it doesn't list consolidated activity at all,
   ask me (AskUserQuestion) whether to add it — recommend "add a compact section like the app's
   ConsolidatedUpdatesSection".

Browser QA: QA.md §2 row AC11 with every chip variant; 375 px + desktop; GIF "E4_list.gif".
tsc / lint / build. Report.
```

---

## E5 — End-to-end QA

```
Read /Users/swagatkumardash/projects/Saveful-enterPrise/docs/preferred-charities/BASE_PROMPT.md and follow it.
You are running milestone E5 from docs/preferred-charities/MILESTONES.md.

1. Ask me for the dev API URL, host login, and how to act as charities A–F (app builds or tokens).
2. Walk every row of QA.md §2 in Chrome, in order, at desktop and 375 px; perform charity actions in
   the app or via API between steps.
3. Tick rows in docs/preferred-charities/QA.md with ✅/❌ + short notes.
4. Fix web bugs within scope; for backend bugs write a precise report (endpoint, body, expected per
   SPEC, actual) and ask me how to proceed.
5. Final tsc / lint / build; GIF "E5_full_flow.gif" (schedule → replies → publish → claim).
Report with the QA table and fixes.
```
