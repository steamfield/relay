# Plan: Mermaid foundation

Skill: deliver. Profile: deliver. On resume, re-read shared/lane-dag.md before anything else.
plan_graph: /Users/riley/.claude/plugins/cache/claude-essentials/ce/6.3.2/shared/scripts/plan_graph.py
Started: 23 December 2026. Timebox: none. Landing branch: deliver/mermaid-foundation, in /Users/riley/Projects/relay-diagrams-mermaid.
Gate: `npm run verify` (50s). When the landing page is affected, also `npm run build:web && npm --prefix apps/landing run verify` (about 3 min). Filtered tests: `npm run build && node --test tests/<file>.test.mjs`. Typecheck: `npm run check`.
Runner: plain commands.
Worktree setup: `npm ci && npm run build`.
Suppressions: test.skip, test.only, test.todo, @ts-expect-error, @ts-nocheck
Manifests: apps/landing/package.json, apps/landing/package-lock.json, apps/vscode/package.json

This is run 1 of six for [RFC 032](../RFCs/032-mermaid.md), steps 1 to 3. It turns [phases 1 and 2 of the flowchart plan](mermaid-flowcharts.md) and [phase 1 of the colors plan](theming.md) into lanes. Those two plans own the decisions. This file owns the order, the contracts and the tests.

## Spec

An author pastes a Mermaid 13 flowchart that Relay refuses today because of spacing, `&`, a link back to the same part, two links between the same parts or an ID such as `api-gateway`, and gets Relay's drawing. A team sets its own colors once for a site, an app or the editor. The link IDs, color roles and shared pieces are what sequence, state, ER, class and Gantt diagrams build on.

In scope:
- An ID on every link, `%%@send a -> b via e1`, and published pages that leave out an ID equal to `from>to`.
- `@mermaid-js/core`, `shared` and `diagram-flowchart` at exactly 13.0.0, imported only in `src/source/mermaid/`.
- Any part ID Mermaid accepts, quoted in commands and view paths, percent-encoded in stored paths.
- The simple syntax in step 1c, front matter titles, repeated links and self-links.
- Ten color roles, a team palette for light and dark, contrast warnings, and drawings and styles that go by role.
- A Tailwind 4 theme generated from `ink.ts`, imported by the landing page.
- Link ends (none, open, circle, cross) on either side, `<br/>`, link text to 80 characters, note and stacked outlines, and `plain` in place of `plainFlowcharts`.
- The docs and the landing page show what shipped. Riley asked for this on 23 December for every run.

Out of scope, with the run that has it:
- The other shapes, nested groups, links to a group, `classDef`, `style`, `linkStyle`, `click`, `~~~`, longer links, embedded diagrams and larger limits: run 2.
- `swatches` in `colors`: run 2, with `:::`. Accepting the option before a source can use it would do nothing without saying so.
- Sequence and the other types: runs 2 to 4.

Assumptions:
- When Mermaid sees a link ID twice, the first link keeps it and the second gets a generated one. Relay does the same.
- An ID an author writes is percent-encoded by the same rule as a part's ID, so `a>b@-->` can't collide with a generated ID. An ID with a bare `>` is always generated, which is how rename tells them apart. Ordinary IDs such as `e1` don't change.
- The number in `a>b#2` counts every link from a to b, including ones with their own ID. It's Mermaid's rule.
- `plainFlowcharts` is refused with a message that names `plain`. Nothing is published, so there is no alias.
- The web app loads the compiler with a dynamic `import()`. The flowchart plan said to move those checks into the worker. The goal there is that parsers don't load up front, and this reaches it without a new worker protocol. The reader's session has to load its renderer the same way, because both pages mount it. In VS Code, which ships one file, the check does move to the worker.
- Every run, this one included, updates the docs that own the behavior in the same phase and gives each new feature a live example on the landing page.

