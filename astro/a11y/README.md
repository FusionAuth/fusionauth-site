# Accessibility Check

This directory holds an [axe-core](https://github.com/dequelabs/axe-core) check for WCAG 2.2 A and AA. The check loads built pages in light and dark mode, at desktop and phone widths, and reports every violation. The check exits with a non-zero status when it finds one.

The dependencies, Playwright and axe-core, live here and not in `astro/package.json`, so a site build never installs them.

## Setup

Install the dependencies and a browser once:

```shell-session
cd astro/a11y
npm install
npx playwright install chromium
```

## Run the Check

Build the site, then run the check from `astro/` with one of the following scopes:

* `--changed` checks the pages that the current branch changes compared to `main`. The check finds the pages with `scripts/get-changed-pages.mjs`, the same list as the PR preview comment. Set `BASE_REF` to compare against another ref.
* `--all` checks every built page. A full run takes a long time, so pair the scope with `--modes` or more `--workers` when you iterate.
* A list of page paths checks only those pages.

```shell-session
npm run build
npm run a11y -- --changed
npm run a11y -- --all --modes light-desktop --workers 8
npm run a11y -- /docs/apis/users/create /docs/release-notes
```

The check serves `dist` on a random local port. To check a running instance instead, such as `npm run dev` or a preview deploy, pass the base URL with `--base`.

## Options

| Option | Default | Description |
|---|---|---|
| `--max-pages` | `40` | With `--changed`, the most pages to check. Edited pages come before pages that a shared component or style affects. A change to a global style can affect most of the site. |
| `--modes` | all four | A comma-separated list from `light-desktop`, `dark-desktop`, `light-phone`, and `dark-phone`. |
| `--workers` | `4` | The number of pages that the check loads in parallel. |
| `--base` | none | The URL of a running site to check instead of `dist`. |
| `--dist` | `astro/dist` | The build directory to serve. |
| `--json` | none | A file for the full results, including every page that passed. |

The output lists each violation by page and mode, then a summary of each rule across pages.

## CI

The Shakedown build checks the pages that each PR changes, in `light-desktop` only. The Check accessibility workflow checks every page in every mode each Monday, and opens an issue when the run finds a violation. You can also run the workflow on demand for the whole site or the changed pages. Each run uploads the JSON report as an artifact.

CI runs the check in the Google Chrome that comes with the GitHub runner, so CI skips the Playwright browser download. To use an installed Chrome locally, set `A11Y_BROWSER_CHANNEL=chrome`.
