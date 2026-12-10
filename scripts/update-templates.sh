#!/usr/bin/env bash

# Refreshes the default email, message, and theme templates from the FusionAuth release pinned in fusionauth-version.
#
# The email and message templates ship inside fusionauth-app's jar, and the theme templates ship
# in the zip's web/templates. This downloads the release zip, pulls out the .ftl files, copies
# them into astro/extractedcode/templates-<kind>, checks that every template is still referenced
# by a docs page, and reports whether anything meaningful changed.
#
# web/templates also holds pages that no Theme field covers, so the themes kind copies only the
# files the docs reference. scripts/fetch_external_content.sh catches new theme templates.
#
# It does not commit or open a PR. A non-zero exit means a human needs to look.
#
# Usage:
#   scripts/update-templates.sh email
#   scripts/update-templates.sh messengers
#   scripts/update-templates.sh themes
#   scripts/update-templates.sh all
#   scripts/update-templates.sh all --dry-run     # leave the repo untouched
#
# Environment:
#   FUSIONAUTH_VERSION    Version to pull. Defaults to the release in fusionauth-version.
#   FUSIONAUTH_APP_ZIP    Path to an already-downloaded release zip, to skip the ~83MB
#                         download while iterating locally.
#   GITHUB_STEP_SUMMARY   When set, a summary is appended to it.
#
# Exit codes:
#   0  templates are current, nothing to do
#   1  something failed (download, extraction, or an undocumented template)
#   2  templates changed meaningfully; commit the result and open a PR

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$REPO_ROOT"
source "$SCRIPT_DIR/lib/run-locally.sh"

DRY_RUN=0
KINDS=()

for arg in "$@"; do
	case "$arg" in
		--dry-run) DRY_RUN=1 ;;
		email) KINDS+=("email") ;;
		messengers) KINDS+=("messengers") ;;
		themes) KINDS+=("themes") ;;
		all) KINDS=("email" "messengers" "themes") ;;
		-h|--help)
			sed -n '3,31p' "$0" | sed 's/^# \{0,1\}//'
			exit 0
			;;
		*)
			echo "Unknown argument: $arg" >&2
			echo "Usage: update-templates.sh [email|messengers|themes|all] [--dry-run]" >&2
			exit 1
			;;
	esac
done

if [ "${#KINDS[@]}" -eq 0 ]; then
	echo "Usage: update-templates.sh [email|messengers|themes|all] [--dry-run]" >&2
	exit 1
fi

# kind -> directory inside the jar, destination, and the docs page to add new templates to
jar_dir_for() {
	case "$1" in
		email) echo "emails" ;;
		messengers) echo "messages" ;;
	esac
}
dest_for() {
	case "$1" in
		email) echo "astro/extractedcode/templates-email" ;;
		messengers) echo "astro/extractedcode/templates-messengers" ;;
		themes) echo "astro/extractedcode/templates-themes" ;;
	esac
}
reference_page_for() {
	case "$1" in
		email) echo "a page in astro/src/content/docs/email/template-reference/" ;;
		messengers) echo "a page in astro/src/content/docs/messengers/template-reference/" ;;
		themes) echo "a page in astro/src/content/docs/theme/advanced-themes/template-reference/" ;;
	esac
}
# templates to compare, as paths relative to the kind's source dir
release_files_for() {
	case "$1" in
		# the jar nests some templates (emails/internal); only the top level is documented
		email|messengers) (cd "$2" && find . -maxdepth 1 -name '*.ftl' | sed 's#^\./##') ;;
		themes) grep -rhoE 'templates-themes/[A-Za-z0-9_./-]+\.ftl' astro/src/content/docs | sed 's#^templates-themes/##' | sort -u ;;
	esac
}
repo_files_for() {
	case "$1" in
		email|messengers) (cd "$2" && find . -maxdepth 1 -name '*.ftl' | sed 's#^\./##') ;;
		themes) [ -d "$2" ] && (cd "$2" && find . -name '*.ftl' | sed 's#^\./##') ;;
	esac
}

# ── Fetch ─────────────────────────────────────────────────────────────────────

