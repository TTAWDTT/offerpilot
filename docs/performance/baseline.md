# Application list performance baseline

## Scope and revision

- Endpoint: `GET /api/applications` with optional `stage` query parameter.
- Baseline main revision: `224efa3`, after PR #5 (`10bcba9`), Member B's PR #4 (`164ec6e`), and Member C's PR #7 (`224efa3`) were merged.
- D test harness commit: `4ba3387` (`test(performance): add application list workload and SQL counter`), rebased onto `main`.
- D branch: `feat/performance`, rebased onto `224efa3`; no longer stacked on an open PR.

The baseline path issues one application query and then, for every application, one latest-match query plus one prep-pack count and one note count. The measurement confirms the hypothesis of `1 + 3N` SQL statements per request:

```java
List<ApplicationRecord> applications = stage == null
        ? applicationRepository.findByWorkspaceIdOrderByUpdatedAtDescIdDesc(WORKSPACE)
        : applicationRepository.findByWorkspaceIdAndStageOrderByUpdatedAtDescIdDesc(WORKSPACE, stage);
return applications.stream().map(mapper::toSummary).toList();
```

An earlier run at PR #5 head `4675254` produced the same SQL counts (31/301/3,001 for the full list). The table below is the refreshed measurement at `4ba3387` on merged `main`, using the identical fixture and method.

## Workload and method

The deterministic fixture in `ApplicationListFixture` creates:

- 10, 100, and 1,000 applications across all seven stages;
- reports per application cycling through 0, 1, 2, 3;
- prep packs per application cycling through 0, 1, 2;
- notes per application cycling through 0, 1, 2, 3;
- paired `updatedAt` timestamps to exercise the `updatedAt DESC, id DESC` tie-break;
- one stage filter (`INTERVIEW_1`) returning 1, 14, and 143 rows for the three sizes.

Environment and method:

- JDK 21.0.7, Spring Boot 3.3.5, H2 in-memory PostgreSQL mode (`test` profile).
- MockMvc local request timing; it includes JSON serialization and framework overhead, not network time.
- Hibernate statistics enabled through `spring.jpa.properties.hibernate.generate_statistics=true` only for this test.
- 2 warm-up requests followed by 10 measured samples per case; one separate request records SQL statements after `statistics.clear()`.
- SQL statement count is Hibernate `prepareStatementCount` for a single request.
- Seed data is committed before the measured request and is not part of the timings.

Command (from `backend/`, run in a temporary worktree at `4ba3387` for the baseline):

```sh
./mvnw -B -Dtest=ApplicationListBenchmarkTest -Dofferpilot.performance.enabled=true test
```

The benchmark test is disabled by default through `@EnabledIfSystemProperty`, so timing is not a CI threshold.

## Baseline results

| Applications | Filter | Returned rows | SQL statements | Warm-ups | Samples | Median (ms) | P95 (ms) |
|---:|---|---:|---:|---:|---:|---:|---:|
| 10 | all | 10 | 31 | 2 | 10 | 52.118 | 62.886 |
| 10 | `INTERVIEW_1` | 1 | 4 | 2 | 10 | 10.134 | 11.724 |
| 100 | all | 100 | 301 | 2 | 10 | 135.291 | 175.706 |
| 100 | `INTERVIEW_1` | 14 | 43 | 2 | 10 | 25.191 | 37.919 |
| 1,000 | all | 1,000 | 3,001 | 2 | 10 | 335.247 | 916.173 |
| 1,000 | `INTERVIEW_1` | 143 | 430 | 2 | 10 | 49.391 | 61.896 |

## Observations

1. The full list query count is exactly `1 + 3N`: 31, 301, and 3,001 statements for 10, 100, and 1,000 applications.
2. A filtered list also uses `1 + 3M`, where `M` is the number of matching rows; the filter reduces work only because fewer applications are loaded, not because the query strategy is bounded.
3. The 1,000-row full list has a high P95 (916.173 ms) relative to its median (335.247 ms), consistent with many per-row round trips and GC/serialization variance in the local environment.
4. These are local MockMvc timings and must not be compared with network or production latency. The SQL counts are deterministic and are the primary regression signal.

The exact command output is recorded in `ai4se/evidence/performance/baseline.txt`.
