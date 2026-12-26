# Plan: Relay release candidate

Skill: deliver. Profile: deliver. On resume, re-read shared/lane-dag.md before anything else.
plan_graph: /Users/riley/.claude/plugins/cache/claude-essentials/ce/6.3.2/shared/scripts/plan_graph.py
Status: done, approved and merged to main 2026-12-22. Started: 2026-12-22. Timebox: none. Landing branch: deliver/candidate.
Gate: `npm run verify` (20s). Filtered tests: `node --test tests/NAME.test.mjs`. Typecheck: `npm run check`.
Runner: plain commands. Browser tests read `.qa/web`, so run `npm run build:web` first in a fresh worktree.
Worktree setup: `npm ci`.

## Spec

RFC 024 assembles one reproducible revision of the library, web app, example site and VS Code extension, proves the packaged outputs work together, and freezes them with the pilot materials. The reviewers in RFC 025 and the pilot owner in RFC 026 use the result. Sources: [RFC 024](../../RFCs/024-candidate.md), [Apps](../../Apps.md#walkthrough-for-acceptance), [Quality bar](../../Quality-bar.md#release-pilot), [Plan 08](../04-release/08-package-and-handoff.md).

In scope:

- `npm run candidate` builds every artifact from a clean commit and writes one manifest. The same commit builds byte-identical artifacts twice.
- Library archive, zipped web app, VSIX, zipped static example site, one-page author guide and install README.
- Checks that run against the packaged artifacts, never the source tree: clean consumers, exports and types, offline use, base path, content policy, exclusions, dependency notices.
- The portability walkthrough across Read, Playground, the extension host and a real remark build, on the mixed article and Shop. Nonposter exports and the detached child in both apps.
- The installed VSIX in trusted and Restricted Mode, offline at host level, disabled and reloaded with a panel open, then removed.
- Pilot materials for RFC 026: R1 ballots, R2, R3, R5 and R6 task scripts, three unseen recovery variants for each reference story (rr and Foreman), a practice story, answer keys and scoring.
- A frozen manifest with evidence in `evidence/024/README.md` and the tracker row updated.

Out of scope: publishing anywhere, running participant sessions, the RFC 025 review matrix, the reference page substitution, accessibility and performance review, Obsidian and VitePress, new diagram features. Defects found here are fixed in the owning module with a regression test; redesigns are not.

Assumptions, which Riley can override:

- The project has no license file. The candidate records that as an open release decision for RFC 027 and does not choose one. Dependency notices are included, including the EPL-2.0 text for elkjs.
- The version stays 0.1.0-alpha.0 and `private: true`. The VSIX stays 0.1.0 and unsigned.
- Frozen artifacts are committed under `evidence/024/artifacts/`, following the VSIX in `evidence/023/`. The manifest names the source commit they were built from, which is the parent of the commit that stores them.
- Internal testers are the agents running these checks. Their results are rehearsal, never R1 to R6 evidence.
- Host-level offline means the desktop and extension host processes run under a macOS sandbox profile that denies network access except loopback.

Error model: build and check scripts throw an `Error` whose message names the artifact, the file and the rule that failed, keep the original error as `cause`, and exit 1. They never leave a partial candidate: output is assembled in a temporary directory and renamed into place only when complete. A cold npm cache with no network is reported as the npm failure it is, naming the project being installed. A dirty working tree is an error unless `--allow-dirty` is passed, and then the manifest says `dirty: true` and `freeze` refuses it.

## Contracts (scaffold commit)

Output layout, in `.qa/candidate/`:

    manifest.json
    relay-diagrams-0.1.0-alpha.0.tgz
    relay-web.zip
    relay-example-site.zip
    relay-diagrams-0.1.0.vsix
    AUTHOR-GUIDE.md
    INSTALL.md

`manifest.json` has this shape, with keys in this order and artifacts sorted by file name:

    {
      "schema": 1,
      "candidate": "<first 12 hex digits of the sha256 of the manifest with this field empty>",
      "source": { "revision": "<commit>", "dirty": false, "lockfile": "<sha256>" },
      "tools": { "node": "...", "npm": "...", "playwright": "...", "chromium": "...", "webkit": "...", "vscode": "<engines.vscode>" },
      "artifacts": [{ "file": "...", "kind": "library|web|site|extension|guide", "bytes": 0, "sha256": "..." }],
      "inputs": [{ "file": "Examples/shop.md", "sha256": "..." }]
    }

`inputs` lists everything a reviewer or participant sees or is scored against that is not inside an artifact: `Examples/`, `Scenarios.md`, `Language.md`, `Quality-bar.md`, `src/layout/advances.json` (the font metrics), `tests/candidate/`, `scripts/candidate/` and all of `pilot/`, including screenshot baselines. `cli.mjs` holds the list, and the phase that adds `pilot/` adds it there; a listed path that does not exist is an error. `candidate` is computed from the exact file text, two-space JSON with a final newline, with `candidate` set to an empty string. A changed ballot therefore changes the candidate ID. Browser versions come from Playwright's own registry file, so the manifest does not depend on the machine.

No timestamps, absolute paths, user names or host names appear in any artifact or in the manifest.

Layout:

    scripts/candidate/
      cli.mjs          entry point for the npm scripts; wires steps and prints, no logic
      assemble.mjs     orders the steps and replaces the previous candidate only on success
      source.mjs       copies the commit's files into a clean temporary project and installs it
      freeze.mjs       verifies a candidate, refuses a dirty one and copies it to its durable location
      archive.mjs      writes a deterministic zip from a directory (implemented in the scaffold)
      manifest.mjs     builds, reads and verifies the manifest; pure except for reading the files it hashes
      library.mjs      stages and packs the npm archive
      notices.mjs      derives bundled packages from esbuild metafiles and collects their license texts
      run-step.mjs     starts one step in the clean project and passes its failure reason back
      steps.mjs        the five real build steps; runs as its own process inside the clean project (scaffold)
      open.mjs         unpacks a candidate into a temporary directory for checks; removes it afterwards
    apps/site/
      package.json     the site's own pinned dependencies, with package-lock.json (scaffold)
      build.mjs        builds the static example site from an installed library archive
      page.mjs         turns one Markdown document into a page with the unified pipeline
      site.css         page styles only; figures use the packaged CSS
    docs/
      author-guide.md  one page for a Mermaid user; becomes AUTHOR-GUIDE.md
      install.md       install, embed, remove and roll back; becomes INSTALL.md and the package README

Signatures:

    archive(directory: string, output: string): Promise<void>
    buildManifest({ project, directory, source, tools, artifacts, inputs }): Promise<Manifest>   artifacts is [{ file, kind }]; inputs are paths under project
    serialize(manifest): string
    verifyManifest(directory: string): Promise<Manifest>          throws on a missing, extra or changed file
    packLibrary({ project, output }): Promise<string>             returns the archive file name
    collectNotices(project: string, inputs: string[]): Promise<string>     inputs are metafile paths; library dependencies are always included
    buildWeb({ output }): Promise<{ inputs: string[] }>           exported by scripts/web/build.mjs
    exportSource({ project, allowDirty }): Promise<{ directory, revision, dirty, lockfile, close(): Promise<void> }>
    assemble({ project, output, allowDirty, steps, inputs }): Promise<Manifest>
    freeze({ from, to }): Promise<Manifest>                                throws on dirty: true or a non-empty target
    openCandidate(directory: string): Promise<{ manifest, library, web, site, extension, close(): Promise<void> }>   library and extension are file paths, web and site are unpacked directories
    buildSite({ library, output }): Promise<void>                 library is the path of the .tgz
    buildExtension({ output, notices? }): Promise<{ inputs: string[] }>    exported by apps/vscode/build.mjs; notices is (inputs) => Promise<string>, called after bundling

Every zip has sorted entries, a fixed timestamp of 1980-01-01, no extra fields and mode 0644. `archive.mjs` uses the system `zip`, as the VSIX build already does.

Every build runs in the clean project from `exportSource`, never in the caller's checkout. That keeps stale `dist/` files out of the archive and keeps `.qa/web` stable for browser tests running at the same time. `--allow-dirty` copies tracked and untracked files that git does not ignore. Bundle inputs are reported relative to the project.

`THIRD-PARTY-NOTICES.txt` sits at the root of the library archive, the web zip, the site zip and the VSIX's `extension/` folder.

## Phases

### Phase 1: One command builds a reproducible candidate (MVP)

Demo: `npm run candidate && npm run candidate:verify`, then open the unzipped example site.
Scaffold: af5bca76b78f6d378c2efc2d66885311eeb4581c
Tag: candidate-phase-1
Test cases, in `tests/manifest.test.mjs` (lane a), `tests/packaging.test.mjs` (lane d), `tests/site.test.mjs` (lane b), `tests/guides.test.mjs` (lane c) and `tests/candidate/build.test.mjs`, which needs every lane and runs at the end of `npm run verify`:

- Two builds of one revision give identical manifests and identical bytes for every artifact.
- A stale file planted in `dist/` or `.qa/web` reaches no artifact.
- A changed pilot or example file changes the candidate ID.
- `freeze` refuses a dirty candidate and a target that already holds files.
- `verifyManifest` rejects a changed byte, a missing file and an extra file, naming the file each time.
- A dirty tree fails without `--allow-dirty` and is marked in the manifest with it.
- A step that fails leaves the previous candidate untouched and no temporary directory.
- The library archive contains only `dist/`, `package.json`, `README.md` and `THIRD-PARTY-NOTICES.txt`, and its README is the install guide, not the project tracker.
- Notices cover every package bundled into the web app, extension and library dependencies, with license text. A dependency with no license text fails the build by name.
- No artifact contains the project path, the home directory, a user name, `experiments/`, `mocks/`, `evidence/` or a source map.
- The site build uses only the packed library: it fails if the archive is missing an export it needs.
- The site has a page for Shop, Platform and the mixed article, works from a nested base path, loads no other origin, and shows ordered figures and explanations with JavaScript disabled.
- A site page with one damaged player payload keeps that figure readable and its neighbor playable.
- Every Relay fence in the author guide compiles, every documented diagnostic code exists, and every JavaScript example in the install guide runs against the packed library.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | scripts/candidate/assemble.mjs, scripts/candidate/manifest.mjs, scripts/candidate/source.mjs, scripts/candidate/open.mjs, scripts/candidate/freeze.mjs, tests/manifest-regressions.test.mjs | contracts, scripts/consumer.mjs | tests/manifest.test.mjs | opus | merged | deliver/candidate-1a | manifest tests pass |
| d | M | scripts/candidate/library.mjs, scripts/candidate/notices.mjs, apps/vscode/build.mjs, scripts/web/build.mjs, tests/packaging-regressions.test.mjs | contracts, scripts/consumer.mjs | tests/packaging.test.mjs | codex gpt-6.3-astra | merged | deliver/candidate-1d | packaging tests pass |
| b | M | apps/site/build.mjs, apps/site/page.mjs, apps/site/mount.mjs, apps/site/site.css, tests/site-regressions.test.mjs | contracts, evidence/018/site.mjs, scripts/web/embed.mjs | tests/site.test.mjs | codex gpt-6.3-astra | merged | deliver/candidate-1b | site tests pass |
| c | M | docs/, tests/guides-regressions.test.mjs | contracts, Language.md, evidence/020/README.md | tests/guides.test.mjs | opus | merged | deliver/candidate-1c | guide tests pass |

#### Lane a brief

- Goal: a candidate is assembled from one clean commit, described by one manifest, verified, opened for checks and frozen.
- Interface: `exportSource`, `assemble`, `buildManifest`, `verifyManifest`, `openCandidate` and `freeze` from Contracts. `steps` is `{ web, library, site, extension, guides }`; each receives `{ project, output, staging }`, where `staging` is an empty directory for that step alone, writes its artifact into `output` and returns `[{ file, kind }]`. Tests pass stand-ins. `cli.mjs` in the scaffold supplies the real ones, which run `steps.mjs` in the clean project.
- Behavior: read the revision and dirty state from git, copy the files, run `npm ci --prefer-offline --ignore-scripts`, run the steps in the order web, library, site, extension, guides, build the manifest, verify it, then rename into place. The temporary project is removed on success and failure.
- Entry points: `assemble`, `verifyManifest`, `openCandidate` and `freeze` all read a manifest. They share one reader that checks the schema.
- Invalid inputs: not a git checkout, a dirty tree, a tracked file deleted in a dirty tree, file names with spaces or accents, a step that throws or returns a file it did not write, an unreadable or malformed manifest, an unknown schema, an artifact path containing a separator, a zip entry that escapes its target. Each throws with the file or step named.
- Mutations: ignore extra files in `verifyManifest`; rename before verifying; build in the caller's checkout; hash only the artifacts into the candidate ID.
- Decisions already made: see Assumptions and Contracts. Check the manifest's structure before its ID, so a bad path is named.
- Out of scope: what the real steps produce, publishing, signing, version bumps.
- Done when: `node --test tests/manifest.test.mjs tests/manifest-regressions.test.mjs` and `npm run check` pass.
- Review: `lane`, because the manifest is the saved format RFCs 025 to 027 compare against.

#### Lane d brief

- Goal: the library archive, web build and VSIX can each be produced by a function, byte for byte the same every time, with notices for the code they contain.
- Interface: `packLibrary`, `collectNotices`, `buildWeb` and `buildExtension` from Contracts, using `archive` from the scaffold.
- Behavior: `packLibrary` stages `dist/`, `docs/install.md` as README, the notices and a `package.json` without `scripts` and `devDependencies`, then runs `npm pack` there. The library's notices cover its installed dependency closure, so its `inputs` are empty. `buildWeb` empties its output directory first. `buildWeb` and `buildExtension` wrap the code that runs at module top level today and return their esbuild metafile inputs. The commands `node scripts/web/build.mjs` and `node apps/vscode/build.mjs [path]` keep working with the same defaults.
- Entry points: `npm run build:web` and `npm test` call `scripts/web/build.mjs`; `scripts/web/server.mjs` reads `.qa/web`; `tests/vscode.test.mjs` bundles the host itself. `scripts/consumer.mjs` packs the repo root for the existing gate and stays as it is. Neither bundler emits source maps today; keep it that way.
- Invalid inputs: `docs/install.md` missing, `dist/` missing, a bundled package with no license text, a metafile path outside the project. Each throws with the file or package named.
- Mutations: use plain `zip` for the VSIX; leave a transitive package out of the notices; ship the root README; leave `devDependencies` in the packed manifest.
- Decisions already made: the notices open with a line saying Relay's own license is undecided.
- Out of scope: the manifest, candidate assembly, behavior of the built apps.
- Done when: `node --test tests/packaging.test.mjs tests/packaging-regressions.test.mjs tests/vscode.test.mjs` and `npm run check` pass.

#### Lane b brief

- Goal: a static example site that a maintainer could have built from the packed library alone.
- Interface: `buildSite({ library, output })`. It copies `apps/site/package.json` and `package-lock.json` into a temporary project, runs `npm ci --prefer-offline --ignore-scripts`, adds the archive with `npm install --no-save` and removes the project afterwards. The lockfile pins the library's transitive packages too, so a later rebuild cannot drift.
- Behavior: pages for `Examples/shop.md`, `Examples/platform.md` and `Examples/relay-walkthrough.md`, plus an index linking them. The site ships no build dependencies, so its notices are the packed library's own `THIRD-PARTY-NOTICES.txt`, copied to the site root. The packaged `reader.css` does not include `figure.css` or `interactive.css`; bundle the three into one file as `src/reader/styles.css` does. Use `remarkRelay` for the figures and `mountArticle` from `relay-diagrams/bootstrap` in one bundled script. `mountArticle` destroys every player in its container when one figure fails (`src/reader/bootstrap.ts`), and it searches only descendants, so give each root its own wrapper and its own mount. All URLs relative. One Relay stylesheet per page. The ordinary Mermaid sequence stays visible as source. Use the same quiet visual language as `apps/web`: system font, no single-sided borders, no decorative cards.
- Entry points: the page template and the script that mounts figures. Each page has one `<p role="status">` outside the figures that lists every figure that could not start, by title, with its diagnostic message.
- Invalid inputs: missing or corrupt archive, an archive without `./publish` or `./bootstrap`, a Markdown file that fails the strict build. Each throws with the file and first diagnostic; no partial output remains.
- Mutations: import from the source tree instead of the installed package; use root-absolute URLs; load the script from another origin; mount the whole page with one call.
- Decisions already made: marked fences plus supported plain flowcharts both render, so pass `plainFlowcharts: true`.
- Out of scope: a site framework, search, theming controls, dark mode toggle, server.
- Done when: `node --test tests/site.test.mjs tests/site-regressions.test.mjs` and `npm run check` pass.

#### Lane c brief

- Goal: a one-page author guide for someone who knows Mermaid, and an install README a maintainer can follow with only the candidate files.
- Interface: `docs/author-guide.md` and `docs/install.md`. JavaScript examples that should run are fenced as `js run`; Relay examples as `mermaid`. The tests extract them by those names.
- Behavior, author guide: start from the plain checkout graph, then the smallest complete story, a wait, a sender-first reply, a refused attempt and retry, ownership, a poster, and a nested view with `%%@view`. Say what a Mermaid-only viewer shows. It must not contain the R2 solution, which is a wait, a reverse confirmation and a retry on the checkout graph with the store renamed: use a different graph for those steps. Fits one printed page.
- Behavior, install guide: install the archive, render a figure in Node, publish with remark, embed the reader, load CSS, enhance precompiled pages, clean up, open the web build from any static host, install and remove the VSIX with the difference between its preview and the standard one, content policy needs, supported runtimes, no-script fallback, rollback for each artifact, known limits. State that GitHub rendering is unverified and that nothing is published.
- Entry points: `docs/install.md` is both INSTALL.md and the package README, so it links to nothing outside the candidate.
- Invalid inputs: not applicable beyond showing one failed compile and how to read its diagnostic.
- Mutations: a misspelled command in a guide example; a nonexistent diagnostic code; a `js run` example importing a path the package does not export; a link to a repository file.
- Decisions already made: write to the `ce:writer` and `ai-slop-writing` skills. Plain and specific, no marketing.
- Out of scope: the full language reference, screenshots, changing `Language.md` or the root README.
- Done when: `node --test tests/guides.test.mjs tests/guides-regressions.test.mjs` passes.

### Phase 2: The packaged outputs work together

Demo: `npm run candidate:check`, then `npm run candidate:desktop [-- <directory>]` on a Mac with VS Code. Both default to `.qa/candidate`.
Depends on: phase 1
Scaffold: 6fe1bf8942ab3244683935e412186d08caa4fded
Tag: candidate-phase-2

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | tests/candidate/consumer.test.mjs, tests/candidate/policy.test.mjs | contracts, scripts/consumer.mjs | | opus | merged | deliver/candidate-2a | clean Node, browser and TypeScript consumers pass offline |
| b | M | tests/candidate/walkthrough.test.mjs, tests/candidate/exports.test.mjs, tests/candidate/hosts.mjs | contracts, tests/vscode.test.mjs, tests/playground.test.mjs | | opus | merged | deliver/candidate-2b | both documents round-trip through every host |
| c | M | scripts/candidate/desktop/ | contracts, evidence/023/desktop.mjs | | codex gpt-6.3-astra | merged | deliver/candidate-2c | installed VSIX lifecycle recorded in both trust modes |

Phase 2 lanes write checks against an existing candidate, opened with `openCandidate(process.env.RELAY_CANDIDATE ?? '.qa/candidate')`. They import nothing from `src/`, `dist/` or `apps/`; library code comes from the installed archive. A check that fails because the product is wrong is reported with a minimal reproduction, never adjusted to pass. The landing session fixes the product in the owning module.

The scaffold adds `npm run candidate:check`, `tests/candidate/install.mjs` (copies the site's `package.json` and `package-lock.json` into a temporary project, runs `npm ci --offline`, then adds `library` with `npm install --no-save --offline`; a project without a lockfile needs registry metadata that the build does not cache) and `tests/candidate/serve.mjs` (serves an unpacked directory under a base path with a given content policy).

#### Lane a brief

- Goal: prove a maintainer can use the packed library and static web build in clean environments with no network.
- Interface: `tests/candidate/consumer.test.mjs` and `tests/candidate/policy.test.mjs`, using the scaffold helpers.
- Behavior: every export in the packed `package.json` imports in Node without browser globals, except the ones documented as browser-only; every export used from TypeScript in strict mode with `nodenext` and with `bundler` resolution type-checks; a browser bundle of `player`, `explorer` and `bootstrap` runs; removing and remounting a player leaves no duplicate controls or running animation; a precompiled figure works in a page with scripts disabled. The web build opens at `/` and at a nested base path under the policy in `scripts/web/server.mjs`, renders the mixed article in Read and an edit in Playground, and makes no request outside its base path. Node below the `engines` range is refused by npm with `engine-strict`.
- Entry points: all 17 exports, the web app's `index.html`, `embed.html` and worker.
- Invalid inputs: a stricter policy without `worker-src`, `style-src` without `'unsafe-inline'`. Record what the reader sees; it must be a readable page or a named error.
- Mutations: drop an export from a copy of the archive; add a source-only import; rewrite one asset address to be root-absolute; add a remote font to the web build's CSS.
- Out of scope: cross-host comparison, exports, VS Code.
- Done when: `node --test tests/candidate/consumer.test.mjs tests/candidate/policy.test.mjs` passes against a built candidate.

#### Lane b brief

- Goal: prove one document means the same thing in Read, Playground, the extension host and a remark build, and that a selected outcome exports as selected.
- Interface: `tests/candidate/hosts.mjs` exposes one adapter per host. Each returns, per diagram, `{ path, range, poster, theme, relations, transcript, owners, diagnostics }` read from what that host shows. `walkthrough.test.mjs` compares them; `exports.test.mjs` covers SVG export.
- Behavior: follow `Apps.md` "Walkthrough for acceptance" for the mixed article, Shop and the Foreman story. Carry the Markdown through Read, a scoped Playground edit, Apply, Download, the extension host, a reopen in Read and a remark build, and compare exact source bytes at each step. Foreman: select `held`, export; then `resume`, continue playback, export, and check the resumed worker, both answer hops and a renamed label in the SVG text and description. Reopening shows `held`. Shop: cursor at the root while `attempt` is selected in Retries; the panel export shows Retries and the editor export shows Shop. A detached child gives `E_REFERENCE`; Copy system reopens with four views.
- Entry points: panel export and editor export; Read's download and Playground's download; Apply and Copy system.
- Invalid inputs: an invalid edit that arrives during a navigation transition; one damaged player payload; a stale save after an intervening edit; scripts disabled.
- Mutations: an exporter that always returns the poster; an adapter that drops the last transcript step; CRLF normalized on download.
- Decisions already made: the extension host runs through the narrow VS Code fixture used in `tests/vscode.test.mjs`, loading `host.cjs` from the unpacked VSIX. Lane c covers the real desktop.
- Out of scope: the desktop application, performance, accessibility review.
- Done when: `node --test tests/candidate/walkthrough.test.mjs tests/candidate/exports.test.mjs` passes against a built candidate.

#### Lane c brief

- Goal: record how the installed VSIX behaves in the real desktop application through its whole life.
- Interface: `node scripts/candidate/desktop/run.mjs [candidate directory]` runs both trust modes in throwaway profiles and prints one JSON line per check. Reuse the approach in `evidence/023/desktop.mjs`; copy what is needed, since evidence files stay unchanged.
- Behavior: a clean profile and extension cache; install; Restricted Mode, then a trusted workspace; preview, edit, nested navigation, theme change, export; disable and reload the window with a panel open; enable again; uninstall; confirm the standard Markdown preview still renders its Mermaid diagrams at each stage. Run the application and its extension host under `sandbox-exec` with a profile that denies network except loopback, and prove the denial by having the driver extension attempt an outside connection and fail.
- Entry points: `run.mjs`, the driver extension, the sandbox profile, one module per stage.
- Invalid inputs: VS Code not installed, the sandbox refusing to start, a wrong candidate directory. Each ends with a named error and no leftover profile or process.
- Mutations: leave the panel behind after disabling; allow outside network in the profile; install a VSIX whose worker file is missing.
- Decisions already made: use the installed VS Code with separate `--user-data-dir` and `--extensions-dir`. Never touch Riley's profile, settings or open windows. Nested Electron sandboxing may need `--no-sandbox` under `sandbox-exec`; record it if so.
- Out of scope: marketplace publishing, other platforms, remote workspaces.
- Done when: both modes finish with every check passing and no `Code` process started by the run remains.

### Phase 3: Pilot materials are ready to run

Demo: `npm run pilot`, open the printed address and run one internal rehearsal of each task.
Depends on: phase 1
Scaffold: 6fe1bf8942ab3244683935e412186d08caa4fded
Tag: candidate-phase-3

The scaffold adds `pilot/index.html`, `scripts/pilot/server.mjs`, and `pilot/tools/package.json` with a lockfile pinning Mermaid, Beautiful Mermaid and Cinegram at the versions in `experiments/008`. Cinegram's launcher downloads a binary on first run, so the scaffold also records that binary's digest.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | pilot/ballots/, pilot/moderator/ballots.json, tests/pilot-ballots.test.mjs | contracts, experiments/008/render.mjs, Quality-bar.md | | codex gpt-6.3-astra | merged | deliver/candidate-3a | three unbranded graphs at both widths in three renderers |
| b | M | pilot/recovery/, pilot/facts/, tests/pilot-recovery.test.mjs | contracts, experiments/008/protocol.md, Scenarios.md | | opus | merged | deliver/candidate-3b | six matched variants and a practice story verified in three tools |
| c | M | pilot/tasks/, pilot/README.md, pilot/moderator/answers.md, tests/pilot-tasks.test.mjs | contracts, RFCs/026-pilot.md, Quality-bar.md | | opus | merged | deliver/candidate-3c | scripts, sheets, answer keys and scoring cover R1 to R6 |

The scaffold also fixes the shared shape: `pilot/facts/<story>.json` holds each story's facts, expected answers and event times; nothing under a participant-facing directory may contain an answer or a tool name. `pilot/moderator/` holds keys and is never served by `scripts/pilot/server.mjs`.

#### Lane a brief

- Goal: R1 ballots showing the same three plain graphs in three renderers at 360 and 1120 px, with nothing that identifies a renderer.
- Interface: `node pilot/ballots/render.mjs [--only graph.width]` writes `pilot/ballots/images/<opaque id>.png` and `pilot/moderator/ballots.json`, which maps IDs to renderer, graph and width. `pilot/ballots/index.html?ballot=N` shows one author's randomized order.
- Behavior: checkout, rr and billing from the canonical sources with story lines removed. Default settings for every tool, the same page width, background, margin and scale. Five fixed ballots with balanced orders. Rankings allow ties.
- Entry points: rendering, the ballot page, the printed ballot.
- Invalid inputs: an unknown ballot number, a renderer that fails. Both stop with a visible message.
- Mutations: put a tool name in a file name; give one tool a different width; use the same order for all five ballots.
- Decisions already made: Riley approves one sample image before the full set is rendered. Render `checkout` at 360 px in all three tools, report the paths and stop there; the landing session renders the rest after approval.
- Out of scope: scoring, collecting answers.
- Done when: `node --test tests/pilot-ballots.test.mjs` passes on the sample.

#### Lane b brief

- Goal: three unseen recovery variants for rr and for Foreman, plus a practice story, each with the same facts in Relay, ordered Mermaid and Cinegram.
- Interface: `pilot/recovery/<variant>/{relay.md,mermaid.mmd,cinegram.dgm,text.md}` with facts in `pilot/facts/`. `node pilot/recovery/build.mjs` produces the pages.
- Behavior: variants change the participants, recipients and outcome but keep the number of steps, transfers and total time within 10%. Accompanying text is identical across tools. Event times come from the compiled Relay story and must match Cinegram's compiled timeline within 50 ms. Where Mermaid cannot show a state, the shared text states it.
- Entry points: every variant in every tool at 680 and 328 px content width.
- Invalid inputs: a variant whose tools disagree on a fact, a time or a label stops the build by name.
- Mutations: change a recipient in one tool only; shift one Cinegram event by 500 ms; name the answer in the page title.
- Out of scope: the R3 stories themselves, timing real readers.
- Done when: `node --test tests/pilot-recovery.test.mjs` passes for all seven stories.

#### Lane c brief

- Goal: a moderator who has never seen Relay can run and score R1 to R6 from the files alone.
- Interface: `pilot/README.md`, `pilot/tasks/r1.md` to `r6.md`, `pilot/tasks/first-paste.md`, `pilot/tasks/results.csv` with a header row only, `pilot/moderator/answers.md`, and `node pilot/tasks/score.mjs results.csv`.
- Behavior: scripts follow RFC 026 and Quality-bar.md exactly, including order, exclusions, timers, timeouts and thresholds. The scorer reports each criterion as met, missed or incomplete with its count, treats a tie as no win, counts a timeout as failure at 45 seconds, and reports excluded trials separately. The R6 journey uses one 90-second timer.
- Entry points: every row type in `results.csv`; the moderator's and participant's sheets.
- Invalid inputs: an unknown task, a missing participant, a duplicate row, a time that is not a number, a candidate ID that differs between rows. Each names the row.
- Mutations: accept three of five where four are required; count a tie as a win; include an excluded trial in the median.
- Decisions already made: agent rehearsals carry `rehearsal` in the cohort column and can never satisfy a threshold. No names or contact details are recorded.
- Out of scope: recruiting, running sessions.
- Done when: `node --test tests/pilot-tasks.test.mjs` passes.

### Phase 4: The candidate is frozen

Tag: candidate-phase-4
Demo: `npm run candidate:verify -- evidence/024/artifacts`.
Depends on: phase 2, phase 3

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | S | evidence/024/, README.md, RFCs/README.md, Plans/README.md | contracts | | inline | pending | | frozen manifest, evidence and tracker agree |

Freeze the pilot digests, fixtures, environments, fonts and screenshot baselines alongside the artifacts, rebuild from the recorded commit in a clean clone and compare hashes, then write the evidence with every remaining limitation.

## Log

- Fix review: 13 of 15 findings fixed, two partly, three regressions. Long decision names now split before a drawing gives up its direction or its branches, `prerequisite` needs five earlier counted results, and rehearsals are exempt. These last fixes were checked by their own tests and by comparing 5,000 random graphs with the previous layout, not by another reviewer.
- Final review: seven product and eight pilot findings, all fixed. Plain phone drawings could reject a graph over one long word, `--only` deleted the other five ballots, an excluded trial could make the results unscoreable, and `//` stopped the study server. While checking the layout fix, random labeled graphs showed that the compiler rejected a whole diagram when only its phone layout failed. It now takes a wider layout and lets the drawing scroll.
- Riley approved the revised plain design from the rr sample at 360 px. Plain drawings on phones keep the authored direction or put branches side by side instead of collapsing into one column, lines are lighter with no source dot, and stores and decisions have a light fill. A blind Codex critique ranked Relay first in all six comparisons. That is one automated judge, not the author study.
- Riley on the ballot sample: box text should be centered, and Relay looks about the same as the others, not better. Names are now centered in drawings whose boxes hold only names; story boxes keep a left edge shared with icons and statuses. The sample is not approved, so the other five comparisons stay unrendered and phase 3 stays untagged.
- Phase 3 review: four blockers and two follow-ups, all fixed. Recovery answer keys no longer need facts the question does not ask for. The scorer refuses reused or foreign variants, mixed widths and a blank familiarity, and a replacement's earlier tasks are recorded as `prerequisite`. The install guide shows how to remove and add playback. `foreman-1` asks about the skipped task instead of the held question, which R3 already covers. The study server reports unreadable files.
- Phase 2 review: three blockers and three follow-ups, all fixed. An interrupted desktop run closes VS Code and removes its profile, the sandbox refuses hostname lookups and the probe checks one, and the guide test proves playback starts. `candidate:desktop` takes a directory, a reopened document is compared byte for byte, and npm failures name the project.
- Phase 2 gate: 434 + 3 tests, 44 candidate checks, and the desktop run in both trust modes passed. One existing reader test read the issues before the document finished compiling and failed once; it now waits for the notice to clear.
- Lane 2b accepted, no product defects. Read shows no diagnostic codes, a strict remark build publishes nothing for a broken document, and remark gives no source lines for nested views, so those three are compared without them. The landing session moved the VS Code stand-in to `tests/candidate/editor.mjs`.
- Lane 3b accepted: `check-lane` flags `fit(` and `xit(` inside the unmodified Mermaid bundle that Cinegram ships, which are not test calls. Relay and Cinegram open one step after the target; Mermaid loops from page load and has no fixed opening. Tool names remain in page source but not in anything visible. Build tests need `npm run pilot:tools` and are reported as skipped without it. The landing session changed `recovery.md` to use the fixed question and page names in `pilot/facts/`.
- Lane 3c accepted: results are recorded in `evidence/026/results.csv`, because `pilot/` is part of the candidate. A repeated legibility complaint counts as a miss, and R2 fan-out, R4, cross-host and reviewer checks need one pass each. The Playground opens on the solved Shop story, so the moderator clears it off-screen before the first paste. The install guide had no static route for a plain HTML page, which R4 needs; the landing session added one.
- Lane 2c accepted: VS Code runs with `--no-sandbox` because Electron's nested sandbox crashes under `sandbox-exec`, dialogs use the built-in workbench versions, and a temporary driver extension reports trust and enablement. The native file dialog is therefore not exercised.
- Lane 2a accepted: Chromium only, an older Node is simulated through `process.version`, and `consumer.test.mjs` stays one 366-line file because half of it is fixture programs. No product defects found. Without `worker-src` the reader still works, because `script-src` covers workers.
- Lane 3a accepted with the sample only (checkout at 360 px). Captions are left out of every drawing. Phase 3 cannot be tagged until Riley approves the sample and the other five comparisons are rendered.
- Phase 1 review: one blocker (the leak test skipped user and host names, the guide and the manifest) and five follow-ups, all fixed before the tag. The offline install contract for phase 2 changed as a result.
- Lane 1a review: one blocker (a build deleted any directory holding a `manifest.json`) and three follow-ups fixed on the lane branch, each with a failing test first. Rejected: tests for the rename rollback and for verifying the frozen copy, because neither failure can be reached without passing file operations in only for the test.
- Lane 1a accepted: a clean build exports the git index, the project must be the checkout root, and a damaged previous candidate has to be moved or deleted by hand.
- Lane 1c accepted: one page means 9pt source on A4 or Letter; the guides name each other without links, because a link would break in the package README.
- Lane 1b accepted: page titles come from headings, untitled stories are named by their nodes. The landing session made the page follow the system theme, since figures turned dark on a white page.
- Lane 1d accepted: `reader` and the demo examples load inside `buildWeb`, because the step process imports the module before the library is compiled. The VSIX includes notices by default, also from the command line.
- 2026-12-22. Plan critique returned eight findings and all were applied: manifest coverage and freeze step, clean source export, per-root mounting, build isolation from browser tests, notices from metafiles, pilot tooling, a site lockfile, and lane a split into a and d.
- 2026-12-22. Phase 5 merged to main at `65a5663` after agent QA and a recheck. 236 tests passed on the landing worktree before any change.

## Follow-ups

- A decision name longer than about 16 letters still splits, and so can a shorter one in the single-column phone fallback.
- Labels can still run out of room at desktop width: 193 of 2,500 random graphs with 3 to 8 boxes and many labels report `E_LAYOUT` (817 before this run). Every graph of 3 boxes compiles.
- Riley asked for an overall better design system (type, color, component shapes, spacing). Agreed as separate work with its own RFC after this candidate.
- "Idempotency keys" breaks mid-word in the compact Payment client. Two columns do not fit at 288 px.
- WebKit takes about 0.9 s to replace a document while it is still updating.
