# Plan: clean architecture

Skill: deliver. Profile: deliver. On resume, re-read shared/lane-dag.md before anything else.
plan_graph: /Users/riley/.claude/plugins/cache/claude-essentials/ce/6.3.2/shared/scripts/plan_graph.py
Started: 26 December 2026. Timebox: none. Landing branch: deliver/clean-architecture.
Gate: `rr verify && rr cli && rr landing` (about 3 min, 20 s and 6 min). Filtered tests: `rr t tests/<file>.test.mjs`, and `rr page e2e/<file>.spec.ts` for the landing page. Typecheck: `npm run check`, and `npm --prefix apps/landing run check`.
Runner: `rr` on the `prod` host for tests. Builds and typechecks run locally.
Worktree setup: `npm ci --no-audit --no-fund --silent && npm --prefix apps/cli ci --no-audit --no-fund --silent && npm --prefix apps/landing ci --no-audit --no-fund --silent && npm run build:web --silent && node apps/cli/build.mjs`.

## Spec

Make the repository easier to work in for people and agents, without changing what Relay draws or publishes. The owner approved the list on 26 December 2026, after an audit and a devil's advocate review of it.

In scope:

- A build empties the library's part of `dist/`, so an import of a module that moved fails here and not only in CI.
- Limits, options and colors move to the folders that own them, and layout's input check takes its counts from the shared limits.
- Layout's shared types and geometry get modules of their own, and the copies go.
- `reader/session.ts` gives up its worker handling. `layout/layout.mjs` becomes `flowchart.ts`, and `publish/links.ts` becomes `ties.ts`.
- The landing page takes a still out of a figure, and links to Playground, in one place each.
- Read and Playground share one download. Read then says that a download was requested or failed, which is the only change a person can notice.
- The extension's quick fixes and its range helper get files of their own.
- `apps/web/local` becomes `apps/web/preview`.
- Payload tests and the landing page's specs share the helpers that are the same.
- No new `-regressions` test files. The `start:static` gallery goes.
- `Architecture.md` is ordered by module, and the map in `AGENTS.md` is complete.

Out of scope: folders inside `tests/`, `layout/` or `render/`; a general utilities module; a shared tabs component; splitting Playground's main file; renaming `apps/site`; merging the `-regressions` files that exist; the other `.mjs` files.

Assumptions: nothing outside the package imports a path inside `dist/`, because `exports` lists every entry.

Error model: unchanged. Moved code keeps its codes, messages and repairs. `scripts/clean.mjs` stops with the folder's name when it can't read it.

How it's checked: a fingerprint of 2,903 results, from every example, guide and Mermaid case, taken before the first change. It has to be the same after each phase. Bundle sizes come from `scripts/bundles.mjs`.

## Contracts (scaffold commit)

    scripts/clean.mjs                    empties the library's part of dist/
    src/limits.ts                        how much each type can hold; data only
    src/read-options.ts                  reads a host's options safely
    src/color/ink.ts                     Relay's own palette; data only
    src/color/jobs.ts                    the color a part or a group earns; pure
    src/color/picture-paint.ts           the colors of a chart; pure
    src/render/text.ts                   escapes and writes text in a drawing
    src/reader/execution.ts              runs one render at a time, in a worker or on the page
    src/publish/ties.ts                  which figures lead to which

    src/layout/measured.ts               the measured view and its links; types only (phase 2, lane a)
    src/layout/areas.ts                  whether areas are close, and the straight pieces of a route; pure (phase 2, lane a)
    apps/vscode/src/repairs.mjs          the quick fixes (phase 2, lane b)
    apps/vscode/src/ranges.mjs           Relay's range as VS Code's (phase 2, lane b)
    apps/web/download.mjs                hands the reader a file and says so (phase 2, lane b)
    apps/landing/src/diagrams/still.ts   takes a drawing out of a published figure (phase 2, lane c)
    apps/landing/src/live/playground-link.ts   the address that opens a file in Playground (phase 2, lane c)
    apps/landing/e2e/support/network.ts  holds files back until a test releases them (phase 2, lane c)
    tests/payload-checks.mjs             what the payload tests share (phase 2, lane d)

## Phases

### Phase 1: the library's boundaries

