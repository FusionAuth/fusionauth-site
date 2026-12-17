# Docs Search Config

This folder is the source of truth for the Algolia crawler that builds the fusionauth.io docs search (the `Fusionauth Docs` index). A merge to `main` that changes this folder deploys the folder to the crawler. Changes made to the prod crawler in the Algolia dashboard get overwritten by the next deploy, so use the dashboard and the staging crawler for testing only.

| File | Holds |
|---|---|
| `crawler.json` | Which pages the crawler visits, the schedule, the index each page goes to, and the settings for a new index. |
| `crawler-functions/*.js` | The code that turns each page into search records. `crawler.json` points to these files. |

The crawler config also holds the crawler's own Algolia API key. The script never writes the key to this folder or sends the key to Algolia.

The index settings, synonyms, and rules aren't in this folder. Change those in the Algolia dashboard.

A deploy replaces each top-level key in `crawler.json`, such as `actions`, with the value in this folder. When you delete a whole top-level key from `crawler.json`, delete the key in the dashboard too, because a deploy leaves keys it doesn't send.

## Change the Crawler

1. Edit the files in this folder.
1. Try the change on the staging crawler. See [Test on Staging](#test-on-staging).
1. Open a PR. The `Search config plan` check shows the diff against the live crawler config.
1. Merge. The `Search config deploy` action writes the change to the crawler.
1. Run the `Search reindex` action, so that search results use the change now instead of at the next scheduled crawl. Search keeps serving the old records until the crawl ends.

When a change also needs a site change, such as a new section in the search box, put both in the same PR. Run the reindex after the site deploy finishes.

## Commands

Set `CRAWLER_USER_ID` and `CRAWLER_API_KEY` in `.env`. Both values are on the [crawler settings page](https://crawler.algolia.com/admin/user/settings).

| Command | Does |
|---|---|
| `node --env-file=.env scripts/algolia.mjs plan` | Shows what a deploy would change. Changes nothing. |
| `node --env-file=.env scripts/algolia.mjs deploy` | Writes this folder to the crawler. |
| `node --env-file=.env scripts/algolia.mjs reindex` | Crawls the site again, and waits until the crawl ends. |
| `node --env-file=.env scripts/algolia.mjs test-url <url>` | Shows the records that this folder makes for one page. Changes nothing. |
| `node --env-file=.env scripts/algolia.mjs pull` | Copies the live prod crawler config into this folder. |

## Test on Staging

Add `--staging` to `plan`, `deploy`, `reindex`, or `test-url` to use the staging crawler. The script points every index name in this folder at the `Fusionauth Docs Staging` index, so a staging deploy never writes to the prod index:

```shell
node --env-file=.env scripts/algolia.mjs deploy --staging
node --env-file=.env scripts/algolia.mjs reindex --staging
```

To search the staging index from a local site, start the dev server with `PUBLIC_ALGOLIA_INDEX='Fusionauth Docs Staging'`.

## Test the Script

```shell
node --test scripts/tests/algolia.test.mjs
```

The tests run the script against a local mock of the Algolia crawler API. The tests never contact Algolia.
