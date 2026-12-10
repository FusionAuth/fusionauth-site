#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
READINESS_TIMEOUT=300
MIN_NODE=22.22.0
WORK_DIR="$(mktemp -d)"
HOST=http://localhost:9011
# the key that kickstart:install writes into every instance it creates
API_KEY=33052c8a-c283-4e96-9d2a-eb1215c69f8f-not-for-prod
APPLICATION_ID=e9fdb985-9173-4e01-9d73-ac2d60d1dc8e
THEME_ID=2c3d5b7e-1f4a-4e8b-9c6d-0a1b2c3d4e5f
EMAIL_ID=7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d
MESSAGE_ID=3e4f5a6b-7c8d-4e9f-a0b1-c2d3e4f5a6b7
LAMBDA_ID=9b0c1d2e-3f4a-4b5c-9d6e-7f8a9b0c1d2e
GROUP_ID=5c6d7e8f-9a0b-4c1d-8e2f-3a4b5c6d7e8f
WATCH_PID=

# keep usage events out of CI, and keep the kickstart stack away from any compose project named "fusionauth"
export FUSIONAUTH_TELEMETRY=false
export COMPOSE_PROJECT_NAME=fusionauth-example-cli-test

kill_tree() {
  local pid="$1" child
  for child in $(pgrep -P "$pid" 2>/dev/null); do kill_tree "$child"; done
  kill "$pid" 2>/dev/null || true
}

cleanup() {
  status=$?
  echo "Cleaning up..."
  [ -n "$WATCH_PID" ] && kill_tree "$WATCH_PID"
  if [ -d "$WORK_DIR/project/fusionauth" ]; then
    if [ "$status" -ne 0 ]; then
      (cd "$WORK_DIR/project/fusionauth" && docker compose logs fusionauth --tail 80) 2>&1 || true
    fi
    (cd "$WORK_DIR/project/fusionauth" && docker compose down -v) > /dev/null 2>&1 || true
  fi
  rm -rf "$WORK_DIR"
}
trap cleanup EXIT

fail() { echo "FAIL: $*" >&2; exit 1; }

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

# run <file> - run a command file from the guide and echo the output
run() { echo "+ $1"; bash "$WORK_DIR/project/commands/$1"; }

# run_expect_fail <file> <text> - the command must exit non-zero and print <text>
run_expect_fail() {
  local out
  echo "+ $1 (expecting a non-zero exit)"
  if out=$(bash "$WORK_DIR/project/commands/$1" 2>&1 < /dev/null); then
    echo "$out"; fail "$1 exited 0"
  fi
  echo "$out"
  grep -qF -- "$2" <<< "$out" || fail "$1 output is missing: $2"
}

api() {
  local method="$1" path="$2"; shift 2
  curl -sf -X "$method" "$HOST$path" -H "Authorization: $API_KEY" -H "Content-Type: application/json" "$@"
}

# eventually <description> <command...> - poll briefly, for the watch commands
eventually() {
  local description="$1"; shift
  for _ in $(seq 1 30); do
    "$@" > /dev/null 2>&1 && { echo "$description"; return 0; }
    sleep 1
  done
  fail "$description did not happen"
}

version_at_least() { [ "$(printf '%s\n%s\n' "$2" "$1" | sort -V | head -1)" = "$2" ]; }

for tool in docker curl jq npm; do
  command -v "$tool" > /dev/null || fail "$tool is required"
done
if curl -s -o /dev/null "$HOST"; then
  fail "port 9011 is in use; stop the FusionAuth instance on that port first"
fi

