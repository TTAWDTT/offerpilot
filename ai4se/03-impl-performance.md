# Member D implementation log - application list performance

## Scope and status

This log records Member D's performance work for `GET /api/applications`, including the optional `stage` filter. PR #5 (`10bcba9`), Member B's PR #4 (`164ec6e`), and Member C's PR #7 (`224efa3`) are merged into `main`. The performance branch was rebased onto `224efa3`; the D commits sit directly on the merged baseline.

The branch is ready for the independent `feat/performance` PR. The only edit in Member A's package is the authorized `ApplicationService.list(...)` delegation plus its import, field, and constructor wiring; A's later initial-history fix was preserved during the rebase.

## 1. Goal and key prompts

Goal: measure the existing list path, keep its behavior and contract exactly, and reduce database work to a bounded number of statements as the list grows.

Prompts/instructions that shaped the work:

1. "Read `https://github.com/TTAWDTT/offerpilot`, put it in the final assignment folder, and complete Member D's tasks." (Member D owns `applicationlist/**`, `docs/performance/**`, `ai4se/evidence/performance/**`, and the limited list-read handoff.)
2. "Use `feat/performance`; read `AGENTS.md`, the five shared contracts, and `docs/performance/README.md`; prepare the fixture, SQL counter, and baseline before optimizing; wait for PR #5 and Member A's handoff before submitting the optimization as an independent PR; record AI4SE evidence."
3. "Pull the latest `main` updates." PR #5 and Member B's PR #4 were merged, so the branch was rebased onto `164ec6e`.
4. "Reconnect to GitHub and open the PR after permission is fixed." The repository had since merged PR #7 at `224efa3`; the branch was rebased again, the full verification was rerun, and the final evidence was refreshed.
5. "The one-row filtered case should not regress." A single-row fast path was added using the existing single-record mapper while keeping the four-statement bound.

The sequencing constraint was applied by keeping the harness, baseline evidence, optimization, single-row fast path, and documentation as separate commits. The baseline SQL counts were identical at PR #5 head, `164ec6e`, and `224efa3`.

## 2. Accepted, revised, and rejected decisions

### Accepted

- **Measured baseline before changing the read path.** The PR #5 list path was the baseline; `ApplicationMapper.toSummary` was used as the reference implementation for response equivalence.
- **Deterministic synthetic workload.** `ApplicationListFixture` seeds 10, 100, and 1,000 applications with reports in cycles of 0/1/2/3, prep packs 0/1/2, notes 0/1/2/3, paired `updatedAt` timestamps for the `id DESC` tie-break, and a `stage` filter that returns 1/14/143 rows.
- **Hibernate statistics for SQL counts.** `Statistics.prepareStatementCount` counts actual statements for one request; no query-count claim is based on code inspection alone.
- **Four bounded statements.** Keep the existing application query in Member A's service, then batch-load (1) latest reports, (2) prep-pack counts, and (3) note counts in the `applicationlist` package.
- **Latest-report tie handling.** Use a `not exists` predicate so `generatedAt DESC, id DESC` is preserved even when timestamps tie.
- **Grouped count queries.** Count prep packs and notes with `group by applicationId` instead of loading every child row.
- **Single-row fast path.** Reuse `ApplicationMapper.toSummary` when the list contains one row; this preserves the four-statement bound and avoids the batch-query latency regression on a one-row stage filter.
- **Minimal handoff edit.** Only `ApplicationService.list(...)`, its import, field, and constructor parameter changed in Member A's file. The single-record mapper remains for create, stage update, and detail responses.
- **Regression coverage.** Keep the exact response JSON comparison against `ApplicationMapper`, and make the query-count regression test assert the five-statement ceiling for 100 full rows and 14 filtered rows.

### Revised

- **Timing measurement must not be a CI gate.** The benchmark is opt-in through `@EnabledIfSystemProperty`; normal tests only use deterministic SQL-count and JSON-equivalence assertions.
- **Initial fixture cleanup used JPA entity removal and context clearing.** It was replaced with ordered JDBC deletes for the application tables, which is faster for 1,000-row fixtures and avoids relying on a transaction-bound `EntityManager` outside a transaction.
- **Avoid a single-query native window function.** A native SQL `row_number()` query could reduce statements further, but it would introduce database-specific SQL and a native result mapping. Four standard JPQL queries already meet the five-statement target with H2/PostgreSQL portability.
- **Do not load all report/note rows and reduce in Java.** That would reduce query count but move the memory cost to the application and make large workspaces worse; grouped counts and one latest-report query keep the database doing the filtering.
- **Keep optimization separate from baseline.** The harness (`4ba3387`), baseline evidence (`7c664f5`), batch optimization (`7960056`), single-row fast path (`250de66`), and final documentation commit are separate so another contributor can reproduce the comparison.
- **Baseline evidence refreshed after each main merge.** The original PR #5-head run was retained in the commit history; the final tables use the current merged-main baseline (`224efa3` + harness `4ba3387`).
- **Frontend verification workaround.** `npm --prefix frontend ci` failed in the environment while running `@heroui/shared-utils` postinstall (`0xC0000409`). `npm ci --ignore-scripts` installed the same lockfile successfully, then `npm run build` passed. The first PR #7 build attempt stalled in Vite; it was killed and rerun successfully. No frontend source or `package.json` was changed by Member D.

### Rejected

