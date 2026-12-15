# AI4SE log - Stage 3: Implementation (Member A - Core Backend)

- **Owner:** Member A (`feat/core-api`)
- **Owned paths:** `backend/src/main/java/edu/tongji/offerpilot/{profile,experience,application,analytics,demo}/**`, matching tests, and this log.
- **Branch base on `main`:** `7471953` (includes the V2 student profile and domestic job pool contract baseline).

## Stage summary

Incremental migration and implementation of Member A's backend modules on `feat/core-api`: `profile` (FR-08), `experience` (FR-01), `application` (FR-03 creation and FR-04), `analytics` (FR-05), and `demo` (FR-06), each with unit/MockMvc tests and its own commit. A follow-up self-review added the previously missing profile module and fixed two contract defects in the application and demo modules.

## AI exchanges and team decisions

All personal identifiers and credentials are omitted.

### Exchange 1: Experience library implementation (FR-01)

- **Prompt summary:** Port and implement the experience card CRUD module under `edu.tongji.offerpilot.experience` against the locked OpenAPI and V2 SQL contracts, enforcing code-point length bounds, case-insensitive skill deduplication, deterministic ordering, and the owned-path-only rule.
- **AI proposal:** `ExperienceCardRequest`, `ExperienceCardResponse`, `ExperienceCardService`, and `ExperienceCardController` backed by the shared `ExperienceCardRepository` and `JsonCodec`. Validation counts Unicode code points, trims text fields, collapses internal whitespace in skill tags, deduplicates skills case-insensitively while preserving first-seen casing (`Java` and ` java ` become one `Java` tag), and filters skills case-insensitively. List ordering delegates to repository methods (`updatedAt DESC, id DESC`).
- **Revision:** The first test used a 120-emoji title and failed because H2 `VARCHAR(120)` counts UTF-16 code units (240) and rejected the insert. The test was revised to verify a 120 ASCII-character title is accepted and a 121-code-point emoji title is rejected by service validation with HTTP 400. The shared schema column cannot be changed on this branch.
- **Accepted:** Code-point validation, trim normalization, case-insensitive skill dedup/filter, 201/204/400/404 responses, and OpenAPI annotations. No changes to shared packages.
- **Verification (JDK 21):** `./backend/mvnw -f backend/pom.xml -Dtest=ExperienceCardControllerTest test` -> `Tests run: 7, Failures: 0, Errors: 0, Skipped: 0`.

### Exchange 2: Application pipeline implementation (FR-03, FR-04)

- **Prompt summary:** Port and implement application creation, list/detail/delete, optimistic-locked stage updates with idempotency and interview-prep auto-trigger, and interview retrospectives under `edu.tongji.offerpilot.application`, matching the OpenAPI schemas and shared `AsyncJobDispatcher` seam on the V2 baseline.
- **AI proposal:** `ApplicationService` validates code-point bounds (`description` 20–20000, `topN` 1–10 default 3, trimmed title/organization ≤120), persists the application with `version = 0`, then dispatches `JD_MATCH` through the shared `AsyncJobDispatcher` (never touching Member B consumers). `PATCH /stage` compares the supplied `version` and throws `VersionConflictException` (HTTP 409 via shared handler), returns an idempotent HTTP 200 without history or JMS when `oldStage == newStage`, otherwise inserts a `stage_history` row, flushes the version bump, and calls `enqueueInterviewPrep` only when the new stage is `ONLINE_ASSESSMENT`, `INTERVIEW_1`, or `INTERVIEW_2`. `ApplicationMapper` builds summary/detail views and parses stored JSON columns with `JsonCodec`. `InterviewNoteService` validates and case-insensitively deduplicates `weakTopics`.
- **Revision:** Confirmed compatibility with the V2 `AsyncJobDispatcher` (which added `enqueueJobFeedSync` for Member B); Member A continues to call only the JD match and interview prep methods. Verified on JDK 21 after local toolchain setup.
- **Accepted:** All endpoints, optimistic-lock 409, idempotent stage no-op, three trigger stages (including `INTERVIEW_1 -> INTERVIEW_2`), notes validation/dedup, and 404/400 handling. `GET /api/applications/{id}/match` and `/interview-prep` remain Member B's endpoints.
- **Verification (JDK 21):** `./backend/mvnw -f backend/pom.xml -Dtest=ApplicationControllerTest test` -> `Tests run: 9, Failures: 0, Errors: 0, Skipped: 0`.

### Exchange 3: Analytics funnel implementation (FR-05)

