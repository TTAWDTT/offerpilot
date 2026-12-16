# Application list performance results

## Handoff summary for Member C

`GET /api/applications` now uses a fixed four SQL statements for both the full list and the optional `stage` filter, regardless of the number of applications. The response schema, workspace scope, ordering (`updatedAt DESC, id DESC`), stage filtering, latest-report rule (`generatedAt DESC, id DESC`), and all summary fields are unchanged.

### English comparison table

Measurements were refreshed after PR #5 (`10bcba9`), Member B's PR #4 (`164ec6e`), and Member C's PR #7 (`224efa3`) were merged into `main`; the branch was rebased and the same fixture and method were used before and after.

| Applications | Filter | Returned rows | SQL statements before → after | Median ms before → after | P95 ms before → after |
|---:|---|---:|---:|---:|---:|
| 10 | all | 10 | 31 → 4 (-87.1%) | 52.118 → 13.156 (-74.8%) | 62.886 → 15.369 (-75.6%) |
| 10 | `INTERVIEW_1` | 1 | 4 → 4 (0.0%) | 10.134 → 8.454 (-16.6%) | 11.724 → 9.932 (-15.3%) |
| 100 | all | 100 | 301 → 4 (-98.7%) | 135.291 → 16.510 (-87.8%) | 175.706 → 19.958 (-88.6%) |
| 100 | `INTERVIEW_1` | 14 | 43 → 4 (-90.7%) | 25.191 → 10.091 (-59.9%) | 37.919 → 11.875 (-68.7%) |
| 1,000 | all | 1,000 | 3,001 → 4 (-99.9%) | 335.247 → 44.083 (-86.9%) | 916.173 → 52.405 (-94.3%) |
| 1,000 | `INTERVIEW_1` | 143 | 430 → 4 (-99.1%) | 49.391 → 14.403 (-70.8%) | 61.896 → 20.193 (-67.4%) |

All tested cases improved. The one-row filtered case already started at four statements and now keeps the existing single-record mapper as a fast path; the batch path is used for two or more rows. No local timing regression remains in the measured set.

## Revisions and artifacts

- Baseline main revision: `224efa3` (PR #5 merge `10bcba9`; PR #4 merge `164ec6e`; PR #7 merge `224efa3`).
- Test harness commit: `4ba3387` (`test(performance): add application list workload and SQL counter`).
- Baseline evidence commit: `7c664f5` (`docs(performance): record application list baseline`).
- Batch optimization commit: `7960056` (`perf(applicationlist): batch-load application list summaries`).
- Single-row fast-path commit: `250de66` (`perf(applicationlist): keep single-row reads on single-record mapper`).
- Branch: `feat/performance`, rebased onto `main` at `224efa3`; PR #5 and the list-read handoff are complete.
- Evidence: `ai4se/evidence/performance/baseline.txt`, `optimized.txt`, `full-suite.txt`, `frontend-build.txt`.

Earlier measurements on PR #5 head `4675254` and `main` `164ec6e` produced identical SQL counts (31/301/3,001 for the full list); the final evidence uses the current merged-main baseline above.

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
2. For one row, the existing single-record mapper; for two or more rows:
   - one batch query for the latest report per application (`not exists` predicate handles timestamp ties);
   - one grouped prep-pack count query for all application ids;
   - one grouped note count query for all application ids.

Total: four statements for any non-empty result set. These queries are in `edu.tongji.offerpilot.applicationlist`; the only edit in Member A's package is the authorized `ApplicationService.list(...)` handoff plus its import, field, and constructor wiring. The single-record `ApplicationMapper` remains unchanged for create, update-stage, and detail responses, and Member A's later initial-history fix was preserved during the rebase.

## Correctness evidence

- `ApplicationListResponseEquivalenceTest` (4 tests) compares the full-list, filtered-list, and single-row-list JSON exactly against `ApplicationMapper.toSummary`, including:
  - 20 applications with zero to multiple reports, prep packs, and notes;
  - `updatedAt DESC, id DESC` ordering with tied timestamps;
  - latest report selection by `generatedAt DESC, id DESC`;
  - an application with two prep packs and three notes returning counts 2 and 3;
  - null `latestMatchScore` and `latestMatchAiMode` when no report exists.
- `ApplicationListQueryCountTest` asserts 100 applications and 14 filtered rows both stay at or below five SQL statements.
- Existing `ApplicationControllerTest` (9 tests) still passes, covering ordering, filtering, invalid stage, create, detail, stage transition, and notes.
- Full backend suite on merged `main` + D: `Tests run: 120, Failures: 0, Errors: 0, Skipped: 1`; the skipped test is the explicitly enabled benchmark.
- No schema, dependency, response DTO, mapper, or API contract change.

## Limitations and follow-up

- The workload tops out at 1,000 applications; adding pagination would be the next step if lists grow much beyond that.
- The 1,000-row full list remains dominated by JSON serialization and response size (44.083 ms median locally), not database access.
- Measurements are local H2/MockMvc timings and should be reproduced on the target environment before making production capacity claims.
- PR #5 is merged, the branch is rebased onto `main`, and the independent PR is open at https://github.com/TTAWDTT/offerpilot/pull/8.
