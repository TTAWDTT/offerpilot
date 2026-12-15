# Application list performance results

## Handoff summary for Member C

`GET /api/applications` now uses a fixed four SQL statements for both the full list and the optional `stage` filter, regardless of the number of applications. The response schema, workspace scope, ordering (`updatedAt DESC, id DESC`), stage filtering, latest-report rule (`generatedAt DESC, id DESC`), and all summary fields are unchanged.

### English comparison table

Measurements below were refreshed after PR #5 (`10bcba9`) and Member B's PR #4 (`164ec6e`) were merged into `main`; the branch was rebased and the same fixture and method were used before and after.

| Applications | Filter | Returned rows | SQL statements before → after | Median ms before → after | P95 ms before → after |
|---:|---|---:|---:|---:|---:|
| 10 | all | 10 | 31 → 4 (-87.1%) | 45.300 → 20.112 (-55.6%) | 79.476 → 27.060 (-66.0%) |
| 10 | `INTERVIEW_1` | 1 | 4 → 4 (0.0%) | 7.900 → 13.817 (+74.9%) | 9.714 → 15.973 (+64.4%) |
| 100 | all | 100 | 301 → 4 (-98.7%) | 143.036 → 23.829 (-83.3%) | 181.841 → 28.627 (-84.3%) |
| 100 | `INTERVIEW_1` | 14 | 43 → 4 (-90.7%) | 24.242 → 14.763 (-39.1%) | 26.791 → 18.766 (-30.0%) |
| 1,000 | all | 1,000 | 3,001 → 4 (-99.9%) | 172.378 → 75.043 (-56.5%) | 718.876 → 86.177 (-88.0%) |
| 1,000 | `INTERVIEW_1` | 143 | 430 → 4 (-99.1%) | 20.826 → 20.969 (+0.7%) | 27.181 → 28.065 (+3.3%) |

Two local timing regressions are reported as observed:

- **One-row filtered case:** SQL stays at four, while median latency rises by 5.917 ms and P95 by 6.259 ms. This case already had the minimum four statements in the baseline, so the batch path cannot reduce SQL further; the fixed batch-query overhead dominates a single row.
- **1,000-row filtered case:** SQL falls from 430 to 4, but median rises by 0.143 ms and P95 by 0.884 ms, which is within the local single-run jitter observed for this case. The SQL and scalability result is unambiguous; the timing delta is not.

All regressions are recorded rather than hidden. Correctness and the bounded statement count take priority over a local latency threshold.

## Revisions and artifacts

- Baseline main revision: `164ec6e` (PR #5 merge `10bcba9`; Member B PR #4 merge `164ec6e`).
- Test harness commit: `683764c` (`test(performance): add application list workload and SQL counter`).
- Baseline evidence commit: `c696d84` (`docs(performance): record application list baseline`); it recorded the original PR #5-head measurement and was refreshed in the final documentation commit.
- Optimization commit: `f372d25` (`perf(applicationlist): batch-load application list summaries`).
- Branch: `feat/performance`, rebased onto `main` at `164ec6e`; PR #5 and the list-read handoff are complete.
- Evidence: `ai4se/evidence/performance/baseline.txt`, `optimized.txt`, `full-suite.txt`, `frontend-build.txt`.

An earlier measurement on PR #5 head `4675254` produced identical SQL counts (31/301/3,001 for the full list); the final evidence uses the merged-main baseline above.

## Method

- Same deterministic fixture and environment for before and after: JDK 21.0.7, Spring Boot 3.3.5, H2 in-memory PostgreSQL mode (`test` profile), 2 warm-up requests, 10 measured samples per case.
- MockMvc local request timing, which includes JSON serialization and framework overhead but not network time.
- Hibernate `Statistics.prepareStatementCount` records SQL statements for one separate request per case. Statistics are enabled only for the benchmark test through `spring.jpa.properties.hibernate.generate_statistics=true`.
- The fixture contains reports per application in cycles of 0, 1, 2, 3; prep packs in cycles of 0, 1, 2; notes in cycles of 0, 1, 2, 3; and paired `updatedAt` timestamps to exercise the `id DESC` tie-break.
- P95 uses the nearest-rank method; with 10 samples it is the maximum of the sample set. These are local measurements and should not be extrapolated into production latency.

## Read path

Before:

1. One application query (`workspace_id`, optional `stage`, `updatedAt DESC, id DESC`).
2. For each application, one latest-match query, one prep-pack count, and one note count: `1 + 3N` statements.

After:

1. One application query, unchanged.
2. One batch query for the latest report per application (`not exists` predicate handles timestamp ties).
3. One grouped prep-pack count query for all application ids.
4. One grouped note count query for all application ids.

Total: four statements for any non-empty result set. These queries are in `edu.tongji.offerpilot.applicationlist`; the only edit in Member A's package is the authorized `ApplicationService.list(...)` handoff plus its import, field, and constructor wiring. The single-record `ApplicationMapper` remains unchanged for create, update-stage, and detail responses, and Member A's later initial-history fix was preserved during the rebase.

## Correctness evidence

- `ApplicationListResponseEquivalenceTest` (3 tests) compares the full-list and filtered-list JSON exactly against `ApplicationMapper.toSummary`, including:
  - 20 applications with zero to multiple reports, prep packs, and notes;
  - `updatedAt DESC, id DESC` ordering with tied timestamps;
  - latest report selection by `generatedAt DESC, id DESC`;
  - an application with two prep packs and three notes returning counts 2 and 3;
  - null `latestMatchScore` and `latestMatchAiMode` when no report exists.
- `ApplicationListQueryCountTest` asserts 100 applications and 14 filtered rows both stay at or below five SQL statements.
- Existing `ApplicationControllerTest` (9 tests) still passes, covering ordering, filtering, invalid stage, create, detail, stage transition, and notes.
- Full backend suite on merged `main` + D: `Tests run: 95, Failures: 0, Errors: 0, Skipped: 1`; the skipped test is the explicitly enabled benchmark.
- No schema, dependency, response DTO, mapper, or API contract change.

## Limitations and follow-up

- The workload tops out at 1,000 applications; adding pagination would be the next step if lists grow much beyond that.
- The 1,000-row full list remains dominated by JSON serialization and response size (75.043 ms median locally), not database access.
- Measurements are local H2/MockMvc timings and should be reproduced on the target environment before making production capacity claims.
- PR #5 is merged and the branch is rebased onto `main`; the remaining step is pushing `feat/performance` and opening the independent PR.
