#!/usr/bin/env bash

# Publishes extractedcode directories to their external repositories.
# Loops through every directory in astro/extractedcode/, strips Bluehawk annotations, and mirrors the content to the remote repository specified in repositoryUrl.txt.
# Directories without a repositoryUrl.txt are skipped silently. If any publish fails, the script continues with the rest and exits non-zero after printing a summary.

# Environment:
#   QUICKSTART_PUBLISH_TOKEN: GitHub token with write access to the fusionauth-quickstart-* repositories.
#   EXAMPLE_PUBLISH_TOKEN: GitHub token with write access to every other external repository.
#   (A fine-grained PAT can address at most 50 repositories, so one token can't cover them all.)
# Arguments:
#   $1: The source commit SHA of the documentation repository to include in the commit message of the extractedcode repository.

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$REPO_ROOT"

if [ -z "${QUICKSTART_PUBLISH_TOKEN:-}" ] || [ -z "${EXAMPLE_PUBLISH_TOKEN:-}" ] || [ -z "${1:-}" ]; then
	echo "Usage: QUICKSTART_PUBLISH_TOKEN=<github-token> EXAMPLE_PUBLISH_TOKEN=<github-token> export-extractedcode.sh <commit-sha>" >&2
	exit 1
fi

DOCUMENTATION_COMMIT_HASH="$1"

successes=()
failures=()

publish_repo() {
	local REPOSITORY_PATH="$1"
	local RELATIVE_PATH="${REPOSITORY_PATH#astro/}"

	local CLEANED_DIR CLONED_DIR
	CLEANED_DIR=$(mktemp -d /tmp/bluehawk-processed.XXXXXX)
	CLONED_DIR=$(mktemp -d /tmp/extractedcode-repository.XXXXXX)

	local status=0
	(
		set -euo pipefail

		cd "$REPO_ROOT/astro"
		# The Start Here app's Playwright spec is part of the documented example;
		# only its docs-only test runner should be excluded from export.
		# Leading slashes anchor the patterns to the project root, so an app's own tests/ or .github/ directories still publish.
		local test_ignore="/tests"
		if [ "$(basename "$REPOSITORY_PATH")" = "example-get-started" ]; then
			test_ignore="/tests/test.sh"
		fi
		# The Claude directory scans the published plugin, and only the OpenAI ZIP reads plugin.json and mcp.json (the OpenAI manifests); the ZIP is built from this repo, so both stay here.
		local extra_ignore=()
		if [ "$(basename "$REPOSITORY_PATH")" = "fusionauth-skills" ]; then
			extra_ignore=(-i "/mcp.json" -i "/plugin.json")
		fi
		# A project opts in to publishing its .github directory (e.g. when a workflow is the example) with publishGithubDirectory.txt.
		local github_ignore=(-i "/.github")
		if [ -f "$REPO_ROOT/$REPOSITORY_PATH/publishGithubDirectory.txt" ]; then
			github_ignore=()
		fi
		npx bluehawk copy --plugin bluehawk-languages.js --state published \
			-i "/repositoryUrl.txt" \
			-i "/publishGithubDirectory.txt" \
			-i "$test_ignore" \
			${github_ignore[@]+"${github_ignore[@]}"} \
			${extra_ignore[@]+"${extra_ignore[@]}"} \
			-i "node_modules" \
			--output "$CLEANED_DIR" \
			"$RELATIVE_PATH"

		local token="$EXAMPLE_PUBLISH_TOKEN"
		case "$(basename "$PARTIAL_REMOTE_URL" .git)" in
			fusionauth-quickstart-*) token="$QUICKSTART_PUBLISH_TOKEN" ;;
		esac
		git clone "https://x-access-token:${token}@${PARTIAL_REMOTE_URL}" "$CLONED_DIR"
		cd "$CLONED_DIR"
		git checkout main
		git config user.email "github-actions[bot]@users.noreply.github.com"
		git config user.name "github-actions[bot]"
		# Keep repository-owned workflows, CODEOWNERS, and other GitHub configuration. Opted-in projects overlay theirs below.
		git rm -rf -- . ':(exclude).github' ':(exclude).github/**'
		git clean -fdxq
		cp -r "$CLEANED_DIR/." .
		git add -A
		if ! git diff --cached --quiet; then
			git commit -m "chore: update from fusionauth-site ${DOCUMENTATION_COMMIT_HASH}"
			git push origin main
		fi
	) || status=$?

	rm -rf "$CLEANED_DIR" "$CLONED_DIR"
	return $status
}

# EXTRACTEDCODE_FILTER: space-separated list of directory names to publish.
# When empty or unset, all directories are published.
EXTRACTEDCODE_FILTER="${EXTRACTEDCODE_FILTER:-}"

for LOCAL_REPOSITORY_PATH in astro/extractedcode/*/; do
	REPOSITORY_NAME=$(basename "$LOCAL_REPOSITORY_PATH")

	if [ -n "$EXTRACTEDCODE_FILTER" ]; then
		match=0
		for filter_name in $EXTRACTEDCODE_FILTER; do
			[ "$REPOSITORY_NAME" = "$filter_name" ] && match=1 && break
		done
		if [ "$match" -eq 0 ]; then
			echo "Skipping $REPOSITORY_NAME (not in filter)"
			continue
		fi
	fi

	URL_FILE="${LOCAL_REPOSITORY_PATH}repositoryUrl.txt"

	if [ ! -f "$URL_FILE" ]; then
		echo "Skipping $REPOSITORY_NAME (no repositoryUrl.txt)"
		continue
	fi

	PARTIAL_REMOTE_URL=$(tr -d '[:space:]' < "$URL_FILE")

	if publish_repo "$LOCAL_REPOSITORY_PATH"; then
		successes+=("$REPOSITORY_NAME")
	else
		echo "ERROR: Failed to publish $REPOSITORY_NAME" >&2
		failures+=("$REPOSITORY_NAME")
	fi
done

echo ""
echo "=== Publish summary ==="
if [ ${#successes[@]} -gt 0 ]; then
	printf "  Published: %s\n" "${successes[@]}"
fi
if [ ${#failures[@]} -gt 0 ]; then
	printf "  Failed:    %s\n" "${failures[@]}" >&2
	exit 1
fi
echo "All repositories published successfully."
