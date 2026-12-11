import {defineConfig, fontProviders} from 'astro/config';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import mdx from "@astrojs/mdx";
import { satteri } from '@astrojs/markdown-satteri';
import tailwindcss from '@tailwindcss/vite';
import indexPages from "./src/integrations/astro-index-pages/index.js";
import contentChecks from "./src/integrations/content-checks.mjs";
import llmsRoot from "./src/integrations/llms-root.mjs";
import genMarkdownPages from 'astro-better-gen-markdown-pages';
import { mermaidSSR, mermaidTitle } from 'astro-better-mermaid/satteri';
import linkChecker, { markdownLinkSyntaxChecker } from 'astro-better-link-checker';
import icon from "astro-iconset";
import { codeBlocks, shellSession } from 'astro-better-code-blocks/satteri';
import { extractedCodeSnippets } from 'astro-better-code-snippet-extractor';
import astroToc from 'astro-better-toc';
import { openapiSummary } from './src/plugins/openapi-summary.js';
import { cssPreload } from './src/plugins/css-preload.mjs';
import { headingLinks } from './src/plugins/satteri-heading-links.mjs';
import glossary from 'astro-better-glossary';
import { glossaryTerms } from 'astro-better-glossary/satteri';
import { skipLinkedImages } from 'astro-better-lightbox/satteri';
import ogImages from 'astro-better-og-images';
import { lazyConditionals, requiredProps } from './src/plugins/satteri-required-props.mjs';

// same values as PlanBlurb
const PLANS = ['licensed', 'starter', 'essentials', 'enterprise'];
const glossaryOptions = {
  file: 'src/data/glossary.json',
  path: '/docs/concepts/glossary',
  fields: ['plan'],
  linkPattern: /^(\/docs\/|https:\/\/)/,
  validateEntry: (id: string, entry: { plan?: string }) =>
    entry.plan !== undefined && !PLANS.includes(entry.plan) ? `"plan" must be one of: ${PLANS.join(', ')}` : undefined,
  help: 'See "Glossary Terms" in CONTRIBUTING.md.',
};

// the nav logo as plain SVG: no frontmatter, no class expression, white for the dark card
const ogLogo = readFileSync(new URL('./src/components/FusionAuthLogo.astro', import.meta.url), 'utf-8')
  .replace(/^---[\s\S]*?---\s*/, '')
  .replace(/\s+class=\{[^}]*\}/, '')
  .replaceAll('currentColor', '#ffffff');

// blog posts with `noindex: true` stay out of the sitemap and blog/llms.txt
const noindexBlogPaths = new Set(readdirSync(new URL('./src/content/blog/', import.meta.url))
  .filter(file => file.endsWith('.mdx') && !file.startsWith('_'))
  .filter(file => /^noindex:\s*true\s*$/m.test(readFileSync(new URL(`./src/content/blog/${file}`, import.meta.url), 'utf-8').split(/^---\s*$/m)[1] ?? ''))
  .map(file => `/blog/${file.replace(/\.mdx$/, '')}`));

