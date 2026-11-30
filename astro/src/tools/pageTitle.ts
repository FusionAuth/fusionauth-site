// tab title with a per-section suffix; a title equal to the suffix, e.g. a section index, stands alone
export function pageTitle(title: string, pathname: string): string {
  const suffix = /^\/docs\/dev-tools(\/|$)/.test(pathname) ? 'FusionAuth'
    : /^\/articles(\/|$)/.test(pathname) ? 'FusionAuth Articles'
    : /^\/blog(\/|$)/.test(pathname) ? 'FusionAuth Blog'
    : 'FusionAuth Docs';
  return title === suffix ? title : `${title} | ${suffix}`;
}
