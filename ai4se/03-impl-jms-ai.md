# AI4SE log - Stage 3: Implementation (Member B - JMS, SE4AI, Job Pool, Observability, and Containers)

- **Owner:** Member B (`feat/jms-ai-ops`)
- **Owned paths:** `backend/src/main/java/edu/tongji/offerpilot/{ai,jms,resume,jobpool,observability}/**`, matching tests under `backend/src/test/java/edu/tongji/offerpilot/{ai,jms,resume,jobpool,observability}/**`, `docker/**`, and this log.
- **Base commit:** `f850f52` (`feat(contracts): add V2 student profile and domestic tech job pool baseline`)
- **Branch:** `feat/jms-ai-ops`

## Stage summary

- **Stage goal:** Implement the asynchronous resume/JD/interview/job-feed pipelines, the SE4AI gateway with deterministic fallback, the domestic job pool, observability, Docker delivery assets, and zero-external-dependency tests, without changing the shared contracts or any path owned by another member.
- **Steps delegated to AI:**
  1. Re-read `docs/01-requirements.md`, `docs/02-architecture.md`, `docs/openapi.yaml`, `docs/schema.sql`, `docs/jms-contract.md`, and `AGENTS.md`, then map the requested Member B scope to the owned packages and test directories.
  2. Propose a development plan covering `ai/`, `jms/`, `resume/`, `jobpool/`, `observability/`, `docker/`, tests, and this AI4SE log, and confirm ambiguous contract points with the team before coding.
  3. Implement the OpenAI-compatible gateway plus deterministic fallback, resume validation/PDF extraction, job-pool ingestion and ranking, transactional JMS consumers with retry and DLQ handling, artifact/job APIs, the observability summary, and Docker/Prometheus/Grafana configuration.
  4. Generate unit, Mockito, and Spring/embedded-Artemis integration tests, including boundary, fallback, idempotency, retry, DLQ, ranking, tracking, and metrics checks.
  5. Validate the work with the backend test suite, the frontend production build, Docker static checks, and repository hygiene scans, then record the results and commit IDs below.
- **Team outputs:**
  - `backend/src/main/java/edu/tongji/offerpilot/ai/` - gateway, OpenAI-compatible client, deterministic fallback, resume extraction, JD matching, tailored Markdown assembly, interview preparation, and artifact APIs.
  - `backend/src/main/java/edu/tongji/offerpilot/jms/` - transacted listener factory, job state machine, four queue consumers, job API, retry/DLQ behavior, and Micrometer job counters.
  - `backend/src/main/java/edu/tongji/offerpilot/resume/` - text/PDF validation, PDFBox extraction, and asynchronous card creation.
  - `backend/src/main/java/edu/tongji/offerpilot/jobpool/` - curated China campus catalog, V2EX/RubyChina clients, closed-title filter, deduplicated upsert, recommendations, and one-click tracking.
  - `backend/src/main/java/edu/tongji/offerpilot/observability/` - runtime summary API.
  - `backend/src/test/java/edu/tongji/offerpilot/{ai,jms,resume,jobpool}/` - unit, Mockito, and flow integration tests.
  - `docker/` - multi-stage backend/frontend Dockerfiles, nginx proxy, Compose stack, Prometheus scrape config, Grafana provisioning/dashboard, and `.env.example` placeholders.
  - `ai4se/03-impl-jms-ai.md` - this log.

## AI exchanges and team decisions

### Exchange 1: Scope confirmation and job-pool inclusion

- **Prompt summary:** Read the Assignment B requirements and the shared contracts, confirm the Member B responsibilities, and explain each package before writing code.
- **AI output summary:** Mapped the work to `resume/`, `jms/`, `ai/`, `observability/`, `docker/`, and tests, and identified that `jobpool/` was also assigned to Member B by `AGENTS.md` and the architecture document.
- **Team decision:** **Accepted.** The team confirmed that `jobpool/` is included. We kept the locked shared files untouched and recorded five defaults for contract gaps: historical job-pool linkage derived by exact application snapshot when tracking, rerun `topN` defaulting to 3 without mutating the application, intermediate JMS retries staying `PROCESSING`, zero-score results still selecting cards when the library is non-empty, and honest disclosure of the local Docker/LLM verification limits.

### Exchange 2: Separate LLM extraction from resume fact assembly