// CRM pages aren't in the build, so match sitemap-io.xml paths exactly (with or without trailing slash)
const crmPaths = [...readFileSync(new URL('./public/sitemap-io.xml', import.meta.url), 'utf-8')
  .matchAll(/<loc>https:\/\/fusionauth\.io([^<]*)<\/loc>/g)]
  .map(m => m[1].trim().replace(/\/$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const crmPagePattern = new RegExp(`^(?:${crmPaths.join('|')})/?$`);

function buildSitemap() {
  let siteUrl: string;
  return {
    name: 'build-sitemap',
    hooks: {
      'astro:config:done': ({ config }: { config: { site?: string } }) => {
        siteUrl = (config.site ?? 'https://fusionauth.io').replace(/\/$/, '');
      },
      // runs after indexPages(), so folder pages already sit at <folder>/index.html
      'astro:build:done': async ({ dir, pages }: { dir: URL; pages: { pathname: string }[] }) => {
        const ioXml = await readFile(new URL('sitemap-io.xml', dir), 'utf-8');
        const ioUrls = [...ioXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].trim());

        const docUrls: string[] = [];
        for (const { pathname } of pages) {
          const p = '/' + pathname.replace(/^\/+|\/+$/g, '');
          if (p === '/404' || p.startsWith('/landing/') || p.endsWith('.md') || noindexBlogPaths.has(p)) continue;
          const isIndex = p === '/' || existsSync(new URL(p.slice(1) + '/index.html', dir));
          docUrls.push(siteUrl + (isIndex ? p.replace(/\/?$/, '/') : p));
        }

        const allUrls = [...new Set([...ioUrls, ...docUrls])].sort();
        const xml = [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
          ...allUrls.map(u => `  <url><loc>${u}</loc></url>`),
          '</urlset>',
          '',
        ].join('\n');
        await writeFile(new URL('sitemap.xml', dir), xml, 'utf-8');
      },
    },
  };
}

// build import lines from the `Name: typeof import('path').export;` entries in src/mdx-components.ts
const mdxComponentsSrc = readFileSync(new URL('./src/mdx-components.ts', import.meta.url), 'utf8');
const mdxComponentEntries = [...mdxComponentsSrc.matchAll(/^\s*(\w+): typeof import\('([^']+)'\)\.(\w+);$/gm)];
const mdxComponentLines = mdxComponentsSrc.match(/type Components = \{\n([\s\S]*?)\n\};/)?.[1].split('\n').filter(line => line.trim()) ?? [];
if (mdxComponentLines.length === 0 || mdxComponentEntries.length !== mdxComponentLines.length) {
  throw new Error(`[mdx-component-importer] src/mdx-components.ts has ${mdxComponentLines.length} lines in Components but ${mdxComponentEntries.length} match \`Name: typeof import('path').export;\``);
}
const mdxComponentImports = mdxComponentEntries.map(([, name, path, exp]) => exp === 'default'
  ? `import ${name} from '${path}';`
  : `import { ${exp === name ? name : `${exp} as ${name}`} } from '${path}';`,
).join('\n') + '\n\n';

// inject imports into MDX source before the MDX compiler runs, so that component
// references compile to direct variable lookups rather than _components map lookups
const mdxComponentImporter = () => ({
  name: 'mdx-component-importer',
  enforce: 'pre' as const,
  transform(code: string, id: string) {
    if (!id.endsWith('.mdx')) return;

    // build identifier -> source map for existing imports
    const declaredMap = new Map<string, string>();
    const importRe = /^import\s+(?:\{([^}]+)\}|(\w+))\s+from\s+['"]([^'"]+)['"]/gm;
    let m: RegExpExecArray | null;
    while ((m = importRe.exec(code)) !== null) {
      const src = m[3];
      if (m[2]) {
        declaredMap.set(m[2], src);
      } else {
        m[1].split(',').forEach(s => {
          const name = s.trim().split(/\s+as\s+/).pop()?.trim();
          if (name) declaredMap.set(name, src);
        });
      }
    }

    // skip or error per-line depending on whether the conflict is the same source
    const linesToInject = mdxComponentImports.split('\n').filter(line => {
      if (!line.startsWith('import')) return true;
      const nm = line.match(/^import\s+(?:\{([^}]+)\}|(\w+))\s+from\s+['"]([^'"]+)['"]/);
      if (!nm) return true;
      const name = nm[2] ?? nm[1]?.trim().split(/\s+as\s+/).pop()?.trim();
      const autoSrc = nm[3];
      if (!name || !declaredMap.has(name)) return true;

      const fileSrc = declaredMap.get(name)!;
      // same source if exact match or relative path ending in the same file
      const isSameSrc = fileSrc === autoSrc || fileSrc.endsWith('/' + autoSrc.split('/').pop()!);
      if (isSameSrc) {
        throw new Error(
          `[mdx-component-importer] Redundant import in ${id}\n` +
          `  \`${name}\` is auto-imported — remove the explicit import.`
        );
      }
      // different component happens to share the name: skip injection, file's import wins
      return false;
    });

    const injected = linesToInject.join('\n');
    const frontmatter = code.match(/^---[\s\S]*?---[ \t]*\n/);
    if (frontmatter) {
      return code.slice(0, frontmatter[0].length) + injected + code.slice(frontmatter[0].length);
    }
    return injected + code;
  }
});

const lightboxProvider = () => ({
  name: 'mdx-lightbox-provider',
  enforce: 'post' as const,
  transform(code: string, id: string) {
    if (!id.endsWith('.mdx')) return;
    // satteri appends the layout import; hoist it so layout CSS loads first, as with unified
    const layoutImport = code.match(/^import \{ jsx as __astro_layout_jsx__ \} from 'astro\/jsx-runtime';\nimport __astro_layout_component__ from .*;$/m);
    if (layoutImport) code = `${layoutImport[0]}\n${code.replace(layoutImport[0], '')}`;
    code = `import _LightboxImage from "astro-better-lightbox/LightboxImage.astro";\n${code}`;
    code = code.replace(
      "components: { Fragment: _Fragment, ...props.components, },",
      "components: { Fragment: _Fragment, img: _LightboxImage, ...props.components, },"
    );
    return code;
  }
});

