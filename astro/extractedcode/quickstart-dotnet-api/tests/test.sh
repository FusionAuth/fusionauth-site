#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
WORK_DIR="$(mktemp -d)"
FA_DIR="$WORK_DIR/fusionauth"
API_DIR="$WORK_DIR/api"
DOTNET_IMAGE=mcr.microsoft.com/dotnet/sdk:11.0.100
API_CONTAINER=""
BROWSER_CONTAINER=""

cleanup() {
  if [ -n "$API_CONTAINER" ]; then
    docker rm -f "$API_CONTAINER" >/dev/null || true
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
# Give each run its own Compose resources and expose FusionAuth only
# inside its container network namespace.
export COMPOSE_PROJECT_NAME="dotnet-api-test-$(basename "$WORK_DIR" | tr '[:upper:].' '[:lower:]-')"
cat > "$FA_DIR/docker-compose.override.yml" <<'YAML'
services:
  db:
    container_name: !reset null
    ports: !reset []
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

# Build the API the way the guide does.
mkdir "$API_DIR"
docker run --rm -v "$API_DIR:/api" -w /api "$DOTNET_IMAGE" bash -c \
  'dotnet new web && dotnet add package Microsoft.AspNetCore.Authentication.JwtBearer --version 11.0.0'
# Copy inside a container because the api folder belongs to the containers' root user.
docker run --rm -v "$PROJECT_DIR/complete-application/Program.cs:/src/Program.cs:ro" -v "$API_DIR:/api" alpine cp /src/Program.cs /api/Program.cs

# The admin login page only appears once Kickstart has finished.
docker exec "$BROWSER_CONTAINER" timeout 480 bash -c \
  'until curl -fsSL http://localhost:9011/admin/ 2>/dev/null | grep -q "<title>Login"; do sleep 3; done'

API_CONTAINER="$(docker run -d --network "container:$FA_CONTAINER" \
  -v "$API_DIR:/api" -w /api "$DOTNET_IMAGE" dotnet run)"
if ! docker exec "$BROWSER_CONTAINER" timeout 300 bash -c \
  'until curl -sS -o /dev/null http://localhost:3000/read 2>/dev/null; do sleep 2; done'; then
  docker logs "$API_CONTAINER"
  exit 1
fi

if ! docker exec "$BROWSER_CONTAINER" /opt/quickstart-test/bin/playwright test integration.spec.js --output=/tmp/test-results; then
  docker logs "$API_CONTAINER"
  exit 1
fi
