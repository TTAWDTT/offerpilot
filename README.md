# OfferPilot

OfferPilot is a multi-tiered Java web application for CST3492 Assignment B (AY 2026-2027 Semester 1, Team T04). It helps university students manage job and graduate program applications without maintaining dozens of manual resume files.

## What OfferPilot does

1. Stores projects, internships, courses, and skills as reusable experience cards.
2. Parses uploaded PDF or pasted resume text asynchronously over Jakarta JMS to create experience card drafts.
3. Matches a target job description or graduate program description against the experience library, calculates a skill gap report, and assembles a tailored Markdown resume.
4. Tracks applications across a Kanban pipeline and automatically generates interview preparation questions over JMS when an application moves into assessment or interview stages.
5. Tracks interview retrospectives, stage conversion funnels, and weak-topic analytics.

## Repository layout

- `docs/` holds stage specifications, architecture designs, and report source material.
- `ai4se/` holds per-stage AI interaction and decision logs, verification evidence, and exported commit diffs for submission.
- `backend/` will hold the Spring Boot 3, Jakarta EE, JPA, embedded ActiveMQ Artemis JMS, OpenAPI, and Actuator service (added in Stage 3).
- `frontend/` will hold the React and Vite web client (added in Stage 3).
- `docker/` will hold production Docker Compose, PostgreSQL, ActiveMQ Artemis, Prometheus, and Grafana configurations (added in Stage 5).

## Build stages

1. Stage 1: Requirements, acceptance criteria, and spec probes (`docs/01-requirements.md`, `ai4se/01-requirements.md`).
2. Stage 2: Architecture, relational schema, REST contract, and JMS event design (`docs/02-architecture.md`, `ai4se/02-design.md`).
3. Stage 3: Backend, JMS async pipelines, SE4AI engine, and React frontend (`ai4se/03-implementation.md`).
4. Stage 4: Automated tests, CI pipeline, and code review (`ai4se/04-testing-review.md`).
5. Stage 5: Containerization, observability setup, and smoke verification (`ai4se/05-delivery.md`).
6. Stage 6: English report PDF, English presentation slides PDF, commit diff export, and final Canvas ZIP packaging.
