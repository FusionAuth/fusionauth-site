#!/bin/sh

# Docs changelog entries post to Slack, so titles lead with the subject, bodies stay true after the page changes again, and bodies stay short enough that Slack shows them whole.
# See "Docs Changelog" in CONTRIBUTING.md.
HITS=$(find astro/src/content/docs-changes -type f -name "*.mdx" ! -name "_*" -print0 \
  | xargs -0 awk -v max=300 -v since=2026-12-15 '
      # entries dated before the cap stay as Slack posted them
      function check_length() {
        if (file != "" && date >= since && length(body) > max)
          print file ": shorten the body to " max " characters or fewer, so Slack shows the whole entry; the body has " length(body)
      }
      FNR == 1 { check_length(); file = FILENAME; dashes = 0; body = ""; date = "" }
      /^---$/ { dashes++; next }
      dashes == 1 && /^date:/ { date = $2 }
      dashes == 1 && /^title:/ {
        title = substr($0, 8)
        if (title ~ /^(The|A|An) /) print FILENAME ":" FNR ": start the title with the subject, not \"The\" or \"A\": " title
        if (title ~ /`/) print FILENAME ":" FNR ": remove code formatting from the title: " title
        if (title ~ /[.!?:]$/) print FILENAME ":" FNR ": remove the ending punctuation from the title: " title
        next
      }
      dashes >= 2 && tolower($0) ~ /(^|[^a-z])now([^a-z]|$)/ { print FILENAME ":" FNR ": remove \"now\", because the page can change again: " $0 }
      # count what a reader sees: link text, not link targets or markdown syntax
      dashes >= 2 && NF { line = $0; gsub(/\]\([^)]*\)/, "]", line); gsub(/[][`*_]/, "", line); body = body (body == "" ? "" : " ") line }
      END { check_length() }
    ')

if [ -z "$HITS" ]; then
  exit 0
fi

echo "Docs changelog entries break the rules in CONTRIBUTING.md:"
echo ""
echo "$HITS"
exit 1
