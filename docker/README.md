# OfferPilot container profile

The repository-root `docker/` directory packages the full application stack:

- `backend` (Spring Boot, `SPRING_PROFILES_ACTIVE=docker`, PostgreSQL 16 and external Artemis)
- `frontend` (React build served by nginx with `/api` and `/actuator` proxies)
- `postgres` (PostgreSQL 16)
- `artemis` (Apache ActiveMQ Artemis)
- `prometheus` (scrapes `/actuator/prometheus`)
- `grafana` (provisioned Prometheus datasource and OfferPilot overview dashboard)

## Start the stack

```sh
cp docker/.env.example docker/.env
# Replace the placeholder secrets in docker/.env
docker compose -f docker/docker-compose.yml --env-file docker/.env up --build
```

Endpoints after startup:

- Frontend: `http://localhost:${FRONTEND_PORT:-80}`
- Swagger UI through the frontend proxy: `http://localhost:${FRONTEND_PORT:-80}/swagger-ui.html`
- Backend health: `http://localhost:8080/actuator/health`
- Prometheus: `http://localhost:9090`
- Grafana: `http://localhost:3000`

Secrets are injected through environment variables and `docker/.env` is git-ignored.
Leave `OFFERPILOT_LLM_API_KEY` empty to use the deterministic fallback AI mode.

## Verification status

Docker is not installed on the original course build host, so the container
configuration is validated statically (YAML/JSON parsing, path checks, and secret
scans). Live `docker compose up` verification requires a Docker host.