- **Prompt summary:** Design the SE4AI gateway so that a live LLM can improve resume parsing, JD analysis, and interview preparation while preserving truthfulness and deterministic tests.
- **AI output summary:** Proposed a single gateway with strict JSON output, a timeout, validation, explicit `LLM`/`FALLBACK` disclosure, and a deterministic fallback. It also proposed letting the LLM write the final tailored resume prose.
- **Team decision:** **Revised and accepted.** The team rejected free-form LLM resume prose because it could violate PR-01. The final design lets the LLM extract resume cards and JD requirements and generate validated interview questions, while match scoring, card selection, and Markdown assembly are performed deterministically from stored facts. Every artifact carries the true `aiMode`.

### Exchange 3: Transactional JMS consumer and retry semantics

- **Prompt summary:** Implement reliable consumption of the four JMS queues with idempotency, bounded retries, and DLQ routing, using only the existing dependencies and shared message contracts.
- **AI output summary:** Proposed transacted JMS listener containers, a `REQUIRES_NEW` attempt/failure recorder, business writes and `COMPLETED` in one transaction, no-op acknowledgement of already completed jobs, and redelivery to `DLQ` after three failed attempts.
- **Team decision:** **Accepted.** The team preferred an explicit transacted container factory and isolated failure recording over a simplistic listener-level transaction, so attempt counts and sanitized error summaries survive rollback while artifacts remain atomic.

### Exchange 4: Job-pool source mapping and contract-constrained tracking linkage

- **Prompt summary:** Map the domestic job feeds into the shared entity without changing the schema, and expose recommendations and tracking resolution IDs.
- **AI output summary:** Implemented a built-in curated China campus catalog, best-effort V2EX and RubyChina clients with timeouts and source labels, closed/spam-title filtering, `(workspace_id, source, external_id)` upsert, profile/card-based ranking with a bounded city boost, and tracking into applications plus JD match dispatch.
- **Team decision:** **Accepted with a documented limitation.** The schema has no job-pool-to-application link column and migrations are locked, so `alreadyTrackedApplicationId` is derived by matching the workspace, title, organization, and description snapshot. The limitation was reported to the team instead of modifying the shared schema.

### Exchange 5: Test failure injection and local verification environment

- **Prompt summary:** Make the retry/DLQ test fail a real consumer job without bypassing schema constraints, and run the full suite locally while keeping tests free of Docker and external network calls.
- **AI output summary:** The first DLQ test used a nonexistent application id, which violated the `async_jobs.application_id` foreign key before any message was sent. The test was revised to create a valid application and enqueue an out-of-range `topN`, so the consumer fails inside processing and exercises the real retry path. The local sandbox defaulted to JDK 17 and blocked Mockito self-attachment; verification used a temporary JDK 21 and the Byte Buddy agent already on the test classpath, without changing repository configuration.
- **Team decision:** **Accepted.** The test now verifies three attempts, `FAILED` status, a bounded error summary, and one message in the Artemis `DLQ`. The environment-only verification flags were kept out of the repository and are recorded here for transparency.

### Exchange 6: Delivery assets and PR description

- **Prompt summary:** Add containerization and observability delivery assets, make small focused commits with concise English messages, and open a PR whose description has an English body plus a Chinese copy.
- **AI output summary:** Added Dockerfiles, nginx reverse proxy, a six-service Compose stack, Prometheus scraping, Grafana provisioning/dashboard, placeholder-only `.env.example`, and static validation results. Prepared six focused feature commits before this log commit.
- **Team decision:** **Accepted.** No real secrets are committed. Docker was not runnable on the build host, so the team records container execution as a local verification gap; the Compose/YAML/JSON files were parsed statically instead.

### Exchange 7: PR review follow-up

- **Prompt summary:** Read the team review on PR #4, reproduce the reported job-pool recommendation problems, and fix them together with any adjacent issue while respecting ownership boundaries.
- **AI output summary:** Confirmed two P1 defects marked by the reviewer. Profile target cities were compared only after lower-casing, while stored job cities use the English canonical aliases from ingestion, so a profile city written with Chinese characters for Shanghai never matched `Shanghai`; the `city` query filter had the same gap. Also, tracking saved truncated titles and padded short descriptions, while the recommendation lookup used raw item fields, so `alreadyTrackedApplicationId` became null after refresh. Fixed both with shared helpers, added Chinese/English city-score and alias-filter tests, and added long-title and short-description tracking regression tests.
- **Team decision:** **Accepted.** Both issues are fixed within the owned `jobpool/` paths without touching shared contracts or the schema. The remaining snapshot-linkage limitation for items whose content changes on a later re-sync is recorded below as a follow-up contract consideration.

## Verification evidence

All verification commands were run from the repository root. The canonical backend command is `./backend/mvnw -f backend/pom.xml test`. On this Windows host the default `java` was JDK 17 and the wrapper download path was blocked by the sandbox, so the local equivalent used:

