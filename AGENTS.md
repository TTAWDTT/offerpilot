# OfferPilot multi-agent contributor rules

Every human teammate and AI coding agent working in this repository must follow these rules.

## 1. Read the shared contracts before editing

Before designing or writing code, read these five files on `main`:

1. `docs/01-requirements.md`
2. `docs/02-architecture.md`
3. `docs/schema.sql`
4. `docs/openapi.yaml`
5. `docs/jms-contract.md`

Do not rename database columns, enum constants, REST routes, JSON keys, or JMS queue names. If a contract change is genuinely necessary, open a small contract-only PR first and notify all teammates before updating feature branches.

## 2. Respect exclusive directory ownership

Team T04 develops on four member branches created from `main`. The list-read handoff below is the only exception to exclusive package ownership. Edit only your branch's owned paths. Never refactor another member's package and never add unapproved dependencies to `backend/pom.xml` or `frontend/package.json`.

| Member | Branch | Allowed write paths | AI4SE log file |
| --- | --- | --- | --- |
| Member A | `feat/core-api` | `backend/src/main/java/edu/tongji/offerpilot/{profile,experience,application,analytics,demo}/**`, matching tests in `backend/src/test/java/edu/tongji/offerpilot/{profile,experience,application,analytics,demo}/**` | `ai4se/03-impl-core.md` |
| Member B | `feat/jms-ai-ops` | `backend/src/main/java/edu/tongji/offerpilot/{resume,jobpool,jms,ai,observability}/**`, matching tests in `backend/src/test/java/edu/tongji/offerpilot/{resume,jobpool,jms,ai,observability}/**`, `docker/**` | `ai4se/03-impl-jms-ai.md` |
| Member C | `feat/frontend-qa` | `frontend/src/**` (except `frontend/src/api/types.ts` unless approved), `backend/src/test/java/edu/tongji/offerpilot/e2e/**`, `docs/report/**`, `docs/slides/**` | `ai4se/03-impl-frontend-qa.md` |
| Member D | `feat/performance` | `backend/src/main/java/edu/tongji/offerpilot/applicationlist/**`, matching tests under `backend/src/test/java/edu/tongji/offerpilot/applicationlist/**`, `docs/performance/**`, `ai4se/evidence/performance/**`, and the list-read handoff below | `ai4se/03-impl-performance.md` |

**A to D handoff.** After PR #5 lands and A hands off the list read path, D may edit only `ApplicationService.list(...)` and the imports, field and constructor injection needed for that method in `backend/src/main/java/edu/tongji/offerpilot/application/ApplicationService.java`. A retains all other responsibilities in the file. Coordinate the edit with A before touching it. C retains end-to-end QA. See [D's assignment](docs/performance/README.md).

Shared files locked on `main`: `backend/pom.xml`, `backend/src/main/resources/application*.yml`, `backend/src/main/resources/db/migration/V1__init_schema.sql`, `backend/src/main/resources/db/migration/V2__profile_and_job_pool.sql`, `backend/src/main/java/edu/tongji/offerpilot/shared/**`, `frontend/package.json`, `frontend/src/api/types.ts`, `.github/workflows/ci.yml`, `AGENTS.md`.

## 3. Keep local builds and tests zero-external-dependency

All backend code and tests must pass on JDK 21 with no Docker daemon, no external PostgreSQL server, and no live LLM API key.

- Default Spring profile uses Flyway plus file-backed H2 in PostgreSQL mode (`test` profile uses in-memory H2 in PostgreSQL mode) and embedded ActiveMQ Artemis.
- Member A calls `AsyncJobDispatcher` from `edu.tongji.offerpilot.shared` instead of invoking Member B's consumers directly.
- Member B's AI gateway reads `OFFERPILOT_LLM_BASE_URL`, `OFFERPILOT_LLM_API_KEY`, `OFFERPILOT_LLM_MODEL`, and `OFFERPILOT_LLM_TIMEOUT_MS` from environment variables only, and falls back deterministically whenever the key is blank, upstream fails, times out, or emits malformed JSON.

## 4. Enforce domain invariants and prohibition rules

1. **No fabricated resume facts (`PR-01`):** Tailored resumes must only assemble and rephrase facts present in stored `experience_cards`. Never invent companies, degrees, or metrics.
2. **Transparent AI mode (`PR-02`):** Every match report, tailored resume, interview prep pack, and UI card must expose and display its true `aiMode` (`LLM` or `FALLBACK`).
3. **Neutral rejection framing (`PR-03`):** Use constructive wording for `REJECTED` applications focused on gaps and preparation.
4. **Optimistic locking (`FR-04`):** `PATCH /api/applications/{id}/stage` must check `version` and return HTTP `409 Conflict` with `ApiError` on mismatch.
5. **Idempotent stage updates (`FR-04`):** Re-submitting the same stage (`oldStage == newStage`) returns HTTP `200`, writes no `stage_history` row, and publishes no JMS message.
6. **Zero-safe analytics (`FR-05`):** Division by zero in funnel conversion returns `0.0`, never `NaN` or HTTP `500`.
7. **Input bounds (`FR-02`, `FR-03`):** Enforce PDF size `(0, 5242880]` bytes, valid PDF text extraction, `topN` in `[1, 10]`, and code-point length bounds at controller boundaries.

## 5. Language, privacy, and repository hygiene

- Write all UI labels, API error messages, code identifiers, documentation, and commit messages in English so screenshots, report PDF, and presentation slides stay consistent.
- Never commit `.env`, API keys, passwords, private emails, phone numbers, `target/`, `node_modules/`, `dist/`, or `.mv.db` files.
- Keep `git config user.name` and `user.email` free of corporate emails or secrets when exporting commits for submission.

## 6. Maintain per-member AI4SE logs on every PR

CST3492 grades project-wide AI4SE practice at 15%. Every PR must update that member's dedicated `ai4se/03-impl-*.md` file with:

1. Goal and key prompts given to AI.
2. What the member accepted, revised, or rejected, and why.
3. Exact verification commands run and their observed outputs.
4. Related commit IDs (redacting any secrets or personal data).

## 7. Verification commands required before opening a PR

Run these commands from the repository root and confirm they pass before pushing or opening a PR:

- Backend tests (failure signal: non-zero exit or any `Failures:` / `Errors:` count above 0):

```sh
./backend/mvnw -f backend/pom.xml test
```

- Frontend TypeScript check and production build (failure signal: non-zero exit or `error TS` in output):

```sh
npm --prefix frontend run build
```

- Secret and hygiene scan on staged files (failure signal: non-empty output listing a forbidden file):

```sh
git diff --cached --name-only | grep -vE '(^|/)\.env\.example$' | grep -E '(^|/)\.env($|\.)|target/|node_modules/|dist/|\.mv\.db$'
```
