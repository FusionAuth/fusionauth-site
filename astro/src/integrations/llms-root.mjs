import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { htmlToMarkdown } from 'astro-better-gen-markdown-pages';

const HIGHLIGHTS = new URL('../llms/highlights.json', import.meta.url);
const SITE_PAGES = new URL('../llms/site-pages.md', import.meta.url);
const SITEMAP_IO = new URL('../../public/sitemap-io.xml', import.meta.url);
const REDIRECTS = new URL('../../../redirects.json', import.meta.url);

// a generated .md opens with "# Title", a blank line, then the description
const readPage = (dir, path) => {
  const file = new URL(path, dir);
  if (!existsSync(file)) return null;
  const [title, , description] = readFileSync(file, 'utf-8').split('\n');
  return { title: title.replace(/^# /, '').trim(), description: description?.trim() ?? '' };
};

// where a missing highlight Id went: its redirect target, else pages with the same file name
const suggestIds = (dir, id) => {
  const { redirects = {}, redirectsByPrefix = [] } = JSON.parse(readFileSync(REDIRECTS, 'utf-8'));
  const from = `/docs/${id}`;
  const target = redirects[from] ?? redirects[`${from}/`]
    ?? redirectsByPrefix.filter(([prefix]) => from.startsWith(prefix)).map(([prefix, to]) => to + from.slice(prefix.length))[0];
  const moved = target?.startsWith('/docs/') && target.slice('/docs/'.length).replace(/[#?].*$/, '').replace(/\/$/, '');
  if (moved && existsSync(new URL(`docs/${moved}.md`, dir))) return [moved];
  const name = id.split('/').pop();
  const ids = readdirSync(new URL('docs/', dir), { recursive: true })
    .filter(file => file.endsWith('.md'))
    .map(file => file.slice(0, -'.md'.length));
  return ids.filter(other => other.split('/').pop() === name || distance(other, id) <= 2).slice(0, 3);
};

// edit distance, to catch typos such as "get-started/instal"
const distance = (a, b) => {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length];
};

const link = (title, url, description) => `- [${title}](${url})${description ? `: ${description}` : ''}`;

/** Writes the root llms.txt and .well-known/llms.txt from the docs home page, the highlights, the docs spokes, and the marketing pages. */
export default function llmsRoot() {
  let site;
  return {
    name: 'llms-root',
    hooks: {
      'astro:config:done': ({ config }) => {
        site = (config.site ?? 'https://fusionauth.io').replace(/\/$/, '');
      },
      'astro:build:done': async ({ dir, logger }) => {
        const errors = [];
        let badId = false;

        // the <section data-llms> blocks on the docs home page; the first paragraph is the summary
        const homeHtml = readFileSync(new URL('docs/index.html', dir), 'utf-8');
        const marked = [...homeHtml.matchAll(/<section data-llms[^>]*>([\s\S]*?)<\/section>/g)].map(m => m[1]);
        const [summary = '', ...rest] = marked.length
          ? htmlToMarkdown(`<body>${marked.join('\n')}</body>`, { siteUrl: site }).markdown.trim().split(/\n\n+/)
          : [];
        if (!summary) {
          errors.push('The docs home page has no <section data-llms> blocks. Wrap the text the root llms.txt copies in astro/src/content/docs/index.mdx in <section data-llms> and </section>, with a blank line inside each tag.');
        }

        const highlights = JSON.parse(readFileSync(HIGHLIGHTS, 'utf-8')).map(({ heading, pages }) => [
          `## ${heading}`,
          '',
          ...pages.map(id => {
            const page = readPage(dir, `docs/${id}.md`);
            if (page) return link(page.title, `${site}/docs/${id}.md`, page.description);
            const suggestions = suggestIds(dir, id);
            errors.push([
              `astro/src/llms/highlights.json, group "${heading}": no docs page has the Id "${id}".`,
              suggestions.length ? `  Did you mean ${suggestions.map(s => `"${s}"`).join(' or ')}?` : '  No page with a similar path exists. Remove the Id, or replace it with another page.',
            ].join('\n'));
            badId = true;
            return '';
          }).filter(Boolean),
          '',
        ].join('\n'));

        // section indexes, named by the spoke heading and described by the section's own page
        const spokes = readdirSync(new URL('docs/', dir))
          .filter(name => /^llms-.+\.txt$/.test(name))
          .map(name => {
            const slug = name.slice('llms-'.length, -'.txt'.length);
            const title = readFileSync(new URL(`docs/${name}`, dir), 'utf-8').split('\n')[0].replace(/^# /, '');
            return { title, line: link(title, `${site}/docs/${name}`, readPage(dir, `docs/${slug}.md`)?.description) };
          })
          .sort((a, b) => a.title.localeCompare(b.title))
          .map(spoke => spoke.line);

        // marketing pages must be in sitemap-io.xml, which the weekly crawl keeps in sync with the live site
        const crmPaths = new Set([...readFileSync(SITEMAP_IO, 'utf-8').matchAll(/<loc>https:\/\/fusionauth\.io([^<]*)<\/loc>/g)]
          .map(m => m[1].trim().replace(/\/$/, '') || '/'));
        const sitePages = readFileSync(SITE_PAGES, 'utf-8').trim();
        for (const [, url] of sitePages.matchAll(/\]\((https:\/\/fusionauth\.io[^)\s]*)\)/g)) {
          const path = new URL(url).pathname.replace(/\/$/, '') || '/';
          const built = path === '/' || existsSync(new URL(`${path.slice(1)}.html`, dir)) || existsSync(new URL(`${path.slice(1)}/index.html`, dir));
          if (!crmPaths.has(path) && !built) {
            errors.push(`astro/src/llms/site-pages.md links to ${url}, which is neither an Astro page nor listed in astro/public/sitemap-io.xml.\n  When the page moved, update the link. When the page is new, add the page to sitemap-io.xml too.`);
          }
        }

        if (badId) errors.push('A highlight Id is the page\'s path under astro/src/content/docs without the extension, such as "get-started/install".');
        if (errors.length) throw new Error(`Can't write the root llms.txt. Fix the following problems:\n\n${errors.join('\n\n')}\n`);

        const txt = [
          '# FusionAuth',
          '',
          `> ${summary.replace(/\n/g, ' ')}`,
          '',
          rest.join('\n\n'),
          '',
          ...highlights,
          '## Documentation Indexes',
          '',
          link('FusionAuth Documentation', `${site}/docs/llms.txt`, 'Every docs page, grouped by section.'),
          ...spokes,
          link('FusionAuth Articles', `${site}/articles/llms.txt`, 'Articles on CIAM, authentication, and OAuth.'),
          link('FusionAuth Blog', `${site}/blog/llms.txt`, 'News, tutorials, and comparisons.'),
          link('OpenAPI Specification', `${site}/docs/openapi.yaml`, 'The OpenAPI 3.0 specification for the FusionAuth REST APIs.'),
          '',
          sitePages,
          '',
        ].join('\n');

        await mkdir(new URL('.well-known/', dir), { recursive: true });
        await writeFile(new URL('llms.txt', dir), txt, 'utf-8');
        await writeFile(new URL('.well-known/llms.txt', dir), txt, 'utf-8');
        logger.info('wrote llms.txt and .well-known/llms.txt');
      },
    },
  };
}
