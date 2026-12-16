# Contributing to the FusionAuth Docs

This guide applies to everyone who writes docs, articles, dev tools, or blog posts for FusionAuth (agents too). For building, linting, and deploying, see the [README](README.md).

## Write for the Reader

Readers come to the docs to finish a task. Every rule below serves that goal.

* Address the reader as "you". Write steps in the imperative: "Click **Save**," not "The user should click **Save**."
* Keep sentences short, with one idea per sentence. Split a sentence that chains clauses with "and", "which", or a semicolon.
* Lead with a condition that decides whether the reader acts. Write "When the Application requires PKCE, add **`code_challenge`**," not "Add **`code_challenge`** when the Application requires PKCE." A reader can then skip a step that doesn't apply. Keep a timing condition at the end when the step applies to every reader: "Turn off debug logging when you finish."
* Use active voice. Write "FusionAuth sends an email," not "An email is sent."
* Repeat the noun instead of using a pronoun. Write "The lambda runs after login," not "It runs after login." Avoid "it", "they", "this", and "these" as subjects, even when the noun is long.
* Say what happens. Skip filler such as "simply", "just", "easily", "basically", and "note that".
* State limits and requirements plainly, including the required plan or version.
* Use plain ASCII: straight quotes, straight apostrophes, and no smart punctuation.
* Use the Oxford comma: "apples, bananas, and oranges".

### Avoid AI Writing Patterns

Readers notice these patterns, and the patterns make a page read as generated. _Do not_ use the following:

* Em dashes or en dashes. Use a comma, a period, a colon, or parentheses, or (preferred) restructure the sentence for simplicity and readability.
* "It's not X, it's Y", "not just X, but Y", and other contrast setups.
* Lists of three when one example makes the point.
* Hype words: "seamless", "robust", "powerful", "leverage", "unlock", "empower", "game-changing", "cutting-edge" (like Hemingway, it's best to avoid adjectives altogether unless they _significantly_ alter the meaning of your phrase).
* Stock phrases: "dive into", "delve", "at its core", "let's unpack", "in today's world", "whether you're X or Y", "it's worth noting", "load-bearing".
* Openings that restate the title, and closings that summarize the page or say "Congratulations" or "Happy coding".
* Bold or italics for emphasis. Bold marks field names only (see [UI Elements and Code](#ui-elements-and-code)).
* Emoji.

## Structure Pages

### Give Each Page One Job

Decide what kind of page you're writing, and keep the page to that job. Link to other pages instead of mixing types.

* A tutorial teaches by building something end to end. Tutorials live in Get Started and QuickStarts.
* A how-to guide gets the reader through one task. Start with the goal and the prerequisites, then give the steps in a `<Steps>` component, then show how to confirm the result.
* A concept page explains what a feature is and how the feature behaves. Concept pages don't contain step lists.
* A reference page lists facts to look up, such as fields, options, or limits. Keep reference terse and complete.
* A section overview orients the reader and links to the pages in the section. Set `sectionIndex: true` in the overview's front matter to list the section's pages after the content. `sectionIndex` only lists pages directly in the folder, so a section whose pages all live in subfolders needs `<ChildCards depth={2} />` at the end of the body instead. Otherwise, use a `<ChildCards />` component in the body only when the list belongs mid-page.

### Put the Page Where Readers Look

The sidebar is organized by task. Put each page in the section a reader would open for that task:

* Get Started, QuickStarts, and How FusionAuth Works (`concepts`) cover learning the product.
* Authentication, Users, and Authorization cover building an integration.
* Theme, Email, and Messengers cover customizing the user experience.
* Lambdas and Events cover extending FusionAuth with code.
* Security covers protecting accounts, tokens, and clients.
* Deploy, Update, and Cloud cover running FusionAuth.
* Migrate covers moving users and data into, between, or out of FusionAuth.
* CLI covers running, syncing, configuring, and auditing instances from a terminal.
* Client Libraries and SDKs, APIs, and Developer Tools hold reference material.

Give every page one home. When a page serves two sections, link to the page from the other section. To reuse a block of content on several pages, put the block in a [shared partial](#shared-content).

When you move or rename a page, run `scripts/check-redirects.mjs` and add the redirects the script reports. See [Redirects](README.md#redirects) in the README.

## Formatting

### Titles

Each page has up to three titles, and each title serves a different reader:

* `title` appears in the sidebar, breadcrumbs, and cards. The reader already sees the enclosing folders there, so keep `title` short: `Docker` inside Deploy > Production > Install, not `Install FusionAuth with Docker`.
* `htmlTitle` is the `h1` on the page and the browser tab title. The reader may arrive from search with no sidebar context, so include the full context: `Install FusionAuth App with Docker`. The tab title adds ` | FusionAuth Docs` automatically. When you leave out `htmlTitle`, the page uses `title`.
* `markdownTitle` is the title in the markdown version of the page and in the `llms.txt` indexes that agents read. Set `markdownTitle` only when agents need a different title than people. Otherwise `llms.txt` uses `htmlTitle`, then `title`.

Write every title in title case, with no ending punctuation.

### Descriptions

The `description` appears in search results, card grids, and the page's meta description, so the description often decides whether a reader opens the page. Write one full sentence that ends with a period and names the task or topic in the reader's words. Start the sentence by page type:

* How-to guides and tutorials: "Learn how to rotate signing keys without logging users out."
* Concept pages and section overviews: "Learn about the login methods FusionAuth supports."
* API reference: "API documentation for the Users API."

Don't start with "An overview of" or "This page". Don't repeat the title word for word.

### Tags and Related Pages

The Related section at the bottom of every page comes from front matter `tags`. The section lists the four pages that share the most tags with the current page.

* Write `tags` as a comma-separated list of the words a reader would search for: `tags: passkeys, webauthn, passwordless, login, mfa`. Look at the tags on similar pages and reuse their terms, so related pages find each other.
* Never write a Related, See Also, or Further Reading section by hand. Link to a page in the text where the reader needs the page instead.
* To make sure a page always appears in the Related section, list the page ids in `relatedPinFirst`, separated by commas: `relatedPinFirst: get-started/install`. Pinned pages show first, ahead of the tag matches.

### Headings

* Write headings in title case: `Configure the Issuer`.
* Start sections at `##`, because `htmlTitle` renders as the only `h1`.
* Don't wrap long lines by hand. Use your editor's soft wrap.

### Lists

* Use an ordered list only when order matters, such as steps. Use an unordered list for options, prerequisites, and features.
* Number every ordered item `1.`, and Astro renders the real numbers. Start unordered items with `*`.
* Wrap the steps of a high-level task in the `<Steps>` component, especially the main task of a how-to guide or tutorial. `<Steps>` renders the ordered list as numbered blocks that readers can follow at a glance. Put only the ordered list inside `<Steps>`, and indent code blocks and images under their step. When partials supply the steps, put the partials inside one `<Steps>`, and the numbering continues across the partials. Leave short lists, such as a two-step aside, as a plain ordered list.
* Introduce a list with a sentence that ends in a colon.
* Don't count the items in a list introduction. Write "the following options", not "three options", because the count drifts when someone edits the list.
* Keep items parallel: all full sentences or all fragments, starting the same way.
* End an item with a period when the item is a sentence.

```plaintext
To make a smoothie:

1. Put milk and a banana in a blender.
1. Run the blender for 30 seconds.
```

### UI Elements and Code

* Field names and labels use **bold**: `Set **Issuer** to your domain.`
* Values entered into or returned from a field use `monospace`: ``Set **Relationship** to `Third-party`.``
* Navigation paths, tabs, buttons, menu items, and other non-field UI elements use the [Breadcrumb](astro/src/components/Breadcrumb.astro) component: `<Breadcrumb>Settings -> API Keys</Breadcrumb>`, `Click <Breadcrumb>Submit</Breadcrumb>.`
* Literal keys in code, files, and requests use **`bold monospace`**: ``Set **`baseUrl`** to `localhost:9011`.``
* Filenames, paths, commands, and code values use `monospace`.
* FusionAuth version numbers use `monospace`: ``Available in FusionAuth `1.63.0` and later.``
* Introduce a code block with a sentence that ends in a colon or a period.

### Links

* Link to other pages on `fusionauth.io` with a root-relative path: `[Create a User](/docs/apis/users/create)`. Don't use the domain or a relative path such as `./users`.
* When the target is a folder index page, end the path with a trailing slash: `[Users API](/docs/apis/users/)`. A folder index page is an `index.mdx` file listed in `indexPaths` in [redirects.json](redirects.json), and the site serves the page at the trailing-slash URL. Every other page takes no trailing slash. The link checker fails the build when a link breaks either rule.
* Link to RFCs and IETF drafts on `datatracker.ietf.org/doc/html`, not `tools.ietf.org` or `rfc-editor.org`: `[RFC 6749](https://datatracker.ietf.org/doc/html/rfc6749#section-4.1)`. Link to the published RFC instead of a draft when one exists.
* Make link text describe the destination. Write "see [Account Lockout](/docs/security/account-protection/account-lockout)", not "click [here](...)".
* Describe the subject first, and put the link in a separate sentence at the end. Start the sentence with what the reader gets from the link: "For other ways to reject access tokens, see [Revoking JWTs](/articles/tokens/revoking-jwts)." When nothing more specific fits, write "For more information, see [Account Lockout](/docs/security/account-protection/account-lockout)." When a link points to a list of fields, write "For a full list of fields, see the [Graph API User reference](https://developers.facebook.com/docs/graph-api/reference/user)." Don't write "See X for the fields."

### Asides

Use asides sparingly, for information that doesn't fit the flow of the page. Choose the type by the cost of missing the information:

* `note` for useful context.
* `tip` for a shortcut or a better way to do something.
* `caution` for something that can stop a task from working.
* `danger` for something that can lose data or weaken security.
* `version` for version-specific behavior.

An aside `title` can use inline markdown, such as `` title="The Docker `latest` tag is not dynamic" ``.

### Diagrams

Add a diagram whenever a subject takes more than a short paragraph to explain: a request flow between systems, a decision with several branches, or how objects relate to each other. Spatial ideas such as architecture and hierarchy deserve a diagram even when the prose is short. Write diagrams as [Mermaid](https://mermaid.js.org/) code blocks, not as images, so anyone can edit them:

````plaintext
```mermaid title="Request flow during login with FusionAuth."
sequenceDiagram
    participant App as Application
    participant FusionAuth
    App ->> FusionAuth : Redirect to the login page
    FusionAuth ->> App : Redirect back with an authorization code
```
````

* Use `sequenceDiagram` for requests and redirects between systems, and `graph` or `flowchart` for decisions, relationships, and architecture.
* Give every diagram a `title` that describes the diagram in a full sentence.
* Keep each diagram to one idea. Split a diagram that needs a legend to read.
* Explain the diagram in the surrounding text, because some readers can't see the diagram.

### Images

* Prefer generated screenshots. See [Screenshots](#screenshots).
* Add a screenshot only when the screenshot shows something the text can't. Don't repeat a screenshot of the same screen on a page, even when the pipeline generates the screenshot for free. Every image adds to the page size. Describe a later state of a screen in text, or crop to the part that changed.
* Give every image alt text that describes the content in a full sentence.
* Place an image after the text that describes the image. On field reference pages, place the screenshot before the field list.
* Use SVG when possible, or a minified PNG. Use WEBM instead of GIF: `ffmpeg -i demo.gif demo.webm`.

## Terminology

* Write "FusionAuth" in full, never abbreviated.
* Write "Admin UI" for the FusionAuth admin interface.
* Capitalize FusionAuth domain objects when you mean the FusionAuth object, especially in API docs: "The unique Id of the API Key." Use lowercase for the general idea: "the application your users log into".
* Write `Id`, not `ID` or `id`. Write UUIDs, never GUIDs, in `8-4-4-4-12` format: `631ecd9d-8d40-4c13-8277-80cedb8236e3`.
* "Log in" is the verb, "login" is the noun, and "logged in" has no hyphen.
* "Self-hosted" is the adjective and "self-hosting" is the noun. When unsure, use "self-hosted".
* Write "update" for moving to a newer FusionAuth version. Reserve "migration" for moving users or data, and for database migrations.
* Spell these names exactly as shown: .NET Core, air-gapped, Azure AD, CAPTCHA, client-side, Connector, curl, Defaults, Docker, Docker Compose, e-commerce, ECMAScript, Elasticsearch, esport, first-party, fine-grained authorization, FusionAuth Cloud, Google reCAPTCHA, hCaptcha, Identity Provider, IdP, Kickstart, macOS, multi-factor authentication, multi-tenancy, multi-tenant, Node.js, OAuth, OAuth2, one-time password, private-labeled, re-authentication, self-service, server-side, Spring Boot, third-party, two-factor, UserInfo, WebAuthn, webview, X.509.

### Glossary Terms

Wrap a term from the [Glossary](astro/src/content/docs/concepts/glossary.mdx) in double square brackets. The term renders as a link, with the definition in a tooltip. Add `::` and a label to display different text:

```markdown
FusionAuth creates the [[Default Tenant]] during installation.
Each [[Tenant::tenant]] has its own settings.
```

The name can be the term, an alias, or an abbreviation, in any case.

Link glossary abbreviations as follows:

* At the first use on a page, write the full name followed by the abbreviation in parentheses, and link the whole phrase: `[[RBAC::Role-Based Access Control (RBAC)]]`.
* After the first use, write only the abbreviation. Link the first use in each paragraph, list item, or table row, and leave later uses in the same paragraph as plain text, so links don't crowd together: `[[RBAC]]`, then `RBAC`.
* For a plural, keep the plural in the label: `[[JWT::JWTs]]`.

For a term without an abbreviation, mark the term where a reader might not know the term, usually at the first use on a page.

Terms don't work in headings, including a heading inside a list item, or in link text. Leave terms out of bold field names, inline code, `Breadcrumb` text, component attributes, and raw HTML blocks. In an `.astro` file, import `GlossaryTerm` from `astro-better-glossary/GlossaryTerm.astro` and use `<GlossaryTerm term="Default Tenant" />`. For the full syntax and options, see the [astro-better-glossary docs](https://better-static-sites.github.io/content/glossary).

To add a term, add an entry to `astro/src/data/glossary.json`. Key the entry by the full name in title case, such as `JSON Web Token`. Each entry needs a **`definition`** of one or two sentences and a **`link`** to the page that explains the term. A **`link`** starts with `/docs/` or `https://`, so link a page outside the docs, such as an article, by its full URL. The tooltip shows only the **`definition`**, so a definition for an abbreviation spells out the full name. A definition can use inline markdown: links, `monospace`, **bold**, and _italics_. Tooltips show the text of a link but not the link, because keyboard focus can't reach a tooltip. The optional fields are **`abbreviations`**, **`aliases`**, **`standards`** (an array of `{ "name", "url" }` objects), and **`plan`**. When the FusionAuth feature behind a term requires a paid plan, set **`plan`** to `licensed`, `starter`, `essentials`, or `enterprise`. The Glossary then shows a plan badge on the entry. Add only terms that readers need defined. Add a general tool only when FusionAuth integrates with the tool tightly, such as Elasticsearch or Kafka, not Docker.

The build fails on an unknown term and suggests the closest matches.

## Authoring Reference

### Front Matter

The schema lives in `astro/src/content.config.js`. `title` and `description` are required. Common optional fields:

| Field | Notes |
|---|---|
| `htmlTitle`, `markdownTitle` | Longer titles for the page and for agents. See [Titles](#titles). |
| `tags`, `relatedPinFirst` | Drive the Related section. See [Tags and Related Pages](#tags-and-related-pages). |
| `order` | Sort position in the sidebar. Lower numbers sort first. The default is `1000`, and ties sort alphabetically. |
| `route` | Set to `false` on a folder `index.mdx` that only names and orders a sidebar group. FusionAuth then builds no page for the folder, the sidebar shows the group as a plain label, and card grids and the Related section skip the page. |
| `sectionIndex` | Set to `true` on a section overview to list the section's pages after the content. See [Give Each Page One Job](#give-each-page-one-job). |
| `excludeFromNav` | Set to `true` to hide the page from `ChildCards` and `PageNav`. The page still builds. |
| `icon`, `darkIcon`, `cardImage` | Images for card grids. |
| `disableTOC` | Hides the table of contents. |
| `tracking` | Set to `ga4` on every page where readers enter or paste sensitive data, such as tokens, secrets, or API keys. The page then loads CookieYes and, after consent, GA4, but no other analytics or ad scripts. The dev tools use `ga4`. Set to `none` to load no CookieYes, analytics, or ad scripts. Pages that show the Try it panel, such as the API reference, load none without the field. An `.astro` page without front matter passes `enableTracking={false}` or `ga4Only` to `Head` instead. |
| `tocFields` | On this page lists each API field when the page has 75 fields or fewer. Set to `true` to list the fields on a longer page, or `false` to leave them out. To list one block's fields on a longer page, use `<APIBlock toc>`. |
| `canonicalUrl` | Overrides the canonical URL. |

The sidebar builds itself from the folder structure. A folder's title and order come from the folder's `index.mdx`.

### Content and Logic

Put content in `.mdx` files and logic in `.astro` components. A component renders data, such as a JSON file, handles interactivity, or computes values from props. Prose, field descriptions, and tables of facts belong in `.mdx`, so writers can edit the text without reading JSX.

* When a page needs both, keep the text in the `.mdx` page or partial. Pass values to the component as props or children.
* When a partial varies by caller, have the caller pass the varying text as a prop. Don't build a lookup table of text inside the partial.
* Write partials in markdown, not HTML. For a table with conditional rows, use `TableGrid`, `Row`, and `Cell` from `astro-better-tables`, and wrap each conditional `Row` in `<If>`.
* Don't put headings in partials. Put the heading on the page that includes the partial, so the heading level fits the page and the heading appears in the table of contents.
* When only one page uses a partial, inline the content on that page.
* Put each `.mdx` and `.md` partial next to the files that use the partial:
  * When pages use the partial, put the partial in `astro/src/content`, next to the pages. Folders and files that start with an underscore don't build pages, so use `_shared` folders for partials.
  * When a component renders the partial, put the partial next to the component in `astro/src/components`. Import the partial as content: `import { Content as PatchMethodNote } from 'src/components/api/_patch-method-note.mdx';`.

### Components

Common components are auto-imported into every MDX file, so don't import them. The list includes `Aside`, `APIField`, `Breadcrumb`, `Card`, `ChildCards`, `Details`, `ExtractedCode`, `PlanBlurb`, `Screenshot`, `Steps`, `Table`, `Tabs`, and `TabItem`. The full list is in `astro/src/mdx-components.ts`. A small Vite plugin, `mdxComponentImporter` in `astro/astro.config.ts`, inserts those imports after the front matter.

* An explicit import of an auto-imported component fails the build. Remove the import.
* If a file imports a different component under the same name, the file's import wins.
* To auto-import another component, add a line for the component to `astro/src/mdx-components.ts`. Editors with the MDX extension read the same list for prop hints.

Everything else needs an explicit import after the front matter, including every [shared partial](#shared-content). Import by the full path from `src`, never a relative path:

```jsx
import MyComponent from 'src/components/MyComponent.astro';
import ReleaseNotification from 'src/content/docs/_shared/_release-notification.mdx';
```

### Shared Content

* Name shared files with a leading underscore and dashes: `_login-api-integration.mdx`. Put content shared across sections in `astro/src/content/docs/_shared`.
* Import each partial explicitly, because partials aren't auto-imported. Then use the partial like a component, and pass values as props: `<ReleaseNotification topic="passkeys" />`. In an MDX partial, read props as `{props.topic}`.
* The build fails when a bare `{props.topic}` in an MDX partial renders without a value. The error names the page, the partial, and the line. Pass the prop from every caller. When an empty value is intended, write `{props.topic ?? ''}`. Content inside a false `<If>`, or inside a component with a false **`renderif`**, never renders, so the check skips that content.
* A bare **`renderif`** flag on `APIField` or `Aside`, such as `renderif={props.is_create}`, needs a boolean from every caller: `<Partial is_create />` or `<Partial is_create={false} />`. The build fails when a caller leaves out the flag or passes a string such as `"false"`. When leaving the flag out should mean false, write `renderif={!!props.is_create}`. Other expressions, such as `!props.is_create`, and every `<If condition>` follow JavaScript truthiness, so a missing flag counts as false.
* Write conditional content in markdown inside `<If condition={props.show}>` or a component with **`renderif`**. Markdown inside a JavaScript expression, such as `{props.show && <>...</>}`, doesn't render, so avoid expressions for content. Coerce values to booleans for conditions: `<If condition={!!props.message}>`.
* Reference JSON examples with the [JSON component](astro/src/components/JSON.astro).

### Versions and Plans

* Mark a new feature with `<AvailableSince since="1.43.0" />` at the top of the page or section. Mark deprecated and removed features with `DeprecatedSince` and `RemovedSince`. Put text between the tags to render the badge as an aside.
* Mark a paid feature with `<PlanBlurb plan="enterprise" version="1.52.0" />`, or with `<PlanBlurbApi plan="enterprise" feature="this feature" />` in the API reference. The plans are `licensed`, `starter`, `essentials`, and `enterprise`.
* Refer to the release the docs document with `<FusionAuthVersion />`, which renders the version in [`fusionauth-version`](fusionauth-version) in monospace. The release pin updates that file, so the text stays current. In an `.astro` file or a component prop, import `fusionauthVersion` from `src/tools/fusionauthVersion`. A fenced code block can't render a component. When a code block needs the `fusionauth/fusionauth-app` image tag, add the file to `copies` in `scripts/update_fusionauth_version.sh`.
* Refer to UI icons with `<IconButton icon="edit" />`.

### API Docs

* The OpenAPI spec at `astro/public/docs/openapi.yaml` is a copy of [fusionauth-openapi](https://github.com/FusionAuth/fusionauth-openapi) at the newest tag at or before `fusionauth-version`. After each release, refresh the copy with `bash scripts/update_openapi_spec.sh` and review the diff. The weekly external content check fails when the copy drifts from that tag.
* Version pins in the Docker Compose files and the production Docker examples follow `fusionauth-version`. Don't edit the pins by hand. See "Update the docs for a new FusionAuth release" in the [README](README.md).
* When an API returns the same object singly and in arrays, reuse the `-base` partial pattern from the tenant and application APIs.
* When a field is only required while another feature is enabled, mark the field optional and explain in the description: ``This field is required when **`theOtherField.enabled`** is set to true.``

#### Request and Response Examples

When a reader clicks Try it on an operation, the request panel offers the JSON examples for that operation. Readers can insert a request example into the request body, and view a response example before sending a request. The panel only lists examples that set **`example`** on the [JSON component](astro/src/components/JSON.astro). Each operation gets the tagged examples after the operation, up to the next operation that follows an example. Adjacent operations, such as create with and without an Id, share the examples after them:

```jsx
<JSON title="Example Request JSON" src="users/create-request.json" example="request" />
<JSON title="Example Response JSON" src="users/create-response.json" example="response" />
```

* When a JSON example shows a complete request body, set **`example`** to `request`. When the example shows a complete response body, set **`example`** to `response`.
* Leave out **`example`** for partial JSON, such as a single field value or an Elasticsearch query string.
* Give every tagged example a `title`. The panel lists examples by title, and the build fails when a tagged example has no title.
* Write API examples with the JSON component, not a fenced code block. A fenced block can't set **`example`**.

### Code Examples

Code examples in guides come from tested projects in `astro/extractedcode`, shown with the `ExtractedCode` component. See [Tested code examples](README.md#tested-code-examples) in the README.

Mark commands that the reader runs in a terminal as `shell-session`, including `curl` requests, and leave out the `$` prompt. Use `shell` or `bash` only for the contents of a script file:

````plaintext
```shell-session
npm install @fusionauth/cli
```
````

### Screenshots

Screenshots come from a headless browser pointed at a local FusionAuth instance. Declare each screenshot where the image belongs:

```jsx
<Screenshot url="/admin/group/" alt="The FusionAuth groups list." />
```

Add `<Highlight selector="..." />` inside the component to outline an element. Use `id`, `height`, `fullPage`, or `crop` to control the capture. To capture, run `npm run screenshots` from `astro/`, or `npm run screenshots -- --filter <name>` for one screenshot. For setup, licenses, fresh-instance screenshots, and the full prop list, see the [screenshots README](astro/screenshots/README.md).

## Docs Changelog

The [Docs Changelog](https://fusionauth.io/docs/docs-changelog) tells readers and FusionAuth staff what changed in the docs, and the [Docs Changelog feed](https://fusionauth.io/docs/docs-changelog.xml) posts each entry to Slack. The changelog covers the docs site only. FusionAuth product changes go in the [release notes](astro/src/content/releases).

For most PRs, the following checklist covers everything:

1. Decide whether readers need to know about the change. See [When to Add an Entry](#when-to-add-an-entry).
1. Copy the template from [Write an Entry](#write-an-entry) into a new file in `astro/src/content/docs-changes`.
1. Pick a category, and write a title that starts with the page or feature that changed.
1. Write one to three sentences, in 300 characters or fewer, that add what the title doesn't say: the detail a reader needs, and why the change matters.
1. Link to the page that changed, in the first sentence.

### When to Add an Entry

Add an entry when a reader who read the page last week would do something differently after the change, or can find or do something they couldn't before. The following changes need an entry:

* A new page, or a new section that covers something the docs didn't cover before.
* New examples, steps, diagrams, fields, or limits on an existing page.
* A correction that changes what a reader builds or configures, such as a default value, a required field, an error code, or a version number.
* A page that moved, split, merged, or went away, and a change to the sidebar or nav.
* A new or changed tool on the docs site that readers use, such as the JWT decoder, search, or `llms.txt`.

The following changes don't need an entry:

* Typos, grammar, and style guide fixes.
* Link fixes, screenshot refreshes, and formatting fixes.
* Build, CI, and test changes that readers don't see. When a page's code moves to a tested project without changing what the reader copies, skip the entry. When the same PR also changes the page, mention the tests in that page's entry.
* Small additions that don't change a task, such as one more link in a list or a reworded sentence.
* Blog posts, and FusionAuth release notes, which have their own feeds.
* A correction to text that no reader could have followed, such as a field name that never existed.

When one PR makes several changes that need entries, add one entry for each change a reader would look for separately. A PR that rewrites five QuickStarts needs one entry, not five. When several PRs in the same week make the same kind of change, such as a series of QuickStart rewrites, and none of them has merged yet, combine them in one entry and leave out **`pr`**. Once an entry merges, add a new entry for the next change instead of editing the merged one. Slack posts each entry once, so an edit to a merged entry never reaches Slack.

### Write an Entry

Add one file per entry to `astro/src/content/docs-changes`, named with today's date and a short slug: `2026-12-10-cli-section.mdx`. One file per entry keeps parallel PRs from conflicting. Don't rename an entry after the entry merges. The file name is the entry's Id in the feed and the entry's permalink, so a renamed entry posts to Slack again and breaks links to the entry.

```mdx
---
date: 2026-12-10
category: new
title: CLI section added, with guides that run in CI
pr: 4905
---
The [CLI](/docs/cli/) section has guides for local instances, themes and templates, Applications, Kickstart files, and audits. Every command in the guides runs in CI against a real instance, so the examples match the current CLI.
```

Set the following front matter:

* **`date`** is the day the PR merges. The date places the entry in a week on the page. When the PR merges later than you planned, update the date, so the entry appears in the right week. The feed dates each entry by the time the PR merges, so Slack posts entries in merge order.
* **`category`** is one of the following values:
  * `new` for a page or section about something the docs didn't cover before.
  * `improved` for new examples, steps, diagrams, fields, or limits on an existing page.
  * `corrected` for a fix that changes what a reader builds or configures.
  * `reorganized` for pages that moved, split, merged, renamed, or went away.
  * `tools` for a docs site feature that readers use, such as the JWT decoder or search.
* **`title`** is the entry's headline on the page and in Slack. Start with the page, feature, or area that changed, then say what happened, in 100 characters or fewer: `Event Log Create event type corrected to event-log.create`, not `The Event Log Create event page lists the correct type`. Titles use headline style, so a past participle such as "added", "moved", or "corrected" can stand in for a full verb. Headline style is the one exception to the active voice rule. Don't start with "The" or "A", don't use code formatting, and don't end with punctuation.
* **`pr`** is the pull request number. The entry links to the PR.
* **`impact`** is `review` for a correction that a reader may have built on, such as a wrong event type, a wrong default, or a missing required field. The entry gets a Check Your Integration label and filter. Leave out **`impact`** for other entries.

Write the body for a reader outside FusionAuth:

* The page shows the title above the body, so don't repeat the title. The title says what changed. The body adds the detail a reader needs, and why the change matters. For the title "Log Users Out guide covered each way users log in", write "`/oauth2/logout` leaves refresh tokens valid, so revoke the token with `/api/logout` before you end the SSO session," not "The Log Users Out guide added a section for each way users log in."
* Write one to three sentences, and keep the body to 300 characters or fewer, not counting link targets or markdown syntax. Slack cuts a longer description, and the cut drops whatever comes last.
* Put the link to the page or section that changed in the first sentence, so the link survives in Slack.
* When the feature requires a paid plan or a minimum FusionAuth version, say so in the body: "Token exchange requires the Enterprise plan and FusionAuth `1.70.0` or later."
* Write what FusionAuth does, what a page contains, and what the reader can do in the present tense. When the body describes the old, wrong text in a correction, use the past tense: "The page said that the default is `20`." Don't use "now", because the page can change again later.
* Use a root-relative link, and link to the new location of a moved page.
* Name the behavior or task, not the PR mechanics. Write "The Logout page explains what each login type ends," not "Refactored the logout partials."
* Follow the rest of this guide. Don't name private repositories or internal tools.

The build fails on a title that starts with "The", "A", or "An", on code formatting or ending punctuation in a title, on "now" in the body, on a body longer than 300 characters, and on an unknown category. Reviewers check that a docs PR adds an entry when the change needs one.

## Blog

Blog posts follow the rest of this guide, plus the following:

* Add or change `updated_date: YYYY-MM-DD` only when the post's content changes substantially, such as a rewrite, a new section, or a correction to the post's main advice. Google treats a new date on a lightly edited page as fake freshness. The date shows on the post, goes into the page's structured data, and moves the post up the blog index, but the RSS feed keeps the original publish date. Leave the date alone for small fixes, such as typos, broken links, a corrected value, or an added note, and check with the docs team when you're not sure. Never change the original `date`. The same rule applies to `dateModified` on articles.
* Give every post at least one category. Add comma-separated tags. The first tag drives related posts unless the post sets `featuredTag`.
* Put images in `/astro/public/img/blogs/<post-name>/` and use markdown image syntax.
* The front matter `image` is also the social preview image. The build makes a 1200x630 copy of a PNG, JPEG, or WebP image, and generates a title card for an SVG image. To use a different preview image, set `ogImage`.
* Reuse docs components instead of building components for one post. To request a new component, ask in `#devsuccess` on Slack.
* Code blocks use Prism language names. See the [Prism language list](https://prismjs.com/docs/prism.languages).
