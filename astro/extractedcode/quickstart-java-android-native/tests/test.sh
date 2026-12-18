#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
BACKEND_DIR="$PROJECT_DIR/fusionauth-backend"
READINESS_TIMEOUT=300
export COMPOSE_PROJECT_NAME="android-java-qs-test-$$"

cleanup() {
  echo "Cleaning up..."
  (cd "$BACKEND_DIR" && docker compose down -v 2>/dev/null) || true
}
trap cleanup EXIT

# wait_for <description> <command...> - poll until the command succeeds or the
# timeout expires, failing loudly rather than hanging.
wait_for() {
  local description="$1"; shift
  local deadline=$(( SECONDS + READINESS_TIMEOUT ))
  until "$@" > /dev/null 2>&1; do
    if [ "$SECONDS" -ge "$deadline" ]; then
      echo "Timed out after ${READINESS_TIMEOUT}s waiting for ${description}." >&2
      return 1
    fi
    echo "  Waiting for ${description}..."
    sleep 5
  done
  echo "${description} is ready."
}

fusionauth_ready() {
  curl -sfL http://localhost:9011/admin/ 2>/dev/null | grep "<title>Login" > /dev/null
}

# the theme is the last thing Kickstart creates
kickstart_done() {
  python3 - "$BACKEND_DIR/kickstart/kickstart.json" <<'PY'
import json, sys, urllib.request
k = json.load(open(sys.argv[1]))
v = k['variables']
key = k['apiKeys'][0]['key'].replace('#{apiKey}', v.get('apiKey', ''))
req = urllib.request.Request(f"http://localhost:9011/api/tenant/{v['defaultTenantId']}", headers={'Authorization': key})
tenant = json.load(urllib.request.urlopen(req, timeout=10))['tenant']
assert tenant['themeId'] != '75a068fd-e94b-451a-9aeb-3ddb9a3b5987'
PY
}

echo "Validating docker compose config..."
cd "$BACKEND_DIR"
docker compose config > /dev/null

echo "Pulling latest FusionAuth image..."
docker compose pull

echo "Starting FusionAuth..."
docker compose up -d

wait_for "FusionAuth" fusionauth_ready
wait_for "Kickstart" kickstart_done

echo "Checking FusionAuth against the kickstart..."
python3 "$SCRIPT_DIR/check-kickstart.py"

# CI builds each step. Logging in needs an Android emulator, so test that locally.
# The Android build tools only ship x86-64 Linux binaries, so the build runs as amd64.
for STEP_DIR in "$PROJECT_DIR"/android-app-steps/*/; do
  STEP_NAME=$(basename "$STEP_DIR")
  echo "Building $STEP_NAME..."
  # builds a copy so build output stays out of the repo
  docker run --rm --platform linux/amd64 -v "$STEP_DIR":/src:ro \
    -v "$SCRIPT_DIR/maven-mirror.gradle":/root/.gradle/init.d/maven-mirror.gradle:ro \
    ghcr.io/cirruslabs/android-sdk:36 bash -c "cp -r /src /app && cd /app && ./gradlew --no-daemon --console=plain assembleDebug"
done
