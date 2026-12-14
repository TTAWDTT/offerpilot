# AI4SE log - Stage 3: Implementation (Member C - Frontend, QA, and Delivery)

- **Owner:** Member C (`feat/frontend-qa`)
- **Owned paths:** `frontend/src/**` (excluding locked `frontend/src/api/types.ts`), `backend/src/test/java/edu/tongji/offerpilot/e2e/**`, `docs/report/**`, `docs/slides/**`, and this log.
- **Shared baseline commit:** `a30b47d2aaf80f3ed022ea29f2eefd5d30cb0016`

## Stage summary

- **Goal:** Build the complete four-page React and TypeScript web client for OfferPilot strictly against `docs/openapi.yaml` and `frontend/src/api/types.ts` without touching locked baseline files or backend packages owned by Members A and B.
- **Steps delegated to AI:**
  1. Write strict runtime JSON boundary parsers (`frontend/src/api/parsers.ts`) and a full typed REST client (`frontend/src/api/client.ts`) covering all 23 endpoints in `docs/openapi.yaml`.
  2. Write input validation and presentation helpers (`frontend/src/lib/validation.ts`) enforcing every boundary and prohibition rule from `docs/01-requirements.md`, plus a polling hook (`frontend/src/hooks/useJobPoller.ts`) for async JMS jobs.
  3. Implement shared UI components (`AiModeBadge.tsx`, `JobStatusStrip.tsx`, `AlertBanner.tsx`), all four pages (`ExperienceLibraryPage.tsx`, `JdMatchPage.tsx`, `PipelinePrepPage.tsx`, `AnalyticsObservabilityPage.tsx`), and the global workspace shell (`App.tsx`).
  4. Verify strict TypeScript compilation, Vite production bundling, Node 24 boundary-probe assertions, untouched backend baseline tests, and live browser rendering across all four tabs.
- **Produced files:**
  - `frontend/src/api/parsers.ts` and `frontend/src/api/client.ts`
  - `frontend/src/lib/validation.ts`
  - `frontend/src/hooks/useJobPoller.ts`
  - `frontend/src/components/AiModeBadge.tsx`, `JobStatusStrip.tsx`, `AlertBanner.tsx`
  - `frontend/src/pages/ExperienceLibraryPage.tsx`, `JdMatchPage.tsx`, `PipelinePrepPage.tsx`, `AnalyticsObservabilityPage.tsx`
  - `frontend/src/App.tsx`
- **Verification checks performed:**
  1. `npm --prefix frontend run build` (`tsc --noEmit && vite build`) passed with 0 TypeScript errors.
  2. Node 24 spec-probe test run verified 30 assertions covering `FR-01` to `FR-07`, `PR-02`, Unicode code-point counting, PDF size limits, `topN` limits, `selfRating` limits, and enum boundary rejection in `parsers.ts`.
  3. `./backend/mvnw -f backend/pom.xml -B test` passed all 3 baseline tests unedited (`Failures: 0, Errors: 0`).
  4. Live browser verification on `vite preview` (`http://127.0.0.1:4173/`) inspected all four tabs, form toggles, and 7-column Kanban board with zero uncaught console errors.
- **Stage 3 Member C commits:** Recorded on branch `feat/frontend-qa` and linked in its Pull Request to `main`.

## AI exchanges and team decisions

All personal identifiers and credentials have been omitted.

### Exchange 1: Contract-first API parsing without unsafe type assertions

- **Prompt summary:** Implement Member C's frontend client against `docs/openapi.yaml` while obeying `AGENTS.md` (do not edit `frontend/src/api/types.ts` or `frontend/package.json`).
- **AI output summary:** Built `frontend/src/api/parsers.ts` with explicit runtime validation for every schema and enum, returning strictly typed responses with zero `any` or `as` casts, paired with `frontend/src/api/client.ts` covering all 23 contract operations.
- **Team decision:** **Accepted.** Catching schema drift at the HTTP boundary makes integration with Member A and Member B easier to diagnose during merge.

### Exchange 2: Catching strict TypeScript widening in async job polling

- **Prompt summary:** Run `tsc --noEmit && vite build` after implementing all four pages and `useJobPoller.ts`.
- **AI output summary:** Initial `tsc --noEmit` failed on `src/hooks/useJobPoller.ts:35` because an inline array literal combined with `.slice(0, 6)` widened `status: 'QUEUED'` to `string`.
- **Team decision:** **Revised.** Extracted a typed `const nextEntry: ActivePollEntry` instead of adding a type cast, keeping strict type checking intact without weakening compiler guarantees.

### Exchange 3: Cleaning developer-internal error copy spotted during live browser check

- **Prompt summary:** Inspect the rendered preview build across all four tabs in a live browser and inspect the captured screenshot.
- **AI output summary:** All four tabs rendered cleanly with zero console errors, and the captured screenshot showed an offline warning banner on `AnalyticsObservabilityPage` that mentioned Member A and Member B merge status.
- **Team decision:** **Revised.** Replaced the internal team wording with user-facing guidance telling the operator to start the backend on port 8080 and refresh metrics.

### Exchange 4: Deferring cross-module backend E2E tests until Member A and B merge

- **Prompt summary:** Decide whether to commit failing backend E2E tests under `backend/src/test/java/edu/tongji/offerpilot/e2e/` on `feat/frontend-qa` before Member A and Member B land their REST controllers.
- **AI output summary:** Adding E2E tests calling unimplemented `/api/experiences` endpoints now would break `./backend/mvnw test` and fail GitHub Actions CI, violating `AGENTS.md` Rule 7.
- **Team decision:** **Accepted deferral.** Kept `feat/frontend-qa` green on CI now and scheduled the cross-module backend E2E tests for Stage 4 immediately after Member A and Member B merge to `main`.
