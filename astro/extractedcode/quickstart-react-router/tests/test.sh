#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
WORK_DIR="$(mktemp -d)"
FA_REPO_DIR="$WORK_DIR/fusionauth-quickstart-app"
APP_DIR="$WORK_DIR/app"
APP_CONTAINER=""
BROWSER_CONTAINER=""

cleanup() {
  if [ -n "$APP_CONTAINER" ]; then
    docker rm -f "$APP_CONTAINER" >/dev/null || true
  fi
  if [ -n "$BROWSER_CONTAINER" ]; then
    docker rm -f "$BROWSER_CONTAINER" >/dev/null || true
  fi
  if [ -d "$FA_REPO_DIR" ]; then
    (cd "$FA_REPO_DIR" && docker compose down -v) || true
  fi
  if [ -d "$APP_DIR" ]; then
    docker run --rm -v "$APP_DIR:/app" node:24 find /app -mindepth 1 -delete || true
  fi
  rm -rf "$WORK_DIR"
}
trap cleanup EXIT

git clone --depth 1 https://github.com/FusionAuth/fusionauth-quickstart-app.git "$FA_REPO_DIR"
# Give each run its own Compose resources and expose the two services only
# inside their shared container network namespace.
export COMPOSE_PROJECT_NAME="notes-test-$(basename "$WORK_DIR" | tr '[:upper:].' '[:lower:]-')"
cat > "$FA_REPO_DIR/docker-compose.override.yml" <<'YAML'
services:
  search:
    ports: !reset []
  fusionauth:
    ports: !reset []
YAML
(cd "$FA_REPO_DIR" && docker compose pull && docker compose up -d)
FA_CONTAINER="$(cd "$FA_REPO_DIR" && docker compose ps -q fusionauth)"

BROWSER_CONTAINER="$(docker run -d --network "container:$FA_CONTAINER" \
  -v "$SCRIPT_DIR:/tests:ro" -w /tests -e NODE_PATH=/opt/quickstart-test/lib/node_modules \
  mcr.microsoft.com/playwright:v1.63.0-noble sleep infinity)"
docker exec "$BROWSER_CONTAINER" npm install -g --prefix /opt/quickstart-test @playwright/test@1.63.0
# The admin login page only appears once Kickstart has finished.
docker exec "$BROWSER_CONTAINER" timeout 480 bash -c \
  'until curl -fsSL http://localhost:9011/admin/ 2>/dev/null | grep -q "<title>Login"; do sleep 3; done'

mkdir "$APP_DIR"
docker run --rm -v "$APP_DIR:/app" -w /app node:24 sh -c \
  'npx -y create-react-router@8.5.3 . --yes --no-git-init && rm -r app/welcome'

for stage in 0-start 1-fusionauth-added 2-multi-user; do
  echo "Testing $stage"
  # Copy inside a container because the app folder belongs to the containers' root user.
  docker run --rm -v "$PROJECT_DIR/$stage:/src:ro" -v "$APP_DIR:/app" alpine cp -R /src/. /app/
  if [ "$stage" = "1-fusionauth-added" ]; then
    docker run --rm -v "$APP_DIR:/app" -w /app node:24 npm install openid-client@6.9.1 --save-exact
  fi
  docker run --rm -v "$APP_DIR:/app" -w /app node:24 npm run typecheck
  APP_CONTAINER="$(docker run -d --network "container:$FA_CONTAINER" \
    -v "$APP_DIR:/app" -w /app node:24 npm run dev -- --port 3000)"
  if ! docker exec "$BROWSER_CONTAINER" timeout 180 bash -c \
    'until curl -sS -o /dev/null http://localhost:3000/; do sleep 2; done'; then
    docker logs "$APP_CONTAINER"
    exit 1
  fi
  if ! docker exec -e "QUICKSTART_STAGE=$stage" "$BROWSER_CONTAINER" /opt/quickstart-test/bin/playwright test integration.spec.js --output=/tmp/test-results; then
    docker logs "$APP_CONTAINER"
    exit 1
  fi
  docker rm -f "$APP_CONTAINER" >/dev/null
  APP_CONTAINER=""
done
