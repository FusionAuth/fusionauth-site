#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
BACKEND_DIR="$PROJECT_DIR/fusionauth-backend"
WORK_DIR="$(mktemp -d)"
NODE_IMAGE=node:26
PLAYWRIGHT_IMAGE=mcr.microsoft.com/playwright:v1.62.0
APP_CONTAINER=""
BROWSER_CONTAINER=""

# Give each run its own Compose resources, and expose FusionAuth only inside
# the container network namespace that the app and browser containers share.
export COMPOSE_PROJECT_NAME="react-qs-test-$(basename "$WORK_DIR" | tr '[:upper:].' '[:lower:]-')"
cat > "$WORK_DIR/docker-compose.override.yml" <<'YAML'
services:
  db:
    container_name: !reset null
    ports: !reset []
  fusionauth:
    container_name: !reset null
    ports: !reset []
YAML
compose() {
  (cd "$BACKEND_DIR" && docker compose -f docker-compose.yml -f "$WORK_DIR/docker-compose.override.yml" "$@")
}

cleanup() {
  echo "Cleaning up..."
  [ -n "$APP_CONTAINER" ] && docker rm -f "$APP_CONTAINER" >/dev/null 2>&1 || true
  [ -n "$BROWSER_CONTAINER" ] && docker rm -f "$BROWSER_CONTAINER" >/dev/null 2>&1 || true
  compose down -v >/dev/null 2>&1 || true
  rm -rf "$WORK_DIR"
}
trap cleanup EXIT

echo "Validating docker compose config..."
compose config > /dev/null

# Each container copies its step out of a read-only mount, so nothing is written to the project.
for STEP_DIR in "$PROJECT_DIR"/react-frontend-steps/*/; do
  STEP_NAME=$(basename "$STEP_DIR")
  echo "Building $STEP_NAME..."
  docker run --rm -v "$STEP_DIR:/src:ro" "$NODE_IMAGE" sh -c "cp -R /src /app && cd /app && npm ci && npm run build"
done

echo "Starting FusionAuth..."
compose pull
compose up -d
FA_CONTAINER="$(compose ps -q fusionauth)"

BROWSER_CONTAINER="$(docker run -d --network "container:$FA_CONTAINER" \
  -v "$SCRIPT_DIR:/tests:ro" -w /tests -e NODE_PATH=/opt/quickstart-test/lib/node_modules \
  "$PLAYWRIGHT_IMAGE" sleep infinity)"
docker exec "$BROWSER_CONTAINER" npm install -g --prefix /opt/quickstart-test @playwright/test@1.62.0

echo "Waiting for FusionAuth to be ready..."
docker exec "$BROWSER_CONTAINER" timeout 480 bash -c \
  'until curl -sfL http://localhost:9011/admin/ 2>/dev/null | grep -q "<title>Login"; do sleep 5; done'
echo "FusionAuth is ready."

for STAGE in 1-customized 2-fusionauth-added 3-user-notes; do
  echo "Testing $STAGE..."
  APP_CONTAINER="$(docker run -d --network "container:$FA_CONTAINER" \
    -v "$PROJECT_DIR/react-frontend-steps/$STAGE:/src:ro" "$NODE_IMAGE" \
    sh -c "cp -R /src /app && cd /app && npm ci && npm run dev")"
  if ! docker exec "$BROWSER_CONTAINER" timeout 180 bash -c \
    'until curl -sf http://localhost:3000 > /dev/null; do sleep 2; done'; then
    docker logs "$APP_CONTAINER"
    exit 1
  fi
  if ! docker exec -e "QUICKSTART_STAGE=$STAGE" "$BROWSER_CONTAINER" \
    /opt/quickstart-test/bin/playwright test integration.spec.js --output=/tmp/test-results; then
    docker logs "$APP_CONTAINER"
    exit 1
  fi
  docker rm -f "$APP_CONTAINER" >/dev/null
  APP_CONTAINER=""
done
