# Docs Search Config

This folder keeps a history of the Algolia config for the fusionauth.io docs search: the `Fusionauth Docs` index and its crawler. You still change the config in the Algolia dashboard. Each day, the `Algolia config sync` action copies the live config into this folder. When anything changed, the action opens a `chore: record Algolia config changes` PR. Merge the PR to record the change. Merging changes nothing in Algolia.

The folder holds these files:

| File | Records |
|---|---|
| `index-settings.json` | Ranking, searchable attributes, typo rules, and facets. |
| `synonyms.json` | Words that match each other, such as `sso` and `single sign-on`. |
| `rules.json` | Query rules, such as pinning a page to the top for a query. |
| `crawler.json` | Which pages the crawler visits, the schedule, and the index each page goes to. |
| `crawler-functions/*.js` | The code that turns each page into search records. `crawler.json` points to these files. |

The crawler config also holds the crawler's own Algolia API key. The script never writes the key to this folder.

## Record a Change Right Away

After you change the config in the Algolia dashboard, you can record the change without waiting for the daily action:

```shell
node --env-file=.env scripts/algolia.mjs pull
```

Commit the result and open a PR. `git diff` shows what changed.

`.env` sets `CRAWLER_USER_ID` and `CRAWLER_API_KEY`. Without them, the script copies the index settings, synonyms, and rules with the public search key from `astro/src/config.ts`, and leaves the crawler files as they are. The action reads the same names from repository secrets.
## Test the Script

```shell
node --test scripts/tests/algolia.test.mjs
```

The tests run the script against a local mock of the Algolia API. The tests never contact Algolia.
