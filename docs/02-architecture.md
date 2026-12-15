# OfferPilot system architecture and four-person team responsibilities

## System architecture

OfferPilot is a three-tier Java web application with asynchronous event processing over Jakarta JMS 3.1.

```mermaid
flowchart LR
    UI["React SPA (Vite + TypeScript)"] -->|JSON REST API| API["Spring Boot 3 REST Controllers"]
    API --> Core["Core Domain Services (Member A)"]
    API --> AsyncAPI["Resume, AI Artifact, Job & Metrics Controllers (Member B)"]
    Core -->|"AsyncJobDispatcher"| Broker["ActiveMQ Artemis (Jakarta JMS 3.1)"]
    AsyncAPI -->|"AsyncJobDispatcher"| Broker
    Broker -->|"offerpilot.resume.parse"| C1["ResumeParseConsumer"]
    Broker -->|"offerpilot.jd.match"| C2["JdMatchConsumer"]
    Broker -->|"offerpilot.interview.prep"| C3["InterviewPrepConsumer"]
    Broker -->|"exhausted retries"| DLQ["Artemis DLQ"]
    C1 --> AI["SE4AI Gateway (LLM + Deterministic Fallback)"]
    C2 --> AI
    C3 --> AI
    Core --> DB["Relational DB (H2 PostgreSQL Mode / PostgreSQL 16)"]
    C1 --> DB
    C2 --> DB
    C3 --> DB
    API --> Obs["Spring Boot Actuator + Micrometer + OpenAPI"]
```

## Key architectural choices and trade-offs

| Decision | Options considered | Chosen design and reason |
| --- | --- | --- |
| Local vs container data and broker | Require local Docker for PostgreSQL and Artemis, or use dual-profile H2 PostgreSQL mode plus embedded Artemis | Chose dual-profile design. The build host lacks Docker and `psql`, so embedded Artemis and file-backed H2 in PostgreSQL mode let every teammate run real JPA, Flyway, and Jakarta JMS 3.1 integration tests locally while keeping `docker-compose.yml` for PostgreSQL 16 and external Artemis. |
| Async processing trigger | Call LLM synchronously inside HTTP requests, or decouple over JMS queues | Chose JMS queues (`offerpilot.resume.parse`, `offerpilot.jd.match`, `offerpilot.interview.prep`). Sync HTTP blocks the browser during PDF parsing or LLM calls and offers no retry or DLQ isolation. |
| Collection storage in SQL | Vendor-specific PostgreSQL `JSONB` and array columns, or standard `TEXT` JSON columns managed by Jackson | Chose `TEXT` JSON columns alongside strict relational foreign keys for entities. One Flyway migration (`V1__init_schema.sql`) runs unchanged on both H2 and PostgreSQL 16. |
| Concurrency control on Kanban stage edits | Last-write-wins overwrites, or JPA `@Version` optimistic locking | Chose JPA `@Version` optimistic locking returning HTTP `409 Conflict` on stale versions. Prevents silent stage overwrites without holding long database locks. |
| Shared seam between Member A and Member B | Direct coupling to JMS consumers from core services, or one shared `AsyncJobDispatcher` interface | Chose `AsyncJobDispatcher` in the shared package. Member A dispatches jobs without depending on consumer implementations, and Member B owns consumers, AI gateway, and observability in separate packages. |

## Domain state machines

### Application pipeline (`applications.stage`)

```mermaid
stateDiagram-v2
    [*] --> SAVED
    SAVED --> APPLIED
    APPLIED --> ONLINE_ASSESSMENT : triggers INTERVIEW_PREP
    APPLIED --> INTERVIEW_1 : triggers INTERVIEW_PREP
    ONLINE_ASSESSMENT --> INTERVIEW_1 : triggers INTERVIEW_PREP
    INTERVIEW_1 --> INTERVIEW_2 : triggers INTERVIEW_PREP
    INTERVIEW_2 --> OFFER
    INTERVIEW_1 --> OFFER
    APPLIED --> REJECTED
    ONLINE_ASSESSMENT --> REJECTED
    INTERVIEW_1 --> REJECTED
    INTERVIEW_2 --> REJECTED
```

Any valid transition between two distinct enum values is permitted because real recruiting pipelines skip rounds or reopen archived roles. Moving into `ONLINE_ASSESSMENT`, `INTERVIEW_1`, or `INTERVIEW_2` from a different stage publishes `INTERVIEW_PREP` over JMS. Re-submitting the current stage is an idempotent no-op.

### Async job lifecycle (`async_jobs.status`)

```mermaid
stateDiagram-v2
    [*] --> QUEUED
    QUEUED --> PROCESSING
    PROCESSING --> COMPLETED
    PROCESSING --> FAILED : retries exhausted -> DLQ
```

## Database ER overview

Authoritative DDL lives in [schema.sql](schema.sql) and is applied automatically by Flyway (`backend/src/main/resources/db/migration/V1__init_schema.sql`).

