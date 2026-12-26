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

Error model: unchanged. Moved code keeps its codes, messages and repairs. `cleanLibrary` throws with the folder's name when it can't read it.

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

Demo: `npm run build && node --test tests/architecture.test.mjs tests/clean.test.mjs`
Test cases: a stale module is gone after a clean and the command stays; a missing `dist/` is fine; the folder list has no `source`, `story` or `picture` import of `payload` or `render` that went away.

Done inline, because every step touches the same imports.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/, scripts/, tests/, apps/, package.json, .claude/ | contracts | | opus | merged | deliver/clean-architecture | the gate passes and the fingerprint is the same |

### Phase 2: layout, apps, test helpers and docs

Demo: `rr verify && rr cli && rr landing`, then Read and Playground with `npm start`
Depends on: phase 1

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/layout/ | contracts | tests/layout.test.mjs, tests/fit.test.mjs | opus | pending | | the fingerprint is the same |
| b | M | apps/vscode/src/, apps/web/, scripts/web/local.mjs, tests/preview-page.test.mjs, tests/read.test.mjs, apps/cli/src/preview/protocol.ts, apps/cli/README.md | contracts | tests/vscode.test.mjs, tests/vscode-problems.test.mjs, tests/playground.test.mjs | opus | pending | | their tests pass |
| c | M | apps/landing/src/, apps/landing/e2e/, apps/landing/README.md | contracts | | opus | pending | | its unit tests and the specs it changed pass |
| d | S | tests/payload-checks.mjs, tests/class-payload.test.mjs, tests/er-payload.test.mjs, tests/gantt-payload.test.mjs, tests/state-payload.test.mjs, tests/state-inside.test.mjs, tests/state-story-payload.test.mjs, tests/sequence-payload.test.mjs, tests/sequence-blocks-payload.test.mjs, tests/sequence-blocks-render-regressions.test.mjs, tests/inside-payload.test.mjs, tests/inside-payload-regressions.test.mjs | contracts | | sonnet | pending | | the same tests pass, and a broken rule fails them |

`Architecture.md`, `AGENTS.md` and `DESIGN.md` are done inline after the lanes land.

## Log

- 26 December 2026: the devil's advocate reviewed the list, so the plan gets no second critique. It cut the tabs component, the split of Playground's main file, a shared page-error guard and most renames, and it found that `dist/` was never emptied.
- Phase 1: three directions left the folder list because nothing uses them any more: `core` to `picture`, `explorer` to `render` and `reader` to `render`.

## Follow-ups