- **Prompt summary:** Port and implement `GET /api/analytics/funnel` with cumulative stage reach counts from `stage_history`, current stage distribution, zero-safe one-decimal stage conversion rates, average latest match score, and weak-topic aggregation.
- **AI proposal:** `AnalyticsService.funnel()` loads workspace applications, builds a distinct `EnumSet<ApplicationStage>` per application from its current stage and every `fromStage`/`toStage` in `stage_history` (so skipped stages are never fabricated and repeat visits count once per application), then emits all seven stages in enum order. Conversion rate for a stage is `reached(stage) / reached(previous stage) * 100`, with `totalApplications` as the first-stage denominator and `0.0` whenever the denominator is zero; values round to one decimal via `Math.round(value * 10) / 10`. `averageMatchScore` averages the latest match report per application, `0.0` when none exist. `topWeakTopics` merges topics case-insensitively across workspace notes and sorts by count descending then topic ascending.
- **Revision:** Initial draft incremented reach counts per history row, which double-counted applications revisiting a stage. Replaced with per-application stage sets and added a regression test covering `SAVED -> APPLIED -> SAVED -> APPLIED`.
- **Accepted:** All seven stages always returned; zero-safe conversions verified on empty workspace and on missing previous stages; case-insensitive weak-topic merging with deterministic tie ordering.
- **Verification (JDK 21):** `./backend/mvnw -f backend/pom.xml -Dtest=AnalyticsControllerTest test` -> `Tests run: 3, Failures: 0, Errors: 0, Skipped: 0`.

### Exchange 4: Demo seed and reset implementation (FR-06)

- **Prompt summary:** Port and implement `POST /api/demo/seed` and `POST /api/demo/reset` with an idempotent, deterministic sample dataset covering experience cards, five pipeline stages, match snapshots, prep packs, and three retrospectives, plus clean workspace clearing aligned with the V2 tables added in `V2__profile_and_job_pool.sql`.
- **AI proposal:** `DemoService.seed()` clears the default workspace first (notes, prep packs, match reports, stage history, workspace async jobs, applications, cards, student profile, and domestic job pool items), then inserts 6 CS experience cards, 5 applications across `SAVED`, `APPLIED`, `ONLINE_ASSESSMENT`, `INTERVIEW_1`, and `OFFER` (Java backend internships plus an MSc CS program), 11 stage-history transitions, 5 precomputed match reports, 3 interview prep packs with 5 structured questions each, and 3 interview notes. All precomputed AI artifacts carry `aiMode = FALLBACK` (honest disclosure, no live LLM call during seeding). Tailored resume Markdown is assembled only from the stored selected card titles, organizations, timeframes, summaries, highlights, and skills to respect `PR-01`. `reset()` clears the same workspace tables and returns zero counts.
- **Revision:** Adapted workspace clearing to also remove the default `student_profiles` row and `job_pool_items` rows so `seed` and `reset` satisfy the V2 "reset workspace and clear all workspace data" contract; extended `DemoControllerTest` to seed those V2 records and assert they are removed.
- **Accepted:** Fixed dataset counts (6/5/3), three prep packs with 5 questions each, three retrospectives with overlapping `System Design` weak topic, `aiMode = FALLBACK` on every AI artifact, idempotent repeated seeding, and V2 workspace table clearing.
- **Verification (JDK 21):** `./backend/mvnw -f backend/pom.xml -Dtest=DemoControllerTest test` -> `Tests run: 3, Failures: 0, Errors: 0, Skipped: 0`.
- **Full-suite verification:** `./backend/mvnw -f backend/pom.xml test` -> `Tests run: 26, Failures: 0, Errors: 0, Skipped: 0` and `BUILD SUCCESS` (4 baseline smoke tests + 7 experience + 9 application + 3 analytics + 3 demo). `npm --prefix frontend run build` -> `tsc --noEmit && vite build` completed successfully with no TypeScript errors.

### Exchange 5: Student profile implementation (FR-08)

- **Prompt summary:** Close the missing FR-08 module by implementing `GET /api/profile` and `PUT /api/profile` under `edu.tongji.offerpilot.profile`, matching the locked OpenAPI schemas and the `student_profiles` V2 table.
- **AI proposal:** `ProfileService.get()` returns the persisted default-workspace profile or a clean empty shell (empty name, empty lists, `updatedAt` timestamp) without inserting a row. `ProfileService.save()` validates `fullName` (1 to 80 code points), `university`/`major` (max 120), `graduationYear` in `[2020, 2035]`, `selfIntroduction` (max 1500), cities/roles/skills (max 10/10/30 items and 40/60/40 code points), and links (max 5 items and 300 code points); it trims optional text to null, collapses internal whitespace, deduplicates cities/roles/skills case-insensitively while preserving first-seen casing, and upserts the single default-workspace row. `ProfileController` exposes the two endpoints with OpenAPI annotations.
- **Revision:** The first test attempt asserted that an 80-emoji `fullName` round-trips. H2 `VARCHAR(80)` counts UTF-16 code units, so 80 emoji occupy 160 units and the insert fails even though the contract counts 80 code points. The test was revised to accept 80 ASCII characters and reject 81 emoji at the service boundary, consistent with the documented shared-schema limitation from Exchange 1. A missing request body is reported by the shared handler as `MALFORMED_REQUEST`, so the test asserts that code instead of `BAD_REQUEST`.
- **Accepted:** Default shell on unsaved GET, full-field upsert, code-point bounds, list normalization/dedup, nullable school fields, empty-string self-introduction default, and `updatedAt` exposure.
- **Rejected:** Persisting the default shell on GET or restricting lengths to UTF-16 units; both would diverge from FR-08 while the schema files remain locked.
- **Verification (JDK 21):** `./backend/mvnw -f backend/pom.xml -Dtest=ProfileControllerTest test` -> `Tests run: 6, Failures: 0, Errors: 0, Skipped: 0`.