```text
JDK: Corretto 21.0.13.1
Maven: 3.9.9 from the existing Maven Wrapper distribution cache
mvn -f backend/pom.xml -B -Dmaven.repo.local=<temporary-local-repo> -DargLine=-javaagent:<byte-buddy-agent-1.14.19.jar> test
```

`-DargLine` was required only because the Windows sandbox blocked Mockito's inline self-attach; no project file was changed for this. The test run result:

```text
Tests run: 60, Failures: 0, Errors: 0, Skipped: 0
BUILD SUCCESS
```

Included in the 60 tests are the original 4 `ScaffoldSmokeTest` tests, 12 flow integration tests, and review regressions for city aliases and long-title/short-description tracking. They cover resume ingestion, JD matching, empty-library guidance, interview prep, job-pool sync/recommendations/tracking, completed-job redelivery, retry-to-DLQ behavior, job API validation, artifact 404s, and the observability summary/Prometheus endpoint.

Frontend verification:

```text
npm --prefix frontend ci
npm --prefix frontend run build
Result: tsc --noEmit && vite build succeeded (1573 modules transformed, dist generated)
```

Docker static verification (Docker is absent on this host, so no live `docker compose up` claim is made):

```text
compose services: artemis, backend, frontend, grafana, postgres, prometheus
build contexts: two service builds use the repository root context
required files present: True
dashboard uid: offerpilot-overview panels: 4
YAML parsed: docker-compose.yml, prometheus.yml, Grafana datasource/dashboard provisioning
JSON parsed: docker/grafana/dashboards/offerpilot-overview.json
```

Hygiene checks:

```text
git diff --name-only origin/main..HEAD and untracked-file scan:
  only backend/src/main/java/edu/tongji/offerpilot/{ai,jms,resume,jobpool,observability}/**,
  backend/src/test/java/edu/tongji/offerpilot/{ai,jms,resume,jobpool}/**,
  docker/**, and ai4se/03-impl-jms-ai.md are present.
forbidden-file scan: no .env (except .env.example), target/, node_modules/, dist/, or *.mv.db entries are tracked.
No credentials, private emails, phone numbers, real resume text, or personal data were added.
```

## Stage 3 implementation commits

| Commit | Message | Scope |
| --- | --- | --- |
| `d2150af` | `feat(ai): add SE4AI gateway, deterministic fallback, and AI artifact APIs` | `ai/**`, AI tests, accepted-job response |
| `1774e8d` | `feat(resume): add asynchronous resume ingestion endpoints over JMS` | `resume/**`, resume tests |
| `6ba8caf` | `feat(jobpool): add domestic job feed sync, recommendations, and tracking` | `jobpool/**`, job-pool tests |
| `f33f16d` | `feat(jms): add transactional consumers, retries, DLQ handling, and job APIs` | `jms/**`, job state tests |
| `5f9c639` | `feat(observability): add runtime summary endpoint and flow integration tests` | `observability/**`, flow integration test |
| `48dc00c` | `chore(docker): add containerized stack with Prometheus and Grafana` | `docker/**` |

This AI4SE log is committed separately on the same branch. The final PR description carries an English summary and an equivalent Chinese copy, per the team instruction.

## Review follow-up commits (PR #4)

| Commit | Message | Scope |
| --- | --- | --- |
| `a75943b` | `fix(jobpool): normalize city aliases in recommendations and city filters` | Shared city canonicalization for profile matching and the city filter, with regression tests |
| `cd6b4e8` | `fix(jobpool): align tracked application keys with normalized item fields` | Shared item-to-application field conversion for tracking and lookup, with unit and flow regression tests |

## Residual risks and hand-offs

- Docker images were not built or run on the original build host; a Docker-enabled environment must run `docker compose -f docker/docker-compose.yml --env-file docker/.env up --build` before claiming container verification.
- A live OpenAI-compatible endpoint was not called with a real key in this environment; the LLM branch is covered by Mockito and the fallback branch by tests. The default `.env` keeps the key blank.
- The job-pool tracking lookup is still snapshot-derived. The shared field normalization fixes title truncation and short-description padding, but an item whose title, organization, or description changes on a later re-sync can still lose the linkage; a schema link column would require a contract PR.
- Stage 4/5 project-wide logs remain owned by Member C; this log and its tests provide the evidence to reference there.

## Job Radar and employer boards · 15 December 2026

The request was to replace a sample-only discovery experience with useful campus and internship openings, examine quality before importing, and implement promptly. AI suggested an hourly snapshot check with more frequent direct employer reads. We accepted independent, opt-in importers. Each stages its own file before replacement. A failed feed keeps its previous observations. Search checks age and deadlines at request time. The existing JMS match flow runs only after a user tracks a job. No applicant information goes to either importer.

