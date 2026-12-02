#!/usr/bin/env bash

# Regenerates every screenshot and reports whether any of them meaningfully changed.
#
# The old weekly job decided with `git diff`, a byte comparison, so PNG encoding noise or a
# single antialiased pixel looked the same as a redesigned page. This keeps the previous
# images as a baseline, regenerates, then compares pixels with a tolerance. Anything within
# tolerance is reverted to the committed version so it does not churn the repo.
#
# Usage:
#   scripts/refresh-screenshots.sh                      # regenerate and compare
#   scripts/refresh-screenshots.sh --threshold 0.005    # looser tolerance
#   scripts/refresh-screenshots.sh --compare-only       # skip capture, compare what is there
#   scripts/refresh-screenshots.sh --filter api-key     # regenerate only matching screenshots
#   scripts/refresh-screenshots.sh --shards 4           # capture in 4 parallel shards
#   scripts/refresh-screenshots.sh --capture-log capture.log [--capture-failed]
#                                       # compare images captured elsewhere, e.g. by CI shard jobs
#
# Requires Docker and the screenshot CLI (npm ci in astro/screenshots). The browser runs in a
# pinned container (browserContainer in screenshot.config.mjs), so no local browser install is needed.
#
# Exit codes:
#   0  no meaningful change; the working tree is left clean
#   1  something failed; when single screenshots fail, the ones that changed stay in the tree
#   2  at least one screenshot changed beyond the tolerance; review and commit

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
SHOTS_DIR="$REPO_ROOT/astro/public/img/docs/screenshots"
DIFF_DIR="$REPO_ROOT/astro/.screenshot-diffs"

THRESHOLD=0.002
COMPARE_ONLY=0
FILTER=""
SHARDS=1
CAPTURE_LOG=""
CAPTURE_FAILED=0
while [ $# -gt 0 ]; do
	case "$1" in
		--threshold) THRESHOLD="$2"; shift 2 ;;
		--compare-only) COMPARE_ONLY=1; shift ;;
		--filter) FILTER="$2"; shift 2 ;;
		--shards) SHARDS="$2"; shift 2 ;;
		--capture-log) CAPTURE_LOG="$2"; COMPARE_ONLY=1; shift 2 ;;
		--capture-failed) CAPTURE_FAILED=1; shift ;;
		-h|--help) sed -n '3,26p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
		*) echo "Unknown argument: $1" >&2; exit 1 ;;
	esac
done

source "$SCRIPT_DIR/lib/run-locally.sh"
REPRODUCE="scripts/refresh-screenshots.sh --threshold $THRESHOLD"
# a CI capture reproduces as a full local run
[ "$COMPARE_ONLY" -eq 0 ] || [ -n "$CAPTURE_LOG" ] || REPRODUCE+=" --compare-only"
[ -z "$FILTER" ] || REPRODUCE+=" --filter $(printf '%q' "$FILTER")"
[ "$SHARDS" -eq 1 ] || REPRODUCE+=" --shards $SHARDS"
# licensed-feature screenshots read the key from the environment, so it never goes in the printed command
report() {
	run_locally "$REPRODUCE"
	[ -z "${FUSIONAUTH_LICENSE_KEY:-}" ] || echo "Export FUSIONAUTH_LICENSE_KEY first to capture the licensed-feature screenshots too."
}
trap report EXIT

if [ ! -d "$SHOTS_DIR" ]; then
	echo "ERROR: $SHOTS_DIR does not exist" >&2
	exit 1
fi

BASELINE=$(mktemp -d /tmp/screenshots-baseline.XXXXXX)
trap 'rm -rf "$BASELINE"; report' EXIT
if [ "$COMPARE_ONLY" -eq 1 ]; then
	# the working tree already has the new images
	git -C "$REPO_ROOT" archive HEAD astro/public/img/docs/screenshots | tar -x -C "$BASELINE" --strip-components=5
