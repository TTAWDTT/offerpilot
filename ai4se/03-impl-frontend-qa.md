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

### Exchange 8. Making job comparison and follow-up easier

The reviewer found the Chinese HeroUI version in `2466d20` too generic. That revision had already landed on `main` in `7471953`. This follow-up stays in Member C's frontend scope and keeps the shared types, API contracts and dependencies unchanged.

- **Accepted changes.** The profile now opens from the header. The job list stays beside the selected posting on desktop. On mobile, returning from a posting brings the selected row back into view. Search, filters and unsaved interview notes survive navigation within the session. Each application has its own note draft. The review page puts progress and study topics above the technical details.
- **Problem found during review.** Starting with an empty workspace, a successful feed sync showed eight processed items but left the list empty. The browser recorded a completed job response without a subsequent recommendation request. The original poller collected completion callbacks inside a React state updater and tried to execute them before React necessarily ran that updater. The revised poller refreshes the workspace directly from the completed responses. Repeating the same flow produced the follow-up GET and eight visible results.
- **Mobile corrections.** A stage picker extended beyond a 360 px viewport when the minimum width applied only to its contents. Applying it to the positioned popover kept all choices on screen. The match report now displays the selected number of experiences explicitly. Long posting tests also caught a stale scroll position hiding the role title.

**Verification**

- `npm --prefix frontend run build` exited 0 with strict TypeScript checks. Vite reported an 843.13 kB entry chunk (238.34 kB gzip) and its chunk-size warning.
- `./backend/mvnw -f backend/pom.xml test` passed 4 scaffold smoke tests with 0 failures, 0 errors and 0 skipped.
- Browser checks used the production frontend on loopback and temporary API responses outside the repository. The four pages fit 320, 360, 390, 768, 1024, 1280 and 1440 px widths without document overflow, nested buttons or JavaScript errors. At 360 and 1280 px the checks covered filtering, draft retention, profile changes, job tracking, rematching, Markdown copy and download, stage changes, per-application note isolation, PDF rejection, text submission and cancellation of destructive actions. A separate disconnected run verified retry on all four pages before switching to isolated empty-workspace responses.
- `git diff --check` returned no whitespace errors. The preview records and browser probes remain local to the review session. Live controller, JMS and model integration still require the other members' implementations.

### Exchange 9. Restoring the native HeroUI design

The reviewer rejected the green theme in `aef52e9` and requested HeroUI's original visual treatment. We removed the global color, radius, border, shadow and control overrides. The existing HeroUI theme now supplies the controls and their interaction states. A generated blue paper airplane illustrates the search area. The image is bundled locally and has no text or controls embedded in it.

A narrow-window check found that the city selection highlight could retain its desktop width after resizing. HeroUI's full-width tabs now distribute available space across the filters. The split job view, per-application drafts and async completion behavior from the previous revision remain in place.

- `npm --prefix frontend run build` passed TypeScript and production bundling. The hero image is 249.54 kB. Vite still reports a chunk-size warning for the 948.75 kB entry (269.10 kB gzip).
- Browser checks on the production build covered all four pages at 320, 360, 390, 768, 1024, 1280 and 1440 px without document overflow or script errors. At 360 and 1280 px the filter, draft, profile, stage, rematch, Markdown, import validation and cancellation checks passed using temporary API fixtures outside the product. A fresh load of the local preview confirmed the new layout in the review panel.
- `git diff --check` passed. No backend, shared schema, build configuration or dependency changes were needed.

### Exchange 10. Chinese and Latin typography

Following `cfba3e1`, the reviewer requested STZhongsong for Chinese and Times New Roman for English. The shared font stack now selects Times New Roman for Latin text and digits, then STZhongsong for Chinese. The brand and technical values inherit it. Devices without STZhongsong use the available Song typefaces or the default serif. The local review server loaded the privately installed face for verification. No font file was bundled or committed.

`npm --prefix frontend run build` and `git diff --check` passed. Chromium reported STZhongsong for all five Chinese characters in the page heading and Times New Roman for the wordmark. The job description used both faces. The four review pages fit the same seven viewport widths from 320 to 1440 px.

