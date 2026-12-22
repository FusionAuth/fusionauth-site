import fs from 'node:fs';
import path from 'node:path';
import { getReleaseCategory, getReleaseImpact, rejectBreakingFlag } from './releaseCategories';

export interface ReleaseItem {
  category: string;
  issue?: string;
  bonusIssue?: string;
  since?: string;
  resolvedIn?: string;
  viaIssue?: string;
  impact?: string;
  body: string;
}

export function categoryLabel(id: string): string {
  return getReleaseCategory(id).label;
}

export const FALLBACK_DESCRIPTION = (version: string) =>
  `Release ${version} includes bug fixes and performance updates.`;

// newest first; a prerelease such as 1.16.0-RC1 sorts below its final release
export function compareVersionsDesc(a: string, b: string): number {
  const [aBase, aPre] = a.split('-');
  const [bBase, bPre] = b.split('-');
  return bBase.localeCompare(aBase, undefined, { numeric: true })
    || Number(!!aPre) - Number(!!bPre)
    || (bPre ?? '').localeCompare(aPre ?? '', undefined, { numeric: true });
}

export const releaseUrl = (version: string) =>
  new URL(`/docs/release-notes#version-${version.replace(/\./g, '-')}`, import.meta.env.SITE).href;

// feeds get read off-site, so make root-relative md links absolute
export const absolutizeLinks = (body: string) =>
  body.replace(/\]\((\/[^)\s]*)/g, (_, path) => `](${new URL(path, import.meta.env.SITE).href}`);

// the notice that ReleaseNotesItem renders around every database migration item
let dbMigrateNotice: string | undefined;

function withDbMigrateNotice(body: string): string {
  dbMigrateNotice ??= fs.readFileSync(path.join(process.cwd(), 'src/content/releases/_db-migrate.mdx'), 'utf-8');
  return dbMigrateNotice.replace('{props.children}', body).replace(/\n{3,}/g, '\n\n').trim();
}

export function parseReleaseItems(body: string): ReleaseItem[] {
  const items: ReleaseItem[] = [];
  // match <Item attr="val" flag ...>content</Item> or <Item ... />; attrs are quoted or bare flags, no nested <Item>
  const re = /<Item((?:\s+\w+(?:=(?:"[^"]*"|'[^']*'))?)*\s*)(?:\/>|>([\s\S]*?)<\/Item>)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body)) !== null) {
    const propsStr = m[1];
    const ownBody = (m[2] ?? '').trim();
    const props: Record<string, string> = {};
    const propRe = /(\w+)(?:=(?:"([^"]*)"|'([^']*)'))?/g;
    let pm: RegExpExecArray | null;
    while ((pm = propRe.exec(propsStr)) !== null) {
      props[pm[1]] = pm[2] ?? pm[3] ?? 'true';
    }
    if (!props.category) continue;
    getReleaseCategory(props.category);
    const rawBody = absolutizeLinks(props.category === 'database-migration' ? withDbMigrateNotice(ownBody) : ownBody);
    rejectBreakingFlag(props);
    const item: ReleaseItem = { category: props.category, body: rawBody };
    if (props.issue      !== undefined) item.issue      = props.issue;
    if (props.bonusIssue !== undefined) item.bonusIssue = props.bonusIssue;
    if (props.since      !== undefined) item.since      = props.since;
    if (props.resolvedIn !== undefined) item.resolvedIn = props.resolvedIn;
    if (props.viaIssue   !== undefined) item.viaIssue   = props.viaIssue;
    if (props.impact     !== undefined) item.impact     = getReleaseImpact(props.impact).id;
    items.push(item);
  }
  return items;
}