else
	cp "$SHOTS_DIR"/*.png "$BASELINE"/ 2>/dev/null
fi
if [ -n "$CAPTURE_LOG" ]; then
	cp "$CAPTURE_LOG" "$BASELINE/capture.log" || exit 1
	[ "$CAPTURE_FAILED" -eq 0 ] || capture_status=1
fi
echo "Baseline: $(ls -1 "$BASELINE" | wc -l | tr -d ' ') committed screenshot(s)"

if [ "$COMPARE_ONLY" -eq 0 ]; then
	echo "Regenerating (this starts Docker and drives a browser, so it takes a while)"
	# Removing first means a screenshot whose declaration is gone does not linger,
	# and the comparison reports it as removed. A filtered run keeps the rest, which compare as unchanged.
	[ -n "$FILTER" ] || rm -f "$SHOTS_DIR"/*.png
	capture_args=(--strict --shards "$SHARDS")
	[ -z "$FILTER" ] || capture_args+=(--filter "$FILTER")
	( cd "$REPO_ROOT/astro" && npm run screenshots -- "${capture_args[@]}" ) 2>&1 | tee "$BASELINE/capture.log"
	capture_status=${PIPESTATUS[0]}
fi

compare() {
	echo ""
	rm -rf "$DIFF_DIR"
	node "$REPO_ROOT/scripts/compare-screenshots.mjs" \
		--baseline "$BASELINE" \
		--candidate "$SHOTS_DIR" \
		--threshold "$THRESHOLD" \
		--revert-within-tolerance \
		--out "$DIFF_DIR"
}

if [ "${capture_status:-0}" -ne 0 ]; then
	echo "ERROR: capture failed" >&2
	# the CLI logs "  [i/n] <name> ... FAILED after <t>s: <error>" as each screenshot fails, after a "[shard i/n] " prefix when sharded, so a killed capture has them too
	failed=$(sed -n 's/^\(\[shard [0-9]*\/[0-9]*\] \)\{0,1\}  \[[0-9]*\/[0-9]*\] \([^ ]*\) \.\.\. FAILED after [0-9.]*s: \(.*\)$/\2\t\3/p' "$BASELINE/capture.log")
	if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
		{
			printf '## Screenshot capture failed\n\n'
			if [ -n "$failed" ]; then
				printf '| Screenshot | Error |\n|------------|-------|\n'
				printf '%s\n' "$failed" | awk -F '\t' '{ gsub(/\|/, "\\|", $2); printf "| `%s` | %s |\n", $1, $2 }'
			else
				printf 'The capture stopped without a failed screenshot to report. See the job log.\n'
			fi
			printf '\n'
		} >> "$GITHUB_STEP_SUMMARY"
	fi
	# the failed captures are placeholders, so compare the committed images for those and report drift in the rest
	while IFS=$'\t' read -r name _; do
		[ -z "$name" ] || cp "$BASELINE/$name.png" "$SHOTS_DIR/" 2>/dev/null
	done <<< "$failed"
	if [ -z "$failed" ]; then
		echo "Restoring the committed screenshots." >&2
		rm -f "$SHOTS_DIR"/*.png
		cp "$BASELINE"/*.png "$SHOTS_DIR"/ 2>/dev/null
		exit 1
	fi
	compare
	# keep the changed captures, and restore any image a stopped shard never took
	for f in "$BASELINE"/*.png; do
		[ -e "$SHOTS_DIR/$(basename "$f")" ] || cp "$f" "$SHOTS_DIR/"
	done
	echo "" >&2
	echo "Kept the screenshots that changed. Retake the failed ones with --filter, then review $DIFF_DIR." >&2
	exit 1
fi

compare
compare_status=$?

echo ""
case "$compare_status" in
	0)
		echo "No meaningful changes. Working tree left as committed."
		exit 0
		;;
	1)
		echo "Screenshots changed. Review $DIFF_DIR, then commit the updated PNGs."
		exit 2
		;;
	*)
		echo "ERROR: comparison failed" >&2
		exit 1
		;;
esac
