#!/usr/bin/env bash
# Refresh externally owned files and generated JSON displayed in the documentation.
set -euo pipefail

mode=refresh
case "${1:-}" in
  '') ;;
  --check) mode=check ;;
  --help)
    printf 'Usage: bash scripts/fetch_external_content.sh [--check]\n'
    printf 'Refresh configuration snapshots and generated JSON, or report drift without changing files.\n'
    printf 'Set FUSIONAUTH_APP_ZIP to reuse a downloaded release zip, or FUSIONAUTH_VERSION to pin the download.\n'
    printf 'Set UPSTREAM_REVISIONS to "repo=sha repo=sha" to fetch those commits instead of each main branch.\n'
    exit 0 ;;
  *) printf 'Unknown argument: %s\n' "$1" >&2; exit 2 ;;
esac
if [[ $# -gt 1 ]]; then
  printf 'Expected at most one argument.\n' >&2
  exit 2
fi

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source "$repo_root/scripts/lib/run-locally.sh"
source "$repo_root/scripts/lib/fusionauth-version.sh"
snapshot_dir="$repo_root/astro/extractedcode/configuration-snippets"
json_dir="$repo_root/astro/src/content/json/generated"
templates_json="$repo_root/astro/src/content/json/themes/templates.json"
template_variables_dir="$repo_root/astro/src/content/docs/theme/advanced-themes/template-variables"

if [[ -n "$(find "$snapshot_dir" -name repositoryUrl.txt -print 2>/dev/null)" ]]; then
  printf 'Externally owned configuration snapshots must not be exported.\n' >&2
  exit 1
fi

repositories=(
  'containers|fusionauth-containers|main'
  'contrib|fusionauth-contrib|main'
  'example-docker-compose|fusionauth-example-docker-compose|main'
)
files=(
  'containers/docker/fusionauth/docker-compose.yml|docker/fusionauth/docker-compose.yml'
  'containers/docker/fusionauth/sample.env|docker/fusionauth/.env'
  'containers/docker/fusionauth/fusionauth-app/Dockerfile|docker/fusionauth/fusionauth-app/Dockerfile'
  'containers/docker/fusionauth/fusionauth-app-mysql/Dockerfile|docker/fusionauth/fusionauth-app-mysql/Dockerfile'
  'contrib/kubernetes/istio/fusionauth-all-in-one.yaml|kubernetes/istio/fusionauth-all-in-one.yaml'
  'contrib/password-hashing-plugins/ExampleFirebaseScryptPasswordEncryptor.java|Password Hashing Plugins/src/main/java/com/mycompany/fusionauth/plugins/ExampleFirebaseScryptPasswordEncryptor.java'
  'contrib/password-hashing-plugins/ExampleWordPressPhpassPasswordEncryptor.java|Password Hashing Plugins/src/main/java/com/mycompany/fusionauth/plugins/ExampleWordPressPhpassPasswordEncryptor.java'
  'example-docker-compose/plugin-build/docker-compose.yml|build/docker-compose.yml'
  'example-docker-compose/plugin-build/fusionauth-app/Dockerfile|build/fusionauth-app/Dockerfile'
  'example-docker-compose/kafka/docker-compose.yml|kafka/docker-compose.yml'
  'example-docker-compose/kickstart/docker-compose.yml|kickstart/docker-compose.yml'
  'example-docker-compose/mailcatcher/docker-compose.yml|mailcatcher/docker-compose.yml'
  'example-docker-compose/plugin/docker-compose.yml|plugin/docker-compose.yml'
)
json_files=(
  'sample-usage-data.json'
  'indexentity.json'
  'indexuser.json'
  'cookies.json'
  'authenticationtype.json'
  'api-endpoints.json'
  'lambda-types.json'
)

staging_dir="$(mktemp -d)"
trap 'rm -rf "$staging_dir"' EXIT
cp "$snapshot_dir/SOURCES.md" "$staging_dir/SOURCES.md"
mkdir -p "$staging_dir/json"
drift="$staging_dir/drift.diff"
: > "$drift"
changed=0
changed_json=()
theme_drift=0
pins=()

# fetch snapshots
for repository in "${repositories[@]}"; do
  IFS='|' read -r local_dir upstream_repo upstream_branch <<< "$repository"
  revision="$(tr ' ' '\n' <<< "${UPSTREAM_REVISIONS:-}" | sed -n "s/^$upstream_repo=//p")"
  if [[ -z "$revision" ]] && ! revision="$(git -C "$staging_dir" -c http.lowSpeedLimit=1 -c http.lowSpeedTime=30 ls-remote \
    --exit-code "https://github.com/FusionAuth/$upstream_repo.git" "refs/heads/$upstream_branch" | awk '{print $1}')"; then
    revision=""
  fi
  if [[ ! "$revision" =~ ^[0-9a-f]{40}$ ]]; then
    printf 'Could not resolve %s/%s. No snapshots were modified.\n' "$upstream_repo" "$upstream_branch" >&2
    exit 1
  fi
  pins+=("$upstream_repo=$revision")
  recorded_revision="$(awk -F '|' -v dir="$local_dir/" \
    '$2 == " `" dir "` " {gsub(/[ `]/, "", $4); print $4}' "$snapshot_dir/SOURCES.md")"
  if [[ ! "$recorded_revision" =~ ^[0-9a-f]{40}$ ]]; then
    printf 'Missing or invalid source revision for %s in SOURCES.md.\n' "$local_dir" >&2
    exit 1
  fi
  printf 'Fetching %s at %s\n' "$upstream_repo" "$revision"
  repository_changed=0
  
  for file in "${files[@]}"; do
    IFS='|' read -r local_path upstream_path <<< "$file"
    [[ "$local_path" == "$local_dir/"* ]] || continue
    destination="$staging_dir/$local_path"
    mkdir -p "$(dirname "$destination")"
    
    curl --disable --fail --silent --show-error --location --retry 2 \
      --connect-timeout 15 --max-time 60 --proto '=https' --proto-redir '=https' \
      --output "$destination" \
      "https://raw.githubusercontent.com/FusionAuth/$upstream_repo/$revision/${upstream_path// /%20}" || {
        printf 'Failed to fetch %s/%s. No snapshots were modified.\n' "$upstream_repo" "$upstream_path" >&2
        exit 1
      }
      
    if [[ ! -s "$destination" ]]; then
      printf 'Empty upstream file: %s/%s\n' "$upstream_repo" "$upstream_path" >&2
      exit 1
    fi
    
    # upstream asciidoc tag markers become Bluehawk snippet markers
    sed -E -e '/^[[:blank:]]*$/s/[[:blank:]]//g' \
      -e 's%^([[:blank:]]*)(//|#)[[:blank:]]*tag::([A-Za-z0-9_.-]+)\[\][[:blank:]]*$%\1\2 :snippet-start: \3%' \
      -e 's%^([[:blank:]]*)(//|#)[[:blank:]]*end::([A-Za-z0-9_.-]+)\[\][[:blank:]]*$%\1\2 :snippet-end:%' \
      "$destination" > "$staging_dir/normalized"
    mv "$staging_dir/normalized" "$destination"
    if [[ -n "$(tail -c 1 "$destination")" ]]; then
      printf '\n' >> "$destination"
    fi
    
    if ! cmp -s "$snapshot_dir/$local_path" "$destination"; then
      changed=1
      repository_changed=1
      printf '\nChanged snapshot: %s\n' "$local_path"
      previous="$snapshot_dir/$local_path"
      [[ -f "$previous" ]] || previous=/dev/null
      { diff -u "$previous" "$destination" || [[ $? -eq 1 ]]; } | tee -a "$drift"
    fi
  done
  
  if [[ "$repository_changed" -eq 1 ]]; then
    awk -F '|' -v dir="$local_dir/" -v old="$recorded_revision" -v new="$revision" \
      '$2 == " `" dir "` " {gsub(old, new)} {print}' \
      "$staging_dir/SOURCES.md" > "$staging_dir/SOURCES.next.md"
    mv "$staging_dir/SOURCES.next.md" "$staging_dir/SOURCES.md"
  fi
done

# generate json content
printf '\nFetching fusionauth-app for JSON generation...\n'
app_zip="${FUSIONAUTH_APP_ZIP:-}"
version="${FUSIONAUTH_VERSION:-}"
if [[ -z "$app_zip" ]]; then
  version="${version:-$(pinned_fusionauth_version)}"
  app_zip="$staging_dir/app.zip"
  printf 'Downloading version %s\n' "$version"
  curl -f -L -s "https://files.fusionauth.io/products/fusionauth/${version}/fusionauth-app-${version}.zip" -o "$app_zip"
fi
mkdir -p "$staging_dir/fusionauth-app"
unzip -q "$app_zip" -d "$staging_dir/fusionauth-app"

lib_dir="$staging_dir/fusionauth-app/fusionauth-app/lib"
cp=$(find "$lib_dir" -name '*.jar' | tr '\n' ':' | sed 's/:$//')
java_classes="$staging_dir/java-classes"
mkdir -p "$java_classes"

printf 'Extracting and compiling JSON generators...\n'

# Sample Usage Data
unzip -p "$lib_dir"/fusionauth-usage-stats-common*.jar \
  io/fusionauth/usagestats/shared/resources/IngestAction-fullData-request.json \
  > "$staging_dir/json/sample-usage-data.json"

# Annotations JSON
javac -cp "$cp" -d "$java_classes" "$repo_root/scripts/java/GenerateJSONFromAnnotations.java"
java -cp "$cp:$java_classes" GenerateJSONFromAnnotations \
  "$staging_dir/json" \
  io.fusionauth.api.service.search.client.domain.documents.IndexEntity \
  io.fusionauth.api.service.search.client.domain.documents.IndexUser \
  io.fusionauth.app.Cookies \
  io.fusionauth.api.service.authentication.AuthenticationType

# API Endpoints JSON
javac -cp "$cp" -d "$java_classes" "$repo_root/scripts/java/GenerateEndpointsJSON.java"
java -cp "$cp:$java_classes" GenerateEndpointsJSON \
  "$staging_dir/json/api-endpoints.json"

# Lambda types and signatures, compared with the harness and lambdas.json by the example-lambdas tests
javac -cp "$cp" -d "$java_classes" "$repo_root/scripts/java/GenerateLambdaTypesJSON.java"
java -cp "$cp:$java_classes" GenerateLambdaTypesJSON \
  "$staging_dir/json/lambda-types.json"

# links to folder index pages need the trailing slash the generated descriptions leave out
node "$repo_root/scripts/add-index-page-slashes.mjs" "$staging_dir"/json/*.json

# Diff checking for JSON
for json_file in "${json_files[@]}"; do
  dest="$staging_dir/json/$json_file"
  prev="$json_dir/$json_file"
  
  if [[ ! -f "$dest" ]]; then
    printf 'Failed to generate %s\n' "$json_file" >&2
    exit 1
  fi
  
  # Check for meaningful (non-whitespace) drift
  if [[ ! -f "$prev" ]] || ! cmp -s <(tr -d '[:space:]' < "$prev") <(tr -d '[:space:]' < "$dest"); then
    changed=1
    changed_json+=("$json_file")
    printf '\nChanged JSON: %s\n' "$json_file"
    [[ -f "$prev" ]] || prev=/dev/null
    { diff -u "$prev" "$dest" || true; } | tee -a "$drift"
  fi
done

# theme templates: templates.json is hand-written, so report field differences instead of regenerating
theme_fields="$(javap -cp "$cp" 'io.fusionauth.domain.Theme$Templates' |
  sed -nE 's/^ *public java\.lang\.String ([A-Za-z0-9]+);$/\1/p' | LC_ALL=C sort)"
if [[ -z "$theme_fields" ]]; then
  printf 'Could not read fields from io.fusionauth.domain.Theme$Templates.\n' >&2
  exit 1
fi
documented_fields="$(node -e 'for (const t of require(process.argv[1])) console.log(t.fieldName)' "$templates_json" | LC_ALL=C sort)"
missing="$(LC_ALL=C comm -13 <(printf '%s\n' "$documented_fields") <(printf '%s\n' "$theme_fields"))"
stale="$(LC_ALL=C comm -23 <(printf '%s\n' "$documented_fields") <(printf '%s\n' "$theme_fields"))"
if [[ -n "$missing$stale" ]]; then
  changed=1
  theme_drift=1
  printf '\nChanged theme templates (edit astro/src/content/json/themes/templates.json and the template-variables pages by hand):\n'
  {
    [[ -z "$missing" ]] || sed 's/^/+ /' <<< "$missing"
    [[ -z "$stale" ]] || sed 's/^/- /' <<< "$stale"
  } | tee -a "$drift"
fi
# every page template needs a page with <ThemeTemplate field="..."> in the variables folder
unlisted="$(node -e '
const fs = require("fs");
const [json, dir] = process.argv.slice(1);
const page = fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(".mdx")).map((f) => fs.readFileSync(`${dir}/${f}`, "utf8")).join("\n");
for (const t of require(json)) if (!t.onlyAPI && !page.includes(`<ThemeTemplate field="${t.fieldName}"`)) console.log(t.fieldName);
' "$templates_json" "$template_variables_dir")"
if [[ -n "$unlisted" ]]; then
  changed=1
  theme_drift=1
  printf '\nTheme templates without a page in the template-variables folder:\n'
  sed 's/^/! /' <<< "$unlisted" | tee -a "$drift"
fi

# applies exactly what this run found; the version is unknown only when a zip was passed without one
reproduce="UPSTREAM_REVISIONS='${pins[*]}' bash scripts/fetch_external_content.sh"
[[ -z "$version" ]] || reproduce="FUSIONAUTH_VERSION=$version $reproduce"

# resolve updates
if [[ "$changed" -eq 0 ]]; then
  printf '\nAll configuration snapshots and generated JSON files match upstream.\n'
  run_locally "$reproduce"
  exit 0
fi

if [[ "$mode" == check ]]; then
  if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
    {
      printf '## External content has changed\n\n'
      printf 'Run this from the repo root, review the diff and affected guides, then open a PR:\n\n'
      printf '```bash\n%s\n```\n\n' "$reproduce"
      if [[ "$theme_drift" -eq 1 ]]; then
        printf 'Theme template fields changed. Add (+) or remove (-) entries in `astro/src/content/json/themes/templates.json` by hand, and add or remove the matching page in `astro/src/content/docs/theme/advanced-themes/template-variables/`.\n\n'
      fi
      printf '<details><summary>Diff</summary>\n\n```diff\n'
      cat "$drift"
      printf '```\n\n</details>\n'
    } >> "$GITHUB_STEP_SUMMARY"
  fi
  printf '\nExternal content has changed. No local files were modified.\n' >&2
  printf 'Run the command below, then review the diff and affected guides.\n' >&2
  run_locally "$reproduce"
  exit 1
fi

# Apply Snippets
for file in "${files[@]}"; do
  IFS='|' read -r local_path upstream_path <<< "$file"
  if ! cmp -s "$snapshot_dir/$local_path" "$staging_dir/$local_path"; then
    mkdir -p "$(dirname "$snapshot_dir/$local_path")"
    cp "$staging_dir/$local_path" "$snapshot_dir/$local_path"
  fi
done
cp "$staging_dir/SOURCES.md" "$snapshot_dir/SOURCES.md"

# Apply JSON, skipping whitespace-only changes
mkdir -p "$json_dir"
if [[ "${#changed_json[@]}" -gt 0 ]]; then
  for json_file in "${changed_json[@]}"; do
    cp "$staging_dir/json/$json_file" "$json_dir/$json_file"
  done
fi

printf '\nContent refreshed. Review the diff and affected guides before committing.\n'
run_locally "$reproduce"
if [[ "$theme_drift" -eq 1 ]]; then
  printf 'Theme template fields changed. Update astro/src/content/json/themes/templates.json and the pages in astro/src/content/docs/theme/advanced-themes/template-variables/ by hand.\n' >&2
  exit 1
fi
