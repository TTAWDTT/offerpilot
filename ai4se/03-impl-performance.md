# Member D implementation log - application list performance

## Scope and status

This log records Member D's performance work for `GET /api/applications`, including the optional `stage` filter. PR #5 (`feat/core-api`) has since been merged at `10bcba9`, and `main` also contains Member B's PR #4 at `164ec6e`. The performance branch was rebased onto that `main`; the four D commits now sit directly on the merged baseline.

No independent PR has been opened yet. The branch is rebased and ready for the `feat/performance` PR; the only remaining work is pushing the branch and opening the PR. The only edit in Member A's package is the authorized `ApplicationService.list(...)` delegation plus its import, field, and constructor wiring; A's later initial-history fix was preserved during the rebase.

## 1. Goal and key prompts

Goal: measure the existing list path, keep its behavior and contract exactly, and reduce database work to a bounded number of statements as the list grows.

Prompts/instructions that shaped the work:

1. "Read `https://github.com/TTAWDTT/offerpilot`, put it in the final assignment folder, and complete Member D's tasks." (Member D owns `applicationlist/**`, `docs/performance/**`, `ai4se/evidence/performance/**`, and the limited list-read handoff.)
2. "Use `feat/performance`; read `AGENTS.md`, the five shared contracts, and `docs/performance/README.md`; prepare the fixture, SQL counter, and baseline before optimizing; wait for PR #5 and Member A's handoff before submitting the optimization as an independent PR; record AI4SE evidence."
3. "PR #5 is still open, so keep the baseline reproducible and do not claim a merged-PR result." (At the time.)
4. "Pull the latest `main` updates." PR #5 and Member B's PR #4 had been merged, so the branch was rebased onto `164ec6e`.
5. After the rebase: rerun the merged-main baseline, optimized benchmark, full backend suite, frontend build, and update the evidence.

The sequencing constraint was applied by keeping the harness, baseline evidence, optimization, and final documentation as separate commits. The original PR #5-head baseline produced the same SQL counts; the final evidence was refreshed on merged `main`.

## 2. Accepted, revised, and rejected decisions

### Accepted

- **Measured baseline before changing the read path.** The PR #5 list path was the baseline; `ApplicationMapper.toSummary` was used as the reference implementation for response equivalence.
- **Deterministic synthetic workload.** `ApplicationListFixture` seeds 10, 100, and 1,000 applications with reports in cycles of 0/1/2/3, prep packs 0/1/2, notes 0/1/2/3, paired `updatedAt` timestamps for the `id DESC` tie-break, and a `stage` filter that returns 1/14/143 rows.
- **Hibernate statistics for SQL counts.** `Statistics.prepareStatementCount` counts actual statements for one request; no query-count claim is based on code inspection alone.
- **Four bounded statements.** Keep the existing application query in Member A's service, then batch-load (1) latest reports, (2) prep-pack counts, and (3) note counts in the `applicationlist` package.
- **Latest-report tie handling.** Use a `not exists` predicate so `generatedAt DESC, id DESC` is preserved even when timestamps tie.
- **Grouped count queries.** Count prep packs and notes with `group by applicationId` instead of loading every child row.
- **Minimal handoff edit.** Only `ApplicationService.list(...)`, its import, field, and constructor parameter changed in Member A's file. The single-record mapper remains for create, stage update, and detail responses.
- **Regression coverage.** Keep the exact response JSON comparison against `ApplicationMapper`, and make the query-count regression test assert the five-statement ceiling for 100 full rows and 14 filtered rows.
- **Rebase onto merged `main`.** Replayed only the four D commits on `164ec6e`; PR #5 and Member B changes were retained and the full suite was rerun.

### Revised

- **Timing measurement must not be a CI gate.** The benchmark is opt-in through `@EnabledIfSystemProperty`; normal tests only use deterministic SQL-count and JSON-equivalence assertions.
- **Initial fixture cleanup used JPA entity removal and context clearing.** It was replaced with ordered JDBC deletes for the application tables, which is faster for 1,000-row fixtures and avoids relying on a transaction-bound `EntityManager` outside a transaction.
- **Avoid a single-query native window function.** A native SQL `row_number()` query could reduce statements further, but it would introduce database-specific SQL and a native result mapping. Four standard JPQL queries already meet the five-statement target with H2/PostgreSQL portability.
- **Do not load all report/note rows and reduce in Java.** That would reduce query count but move the memory cost to the application and make large workspaces worse; grouped counts and one latest-report query keep the database doing the filtering.
- **Keep optimization separate from baseline.** The harness (`683764c`), baseline evidence (`c696d84`), optimization (`f372d25`), and final documentation commit are separate so another contributor can reproduce the comparison.
- **Baseline evidence refreshed after the main merge.** The original PR #5-head run was retained in the commit history; the final tables use the merged-main baseline (`164ec6e` + harness `683764c`).
- **Frontend verification workaround.** `npm --prefix frontend ci` failed in the environment while running `@heroui/shared-utils` postinstall (`0xC0000409`). `npm ci --ignore-scripts` installed the same lockfile successfully, then `npm run build` passed after the main merge. No frontend source or `package.json` was changed by Member D.

### Rejected

- Editing `ApplicationMapper`, `ApplicationSummaryResponse`, schema, `pom.xml`, `application*.yml`, or other members' packages.
- Adding a cache, pagination, a new endpoint, or a response-shape change; all would exceed the list-read performance scope and change the contract.
- Asserting latency thresholds in CI; timing is environment-dependent.
- Treating the PR #5 head as if it were merged before the handoff, or opening a stacked PR before Member A's handoff.
- Hiding the two local timing regressions; both are recorded in `docs/performance/results.md`.