const config = defineConfig({
  build: {
    format: 'file',
    concurrency: 12,
  },
  // inter from the npm version pinned in package.json (no build-time download); latin subset, as fontsource served
  fonts: [{
    provider: fontProviders.local(),
    name: 'Inter',
    cssVariable: '--font-inter-var',
    options: {
      variants: (['normal', 'italic'] as const).map((style) => ({
        src: [`@fontsource-variable/inter/files/inter-latin-standard-${style}.woff2`],
        weight: '100 900',
        style,
        display: 'swap',
        unicodeRange: ['U+0000-00FF', 'U+0131', 'U+0152-0153', 'U+02BB-02BC', 'U+02C6', 'U+02DA', 'U+02DC', 'U+0304', 'U+0308', 'U+0329', 'U+2000-206F', 'U+20AC', 'U+2122', 'U+2191', 'U+2193', 'U+2212', 'U+2215', 'U+FEFF', 'U+FFFD'],
      })),
    },
  }],
  vite: {
    plugins: [
      tailwindcss(),
      mdxComponentImporter(),
      lightboxProvider(),
      lazyConditionals(),
      cssPreload(),
    ],
    build: {
      chunkSizeWarningLimit: 700,
      rollupOptions: {
        output: {
          // Vite names the Tailwind bundle after a leaf component (Kapa); use a stable descriptive name instead.
          assetFileNames: (info) =>
            info.names?.some(n => n === 'Kapa.css') ? '_astro/styles.[hash][extname]' : '_astro/[name].[hash][extname]',
        },
      },
    },
    cacheDir: '.vite-cache',
    // example apps here have tsconfigs extending packages this site doesn't install, which breaks the dep scan
    optimizeDeps: { entries: ['!src/generated-code-snippets/**'] },
    ssr: {
      // svgdom and mermaid are Node-only SSR packages used in remark plugins;
      // externalizing them prevents Vite from bundling them and breaking dynamic imports.
      external: ['svgdom', 'mermaid'],
    },
  },
  integrations: [
    contentChecks(),
    glossary(glossaryOptions),
    ogImages({
      route: '/img/og/pages',
      siteName: 'FusionAuth',
      wordmark: [{ text: 'Fusion' }, { text: 'Auth', color: '#f58320' }],
      logo: ogLogo,
      footer: 'fusionauth.io',
      colors: { background: '#0f172a', label: '#f58320', bar: '#f58320' },
    }),
    extractedCodeSnippets({
      plugin: 'bluehawk-languages.js',
      // Step 7 displays snippets from a Playwright spec in tests/.
      // Exclude docs-only test runners without hiding that source file.
      ignore: [
        'node_modules', 'vendor', '.gitignore', '.DS_Store',
        'package*.json', '*.lock', 'repositoryUrl.txt',
        'frontend_steps/**/.angular/',
        'tests/test.sh', 'LICENSE', 'SECURITY.md', 'publishGithubDirectory.txt',
      ],
      // same state export-extractedcode.sh publishes to the artifact repos
      state: 'published',
    }),
    icon(),
    mdx({
      syntaxHighlight: false,
      processor: satteri({
        mdastPlugins: [
          mermaidTitle(),       // inserts title nodes before we transform code blocks
          mermaidSSR({ lightbox: true }), // replaces mermaid blocks with pre-rendered SVGs that open in a lightbox
          shellSession(),
          glossaryTerms(glossaryOptions),
          requiredProps(),
        ],
        hastPlugins: [
          skipLinkedImages(), // an image that's a link opens the link, not a lightbox
          codeBlocks({ excludeLangs: ['mermaid'] }),
          headingLinks({
            content: '#',
            properties: {
              title: 'link to header',
              ariaLabel: 'Anchor',
              class: 'anchor-link !border-b-0 !no-underline ml-2 opacity-0 group-hover:opacity-100'
            },
            headingProperties: {
              class: 'group articleHeading'
            }
          }),
        ],
        features: { smartPunctuation: false },
      })
    }),
    indexPages(),
    buildSitemap(),
    // list API fields in On this page, except on pages with more than 75, such as the Users and Tenants APIs
    astroToc({ articleSelector: ['article.fusion-article section', 'article.fusion-article', 'article', 'main'], maxFields: 75 }),
    genMarkdownPages({
      pageFilter: (url) => !url.startsWith('/articles/') && url !== '/articles.md' && !url.startsWith('/blog/'),
      // the download widget is an iframe for the marketing site, not a docs page
      indexFilter: (url) => (url.startsWith('/docs/') || url === '/docs.md') && !url.startsWith('/docs/download-widget'),
      categorize: (url) => {
        if (url === '/docs.md') return 'overview';
        const seg = url.split('/')[2]?.replace(/\.md$/, '') ?? '';
        return seg || 'overview';
      },
      formatCategoryName: (key) => {
        const lower = key.toLowerCase();
        if (lower === 'sdks') return 'SDKs';
        if (lower === 'api') return 'API';
        if (lower === 'apis') return 'APIs';
        if (lower === 'quickstarts') return 'QuickStarts';
        if (lower === 'ciam') return 'CIAM';
        if (lower === 'oauth') return 'OAuth';
        return key.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      },
      sortCategories: (names) => names.sort((a, b) => {
        if (a === 'Get Started') return -1;
        if (b === 'Get Started') return 1;
        return a.localeCompare(b);
      }),
      llmsTxtPath: 'docs/llms.txt',
      llmsTxtTitle: 'FusionAuth Documentation',
      llmsTxtDescription: 'Comprehensive documentation for FusionAuth CIAM, APIs, QuickStarts, and custom integrations. The [OpenAPI specification](https://fusionauth.io/docs/openapi.yaml) describes the REST APIs in machine-readable form.',
      trimTitleSuffix: ' | FusionAuth Docs',
      spokesDir: 'docs',
      inlineCategories: ['Overview'],
    }),
    genMarkdownPages({
      pageFilter: (url) => url.startsWith('/articles/') || url === '/articles.md',
      indexFilter: (url) => url.startsWith('/articles/') || url === '/articles.md',
      categorize: (url) => {
        if (url === '/articles.md') return 'overview';
        return url.split('/')[2]?.replace(/\.md$/, '') || 'overview';
      },
      formatCategoryName: (key) => {
        const lower = key.toLowerCase();
        if (lower === 'ai') return 'AI';
        if (lower === 'ciam') return 'CIAM';
        if (lower === 'oauth') return 'OAuth';
        if (lower === 'gaming-entertainment') return 'Gaming & Entertainment';
        if (lower === 'login-authentication-workflows') return 'Login & Authentication';
        return key.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      },
      sortCategories: (names) => names.sort((a, b) => {
        if (a === 'Overview') return -1;
        if (b === 'Overview') return 1;
        return a.localeCompare(b);
      }),
      docsIndexUrl: 'https://fusionauth.io/docs/llms.txt',
      llmsTxtPath: 'articles/llms.txt',
      llmsTxtTitle: 'FusionAuth Articles',
      llmsTxtDescription: 'In-depth articles on CIAM, authentication, OAuth, and identity management from the FusionAuth team. For technical API and integration documentation, see the [FusionAuth Docs index](https://fusionauth.io/docs/llms.txt).',
      trimTitleSuffix: ' | FusionAuth Articles',
      spokesDir: 'articles',
      inlineCategories: ['Overview'],
    }),
    genMarkdownPages({
      pageFilter: (url) => url.startsWith('/blog/'),
      // Exclude pagination (/blog/2), author, tag, category, and latest pages -- only real posts.
      indexFilter: (url) =>
        url.startsWith('/blog/') &&
        !/^\/blog\/(author|category|tag|latest)(\/|\.md$|$)/.test(url) &&
        !/^\/blog\/\d+\.md$/.test(url) &&
        !noindexBlogPaths.has(url.replace(/\.md$/, '')),
      categorize: () => 'posts',
      formatCategoryName: () => 'Posts',
      docsIndexUrl: 'https://fusionauth.io/docs/llms.txt',
      llmsTxtPath: 'blog/llms.txt',
      llmsTxtTitle: 'FusionAuth Blog',
      llmsTxtDescription: 'News, tutorials, comparisons, and technical content from the FusionAuth team. For technical API and integration documentation, see the [FusionAuth Docs index](https://fusionauth.io/docs/llms.txt).',
      trimTitleSuffix: ' | FusionAuth Blog',
    }),
    // after genMarkdownPages, which writes the docs.md and spoke files this reads
    llmsRoot(),
    openapiSummary(),
    // only run link validators when not in a preview/deploy build
    process.env.PROD !== 'true' && markdownLinkSyntaxChecker(),
    process.env.PROD !== 'true' && linkChecker({
      failOnBrokenLinks: true,
      // folder index pages deploy as <folder>/index.html, so links to them need the trailing slash
      trailingSlash: 'directory',
      verbose: false,
      // Pages whose content we don't want to crawl (URL path, prefix string or RegExp)
      excludeSourcePages: [
        '/landing/',
        // Generated from external API; some old versions have no release notes entry
        '/direct-download',
      ],
      // Destinations to skip checking (normalized root-relative path, prefix string or RegExp)
      excludeDestinations: [
        // Routes that only exist at runtime (auth, Flask examples in code blocks)
        '/login', '/logout', '/register', '/user/login', '/user/logout',
        // separate apps on fusionauth.io, prefix match
        '/community/forum', '/permify-docs',
        crmPagePattern,
      ],
    })
  ],
  site: process.env.SITE_URL || 'https://fusionauth.io/',
});

export default config;
