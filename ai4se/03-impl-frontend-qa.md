# AI4SE log for Stage 3 implementation by Member C

- **Owner.** Member C on branch `feat/frontend-qa`.
- **Owned paths.** `frontend/src/**` except locked `frontend/src/api/types.ts`, plus `backend/src/test/java/edu/tongji/offerpilot/e2e/**`, `docs/report/**`, `docs/slides/**`, and this log.
- **Shared baseline commit.** `f850f52` on `main`.

## Stage summary

- **Goal.** Build the React and TypeScript web client for OfferPilot against the V2 contract in `docs/openapi.yaml` and `frontend/src/api/types.ts` without modifying locked files or backend packages owned by Members A and B.
- **Steps delegated to AI.**
  1. Write runtime JSON boundary parsers in `frontend/src/api/parsers.ts` and a typed REST client in `frontend/src/api/client.ts` covering all 28 operations in `docs/openapi.yaml`, including student profile endpoints and domestic tech job pool endpoints.
  2. Write validation and presentation helpers in `frontend/src/lib/validation.ts` enforcing the boundaries and prohibitions in `docs/01-requirements.md`, plus a polling hook in `frontend/src/hooks/useJobPoller.ts` for all four async job types.
  3. Build three throwaway visual prototypes informed by prior personal workspace projects, then implement the selected Warm Editorial Paper theme across the global shell (`App.tsx`), the pinned `ProfileSidebar` with `Self-Introduction`, slide-over drawer modals (`SlideOverModal.tsx`, `ResumeImportModal.tsx`), and all four workspace pages (`JdMatchPage.tsx`, `ExperienceLibraryPage.tsx`, `PipelinePrepPage.tsx`, `AnalyticsObservabilityPage.tsx`).
  4. Verify TypeScript strict compilation, Vite production bundling, Node 24 boundary probes, untouched backend baseline tests, static hygiene, and live browser rendering.
- **Produced files.**
  - `frontend/src/index.css`
  - `frontend/src/api/parsers.ts` and `frontend/src/api/client.ts`
  - `frontend/src/lib/validation.ts`
  - `frontend/src/hooks/useJobPoller.ts`
  - `frontend/src/components/AiModeBadge.tsx`, `AlertBanner.tsx`, `JobStatusStrip.tsx`, `ProfileSidebar.tsx`, `ResumeImportModal.tsx`, `SlideOverModal.tsx`
  - `frontend/src/pages/JdMatchPage.tsx`, `ExperienceLibraryPage.tsx`, `PipelinePrepPage.tsx`, `AnalyticsObservabilityPage.tsx`
  - `frontend/src/App.tsx`
- **Verification checks performed.**
  1. `npm --prefix frontend run build` ran `tsc --noEmit && vite build` and exited with status 0 and zero TypeScript errors.
  2. Node 24 boundary probes imported `frontend/src/api/parsers.ts` and `frontend/src/lib/validation.ts` directly and passed all 14 probe groups covering `FR-01` through `FR-09`, `PR-02`, Unicode code-point counting, Chinese delimiter tag parsing, PDF size bounds, `topN` bounds, `selfRating` bounds, `graduationYear` bounds, and invalid enum rejection.
  3. `./backend/mvnw -f backend/pom.xml -B test` passed all 4 baseline smoke tests (`Tests run: 4, Failures: 0, Errors: 0, Skipped: 0`).
  4. Live browser verification on `vite preview` at `http://127.0.0.1:4173/` inspected all four tabs, the pinned student profile sidebar, and the Edit Profile, Import Resume, Paste Custom JD, and Add Card slide-over drawers with zero uncaught console errors.
- **Stage 3 Member C commits.** Recorded on branch `feat/frontend-qa` and linked in PR #3 against `main`.

## Coordination with Member D

The team approved a fourth contributor and asked how to avoid duplicating Member C's integration work. On the shared baseline `7471953`, we reviewed the list and summary code in PR #5 (`4675254`) and assigned D a separate performance workload, regression tests and a narrowly scoped read-path change. Member C retains end-to-end QA and final packaging. D will record measurements in a separate log. The query estimate is a hypothesis.

The handoff is in commit `b1cf3af`. On the documentation branch, `./backend/mvnw -f backend/pom.xml test` passed all four scaffold tests. `npm --prefix frontend ci --no-fund --no-audit` and `npm --prefix frontend run build` succeeded with the existing bundle-size warning. `git diff --cached --check` passed. We checked the four ownership rows, the roster placeholders and the links to the list implementation and its existing test.

## AI exchanges and team decisions

All personal identifiers and credentials have been omitted.

### Exchange 1. Contract-first API parsing without unsafe type assertions