- `2a4b0e6` adds bilingual tags and matching tests. In a local comparison over 19,686 visible technology records, empty skill sets dropped from 6,525 to 4,190. This measures extraction coverage only.
- `9a4db8c` adds a server-side index, filters, ranking and paging without changing the legacy three-source contract. `c1dcc26` changes tracking to a Flyway-managed external-ID map. We rejected title, organization and JD equality after finding 650 groups with identical text and different URLs. Two city-specific roles then received independent application IDs in an isolated workspace.
- `3cd13a6` checks Job Radar release hashes and exports job records with batch-specific calendar evidence. `e7f8cee` adds the separate Greenhouse pilot, multi-term search and an adjustment to prevent one-tag listings from winning on perfect coverage alone. The score weights skill coverage at 70, requested role at 20 and target city at 10. Missing preferences drop out of the denominator. The skill denominator has a floor of three. This score is a ranking heuristic.
- Verification from the repository root used `python3 docker/radar/sync.py --directory backend/data/radar` and `python3 docker/radar/boards.py --directory backend/data/radar`. Generation `225f9393d23a8a039f55` produced 16,929 positions including 15,911 seen within 48 hours at validation, and 22 batch calendar entries. Three employers returned eight eligible openings. We verified an unchanged snapshot skipped downloads, a damaged download retained the old index, and subsequent board checks preserved first-seen times. Full database files, raw third-party content and credentials are excluded.
- The integrated checkout ran `./backend/mvnw -f backend/pom.xml -B package` with 96 tests passing and no skips, including the three cross-module tests. Release schedules are independent of the upstream publication times. A visible application link does not establish eligibility or guarantee that a submission will succeed.

## Resume assembly · 15 December 2026

A user reported that a successful match yielded no real resume. Review of FR-03 confirmed that an empty library intentionally returns guidance and an empty selection. We preserved that response and corrected the client interpretation separately. During reproduction the offline parser stored the same title and bullet points in the summary. We accepted an exact-line deduplication step at render time, retaining the source experience unchanged. Commit `b6edf1f` includes two regression cases. The integrated `./backend/mvnw -f backend/pom.xml -B package` run passed 99 tests with no skips.

## Live AI acceptance · 15 December 2026

The user requested the local Magpie OpenCode Go DeepSeek route, JD-specific prose, role recommendations, interview coaching, retrospective analysis, a real model run and locally available source data. We selected the sole enabled OpenCode Go model returned by the local gateway, `opencode-go/deepseek-v4.1-flash`, using Chat Completions. The gateway manages provider authentication. The app logs response identifiers, model, task, finish reason, input and output counts, and billing source. Do not store prompts, private resumes or credentials in logs.

- `6661b00` preserves local scoring and allows the model to choose and rephrase relevant facts from a shortlist of saved cards. The model cites a card and a fact for each bullet. The renderer retains source titles, organizations, dates and profile fields. Unsupported identifiers, numeric changes, added known skills and selected unsupported claim terms cause fallback. This screen cannot prove semantic equivalence. Users should compare the draft with the source before using it. No cards still means no resume.
- `a01cfd0` adds on-demand recommendations, answer feedback and application review. An initial review received a model response but failed output validation. We clarified the output shape and moved the data before the instructions. Both the new endpoint check and browser review were accepted in LLM mode.
- `30ea2e8` adds the local launchers and synthetic examples. We built separate H2 workspaces and exercised the sample via the actual profile, resume parse, job tracking, application, stage, interview note, feedback, review and recommendation endpoints. We inspected saved reports and observed the public vacancy and two simulated JDs select different projects. The sample loader was also tested against the populated sample and stopped without modifying it.
- `b5cb9ea` addresses a quality issue discovered in the browser. The pilot gave priority to senior postings for a 2027 student. The advisor now excludes clearly senior titles and incompatible known graduation years, keeps missing years eligible, and maps selections back to their original IDs. A repeat comparison of 20 candidates returned five testing roles, with no explicit senior title or conflicting year.
- Verified `./backend/mvnw -f backend/pom.xml -B package` in the integrated checkout, 114 passed with zero failures, errors or skips. `bash docker/magpie/start.sh sample` and `bash docker/magpie/start.sh personal` started isolated services. `python3 docker/magpie/seed_example.py` on the populated sample exited without changes. Across the live business checks there were 18 model responses with a stop reason and OpenCode Go usage, 17 accepted and one fallback. This excludes the separate connectivity check. No employer submission was made.
