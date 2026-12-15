# OfferPilot requirements specification

## Document metadata

- Project name: OfferPilot
- Course: CST3492 Java Enterprise Application Development, AY 2026-2027 Semester 1
- Team: T04, Group A
- Canvas submission deadline: 2026-12-15 23:00 Asia/Shanghai
- Presentation window: 2026-12-16 13:30 to 16:15 Asia/Shanghai
- Team roster placeholders (fill before Stage 6 PDF export):
  - Member 1: `[TBD_FULL_NAME_1]`, `[TBD_MATRIC_NO_1]`, `[TBD_PHONE_1]`, `[TBD_EMAIL_1]`
  - Member 2: `[TBD_FULL_NAME_2]`, `[TBD_MATRIC_NO_2]`, `[TBD_PHONE_2]`, `[TBD_EMAIL_2]`
  - Member 3: `[TBD_FULL_NAME_3]`, `[TBD_MATRIC_NO_3]`, `[TBD_PHONE_3]`, `[TBD_EMAIL_3]`
  - Member 4: `[TBD_FULL_NAME_4]`, `[TBD_MATRIC_NO_4]`, `[TBD_PHONE_4]`, `[TBD_EMAIL_4]`

## Problem statement and goal

University students applying for internships, full-time roles, and graduate programs face three recurring problems. They maintain separate Word resume files for every target role, lose track of multi-round application stages across dozens of submissions, and prepare for interviews without connecting target requirements back to the exact projects on their resume.

OfferPilot solves these problems in a single multi-tiered web application. To reduce manual data entry, the system parses existing PDF or plain-text resumes into modular experience cards asynchronously, and automatically triggers interview question generation whenever an application enters an assessment or interview stage.

## Target users and core workflow

OfferPilot serves one primary persona, an applying student, plus a demo reviewer who loads sample data in one click. The core loop covers five actions:

1. Import an existing resume file or plain text, or add individual experience cards to the library.
2. Create an application entry with a target role title, organization, and job or program description.
3. Inspect the asynchronous match score, missing hard skills, and tailored Markdown resume assembled from the top matching cards.
4. Move the application across pipeline stages on the Kanban board and review the automatically generated interview preparation pack when entering assessment or interview rounds.
5. Record interview notes and weak topics to view live conversion funnel rates and recurring skill gaps.

## Local environment reality and dual-profile architecture constraint

Direct inspection of the build host on 2026-12-15 established the following toolchain facts:

- Installed: `git` (`/usr/bin/git`), OpenJDK 21 (`21.0.12.1`), Node.js (`v24.21.0`), `npm`, Python 3, Google Chrome.
- Reachable: Maven Central (`HTTP/2 200`) and npm registry (`HTTP/2 200`).
- Absent on this build host (`mvn`, `gradle`, `psql`, and `docker` are not installed).

Because `docker` and `psql` are absent on the build host, OfferPilot adopts a dual-profile runtime design so every core capability runs and passes automated verification on this host with zero external daemons:

- Local profile (`default`): Maven Wrapper (`./mvnw`), file-backed H2 database in PostgreSQL compatibility mode (`jdbc:h2:file:./data/offerpilot;MODE=PostgreSQL`), and an embedded Apache ActiveMQ Artemis Jakarta JMS 3.1 broker inside Spring Boot.
- Container profile (`docker`): PostgreSQL 16, external ActiveMQ Artemis broker, Prometheus, and Grafana wired through `docker-compose.yml` and multi-stage Dockerfiles.

## Selected engineering highlights

CST3492 Assignment B requires at least three engineering highlights from its ten-item list. OfferPilot selects six, five of which execute and verify directly on the local build host:

| Highlight | Implementation in OfferPilot | Local verification status target |
| --- | --- | --- |
| Event-driven processing with JMS | Jakarta JMS 3.1 on Apache ActiveMQ Artemis with three async queues (`offerpilot.resume.parse`, `offerpilot.jd.match`, `offerpilot.interview.prep`) and a Dead-Letter Queue (`DLQ`) | Locally executable and verified by integration tests |
| Practice of SE4AI | OpenAI-compatible structured JSON client (`OFFERPILOT_LLM_*` env vars) paired with a deterministic local fallback engine and explicit `aiMode` disclosure | Locally executable and verified for both contract validation and fallback |
| Comprehensive software testing | JUnit 5, Mockito, Spring MockMvc, and embedded JMS integration tests | Locally executable via `./mvnw test` |
| API documentation | Springdoc OpenAPI 3 exposing `/v3/api-docs` and `/swagger-ui.html` | Locally executable and verified via HTTP check |
| Observability and monitoring | Spring Boot Actuator (`/actuator/health`, `/actuator/metrics`, `/actuator/prometheus`), custom Micrometer counters and timers for JMS and AI jobs, an in-app metrics view, plus Prometheus and Grafana provisioning files | Actuator and Prometheus scrape verified locally; Grafana container runtime marked as a local Docker gap |
| CI/CD pipeline and containerization | GitHub Actions workflow (`.github/workflows/ci.yml`), multi-stage Dockerfiles, and `docker-compose.yml` | Workflow and config syntax verified locally; live Docker container execution marked as a local gap unless run on a Docker host |

## Functional requirements

### FR-01: Experience asset library

Users create, read, update, filter, and delete modular experience cards.

- Data shape (`collection`, `text`, `variants`):
  - `category`: bounded enum `PROJECT`, `INTERNSHIP`, `COURSE`, `RESEARCH`, `AWARD`.
  - `title`: required non-blank string, trimmed length 1 to 120 Unicode code points.
  - `organization`: optional string, max 120 code points.
  - `timeframe`: optional string, max 60 code points.
  - `summary`: required non-blank string, max 2000 code points.
  - `highlights`: ordered list of 0 to 10 bullet strings, each max 300 code points.
  - `skills`: deduplicated, case-insensitive normalized list of 0 to 30 tags, each max 40 code points.
- Acceptance criteria:
  - Creating a valid card persists it to the database and returns HTTP `201` with its generated ID and normalized skill tags.
  - Deleting a card removes it from future match calculations without deleting historical match snapshots already stored on existing applications.
  - Filtering by `category` or `skill` returns cards ordered by `updatedAt` descending, then `id` descending for deterministic tie-breaking.

### FR-02: Asynchronous resume ingestion via JMS

Users upload a PDF file or paste plain resume text to generate experience card drafts without typing every field manually.

- Data shape (`io`, `text`, `stateful`, `variants`):
  - Input variant A accepts a multipart PDF file with size strictly greater than 0 bytes and at most 5 MB (`5242880` bytes), a valid PDF header, and extractable text.
  - Input variant B accepts a plain UTF-8 text payload with trimmed length from 20 to 30000 code points.
  - `asyncJobStatus`: bounded enum `QUEUED`, `PROCESSING`, `COMPLETED`, `FAILED`.
- Acceptance criteria:
  - Submitting valid PDF or plain text creates an `async_jobs` record with status `QUEUED`, publishes a JMS message to `offerpilot.resume.parse`, and immediately returns HTTP `202` with `jobId`.
  - The JMS consumer transitions the job to `PROCESSING`, extracts structured experience card candidates, persists them into the experience library, increments Micrometer counters, and marks the job `COMPLETED` with `createdCount`.
  - Rejects empty files, files over 5 MB, non-PDF uploads on the PDF endpoint, and plain text shorter than 20 or longer than 30000 code points with HTTP `400` and a structured error body.
  - A simulated or real consumer failure retries up to the configured limit and routes exhausted messages to the Artemis `DLQ` while recording status `FAILED` and a safe error summary on the job record.

### FR-03: Application creation, JD matching, and tailored resume generation

Users submit a target job or graduate program posting and receive an asynchronous match diagnosis and tailored Markdown resume.