Error model:
- Public functions return `Result`. Internally `src/source/` throws an error that carries one `diagnostic`, and `select()` is the only place that catches it. Anything without a `diagnostic` is a bug and becomes `E_INTERNAL` with its cause.
- A Mermaid error becomes `E_SYNTAX` with Mermaid's message, its range and a repair written from `expected`. Relay reports the first one.
- Valid Mermaid that Relay doesn't draw yet is `E_UNSUPPORTED` at that token. A limit is `E_LIMIT`.
- What Relay leaves out of a drawing is a `W_IGNORED` warning. Parsed views carry their warnings, and the document reports them. `compile()` returns a drawing with no warnings, as it does now, and the docs say to use `publish` or `validate` to see them.
- Bad colors in options are `E_INPUT` and name the role and the value. A palette that's hard to read is `W_CONTRAST`, and the drawing still uses it. A tampered palette in a page is `E_PAYLOAD`, and the page keeps its still.

## Contracts (scaffold commit)

    src/
      publish/options.ts            checks options without loading a parser
      contract.ts                   Edge gains `id`
      links.ts                      names links and finds the one between two parts; pure
      paths.ts                      joins, splits and spells view paths (phase 2)
      source/
        names.mjs                   the ID rule shared by the graph, commands and rename
        scanner.mjs                 splits %%@ lines from the graph and joins both halves
        mermaid/parse.ts            the only file that calls a Mermaid parser; positions and errors
        mermaid/flowchart.ts        walks a flowchart tree into Relay's records; an allow-list
        mermaid/labels.ts           reads a Mermaid label as plain text (phase 2)
        mermaid/connectors.ts       reads a Mermaid link's line and ends
        mermaid/preamble.ts         front matter and directives (phase 2)
      color/
        value.ts                    parses a color, blends it, measures contrast; pure (phase 3)
        roles.ts                    a team's colors to a finished palette and warnings (phase 3)
      payload/palette.ts            checks a published palette (phase 3)
      render/plates.ts              the inks one drawing uses, for one mode (phase 3)

```ts
// contract.ts
interface Edge { id: string; from: string; to: string; /* the rest as today */ }

// links.ts
/** `from>to`, then `from>to#2`. Encodes % > @ # in part IDs. */
function linkId(from: string, to: string, ordinal: number): string
/** A part's ID, or a link's ID as written, with % > @ # encoded. */
function encoded(id: string): string
/** Whether an author named the link. */
function isWritten(id: string): boolean
/** The first link from one part to another, or else the first the other way. */
function linkBetween<E extends { from: string; to: string }>(edges: readonly E[], from: string, to: string): E | undefined

// source/mermaid/parse.ts
interface Tree { document: FlowDocument; model: FlowModel; locate(range: Range): Span }
/** @throws A positioned diagnostic for the first error Mermaid reports. */
function parseGraph(source: string): Tree

