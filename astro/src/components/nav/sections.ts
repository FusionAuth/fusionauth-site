// the menu behind the big section title in every nav bar
export const siteSections = (current: 'Docs' | 'Articles' | 'Blog') =>
  [
    { name: 'Docs', href: '/docs/' },
    { name: 'Articles', href: '/articles/' },
    { name: 'Blog', href: '/blog/' },
  ].map(section => ({ ...section, current: section.name === current }));

// docs sections with a root get their own sidebar; the one without holds every other docs page
export const DOCS_SECTIONS = [
  { name: 'Developer Documentation', href: '/docs/', root: undefined },
  { name: 'API Reference', href: '/docs/apis/', root: 'apis' },
  { name: 'Clients', href: '/docs/sdks/', root: 'sdks' },
];

const inRoot = (id: string, root: string) => id === root || id.startsWith(`${root}/`);

// build pathnames end in .html, and folder indexes render as /docs/apis.html
export function docsSection(pathname: string) {
  const id = pathname.replace(/\.html$/, '').replace(/^\/docs\/?/, '');
  return DOCS_SECTIONS.find(section => section.root && inRoot(id, section.root)) ?? DOCS_SECTIONS.find(section => !section.root)!;
}

// entry ids under any rooted section, for the catch-all sidebar
export const inRootedSection = (id: string) => DOCS_SECTIONS.some(section => section.root && inRoot(id, section.root));
