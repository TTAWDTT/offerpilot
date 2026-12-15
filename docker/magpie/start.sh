#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$root"
case "${1:-}" in
  personal)
    port=8080
    flags=(--offerpilot.companion-port=8089
      --offerpilot.radar.sync-script=../docker/radar/sync.py
      --offerpilot.radar.boards-script=../docker/radar/boards.py)
    ;;
  sample)
    port=8089
    flags=(--offerpilot.sample=true --offerpilot.companion-port=8080
      '--spring.datasource.url=jdbc:h2:file:./data/offerpilot-ai-sample;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1')
    ;;
  *) echo 'Usage: bash docker/magpie/start.sh personal|sample' >&2; exit 2 ;;
esac

if [[ ! -f backend/target/offerpilot-0.1.0-SNAPSHOT.jar || ! -f frontend/dist/index.html ]]; then
  echo 'Build the backend and frontend first. See docker/magpie/README.md.' >&2
  exit 1
fi

unset SPRING_DATASOURCE_URL SPRING_DATASOURCE_USERNAME SPRING_DATASOURCE_PASSWORD SPRING_PROFILES_ACTIVE
export OFFERPILOT_LLM_BASE_URL=http://127.0.0.1:3425/v1
export OFFERPILOT_LLM_MODEL=opencode-go/deepseek-v4.1-flash
# The loopback gateway accepts a placeholder, never an upstream provider key.
export OFFERPILOT_LLM_API_KEY="${MAGPIE_API_KEY:-magpie-skill}"
export OFFERPILOT_LLM_TIMEOUT_MS=115000
cd backend
exec java -jar target/offerpilot-0.1.0-SNAPSHOT.jar \
  --server.address=127.0.0.1 --server.port="$port" \
  "--spring.web.resources.static-locations=file:$root/frontend/dist/,classpath:/META-INF/resources/,classpath:/static/" \
  --logging.level.org.apache.activemq=WARN "${flags[@]}"
