# Plan: public release

Skill: deliver. Profile: deliver. On resume, re-read shared/lane-dag.md before anything else.
plan_graph: /Users/riley/.claude/plugins/cache/claude-essentials/ce/6.3.2/shared/scripts/plan_graph.py
Started: 24 December 2026. Timebox: none. Landing branch: deliver/public-release.
Gate: `rr verify && rr cli && rr landing` (about 3 min, 20 s and 6 min). Filtered tests: `rr t tests/<file>.test.mjs`, and `rr page e2e/<file>.spec.ts` for the site, which also runs its unit tests. Typecheck: `npm run check`, `npm --prefix apps/landing run check`, `npm --prefix apps/cli run typecheck`.
Runner: `rr` on the `prod` host for tests. Builds and typechecks run locally.
Worktree setup: `npm ci --no-audit --no-fund --silent && npm --prefix apps/cli ci --no-audit --no-fund --silent && npm --prefix apps/landing ci --no-audit --no-fund --silent && npm run build:web --silent && node apps/cli/build.mjs`.

## Spec

Get Relay ready for its first public release, then publish it: a public repository, an npm package, and one site with the landing page, the docs and Playground. The readers are engineers who arrive from a post, try Playground, read the docs and install the package.

In scope, settled with the owner on 24 December 2026:

- The name stays Relay. The package is `@steamfield/relay`, the command stays `relay`, the syntax stays `%%@relay 1`.
- Repository `steamfield/relay`, public, with the full history. Research folders go from the current tree.
- MIT license. Version 0.1.0.
- Site at https://relay.steamfield.io: landing page at `/`, docs at `/docs/`, Playground at `/playground/`. A Cloudflare Worker with static assets, like `decks`.
- Channels on day one: npm, and the site. Not the VS Code Marketplace.
- PostHog without cookies: page views and a few named clicks, on the landing page and docs. Never on Playground or Read.
- RFCs 025 to 027 stop blocking a release.
- After the owner approves the merge, publish everything.

Out of scope: a blog, docs search, a hosted MCP server, a consent banner, session recording, Obsidian and VitePress integrations, new diagram features, layout changes, a Marketplace listing, supporting Node 22.

Assumptions the owner can override:

- `evidence/`, `mocks/`, `experiments/`, `proof/` and `pilot/` are the research folders. `RFCs/`, `Plans/` and `specs/` stay, because they explain decisions. Their links into deleted folders point at the tag `research-archive` on GitHub.
- The README's project tracker moves to `Plans/tracker.md`.
- The extension stays in the repository. Its docs page says how to build it, and that it isn't in the Marketplace.
- The root `package.json` stays `private`, so only the staged and tested archive can be published. Staging removes the flag.
- The npm README is the root README. It uses full addresses, so it reads the same on npm.
- The pilot is deleted with its server and tests, because it stopped being a gate.
- The first deploy runs from this machine. Every npm version, the first included, is the archive that GitHub Actions built from the tag. Trusted publishing needs the package to exist, so for the first version the owner's login publishes that same downloaded archive, and the workflow is then rerun.

Error model:

- Library and command behavior doesn't change, except that `relay link`, `relay open` and the MCP server's `draw_diagram` use the public Playground when `RELAY_PLAYGROUND_URL` isn't set. The diagram is in the part of the address a browser never sends. A bad value in that variable still fails with today's message.
- The site build fails, naming the file, when a docs page is missing from the navigation, a page in the navigation has no file, a link leads nowhere, or a diagram doesn't compile.
- Relay's warnings don't fail the site build. `tests/docs.test.mjs` already fails on a warning a page doesn't name.
- Analytics never breaks a page. With no key, a blocked script or a failed load, calls do nothing and nothing is logged as an error.
- The release script exits 1 and says what to fix when the tag, the version and the changelog disagree, or the archive isn't the one that was tested. Publishing a version that npm already has with the same integrity succeeds without doing anything. With a different integrity it fails.