### Exchange 6: Self-review and contract fixes across owned modules

- **Prompt summary:** Re-audit the four delivered modules for FR/PR contract defects, add regression tests, and commit each affected module separately.
- **Findings and revisions:**
  1. **Application (FR-04):** `PATCH /api/applications/{id}/stage` checked `version` before the same-stage no-op, so a stale client re-submitting the current stage received HTTP `409` instead of the required idempotent HTTP `200`. Moved the `oldStage == newStage` check ahead of the version guard (no state can be overwritten) and added a stale-version no-op assertion that also verifies no extra history row is written.
  2. **Demo (FR-03):** The first seeded match report listed `Spring Data JPA` and `Git` as missing although both appear in the selected experience cards, and the other reports listed `Kafka`, `Kubernetes`, `Machine Learning`, and `Statistics` without those requirements appearing in the seeded descriptions. Rewrote the seeded descriptions and matched/missing lists so matched skills come from the selected cards and missing skills never overlap the library. Added demo assertions for both invariants.
  3. **Experience and analytics:** Re-checked code-point bounds, case-insensitive skill filtering/dedup, list ordering, cumulative reach counting with repeated and skipped stages, zero-safe conversion, and deterministic weak-topic ordering; the existing tests already cover these and no further defects were found.
- **Rejected:** Capping skipped-stage conversion rates at 100 percent (FR-05 defines reached/previous-stage and only mandates zero-safe values), adding a global exception advice in an owned package for invalid enum query parameters (the list endpoints do not define a 400 body in `openapi.yaml`, and the shared handler is locked), and batching the summary counters by loading all workspace rows (the shared repositories expose no batch methods and the current workspace size is small).
- **Verification (JDK 21):** `-Dtest=ApplicationControllerTest` -> `Tests run: 9`; `-Dtest=DemoControllerTest` -> `Tests run: 3`; full suite `./backend/mvnw -f backend/pom.xml test` -> `Tests run: 32, Failures: 0, Errors: 0, Skipped: 0`, `BUILD SUCCESS` (4 smoke + 7 experience + 9 application + 3 analytics + 3 demo + 6 profile). `npm --prefix frontend run build` -> TypeScript check and Vite production build succeeded.

### Exchange 7: Stage-to-stage conversion scoping fix (FR-05)

- **Prompt summary:** Fix the funnel reporting 200% conversion when applications skip `ONLINE_ASSESSMENT` and enter `INTERVIEW_1` directly. The numerator must only count applications that reached the previous stage and subsequently reached the current stage, deduplicated by application ID, while cumulative `reachedCount` values stay unchanged.
- **AI proposal:** Track an ordered visited-stage list per application from `stage_history` (ordered by `changedAt ASC, id ASC`, appending the current stage if needed) in addition to the existing distinct stage set. For every stage after `SAVED`, compute the numerator by counting applications whose first visit to the previous stage occurs before their last visit to the current stage, so the numerator is always a subset of the previous-stage denominator and can never exceed 100%. First-stage conversion remains `reached(SAVED) / totalApplications`.
- **Revision:** Existing `AnalyticsControllerTest` data already contained the skipped-stage application (`APPLIED -> INTERVIEW_1`). Added the missing `INTERVIEW_1` conversion assertion (`100.0`, i.e. 1/1) and corrected the `APPLIED` assertion from `100.0` to `66.7` (2/3, because one application also skipped `SAVED`).
- **Accepted:** Ordered advance check with per-application deduplication, unchanged cumulative `reachedCount` semantics, and no frontend change needed since the UI simply renders the API value.
- **Rejected:** Clamping display values to 100% (would hide the denominator mismatch instead of fixing the formula) and requiring only set intersection without ordering (would count downgrades as forward conversions).
- **Verification (JDK 21):** `./backend/mvnw -f backend/pom.xml test` -> `Tests run: 32, Failures: 0, Errors: 0, Skipped: 0`, `BUILD SUCCESS`. Note: the default local `JAVA_HOME` pointed to JDK 24/25, where embedded Artemis fails to initialise; JDK 21 `C:\Users\12458\.jdks\jdk-21.0.13.1+2` was used.

