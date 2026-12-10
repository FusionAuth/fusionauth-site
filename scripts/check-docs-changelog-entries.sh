#!/bin/sh

# Docs changelog entries post to Slack, so titles lead with the subject and bodies stay true after the page changes again.
# See "Docs Changelog" in CONTRIBUTING.md.
HITS=$(find astro/src/content/docs-changes -type f -name "*.mdx" ! -name "_*" -print0 \
  | xargs -0 awk '
      FNR == 1 { dashes = 0 }
      /^---$/ { dashes++; next }
      dashes == 1 && /^title:/ {
        title = substr($0, 8)
        if (title ~ /^(The|A|An) /) print FILENAME ":" FNR ": start the title with the subject, not \"The\" or \"A\": " title
        if (title ~ /`/) print FILENAME ":" FNR ": remove code formatting from the title: " title
        if (title ~ /[.!?:]$/) print FILENAME ":" FNR ": remove the ending punctuation from the title: " title
        next
      }
      dashes >= 2 && tolower($0) ~ /(^|[^a-z])now([^a-z]|$)/ { print FILENAME ":" FNR ": remove \"now\", because the page can change again: " $0 }
    ')

if [ -z "$HITS" ]; then
  exit 0
fi

echo "Docs changelog entries break the rules in CONTRIBUTING.md:"
echo ""
echo "$HITS"
exit 1
