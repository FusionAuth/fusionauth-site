#!/usr/bin/env node
// checks event reference pages + example JSON against EventType in fusionauth-java-client for the pinned release
// usage: scripts/check-event-types.mjs   (env: FUSIONAUTH_VERSION, JAVA_CLIENT_REF)
import { readFileSync, readdirSync, existsSync } from 'fs';
import { join, relative, dirname } from 'path';
import { fileURLToPath } from 'url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pagesDir = join(root, 'astro/src/content/docs/events/reference');
const jsonDir = join(root, 'astro/src/content/json/events');
const ignoredTypes = new Set(['test']);

const version = process.env.FUSIONAUTH_VERSION || readFileSync(join(root, 'fusionauth-version'), 'utf8').trim();
// patch releases often have no client tag, so fall back to the minor's .0 tag
const refs = process.env.JAVA_CLIENT_REF ? [process.env.JAVA_CLIENT_REF] : [version, version.replace(/\.\d+$/, '.0')];

async function fetchEventTypes() {
  for (const ref of refs) {
    const url = `https://raw.githubusercontent.com/FusionAuth/fusionauth-java-client/${ref}/src/main/java/io/fusionauth/domain/event/EventType.java`;
    const res = await fetch(url);
    if (res.status === 404) continue;
    if (!res.ok) throw new Error(`${url} returned ${res.status}`);
    const source = await res.text();
    const types = [...source.matchAll(/^\s*\w+\("([^"]+)"\)/gm)].map(m => m[1]);
    if (types.length === 0) throw new Error(`found no event types in ${url}`);
    console.log(`Checking event docs against fusionauth-java-client ${ref} (release ${version}), ${types.length} event types`);
    return new Set(types);
  }
  throw new Error(`fusionauth-java-client has no tag for ${refs.join(' or ')}; set JAVA_CLIENT_REF`);
}

function listPages(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return listPages(path);
    return entry.name.endsWith('.mdx') && !entry.name.startsWith('_') && entry.name !== 'index.mdx' ? [path] : [];
  });
}

const types = await fetchEventTypes();
const errors = [];
const pagesByType = new Map();

for (const page of listPages(pagesDir)) {
  const name = relative(root, page);
  const source = readFileSync(page, 'utf8');
  const eventType = source.match(/export const eventType = ['"]([^'"]+)['"]/)?.[1];
  if (!eventType) {
    errors.push(`${name}: no \`export const eventType\``);
    continue;
  }
  if (!types.has(eventType)) errors.push(`${name}: eventType '${eventType}' is not a FusionAuth event type`);
  pagesByType.set(eventType, [...(pagesByType.get(eventType) || []), name]);

  for (const [, jsonFile] of source.matchAll(/jsonFile="([^"]+)"/g)) {
    const jsonPath = join(jsonDir, jsonFile);
    if (!existsSync(jsonPath)) {
      errors.push(`${name}: example ${relative(root, jsonPath)} does not exist`);
      continue;
    }
    const jsonType = JSON.parse(readFileSync(jsonPath, 'utf8')).event?.type;
    if (jsonType !== eventType) errors.push(`${relative(root, jsonPath)}: event.type is '${jsonType}', but ${name} documents '${eventType}'`);
  }
}

for (const [eventType, pages] of pagesByType) {
  if (pages.length > 1) errors.push(`'${eventType}' is documented on more than one page: ${pages.join(', ')}`);
}
for (const eventType of types) {
  if (!ignoredTypes.has(eventType) && !pagesByType.has(eventType)) errors.push(`'${eventType}' has no page in ${relative(root, pagesDir)}`);
}

if (errors.length) {
  console.log(`\n${errors.length} problem(s):`);
  errors.forEach(error => console.log(`  ${error}`));
  process.exit(1);
}
console.log(`All ${pagesByType.size} event pages and their example JSON match.`);