### Exchange 8: Remove consumer-timing dependency from application controller tests

- **Prompt summary:** After merging the JMS branch, `ApplicationControllerTest` failed intermittently because its assertions on `AsyncJobStatus.QUEUED` and `attemptCount == 0` raced with the live `JD_MATCH` and `INTERVIEW_PREP` consumers, which could move jobs to `PROCESSING` before the post-request lookup. Controller tests should verify the returned job ID, job type, application association, and job count; enqueue-instant `QUEUED`/zero-attempt assertions belong in a producer-side test isolated from consumers, while end-to-end final artifacts remain covered by the flow integration tests.
- **AI proposal:** Removed the `status` and `attemptCount` assertions from both spots in `ApplicationControllerTest` and added explicit returned-job-ID, type, application-ID, and job-count assertions. Added `ApplicationJobProducerTest` with `@MockBean JmsTemplate` so no messages reach the consumers: it verifies the persisted `JD_MATCH` and `INTERVIEW_PREP` jobs are `QUEUED` with `attemptCount == 0`, the correct type/application association, and that the producer sends the expected JSON payload to `JmsQueues.JD_MATCH` / `JmsQueues.INTERVIEW_PREP`.
- **Accepted:** Producer-side isolation through a mocked `JmsTemplate`, keeping controller tests focused on the HTTP contract and row metadata that consumers never mutate; final match reports and interview prep packs continue to be verified by `OfferPilotFlowIntegrationTest` on the merged branch.
- **Verification (JDK 21):** On the merged branch (`merge-pr4`), full suite ran twice back-to-back: round 1 `Tests run: 85, Failures: 0, Errors: 0, Skipped: 0`, `BUILD SUCCESS`; round 2 `Tests run: 85, Failures: 0, Errors: 0, Skipped: 0`, `BUILD SUCCESS`. On `feat/core-api`: `./backend/mvnw -f backend/pom.xml test` -> `Tests run: 34, Failures: 0, Errors: 0, Skipped: 0`, `BUILD SUCCESS`.

### Exchange 9: Record initial stage history on manual application creation

- **Prompt summary:** Manual `POST /api/applications` left `stageHistory` empty, while job-pool tracking (merged in PR #4) records `null -> initialStage`; the board renders from `stageHistory`, so manually created applications were missing their starting point. Record one initial history row in the create transaction, covering default `SAVED` and explicit `APPLIED`, and keep same-stage resubmission from adding rows.
- **AI proposal:** After `applicationRepository.saveAndFlush(application)`, `ApplicationService.create` persists a `StageHistory` row with `applicationId = saved.id`, `fromStage = null`, and `toStage = saved.stage`, mirroring `JobPoolTrackService.track`, then enqueues `JD_MATCH` as before. No contract or schema changes.
- **Revision:** Updated `ApplicationControllerTest` to read application detail after creation and assert one history entry (`null -> SAVED` for the default request, `null -> APPLIED` for explicit initial stage). Adjusted stage-update history counts to include the initial row: `SAVED -> APPLIED` produces 2 rows total, the idempotent `APPLIED` resubmission keeps 2, and the `ONLINE_ASSESSMENT` transition plus idempotent repeat stays at 3. Updated `ApplicationJobProducerTest`'s stage-update history assertion to 2 rows.
- **Accepted:** Initial history is created in the same transaction as the application; job-pool tracking behavior is unchanged; same-stage idempotent PATCH still writes no extra history.
- **Verification (JDK 21):** On `merge-pr4`: `-Dtest=ApplicationControllerTest,DemoControllerTest,OfferPilotFlowIntegrationTest` -> `Tests run: 23, Failures: 0, Errors: 0, Skipped: 0`, `BUILD SUCCESS`. On `feat/core-api`: `./backend/mvnw -f backend/pom.xml test` -> `Tests run: 34, Failures: 0, Errors: 0, Skipped: 0`, `BUILD SUCCESS`.

## Related commit IDs

- Branch base on `main`: `7471953`
- Experience library module: `34306a4`
- Application pipeline module: `4d3d4a7`
- Analytics funnel module: `58d3278`
- Demo seed and reset module: `6457f36`
- Student profile module (FR-08): `c55dce6`
- Idempotent same-stage stale-version fix: `dc7e1d4`
- Seeded match skill consistency fix: `e6615b4`
- Funnel stage conversion scoping fix: `55b1fa7`
- Application job test consumer-timing decoupling: `0e84dd0`
- Initial stage history on application create: `aee00bf`