VERSION="${FUSIONAUTH_VERSION:-}"
if [ -z "$VERSION" ]; then
	source "$REPO_ROOT/scripts/lib/fusionauth-version.sh"
	VERSION=$(pinned_fusionauth_version) || exit 1
fi
echo "FusionAuth version: $VERSION"

WORK_DIR=$(mktemp -d /tmp/fusionauth-templates.XXXXXX)
trap 'rm -rf "$WORK_DIR"' EXIT

if [ -n "${FUSIONAUTH_APP_ZIP:-}" ]; then
	echo "Using existing zip: $FUSIONAUTH_APP_ZIP"
	ZIP="$FUSIONAUTH_APP_ZIP"
else
	ZIP="$WORK_DIR/fusionauth-app.zip"
	echo "Downloading fusionauth-app-${VERSION}.zip"
	curl -f -L "https://files.fusionauth.io/products/fusionauth/${VERSION}/fusionauth-app-${VERSION}.zip" \
		-o "$ZIP" || { echo "ERROR: download failed" >&2; exit 1; }
fi

EXTRACTED="$WORK_DIR/templates"
mkdir -p "$EXTRACTED"
for kind in "${KINDS[@]}"; do
	if [ "$kind" = "themes" ]; then
		unzip -q -o "$ZIP" 'fusionauth-app/web/templates/*' -d "$WORK_DIR" || {
			echo "ERROR: could not extract web/templates from the zip" >&2
			exit 1
		}
		continue
	fi
	# only the app jar is needed, not the whole distribution
	if ! ls "$WORK_DIR"/fusionauth-app/lib/fusionauth-app*.jar > /dev/null 2>&1; then
		unzip -q -o "$ZIP" 'fusionauth-app/lib/fusionauth-app*.jar' -d "$WORK_DIR" || {
			echo "ERROR: could not extract the app jar from the zip" >&2
			exit 1
		}
	fi
	jar_dir=$(jar_dir_for "$kind")
	(cd "$EXTRACTED" && unzip -q -o "$WORK_DIR"/fusionauth-app/lib/fusionauth-app*.jar "${jar_dir}/*.ftl") || {
		echo "ERROR: no ${jar_dir}/*.ftl found in the jar" >&2
		exit 1
	}
done

# ── Compare and copy ─────────────────────────────────────────────────────────

status=0
summary=""

