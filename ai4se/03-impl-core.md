# AI4SE log - Stage 3: Implementation (Member A - Core Backend)

- **Owner:** Member A (`feat/core-api`)
- **Owned paths:** `backend/src/main/java/edu/tongji/offerpilot/{profile,experience,application,analytics,demo}/**`, matching tests, and this log.
- **Branch base on `main`:** `7471953` (includes the V2 student profile and domestic job pool contract baseline).

## Stage summary

Incremental migration and implementation of Member A's backend modules on `feat/core-api`: `experience` (FR-01), `application` (FR-03 creation and FR-04), `analytics` (FR-05), and `demo` (FR-06), each with unit/MockMvc tests and its own commit.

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

## Related commit IDs

- Branch base on `main`: `7471953`
- Experience library module: `34306a4`
- Application pipeline module: `4d3d4a7`
