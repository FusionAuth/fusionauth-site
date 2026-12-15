#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
WORK_DIR="$(mktemp -d)"
NODE_IMAGE=node:26
PLAYWRIGHT_IMAGE=mcr.microsoft.com/playwright:v1.62.0
API_KEY=this_really_should_be_a_long_random_alphanumeric_value_but_this_still_works
APP_CONTAINER=""
BROWSER_CONTAINER=""

# give each run its own Compose resources, and expose FusionAuth only inside the shared container network namespace
export COMPOSE_PROJECT_NAME="session-expiry-test-$(basename "$WORK_DIR" | tr '[:upper:].' '[:lower:]-')"
cat > "$WORK_DIR/docker-compose.override.yml" <<'YAML'
services:
  db:
    ports: !reset []
  fusionauth:
    ports: !reset []
YAML
compose() {
  (cd "$PROJECT_DIR" && docker compose -f docker-compose.yml -f "$WORK_DIR/docker-compose.override.yml" "$@")
}

cleanup() {
  echo "Cleaning up..."
  [ -n "$APP_CONTAINER" ] && docker rm -f "$APP_CONTAINER" >/dev/null 2>&1 || true
  [ -n "$BROWSER_CONTAINER" ] && docker rm -f "$BROWSER_CONTAINER" >/dev/null 2>&1 || true
  compose down -v >/dev/null 2>&1 || true
  rm -rf "$WORK_DIR"
}
trap cleanup EXIT

# the container copies the app out of a read-only mount, so nothing is written to the project
echo "Building and linting the app..."
docker run --rm -v "$PROJECT_DIR/app:/src:ro" "$NODE_IMAGE" sh -c "cp -R /src /app && cd /app && npm ci && npm run build && npm run lint"

echo "Starting FusionAuth..."
compose pull --quiet
compose up -d
FA_CONTAINER="$(compose ps -q fusionauth)"

BROWSER_CONTAINER="$(docker run -d --network "container:$FA_CONTAINER" \
  -v "$SCRIPT_DIR:/tests:ro" -w /tests -e NODE_PATH=/opt/test/lib/node_modules \
  "$PLAYWRIGHT_IMAGE" sleep infinity)"
docker exec "$BROWSER_CONTAINER" npm install -g --prefix /opt/test @playwright/test@1.62.0

echo "Waiting for FusionAuth and Kickstart..."
docker exec -e "API_KEY=$API_KEY" "$BROWSER_CONTAINER" timeout 480 bash -c \
  'until curl -sf http://localhost:9011/api/user/00000000-0000-0000-0000-111111111111 -H "Authorization: $API_KEY" > /dev/null 2>&1; do sleep 5; done'
echo "FusionAuth is ready."

echo "Checking the refresh token policy..."
APPLICATION="$(docker exec -e "API_KEY=$API_KEY" "$BROWSER_CONTAINER" bash -c \
  'curl -sf http://localhost:9011/api/application/e9fdb985-9173-4e01-9d73-ac2d60d1dc8e -H "Authorization: $API_KEY"')"
[[ "$APPLICATION" == *'"refreshTokenExpirationPolicy":"SlidingWindowWithMaximumLifetime"'* ]]

# a 30 second access token makes the SDK refresh 20 seconds after login, so the refresh failure test runs quickly
echo "Shortening the access token lifetime for the tests..."
docker exec -e "API_KEY=$API_KEY" "$BROWSER_CONTAINER" bash -c \
  'curl -sf -X PATCH http://localhost:9011/api/application/e9fdb985-9173-4e01-9d73-ac2d60d1dc8e -H "Authorization: $API_KEY" -H "Content-Type: application/json" -d "{\"application\": {\"jwtConfiguration\": {\"timeToLiveInSeconds\": 30}}}" > /dev/null'

APP_CONTAINER="$(docker run -d --network "container:$FA_CONTAINER" \
  -e VITE_IDLE_TIMEOUT_SECONDS=20 -e VITE_WARNING_SECONDS=10 \
  -v "$PROJECT_DIR/app:/src:ro" "$NODE_IMAGE" \
  sh -c "cp -R /src /app && cd /app && npm ci && npm run dev")"
if ! docker exec "$BROWSER_CONTAINER" timeout 180 bash -c \
  'until curl -sf http://localhost:3000 > /dev/null; do sleep 2; done'; then
  docker logs "$APP_CONTAINER"
  exit 1
fi

echo "Running the browser tests..."
if ! docker exec "$BROWSER_CONTAINER" /opt/test/bin/playwright test session-expiry.spec.js --output=/tmp/test-results; then
  docker logs "$APP_CONTAINER"
  exit 1
fi
echo "All session expiry checks passed."