// source/mermaid/flowchart.ts
/** @throws A positioned diagnostic for anything Relay doesn't draw. */
function readFlowchart(source: string): Graph   // direction, headerRange, nodes, groups, edges with ids, mentions
```

`linkBetween` owns the rule for which link a transfer, a hold or a row uses. `commands.mjs`, `account.ts`, `payload/story.ts` and `render/routes.ts` call it and keep no copy. `Route.key`, `Transfer.key`, `focus.routes`, `data-route` and `data-terminal` hold the link's ID. `Transfer.reverse` is true when the link doesn't start at the transfer's sender. A send on a self-link is never reversed.

On the wire, `edges[].id` is optional. The encoder leaves it out when it equals `linkId(from, to, 1)` and the decoder puts it back, so everything after the decoder has an ID.

## Phases

### Phase 1: Mermaid's parser and link IDs

Demo: `npm run diagrams -- Examples/shop.md --out .qa/phase1` draws the same pictures as before. A typo shows Mermaid's message at the exact token.
Test cases:
- Published bytes: `Examples/*.md` and the landing page's `shop.md` and `checkout.md` give the recorded hashes. Passes before and after the phase.
- A prepared drawing whose link has the ID `pay` keeps it through encode and decode, in the route key, the transfer and `data-route`. An ID equal to `from>to` isn't in the JSON.
- A transfer from b to a on the link `pay` from a to b has `reverse: true`. One from a to b has `reverse: false`. A payload with the wrong flag is refused.
- A payload with two links that share an ID is refused.
- A link that continues on the next line (`a -->` then `b --> c`) stays refused until phase 2, though Mermaid accepts it.
- A syntax error has Mermaid's message, an exact range and a repair with what was expected: unclosed label, missing target, unexpected `end`.
- Valid Mermaid that Relay doesn't draw gives `E_UNSUPPORTED` at its token: hexagon, `@{ shape }`, `:::`, `classDef`, `click`, `~~~`, `<-->`, a nested group, a link to a group, `mermaid x { }`.
- A command inside a group, and a graph line after a command, still give today's errors. So do reserved IDs, limits, a duplicate declaration and a member declared outside its group.
- An error inside a quoted or indented fence maps to the right place in the document.
- Bundles: the player, explorer and bootstrap have no `@mermaid-js` file, `source`, `markdown` and `validate` do, and `validate` stays under 250 KB compressed.
- The web app's first script and the extension's `host.cjs` have no `@mermaid-js` file.
- A quick fix in VS Code still offers the one valid replacement, and none when two are valid.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/story/account.ts, src/story/compile.ts, src/layout/layout.mjs, src/layout/routes.mjs, src/layout/messages.ts, src/layout/input.ts, src/layout/place.ts, src/payload/views.ts, src/payload/geometry.ts, src/payload/scene.ts, src/payload/story.ts, src/payload/index.ts, src/render/routes.ts, src/render/window.ts, src/explorer/targets.ts, src/author/rename.ts, src/markdown/document.ts, tests/payload.test.mjs, tests/story.test.mjs, tests/layout.test.mjs | src/links.ts, src/contract.ts | tests/links.test.mjs, tests/published.test.mjs | opus | pending | | link and published tests pass, no `from + '>' + to` left outside links.ts |
| b | M | src/source/, tests/source.test.mjs, tests/review.test.mjs, tests/markdown.test.mjs, tests/publish.test.mjs, tests/guides.test.mjs, tests/guides-regressions.test.mjs, scripts/bundles.mjs | src/links.ts, src/contract.ts | tests/mermaid.test.mjs, tests/published.test.mjs | opus | pending | | mermaid, source and published tests pass, chain.mjs is gone |
| c | M | src/reader/session.ts, tests/reader.test.mjs, apps/web/app.mjs, apps/web/playground/, apps/web/read/, apps/vscode/src/, tests/playground.test.mjs, tests/read.test.mjs, tests/vscode.test.mjs, tests/packaging.test.mjs | src/publish/validation.ts, src/publish/checks.ts | tests/published.test.mjs | opus | pending | | app and extension tests pass, first scripts have no compiler |

#### Lane a brief

- Goal: everything after the source scanner finds a link by its ID instead of by the pair of parts.
- Interface: `Edge.id`, `linkId` and `linkBetween` from `src/links.ts`. `timeline()` in `story/compile.ts` gets `edges` in its input, because the graph it receives already has them. `sends` in a phase is a map from link ID to action.
- Behavior:
  - `Route.key`, `Transfer.key` and `focus.routes` are link IDs. `data-route` and `data-terminal` follow.
  - `Transfer.reverse` is `link.from !== transfer.from`. Today it compares the key with `from>to`, which would send the dot the wrong way on a link with its own ID.
  - A hold uses `linkBetween(edges, owner, resource)`. Today's rule in `neighborhood()`, `holding()` and `routes()` is the same for single links. With two links between the same parts, only that one is drawn as held.
  - Wire: `edges[].id` is optional in the scene and in the index. The encoder leaves it out when it equals `linkId(from, to, 1)`. The decoder adds it. Validation in memory (`validateScene`) returns edges with IDs.
  - A transfer is valid when its key names a link that joins its two parts in either direction and `reverse` matches. The old check that only one direction can be right goes, because `via` will pick a link.
  - `explorer/targets.ts` expects `data-route` to equal the entry's link IDs.
  - `author/rename.ts` compares meanings by link. A renamed part changes the generated IDs of its links, so rebuild those from the new ends and keep one where `isWritten` is true.
  - Repeated links and self-links are still refused in this phase. Phase 2 lifts that.
- Entry points: every `'>'` join or split in `src/`, found with `grep -rnE "'>'|\">\"" src`. `payload/story.ts` splits focus keys to find the parts, and `rename.ts` splits transfer keys. `player/draw.ts`, `player/motion.ts` and `player/controls/deliveries.ts` compare `route.key` with `t.key` and need no change: check that and say so.
- Invalid inputs: a focus route or transfer key that names no link, two links with one ID, a wrong `reverse`, an `id` that is empty, not a string or has control characters. All give `E_PAYLOAD` with a location.
- Mutations: `reverse` still computed from the key; the encoder writing every ID; the decoder not restoring a missing one; `targets.ts` still expecting the pair.
- Decisions already made: published bytes don't change for today's documents. IDs are at most 32768 characters, like today's keys.
- Out of scope: the source scanner, `via`, layout for repeated links, any change to colors or shapes.
- Done when: `tests/links.test.mjs`, `tests/published.test.mjs`, `tests/payload.test.mjs`, `tests/story.test.mjs`, `tests/layout.test.mjs`, `tests/rename.test.mjs`, `tests/explorer.test.mjs` and `tests/interactive.test.mjs` pass, and `npm run check` is clean.
- Review: `lane`. This is the published page's format.

#### Lane b brief

- Goal: Mermaid's own parser reads the flowchart, and Relay accepts exactly the graphs it accepts today.
- Interface: `parseGraph` and `readFlowchart` as in the contracts. `scan(source)` keeps its result, plus `id` on each edge. `@mermaid-js/diagram-flowchart/language` exports `parseFlowchart(source)`, which returns `{ ast, model, diagnostics }` and never throws. Ranges are UTF-16 offsets into the whole source, `%%@` lines included, because Mermaid reads them as comments.
- Behavior:
  - `scanner.mjs` finds the `%%@` lines, keeps their exact spans, and enforces that commands come after the graph and never inside a group. `parseCommands` gets the edges and finds a link with `linkBetween`.
  - `flowchart.ts` is an allow-list over the tree. It accepts today's header, five shapes, three connectors, plain and quoted rectangular labels, `|text|` on a link, and one level of `subgraph id[Title]`. Everything else is `E_UNSUPPORTED` at its own token, never the whole line.
  - These stay unsupported until phase 2 so a mistake can't hide: a link that continues on the next line, no space around a connector, `;`, `&`, text in the middle of a link, a missing direction, quoted link labels, other ID characters, front matter, `%%{init}%%`, entities, repeated links and self-links. Mermaid's tree hides some of them, so check the source text in the link's range.
  - A label's text comes from the source at the label's range, because Mermaid rewrites entities in `label.text`.
  - Limits, duplicate declarations, group membership, `E_REFERENCE` and the plain text rule in `syntax.mjs` keep today's codes and messages. For a syntax error Mermaid's message replaces ours, and tests that pin our old wording change to the new one. Code, range and severity stay unless Mermaid's range is more exact.
  - `repair` for a syntax error is a sentence built from `expected`, such as "Add a node id." Write it for a person: no backticks around prose, no token names.
  - Two links with the same ID follow the assumption in the spec.
  - Delete `chain.mjs`. `graphId` has moved to `names.mjs`.
  - `scripts/bundles.mjs` asserts the bundle cases in the test list.
- Entry points: `select()`, `childDeclaration()` and `parse()` are the only callers of the scanner. `compatibility()` in `selection.mjs` checks for `@` in labels and keeps working.
- Invalid inputs: an empty string, only comments, a header alone, a header for another type (`sequenceDiagram` stays `E_UNSUPPORTED`), a lone CR, a null character, 32 KiB and one byte over, an error at the very end of the text (Mermaid gives an empty range, and Relay needs one that points at the last character of the last graph line).
- Mutations: text from `label.text` instead of the source; a line and column computed without the CRLF rule; `:::` ignored instead of refused; a self-link let through.
- Decisions already made: exact versions; one folder; first error only; Relay parses its own commands.
- Out of scope: anything the old scanner refused; other diagram types; nicer drawings.
- Done when: `tests/mermaid.test.mjs`, `tests/source.test.mjs`, `tests/published.test.mjs`, `tests/markdown.test.mjs`, `tests/publish.test.mjs`, `tests/review.test.mjs`, `tests/same.test.mjs`, `tests/rename.test.mjs` and `node scripts/bundles.mjs` pass.

#### Lane c brief

- Goal: the web app and the VS Code extension start without loading the compiler.
- Interface: `validateDocument`, `compileDocument` and `editBlock` as they are.
- Behavior:
  - Web: the first script has no Markdown or Mermaid parser. `playground/source.mjs` and `read/files.mjs` load the compiler with a dynamic `import()` when a document is first opened. Split text-only helpers from ones that compile, so callers that only need text stay synchronous. esbuild already splits this bundle.
  - `reader/session.ts` loads `render.js` with a dynamic `import()`, and only on the path that has no worker. `mountReader` stays synchronous. The scaffold moved `options()` into `publish/options.ts` and marked the package free of side effects, so an unused `renderMarkdown` drops out.
  - A load that fails shows the app's existing error notice with a way to retry, and never leaves a blank page or a stuck "loading" state.
  - The order of edits holds: typing, applying, cancelling or opening another document while the compiler loads never applies an older result over a newer one. The code already has `sequence`, `session` and `pending` for this.
  - VS Code: `repairChoice()` in `host.mjs` runs `validateDocument` on the extension's thread. Move that into a `worker.mjs` job and make the quick fix provider async. Honor its cancellation token. `host.cjs` keeps `renderSvg`.
  - Use a separate `compiler()` for repairs if sharing one would cancel a preview in progress.
- Entry points: `mountReader` update, cancelPending and destroy while the renderer loads; `mountPlayground` open, change, apply, cancel, setTheme and destroy; `mountRead` open, apply, restore, cancelOpen and destroy; `diagnostics.mjs` `markerRepair`; in VS Code the code action provider and the `relay.applyRepair` command, which checks its proposal again.
- Invalid inputs: the import rejects; the worker exits during a repair; the document changes while a repair is checked.
- Mutations: a static import of the compiler left in one module; an older draft's result applied after a newer one; the code action ignoring a changed document.
- Decisions already made: no new worker protocol on the web.
- Out of scope: any visible change, the `plain` option, colors.
- Done when: `npm run build:web && node --test tests/playground.test.mjs tests/read.test.mjs tests/vscode.test.mjs tests/reader.test.mjs tests/packaging.test.mjs` passes, with a test that the first web script and `host.cjs` contain no `@mermaid-js` or `markdown-it` input. Until lane b lands no Mermaid file exists in any bundle, so `markdown-it` is the check that can fail here.

### Phase 2: Any ID, simple syntax, repeated links and self-links

Demo: paste the flowchart plan's "ordinary" failures into Playground and get a drawing: `api-gateway-->db & cache;db-->db`.
Depends on: phase 1
Test cases (briefs and full list written during phase 1):
- Mermaid's `flowchart-cases.json` and `flowchart-v12-specs.json` at the `@mermaid-js/core@13.0.0` commit, with their license, run as one table. Valid sources compile or give `E_LIMIT` or `E_UNSUPPORTED`. Invalid ones give an error with a range inside the source. The number that compile is recorded.
- A story sends on the second of two links between the same parts, with `via`, and the dot moves along that one in the right direction. Two sends at once on two links between the same parts work. A send on a self-link moves forward along the loop.
- Three links between neighbors and a self-link have no overlapping lines or text, wide and at 328 px, with and without groups and labels.
- Rename a part to a name that needs quotes, used in a link, a command, a view path and another view's boundary. Go back and open it in the explorer.
- Two links where one's written ID looks like the other's generated one (`a --> b` and `c a>b@--> d`) both draw.
- An unknown front matter key and an `init` directive each give one `W_IGNORED`.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/layout/layout.mjs, src/layout/engine.mjs, src/layout/ports.mjs, src/layout/stack.mjs, src/layout/routes.mjs, src/layout/decisions.mjs, src/layout/clearance.ts, src/layout/input.ts, src/payload/views.ts, tests/layout.test.mjs | contracts | tests/repeated-links.test.mjs | opus | pending | | repeated and self links draw clear at every width |
| b | M | src/source/, tests/source.test.mjs, tests/mermaid.test.mjs | contracts | tests/mermaid-cases.test.mjs | opus | pending | | table test passes with a recorded count |
| c | M | src/author/rename.ts, src/author/mentions.ts, src/author/sheet.ts, src/markdown/views.mjs, src/markdown/same.mjs, src/payload/check.ts, src/explorer/targets.ts, src/explorer/navigation.ts, src/explorer/index.ts, tests/rename.test.mjs, tests/same.test.mjs, tests/explorer.test.mjs | contracts | tests/quoted-ids.test.mjs | opus | pending | | quoted IDs work through rename, paths and the explorer |

### Phase 3: Colors by role

Demo: one figure with a palette in its scene, light and dark, playing and still, with none of Relay's colors in it.
Depends on: phase 1

The palette travels as `scene.palette`, an optional field on the wire. The scaffold adds the field, its rule in `payload/palette.ts`, the `theme.css` export and its line in the consumer test. `drawing()` uses the scene's palette or Relay's own, so `renderSvg`, `renderFigure` and the player need no new option here. Phase 4 adds the `colors` option and puts the palette in the index once for connected diagrams.

The new attributes change the hashes in `tests/published.test.mjs`. Before recording new ones, compare the geometry and the colors of every example with the old build. The stylesheet goes by role only: no page made by an earlier build exists outside this repository.
Test cases (briefs and full list written during phase 1):
- Two roles with the same color in light and different ones in dark come out right on an `auto` page.
- With a palette on an `auto` page in dark mode, playing a step, opening a part and going back never shows one of Relay's colors.
- A palette with `url()`, `var()` or an unknown role is refused in options and in published data.
- Relay's own palette passes every contrast check with no warning, and a weak pair gives `W_CONTRAST` with both colors and the ratio.
- Setting only light leaves dark as it is and warns once with the missing roles.
- A color in the theme, the stylesheets or DESIGN.md's table that differs from `ink.ts` fails a test.
- Geometry is the same as before for every example.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/color/, tests/color-values.test.mjs | src/render/ink.ts | tests/palette.test.mjs | opus | pending | | palette tests pass |
| b | M | src/render/svg.ts, src/render/parts.ts, src/render/routes.ts, src/render/legend.ts, src/render/figure.ts, src/render/figure.css, src/render/plates.ts, scripts/styles.mjs, DESIGN.md, tests/render.test.mjs | src/render/ink.ts | tests/color-roles.test.mjs, tests/theme.test.mjs | opus | pending | | role tests pass, theme.css is generated |
| c | M | src/player/, src/explorer/camera.ts, src/explorer/explorer.css, src/reader/bootstrap.ts, src/reader/reader.css, tests/interactive.test.mjs, tests/controls.test.mjs | src/render/ink.ts, src/payload/palette.ts | tests/playing-colors.test.mjs | opus | pending | | a playing figure keeps its palette through every step and theme |

### Phase 4: Shared pieces and where colors are set

Demo: a published document, the reader and VS Code each show a team palette, and a flowchart uses `a o--x b`, `<br/>`, an 80 character link text, a note and a stacked part.
Depends on: phase 2, phase 3

Link ends, longer text and the new outlines all pass through the same strict records, so the scaffold adds the fields and widens the checks in `contract.ts`, `payload/scene.ts`, `layout/input.ts`, `source/graph.mjs` and `source/mermaid/flowchart.ts`, and calls `connectors.ts` and `labels.ts` from there. The lanes fill in what the fields mean.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/source/mermaid/connectors.ts, src/render/routes.ts, src/render/legend.ts, src/story/account.ts, src/render/description.ts | contracts | tests/link-ends.test.mjs | opus | pending | | every end draws and reads as text |
| b | M | src/source/mermaid/labels.ts, src/layout/measure.mjs, src/layout/type.mjs, src/layout/routes.mjs, src/layout/engine.mjs, src/layout/stack.mjs, src/layout/terminals.mjs, src/render/parts.ts, src/payload/check.ts, src/payload/geometry.ts | contracts | tests/wrapped-text.test.mjs | opus | pending | | lines, long link text and both outlines draw clear |
| c | M | src/publish/, src/payload/views.ts, src/payload/index.ts, src/explorer/index.ts, src/reader/render.ts, src/reader/session.ts, src/reader/bootstrap.ts, src/author/sheet.ts, src/render/options.ts, src/render/figure.ts, src/render/svg.ts, apps/vscode/src/, apps/site/page.mjs, scripts/demo/compile.mjs, scripts/consumer.mjs, tests/publish.test.mjs, tests/reader.test.mjs, tests/fit.test.mjs, tests/vscode.test.mjs, tests/sheet.test.mjs | contracts | tests/team-colors.test.mjs | opus | pending | | every host takes `colors` and `plain` |

`review: lane` in phases 2 and 4, because each changes the published format or a public option: 2/a, 2/c, 4/b and 4/c.

### Phase 5: Docs, Playground and the landing page

Demo: the landing page shows the shop in a team's own colors and a pasted Mermaid flowchart drawn by Relay. Playground has a colors panel with "Copy as options".
Depends on: phase 4

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | apps/landing/src/, apps/landing/e2e/, apps/landing/README.md | DESIGN.md, .claude/rules/landing.md | | opus | pending | | landing gate passes, no typed copy of a Relay color left |
| b | M | apps/web/, tests/playground.test.mjs | DESIGN.md | | opus | pending | | panel sets, resets and copies a palette |
| c | M | docs/author-guide.md, docs/install.md, Product.md, Language.md, Apps.md, Architecture.md | RFCs/032-mermaid.md | | opus | pending | | docs match what shipped, and every example in them compiles |

## Log

- 23 December: ELK tried through Relay's wrapper before planning. It routes two and three links between the same parts and a self-link in both directions, with fixed and free ports. A self-link wraps the whole part when its ports are on opposite sides, so phase 2 puts both on one side.
- 23 December: plan critique, eight findings, all correct about the code. Fixed: the reader pulls the compiler into the web app's first script; the palette had no path from the option to the page; phase 4's shared records had no owner; `reverse` was wrong for a send on a self-link; a written link ID could equal a generated one; a link can continue on the next line; five later lanes needed `review: lane`. Rejected in part: a stylesheet fallback for pages from an earlier build, because none exist outside this repository.
- 23 December: baseline gate on the untouched branch: 614 tests, 0 failures, 50 seconds. `validate` was 87 KB compressed, the explorer 25 KB, the player 20 KB.

## Follow-ups