# the CLI requires a newer Node.js than some runners ship
if ! command -v node > /dev/null || ! version_at_least "$(node --version | tr -d v)" "$MIN_NODE"; then
  echo "Downloading Node.js 24..."
  os="$(uname -s | tr '[:upper:]' '[:lower:]')"
  arch="$(uname -m)"; [ "$arch" = x86_64 ] && arch=x64; [ "$arch" = aarch64 ] && arch=arm64
  tarball=$(curl -fsSL https://nodejs.org/dist/latest-v24.x/SHASUMS256.txt | awk '{print $2}' | grep -E "^node-v[0-9.]+-$os-$arch\.tar\.gz$")
  mkdir -p "$WORK_DIR/node"
  curl -fsSL "https://nodejs.org/dist/latest-v24.x/$tarball" | tar -xz -C "$WORK_DIR/node" --strip-components 1
  export PATH="$WORK_DIR/node/bin:$PATH"
fi

# run the commands from a copy, with the guide's placeholders filled in
cp -R "$PROJECT_DIR/." "$WORK_DIR/project"
cd "$WORK_DIR/project"
find commands .env -type f | xargs sed -i.bak \
  -e "s/<api-key>/$API_KEY/" \
  -e 's/<admin-email>/admin@example.com/' \
  -e 's/<admin-password>/cli-test-password/' \
  -e "s/<application-id>/$APPLICATION_ID/" \
  -e "s/<theme-id>/$THEME_ID/" \
  -e "s/<email-template-id>/$EMAIL_ID/" \
  -e "s/<message-template-id>/$MESSAGE_ID/" \
  -e "s/<lambda-id>/$LAMBDA_ID/" \
  -e "s/<group-id>/$GROUP_ID/"
find . -name '*.bak' -delete
if grep -rnE '<[a-z-]+>' commands .env; then
  fail "a placeholder above has no test value"
fi

echo "== Install"
run setup/install.sh
run setup/update.sh
help_out=$(run setup/help.sh 2>&1); grep -q 'kickstart:install' <<< "$help_out" || fail "help lists no commands"
help_out=$(run setup/help-command.sh 2>&1); grep -q -- '--types' <<< "$help_out" || fail "command help is missing --types"
run setup/telemetry-disable.sh
jq -e '.telemetry == false' node_modules/@fusionauth/cli/dist/.fa/config.json > /dev/null \
  || fail "telemetry:disable did not write to the installed package's config"
source commands/setup/connect.sh
[ "$FUSIONAUTH_API_KEY" = "$API_KEY" ] || fail "connect.sh did not set the API key"

echo "== Local instance"
run local/kickstart-install-unattended.sh
[ -f fusionauth/kickstart/kickstart.json ] || fail "kickstart:install wrote no kickstart file"
grep -q '^CLI_DIR=' fusionauth/.env || fail "kickstart:install wrote no CLI_DIR"
run local/kickstart-start.sh
wait_for "FusionAuth and the Kickstart API key" api GET "/api/application/$APPLICATION_ID"

echo "Creating the objects the guide edits..."
api POST "/api/theme/$THEME_ID" -d '{"sourceThemeId": "75a068fd-e94b-451a-9aeb-3ddb9a3b5987", "theme": {"name": "CLI Test Theme"}}' > /dev/null
api POST "/api/email/template/$EMAIL_ID" -d '{"emailTemplate": {"name": "CLI Test Email", "defaultFromName": "Example", "defaultSubject": "Hello", "defaultHtmlTemplate": "<p>Hello</p>", "defaultTextTemplate": "Hello"}}' > /dev/null
api POST "/api/message/template/$MESSAGE_ID" -d '{"messageTemplate": {"name": "CLI Test SMS", "type": "SMS", "defaultTemplate": "Your code is ${code}"}}' > /dev/null
api POST "/api/lambda/$LAMBDA_ID" -d '{"lambda": {"name": "CLI Test Lambda", "type": "JWTPopulate", "body": "function populate(jwt, user, registration) {\n}\n"}}' > /dev/null
api POST "/api/group/$GROUP_ID" -d '{"group": {"name": "CLI Test Users"}}' > /dev/null

echo "== Test users"
run local/import-generate.sh
[ -f tmp/output0 ] && [ -f tmp/output1 ] || fail "import:generate wrote no files"
run local/import-users.sh
api GET "/api/user?email=example1@example.com" | jq -e --arg g "$GROUP_ID" '.user.memberships[0].groupId == $g' > /dev/null \
  || fail "the imported user is missing"

echo "== Themes"
run customizations/theme-download.sh
for f in stylesheet.css defaultMessages.txt oauth2Authorize.ftl; do
  [ -f "tpl/$f" ] || fail "theme:download wrote no tpl/$f"
done
run customizations/theme-download-types.sh
echo '/* uploaded */' >> tpl/stylesheet.css
run customizations/theme-upload.sh
api GET "/api/theme/$THEME_ID" | jq -e '.theme.stylesheet | contains("/* uploaded */")' > /dev/null || fail "theme:upload did not upload"
bash commands/customizations/theme-watch.sh & WATCH_PID=$!
sleep 5
echo '/* watched */' >> tpl/stylesheet.css
eventually "theme:watch uploaded the stylesheet" sh -c "curl -sf -H 'Authorization: $API_KEY' $HOST/api/theme/$THEME_ID | jq -e '.theme.stylesheet | contains(\"/* watched */\")'"
kill_tree "$WATCH_PID"; WATCH_PID=

echo "== Email templates"
run customizations/email-download.sh
[ -f "emails/$EMAIL_ID/body.html" ] || fail "email:download wrote no body.html"
run customizations/email-download-one.sh
printf 'Hello from disk' > "emails/$EMAIL_ID/subject.txt"
mkdir -p "emails/$EMAIL_ID/de"
printf 'Hallo' > "emails/$EMAIL_ID/de/subject.txt"
run customizations/email-upload.sh
api GET "/api/email/template/$EMAIL_ID" | jq -e '.emailTemplate.defaultSubject == "Hello from disk" and .emailTemplate.localizedSubjects.de == "Hallo"' > /dev/null \
  || fail "email:upload did not upload the subject and locale"
rm -rf "emails/$EMAIL_ID/de"
run customizations/email-upload.sh
api GET "/api/email/template/$EMAIL_ID" | jq -e '.emailTemplate.localizedSubjects.de == "Hallo"' > /dev/null \
  || fail "email:upload without --overwrite removed a locale"
run customizations/email-upload-overwrite.sh
api GET "/api/email/template/$EMAIL_ID" | jq -e '(.emailTemplate.localizedSubjects // {}) | has("de") | not' > /dev/null \
  || fail "email:upload --overwrite kept a locale that is not on disk"
before=$(ls emails | wc -l)
run customizations/email-create.sh
created=$(ls -t emails | head -1)
[ -d "emails/$created/de" ] && [ -d "emails/$created/fr" ] || fail "email:create made no locale directories"
printf 'Created from disk' > "emails/$created/name.txt"
printf 'Example' > "emails/$created/from_name.txt"
printf 'New template' > "emails/$created/subject.txt"
printf '<p>New</p>' > "emails/$created/body.html"
run customizations/email-duplicate.sh
[ "$(ls emails | wc -l)" -eq $(( before + 2 )) ] || fail "email:create and email:duplicate did not add two directories"
duplicate=$(ls -t emails | head -1)
: > "emails/$duplicate/body.txt"
run customizations/email-html-to-text.sh
grep -q 'Hello' "emails/$duplicate/body.txt" || fail "email:html-to-text did not fill body.txt"
printf 'Duplicate' > "emails/$duplicate/name.txt"
run customizations/email-upload.sh
api GET "/api/email/template/$created" | jq -e '.emailTemplate.name == "Created from disk"' > /dev/null || fail "email:upload did not create the new template"

echo "== Message templates"
run customizations/message-download.sh
[ -f "messages/$MESSAGE_ID/template.txt" ] || fail "message:download wrote no template.txt"
printf 'Your sign-in code is ${code}' > "messages/$MESSAGE_ID/template.txt"
run customizations/message-upload.sh
api GET "/api/message/template/$MESSAGE_ID" | jq -e '.messageTemplate.defaultTemplate | startswith("Your sign-in code")' > /dev/null \
  || fail "message:upload did not upload"

echo "== Lambdas"
run customizations/lambda-retrieve.sh
jq '.body = "function populate(jwt, user, registration) {\n  jwt.cli = true;\n}\n"' "lambdas/$LAMBDA_ID.json" > lambda.tmp && mv lambda.tmp "lambdas/$LAMBDA_ID.json"
run customizations/lambda-update.sh
api GET "/api/lambda/$LAMBDA_ID" | jq -e '.lambda.body | contains("jwt.cli")' > /dev/null || fail "lambda:update did not upload"
run customizations/lambda-delete.sh
if api GET "/api/lambda/$LAMBDA_ID" > /dev/null; then fail "lambda:delete did not delete"; fi

echo "== Applications"
run_expect_fail configuration/application-create-spa.sh "Pass --yes"
sed 's/--authorized-origin-url http:\/\/localhost:3000/& --yes/' commands/configuration/application-create-spa.sh > spa-yes.sh
echo "+ configuration/application-create-spa.sh --yes"
spa_out=$(bash spa-yes.sh); echo "$spa_out"
spa_id=$(grep -oE 'client_id: +[0-9a-f-]{36}' <<< "$spa_out" | awk '{print $2}')
api GET "/api/application/$spa_id" | jq -e '.application.oauthConfiguration.proofKeyForCodeExchangePolicy == "Required" and .application.oauthConfiguration.clientAuthenticationPolicy == "NotRequired" and .application.jwtConfiguration.timeToLiveInSeconds == 300' > /dev/null \
  || fail "the spa profile settings differ from the guide"
api GET /api/system-configuration | jq -e '.systemConfiguration.corsConfiguration.enabled and (.systemConfiguration.corsConfiguration.allowedOrigins | index("http://localhost:3000"))' > /dev/null \
  || fail "the spa profile did not update CORS"
webapp_out=$(run configuration/application-create-webapp.sh); echo "$webapp_out"
grep -q 'Client Secret:' <<< "$webapp_out" || fail "the webapp profile printed no client secret"
run configuration/application-create-data.sh
api GET /api/application | jq -e '[.applications[].name] | index("Example TV App")' > /dev/null || fail "application:create --data created nothing"
run configuration/application-get.sh
jq -e --arg id "$APPLICATION_ID" '.application.id == $id' app.json > /dev/null || fail "application:get wrote the wrong shape"
jq '.application.name = "Renamed App"' app.json > app.tmp && mv app.tmp app.json
run configuration/application-update.sh
api GET "/api/application/$APPLICATION_ID" | jq -e '.application.name == "Renamed App"' > /dev/null || fail "application:update --data did not update"
run configuration/application-update-prop.sh
api GET "/api/application/$APPLICATION_ID" | jq -e '.application.oauthConfiguration.logoutURL == "http://localhost:3000/logged-out" and (.application.oauthConfiguration.authorizedRedirectURLs | length) == 2' > /dev/null \
  || fail "application:update --prop did not update"

echo "== Apply"
run configuration/apply.sh
api GET /api/application/4b9c2a51-6c1e-4d0f-9a3e-2f8b7d6c5a41 | jq -e '.application.oauthConfiguration.authorizedRedirectURLs == ["http://localhost:4000/callback"]' > /dev/null \
  || fail "apply did not create the application"
api GET /api/email/template/8e1f3c72-5a4b-4c6d-b2e9-7f0a1d3c5b62 | jq -e '.emailTemplate.defaultHtmlTemplate | contains("</p>\n<p>")' > /dev/null \
  || fail "apply did not include the template file"
# CI sets the variable that apply.sh exports; a second run hits the same Ids; with --continue-on-error, apply counts the duplicates as warnings and exits 0
export PORTAL_REDIRECT_URL=http://localhost:4000/callback
run configuration/apply-ci.sh || { jq '.steps[] | {status, statusCode: .error.statusCode, body: .error.responseBody}' apply-log.json; fail "a repeated apply failed"; }
jq -e '.metrics.stepsWarned == 2 and .metrics.stepsFailed == 0' apply-log.json > /dev/null || fail "a repeated apply did not report two warnings"

echo "== Audit"
run_expect_fail audit/check-common-config.sh "admin user(s) found"
run_expect_fail audit/check-oauth.sh "NOT OAuth 2.1 compliant"
run_expect_fail audit/check-oauth-application.sh "Renamed App"
run_expect_fail audit/check-signing-keys.sh "CNSA 1.0"
echo "+ audit/check-signing-keys-json.sh"
names=$(bash commands/audit/check-signing-keys-json.sh)
echo "$names"
[ -n "$names" ] || fail "the jq filter found no non-compliant keys in use"
echo "+ ci/fusionauth-audit.yml run steps"
grep -E '^ +run: ' ci/fusionauth-audit.yml | sed -E 's/^ +run: //' > ci-steps.sh
while read -r step; do
  if bash -c "$step" < /dev/null; then fail "expected the check to fail: $step"; fi
done < ci-steps.sh
jq -e '.compliant == false' oauth-2-1.json signing-keys.json > /dev/null || fail "the workflow steps wrote no JSON reports"

echo "== Stop"
(cd fusionauth && run_expect_fail local/kickstart-kill.sh "Pass --yes")
(cd fusionauth && run local/kickstart-stop.sh)
sleep 5
[ -z "$(cd fusionauth && docker compose ps -q --status running)" ] || fail "kickstart:stop left containers running"
(cd fusionauth && run local/kickstart-kill-yes.sh)
sleep 5
[ -z "$(docker volume ls -q --filter "label=com.docker.compose.project=$COMPOSE_PROJECT_NAME")" ] || fail "kickstart:kill left volumes"

echo "All CLI examples passed."
