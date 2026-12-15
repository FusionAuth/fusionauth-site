#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
WORK_DIR="$(mktemp -d)"
MAVEN_IMAGE=maven:3.9.16-eclipse-temurin-25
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
export COMPOSE_PROJECT_NAME="springboot-api-test-$(basename "$WORK_DIR" | tr '[:upper:].' '[:lower:]-')"
cat > "$WORK_DIR/fusionauth/docker-compose.override.yml" <<'YAML'
services:
  db:
    container_name: !reset null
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
# The admin login page only appears once Kickstart has finished.
docker exec "$BROWSER_CONTAINER" timeout 480 bash -c \
  'until curl -fsSL http://localhost:9011/admin/ 2>/dev/null | grep -q "<title>Login"; do sleep 3; done'

# Build the API the way the guide does: generate it with Spring Initializr,
# add the guide's files, and start it with the Maven wrapper.
mkdir "$WORK_DIR/repo"
APP_CONTAINER="$(docker run -d --network "container:$FA_CONTAINER" \
  -v "$PROJECT_DIR/complete-application:/src:ro" -v "$WORK_DIR/repo:/repo" -w /repo "$MAVEN_IMAGE" bash -c \
  'set -e
   curl https://start.spring.io/starter.tgz -d type=maven-project -d dependencies=web,oauth2-resource-server -d bootVersion=4.2.0 -d javaVersion=17 -d baseDir=api -d artifactId=api -d name=api | tar -xzf -
   diff /src/pom.xml api/pom.xml
   cp /src/src/main/resources/application.properties api/src/main/resources/
   cp /src/src/main/java/com/example/api/SecurityConfig.java /src/src/main/java/com/example/api/ForumController.java api/src/main/java/com/example/api/
   cd api
   ./mvnw spring-boot:run')"
if ! docker exec "$BROWSER_CONTAINER" timeout 600 bash -c \
  'until curl -sS -o /dev/null http://localhost:3000/ 2>/dev/null; do sleep 3; done'; then
  docker logs "$APP_CONTAINER"
  exit 1
fi

if ! docker exec "$BROWSER_CONTAINER" /opt/quickstart-test/bin/playwright test integration.spec.js --output=/tmp/test-results; then
  docker logs "$APP_CONTAINER"
  exit 1
fi
