#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
WORK_DIR="$(mktemp -d)"
FA_DIR="$WORK_DIR/fusionauth"
RUBY_IMAGE=ruby:4.0
RUBY_CONTAINER=""
BROWSER_CONTAINER=""

cleanup() {
  local status=$?
  if [ -n "$RUBY_CONTAINER" ]; then
    if [ "$status" -ne 0 ]; then
      docker exec "$RUBY_CONTAINER" tail -n 50 /work/api/log/development.log || true
    fi
    docker rm -f "$RUBY_CONTAINER" >/dev/null || true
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
export COMPOSE_PROJECT_NAME="rails-api-test-$(basename "$WORK_DIR" | tr '[:upper:].' '[:lower:]-')"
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

# Build the API with the guide's commands, in a container that shares FusionAuth's network.
RUBY_CONTAINER="$(docker run -d --network "container:$FA_CONTAINER" \
  -v "$WORK_DIR:/work" -v "$PROJECT_DIR/complete-application:/src:ro" -w /work "$RUBY_IMAGE" sleep infinity)"
docker exec "$RUBY_CONTAINER" gem install rails -v 8.1.4.1
docker exec "$RUBY_CONTAINER" rails new api --api --minimal --skip-active-record
docker exec -w /work/api "$RUBY_CONTAINER" bundle add jwt --version 3.3.2
for file in app/controllers/concerns/security.rb app/controllers/posts_controller.rb config/routes.rb; do
  docker exec "$RUBY_CONTAINER" cp "/src/$file" "/work/api/$file"
done
docker exec -d -w /work/api "$RUBY_CONTAINER" bin/rails server

# The admin login page only appears once Kickstart has finished.
docker exec "$BROWSER_CONTAINER" timeout 480 bash -c \
  'until curl -fsSL http://localhost:9011/admin/ 2>/dev/null | grep -q "<title>Login"; do sleep 3; done'
docker exec "$BROWSER_CONTAINER" timeout 180 bash -c \
  'until [ "$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/read)" = 401 ]; do sleep 2; done'

docker exec "$BROWSER_CONTAINER" /opt/quickstart-test/bin/playwright test integration.spec.js --output=/tmp/test-results
