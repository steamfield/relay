# Plan: public release

Skill: deliver. Profile: deliver. On resume, re-read shared/lane-dag.md before anything else.
plan_graph: /Users/riley/.claude/plugins/cache/claude-essentials/ce/6.3.2/shared/scripts/plan_graph.py
Started: 24 December 2026. Timebox: none. Landing branch: deliver/public-release.
Gate: `rr verify && rr cli && rr landing`. Filtered tests: `rr t tests/<file>.test.mjs`, `npm --prefix apps/landing run test -- <file>`, `npm --prefix apps/cli run test -- <file>`. Typecheck: `npm run check`, `npm --prefix apps/landing run check`, `npm --prefix apps/cli run typecheck`.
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

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | docs/, tests/docs.test.mjs, tests/docs-regressions.test.mjs, tests/guides.test.mjs, tests/guides-regressions.test.mjs, tests/gantt-guides.test.mjs, tests/gantt-guides-regressions.test.mjs, tests/pictures-guides.test.mjs, tests/pictures-guides-regressions.test.mjs, tests/structure-guides.test.mjs, tests/structure-guides-regressions.test.mjs, apps/cli/tests/skill.test.ts, README.md, Product.md, Apps.md, apps/vscode/README.md | contracts | | opus | pending | | every docs test passes and docs/install.md is gone |
| b | M | apps/landing/src/docs/, apps/landing/src/pages/docs/, apps/landing/src/pages/llms.txt.ts, apps/landing/src/pages/llms-full.txt.ts, apps/landing/src/pages/robots.txt.ts, apps/landing/src/layouts/DocsLayout.astro, apps/landing/src/layouts/BaseLayout.astro, apps/landing/src/layouts/SiteHeader.astro, apps/landing/src/layouts/SiteFooter.astro, apps/landing/src/styles/docs.css, apps/landing/src/content.config.ts, apps/landing/astro.config.mjs, apps/landing/e2e/docs.spec.ts | contracts, apps/landing/README.md | | opus | pending | | docs unit and browser tests pass |
| c | M | apps/landing/src/analytics/, apps/landing/e2e/analytics.spec.ts | contracts | | opus | pending | | analytics tests pass |
| d | M | scripts/release/, tests/release.test.mjs, .github/, CONTRIBUTING.md, SECURITY.md, CHANGELOG.md | contracts, scripts/candidate/library.mjs | | opus | pending | | release tests pass |

### Phase 3: what a newcomer sees first

Demo: the README on GitHub's renderer, and the landing page from a cold start.
Depends on: phase 2

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | README.md, .github/images/, AGENTS.md, tests/readme.test.mjs | docs/getting-started.md | | opus | pending | | README links and examples pass |
| b | M | apps/landing/src/sections/, apps/landing/src/diagrams/plan.md, apps/landing/src/components/, apps/landing/src/site.ts, apps/landing/e2e/start.spec.ts, apps/landing/e2e/hosts.spec.ts, apps/landing/public/og.png, apps/landing/README.md | DESIGN.md | | opus | pending | | landing gate passes |
| c | S | apps/web/, tests/playground.test.mjs, tests/read.test.mjs | contracts | | sonnet | pending | | Playground and Read tests pass |

Phase 2's scaffold adds the dependencies (`@astrojs/markdown-remark`, `posthog-js`, `wrangler`) and lockfile, the `serve` and `deploy` scripts, stubs for every new module with BaseLayout already calling `src/analytics/start.ts`, and a placeholder for every docs page so lane b builds before lane a lands. The Worker config, headers and their test are written inline while the lanes run.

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
6. The owner sets the trusted publisher on npm. Rerun the failed job: it finds the same integrity on npm, does nothing, and the GitHub release follows.
7. Install from npm in an empty folder and run the commands in the docs.

(Briefs and test cases for phase 2 are written before its dispatch, and phase 3's while phase 2 runs.)

## Log

- Baseline at `bed5e04`: library gate 9,313 pass, 0 fail, 27 skipped.
- Plan critique, opus: eight findings, all checked and applied. Two changed the design: the npm README is the root README, and the first npm version is the workflow's own archive.
- Lane 2/d is `review: lane`, because it holds the npm publishing identity.
- Phase 1 review, opus: six findings. Five fixed. `draw_diagram` keeps its link, which `Plans/agent-tools.md` asks for, and a test now covers it. Rejected: Mermaid as a dev dependency, because the script needs two versions and runs by hand.

## Follow-ups