for kind in "${KINDS[@]}"; do
	jar_dir=$(jar_dir_for "$kind")
	dest=$(dest_for "$kind")
	page=$(reference_page_for "$kind")
	src="$EXTRACTED/$jar_dir"
	[ "$kind" = "themes" ] && src="$WORK_DIR/fusionauth-app/web/templates"

	echo ""
	echo "=== $kind ==="

	files=()
	while IFS= read -r f; do files+=("$f"); done < <(release_files_for "$kind" "$src")
	echo "${#files[@]} template(s) to compare"

	# a theme page that embeds a template the release no longer ships
	gone=()
	for f in ${files[@]+"${files[@]}"}; do
		[ -f "$src/$f" ] || gone+=("$f")
	done
	if [ "${#gone[@]}" -ne 0 ]; then
		echo "ERROR: these $kind templates are referenced by the docs but not in the release:" >&2
		printf '  %s\n' "${gone[@]}" >&2
		status=1
		summary+="## $kind templates are gone from the release"$'\n\n'
		for g in "${gone[@]}"; do summary+="- \`$g\`"$'\n'; done
		summary+=$'\n'
		continue
	fi

	added=()   # in the release, not in the repo
	removed=() # in the repo, no longer in the release
	for f in ${files[@]+"${files[@]}"}; do
		[ -f "$dest/$f" ] || added+=("$f")
	done
	while IFS= read -r f; do
		[ -f "$src/$f" ] || removed+=("$f")
	done < <(repo_files_for "$kind" "$dest")

	[ "${#added[@]}" -ne 0 ] && printf '  new in release: %s\n' "${added[@]}"
	[ "${#removed[@]}" -ne 0 ] && printf '  no longer in release: %s\n' "${removed[@]}"

	# full proposed change, built from the files so new (untracked) templates show up too
	kind_diff=""
	for filename in ${added[@]+"${added[@]}"}; do
		kind_diff+="$(diff -u --label "/dev/null" --label "$dest/$filename" /dev/null "$src/$filename")"$'\n'
	done
	for filename in ${removed[@]+"${removed[@]}"}; do
		kind_diff+="$(diff -u --label "$dest/$filename" --label "/dev/null" "$dest/$filename" /dev/null)"$'\n'
	done

	# Compare the release against the repo before copying anything. Detection is done
	# on the files rather than with `git diff`, which reports nothing for an untracked
	# file -- and a template that is new in a release is exactly that in a fresh
	# checkout, so a git-based check would stay silent on the case this job exists for.
	changed=0
	whitespace_only=1
	[ "${#added[@]}" -ne 0 ] && changed=1 && whitespace_only=0
	[ "${#removed[@]}" -ne 0 ] && changed=1 && whitespace_only=0
	for filename in ${files[@]+"${files[@]}"}; do
		[ -f "$dest/$filename" ] || continue
		if ! diff -q "$dest/$filename" "$src/$filename" > /dev/null 2>&1; then
			changed=1
			echo "  content differs: $filename"
			kind_diff+="$(diff -u --label "$dest/$filename" --label "$dest/$filename" "$dest/$filename" "$src/$filename")"$'\n'
			if ! diff -qw "$dest/$filename" "$src/$filename" > /dev/null 2>&1; then
				whitespace_only=0
			fi
		fi
	done

	if [ "$changed" -eq 0 ]; then
		echo "  no changes"
		continue
	fi

	if [ "$whitespace_only" -eq 1 ]; then
		echo "  whitespace-only changes, skipping"
		continue
	fi

	echo ""
	printf '%s' "$kind_diff"

	if [ "$DRY_RUN" -eq 1 ]; then
		status=2
		continue
	fi

	for filename in "${files[@]}"; do
		mkdir -p "$(dirname "$dest/$filename")"
		cp "$src/$filename" "$dest/$filename"
	done

	# Every template must be rendered by an <ExtractedCode> somewhere in the docs, so a
	# template added upstream cannot land undocumented.
	missing=()
	while IFS= read -r filename; do
		if ! grep -rqF "$(basename "$dest")/$filename" astro/src/content/docs; then
			missing+=("$filename")
		fi
	done < <(repo_files_for "$kind" "$dest")
	if [ "${#missing[@]}" -ne 0 ]; then
		echo "ERROR: these $kind templates are not referenced by any docs page:" >&2
		printf '  %s\n' "${missing[@]}" >&2
		echo "" >&2
		echo "Add <ExtractedCode src=\"$(basename "$dest")/<file>\" lang=\"ftl\" /> for each, in" >&2
		echo "$page" >&2
		status=1
		summary+="## $kind templates are undocumented"$'\n\n'
		summary+="These templates ship with FusionAuth but no docs page renders them:"$'\n\n'
		for m in "${missing[@]}"; do summary+="- \`$m\`"$'\n'; done
		summary+=$'\n'"Add an \`<ExtractedCode>\` for each in \`$page\`."$'\n\n'
		continue
	fi

	echo "  meaningful changes detected"
	git --no-pager diff --stat -- "$dest/" 2>/dev/null || true
	status=2
	summary+="## $kind templates have new content"$'\n\n'
	summary+="<details><summary>Diff</summary>"$'\n\n'
	summary+='```diff'$'\n'"$kind_diff"'```'$'\n'
	summary+="</details>"$'\n\n'
done

if [ -n "$summary" ] && [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
	printf '%s' "$summary" >> "$GITHUB_STEP_SUMMARY"
fi

echo ""
case "$status" in
	0) echo "Templates are current." ;;
	2) echo "Templates changed. Commit the result and open a PR." ;;
	*) echo "Failed. See the errors above." >&2 ;;
esac

# applies the changes, so --dry-run is left out
kinds_arg="${KINDS[*]}"
[ "${#KINDS[@]}" -eq 3 ] && kinds_arg=all
run_locally "FUSIONAUTH_VERSION=$VERSION scripts/update-templates.sh $kinds_arg"
exit "$status"