## Contracts (scaffold commit)

    LICENSE                              MIT, Riley Hilliard
    CHANGELOG.md                         one section per version, newest first
    Plans/tracker.md                     the project tracker, moved out of README.md
    tests/fixtures/scenes/               scene.json, index.json, ranges.json, keywords.json, moved from evidence/
    docs/                                the user docs, one page per task; source of /docs/
      getting-started.md                 install, draw, check, and where to go next
      author-guide.md                    write a diagram (also ships in the command)
      large-systems.md                   diagrams inside diagrams (also ships in the command)
      publish.md                         a Markdown build, plain HTML, playback
      render.md                          SVG in Node, and reading errors
      reader.md                          Markdown in an app, in the browser
      colors.md                          a team's colors
      command.md                         check, sheet, rename, link
      agents.md                          the skill and the MCP server
      vscode.md                          build and use the extension
      limits.md                          support, limits, security policy, no JavaScript
    apps/landing/
      wrangler.jsonc                     the Worker: assets, 404 page, domain
      public/_headers                    caching and security headers; Playground gets its own policy
      src/site.ts                        name, URL, repository, package, install command
      src/docs/pages.ts                  the ordered list of docs pages: id, source file, group
      src/docs/links.ts                  turns a link between repository files into a site or GitHub address; pure
      src/docs/listing.ts                remark plugin, runs before `remarkRelay`: puts one listing of the source above
                                         each run of connected fences. The copy has no `position`, or Relay would
                                         replace the copy. `remarkRelay` runs with `plain: true` under
                                         `unified()` from `@astrojs/markdown-remark`, since Satteri has no remark plugins
      src/docs/entries.ts                reads a page: title, description, body
      src/docs/exports.ts                llms.txt, llms-full.txt and the Markdown export of a page; pure
      src/layouts/DocsLayout.astro       sidebar, outline, previous and next
      src/pages/docs/                    index, [id], [id].md
      src/pages/{llms.txt,llms-full.txt,robots.txt}.ts
      src/analytics/client.ts            the only module that loads posthog-js
      src/analytics/start.ts             what BaseLayout calls: reads the key and wires client to clicks
      src/analytics/events.ts            the event names and what each carries
      src/analytics/clicks.ts            which click is which event; pure
    scripts/release/
      check.mjs                          tag, version and changelog agree; pure
      publish.mjs                        publishes one tested archive, once
      cli.mjs                            wiring only
    .github/workflows/release.yml        tag to npm and a GitHub release

Shared facts, which every page and module takes from `apps/landing/src/site.ts` or repeats exactly:

- URL `https://relay.steamfield.io`, repository `https://github.com/steamfield/relay`, package `@steamfield/relay`, install `npm install @steamfield/relay`.
- A docs page lives at `/docs/<id>/` and its Markdown at `/docs/<id>.md`. `<id>` is the file name without `.md`. `Language.md` in the root is the page `language`.

## Phases

### Phase 1: the package can be installed under its public name

Tag: public-release-phase-1
Runs inline: it is mechanical and touches files every later lane reads.

Research folders: what each use becomes.
- `evidence/015`, `005` and `003` data that tests read moves to `tests/fixtures/scenes/`.
- `pilot/`, `scripts/pilot/`, `tests/pilot-*.test.mjs`, the `pilot` scripts in `package.json` and the `pilot` and `scripts/pilot` candidate inputs are deleted.
- `apps/landing/scripts/mermaid.mjs` gets Mermaid 12.4.1 with `npm pack`, like the 13.0.0 beside it.
- `apps/vscode/build.mjs` and `scripts/bundles.mjs` write to `.qa/` by default.
- Links from every remaining document into a deleted folder point at the `research-archive` tag on GitHub.

Rename: imports, externals in `apps/cli/build.mjs`, `scripts/bundles.mjs`, the resolver in `apps/vscode/build.mjs`, `file:../..` links and all lockfiles. The extension keeps the name `relay-diagrams`, because its ID and file name come from it. `scripts/candidate/steps.mjs` uses the file name npm reports instead of building one.

Demo: pack the library, install the archive in an empty folder, run `npx @steamfield/relay check`, `guide` and `link`.
Test cases:
- The packed archive is named `steamfield-relay-0.1.0.tgz`, isn't private, and has the license, README and third-party notices.
- Its repository, homepage and bugs addresses are the public ones.
- The notices open with Relay's MIT license, not "undecided".
- `npx @steamfield/relay` runs the command from the installed archive.
- `relay link` without a variable gives an address at https://relay.steamfield.io/playground/.
- A set `RELAY_PLAYGROUND_URL` still wins, and a bad one still gives today's message.
- No file outside `RFCs/`, `Plans/` and `specs/` refers to a deleted folder.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |

### Phase 2: docs, site and release machinery

