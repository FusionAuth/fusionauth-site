#!/usr/bin/env node
// Adds the trailing slash to markdown links that point at folder index pages,
// which deploy as <folder>/index.html. Takes the files to rewrite as arguments.
// fetch_external_content.sh runs this on generated JSON, whose link text comes from fusionauth-app.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const redirects = fileURLToPath(new URL('../redirects.json', import.meta.url));
const indexPaths = new Set(Object.keys(JSON.parse(readFileSync(redirects, 'utf8')).indexPaths).map(k => k.replace(/\/$/, '')).filter(Boolean));

for (const file of process.argv.slice(2)) {
  const text = readFileSync(file, 'utf8');
  const fixed = text.replace(/(\]\()(\/(?:docs|articles|blog)(?:\/[\w.-]+)*)([#?)])/g, (m, lead, path, tail) => indexPaths.has(path) ? `${lead}${path}/${tail}` : m);
  if (fixed !== text) writeFileSync(file, fixed);
}
