<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Saveful-enterPrise — Saveful Savers guide

Saveful for Business web portal (Business, Enterprise, Site workspace and Platform Admin): Next.js 16.3.1 App Router,
React 19, Tailwind v4, recharts, xlsx, zustand. This repo is the UI; its API is svforb via `lib/api.ts` `apiFetch`
(`NEXT_PUBLIC_API_BASE_URL`). For Savers this repo is **frontend only**: all svforb endpoints are built by Basir.

## Current work: Sell More
- Business-to-business marketplace. Everything is in `docs/savers/sell-more/`: start with `README.md` and `BASE_PROMPT.md`,
  then your milestone in `MILESTONES.md` (PM0–PM6, SG3). `CONTRACT.md` is binding; it is the same in the three repos.
- **Branch: `main`** (user, 25 Dec 2026), hidden behind its own switch. Message `feat(sell-more): <milestone id> <title>`.
- Savers screens and behaviour must not change, except where the milestone says so.

## Saveful Savers (D01–D03, D05–D07, admin Savers menu, browser workflows)
- **Branch: `main`** since 25 Dec 2026 (user's decision; `feature/savers` is merged and no longer used). Message
  `feat(savers): <milestone id> <title>` or `fix(savers): …`. Savers stays hidden behind its flag until launch.
- **You build screens and connect them (PF0–PF6).** All backend, including the portal-only svforb endpoints
  (PB1–PB3), is Basir's. Never write svforb code.
- Start every session with `docs/savers/BASE_PROMPT.md`, then your milestone in `docs/savers/MILESTONES.md`.
- Before connecting a screen, read Basir's **API handoff** for it: `docs/savers/api/<milestone>.md` (endpoints,
  examples, errors → what to show), Swagger at `http://localhost:3000/api/docs` when svforb runs locally, and the
  fixtures in `docs/savers/contracts/fixtures/`. How it works: `docs/savers/API_HANDOFF.md`.
- No handoff yet? Build against MSW mocks from `CONTRACT.md`, then swap to the fixtures. Backend progress:
  `docs/savers/SVFORB_MILESTONES.md`. Missing or unclear field → ask Basir; never work around it in the browser.
- APIs: `docs/savers/CONTRACT.md` §B (business), §E (admin), §I (error codes). Never invent fields.
- **Design:** `docs/savers/DESIGN.md` + `docs/savers/design/desktop/` (`png/D0x-*.png`, then `code/D0x-*.html` in a
  browser for exact copy). Colour guide `docs/savers/design/colour-guide.png`. Portal green stays `#2D5F4F`; Savers
  tokens go in both `app/globals.css` `@theme inline` and `tailwind.config.ts` (+ `lib/ui/palette.ts`).
- Reuse `components/business/kit.tsx`, AdminChrome and `BusinessInsightsView.tsx`. Sell More pages (D08–D11) have their own milestones (above).

## Commands (gate)
```bash
# portal (this repo)
npm run lint
npx tsc --noEmit
npm test            # after PF0 adds vitest
npm run build
```

## Rules
- No client-side money maths; all figures from svforb. Do not extend the admin localStorage overlays in `lib/admin.ts`.
- Savers UI only with `NEXT_PUBLIC_SAVERS_ENABLED=1`. Never point the API base at production while testing writes;
  for local end-to-end use svforb at `http://localhost:3000/api/v1`.
- No commits, pushes or branches unless asked. Ask (with a recommendation) when anything is unclear.