### Exchange 11. Keeping context while switching views

The reviewer liked the typography and HeroUI styling in `dd688c4` but reported jumps during navigation. The reference was [Zachary Zhang's article on interface continuity](https://x.com/ZacharyZhang/status/2127945353873768523), read through its [public archive](https://egarden.club/posts/2026-12-02-09891b7a.html). We measured scroll offsets and card bounds before changing the transitions.

- **Accepted.** Keep the desktop job list still, restore the selected row and focus on mobile, animate surviving rows during filtering, and retain the last analytics snapshot during refresh. Workspace notifications no longer push the page down. The board scrolls within its own container and preserves the detail layout during requests. Short mobile stages reserve the height of the tallest stage up to the existing scroll limit.
- **Rejected during testing.** Animating the entire job card as a shared snapshot temporarily blocked fast return taps. Only the title now uses a shared transition. Reduced motion or missing browser support skips the shared movement. No dependencies were added.
- **Measurements.** With 145 ms simulated latency at 1280 × 800, switching between two interview records had changed the scroll offset from 155 to 24 and back to 155 px. It now stayed at 155 px throughout, with a stable 653 px detail panel. The mobile comparison at 390 × 800 opened the same job at 300 px. The earlier build returned to 15 px and this revision returned to 300 px.
- **Checks.** `npm --prefix frontend run build` passed with Vite's existing size warning. The entry was 1,045.99 kB (300.32 kB gzip). `git diff --check` passed. Browser probes used temporary local API fixtures and the production frontend. Seven widths from 320 through 1440 px passed layout checks. Rapid return, focus restoration, reduced motion, long descriptions, form drafts, report actions and stage changes were checked. A dropdown test initially attempted to click behind the sticky header before scrolling had settled. We repeated the test with the saved note visible and the actual control centered, then verified the updated stage. Real service latency remains untested.

### Exchange 12. Eliminating residual movement during navigation

The reviewer still saw jitter after `566ce50`. Frame samples showed an 8 px horizontal entry animation and overlapping fades that briefly reduced the mobile job list to 12.1% opacity. At 414 px, wrapping the board header could move the resume action 191 px horizontally.

We removed page slides, shared-title movement, card reordering animations and tab cursor travel. On mobile, the navigation stays in place, stage slots stay in the same order and the action row has its own line. Short stages leave room for a second card. On desktop, long descriptions and resumes scroll inside their detail pane. The board uses its measured height during requests. The last response for each application stays available during a refresh, and the analytics page prepares its initial snapshot in the background.

- `npm --prefix frontend run build` passed with the existing Vite size warning. `git diff --check` passed.
- We compared the production UI with the prior build using the same isolated responses. At 414 × 735 and 1280 × 800 with 170 ms simulated latency, eight main-page switches per viewport produced 224 and 225 active-page frame samples. The left edges stayed at 16 and 48 px respectively. The measured panel and list opacity remained 1 throughout. The board's detail top held at 524 and 548 px during stage selection.
- At 414 px, all six stage selections in the in-app preview kept the resume action at (32, 604). Seven responsive widths from 320 through 1440 px passed overflow and script-error checks. Fast taps, reduced motion, long job descriptions, return focus, saved position, note drafts, stage updates, report downloads and drawer checks passed. These results cover the tested views and sample data. Content length can still change after a first fetch.

### Exchange 13. Restoring intentional motion while keeping controls steady

The reviewer clarified that `569d830` removed desirable motion along with unintended jumps. We kept its stable board geometry, separate detail scrolling, cached responses and focus restoration. HeroUI handles tab indicators and progress again. Directional entry runs on the incoming content instead of moving the navigation and action rows. Filtered jobs move between their old and new positions. On narrow screens with View Transitions support, the selected title travels between the list and the detail heading. The incoming content fades once. The back button remains interactive, with reduced-motion and unsupported-browser fallbacks.

- `npm --prefix frontend run build` passed. The entry was 1,047.74 kB (300.95 kB gzip) with the existing Vite size warning. We reused the installed Framer Motion package.
- Frame measurements at 414 and 1280 px showed four directional entries per width, moving from 14 px on the selected side to zero without reversal. The navigation stayed stationary. Main-page content started at 72% opacity. The resume action stayed at one position over 140 mobile and 84 desktop board frames. The in-app preview also retained the action position across three records.
- We verified rapid return while the title was moving, selection of another job during the return, focus and scroll restoration, reduced motion and seven viewport widths. Existing form, note, stage, report and download checks passed using isolated sample data. `git diff --check` passed.

## Real hiring data and acceptance · 15 December 2026

The user approved the existing HeroUI style and requested substantially broader, fresher data. We kept the gestures and native controls. We accepted an independent paged catalog and a separate direct employer selector. We changed the proposed default display so an empty profile shows vacancy type and extracted skills instead of a column of zero percentages. The corporate follow list belongs to the browser. We display publication, discovery, observation and closing times separately.

- `137a077` implements discovery, employer follows, multiple cities, role and education filters, deadline sorting, original links and a recruiting calendar. `3bd49a5` exercises the real profile-independent search, experience library, tracking and JMS report path in isolated H2 with generated fixtures. No production network request is needed for tests.
- Commands in the integrated checkout: `npm --prefix frontend run build` passed with a Vite bundle-size advisory. `./backend/mvnw -f backend/pom.xml -B package` passed 96 tests, zero skipped. `git diff --check 164ec6e..HEAD` passed.
- Local verification with generation `225f9393d23a8a039f55`: 15,911 recent postings, 3,707 including Shanghai and 1,068 Shanghai internships. The desktop browser checked paging, employer follows, multiple cities, deadline sorting, calendar filtering and tracking a real job in a disposable workspace. A completed fallback report was visible after the asynchronous task, and the recommendation then linked to the report. Width checks at 320, 390, 768 and 1024 CSS pixels found no document overflow. The 390-pixel detail view returned to the list. The personal workspace was kept separate.

## Empty-library matching and generation · 15 December 2026

Implementation and regression test in `0e9952d`.

The user found that a completed job did not contain a resume. Our earlier check verified a completed match and a download button, missing the guidance-only body. We corrected that acceptance criterion to require selected experience IDs. An empty report offers targeted import or manual entry. Both actions reuse the existing application and request a new match after real experience is saved. A successful match with a zero score may still contain a resume.

In disposable local H2 workspaces, the browser showed an empty state without download or copy controls. We imported two synthetic projects from text for the same vacancy, verified both project facts, selected one and checked that the irrelevant project disappeared. The returned Markdown contained each intended bullet once. In a second workspace the manual editor produced a resume with the saved summary and highlight. No sample data entered the personal workspace. We ran `./backend/mvnw -f backend/pom.xml -B package` (99 passed, none skipped) and `npm --prefix frontend run build` (passed with the existing chunk-size advisory). ResumeRematchIntegrationTest checks the two new report IDs and one application.

## Interview practice and JD-specific drafts · 15 December 2026

The user requested live AI across resume tailoring, job comparison, interview practice and application review. We kept personal data separate from synthetic examples. We accepted a sample indicator, links between workspaces, direct report links, source-card comparison, and an explicit draft label. The model configuration is displayed independently from each result's mode. Recommendation requests compare at most 20 visible candidates. Advice and practice answers remain in page state. Reports, experience cards and interview packs persist in the local workspace.

Frontend implementation `2e61bba`. Ran `npm --prefix frontend run build` successfully with the existing bundle-size advisory. Browser acceptance against the isolated sample verified three different drafts and the sample label, five generated interview questions, a model-generated follow-up referencing the submitted synthetic answer, a retrospective reflecting both notes, ranked suggestions with gaps, and navigation to the selected position. A senior-role ranking issue found in this session was addressed in `b5cb9ea` and retested through the service. We did not import any test experience into the personal database.