Tag: clean-architecture-phase-1
Demo: `npm run build && node --test tests/architecture.test.mjs tests/clean.test.mjs`
Test cases: a stale module is gone after a clean and the command stays; a missing `dist/` is fine; the folder list has no `source`, `story` or `picture` import of `payload` or `render` that went away.

Done inline, because every step touches the same imports.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/, scripts/, tests/, apps/, package.json, .claude/ | contracts | | opus | merged | deliver/clean-architecture | the gate passes and the fingerprint is the same |

### Phase 2: layout, apps, test helpers and docs

Demo: `rr verify && rr cli && rr landing`, then Read and Playground with `npm start`
Depends on: phase 1
Scaffold: 7e30f0323900a53ad2d9b8f71b4af8351aff5ad6
Tag: clean-architecture-phase-2

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/layout/ | contracts | tests/layout.test.mjs, tests/fit.test.mjs | opus | merged | deliver/clean-architecture-2a | the fingerprint is the same |
| b | M | apps/vscode/src/, apps/web/, scripts/web/local.mjs, tests/preview-page.test.mjs, tests/read.test.mjs, apps/cli/src/preview/protocol.ts, apps/cli/README.md | contracts | tests/vscode.test.mjs, tests/vscode-problems.test.mjs, tests/playground.test.mjs | opus | merged | deliver/clean-architecture-2b | their tests pass |
| c | M | apps/landing/src/, apps/landing/e2e/, apps/landing/README.md | contracts | | opus | merged | deliver/clean-architecture-2c | its unit tests and the specs it changed pass |
| d | S | tests/payload-checks.mjs, tests/class-payload.test.mjs, tests/er-payload.test.mjs, tests/gantt-payload.test.mjs, tests/state-payload.test.mjs, tests/state-inside.test.mjs, tests/state-story-payload.test.mjs, tests/sequence-payload.test.mjs, tests/sequence-blocks-payload.test.mjs, tests/sequence-blocks-render-regressions.test.mjs, tests/inside-payload.test.mjs, tests/inside-payload-regressions.test.mjs | contracts | | sonnet | merged | deliver/clean-architecture-2d | the same tests pass, and a broken rule fails them |

#### Lane a brief

