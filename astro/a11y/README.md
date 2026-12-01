# Accessibility Check

This directory holds an [axe-core](https://github.com/dequelabs/axe-core) check for WCAG 2.2 A and AA. The check loads each page in `pages.txt` in light and dark mode, at desktop and phone widths, and reports every violation. The check exits with a non-zero status when it finds one.

The dependencies, Playwright and axe-core, live here and not in `astro/package.json`, so a site build never installs them.

## Setup

Install the dependencies and a browser once:

```shell-session
cd astro/a11y
npm install
npx playwright install chromium
```

## Run the Check

Build the site, then run the check from `astro/`:

```shell-session
npm run build
npm run a11y
```

The check serves `dist` on a random local port. To check a running instance instead, such as `npm run dev` or a preview deploy, pass the base URL:

```shell-session
npm run a11y -- --base http://localhost:4321
```

To check other pages, pass a file with one root-relative path per line:

```shell-session
npm run a11y -- --pages my-pages.txt
```

## Choose Pages

`pages.txt` lists one page for each layout and component family, such as API reference, release notes, the glossary, plan callouts, and diagrams. When you add a layout or a component that renders on its own pages, add one of those pages to `pages.txt`.

CI runs the check in the Shakedown build after the dev build.
