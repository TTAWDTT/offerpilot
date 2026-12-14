# OfferPilot JMS event contract

This document defines the authoritative Jakarta JMS 3.1 queue names, payload schemas, retry policy, and job lifecycle rules shared between Member A (producers) and Member B (consumers).

## Broker profiles

- Local profile (`default`) runs an embedded Apache ActiveMQ Artemis Jakarta JMS 3.1 server inside Spring Boot (`spring.artemis.mode=embedded`).
- Container profile (`docker`) connects to an external Apache ActiveMQ Artemis broker over TCP (`spring.artemis.mode=native`).

## Queue catalog

All queue names are exported as Java constants in `edu.tongji.offerpilot.shared.JmsQueues`.

| Constant | Destination name | Producer owner | Consumer owner | Purpose |
| --- | --- | --- | --- | --- |
| `RESUME_PARSE` | `offerpilot.resume.parse` | Member B (`ResumeController`) | Member B (`ResumeParseConsumer`) | Split pasted or PDF-extracted resume text into experience cards |
| `JD_MATCH` | `offerpilot.jd.match` | Member A (`ApplicationService`) and Member B (`AiArtifactController`) | Member B (`JdMatchConsumer`) | Score JD skill overlap, select top cards, and build tailored Markdown resume |
| `INTERVIEW_PREP` | `offerpilot.interview.prep` | Member A (`ApplicationService`) | Member B (`InterviewPrepConsumer`) | Generate 5 to 8 project-grounded and JD-grounded interview questions |
| `JOB_FEED_SYNC` | `offerpilot.job.sync` | Member B (`JobPoolController`) | Member B (`JobFeedSyncConsumer`) | Ingest curated China campus jobs plus live V2EX and RubyChina feeds with closed-post filtering |
| `DEAD_LETTER` | `DLQ` | ActiveMQ Artemis redelivery policy | Monitored via Actuator and tests | Capture exhausted messages after max redelivery attempts |

## Message payload schemas

Messages travel as UTF-8 JSON text messages serialized by Jackson (`ObjectMapper`).

### `offerpilot.resume.parse`

```json
{
	"jobId": "550e8400-e29b-41d4-a716-446655440000",
	"workspaceId": "default",
	"rawText": "Extracted or pasted resume content",
	"sourceLabel": "resume.pdf"
}
```

### `offerpilot.jd.match`

```json
{
	"jobId": "550e8400-e29b-41d4-a716-446655440001",
	"workspaceId": "default",
	"applicationId": 42,
	"topN": 3
}
```

### `offerpilot.interview.prep`

```json
{
	"jobId": "550e8400-e29b-41d4-a716-446655440002",
	"workspaceId": "default",
	"applicationId": 42,
	"triggerStage": "INTERVIEW_1"
}
```

### `offerpilot.job.sync`

```json
{
	"jobId": "550e8400-e29b-41d4-a716-446655440003",
	"workspaceId": "default",
	"includeLiveFeeds": true
}
```

## Job lifecycle and idempotency

Every enqueued message owns a row in `async_jobs` created before `JmsTemplate.convertAndSend(...)` runs.

1. Producer inserts `async_jobs` with `status = QUEUED` and `attempt_count = 0`, then publishes the JSON message after transaction commit or inside a single coordinated boundary so the consumer never observes a missing row.
2. Consumer loads `async_jobs` by `jobId`. If `status == COMPLETED`, the consumer treats the redelivery as an idempotent no-op and acknowledges it.
3. Consumer increments `attempt_count`, sets `status = PROCESSING`, executes work, persists outputs, sets `status = COMPLETED` with `ai_mode` and optional `created_count`, and increments Micrometer success counters.
4. On unhandled failure, the consumer records a sanitized `error_summary` (no stack traces with secrets), increments `attempt_count`, sets `status = FAILED` when the attempt reaches `maxDeliveryAttempts` (`3`), and rethrows so Artemis redelivers up to 3 attempts total before routing the exhausted message to `DLQ`.

## Dead-letter queue configuration

Artemis address settings configure `dead-letter-address = DLQ`, `max-delivery-attempts = 3`, and `redelivery-delay = 250` milliseconds in local tests so DLQ routing is deterministically verified in integration tests without slow waits.