- Data shape (`numeric-range`, `collection`, `text`, `stateful`, `look-alike`):
  - `applicationType`: bounded enum `JOB`, `INTERNSHIP`, `GRAD_SCHOOL`.
  - `targetTitle`: required non-blank string, max 120 code points.
  - `organization`: required non-blank string, max 120 code points.
  - `description`: required non-blank string, 20 to 20000 code points.
  - `topN`: integer between `1` and `10`, default `3`.
  - `matchScore`: integer in `[0, 100]` (`0` when no skills overlap or experience library is empty; rounded half-up to nearest integer).
  - `matchedSkills`, `missingSkills`: deduplicated case-insensitive skill lists extracted from `description` and compared against the user's experience library.
  - Look-alike distinction: `matchScore` measures exact and normalized skill-and-keyword coverage against the target description (`0..100`), whereas `stageConversionRate` in `FR-05` measures the percentage of applications advancing from one pipeline stage to another.
- Acceptance criteria:
  - Creating an application starts it in stage `SAVED` (or caller-supplied valid initial stage from the allowed enum), creates a `JD_MATCH` async job (`QUEUED`), publishes to `offerpilot.jd.match`, and returns HTTP `202` or `201` with both `applicationId` and `jobId`.
  - When the consumer finishes, it stores a `match_reports` snapshot containing `matchScore`, `matchedSkills`, `missingSkills`, selected card IDs (at most `min(topN, librarySize)`), `tailoredResumeMarkdown`, `aiMode`, and `generatedAt`.
  - If the experience library is empty, the consumer still completes cleanly with `matchScore = 0`, `selectedCardIds = []`, all extracted requirements listed in `missingSkills`, and a guidance note in `tailoredResumeMarkdown`.
  - Users can download or copy `tailoredResumeMarkdown` directly from the web interface.

### FR-04: Kanban pipeline and autonomous stage-triggered interview prep

Users move applications across recruitment or admissions stages. Entering an assessment or interview stage automatically prepares targeted interview questions without requiring a separate manual trigger.

- Data shape (`stateful`, `collection`):
  - `stage`: bounded enum `SAVED`, `APPLIED`, `ONLINE_ASSESSMENT`, `INTERVIEW_1`, `INTERVIEW_2`, `OFFER`, `REJECTED`.
  - Auto-trigger stages: `ONLINE_ASSESSMENT`, `INTERVIEW_1`, `INTERVIEW_2`.
  - `version`: optimistic locking integer on `applications` to prevent silent lost updates on concurrent stage edits.
- Acceptance criteria:
  - Updating an application's stage validates enum membership, records a stage transition timestamp in `stage_history`, and persists the new stage.
  - Moving an application into `ONLINE_ASSESSMENT`, `INTERVIEW_1`, or `INTERVIEW_2` from a different stage automatically creates an `INTERVIEW_PREP` async job and publishes to `offerpilot.interview.prep`.
  - Re-submitting the exact same stage (`oldStage == newStage`) is idempotent. It returns HTTP `200`, writes no duplicate `stage_history` entry, and publishes no duplicate JMS message.
  - Each generated interview prep pack stores 5 to 8 structured questions grounded in the application's target description and the user's selected experience cards, each with `question`, `focusTopic`, `rationale`, and `suggestedApproach`, plus `aiMode`.
  - Concurrent updates with a stale `version` return HTTP `409 Conflict` rather than silently overwriting another update.

### FR-05: Interview retrospectives and analytics funnel

Users log interview notes and weak topics after each round, and view live pipeline analytics.

- Data shape (`collection`, `numeric-range`, `text`, `look-alike`):
  - `roundName`: required non-blank string, max 80 code points.
  - `notes`: required non-blank string, max 5000 code points.
  - `weakTopics`: deduplicated case-insensitive list of 0 to 15 topic tags, each max 60 code points.
  - `selfRating`: optional integer in `[1, 5]`.
  - Funnel counts include each application in every stage it has reached according to `stage_history`, so an application that moved from `APPLIED` to `INTERVIEW_1` counts toward both stages.