- **Prompt summary.** Implement Member C's frontend client against `docs/openapi.yaml` while obeying `AGENTS.md` and leaving `frontend/src/api/types.ts` untouched.
- **AI output summary.** Built `frontend/src/api/parsers.ts` with explicit runtime validation for every response schema and enum, returning typed values with zero `any` types or `as` casts, paired with `frontend/src/api/client.ts`.
- **Team decision.** Accepted. Catching schema drift at the HTTP boundary makes integration with Member A and Member B easier to diagnose during merge.

### Exchange 2. Fixing strict TypeScript widening in async job polling

- **Prompt summary.** Run `tsc --noEmit && vite build` after implementing `useJobPoller.ts` and all four pages.
- **AI output summary.** Initial `tsc --noEmit` failed on `src/hooks/useJobPoller.ts` line 35 because an inline array literal combined with `.slice(0, 6)` widened `status: 'QUEUED'` to `string`.
- **Team decision.** Revised. Extracted a typed `const nextEntry: ActivePollEntry` instead of adding a type cast, preserving strict type checking.

### Exchange 3. Replacing generic admin styling and adding profile bio plus domestic tech job discovery

- **Prompt summary.** Review the initial Slate Tailwind preview. The first version looked like a generic admin template, omitted a student profile with a self-introduction, and lacked domestic Chinese tech job recommendations.
- **AI output summary.** Built three throwaway HTML prototypes for side-by-side browser comparison, upgraded the shared `main` baseline (`f850f52`) with `FR-08` Student Profile and `FR-09` Domestic Tech Job Pool backed by V2EX Jobs, RubyChina Jobs, and a curated China campus pool, and rebuilt the frontend in the selected Warm Editorial Paper direction.
- **Team decision.** Accepted. Moving form inputs into slide-over drawers, pinning the student profile sidebar, and defaulting to `Discover & Match` kept the workspace airy and aligned with real Chinese CS student job searches.

### Exchange 4. Fixing sticky sidebar stacking context in the Edit Profile drawer

- **Prompt summary.** Inspect all slide-over drawers and tabs on the live preview build at 1280x800.
- **AI output summary.** Live inspection caught that opening `Edit Profile & Bio` inside the sticky `ProfileSidebar` left the main search input painting above the drawer, because `position: sticky` created a lower stacking context than `<main>`. It also spotted a clipped placeholder in `ExperienceLibraryPage`.
- **Team decision.** Revised. Moved `SlideOverModal` rendering into `document.body` through React `createPortal`, added backdrop click dismissal, aligned the `Discover & Match` header action row, and shortened the skill filter placeholder.

### Exchange 5. Simplifying layout density and localizing the UI into Chinese

- **Prompt summary.** Review the rebuilt Warm Editorial Paper preview. The page still had repeated buttons, stacked offline banners above empty boxes, and English UI copy.
- **AI output summary.** Removed duplicate `Sync` and `Edit Profile` buttons, moved demo and reset controls into the quiet footer links, merged offline notices into a single calm empty card per page, narrowed the profile sidebar to 268 px with a compact three-metric strip, and localized all visible labels, drawers, validation messages, and charts into concise Chinese.
- **Team decision.** Accepted. The workspace now matches the uncluttered editorial feel while keeping all 28 OpenAPI operations wired and ready for backend integration.

### Exchange 6. Adopting native HeroUI v2.8 components and redesigning the student profile layout

- **Prompt summary.** Review the custom Tailwind layout. The permanent left profile sidebar felt cramped and hand-styled; switch to native HeroUI components and redesign the student profile surface.
- **AI output summary.** Installed `@heroui/react@2.8.10` and `framer-motion@11.18.2` compatible with React 18 and Tailwind 3, configured `heroui()` in `frontend/tailwind.config.js` covering both hoisted and nested `@heroui/theme` paths, wrapped the app in `HeroUIProvider`, replaced custom controls with native HeroUI `Navbar`, `Tabs`, `Card`, `Avatar`, `Chip`, `Button`, `Input`, `Textarea`, `Select`, `Drawer`, `Progress`, `Accordion`, `Table`, and `Alert`, and replaced the cramped left sidebar with a top-right Navbar avatar plus a full-width horizontal `ProfileHeaderCard` on the main discovery view.
- **Team decision.** Accepted by user request. Adding HeroUI touches `frontend/package.json`, `frontend/package-lock.json`, and `frontend/tailwind.config.js` on `feat/frontend-qa` only, with zero overlap against Member A or Member B backend branches.

### Exchange 7. Deferring cross-module backend E2E tests until Member A and B merge

- **Prompt summary.** Decide whether to commit backend E2E tests under `backend/src/test/java/edu/tongji/offerpilot/e2e/` on `feat/frontend-qa` before Member A and Member B land their REST controllers.
- **AI output summary.** Adding E2E tests calling unimplemented endpoints now would fail `./backend/mvnw test` and break GitHub Actions CI, violating `AGENTS.md` Rule 7.
- **Team decision.** Accepted deferral. Kept `feat/frontend-qa` green on CI and scheduled cross-module E2E tests for Stage 4 right after Member A and Member B merge to `main`.
