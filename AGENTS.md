# Relay

Instructions for coding agents working in this repository. Keep this file short, because every session loads it. Detail about one area goes in `.claude/rules/` or in the doc that owns it.

## What this is

Relay is a TypeScript library that draws the Mermaid diagrams in a Markdown file. It reads Mermaid's syntax and draws flowcharts, sequence, state, ER and class diagrams, Gantt charts, pie charts, XY charts, mindmaps, timelines and Git graphs itself. The drawings look finished without styling, comments in the source (`%%@...`) animate what happens step by step, and a part can hold a diagram of its own. It's a general tool for system diagrams.

Someone who isn't an engineer must be able to read a diagram Relay draws. That decides most design arguments.

It's published as [`@steamfield/relay`](https://www.npmjs.com/package/@steamfield/relay) under the MIT license. The site, docs and Playground are at https://relay.steamfield.io, and the code at https://github.com/steamfield/relay. The root `package.json` stays `private`, so that only the archive the release workflow tested can be published.

## Commands

Run these from the repository root with Node 24. If one is wrong, fix it here in the same change.

| Command | What it does |
| --- | --- |
| `npm ci` | Install. The landing page and the command have their own lockfiles: `npm --prefix apps/landing ci`, `npm --prefix apps/cli ci` |
| `npm run build` | Empty the library's part of `dist/` and compile `src/` to it. Tests and scripts import `dist/`, so build after every source change |
| `npm run check` | Types only |
| `npm run build && node --test tests/<file>.test.mjs` | One test file, where the hosts in `.rr.yaml` aren't all set up |
| `npm run build:cli` | The library, then the `relay` command in `dist/cli/`. Packing needs it, and so do the packaging, site and guides tests |
| `rr t tests/<file>.test.mjs …`, `rr page e2e/<file>.spec.ts …` | Test files on the first free of `m4-mini`, `m1-mini` (macOS) and `prod` (Ubuntu), which is where to run them. `rr page-unit <file>` and `rr cli-unit <file>` do the same for the landing page's and the command's unit tests, `rr cli-e2e` and `rr page-worker` for their other tests |
| `rr t` or `rr library`, `rr page` | Every library test or every landing browser spec, split over those hosts |
| `rr gate` | Every gate at once, split over those hosts. The way to run them when the work is finished |
| `rr verify`, `rr cli`, `rr landing` | One gate, whole, on `prod` |
| `npm run verify` | The library's gate: every test, bundle checks, a packed install |
| `npm --prefix apps/cli run verify` | The command's gate |
| `npm run build:web && npm --prefix apps/landing run verify` | The landing page's gate, about three minutes |
| `npm start` | Playground and Read at http://localhost:4322/relay/ |
| `npm --prefix apps/landing run dev` | The landing page |
| `npm run diagrams -- <file.md> [--width <px>] [--out <folder>] [--phone]` | What Relay drew in a file: sizes, warnings, and a picture of every view |
| `npm run candidate`, then `npm run candidate:check` | Build and test a release candidate. Slow, and only needed when public exports, packaging or the VS Code extension change |
| `npm run candidate:desktop` | Install the candidate's extension in a real, offline VS Code in both trust modes. Needed when the extension changes |
| `node scripts/release/cli.mjs check v<version>` | Whether the tag, `package.json` and `CHANGELOG.md` agree, before you tag a release |

Run tests with [`rr`](.rr.yaml) 0.33.0 or newer, not on the machine you write on. It copies the working tree to a host, committed or not, and waits up to 45 minutes for its turn while other runs have it, so give the background command a longer limit, e.g. `timeout -k 15s 65m rr gate`. If a host stops responding, use `rr ps` and retry a focused run with `--host` on a reachable host. Never unlock the host to get in sooner. On a host with slots, runs with a path share it, and the full library, landing and gate suites take it alone. `rr hook` (set up in `.claude/settings.json` and `.codex/hooks.json`) refuses a local test run, whole or one file, and names the `rr` command to use. `RR_LOCAL=1` in front of the command lets one through. Building, `npm run check` and looking at a drawing are fine locally.

While editing, pass files. Put runner flags after `--`, as in `rr t -- --test-name-pattern='a folder' tests/architecture.test.mjs` or `rr page -- e2e/docs.spec.ts --project=phone`. Paths for the site and command start in their app. For several slow files use `rr t --shards 3 tests/blocks.test.mjs tests/press.test.mjs tests/transit.test.mjs`. Use at most one shard per file with Node.

For a short result, use `rr t --no-phases tests/architecture.test.mjs >/dev/null`. Keep stderr. Read `details.summary` and `details.failures` in the result, and check `no_tests` even on exit 0. A parallel failure names the shard, its `tests` and its `log_file`. Read that log before rerunning just the failing file. For a build error, the log has the compiler output.

The gates run in CI (`.github/workflows/library.yml`). Install Chromium once with `node_modules/.bin/playwright-core install chromium`.

### Release

Change the version with `npm version <version> --no-git-tag-version`, add its section to `CHANGELOG.md`, and merge to `main`. When CI has passed on that commit, push the tag `v<version>`. `.github/workflows/release.yml` packs the archive once, tries it, publishes those bytes to npm and makes the GitHub release. A version ending in `-rc.1` goes out under npm's `rc` tag. If a job fails, rerun it: a version npm already has with the same bytes is left alone. Only the owner pushes a tag.

