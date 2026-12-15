# OfferPilot · Member D · Application list performance

Own the performance of `GET /api/applications`, including its optional stage filter. Keep the existing response, ordering and workspace isolation. Member A owns application behavior, Member B owns JMS and infrastructure, and Member C owns the UI, end-to-end acceptance and final report.

## Where to start

Read the five contracts listed in `AGENTS.md`. Check the current base before editing. On 15 December, `main` at `7471953` lacked the endpoint. [PR #5](https://github.com/TTAWDTT/offerpilot/pull/5) at `4675254` contained it.

1. While #5 is open, inspect the [list method](https://github.com/TTAWDTT/offerpilot/blob/46752542a4f1f7d16604f58ccc3c6da95e902864/backend/src/main/java/edu/tongji/offerpilot/application/ApplicationService.java#L43-L49), [summary queries](https://github.com/TTAWDTT/offerpilot/blob/46752542a4f1f7d16604f58ccc3c6da95e902864/backend/src/main/java/edu/tongji/offerpilot/application/ApplicationMapper.java#L43-L61) and [existing behavior test](https://github.com/TTAWDTT/offerpilot/blob/46752542a4f1f7d16604f58ccc3c6da95e902864/backend/src/test/java/edu/tongji/offerpilot/application/ApplicationControllerTest.java#L211-L245). Prepare a synthetic workload and measurement plan. A local run against the PR head is provisional.
2. Once the team has assigned the paths below, use `feat/performance` from `main`. Develop the test fixture and query counter independently. Once #5 lands, sync with the updated `main` and measure the merged baseline before changing the read path.
3. After A hands off list reads, add the optimization and rerun the same workload. Keep the baseline test and the optimization in separate commits so others can reproduce the comparison.

## Scope

- Own the new `edu/tongji/offerpilot/applicationlist/` package under both `backend/src/main/java/` and `backend/src/test/java/`, plus `docs/performance/`, `ai4se/evidence/performance/` and `ai4se/03-impl-performance.md`.
- The only authorized edit to A's existing code is `ApplicationService.list(...)` and the imports, field and constructor wiring it needs. Coordinate that handoff with A. Keep the existing single-record mapper for writes and details.
- Leave stage transitions, funnel metrics, shared repositories, schemas, dependency manifests, CI, Docker and the frontend with their current owners. A handles the #5 review findings. Keep C's end-to-end tests separate.

## Measurement and acceptance

The current code suggests one list query plus three repository calls per application. Treat `1 + 3N` as a hypothesis. Count actual SQL statements per request before claiming an improvement.

- Use JDK 21, the existing Maven wrapper, Spring Boot, MockMvc and the in-memory H2 test profile. Populate synthetic records outside the measured request so background jobs do not distort the results.
- Compare 10, 100 and 1,000 applications with the same data and environment. Include records with zero, one and multiple reports, prep packs and notes. Measure both the full list and a filtered stage. Record returned row counts, SQL counts, warm-up and sample counts, median and P95 latency. Label MockMvc timings as local request timings.
- Verify the actual endpoint before and after. Preserve every response field, workspace scope, stage filtering, and order by `updatedAt DESC, id DESC`. Resolve the latest report by `generatedAt DESC, id DESC`. Keep missing scores and AI modes null. Check that two prep packs and three notes produce counts of two and three.
- Aim for a bounded number of database queries as the list grows. Five or fewer at the sample sizes is a proposed engineering target. Correctness takes priority. Report actual values, including regressions. Keep timing thresholds out of CI.
- Run the existing list test and your new regression tests, then the complete checks in section 7 of `AGENTS.md`. Record any failures observed on the unmodified baseline separately.

## What to hand back

Submit a focused PR with the workload, regression tests and read-path changes. Include the before/after commit IDs, exact commands, anonymized measurements and one English comparison table for C. Record AI suggestions, decisions and verification in your own AI4SE log. If the endpoint has not landed by the handoff deadline, deliver the reproducible baseline on the identified PR revision and mark the optimization as pending.
