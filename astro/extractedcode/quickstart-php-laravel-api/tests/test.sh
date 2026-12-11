#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
WORK_DIR="$(mktemp -d)"
PHP_IMAGE=composer:2.11.3
APP_CONTAINER=""
BROWSER_CONTAINER=""

cleanup() {
  if [ -n "$APP_CONTAINER" ]; then
    docker rm -f "$APP_CONTAINER" >/dev/null || true
  fi
  if [ -n "$BROWSER_CONTAINER" ]; then
    docker rm -f "$BROWSER_CONTAINER" >/dev/null || true
  fi
  if [ -d "$WORK_DIR/fusionauth" ]; then
    (cd "$WORK_DIR/fusionauth" && docker compose down -v) || true
  fi
  # The containers write files as root, so delete them from a container first.
  docker run --rm -v "$WORK_DIR:/work" alpine find /work -mindepth 1 -delete || true
  rm -rf "$WORK_DIR"
}
trap cleanup EXIT

cp -R "$PROJECT_DIR/fusionauth" "$WORK_DIR/fusionauth"
# Give each run its own Compose resources and expose FusionAuth only
# inside its container network namespace.
export COMPOSE_PROJECT_NAME="laravel-api-test-$(basename "$WORK_DIR" | tr '[:upper:].' '[:lower:]-')"
cat > "$WORK_DIR/fusionauth/docker-compose.override.yml" <<'YAML'
services:
  db:
    container_name: !reset null
    ports: !reset []
  fusionauth:
    container_name: !reset null
    ports: !reset []
YAML
(cd "$WORK_DIR/fusionauth" && docker compose pull && docker compose up -d)
FA_CONTAINER="$(cd "$WORK_DIR/fusionauth" && docker compose ps -q fusionauth)"

BROWSER_CONTAINER="$(docker run -d --network "container:$FA_CONTAINER" \
  -v "$SCRIPT_DIR:/tests:ro" -w /tests -e NODE_PATH=/opt/quickstart-test/lib/node_modules \
  mcr.microsoft.com/playwright:v1.63.0-noble sleep infinity)"
docker exec "$BROWSER_CONTAINER" npm install -g --prefix /opt/quickstart-test @playwright/test@1.63.0

# Build the API with the guide's commands and files.
docker run --rm -v "$WORK_DIR:/work" -w /work "$PHP_IMAGE" sh -c \
  'composer create-project laravel/laravel=13.11.0 api --no-interaction &&
   cd api &&
   composer require firebase/php-jwt:7.2.2 --no-interaction &&
   php artisan make:middleware FusionAuth'
for file in config/fusionauth.php app/Http/Middleware/FusionAuth.php routes/api.php bootstrap/app.php; do
  # Copy inside a container because the api folder belongs to the containers' root user.
  docker run --rm -v "$PROJECT_DIR/complete-application:/src:ro" -v "$WORK_DIR/api:/app" alpine cp "/src/$file" "/app/$file"
done

# The admin login page only appears once Kickstart has finished.
docker exec "$BROWSER_CONTAINER" timeout 480 bash -c \
  'until curl -fsSL http://localhost:9011/admin/ 2>/dev/null | grep -q "<title>Login"; do sleep 3; done'

APP_CONTAINER="$(docker run -d --network "container:$FA_CONTAINER" \
  -v "$WORK_DIR/api:/app" -w /app "$PHP_IMAGE" php artisan serve --port=3000)"
if ! docker exec "$BROWSER_CONTAINER" timeout 180 bash -c \
  'until curl -sS -o /dev/null http://localhost:3000/read; do sleep 2; done'; then
  docker logs "$APP_CONTAINER"
  exit 1
fi

if ! docker exec "$BROWSER_CONTAINER" /opt/quickstart-test/bin/playwright test integration.spec.js --output=/tmp/test-results; then
  docker logs "$APP_CONTAINER"
  exit 1
fi