- Goal: layout's shared types and geometry get their own modules, their copies go, and `layout.mjs` becomes `flowchart.ts`. Every drawing stays byte for byte the same.
- Interface: `src/layout/measured.ts` has the types `Area`, `TextSize`, `MeasuredEdge` and `MeasuredView`, moved from `own-group.ts`. `src/layout/areas.ts` has `near(a, b, gap)`, `piecesOf(points)` (moved from `own-group.ts`) and `headingArea(group)` for the heading rectangle (headingX, headingY - 14, headingWidth, 19 high). `own-group.ts` keeps `spreadLinks`, `straightOut` and what only they use, and re-exports nothing.
- Behavior: use the shared ones in place of the copies: `near`/`intersects` in `routes.mjs:5`, `clearance.ts:17`, `own-group.ts`, `link-texts.ts:16`; pieces in `routes.mjs:14` (keeps its `key`), `decisions.mjs:4`, `messages.ts:21-30`, `clearance.ts:69-75`; heading areas in `clearance.ts:46-52`, `messages.ts:15`, `link-texts.ts:86`; the `Area` types declared again in `messages.ts` and `clearance.ts`. `terminals.mjs:7,26` repeats the corner-dropping and distance functions that `marks.ts:88,148` exports: import those. Where a copy differs in any value, leave it and say so.
- Conversions: `decisions.mjs`, `routes.mjs` and `terminals.mjs` become `.ts`, and `layout.mjs` becomes `flowchart.ts`, with real types and no `any`, `@ts-ignore` or casts that hide a problem. Use `git mv`. The functions keep their names and order. Take the choice of which plans to try (`layout.mjs:132-211,321-326`) out into `flowchart-plans.ts` only if it moves without new parameters; otherwise leave it and say so.
- Entry points: `place.ts:7` imports `layout.mjs`. Everything that imports `own-group`, `decisions`, `routes` or `terminals` is in `src/layout/`.
- Out of scope: `decisions.mjs`'s `clear` (its arithmetic is ordered differently) and its 18 px heading, `headings.ts:51`, both `straighten` functions, `placer.ts`, `strip.ts`, `stack.mjs`, `engine.mjs`, any change to a number or an order of operations.
- Mutations: `near` with `<=` for `<`; `headingArea` 18 high. The fingerprint must change for at least one of them; say which.
- Done when: `npm run check` passes, `npm run build && node /private/tmp/claude-501/-Users-riley-Projects-relay-diagrams/7aa0df01-c451-4d5c-be5c-8336ffacafc7/scratchpad/fingerprint.mjs $PWD <a file in your scratchpad>` writes the same bytes as `/private/tmp/claude-501/-Users-riley-Projects-relay-diagrams/7aa0df01-c451-4d5c-be5c-8336ffacafc7/scratchpad/base.json` (compare with `cmp`), `node scripts/bundles.mjs` passes, and `rr t tests/layout.test.mjs tests/fit.test.mjs tests/architecture.test.mjs tests/link-ends.test.mjs tests/messages.test.mjs` passes (leave out a file that doesn't exist).

#### Lane b brief

- Goal: the extension's quick fixes and range helper get their own files, Read and Playground share one download, and `apps/web/local` becomes `apps/web/preview`.
- Interface: `apps/vscode/src/ranges.mjs` exports `span(doc, range)`, which takes a missing range as 0 to 0, as `host.mjs:26` does. `apps/vscode/src/repairs.mjs` exports `repairs(context, { diagnostics, notice, register })` or simpler, owns both of its compilers, its queue and `choices`, registers `relay.applyRepair` and the code action provider, and returns something to dispose. `apps/web/download.mjs` exports `download(text, type, filename, announce)`, moved from `playground/ui.mjs:118`.
- Behavior: the four copies of `span` (`host`, `problems`, `language`, `rename`) go. `host.mjs` keeps registration, SVG export and the two panels, and disposes everything it did before, in the same order. The MIME types and file names of downloads don't change. Read (`read/index.mjs:276`) uses the shared download, so the address lives 30 seconds instead of 1, and it shows `Download requested · <name>` or the failure sentence in a `role="status"` element that you add beside the button in `apps/web/index.html`, styled with what `app.css` has. Opening another document clears it.
- Entry points: `apps/web/local` is named in `scripts/web/local.mjs`, `tests/preview-page.test.mjs`, `apps/cli/src/preview/protocol.ts` and `apps/cli/README.md`; `Architecture.md` is changed later by someone else. Leave the names of `scripts/web/local.mjs` and `buildLocalPage`.
- Invalid inputs: a download the browser refuses (`createObjectURL` throws) says so in Read and leaves the page working.
- Mutations: Read ignores the failure; the status survives opening another document; `repairs` isn't disposed.
- Tests: add Read's two cases to `tests/read.test.mjs`, beside the download test at line 88. Watch each fail first.
- Out of scope: the contents list, `onSave`, SVG export in the extension, splitting Playground.
- Done when: `npm run build:web && node apps/cli/build.mjs` works, and `rr t tests/read.test.mjs tests/preview-page.test.mjs tests/playground.test.mjs tests/playground-canvas.test.mjs tests/vscode.test.mjs tests/vscode-problems.test.mjs tests/vscode-preview.test.mjs tests/packaging.test.mjs tests/complete.test.mjs` passes.

#### Lane c brief

- Goal: the landing page reads a still, links to Playground and holds files back in its specs in one place each.
- Interface: `src/diagrams/still.ts` exports `stillOf(html): Still` and the type `Still` (`svgs`, `fit`). `src/live/playground-link.ts` exports one async function that takes a file's Markdown and returns the address, or `undefined` when the link can't be made. `e2e/support/network.ts` exports `holdFiles(page, files)`, which returns `{ requested, release }`, from `hold` in `reader-demo.spec.ts:34`.
- Behavior: `stillOf` takes the first two drawings of any number, as `sections/compare/still.ts:18` does, and throws when there are fewer than two or no fit. `colors/still.ts` goes; `sequenceStill` stays in `sections/compare/still.ts`. `components/docs/live-example.ts:77` and `sections/kinds/board.ts:53` use the link function and keep their own check that the text hasn't changed since. A link that can't be made leaves the last address, as now.
- Entry points: `ColorsDemo.astro:13` and `Compare.astro:16` import the stills. The held routes are in `agent.spec.ts:223,249,284`, `colors.spec.ts:183,251,292`, `demos.spec.ts:191,319`, `docs.spec.ts:49`, `scale.spec.ts:381`, `write.spec.ts:275` and `reader-demo.spec.ts:34`. `requested` starts waiting when `holdFiles` is called, so a test that never awaits it mustn't end with an unhandled rejection.
- Invalid inputs: a figure without a drawing, and one with no `data-fit`, each throw with a sentence that says what's missing.
- Mutations: `stillOf` joins every drawing; `release` never lets the file through.
- Tests: a unit test beside `still.ts`, with a figure that holds a nested drawing.
- Out of scope: `e2e/support/analytics.ts` (it needs `fallback`) and `search.spec.ts`, the tabs in Hosts and Kinds, renaming any file, `replace` in the two specs.
- Done when: `npm --prefix apps/landing run check` passes, and `rr page e2e/agent.spec.ts e2e/colors.spec.ts e2e/compare.spec.ts e2e/demos.spec.ts e2e/docs.spec.ts e2e/kinds.spec.ts e2e/live-examples.spec.ts e2e/reader-demo.spec.ts e2e/scale.spec.ts e2e/write.spec.ts` passes. Update the README's table if it names a file that moved.

#### Lane d brief

- Goal: the payload tests share the helpers that are the same.
- Interface: `tests/payload-checks.mjs` exports `changed(original, change)`, `roundTrip(scene)`, `indexRoundTrip(index)` and `refusedAt(result, place)`, each copied from `tests/class-payload.test.mjs:12-35`, with an opening comment on what the file is for.
- Behavior: delete a local copy only when its body is the same. `refusedAt` replaces `refused(result, place)` in the class, er, gantt and state payload tests. `state-story-payload` keeps its `changed`, which copies through JSON, and shares `roundTrip`. `inside-payload` keeps its `roundTrip`, which doesn't clone. The other `refused` functions stay where they are. Remove imports that nothing uses any more. No test title or assertion changes.
- Mutations: in `dist/payload`, let one rule through (for example the limit on a class's rows), see a payload test fail, then rebuild. Make `roundTrip` skip `decodeScene` in the shared file and check by reading that it would hide a fault, then restore it.
- Out of scope: tests not in Owns, new cases, renames.
- Done when: `rr t` with every test file in Owns passes, with the same number of tests as before.

`Architecture.md`, `AGENTS.md` and `DESIGN.md` are done inline after the lanes land.

## Log

- 26 December 2026: the devil's advocate reviewed the list, so the plan gets no second critique. It cut the tabs component, the split of Playground's main file, a shared page-error guard and most renames, and it found that `dist/` was never emptied.
- Phase 1: three directions left the folder list because nothing uses them any more: `core` to `picture`, `explorer` to `render` and `reader` to `render`.
- Phase 1 review: no blockers. Fixed: the clean test runs the script itself and checks that the build does, and a flowchart's lines come from the shared limits. Rejected: keeping the old library when the types fail, because an empty folder is noticed at once and a stale one isn't.
- Lane 2c: accepted that the animations case waits for the first of `gsap` and `Flip`, which the page asks for together, and that the sequence case has the test's own time limit.
- Lane 2a: accepted that `flowchart-plans.ts` holds the choice of plans, that a label without measured text is skipped where the old code would have crashed, and that `attach` builds new routes. The shared heading rectangle is `drawnHeading`, because `headings.ts` has a `headingArea` that starts 1 px higher.
- Lane 2b: accepted that `repairs` returns `registrations` and `cancel`, which keeps the order things are disposed in, and that Read's download status stays until another document opens. If the extension forgets to cancel its repair workers, no test fails: the test process never exits. That was so before this change.
- Final review, by Codex: six findings. Fixed: the clean script no longer asks `import.meta.main`, which Node 24.0 and 24.1 don't have; a test covers a `dist` it can't read; and no module in `src/` may import Relay by its package name, which the folder rules didn't see. Rejected: keeping Read's download status when a later document fails to open, because it reports one click and the button comes back; and a figure whose own `data-fit` is missing while a nested one has it, because Relay writes it on every figure.
- Gates at `a3e00a5e`: `rr verify`, `rr cli` and `rr landing` pass. The 0.2.0 candidate's `candidate:check` passes on `prod` (46 passed, and 4 skipped), and `candidate:desktop` passes in both trust modes.

## Follow-ups

- A worker that a host supplies can answer `{ ok: true }` without an article, and the reader then throws instead of returning a `Result`. It was so before this change. Check replies in `src/reader/execution.ts`.