- Acceptance criteria:
  - Adding a retrospective persists it to `interview_notes` linked to the application and updates analytics immediately on the next query.
  - The analytics endpoint returns total applications, per-stage cumulative reach counts, stage-to-stage conversion percentages rounded to one decimal place (`0.0` when denominator is `0`, never `NaN` or division error), current stage distribution, and top weak topics sorted by frequency descending then topic name ascending.

### FR-06: One-click demo seed and workspace reset

Reviewers and presenters can populate realistic sample data or reset the workspace in one click.

- Data shape (`stateful`, `io`):
  - Seed dataset: 6 computer science experience cards, 5 realistic target applications across `SAVED`, `APPLIED`, `ONLINE_ASSESSMENT`, `INTERVIEW_1`, and `OFFER` (spanning Java backend internships and a graduate CS program), precomputed match reports, interview prep packs, and 3 interview retrospectives.
- Acceptance criteria:
  - Calling `POST /api/demo/seed` populates the sample dataset idempotently (resetting prior demo records first so repeated clicks never duplicate demo cards or applications).
  - Calling `POST /api/demo/reset` clears all workspace data cleanly and returns HTTP `200` with zeroed counts.

### FR-07: Dual-mode SE4AI engine with transparent disclosure

All AI-assisted tasks run through one shared gateway that supports real OpenAI-compatible endpoints and deterministic local fallback.

- Data shape (`variants`, `io`, `text`):
  - Configuration via environment variables only: `OFFERPILOT_LLM_BASE_URL`, `OFFERPILOT_LLM_API_KEY`, `OFFERPILOT_LLM_MODEL`, `OFFERPILOT_LLM_TIMEOUT_MS` (default `15000`).
  - `aiMode`: bounded enum `LLM`, `FALLBACK`.
- Acceptance criteria:
  - When `OFFERPILOT_LLM_API_KEY` is blank or unset, the gateway uses the deterministic local rule engine immediately and tags outputs with `aiMode = FALLBACK`.
  - When `OFFERPILOT_LLM_API_KEY` is set, the gateway calls the configured endpoint with strict JSON output instructions and a bounded timeout; if the upstream call errors, times out, or returns invalid JSON, the gateway logs the failure metric, falls back cleanly to the deterministic engine, and sets `aiMode = FALLBACK` without crashing the JMS worker.
  - The UI displays an explicit badge (`LLM` or `Local Fallback`) on every generated match report, tailored resume, and interview prep pack.

### FR-08: Student profile and self-introduction

Users maintain one student profile with a self-introduction bio, target cities, target roles, core skills, and public links.

- Data shape (`text`, `numeric-range`, `collection`, `stateful`):
  - `fullName`: required non-blank string, 1 to 80 Unicode code points.
  - `university`: optional string, max 120 code points.
  - `major`: optional string, max 120 code points.
  - `graduationYear`: optional integer in `[2020, 2035]`.
  - `targetCities`: deduplicated case-insensitive list of 0 to 10 city names, each max 40 code points.
  - `targetRoles`: deduplicated case-insensitive list of 0 to 10 role names, each max 60 code points.
  - `selfIntroduction`: optional string, max 1500 code points.
  - `coreSkills`: deduplicated case-insensitive list of 0 to 30 skills, each max 40 code points.
  - `links`: ordered list of 0 to 5 public URLs, each max 300 code points.
- Acceptance criteria:
  - `GET /api/profile` returns HTTP `200` with the saved workspace profile, or a clean default profile shell if the user has not saved one yet.
  - `PUT /api/profile` validates bounds, normalizes lists, persists changes in `student_profiles`, and returns HTTP `200`.
  - Tailored resumes (`FR-03`) incorporate the profile header and `selfIntroduction`, and domestic job recommendations (`FR-09`) incorporate `selfIntroduction`, `targetCities`, `targetRoles`, and `coreSkills`.