```mermaid
erDiagram
    EXPERIENCE_CARDS {
        bigint id PK
        varchar workspace_id
        varchar category
        varchar title
        text summary
        text skills_json
    }
    APPLICATIONS {
        bigint id PK
        varchar workspace_id
        varchar application_type
        varchar target_title
        varchar organization
        varchar stage
        int top_n
        bigint version
    }
    STAGE_HISTORY {
        bigint id PK
        bigint application_id FK
        varchar from_stage
        varchar to_stage
        timestamptz changed_at
    }
    MATCH_REPORTS {
        bigint id PK
        bigint application_id FK
        int match_score
        text matched_skills_json
        text missing_skills_json
        text tailored_resume_markdown
        varchar ai_mode
    }
    INTERVIEW_PREP_PACKS {
        bigint id PK
        bigint application_id FK
        varchar trigger_stage
        text questions_json
        varchar ai_mode
    }
    INTERVIEW_NOTES {
        bigint id PK
        bigint application_id FK
        varchar round_name
        text notes
        text weak_topics_json
        int self_rating
    }
    ASYNC_JOBS {
        varchar id PK
        varchar job_type
        varchar status
        bigint application_id FK
        int created_count
        varchar ai_mode
        int attempt_count
    }

    APPLICATIONS ||--o{ STAGE_HISTORY : records
    APPLICATIONS ||--o{ MATCH_REPORTS : snapshots
    APPLICATIONS ||--o{ INTERVIEW_PREP_PACKS : generates
    APPLICATIONS ||--o{ INTERVIEW_NOTES : logs
    APPLICATIONS ||--o{ ASYNC_JOBS : tracks
```

## Four-person parallel division and exclusive ownership

After the shared baseline and compilable scaffold land on `main`, the four team members branch from `main` and follow the path assignments and list-read handoff in `AGENTS.md`.

| Member | Branch | Exclusive owned paths | Deliverables |
| --- | --- | --- | --- |
| Member A (Core Backend and Data) | `feat/core-api` | `backend/src/main/java/edu/tongji/offerpilot/profile/`, `experience/`, `application/`, `analytics/`, `demo/`, matching tests under `backend/src/test/java/edu/tongji/offerpilot/{profile,experience,application,analytics,demo}/`, and `ai4se/03-impl-core.md` | Student Profile and self-introduction CRUD, Experience CRUD, Application CRUD, Kanban stage state machine with optimistic locking, cumulative funnel analytics, idempotent demo seed and reset, OpenAPI controller annotations, unit and MockMvc tests |
| Member B (JMS, SE4AI, Domestic Job Pool, Observability, Docker) | `feat/jms-ai-ops` | `backend/src/main/java/edu/tongji/offerpilot/resume/`, `jobpool/`, `jms/`, `ai/`, `observability/`, matching tests under `backend/src/test/java/edu/tongji/offerpilot/{resume,jobpool,jms,ai,observability}/`, `docker/`, and `ai4se/03-impl-jms-ai.md` | PDF and text resume parsing, domestic tech job sync (V2EX, RubyChina, curated China campus pool) and recommendation ranking, Artemis consumer pipelines and DLQ handling, deterministic plus OpenAI-compatible AI gateway, match scoring and tailored Markdown builder using Profile bio, interview prep generator, Micrometer counters and `/api/observability/summary`, Dockerfiles and `docker-compose.yml`, unit and embedded JMS integration tests |
| Member C (React Frontend, QA, Delivery Docs) | `feat/frontend-qa` | `frontend/src/`, `backend/src/test/java/edu/tongji/offerpilot/e2e/`, `docs/report/`, `docs/slides/`, `ai4se/03-impl-frontend-qa.md`, `ai4se/04-testing-review.md`, `ai4se/05-delivery.md` | Warm Editorial Paper React client with persistent Profile sidebar, Discover and Domestic Job Recommendations, Experience Cards with drawer forms, Kanban and Interview Prep, Funnel Insights and Observability, cross-module E2E tests, English screenshots, English report PDF, English presentation slides PDF, final ZIP assembly |
| Member D (Performance) | `feat/performance` | The `applicationlist/` production and test packages, `docs/performance/`, `ai4se/evidence/performance/`, `ai4se/03-impl-performance.md` and the limited handoff from A in `AGENTS.md` | Measure and optimize `GET /api/applications`, check response equivalence and provide measured results to C. See the [performance brief](performance/README.md). |

## Shared baseline files locked on `main`

No member edits the following shared baseline files inside a feature branch without team agreement in a separate small contract PR:

- `docs/01-requirements.md`, `docs/02-architecture.md`, `docs/schema.sql`, `docs/openapi.yaml`, `docs/jms-contract.md`, `AGENTS.md`
- `backend/pom.xml`, `backend/mvnw`, `backend/src/main/resources/application*.yml`, `backend/src/main/resources/db/migration/V1__init_schema.sql`, `backend/src/main/resources/db/migration/V2__profile_and_job_pool.sql`
- `backend/src/main/java/edu/tongji/offerpilot/shared/**`
- `frontend/package.json`, `frontend/package-lock.json`, `frontend/vite.config.ts`, `frontend/tsconfig.json`, `frontend/src/api/types.ts`
- `.github/workflows/ci.yml`
