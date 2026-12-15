# AI4SE log - Stage 3: Implementation (Member A - Core Backend)

- **Owner:** Member A (`feat/core-api`)
- **Owned paths:** `backend/src/main/java/edu/tongji/offerpilot/{profile,experience,application,analytics,demo}/**`, matching tests, and this log.
- **Branch base on `main`:** `7471953` (includes the V2 student profile and domestic job pool contract baseline).

## Stage summary

Incremental migration and implementation of Member A's backend modules on `feat/core-api`: `experience` (FR-01), `application` (FR-03 creation and FR-04), `analytics` (FR-05), and `demo` (FR-06), each with unit/MockMvc tests and its own commit.

## AI exchanges and team decisions

All personal identifiers and credentials are omitted.

### Exchange 1: Experience library implementation (FR-01)

- **Prompt summary:** Port and implement the experience card CRUD module under `edu.tongji.offerpilot.experience` against the locked OpenAPI and V2 SQL contracts, enforcing code-point length bounds, case-insensitive skill deduplication, deterministic ordering, and the owned-path-only rule.
- **AI proposal:** `ExperienceCardRequest`, `ExperienceCardResponse`, `ExperienceCardService`, and `ExperienceCardController` backed by the shared `ExperienceCardRepository` and `JsonCodec`. Validation counts Unicode code points, trims text fields, collapses internal whitespace in skill tags, deduplicates skills case-insensitively while preserving first-seen casing (`Java` and ` java ` become one `Java` tag), and filters skills case-insensitively. List ordering delegates to repository methods (`updatedAt DESC, id DESC`).
- **Revision:** The first test used a 120-emoji title and failed because H2 `VARCHAR(120)` counts UTF-16 code units (240) and rejected the insert. The test was revised to verify a 120 ASCII-character title is accepted and a 121-code-point emoji title is rejected by service validation with HTTP 400. The shared schema column cannot be changed on this branch.
- **Accepted:** Code-point validation, trim normalization, case-insensitive skill dedup/filter, 201/204/400/404 responses, and OpenAPI annotations. No changes to shared packages.
- **Verification (JDK 21):** `./backend/mvnw -f backend/pom.xml -Dtest=ExperienceCardControllerTest test` -> `Tests run: 7, Failures: 0, Errors: 0, Skipped: 0`.

## Related commit IDs

- Branch base on `main`: `7471953`
