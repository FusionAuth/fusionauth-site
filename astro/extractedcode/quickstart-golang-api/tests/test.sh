#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
WORK_DIR="$(mktemp -d)"
FA_DIR="$WORK_DIR/fusionauth"
GO_IMAGE=golang:1.26.11
APP_CONTAINER=""
BROWSER_CONTAINER=""

cleanup() {
  if [ -n "$APP_CONTAINER" ]; then
    docker logs "$APP_CONTAINER" || true
    docker rm -f "$APP_CONTAINER" >/dev/null || true
  fi
  if [ -n "$BROWSER_CONTAINER" ]; then
    docker rm -f "$BROWSER_CONTAINER" >/dev/null || true
  fi
  if [ -d "$FA_DIR" ]; then
    (cd "$FA_DIR" && docker compose down -v) || true
  fi
  # The containers write files as root, so delete them from a container first.
  docker run --rm -v "$WORK_DIR:/work" alpine find /work -mindepth 1 -delete || true
  rm -rf "$WORK_DIR"
}
trap cleanup EXIT

cp -R "$PROJECT_DIR/fusionauth" "$FA_DIR"
# Give each run its own Compose resources and expose the services only
# inside their shared container network namespace.
export COMPOSE_PROJECT_NAME="go-api-test-$(basename "$WORK_DIR" | tr '[:upper:].' '[:lower:]-')"
cat > "$FA_DIR/docker-compose.override.yml" <<'YAML'
services:
  db:
    container_name: !reset null
  fusionauth:
    container_name: !reset null
    ports: !reset []
YAML
(cd "$FA_DIR" && docker compose pull && docker compose up -d)
FA_CONTAINER="$(cd "$FA_DIR" && docker compose ps -q fusionauth)"

BROWSER_CONTAINER="$(docker run -d --network "container:$FA_CONTAINER" \
  -v "$SCRIPT_DIR:/tests:ro" -w /tests -e NODE_PATH=/opt/quickstart-test/lib/node_modules \
  mcr.microsoft.com/playwright:v1.63.0-noble sleep infinity)"
docker exec "$BROWSER_CONTAINER" npm install -g --prefix /opt/quickstart-test @playwright/test@1.63.0
# The admin login page only appears once Kickstart has finished.
if ! docker exec "$BROWSER_CONTAINER" timeout 600 bash -c \
  'until curl -fsSL http://localhost:9011/admin/ 2>/dev/null | grep -q "<title>Login"; do sleep 3; done'; then
  docker logs --tail 50 "$FA_CONTAINER"
  exit 1
fi

# Build the API the way the guide does, then copy in the guide's files.
APP_CONTAINER="$(docker run -d --network "container:$FA_CONTAINER" \
  -v "$PROJECT_DIR/complete-application:/src:ro" -w /work "$GO_IMAGE" sh -c \
  'mkdir api && cd api &&
   go mod init api &&
   go get github.com/golang-jwt/jwt/v5@v5.3.1 github.com/MicahParks/keyfunc/v3@v3.9.2 &&
   cp /src/security.go /src/main.go . &&
   go run .')"
if ! docker exec "$BROWSER_CONTAINER" timeout 300 bash -c \
  'until curl -sS -o /dev/null http://localhost:3000/ 2>/dev/null; do sleep 2; done'; then
  exit 1
fi

docker exec "$BROWSER_CONTAINER" /opt/quickstart-test/bin/playwright test integration.spec.js --output=/tmp/test-results
