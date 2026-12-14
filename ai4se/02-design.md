# AI4SE log - Stage 2: Architecture, contracts, and multi-agent rules

## Stage summary

- **Stage goal:** Lock the shared relational schema, OpenAPI REST contract, Jakarta JMS 3.1 event protocol, three-person ownership boundaries, and `AGENTS.md` governance rules before teammates branch for parallel implementation.
- **Steps delegated to AI:**
  1. Design a three-tier architecture and evaluate storage, messaging, concurrency, and decoupling trade-offs against the local toolchain grounded in Stage 1.
  2. Author authoritative contract files (`docs/schema.sql`, `docs/openapi.yaml`, `docs/jms-contract.md`, `docs/02-architecture.md`) so frontend, core backend, and JMS/AI streams can build in parallel without field drift.
  3. Author `AGENTS.md` to constrain all teammates and their AI coding agents to exclusive paths, shared invariants, privacy hygiene, and per-member AI4SE logging.
- **Team outputs:**
  - `docs/02-architecture.md` (architecture diagram, design trade-off table, state machines, ER diagram, 3-person split)
  - `docs/schema.sql` (7 relational tables compatible with H2 PostgreSQL mode and PostgreSQL 16)
  - `docs/openapi.yaml` (OpenAPI 3.0.3 contract covering all REST endpoints and schemas)
  - `docs/jms-contract.md` (Artemis queue catalog, JSON payloads, idempotency, retry and DLQ contract)
  - `AGENTS.md` (7 binding rules for human and AI contributors)
  - `ai4se/02-design.md` (this decision log)
- **Verification checks performed:**
  1. Validated `docs/openapi.yaml` syntax and required OpenAPI 3.0.3 structure via Python YAML parser (`ai4se/evidence/stage2-contract-check.txt`).
  2. Verified every functional requirement (`FR-01` to `FR-07`) and spec-probe edge from `docs/01-requirements.md` maps to explicit tables, columns, HTTP endpoints, status codes, and JMS queues.
  3. Audited all Stage 2 Markdown files with `check-writing.py prose` and ran hygiene checks confirming zero secrets, personal data, or formatting violations.
  4. Verified `docs/schema.sql` executes cleanly inside Flyway against real H2 PostgreSQL mode during the companion shared scaffold build.
- **Stage 2 Git commit:** Recorded in `git log` for Stage 2 (exported to `ai4se/commits/` in Stage 6).

## Key AI exchanges and team decisions

All personal identifiers and credentials have been omitted.

### Exchange 1: Structuring parallel teamwork for 3 members

- **Prompt summary:** Design a 3-person division of labor, confirm whether parallel branches satisfy Assignment B's five-stage AI4SE requirement, and specify what shared protocols and agent constraint files (`AGENTS.md`) must land on `main` before splitting.
- **AI output summary:** Verified that the official specification explicitly permits overlapping stages (`Stages may overlap or repeat`). Recommended landing shared design contracts, `AGENTS.md`, and a minimal compilable scaffold on `main` first, then splitting exclusive directories across three branches (`feat/core-api`, `feat/jms-ai-ops`, `feat/frontend-qa`) with separate per-member Stage 3 AI4SE logs (`ai4se/03-impl-*.md`) to avoid merge conflicts.
- **Team decision:** **Accepted.** Instructed AI to complete all pre-split contracts, `AGENTS.md`, and the shared compilable baseline before parallel coding starts.

### Exchange 2: Decoupling core REST controllers from JMS consumers

- **Prompt summary:** Prevent merge conflicts between Member A (application and stage management) and Member B (JMS consumers and SE4AI engine).
- **AI output summary:** Proposed introducing a shared `AsyncJobDispatcher` interface and `JmsQueues` constants in `edu.tongji.offerpilot.shared`, backed by a shared `async_jobs` table and `JmsAsyncJobDispatcher` implementation.
- **Team decision:** **Accepted.** Member A can create applications and transition Kanban stages while dispatching `JD_MATCH` and `INTERVIEW_PREP` jobs through one typed interface, without touching Member B's consumer or AI packages.

### Exchange 3: Choosing SQL column types for dual-profile compatibility

- **Prompt summary:** Ensure one schema migration works on both local H2 and Docker PostgreSQL 16.
- **AI output summary:** Compared PostgreSQL-specific `JSONB` arrays against standard `TEXT` JSON columns paired with relational foreign keys and check constraints.
- **Team decision:** **Accepted `TEXT` JSON columns.** Keeps one single Flyway migration (`V1__init_schema.sql`) running identically in local H2 tests and production PostgreSQL without dialect branching.

### Exchange 4: Product review revision adding Profile bio, domestic Chinese tech job pool, and Warm Editorial UI

- **Prompt summary:** During review of the initial frontend preview, the team rejected the generic cool-gray admin aesthetic, flagged the missing student profile self-introduction, and required domestic Chinese technical job recommendations instead of manual JD pasting alone.
- **AI output summary:** Recalled visual tokens from prior team projects (`kanban`, `wordbook`, `zhenluo-twin`, `folio`), built three throwaway interactive visual prototypes (Warm Editorial Paper, Obsidian Atmospheric Glass, Swiss 3-Pane Studio), and live-probed open domestic Chinese tech job feeds (verifying V2EX Jobs and RubyChina Jobs JSON APIs without login walls). Proposed Flyway migration `V2__profile_and_job_pool.sql` (`student_profiles` and `job_pool_items`), a fourth JMS queue (`offerpilot.job.sync`), and curated China campus fallback data.
- **Team decision:** **Accepted Variant 1 (Warm Editorial Paper) plus the V2 contract upgrade.** Updated `docs/01-requirements.md`, `docs/schema.sql`, `docs/openapi.yaml`, `docs/jms-contract.md`, `AGENTS.md`, and shared baseline entities on `main` before rebuilding Member C's frontend.

## Stage 2 evidence and check log

- Architecture and 3-person split: `docs/02-architecture.md`
- Authoritative SQL DDL: `docs/schema.sql`
- Authoritative OpenAPI contract: `docs/openapi.yaml`
- Authoritative JMS protocol: `docs/jms-contract.md`
- Multi-agent rules: `AGENTS.md`
- Contract validation output: `ai4se/evidence/stage2-contract-check.txt`