- Editing `ApplicationMapper`, `ApplicationSummaryResponse`, schema, `pom.xml`, `application*.yml`, or other members' packages.
- Adding a cache, pagination, a new endpoint, or a response-shape change; all would exceed the list-read performance scope and change the contract.
- Asserting latency thresholds in CI; timing is environment-dependent.
- Treating the PR #5 head as if it were merged before the handoff.
- Hiding a measured latency regression; when the one-row filter regressed, it was fixed with a fast path rather than omitted from the evidence.

## 3. Verification commands and observed output

All commands were run from the repository root unless stated otherwise, on JDK 21.0.7 with the H2 test profile.

### Merged-main baseline performance measurement

At detached worktree commit `4ba3387`, on merged `main` `224efa3`:

```sh
cd backend
./mvnw -B -Dtest=ApplicationListBenchmarkTest -Dofferpilot.performance.enabled=true test
```

Observed baseline (full list / `INTERVIEW_1` filter):

```text
rows=10    all          sql=31    median=52.118 ms  p95=62.886 ms
rows=10    INTERVIEW_1  sql=4     median=10.134 ms  p95=11.724 ms
rows=100   all          sql=301   median=135.291 ms p95=175.706 ms
rows=100   INTERVIEW_1  sql=43    median=25.191 ms  p95=37.919 ms
rows=1000  all          sql=3001  median=335.247 ms p95=916.173 ms
rows=1000  INTERVIEW_1  sql=430   median=49.391 ms  p95=61.896 ms
```

The full-list counts confirm `1 + 3N`. Evidence: `ai4se/evidence/performance/baseline.txt`.

### Targeted tests before the final fast path

```sh
cd backend
./mvnw -B -Dtest=ApplicationListQueryCountTest,ApplicationListResponseEquivalenceTest,ApplicationControllerTest test
```

Observed after adding the single-row test and fast path:

```text
Tests run: 14, Failures: 0, Errors: 0, Skipped: 0
BUILD SUCCESS
```

### Final optimized performance measurement

Same command and workload as the baseline, on merged `main` `224efa3`:

```text
rows=10    all          sql=4  median=13.156 ms  p95=15.369 ms
rows=10    INTERVIEW_1  sql=4  median=8.454 ms   p95=9.932 ms
rows=100   all          sql=4  median=16.510 ms  p95=19.958 ms
rows=100   INTERVIEW_1  sql=4  median=10.091 ms  p95=11.875 ms
rows=1000  all          sql=4  median=44.083 ms  p95=52.405 ms
rows=1000  INTERVIEW_1  sql=4  median=14.403 ms  p95=20.193 ms
```

The 1,000-row full list moved from 3,001 to 4 statements (99.9% fewer) and from a 916.173 ms P95 to 52.405 ms. Every measured case improved; the single-row filter is 8.454 ms instead of 10.134 ms. Evidence: `ai4se/evidence/performance/optimized.txt`.

### Full backend suite after rebase

```sh
./backend/mvnw -f backend/pom.xml test
```

Observed:

```text
Tests run: 120, Failures: 0, Errors: 0, Skipped: 1
BUILD SUCCESS
```

The skipped test remains the opt-in benchmark. The suite includes Member A's application tests, Member B's JMS/AI/job-pool tests, Member C's E2E tests, and the D equivalence/query-count tests. Evidence: `ai4se/evidence/performance/full-suite.txt`.

### Frontend production build

```sh
npm --prefix frontend ci --ignore-scripts
npm --prefix frontend run build
```

Observed: `tsc --noEmit && vite build` exited 0 and finished in 1m 18s, with only the existing large-chunk warning. The first PR #7 build attempt stalled in Vite and was terminated; the rerun passed. Evidence: `ai4se/evidence/performance/frontend-build.txt`.

### Hygiene scan

```sh
git diff --cached --name-only | grep -vE '(^|/)\.env\.example$' | grep -E '(^|/)\.env($|\.)|target/|node_modules/|dist/|\.mv\.db$'
```

No matching files were found. The committed paths are limited to the D-owned `applicationlist` sources/tests, `docs/performance`, `ai4se/evidence/performance`, `ai4se/03-impl-performance.md`, and the authorized `ApplicationService` handoff lines. `target/`, `node_modules/`, and `dist/` are excluded.

## 4. Related commits

| Commit | Purpose |
| --- | --- |
| `10bcba9` | Merge PR #5 (`feat/core-api`), establishing the list endpoint on `main` |
| `164ec6e` | Merge PR #4 (Member B) |
| `224efa3` | Merge PR #7 (Member C), the latest `main` used for the final rebase |
| `4ba3387` | D test harness: deterministic fixture, equivalence test, opt-in benchmark |
| `7c664f5` | D baseline documentation and evidence |
| `7960056` | D optimization: batch latest-report/count queries and query-count regression test |
| `250de66` | D single-row fast path and equivalence regression test |
| final docs commit | Refreshes the evidence after the PR #7 rebase and adds this log |

The final documentation/evidence commit is intentionally separate from the production optimization commits.

## 5. Handoff status

- PR #5 is merged; A's list read path and later fixes are on `main`.
- `feat/performance` is rebased onto `224efa3`; the diff against `main` contains only D-owned paths plus the authorized `ApplicationService.list(...)` handoff lines.
- Full backend suite is green (120 tests, 1 opt-in skip); frontend build is green; hygiene scan is clean.
- The independent PR is open at https://github.com/TTAWDTT/offerpilot/pull/8 with the comparison table in `docs/performance/results.md`.
- No timing threshold is enforced in normal CI.
