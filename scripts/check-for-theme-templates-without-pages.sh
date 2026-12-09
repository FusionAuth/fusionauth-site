#!/bin/sh

# every page template in templates.json needs a <ThemeTemplate field="..."> page
HITS=$(node -e '
const fs = require("fs");
const dir = "astro/src/content/docs/theme/advanced-themes/template-variables";
const pages = fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(".mdx")).map((f) => fs.readFileSync(dir + "/" + f, "utf8")).join("\n");
for (const t of require("./astro/src/content/json/themes/templates.json")) if (!t.onlyAPI && !pages.includes("<ThemeTemplate field=\"" + t.fieldName + "\"")) console.log(t.fieldName);
') || exit 1

if [ -z "$HITS" ]; then
  exit 0
fi

echo "Found theme templates in astro/src/content/json/themes/templates.json without a page in astro/src/content/docs/theme/advanced-themes/template-variables/:"
echo ""
echo "$HITS"
exit 1