Demo: `npm --prefix apps/landing run build`, then `npm --prefix apps/landing run serve` and open `/docs/`.
Depends on: phase 1
Scaffold: fa68fd3
Tag: public-release-phase-2

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | docs/, Language.md, Architecture.md, Plans/tracker.md, scripts/candidate/steps.mjs, tests/candidate/build.test.mjs, tests/candidate/policy.test.mjs, tests/docs.test.mjs, tests/docs-regressions.test.mjs, tests/guides.test.mjs, tests/guides-regressions.test.mjs, tests/gantt-guides.test.mjs, tests/gantt-guides-regressions.test.mjs, tests/pictures-guides.test.mjs, tests/pictures-guides-regressions.test.mjs, tests/structure-guides.test.mjs, tests/structure-guides-regressions.test.mjs, apps/cli/tests/skill.test.ts, README.md, Product.md, Apps.md, apps/vscode/README.md | contracts | | opus | merged | deliver/public-release-2a | every docs test passes and docs/install.md is gone |
| b | M | apps/landing/src/docs/, apps/landing/src/pages/docs/, apps/landing/src/pages/llms.txt.ts, apps/landing/src/pages/llms-full.txt.ts, apps/landing/src/pages/robots.txt.ts, apps/landing/src/layouts/DocsLayout.astro, apps/landing/src/layouts/BaseLayout.astro, apps/landing/src/layouts/SiteHeader.astro, apps/landing/src/layouts/SiteFooter.astro, apps/landing/src/styles/docs.css, apps/landing/src/content.config.ts, apps/landing/src/components/docs/, apps/landing/astro.config.mjs, apps/landing/e2e/docs.spec.ts | contracts, apps/landing/README.md | | opus | merged | deliver/public-release-2b | docs unit and browser tests pass |
| c | M | apps/landing/src/analytics/, apps/landing/e2e/analytics.spec.ts, apps/landing/e2e/support/analytics.ts | contracts | | opus | merged | deliver/public-release-2c | analytics tests pass |
| d | M | scripts/release/, tests/release.test.mjs, tests/release-workflow.test.mjs, tests/stand-ins.mjs, .github/, CONTRIBUTING.md, SECURITY.md, CHANGELOG.md, AGENTS.md | contracts, scripts/candidate/library.mjs, tests/packed.mjs | | opus | merged | deliver/public-release-2d | release tests pass |

Lanes write their own tests in the test files they own, from the behavior and mutations in their briefs.

#### Lane a brief: the user docs