npm lets the workflow in through a trusted publisher, which can only be set up for a package that exists. So the owner publishes the first version by hand: download the `release` artifact from the workflow run, compare its SHA-256 with the one the build job printed, and run `node scripts/release/cli.mjs publish <folder>`. The trusted publisher names `release.yml` and the GitHub environment `npm`, which only `v*` tags may use. Allow `npm publish` in its settings. npm drops the setup if nothing is published through it within two days, so make it just before the next version.

## Map

```
src/
  contract.ts   the types every module shares: View, Diagram, Diagnostic, Result
  links.ts      names links and finds the one between two parts
  paths.ts      joins, splits and spells view paths
  parts.ts      says which parts a view counts as its own
  outline.ts    sizes and outlines that layout, payload and render share
  groups.ts     says who is in which group
  limits.ts     how much a diagram of each type can hold
  address.ts    decides which web addresses may become links
  sentences.ts  joins names and counts things in what Relay writes
  *-words.ts    the words Relay adds to sequences, states, tables and plans; plan-dates.ts reads a plan's days
  read-options.ts  reads what a host passes to a public function
  source/       reads one fence: the graph with Mermaid's parser (mermaid/), %%@ commands, positioned errors. Pure
  markdown/     finds fences in a document, joins connected views, edits source by exact range
  story/        steps to snapshots; samples any instant. No geometry, no timers
  layout/       measures text, places parts, routes links (ELK). Doesn't know the clock
  picture/      draws pies, XY charts, mindmaps, timelines and Git graphs, checks their SVG and gives each color a role
  core/         compile and prepare: source, story and layout together
  color/        Relay's palette and a team's colors: works them out, checks contrast, colors charts
  theme/        the five themes as data, and the check of the `theme` option. render/prints/ draws them
  payload/      validates and encodes what a published page carries. Strict: unknown fields are refused
  render/       escaped SVG and HTML from a prepared diagram; prints/ has how each theme draws a shape
  player/       plays one figure in the browser. Never imports the compiler
  explorer/     moves between connected views. Never imports the compiler
  publish/      whole documents to figures; the remark plugin; findings for authors
  reader/       a Markdown reader to embed, with its worker
  link/         packs a document's diagrams into a Playground link, and reads one back
  fonts/        Bitter and Rubik, which a host loads for the themes that use them
  author/       tells an author what was drawn and edits it; for VS Code, scripts and the command
apps/
  landing/      the site: the landing page, and docs/ as pages (Astro, Tailwind, GSAP, a Cloudflare Worker). See its README
  web/          Playground and Read; preview/ is the page `relay preview` opens
  vscode/       the extension
  cli/          the relay command (Effect), which ships in the package. See its README
  site/         an example of a published site, used by the tests
docs/           what users read, and the source of the site's /docs/. src/docs/pages.ts in the site lists the pages
tests/          node:test, through the public entries. tests/candidate/ needs a built candidate
scripts/        build, local servers, the README's pictures (readme-images.mjs)
  candidate/    builds and tests a release candidate
  release/      checks a version and publishes its tested archive to npm
```

Data goes one way: source, then markdown, core, publish, then a page. [Architecture.md](Architecture.md) has the module rules.

## Which document owns what

| Question | Owner |
| --- | --- |
| What's done and what's next | [Plans/](Plans/README.md) ranks the open work and lists every plan. The [project tracker](Plans/tracker.md) has each RFC's status. Finished plans are in `Plans/done/` |
| Syntax and timing | [Language.md](Language.md) |
| How it looks and moves | [DESIGN.md](DESIGN.md) |
| What readers and authors can do | [Product.md](Product.md), [Apps.md](Apps.md) |
| Modules and boundaries | [Architecture.md](Architecture.md) |
| Why a decision was made | [RFCs/](RFCs/README.md), each with a delivery plan in `Plans/` |
| What users read | [docs/](docs/getting-started.md), and [README.md](README.md) for GitHub and npm. The README takes only full `https://` addresses |

Change the owner first, then whatever repeats it. `RFCs/`, `Plans/` and `specs/` record past work, so don't update them to match new behavior. The mocks, studies and recordings they link to are at the tag `research-archive`: `git show research-archive:<path>` prints one.

## Rules that aren't obvious from the code

- Public functions return `Result`, never throw. A diagnostic has a code, a sentence, a repair, and a range at the exact token.
- `dist/` is build output. Edit `src/`.
- `theme` is the look and `mode` is light or dark. A theme never moves anything or changes what a drawing says. `checkTheme` in `tests/theme-checks.mjs` holds all five to the same rules, so after a change to drawing, run `tests/theme-checks.test.mjs` and the tests of the other four: `press`, `blueprint`, `transit` and `blocks`.
- A test holds what a reader would notice: nothing cut off, nothing covering anything else, an arrow that meets its part, a page that doesn't scroll sideways. Hold an exact position only in a layout measured by the test itself, never for text a browser drew. Compare a size that was worked out within a tight range (`near` in `tests/look-fixtures.mjs`), never with an exact decimal. The system fonts of CI, `prod` and `m4-mini` differ, and all have to pass.
- Node runs the test files side by side and the tests in one file one after the other, so a file that takes minutes leaves cores idle at the end. Split it, as `tests/theme-mixes-*.test.mjs` are.
- The `.mjs` files in `src/` aren't type-checked (`allowJs` without `checkJs`). Write new modules in `.ts`.
- A new public export needs a line in `tests/candidate/consumer.test.mjs`. Nothing in the normal gate notices if you forget.
- Work on a branch. Merge to `main` after the owner approves. The remote is public, so push only when the owner asks.
