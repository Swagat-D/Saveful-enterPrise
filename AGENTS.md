<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Saveful-enterPrise — Saveful Savers guide

Saveful for Business web portal (Business, Enterprise, Site workspace and Platform Admin): Next.js 16.3.1 App Router,
React 19, Tailwind v4, recharts, xlsx, zustand. This repo is the UI; its API is svforb via `lib/api.ts` `apiFetch`
(`NEXT_PUBLIC_API_BASE_URL`). For Savers the same engineer also builds the portal's svforb endpoints (below).

## Current work: Saveful Savers (D01–D03, D05–D07, admin Savers menu, browser workflows)
- **You own backend + frontend** (like saveful-india-web): the portal's endpoints inside `~/Documents/saveful/svforb`
  (PB0–PB3) **and** the portal UI here (PF0–PF6). Build each feature API first, then screen.
- Start every session with `docs/savers/BASE_PROMPT.md`, then your milestone in `docs/savers/MILESTONES.md`. That
  file is the complete spec for both halves (svforb working rules, foundation services you use, order of work).
- Check whether Basir's foundations (svforb S0–S15) are done in `docs/savers/SVFORB_MILESTONES.md`. If one is
  missing, build the UI against MSW mocks and tell Basir; never build a foundation yourself.
- When working in svforb, follow svforb's `AGENTS.md` too: **never** run migrations, seeds or scripts against
  anything but local Docker / test DB; PB tasks add no tables (ask Basir if you think one is needed).
- APIs: `docs/savers/CONTRACT.md` §B (business), §E (admin), §I (error codes). Never invent fields.
- **Design:** `docs/savers/DESIGN.md` + `docs/savers/design/desktop/` (`png/D0x-*.png`, then `code/D0x-*.html` in a
  browser for exact copy). Colour guide `docs/savers/design/colour-guide.png`. Portal green stays `#2D5F4F`; Savers
  tokens go in both `app/globals.css` `@theme inline` and `tailwind.config.ts` (+ `lib/ui/palette.ts`).
- Reuse `components/business/kit.tsx`, AdminChrome and `BusinessInsightsView.tsx`; Sell More screens (D08–D11) are not in scope.

## Commands (gate)
```bash
# portal (this repo)
npm run lint
npx tsc --noEmit
npm test            # after PF0 adds vitest
npm run build

# svforb (for PB tasks, run in ~/Documents/saveful/svforb)
docker compose up -d postgres-test redis
npx tsc --noEmit && npm run lint      # lint runs eslint --fix: review its diff
npm test && npm run test:savers:int
```

## Rules
- No client-side money maths; all figures from svforb. Do not extend the admin localStorage overlays in `lib/admin.ts`.
- Savers UI only with `NEXT_PUBLIC_SAVERS_ENABLED=1`. Never point the API base at production while testing writes;
  for local end-to-end use svforb at `http://localhost:3000/api/v1`.
- No commits, pushes or branches unless asked. Ask (with a recommendation) when anything is unclear.
