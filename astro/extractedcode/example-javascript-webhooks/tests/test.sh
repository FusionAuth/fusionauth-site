#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
READINESS_TIMEOUT=300
API_KEY=33052c8a-c283-4e96-9d2a-eb1215c69f8f
WEBHOOK_ID=c8f5a3d4-6f1e-4b8a-9e2d-7a1b3c5d9e01
LISTENER_LOG="$(mktemp)"
LISTENER_PID=""
REVOCATION_LOG="$(mktemp)"
REVOCATION_PID=""
TODO_APPLICATION_ID=e9fdb985-9173-4e01-9d73-ac2d60d1dc8e
TODO_CLIENT_SECRET=7Kq2vZ9xR4mN8pL3sT6wY1bH5dF0gJ2c

cleanup() {
  status=$?
  if [ "$status" -ne 0 ]; then
    echo "Listener output:"
    cat "$LISTENER_LOG" || true
    echo "Revocation listener output:"
    cat "$REVOCATION_LOG" || true
    (cd "$PROJECT_DIR" && docker compose logs --tail 80 2>&1) || true
  fi
  echo "Cleaning up..."
  for pid in "$LISTENER_PID" "$REVOCATION_PID"; do
    if [ -n "$pid" ]; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; fi
  done
  rm -f "$LISTENER_LOG" "$REVOCATION_LOG"
  cd "$PROJECT_DIR" && docker compose down -v 2>/dev/null || true
}
trap cleanup EXIT

# wait_for <description> <command...> - poll until the command succeeds or the timeout expires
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

# kickstart creates the webhook last, so its existence means kickstart finished
webhook_ready() {
  curl -sf -H "Authorization: $API_KEY" "http://localhost:9011/api/webhook/$WEBHOOK_ID"
}

echo "Checking listener syntax..."
for app in simple/app.js signature-verify/app.js event-context/app.js event-context/create-user.js jwt-revocation/app.js jwt-revocation/revocations.js; do
  node --check "$PROJECT_DIR/$app"
done

echo "Starting FusionAuth..."
(cd "$PROJECT_DIR" && docker compose up -d)
wait_for "FusionAuth Kickstart" webhook_ready

echo "Starting the event-context listener..."
(cd "$PROJECT_DIR/event-context" && npm install --silent)
node "$PROJECT_DIR/event-context/app.js" > "$LISTENER_LOG" 2>&1 &
LISTENER_PID=$!
wait_for "the listener" grep -q "running on port" "$LISTENER_LOG"

echo "Checking that the listener rejects requests without the webhook secret..."
status=$(curl -s -o /dev/null -w "%{http_code}" -X POST -H "Content-Type: application/json" \
  -d '{"event":{"type":"user.create","info":{"data":{"traceId":"forged"}}}}' http://localhost:3030/webhook)
if [ "$status" != "401" ]; then
  echo "FAIL: the listener returned $status for a request without the secret, expected 401" >&2
  exit 1
fi
if grep -q "forged" "$LISTENER_LOG"; then
  echo "FAIL: the listener processed a forged event" >&2
  exit 1
fi

echo "Creating a user with eventInfo.data..."
output=$(node "$PROJECT_DIR/event-context/create-user.js")
echo "  $output"
trace_id="${output##* }"

# FusionAuth sends the webhook asynchronously, so poll the listener output
deadline=$(( SECONDS + 30 ))
until grep -q "received user.create with traceId $trace_id from billing-service" "$LISTENER_LOG"; do
  if [ "$SECONDS" -ge "$deadline" ]; then
    echo "FAIL: the webhook never received traceId $trace_id in event.info.data" >&2
    exit 1
  fi
  sleep 1
done

echo "OK: the user.create webhook carried traceId $trace_id in event.info.data."

echo "Starting the jwt-revocation listener..."
(cd "$PROJECT_DIR/jwt-revocation" && npm install --silent)
node "$PROJECT_DIR/jwt-revocation/app.js" > "$REVOCATION_LOG" 2>&1 &
REVOCATION_PID=$!
wait_for "the revocation listener" grep -q "running on port" "$REVOCATION_LOG"

# log_in - print a new access token for the Todo API user, issued with a refresh token
log_in() {
  curl -sf -X POST http://localhost:9011/oauth2/token \
    -d grant_type=password -d scope=offline_access \
    -d client_id="$TODO_APPLICATION_ID" -d client_secret="$TODO_CLIENT_SECRET" \
    --data-urlencode username=todo-user@example.com -d password=password | jq -er .access_token
}

# claim <jwt> <name> - print one claim from the JWT payload
claim() {
  node -e 'const [, p] = process.argv[1].split("."); console.log(JSON.parse(Buffer.from(p, "base64url"))[process.argv[2]])' "$1" "$2"
}

todos_status() {
  curl -s -o /dev/null -w "%{http_code}" -H "Authorization: Bearer $1" http://localhost:3031/api/todos
}

# expect_status <description> <jwt> <status> - poll, because FusionAuth sends the webhook asynchronously
expect_status() {
  local deadline=$(( SECONDS + 30 ))
  until [ "$(todos_status "$2")" = "$3" ]; do
    if [ "$SECONDS" -ge "$deadline" ]; then
      echo "FAIL: $1: the Todo API returned $(todos_status "$2"), expected $3" >&2
      exit 1
    fi
    sleep 1
  done
  echo "OK: $1."
}

revoke() {
  curl -sf -o /dev/null -X DELETE -H "Authorization: $API_KEY" "http://localhost:9011/api/jwt/refresh$1"
}

echo "Checking that the revocation listener rejects events without the webhook secret..."
status=$(curl -s -o /dev/null -w "%{http_code}" -X POST -H "Content-Type: application/json" \
  -d '{"event":{"type":"jwt.refresh-token.revoke","createInstant":9999999999999,"applicationId":"'"$TODO_APPLICATION_ID"'","applicationTimeToLiveInSeconds":{"'"$TODO_APPLICATION_ID"'":600}}}' \
  http://localhost:3031/webhook)
if [ "$status" != "401" ]; then
  echo "FAIL: the revocation listener returned $status for a request without the secret, expected 401" >&2
  exit 1
fi

token=$(log_in)
other_session=$(log_in)
[ "$(claim "$token" sid)" != "undefined" ] || { echo "FAIL: the access token has no sid claim" >&2; exit 1; }
expect_status "the Todo API accepts a new JWT" "$token" 200
revoke "/$(claim "$token" sid)"
expect_status "revoking one refresh token rejects the JWT issued with it" "$token" 401
# the single-token event also carries userId, so a handler that checks userId first would reject this too
expect_status "revoking one refresh token keeps the user's other sessions" "$other_session" 200

# iat has one-second precision, so a JWT issued in the revocation's second counts as revoked
sleep 1
token=$(log_in)
expect_status "the Todo API accepts a JWT issued after the revocation" "$token" 200
revoke "?userId=$(claim "$token" sub)"
expect_status "revoking a user's refresh tokens rejects the user's JWTs" "$token" 401

sleep 1
token=$(log_in)
expect_status "the Todo API accepts a JWT issued after the user revocation" "$token" 200
revoke "?applicationId=$TODO_APPLICATION_ID"
expect_status "revoking an Application's refresh tokens rejects the Application's JWTs" "$token" 401