### FR-09: Domestic tech job pool and automatic recommendations

The backend aggregates domestic Chinese technical jobs and graduate opportunities from verified public feeds plus a built-in China campus catalog, then ranks them automatically against the user's profile and experience cards.

- Data shape (`io`, `collection`, `numeric-range`, `stateful`, `variants`):
  - `source`: bounded enum `V2EX_LIVE`, `RUBYCHINA_LIVE`, `CURATED_CHINA_CAMPUS`.
  - Live public feeds verified without login: V2EX Jobs API (`https://www.v2ex.com/api/topics/show.json?node_name=jobs`) and RubyChina Jobs API (`https://ruby-china.org/api/v3/topics.json?node_id=25`).
  - Closed or spam titles containing `已招到`, `招聘结束`, `已关闭`, `举报`, `骗子`, or `钓鱼` are excluded during ingestion.
  - `matchScore`: integer bounded in `[0, 100]`, combining skill and keyword overlap with a bounded city-match boost when `city` matches `student_profiles.targetCities`.
- Acceptance criteria:
  - `POST /api/job-pool/sync` enqueues a `JOB_FEED_SYNC` job on `offerpilot.job.sync` and returns HTTP `202` with `jobId`.
  - The JMS consumer upserts the curated China campus catalog and optionally fetches live V2EX and RubyChina feeds, deduplicating by `(workspace_id, source, external_id)` so repeated syncs never create duplicate rows, and gracefully completing with curated items when live networks fail or time out.
  - `GET /api/job-pool/recommendations` supports optional `city`, `source`, and `query` filters and returns active jobs ranked by `matchScore` descending, then `cityMatched` descending, then `id` descending.
  - `POST /api/job-pool/{id}/track` converts a pooled job into a tracked `applications` record, logs initial `stage_history`, enqueues `JD_MATCH` over JMS, and returns both `application` and `matchJobId`.

## Non-functional requirements

- **NFR-01 (Multi-tier separation and persistence):** Browser React SPA communicates only over JSON REST APIs with the Spring Boot server. Server persists all domain state in relational tables via JPA. Data survives backend restarts under the local file-backed H2 profile.
- **NFR-02 (Observability and API contract):** `/actuator/health`, `/actuator/metrics`, `/actuator/prometheus`, `/v3/api-docs`, and `/swagger-ui.html` return HTTP `200` in local execution. Custom Micrometer metrics track JMS jobs enqueued, completed, failed, and AI execution duration.
- **NFR-03 (Privacy and secret hygiene):** Zero API keys, passwords, or private emails are hardcoded in source, tests, or `ai4se/` logs. Uploaded resume files are parsed in memory and never exposed as unauthenticated static files.
- **NFR-04 (Testability and CI):** `./mvnw test` executes unit, MockMvc, and embedded JMS integration tests with zero external network calls or external Docker dependencies. `.github/workflows/ci.yml` runs backend tests and frontend production build on push.
- **NFR-05 (Assignment B packaging compliance):** Final Canvas ZIP stays under 100 MB, separates `source/` and `docs/`, excludes `target/`, `node_modules/`, and local database files, contains `ai4se/` Markdown logs and `git show` commit diffs, and includes English PDF report and slides matching the assignment checklist.

## Explicit exclusions for the 23-hour scope

The following items are marked `won't do` for this release to protect delivery quality before 2026-12-15 23:00:

- Live scraping of external recruitment websites protected by login or anti-bot walls (high failure risk during live presentation; users paste JD text directly instead).
- Full OAuth2, SSO, or multi-tenant user registration flow (single local student workspace suffices for the 20-minute demo; schema keeps a `workspace_id` column for clean future multi-user extension).
- Outbound real email sending via SMTP (in-app notifications and job status tracking replace external mail delivery).
- Unverified claims of local Docker runtime execution unless a Docker daemon becomes available before Stage 5 verification.

