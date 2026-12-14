# AI4SE log - Stage 1: Requirements and scope

## Stage summary

- **Stage goal:** Lock a feasible, high-value web application topic for CST3492 Assignment B (Team T04), reconcile requirements against the real local build environment, and produce testable acceptance criteria before writing architecture or application code.
- **Steps delegated to AI:**
  1. Fetch and summarize official CST3492 Assignment B requirements, grading weights, and Team T04 presentation schedule from Canvas.
  2. Brainstorm candidate web application topics across multiple product styles and evaluate each against course grading criteria and the remaining 23-hour window.
  3. Inspect local build host capabilities (JDK, Node, Maven, PostgreSQL, Docker, registry reachability) so technical requirements stay verifiable.
  4. Draft the requirements specification (`docs/01-requirements.md`), run edge and prohibition spec probes, and initialize the Git repository.
- **Team outputs:**
  - `.gitignore` (excludes build artifacts, dependencies, local DB files, and secrets)
  - `README.md` (project overview and staged build roadmap)
  - `docs/01-requirements.md` (functional requirements `FR-01` to `FR-07`, non-functional requirements `NFR-01` to `NFR-05`, engineering highlights matrix, explicit exclusions, and 20 spec probes)
  - `ai4se/01-requirements.md` (this decision log)
- **Verification checks performed:**
  1. Verified official assignment rules and Team T04 schedule directly from downloaded PDFs (`AY202627S1-CST3492-Assignment-B.pdf` and `AY202627S1-CST3492-Assignment-B-PresentationSchedule.pdf`).
  2. Verified local host toolchain directly by executing `java -version`, `node -v`, `which` checks, and `curl -Is` probes against Maven Central and npm registry.
  3. Verified zero hardcoded secrets, private emails, or credentials exist in staged files, and verified repository-local Git identity avoids leaking personal work email.
  4. Verified every requirement has a classified data shape and falsifiable acceptance criteria via `spec-probes`.
- **Stage 1 Git commit:** Recorded in `git log` for Stage 1 (exported to `ai4se/commits/` in Stage 6).

## Key AI exchanges and team decisions

All personal identifiers and credentials have been omitted.

### Exchange 1: Reading official assignment constraints

- **Prompt summary:** Inspect Canvas Java course assignments, download Assignment B specification documents, and summarize all requirements and deadlines.
- **AI output summary:** Located course `CST3492` (`Java Enterprise Application Development`), downloaded the assignment brief and presentation schedule, and identified Team T04 in Group A (submission due `2026-12-15 23:00`, presentation `2026-12-16 13:30 to 16:15`). Summarized the 3-tier Jakarta EE requirement, minimum 3 engineering highlights, 15% project-wide AI4SE evidence rule, English PDF report and slides format, and 100 MB ZIP limit.
- **Team decision:** **Accepted.** Used the official rubric weights (40% functionality and architecture, 15% engineering highlights, 15% AI4SE, 10% presentation) as the hard scoring baseline for every subsequent decision.

### Exchange 2: First topic brainstorm (enterprise workflow tools)

- **Prompt summary:** Propose creative project ideas that fit the course requirements.
- **AI output summary:** Proposed four tools: ClauseRadar (contract checker), SplitLedger (bill splitting), ShiftMesh (shift swapping), and PeerBench (lab peer review).
- **Team decision:** **Rejected.** The team judged these proposals too technical, narrow, and monotonous, resembling ordinary form-submission utilities rather than an engaging web product.

### Exchange 3: Second topic brainstorm (interactive simulations)

- **Prompt summary:** Propose more creative, less monotonous concepts.
- **AI output summary:** Proposed five playful sandbox ideas: AI Debate Courtroom, AI Startup Simulator, Digital Twin Social Lab, Multiplayer Branching TRPG, and Cashless Multi-Party Barter Engine.
- **Team decision:** **Rejected.** After clarifying the project goal and criteria for a strong topic, the team decided to build a web application that solves a genuine real-world problem rather than a toy or game.

### Exchange 4: Real-world web application brainstorm and low-friction refinement

- **Prompt summary:** Recommend web applications solving real needs; after highlighting option 2 (Job and Graduate Application Command Center), explore whether universal, silent, zero-daily-logging ideas exist, including evaluating automatic browser history analysis.
- **AI output summary:**
  1. Proposed real-world hubs including Family Health Tracker, Job and Graduate Application Command Center, Service Monitor, and Group Travel Planner.
  2. Evaluated automatic browser history analysis and warned that standard web pages cannot silently read local browser history due to browser security sandboxing, requiring manual file export or an extension.
  3. Explored passive and autonomous alternatives (desktop folder watcher, email autopilot, price-protection monitor, calendar watcher, music-from-code gallery, Turing undercover lobby).
- **Team decision:**
  - **Rejected** browser history analysis because requiring manual file export instead of silent reading broke the core UX premise.
  - **Rejected** daily-logging apps (decision logs, manual time trackers) and housekeeping monitors (folder cleaners, RSS filters, price alerts) because daily data entry is an unnatural burden and housekeeping utilities felt dull.
  - **Accepted and revised** the Job and Graduate Application Command Center (**OfferPilot**): kept its strong student relevance and multi-stage workflow, and revised the design to cut manual entry by adding asynchronous PDF or text resume parsing (`FR-02`) and automatic stage-triggered interview prep generation (`FR-04`).

### Exchange 5: Execution workflow and environment grounding

- **Prompt summary:** Execute the project strictly one stage at a time, pausing after every stage for team review, aligned to Assignment B requirements.
- **AI output summary:** Checked the real build host before freezing technical requirements. Found OpenJDK 21, Node 24, Git, and live reachability to Maven Central and npm, while global `mvn`, `psql`, and `docker` were absent on the machine. Proposed a dual-profile architecture: Maven Wrapper (`./mvnw`), local persistent H2 in PostgreSQL compatibility mode, and embedded ActiveMQ Artemis Jakarta JMS 3.1 for guaranteed local verification, alongside Docker Compose and PostgreSQL 16 configs for containerized deployment.
- **Team decision:** **Accepted as Stage 1 baseline (pending Stage 1 review).** Selecting five locally verifiable engineering highlights (JMS, SE4AI, testing, OpenAPI, Actuator observability) plus CI/CD and Docker artifacts guarantees the minimum three-highlight requirement is proven directly on the build host with honest disclosure of the local Docker gap.

## Stage 1 evidence and check log

- Official brief checked: `../AY202627S1-CST3492-Assignment-B.pdf`
- Official schedule checked: `../AY202627S1-CST3492-Assignment-B-PresentationSchedule.pdf`
- Requirements and spec probes: `docs/01-requirements.md`
- Environment grounding output: `ai4se/evidence/stage1-env-check.txt`
