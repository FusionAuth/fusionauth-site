#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
WORK_DIR="$(mktemp -d)"
FA_REPO_DIR="$WORK_DIR/fusionauth-quickstart-app"
APP_DIR="$WORK_DIR/rust-quickstart"
RUST_IMAGE="rust:1.100"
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
  # The containers write files as root, so delete them from a container first.
  docker run --rm -v "$WORK_DIR:/work" alpine find /work -mindepth 1 -delete || true
  rm -rf "$WORK_DIR"
}
trap cleanup EXIT

cargo_run() {
  docker run --rm -v "$WORK_DIR:/work" -v "$WORK_DIR/cargo:/usr/local/cargo/registry" \
    -w /work/rust-quickstart -e CARGO_BUILD_JOBS=2 "$RUST_IMAGE" "$@"
}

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

docker run --rm -v "$WORK_DIR:/work" -w /work "$RUST_IMAGE" cargo new rust-quickstart
cargo_run cargo add actix-web@4.20.0
cargo_run cargo add serde@1.0.229 --features derive

for stage in 0-start 1-fusionauth-added 2-multi-user; do
  echo "Testing $stage"
  # Copy inside a container because the app folder belongs to the containers' root user.
  docker run --rm -v "$PROJECT_DIR/$stage:/src:ro" -v "$APP_DIR:/app" alpine cp -R /src/. /app/
  if [ "$stage" = 1-fusionauth-added ]; then
    cargo_run cargo add actix-session@0.12.0 --features cookie-session
    cargo_run cargo add openidconnect@4.1.0
  fi
  cargo_run cargo build
  APP_CONTAINER="$(docker run -d --network "container:$FA_CONTAINER" \
    -v "$WORK_DIR:/work" -v "$WORK_DIR/cargo:/usr/local/cargo/registry" -w /work/rust-quickstart \
    "$RUST_IMAGE" cargo run)"
  if ! docker exec "$BROWSER_CONTAINER" timeout 180 bash -c \
    'until curl -fsS -o /dev/null http://localhost:3000/; do sleep 2; done'; then
    docker logs "$APP_CONTAINER"
    exit 1
  fi
  if [ "$stage" = 2-multi-user ]; then
    # Match the guide's registration settings before creating the second user.
    docker exec "$BROWSER_CONTAINER" curl -fsS -X PATCH \
      http://localhost:9011/api/application/f0510a74-da7a-4101-a474-05e7f1d5ba7e \
      -H 'Authorization: this_really_should_be_a_long_random_alphanumeric_value_but_this_still_works' \
      -H 'Content-Type: application/json' \
      -d '{"application":{"registrationConfiguration":{"firstName":{"enabled":true,"required":true},"lastName":{"enabled":true,"required":true}}}}' >/dev/null
  fi
  if ! docker exec -e "QUICKSTART_STAGE=$stage" "$BROWSER_CONTAINER" /opt/quickstart-test/bin/playwright test integration.spec.js --output=/tmp/test-results; then
    docker logs "$APP_CONTAINER"
    exit 1
  fi
  docker rm -f "$APP_CONTAINER" >/dev/null
  APP_CONTAINER=""
done