## Spec-probe edge and prohibition matrix

Applied `spec-probes` before any architecture or code exists. Every raised item ends in `resolved`, `dismissed`, or `unresolved`.

### Edge probes

| Req | Shape | Probe category | Edge raised | Resolution state | Rule and source |
| --- | --- | --- | --- | --- | --- |
| FR-01 | collection | Ordering and stability | Cards with identical `updatedAt` timestamps | `resolved: explicit` | Sort by `updatedAt DESC, id DESC` (FR-01) |
| FR-01 | collection | Adjacency and duplicates | Duplicate skill tags differing only in case, such as `Java` and `java` | `resolved: explicit` | Normalize and deduplicate case-insensitively on write (FR-01) |
| FR-01 | text | Empty and encoding | Blank whitespace-only `title` or `summary`; length measured in code points vs bytes | `resolved: explicit` | Trim then reject blank; measure length in Unicode code points (FR-01) |
| FR-02 | io | Boundary values | PDF file of `0` bytes, exactly `5242880` bytes, and `5242881` bytes | `resolved: explicit` | Accept `(0, 5242880]` bytes; reject `0` and `> 5242880` with HTTP `400` (FR-02) |
| FR-02 | variants | Variant coverage | Corrupted PDF with `.pdf` extension vs valid PDF with scanned image only (no text layer) | `resolved: explicit` | Reject invalid PDF or empty extracted text with HTTP `400` and clear message (FR-02) |
| FR-02 | stateful | Concurrency and retry | Consumer exception during JMS resume parsing | `resolved: explicit` | Retry up to limit, then route to Artemis `DLQ` and persist `FAILED` job status (FR-02) |
| FR-03 | numeric-range | Boundary values and precision | `topN` at `0`, `1`, `10`, `11`; `matchScore` rounding on fractional overlap and `0` extracted skills | `resolved: explicit` | Reject `topN < 1` or `> 10` with HTTP `400`; round `matchScore` half-up into `[0, 100]`, return `0` when denominator is `0` (FR-03) |
| FR-03 | collection | Empty and degenerate | Matching a JD when experience library has `0` cards | `resolved: explicit` | Complete cleanly with `matchScore = 0`, `selectedCardIds = []`, and guidance note (FR-03) |
| FR-03 | look-alike | Look-alike terms | `matchScore` vs `stageConversionRate` | `resolved: explicit` | Separate DTO fields, distinct formulas, and distinct tests verifying different values (FR-03, FR-05) |
| FR-04 | stateful | Idempotency | Updating an application to its current stage (`oldStage == newStage`) | `resolved: explicit` | Return HTTP `200`, add no duplicate history row, emit no JMS message (FR-04) |
| FR-04 | stateful | Concurrency and effect order | Two simultaneous stage moves on the same application | `resolved: explicit` | Optimistic lock via `@Version`; stale update receives HTTP `409 Conflict` (FR-04) |
| FR-04 | stateful | Unit and cardinality | Moving from `INTERVIEW_1` directly to `INTERVIEW_2` | `resolved: explicit` | Triggers a fresh `INTERVIEW_PREP` job tailored to `INTERVIEW_2` because `oldStage != newStage` and target is an interview stage (FR-04) |
| FR-05 | numeric-range | Empty and division by zero | Computing funnel conversion rates with `0` applications or `0` applications in prior stage | `resolved: explicit` | Return `0.0` (rounded to 1 decimal), never `NaN` or HTTP `500` (FR-05) |
| FR-05 | collection | Unit and cardinality | Counting an application that skipped `ONLINE_ASSESSMENT` directly from `APPLIED` to `INTERVIEW_1` | `resolved: explicit` | Count strictly from recorded `stage_history` entries so skipped stages are not fabricated (FR-05) |
| FR-06 | stateful | Idempotency | Clicking demo seed twice in a row | `resolved: explicit` | Reset prior demo records before inserting so count stays fixed (FR-06) |
| FR-07 | variants | Variant coverage | Invalid JSON or timeout from real LLM API | `resolved: backstop` | Automated Mockito test simulates malformed JSON and timeout, asserting fallback completion with `aiMode = FALLBACK` (FR-07) |
| FR-08 | stateful | Empty and degenerate | Reading `/api/profile` before user saves a profile | `resolved: explicit` | Return HTTP `200` with a clean empty-default profile shell rather than HTTP `404` (FR-08) |
| FR-08 | numeric-range | Boundary values | `graduationYear` at `2019`, `2020`, `2035`, `2036`, and `null` | `resolved: explicit` | Accept `null` and `[2020, 2035]`; reject `2019` and `2036` with HTTP `400` (FR-08) |
| FR-09 | stateful | Idempotency | Running `POST /api/job-pool/sync` twice in a row | `resolved: explicit` | Unique key `(workspace_id, source, external_id)` upserts cleanly with zero duplicate jobs (FR-09) |
| FR-09 | io | Concurrency and network failure | V2EX or RubyChina unreachable during sync | `resolved: explicit` | Consumer catches live-feed timeout, retains curated China campus catalog, and completes cleanly without crashing (FR-09) |
| FR-09 | numeric-range | Boundary values and overflow | City-match boost added to a 95% skill match | `resolved: explicit` | Clamp final `matchScore` strictly within `[0, 100]` (FR-09) |
| FR-09 | text | Variants and filtering | RubyChina or V2EX post titled `[已招到]` or `【举报】` | `resolved: explicit` | Exclude closed and spam titles during sync ingestion (FR-09) |