## 3. Verification commands and observed output

All commands were run from the repository root unless stated otherwise, on JDK 21.0.7 with the H2 test profile.

### Baseline backend suite before optimization

```sh
./backend/mvnw -f backend/pom.xml test
```

Before the query-count test and before the main merge:

```text
Tests run: 36, Failures: 0, Errors: 0, Skipped: 1
BUILD SUCCESS
```

The skipped test was `ApplicationListBenchmarkTest` (opt-in by design).

### Merged-main baseline performance measurement

At detached worktree commit `683764c`, on merged `main`:

```sh
cd backend
./mvnw -B -Dtest=ApplicationListBenchmarkTest -Dofferpilot.performance.enabled=true test
```

Observed baseline (full list / `INTERVIEW_1` filter):

```text
rows=10    all          sql=31    median=45.300 ms  p95=79.476 ms
rows=10    INTERVIEW_1  sql=4     median=7.900 ms   p95=9.714 ms
rows=100   all          sql=301   median=143.036 ms p95=181.841 ms
rows=100   INTERVIEW_1  sql=43    median=24.242 ms  p95=26.791 ms
rows=1000  all          sql=3001  median=172.378 ms p95=718.876 ms
rows=1000  INTERVIEW_1  sql=430   median=20.826 ms  p95=27.181 ms
```

The full-list counts confirm `1 + 3N`. Evidence: `ai4se/evidence/performance/baseline.txt`.

### Optimized targeted tests before the main merge

```sh
cd backend
./mvnw -B -Dtest=ApplicationListQueryCountTest,ApplicationListResponseEquivalenceTest,ApplicationControllerTest test
```

Observed:

```text
Tests run: 13, Failures: 0, Errors: 0, Skipped: 0
BUILD SUCCESS
```

After the rebase, these tests were included in the full-suite run below.

### Optimized performance measurement on merged main

Same command and workload as the baseline:

```text
rows=10    all          sql=4  median=20.112 ms  p95=27.060 ms
rows=10    INTERVIEW_1  sql=4  median=13.817 ms  p95=15.973 ms
rows=100   all          sql=4  median=23.829 ms  p95=28.627 ms
rows=100   INTERVIEW_1  sql=4  median=14.763 ms  p95=18.766 ms
rows=1000  all          sql=4  median=75.043 ms  p95=86.177 ms
rows=1000  INTERVIEW_1  sql=4  median=20.969 ms  p95=28.065 ms
```

The 1,000-row full list moved from 3,001 to 4 statements (99.9% fewer) and from a 718.876 ms P95 to 86.177 ms. Two local timing regressions are reported honestly: the one-row filtered case (four statements both before and after) and the 1,000-row filtered case (430 → 4 statements, with a within-jitter +0.7% median/+3.3% P95). Evidence: `ai4se/evidence/performance/optimized.txt`.

### Full backend suite after rebase

```sh
./backend/mvnw -f backend/pom.xml test
```

Observed:

```text
Tests run: 95, Failures: 0, Errors: 0, Skipped: 1
BUILD SUCCESS
```

The skipped test remains the opt-in benchmark. The suite includes Member A's application tests, Member B's JMS/AI/job-pool tests, and the D equivalence/query-count tests. Evidence: `ai4se/evidence/performance/full-suite.txt`.

### Frontend production build after main merge

```sh
npm --prefix frontend ci --ignore-scripts
npm --prefix frontend run build
```

Observed: installation completed with 447 packages and no vulnerabilities; the build reported `4104 modules transformed` and `built in 25.94s`, with only the existing large-chunk warning. The first `npm ci` attempt failed in the third-party `@heroui/shared-utils` postinstall with `0xC0000409`; the lockfile-only install with scripts disabled was used to complete verification. Evidence: `ai4se/evidence/performance/frontend-build.txt`.

### Hygiene scan

```sh
git diff --cached --name-only | grep -vE '(^|/)\.env\.example$' | grep -E '(^|/)\.env($|\.)|target/|node_modules/|dist/|\.mv\.db$'
```

No matching files were found. The committed paths are limited to the D-owned `applicationlist` sources/tests, `docs/performance`, `ai4se/evidence/performance`, `ai4se/03-impl-performance.md`, and the authorized `ApplicationService` handoff lines. `target/`, `node_modules/`, and `dist/` are excluded.

## 4. Related commits

| Commit | Purpose |
| --- | --- |
| `10bcba9` | Merge PR #5 (`feat/core-api`), establishing the list endpoint on `main` |
| `164ec6e` | Merge PR #4 (Member B), the latest `main` revision used for the final rebase |
| `683764c` | D test harness: deterministic fixture, equivalence test, opt-in benchmark |
| `c696d84` | D baseline documentation and evidence from the original PR #5 measurement |
| `f372d25` | D optimization: batch latest-report/count queries and query-count regression test |
| final docs commit | Refreshes the evidence after the main rebase and adds this log |

The final documentation/evidence commit is intentionally separate from the production optimization commit.

## 5. Handoff status

- PR #5 is merged (`10bcba9`); Member A's list read path and later fixes are on `main`.
- `feat/performance` is rebased onto `164ec6e`; the diff against `main` contains only D-owned paths plus the authorized `ApplicationService.list(...)` handoff lines.
- Full backend suite is green (95 tests, 1 opt-in skip); frontend build is green; hygiene scan is clean.
- Remaining step: push `feat/performance` and open the independent PR with the comparison table in `docs/performance/results.md`.
- No timing threshold is enforced in normal CI.