- Goal: split `docs/install.md` into one page per task, written for an engineer who has never heard of Relay, and delete it. The pages in the contracts exist as placeholders; keep their file names.
- Interface: every page opens with one `# Title` and then one plain paragraph of at most 160 characters that says what the page is for. The site uses both. Links between pages are relative Markdown links (`publish.md#anchor`, `../Language.md`), so they work on GitHub too. `author-guide.md` and `large-systems.md` also ship inside the command, so they link only to each other or to `https://` addresses.
- Behavior:
  - `getting-started.md`: what Relay is in two sentences, try it in Playground (https://relay.steamfield.io/playground/) with nothing installed, `npm install @steamfield/relay`, one small Markdown file with a `mermaid` fence, `npx @steamfield/relay check`, then `link` or `sheet`, then which page to read for each goal. Someone finishes it in five minutes.
  - The other pages take the content of `docs/install.md` as the contracts describe. Keep facts, code and tables that are still true. `reader.md` says what `connect-src` it needs. `limits.md` has the runtimes, the limits, the content security policy, no JavaScript, and what GitHub shows.
  - `vscode.md`: it isn't in the Marketplace. Clone the repository, `npm ci`, `npm run build`, `node apps/vscode/build.mjs`, install the VSIX that lands in `.qa/`. Run those commands to check them.
  - Gone: candidate files, SHA-256 lists, `relay-web.zip`, `relay-example-site.zip`, the roll-back table (keep one sentence in `publish.md`: rebuild pages, styles and scripts together, or a script can refuse a figure with `E_PAYLOAD`), "no license", "nothing is published".
  - `agents.md`: `npx @steamfield/relay skill install`, then the MCP server. Show a config that works from an npm install, and check it by starting the server that way. `draw_diagram` gives a Playground link that holds the diagram in the address; nothing is uploaded.
  - `Language.md` and `author-guide.md` are published as they are. Fix links, and any sentence that only makes sense to someone who worked on Relay. Don't restructure them. Remove links from `Language.md` prose into `Plans/` when the reader doesn't need them.
  - `README.md`, `Product.md`, `Apps.md`, `Architecture.md`, `Plans/tracker.md`, `apps/vscode/README.md`: only repoint links to the deleted page. Phase 3 rewrites the README.
- Entry points: every reader of `docs/install.md`: `git grep -n "install\.md\|INSTALL\.md"`. The candidate's `guides` step stops shipping `INSTALL.md`, and `tests/candidate/policy.test.mjs` reads the policy from `docs/limits.md`. `tests/manifest*.test.mjs` only use the name as sample data; leave them.
- Tests: every `js run` example on every page runs against the packed library, in reading order. The example pages still play with scripts and show steps without. Every link and anchor in every docs page resolves. Every docs page has a title and a first paragraph of at most 160 characters. Every import in an example is exported. Every error code named exists. No page says "candidate", "VSIX from", "unpublished" or "no public address". Every page in `apps/landing/src/docs/pages.ts` exists, and every file in `docs/` is listed there.
- Invalid inputs: none; these are documents.
- Mutations: a wrong import path in `render.md`; a broken anchor in `colors.md`; a `js run` example in `reader.md` or `publish.md` that throws; a docs file missing from `pages.ts`.
- Decisions: voice is plain and specific, the way a colleague explains it. No marketing words, no emoji, no em dashes, no bold-label bullets. Short sentences. Say what a command prints. Run every command you document and paste its real output.
- Out of scope: new features, API reference pages, badges, a FAQ, changing library code.
- Done when: `rr t tests/docs.test.mjs tests/docs-regressions.test.mjs tests/guides.test.mjs tests/guides-regressions.test.mjs tests/gantt-guides.test.mjs tests/gantt-guides-regressions.test.mjs tests/pictures-guides.test.mjs tests/pictures-guides-regressions.test.mjs tests/structure-guides.test.mjs tests/structure-guides-regressions.test.mjs` passes, `rr cli` passes, and `git grep` finds no use of the deleted page outside `RFCs/`, `Plans/` (except the tracker) and the two manifest tests.

#### Lane b brief: the docs on the site

- Goal: publish the pages in `src/docs/pages.ts` at `/docs/<id>/`, drawn by Relay itself, with their Markdown beside them for agents.
- Interface: the stubs in `src/docs/` with their signatures, `site` from `src/site.ts`, `remarkRelay` from `@steamfield/relay/publish`. `src/docs/entries.ts` is yours to design: it returns `DocsText` for each page and is the one place that checks the list against the files.
- Behavior:
  - `astro.config.mjs`: `site`, `@astrojs/sitemap` (pages only, no 404), and `markdown.processor: unified({ remarkPlugins })` from `@astrojs/markdown-remark`, because the default processor has no remark plugins. The order is `sourceListing`, then `remarkRelay` with `plain: true`. Check the installed 7.4 types for the exact option names. Relay finds a fence by its offset in the source, so remove the page's `# Title` from the tree, never from the text. `instanceId` has to differ between documents.
  - Pages come from the repository root through a content collection (`src/content.config.ts`), only the files in `pages.ts`.
  - `sourceListing`: a reader learning the syntax has to see the source and the drawing. One listing above each run of adjacent `mermaid` fences that Relay joins into one figure; separate figures get their own. In a listing, the info string's codes (`mermaid W_IGNORED`) don't show. A `text E_...` fence stays a listing.
  - A drawing wider than the column scrolls inside its own box; the page never scrolls sideways at 320, 390 or 1440 px. Compose drawings for the article's column with the `width` option.
  - Figures play: a page script calls `loadPlayers`, then `mountArticle`. If that fails, drawings stay readable and the failure is logged once with `console.error`. Pages without figures load no player code.
  - `siteLink`: see its comment. It handles `../`, anchors, `Language.md`, folders (GitHub `tree`), files (GitHub `blob`, on `main`), `mailto:` and `https:`. Applied to rendered links and to the Markdown export, where links are absolute.
  - `DocsLayout`: sidebar by group with the current page marked, the page's h2s, previous and next, "View as Markdown" and an "Edit on GitHub" link. Below 1024 px the sidebar is a `<details>` that opens without JavaScript. `/docs/` lists every page by group with its description.
  - Code blocks are readable in both themes and have a copy button that shows only when scripts run. A copied install command (`site.install`) is a button with the attribute `data-copy-install`; analytics counts that attribute.
  - `BaseLayout`: `description`, canonical, Open Graph and Twitter tags (image `/og.png`, 1200x630, which phase 3 adds), and `<link rel="alternate" type="text/markdown">` on docs pages. Keep the `startAnalytics` call. No canonical on the 404 page, which gets `noindex`.
  - Header: Docs, Playground, GitHub. Footer: Docs, Playground, GitHub, npm (`https://www.npmjs.com/package/@steamfield/relay`), "MIT license" (the LICENSE on GitHub). Everything fits at 320 px, with targets of at least 24 px.
  - `llms.txt` follows llmstxt.org: title, summary, install line, pages by group linking to the `.md` addresses. `robots.txt` allows everything and names the sitemap.
- Entry points: `BaseLayout` is used by `pages/index.astro`, `pages/404.astro` and `DocsLayout`. The landing page must look the same apart from the header and footer.
- Invalid inputs, each failing the build with the file named: a page in the list without a file, a file in `docs/` that isn't in the list, a page without a title or first paragraph, a link that leaves the repository or names an unpublished docs page, a link to an anchor that doesn't exist, a diagram with an error. A Relay warning doesn't fail the build.
- Tests: unit tests beside each pure module; `e2e/docs.spec.ts` for what a visitor sees: every page answers and has one h1, a flowchart plays, a page works with scripts off, the phone menu, no sideways scroll, no axe violations in both themes, the Markdown export, llms.txt. Import `test` from `e2e/support/test`.
- Mutations: `sourceListing` keeps the copy's `position`; `siteLink` drops the anchor; two adjacent fences of one document get two listings; `mountArticle` runs before `loadPlayers` finishes on `author-guide`, which has sequences.
- Decisions: the visual language is the landing page's (`src/styles/global.css`, `DESIGN.md`): flat color, Commissioner, `text-relay-*` tokens. The owner reads left bars, bottom rules, dividers, brackets, small uppercase labels above headings, and rows of cards as machine-made, so use none of them; mark the current page with weight and color, and separate groups with space. Relay's own drawings and layout don't change.
- The pages are placeholders on your branch. Test with `author-guide`, `large-systems` and `language`, which are real, and don't assert the text of the others. Lane a may change headings, so tests don't name them.
- Out of scope: search, versions, a blog, comments, React, MDX, editing files in `docs/`, `wrangler.jsonc`, `public/`, `src/site.ts`, `src/analytics/`.
- Done when: `rr page e2e/docs.spec.ts e2e/access.spec.ts e2e/start.spec.ts e2e/theme.spec.ts` and `npm --prefix apps/landing run check` pass, and you have looked at screenshots of three docs pages at 390 and 1440 px in both themes.

#### Lane c brief: analytics without cookies

- Goal: know how many people visit, which pages they read, and whether they copy the install command or open Playground, without storing anything on their device.
- Interface: the stubs in `src/analytics/`, already called from `BaseLayout`. `events.ts` is settled.
- Behavior:
  - No key: `startAnalytics` returns at once. No posthog chunk is requested and nothing is logged. This is the state in dev, tests and CI.
  - With a key: `start.ts` loads `client.ts` with a dynamic import, sends one page view per page load, and listens for clicks once per document, in the capture phase, including the middle button. A click before the client has loaded is sent once it has.
  - `client.ts` sets `cookieless_mode: "always"`, `api_host: "https://us.i.posthog.com"`, `person_profiles: "identified_only"`, `disable_capture_url_hashes: true`. Off: autocapture, session recording, heatmaps, dead clicks, exceptions, web vitals and network timing, surveys, conversations, product tours, feature flags, console logs. `~/Projects/decks/site/src/lib/analytics.ts` in the main machine's checkout isn't readable from your worktree, so read posthog-js's own types for the names. Nothing may be written to cookies, localStorage or sessionStorage.
  - Every event carries `site: "relay"`, because several sites share the project. Page addresses are sent without query and hash. Referrers are sent as an origin only.
  - Events wait for the first real input through `@steamfield/ui/human-gate`, so crawlers aren't counted. Read that module's types and README for its use.
  - `eventOf`: `[data-copy-install]` is `install_copied`; a link whose path starts with `/playground/` is `playground_opened`; a link into `site.repo` is `repository_opened`; a link to the package on npmjs.com is `package_opened`; anything else is `null`. `surface` is `header` or `footer` when the element is inside one, else `docs` when the path starts with `/docs/`, else `landing`. The click can land on a child of the link.
- Entry points: `BaseLayout` only. Playground and Read are a separate build that never loads this; a test holds that.
- Invalid inputs: an empty key, a blocked posthog script, a posthog that throws in `init`, a link with a malformed `href`, a link to another repository that starts with the same text (`steamfield/relay-other`). None of them breaks the page or logs an error.
- Tests: unit tests for `clicks.ts`. `e2e/analytics.spec.ts` builds the page once with a test key into a temporary folder, serves it, answers PostHog's addresses itself with `page.route`, and checks the requests, the storage and the cookies. It also checks that the ordinary build sends nothing and that nothing under `dist/playground/` mentions PostHog.
- Mutations: `cookieless_mode` set to `"on_reject"`; the listener calls `eventOf` with the link's path instead of the page's; the page view is sent before any input; the hash isn't removed.
- Decisions: no consent banner, because nothing is stored and nobody is identified.
- Out of scope: a privacy page (reported to the owner), more events, a proxy, Playground.
- Done when: `rr page e2e/analytics.spec.ts` and `npm --prefix apps/landing run check` pass.

#### Lane d brief: release machinery and contributor files

- Goal: a tag `vX.Y.Z` on `main` becomes an npm version and a GitHub release, and the bytes on npm are the ones that were tested.
- Interface:
  - `scripts/release/check.mjs`: `checkRelease({ tag, version, changelog })` returns `{ ok: true, notes }` or `{ ok: false, message }`, where `notes` is the text of that version's section. Pure.
  - `scripts/release/publish.mjs`: `publishArchive({ folder, npm, wait })`, with `npm` (runs npm, returns exit code, stdout and stderr) and `wait` passed in. It reads `release.json` (`name`, `version`, `filename`, `integrity`, `sha256`) and recomputes both hashes from the file first.
  - `scripts/release/cli.mjs`: `pack <folder>` (uses `packLibrary` from `scripts/candidate/library.mjs`, writes `release.json`, prints the SHA-256), `check <tag>`, `notes <tag>`, `publish <folder>`. Exit 1 with one sentence that says what to do.
- Behavior:
  - `publish` asks `npm view <spec> dist.integrity --json`. Not there: publish. Same integrity: say so and exit 0. Different: exit 1, never publish. Only an explicit E404 means "not there"; a network error or E5xx is retried up to four times, then fails.
  - It publishes with `npm publish <archive> --access public --tag latest` (`rc` for `-rc.N`), with npm's input and output passed through, because the first version is published by hand and npm asks for a one-time password in the terminal. No `--provenance` flag: npm adds it by itself under trusted publishing, and the flag fails on a laptop. Verify this in npm's docs.
  - After publishing it waits until npm shows the version with the same integrity, up to about five minutes, then warns and exits 0, because npm accepted it.
  - `release.yml`: on tags `v*`. `verify` (tag, version and changelog agree, the commit is on `main`, the `Relay library` workflow passed on it), `build` (packs once, installs the archive in an empty folder, runs `npx @steamfield/relay --help`, `check` and `link` on a small file, uploads the folder), `publish` (the only job with `id-token: write`, downloads that folder, npm 11.5.1 or newer), `github-release` (`contents: write`, notes from the changelog, the archive attached, safe to rerun). Actions pinned by full commit SHA with the version in a comment, `persist-credentials: false`, no secrets, no `${{ }}` of an untrusted value inside a `run` script.
  - `library.yml`: pin its actions the same way and run it on pushes to `main` and on pull requests, not on tags. Keep its jobs.
  - `CONTRIBUTING.md`: set up, build, test (`npm run verify`, without the owner's private `rr` host), where things are, what a good bug report has (the Markdown and a Playground link). `SECURITY.md`: report privately with GitHub's private vulnerability reporting; no email address. `CHANGELOG.md`: `## 0.1.0` says what Relay does at launch, for a user. `AGENTS.md`: a "Release" paragraph under Commands and a row for it, that the package is public, and that there is a remote; the rest of that file belongs to phase 3.
- Entry points: `scripts/candidate/library.mjs` is used, not changed.
- Invalid inputs: a tag without `v`, a version that isn't semver, a changelog without the section or with an empty one, a `release.json` that doesn't match its archive, a folder without one, npm printing something that isn't JSON.
- Tests: `tests/release.test.mjs` runs `publishArchive` with a stand-in `npm`, runs `cli.mjs` as a process for its exit codes and messages, and reads `release.yml` to hold: only `publish` has `id-token: write`, every `uses` is pinned to a 40-character SHA, `publish` never builds.
- Mutations: a different integrity on npm is treated as published; a network error is treated as "not there"; the archive's hash isn't recomputed; `id-token: write` moves to the top of the workflow.
- Decisions: the root `package.json` stays `private`. The first version is published by hand from the workflow's archive.
- Out of scope: running anything against the real registry other than `npm view`, version bumping, a deploy workflow, VSIX publishing, issue templates, a code of conduct.
- Done when: `rr t tests/release.test.mjs` passes and `actionlint` accepts both workflows if it is installed.
- Review: `lane`, because it holds the identity that publishes to npm.

### Phase 3: what a newcomer sees first

Demo: the README on GitHub's renderer, and the landing page from a cold start.
Depends on: phase 2
Scaffold: b00ae66
Tag: public-release-phase-3

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | README.md, .github/images/, scripts/readme-images.mjs, AGENTS.md, tests/readme.test.mjs | docs/getting-started.md | | opus | merged | deliver/public-release-3a | README links and examples pass |
| b | M | apps/landing/src/sections/, apps/landing/src/diagrams/plan.md, apps/landing/src/components/, apps/landing/src/site.ts, apps/landing/e2e/start.spec.ts, apps/landing/e2e/hosts.spec.ts, apps/landing/public/og.png, apps/landing/scripts/og.mjs, apps/landing/e2e/fit.spec.ts, apps/landing/e2e/write.spec.ts, apps/landing/README.md | DESIGN.md | | opus | merged | deliver/public-release-3b | landing gate passes |
| c | S | apps/web/, tests/playground.test.mjs, tests/playground-shell.test.mjs | contracts | | sonnet | merged | deliver/public-release-3c | Playground and Read tests pass |

Phase 2's scaffold adds the dependencies (`@astrojs/markdown-remark`, `posthog-js`, `wrangler`) and lockfile, the `serve` and `deploy` scripts, stubs for every new module with BaseLayout already calling `src/analytics/start.ts`, and a placeholder for every docs page so lane b builds before lane a lands. The Worker config, headers and their test are written inline while the lanes run.

#### Lane a brief (phase 3): the README

- Goal: someone who lands on the repository or the npm page knows in ten seconds what Relay is, sees it, and can try it in a minute.
- Behavior: in this order: the name and one sentence; a picture of the same source drawn by Mermaid and by Relay, light and dark (`<picture>`, files in `.github/images/`); links to the site, Playground and docs; install, a small Markdown file, `npx @steamfield/relay check` with its real output; what it adds to Mermaid (steps, parts that open, links from a plan to what it changes), each with a link to its docs page; where it runs (a Markdown build, an SVG, a reader in an app, coding agents, VS Code from source); an honest limits paragraph (Node 24, GitHub shows the plain Mermaid drawing, 0.1.0 can still change); contributing, license. Under about 120 lines. The feature table moves out: the docs have it.
- It is also the npm README, so every link and image is a full `https://` address (images from `raw.githubusercontent.com/steamfield/relay/main/`), and it makes sense without the repository around it.
- Make the pictures with Relay's own command and the Mermaid drawings the landing page already keeps. Keep each file under 300 KB.
- `AGENTS.md`: "What this is" and the map match the repository after phase 2: public, on npm, `docs/` is the site's source, `scripts/release/`. Keep it short.
- Tests: `tests/readme.test.mjs`: every link into the repository or the site names a file, docs page or image that exists here; the example draws and its printed output is what `check` prints; no relative link. `tests/docs.test.mjs` also reads the README; keep it passing.
- Mutations: a link to a docs page that isn't published; a relative image; printed output that differs from the command's.
- Out of scope: badges, a star chart, comparisons with other tools, a logo.
- Done when: `rr t tests/readme.test.mjs tests/docs.test.mjs tests/guides.test.mjs` passes.

#### Lane b brief (phase 3): the landing page

- Goal: the page gives a visitor who is convinced the next step (install, docs), and claims nothing that isn't true on launch day.
- Behavior:
  - Hero: beside "Open the playground", the install command with a copy button (attribute `data-copy-install`, which analytics counts; reuse lane 2/b's copy component). "See how it works" stays reachable. The first screen still shows the whole drawing at 1440x900 and at the widths `fit.spec.ts` checks.
  - Start: after Playground, the install command and a link to "Get started" in the docs.
  - Write: its claim about agents links to `/docs/agents/`.
  - Hosts: VS Code's line says the extension is built from source for now and links to `/docs/vscode/`. Every tab's line is true of the package as it ships.
  - Check every sentence on the page against what the code does.
  - `plan.md`: set its dates so that on 24 December 2026 some tasks are done, some under way and some ahead, as its README section describes.
  - `public/og.png`, 1200x630, under 300 KB: the name, the headline and one of Relay's own drawings on the page's paper color. It is generated by a script in `scripts/`, so it can be made again (`npm run og`, already in `package.json`, runs `scripts/og.mjs`).
  - `README.md` of the app: the new folders, the Worker, `serve`, `deploy`, the analytics key.
- Invalid inputs: a browser that refuses the clipboard: the command stays selectable and nothing claims it was copied.
- Tests: `start.spec.ts` and `hosts.spec.ts` for what changed, including copying the command and the refused clipboard.
- Mutations: the button copies the docs address instead of the command; "Copied" shows after a refused write.
- Decisions: the owner's taste rules from lane 2/b hold. Nothing is added that a visitor doesn't need: no logos, quotes, numbers or feature grid. Relay's layout doesn't change.
- Done when: `rr page` passes for `start`, `hosts`, `fit`, `access`, `theme`, `write` and `scale`, and the page has been looked at at 390 and 1440 px in both themes.

#### Lane c brief (phase 3): Playground and Read

- Goal: someone who opens a shared Playground link can find out what Relay is and how to install it.
- Behavior: the brand in the header links to the page above Playground (`../`, a relative address, because the build works under any path) and has a "Docs" link beside "Read" (`../docs/`). The title is "Relay Playground". A meta description. A favicon that the policy allows. On the phone width everything in the header still fits at 320 px.
- Leaving with unsaved edits already has a rule in the app; a link away follows it. Find how `app.mjs` guards a draft first.
- Served alone (`npm start`, the candidate's zip), `../docs/` doesn't exist. Use `https://relay.steamfield.io/docs/` for Docs then: simplest is to always use the full address for both links. Decide by what keeps the build relative and the policy intact, and say which.
- Never add analytics, a request to another origin, or anything that sends the diagram.
- Tests: `tests/playground-shell.test.mjs`: the links and title, no request leaves the origin, the header fits at 320 px.
- Mutations: a favicon from another origin; the brand link replaces `#playground` content in the same page.
- Done when: `rr t tests/playground-shell.test.mjs tests/playground.test.mjs` passes, with any other test that reads the header.

### Phase 4: publish

Runs inline, after the owner approves the merge. Not a build phase: each step is checked before the next.
Depends on: phase 3

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |

1. Merge to `main`. Tag `research-archive` on the last commit that has the research folders.
2. Create `steamfield/relay`, push `main` and that tag, wait for CI on the commit. If it fails, fix it before going on. The repository is public from here.
3. Deploy the site and check it at its address. To go back: `wrangler rollback`.
4. Push `v0.1.0`. The workflow builds and tests the archive, then its publish job fails, because npm doesn't know the package yet.
5. Download that archive, compare its hash with the one the workflow printed, and publish it with the owner's npm login. A version can't be reused, so a bad one is deprecated and followed by 0.1.1.
6. Limit the GitHub environment `npm` to `v*` tags, and turn on private vulnerability reporting. Rerun the failed job: it finds the same integrity on npm, does nothing, and the GitHub release follows. The owner sets up npm's trusted publisher just before 0.1.1, because npm drops one that publishes nothing within two days.
7. Install from npm in an empty folder and run the commands in the docs.

## Log

- Baseline at `bed5e04`: library gate 9,313 pass, 0 fail, 27 skipped.
- Plan critique, opus: eight findings, all checked and applied. Two changed the design: the npm README is the root README, and the first npm version is the workflow's own archive.
- Lane 2/d is `review: lane`, because it holds the npm publishing identity.
- Phase 1 review, opus: six findings. Five fixed. `draw_diagram` keeps its link, which `Plans/agent-tools.md` asks for, and a test now covers it. Rejected: Mermaid as a dev dependency, because the script needs two versions and runs by hand.
- Lanes write their own tests in phase 2 and 3, from the cases and mutations in their briefs, because the scaffold would otherwise hold every lane up.
- Lane 2/a: accepted. `Language.md` is titled "Language reference". Published pages do need `'unsafe-inline'` styles, which the old guide got wrong.
- Lane 2/d review, opus: five findings, all fixed on the lane. The `publish` job uses the GitHub environment `npm`, so npm can refuse a tag that skips the checks.
- Lane 2/c: accepted, with `utm_source`, `utm_medium` and `utm_campaign` added back on the lane, or nobody could tell which post brought a visitor.
- Lane 2/b: accepted. Drawings are composed for 768 px, docs pages jump to a heading instead of gliding, and every build draws every page again.
- Lane 3/a: accepted. The two drawings in the README's picture stand one above the other, because side by side neither can be read at GitHub's width.
- Lane 3/c: accepted. Both header links use the full address, so they also work when Playground is served alone.
- Lane 3/b: accepted. The picture for shared links has its own two-part diagram, because feeds show it small.
- npm warned about four known vulnerabilities on a first install. `markdown-it` and `hast-util-from-html` moved to fixed versions and take compatible updates. Astro's own dependency on `svgo` still has warnings, with no fix out; it only runs on our icons at build time.
- Final review, two opus reviewers: 13 findings, 12 fixed. The npm archive test failed on the owner's own machine, because the license names them; tests now hold the whole Playground policy, links to missing files, the color of Relay's lines and the GitHub release step.
- Every artifact's notices now open with Relay's own license, instead of naming a file that only the npm archive has.

## Not done yet

The owner put these off on 25 December 2026. The repository, the site and the tag `v0.1.0` are public. The npm package isn't, so `npm install @steamfield/relay` fails, although the README and the docs tell people to run it.

**Publish 0.1.0 to npm** (steps 5 to 7 of [phase 4](#phase-4-publish)).

1. The owner runs `npm login` with an account that can publish under `@steamfield`.
2. Download the archive the release workflow built: `gh run download 51759398999 -R steamfield/relay -n release -D <folder>`. GitHub keeps it until 25 March 2027. Its SHA-256 is `e63e9f6ae27a3b135f048d71a4107a3df5b4ca2c57e581479224cb5953943de8`.
3. From a checkout of `v0.1.0`, run `node scripts/release/cli.mjs publish <folder>`.
4. Rerun the failed job: `gh run rerun 51759398999 -R steamfield/relay --failed`. It finds the same bytes on npm and makes the GitHub release. GitHub allows a rerun for 30 days, so until 24 January 2027. After that, make the release by hand.
5. Install the package in an empty folder and run the commands in the docs.
6. Set up npm's trusted publisher just before 0.1.1, not now.

**Cloudflare settings for the site**, in the dashboard: turn on "Always Use HTTPS", and exclude `relay.steamfield.io` from Web Analytics.

Cloudflare for saved diagrams is separate, and waits on [its own decisions](saved-diagrams.md#decisions-for-the-owner).

## Follow-ups

- `readme`, `docs`, `guides` and `guides-regressions` tests each parse fences themselves, and the README's anchors aren't numbered when a heading repeats. Move that into one helper.
- Astro's `svgo` has npm warnings with no fix out.
- Node 24 or newer leaves out people on Node 22.
- On a phone, Relay's step controls stay on screen and take about half of it (`src/player/controls.css`).
- The site has no privacy page. It sets no cookies, but it does send page views and a few clicks to PostHog.
- The dates in the landing page's plan (`apps/landing/src/diagrams/plan.md`) are fixed, so its "under way" task ends on 1 January 2027.
- Not on the first day: the VS Code Marketplace, and an MCP server people don't have to install.