### Prohibition probes

| ID | Risk | Prohibition rule | Resolution state | Source |
| --- | --- | --- | --- | --- |
| PR-01 | Resume fabrication | Tailored resumes must only compose and rephrase facts present in the user's stored experience cards; the system must never invent companies, degrees, or metrics absent from the library. | `resolved: judgment` | `assumption` (truthfulness and academic integrity) |
| PR-02 | Hidden fallback | The UI must never pretend a deterministic fallback output came from a live LLM; every AI artifact must display its true `aiMode`. | `resolved: explicit` | FR-07 transparency requirement |
| PR-03 | Shaming rejection framing | Rejections in the pipeline and analytics must use neutral, constructive wording focused on skill gaps and interview prep rather than discouraging labels. | `resolved: judgment` | `assumption` (user respect) |
| PR-04 | Secret and PII leakage | API keys, raw private emails, and uploaded resume PII must never appear in server logs, Actuator endpoints, or committed `ai4se/` records. | `resolved: explicit` | NFR-03 and Assignment B AI4SE policy |
| PR-05 | Misleading job provenance | Built-in curated China campus jobs must be labeled `CURATED_CHINA_CAMPUS` and never disguised as `V2EX_LIVE` or `RUBYCHINA_LIVE`. | `resolved: explicit` | FR-09 source transparency |

### Open items carried forward for Stage 1 user review

1. **Team member details (`unresolved`):** Fill real full names, matriculation numbers, phone numbers, and emails before Stage 6 PDF export.
2. **Optional live LLM credentials (`unresolved`):** Confirm whether the team will supply an OpenAI-compatible API key via `.env` during live demo or rely on the deterministic fallback engine.
3. **Docker execution host (`unresolved`):** Confirm whether any teammate has Docker Desktop installed to run a live `docker compose up` verification in Stage 5, or whether Stage 5 verification stays on the local JDK 21 + Node 24 runtime with Docker artifacts clearly documented as static deliverables.

### Spec-probe summary counts

- Applicable probes raised: 27 (22 edge probes, 5 prohibition probes)
- Resolved: 27 (`explicit`: 24, `backstop`: 1, `judgment`: 2)
- Dismissed: 0
- Unresolved product and environment open items: 3 (listed above for operator review)
