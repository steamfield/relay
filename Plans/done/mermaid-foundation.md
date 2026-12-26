# Plan: Mermaid foundation

Skill: deliver. Profile: deliver. On resume, re-read shared/lane-dag.md before anything else.
plan_graph: /Users/riley/.claude/plugins/cache/claude-essentials/ce/6.3.2/shared/scripts/plan_graph.py
Started: 23 December 2026. Timebox: none. Landing branch: deliver/mermaid-foundation, in /Users/riley/Projects/relay-diagrams-mermaid.
Gate: `npm run verify` (50s). When the landing page is affected, also `npm run build:web && npm --prefix apps/landing run verify` (about 3 min). Filtered tests: `npm run build && node --test tests/<file>.test.mjs`. Typecheck: `npm run check`.
Runner: plain commands.
Worktree setup: `npm ci && npm run build`.
Suppressions: test.skip, test.only, test.todo, @ts-expect-error, @ts-nocheck
Manifests: apps/landing/package.json, apps/landing/package-lock.json, apps/vscode/package.json

This is run 1 of six for [RFC 032](../../RFCs/032-mermaid.md), steps 1 to 3. It turns [phases 1 and 2 of the flowchart plan](mermaid-flowcharts.md) and [phase 1 of the colors plan](theming.md) into lanes. Those two plans own the decisions. This file owns the order, the contracts and the tests.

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
Scaffold: b2ef4e08b64ce82da677deb6923e02cfb8e1ea92
Tag: mermaid-foundation-phase-1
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
| a | M | src/story/account.ts, src/story/compile.ts, src/layout/layout.mjs, src/layout/routes.mjs, src/layout/messages.ts, src/layout/input.ts, src/layout/place.ts, src/payload/views.ts, src/payload/geometry.ts, src/payload/scene.ts, src/payload/story.ts, src/payload/index.ts, src/render/routes.ts, src/render/window.ts, src/explorer/targets.ts, src/author/rename.ts, src/markdown/document.ts, tests/payload.test.mjs, tests/story.test.mjs, tests/layout.test.mjs | src/links.ts, src/contract.ts | tests/links.test.mjs, tests/published.test.mjs | opus | merged | deliver/mermaid-foundation-1a | link and published tests pass, no `from + '>' + to` left outside links.ts |
| b | M | src/source/, tests/source.test.mjs, tests/review.test.mjs, tests/markdown.test.mjs, tests/publish.test.mjs, tests/guides.test.mjs, tests/guides-regressions.test.mjs, scripts/bundles.mjs | src/links.ts, src/contract.ts | tests/mermaid.test.mjs, tests/published.test.mjs | opus | merged | deliver/mermaid-foundation-1b | mermaid, source and published tests pass, chain.mjs is gone |
| c | M | src/reader/session.ts, tests/reader.test.mjs, apps/web/app.mjs, apps/web/playground/, apps/web/read/, apps/vscode/src/, tests/playground.test.mjs, tests/read.test.mjs, tests/vscode.test.mjs, tests/packaging.test.mjs | src/publish/validation.ts, src/publish/checks.ts | tests/published.test.mjs | opus | merged | deliver/mermaid-foundation-1c | app and extension tests pass, first scripts have no compiler |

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
Scaffold: b903799c304f5856bf1f96546b8c776cb37be6af
Tag: mermaid-foundation-phase-2
Test cases:
- Mermaid's `flowchart-cases.json` and `flowchart-v12-specs.json` at the `@mermaid-js/core@13.0.0` commit, with their license, run as one table. Valid sources compile or give `E_LIMIT` or `E_UNSUPPORTED`. Invalid ones give an error with a range inside the source. The number that compile is recorded.
- A story sends on the second of two links between the same parts, with `via`, and the dot moves along that one in the right direction. Two sends at once on two links between the same parts work. A send on a self-link moves forward along the loop.
- Three links between neighbors and a self-link have no overlapping lines or text, wide and at 328 px, with and without groups and labels.
- Rename a part to a name that needs quotes, used in a link, a command, a view path and another view's boundary. Go back and open it in the explorer.
- Two links where one's written ID looks like the other's generated one (`a --> b` and `c a>b@--> d`) both draw.
- An unknown front matter key and an `init` directive each give one `W_IGNORED`.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/layout/, tests/layout.test.mjs | contracts | tests/repeated-links.test.mjs, tests/geometry.mjs | opus | merged | deliver/mermaid-foundation-2a | repeated and self links draw clear at every width |
| b | M | src/source/, src/markdown/document.ts, tests/source.test.mjs, tests/mermaid.test.mjs, tests/markdown.test.mjs, tests/publish.test.mjs, tests/review.test.mjs | contracts | tests/mermaid-cases.test.mjs, tests/mermaid/ | opus | merged | deliver/mermaid-foundation-2b | table test passes with a recorded count |
| c | M | src/author/, src/markdown/views.mjs, src/markdown/same.mjs, src/payload/check.ts, src/payload/views.ts, src/publish/prepare.ts, src/publish/checks.ts, src/explorer/targets.ts, src/explorer/navigation.ts, src/explorer/index.ts, src/reader/session.ts, tests/payload.test.mjs, tests/rename.test.mjs, tests/same.test.mjs, tests/explorer.test.mjs | contracts | tests/quoted-ids.test.mjs | opus | merged | deliver/mermaid-foundation-2c | quoted IDs work through rename, paths and the explorer |

#### Contracts, set by the scaffold of phase 2

```ts
// paths.ts: the only file that joins, splits or spells a view path
/** One name in a stored path. Everything outside letters, digits, _ and - is percent-encoded, dots included. */
function segment(id: string): string
function join(path: string, id: string): string
/** The part IDs along a stored path. */
function idsIn(path: string): string[]
/** The path without its last name, or '' for a root. */
function parentOf(path: string): string
/** The last part ID in a path. */
function lastId(path: string): string
/** An ID as an author writes it in a command: bare, or in double quotes. */
function spelledId(id: string): string
/** A stored path as an author writes it: shop."API Gateway". */
function spelledPath(path: string): string
/** Reads a path as written. Returns undefined when it's malformed. Offsets count from its first character and cover the quotes. */
function readPath(written: string): { id: string; start: number; end: number }[] | undefined

// source/parse.ts
interface NamedRange { id: string; range: Span }          // the range covers the quotes
interface ParsedView { pathSegments?: NamedRange[]; warnings: Diagnostic[] }
interface Action { segments?: NamedRange[] }              // on `same` only
```

The scaffold implements `paths.ts`, `source/mermaid/ids.ts` (Mermaid's reason for refusing an ID) and the parser's side of quoted IDs: any ID in the graph, `ref`, `view` and `same` in quotes, `segments` and `pathSegments`, because lane c's tests start from source. It also lifts the refusals of repeated links and self-links in `payload/views.ts` and `layout/input.ts`. In an action, `args` holds resolved values: an ID without its quotes, and a stored path for `view` and `same`. A mention's range covers the token as written, quotes included. The graph itself never quotes an ID.

#### Lane 2a brief

- Goal: repeated links and self-links draw clearly at every width.
- Interface: `Edge.id` is the only name for a link. Geometry keeps its shape: one route for each edge, in order, with `key` equal to the edge's ID.
- Behavior:
  - `ranks()` ignores self-links, so one doesn't make the whole drawing give up its rows. Repeated links change nothing there.
  - `solve()` puts both ports of a self-link on one side. ELK wraps the whole part when they're on opposite sides. `connect()` does the same with fixed positions, so `portsAt` has to count both ends when it spaces ports and when `shape()` reserves height for them.
  - In `stack()`, only the first link between two neighbors in one direction runs straight down. The rest take a side lane. A self-link is a loop in a side lane with two separate ports on its part. `interval()`, `allocate()` and `endpoint()` treat start and end as different parts today.
  - Labels on repeated links and on a loop get their own clear space. `labelBranches` and `verify` in `clearance.ts` hold for them too.
  - The scaffold dropped the refusals in `layout/input.ts` and `payload/views.ts`. IDs stay unique, and a link's ends still have to exist.
- Entry points: `ranks`, `shape`, `solve`, `directedGraph`, `connect`, `portsAt`, `distribute`, `allocate`, `endpoint`, `paths`, `labelBranches`, `verify`, `orient` (RL and BT), `messages.ts` (a send on a loop) and `terminals.mjs`.
- Invalid inputs: a graph that is one part and a loop; two loops on one part; a loop on a diamond, a cylinder, a status board, a part in a group and a part that opens; three links with labels between neighbors in a group; `a-->b` with `b-->a` twice each. A drawing that can't fit gives the existing `E_LAYOUT` error naming the link, never overlapping lines.
- Mutations: both loop ports on opposite sides; the second direct link running straight down; `ranks()` counting the loop.
- Decisions already made: no new shape for a loop, only the orthogonal route with Relay's corners.
- Out of scope: the source, `via`, longer links, link ends.
- Done when: `tests/repeated-links.test.mjs`, `tests/layout.test.mjs`, `tests/published.test.mjs`, `tests/payload.test.mjs` pass and `npm run check` is clean. Render the cases at 1088, 720 and 328 px, look at the pictures, and give their paths in the report.
- Review: `lane`.

#### Lane 2b brief

- Goal: Relay reads the ordinary Mermaid people write, wherever it needs no new drawing.
- Interface: the phase 2 contracts, `parseGraph`, `readFlowchart`. New files `mermaid/labels.ts` (a Mermaid label as plain text) and `mermaid/preamble.ts` (front matter and directives).
- Behavior:
  - Accept: any spacing, `;`, `&`, a link that continues on the next line, text in the middle of a link, quoted link labels, a header without a direction (Mermaid's default, top to bottom), any node ID Mermaid accepts, written link IDs, repeated links and self-links.
  - `labels.ts` decodes entity codes (`#35;`, `#quot;`, `&amp;`) once and drops Markdown emphasis marks from a Markdown string. `<br/>` and other tags stay refused in this phase. Decoded text is still checked: no control characters, and `<` or `>` made by an entity is plain text, not markup.
  - Front matter `title:` is the view's title when `%%@view` gives none. Every other key, and `%%{init: …}%%`, gives one `W_IGNORED` per kind for the diagram, at its first place, and the drawing goes ahead. Broken front matter is an error at its place.
  - `%%@send a -> b via e1 "Pay"`: `via` comes before the message. `e1` has to be the written ID of a link between the two parts, in either direction, or it's `E_REFERENCE` with the written IDs that would work in `expected`. When neither link has one, the repair shows how to name it: `b e1@--> c`. A generated ID never works after `via`. A message `"via"` in quotes is still a message. Two sends at once need different links, not different parts.
  - Commands take an ID bare or in quotes. Bare allows letters, digits, `_` and `-`. Anything else needs quotes, and the error shows the quoted spelling. Quotes around a plain ID are fine.
  - `%%@view` and `%%@same` read paths with `readPath`, in the parser and in `childDeclaration()`.
  - The scaffold already reads quoted IDs. What's left is an unquoted ID that needs quotes: the repair shows it spelled right, `"pay/v2"`. A part called `-` can't be told from `-` in `%%@owner a -` once its quotes are gone, so keep the two apart.
  - `compatibility()` in `selection.mjs` stops refusing `@` where Mermaid 13 accepts it.
  - `document.ts` reports a view's warnings beside its other diagnostics.
- Entry points: `scan`, `readFlowchart`, `argumentsFor` (`ref`, `quoted`, `value`), `parseCommands` (`view`, `same`, `send`, `rows`, `owner`, `poster`), `childDeclaration`, `select` (its test for an unmarked flowchart has to see past front matter and an `init` line), `project`, `standalone`.
- Invalid inputs: a part called `__proto__` or `constructor`; parts called `1` and `2` (an object with number-like keys changes their order, and order decides the drawing); `a.b` in a path without quotes; an unclosed quote in a path; front matter after the header; `title:` that is empty, a list or over 80 characters; `&` that makes more than 40 links; an entity for a null character; an emoji in an ID, with positions counted in UTF-16.
- Mutations: an entity decoded twice (`&amp;lt;` must stay `&lt;`); `via` ignored; a warning reported once per line; a stored path without encoding.
- Decisions already made: the spec's assumptions; step and poster IDs keep today's rule.
- Out of scope: other shapes, nested groups, classes, `click`, `~~~`, longer links, link ends, `<br/>`, sequence diagrams.
- Done when: `tests/mermaid-cases.test.mjs`, `tests/mermaid.test.mjs`, `tests/source.test.mjs`, `tests/markdown.test.mjs`, `tests/published.test.mjs` pass and `npm run check` is clean. The report gives the number of Mermaid's cases that compile, before and after, and groups the refused ones by reason.

#### Lane 2c brief

- Goal: a part with any ID can be renamed, opened, linked to and returned to.
- Interface: `paths.ts` and the phase 2 contracts. `encoded` and `isWritten` from `links.ts`.
- Behavior:
  - Every place that joins or splits a path uses `paths.ts`. No other file has `split('.')`, `lastIndexOf('.')` or `+ '.' +` on a path.
  - `payload/check.ts`: `id` takes any well-formed text without control characters, up to its limit. A stored path can be three times as long as the source it came from, so give `path` that much room. `path` takes only what `segment()` can produce, so there's one spelling for each path. `table()` keeps an ID such as `__proto__` as an own key.
  - Selectors that hold an ID use `CSS.escape`, or compare `dataset`.
  - `explorer/index.ts` and `reader/session.ts` accept a stored path in their options and in `open()`, and `current()` returns one.
  - Rename picks the spelling by place: bare in the graph, quoted where a command or a path needs it. A new name Mermaid refuses in the graph is refused with Mermaid's reason. `mentions.ts` finds names from the segments the parser gives, and `isExact` accepts a name with or without quotes.
  - Text a person reads shows `spelledPath`, never percent signs: diagnostics, the sheet, `describe` and the breadcrumbs (which show titles already).
- Entry points: `grep -rnE "split\('\.'\)|lastIndexOf\('\.'\)|\+ '\.'|data-(node|group)=" src apps scripts`. In the lane's files: `rename.ts`, `mentions.ts`, `sheet.ts`, `describe.ts`, `views.mjs`, `same.mjs`, `check.ts`, `targets.ts`, `index.ts`, `navigation.ts`, `session.ts`, `publish/prepare.ts`, `publish/checks.ts`, `payload/views.ts` (path code only). Outside them: `camera.ts`, whose selector the scaffold escapes because phase 3 owns that file, and `layout.mjs` (one `includes('.')`, which stays right).
- Invalid inputs: IDs `a.b`, `a%2Eb`, `API"x`, `__proto__`, `1`, an emoji, and one part `a` beside another called `a.b` with views inside both; a path with a lone `%`, a lowercase escape or an escape for a letter; rename from a plain ID to one that needs quotes and back.
- Mutations: a selector without escaping; a path split on a dot inside a name; rename leaving a command unquoted; `path` accepting `%61`.
- Decisions already made: today's IDs give today's paths, so nothing published changes.
- Out of scope: renaming a link's ID, parsing, layout.
- Done when: `tests/quoted-ids.test.mjs`, `tests/rename.test.mjs`, `tests/same.test.mjs`, `tests/explorer.test.mjs`, `tests/payload.test.mjs`, `tests/reader.test.mjs`, `tests/published.test.mjs` pass and `npm run check` is clean.
- Review: `lane`.

### Phase 3: Colors by role

Demo: one figure with a palette in its scene, light and dark, playing and still, with none of Relay's colors in it.
Depends on: phase 1
Scaffold: c9111fc791900f0c0f81fa023e66274f45fda668
Tag: mermaid-foundation-phase-3

The palette travels as `scene.palette`, an optional field on the wire. The scaffold adds the field, its rule in `payload/palette.ts`, the `theme.css` export and its line in the consumer test. `drawing()` uses the scene's palette or Relay's own, so `renderSvg`, `renderFigure` and the player need no new option here. Phase 4 adds the `colors` option and puts the palette in the index once for connected diagrams.

`tests/published.test.mjs` leaves out the attributes that name colors, so its hashes prove that geometry and colors stay the same. The stylesheet goes by role only: no page made by an earlier build exists outside this repository.
Test cases:
- Two roles with the same color in light and different ones in dark come out right on an `auto` page.
- With a palette on an `auto` page in dark mode, playing a step, opening a part and going back never shows one of Relay's colors.
- A palette with `url()`, `var()` or an unknown role is refused in options and in published data.
- Relay's own palette passes every contrast check with no warning, and a weak pair gives `W_CONTRAST` with both colors and the ratio.
- Setting only light leaves dark as it is and warns once with the missing roles.
- A color in the theme, the stylesheets or DESIGN.md's table that differs from `ink.ts` fails a test.
- Geometry is the same as before for every example.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/color/, tests/color-values.test.mjs | src/render/ink.ts | tests/palette.test.mjs | opus | merged | deliver/mermaid-foundation-3a | palette tests pass |
| b | M | src/render/, scripts/styles.mjs, DESIGN.md, tests/render.test.mjs | src/render/ink.ts | tests/color-roles.test.mjs, tests/theme.test.mjs, tests/published.test.mjs, tests/palettes.mjs | opus | merged | deliver/mermaid-foundation-3b | role tests pass |
| c | M | src/player/, src/explorer/camera.ts, src/explorer/explorer.css, src/reader/reader.css, tests/interactive.test.mjs, tests/controls.test.mjs | src/render/ink.ts, src/payload/palette.ts | tests/playing-colors.test.mjs | opus | merged | deliver/mermaid-foundation-3c | a playing figure keeps its palette through every step and theme |

#### Contracts, set by the scaffold of phase 3

```ts
// render/ink.ts keeps `light` and `dark`, and gains the tokens that were typed elsewhere:
// plate, onPlate, plateMuted, plateStroke, plateAction, plateDone, plateFailed, row, waiting, onWaiting, waitingMuted,
// and plateOutside, plateHatch, waitingStroke, waitingHatch, so no color on a plate is left without a name
type Token = keyof Ink
interface Palette { light: Ink; dark: Ink }              // every token, as #rrggbb in lower case

// contract.ts
interface Diagram { palette?: Palette }

// color/roles.ts
type Role = 'paper' | 'ink' | 'line' | 'action' | 'store' | 'later' | 'gateway' | 'waiting' | 'done' | 'failed'
interface Colors { light?: Partial<Record<Role, string>>; dark?: Partial<Record<Role, string>> }
/** Works out every token from the roles a team set. */
function finish(colors: Colors): Result<{ palette: Palette; warnings: Diagnostic[] }>

// color/variables.ts, implemented in the scaffold
/** The CSS variable that holds a token: laterLine is --relay-later-line. */
function variable(token: Token): string
/** The style attribute that gives a figure or a section its palette. */
function paletteStyle(palette: Palette): string
```

**Variables.** `scripts/styles.mjs` writes, for `.relay-figure`, `[data-relay-root]` and `.relay-article`, `--relay-store: var(--relay-light-store, #8fdfe6)`, and the dark value the same way for a dark theme and for `auto` in the dark. A palette sets only `--relay-light-*` and `--relay-dark-*`. We don't use `light-dark()` here: where a browser doesn't know it, a part would turn black. The scaffold writes this block, so lanes b and c both have it.

**Plates.** A gateway, a status board and a waiting part look the same in light and dark. Their tokens have one value in both, worked out from the light roles. Text on a plate that shows a state uses `plateAction`, `plateDone` and `plateFailed`.

#### Lane 3a brief

- Goal: ten colors from a team become a complete palette that can be read, with a warning where it can't.
- Interface: `finish` and `Colors`. `value.ts` parses a color, blends one over another, mixes two and measures contrast.
- Behavior:
  - A color is hex (3, 4, 6 or 8 digits), `rgb()`, `rgba()`, `hsl()`, `hsla()` in either CSS syntax, `transparent` or a CSS name. It comes back as `#rrggbb` in lower case. A see-through color is blended with that mode's `paper` first. `paper` itself has to be opaque.
  - A role a team leaves out keeps Relay's token, and so does everything that follows only from it. [The table in the colors plan](theming.md#phase-1-color-roles-and-host-colors) says what follows from what. A value that follows from two roles changes when either is set.
  - Mixing ratios come from Relay's own palette: with Relay's own roles as input, a derived token should land close to the one picked by hand. Record the ratios as named constants.
  - Line versions, `attention`, `softOn`, `actionOn` and the plate tokens are moved toward black or white until they pass their ratio against what they sit on.
  - Warnings are `W_CONTRAST`, one for each pair that fails, with both colors, the ratio to one decimal and the mode: `ink`, `action`, `done` and `failed` on `paper` at 4.5, `line` on `paper` at 3. The palette is returned anyway.
  - Only one mode set: the other keeps Relay's colors, and one warning lists the roles missing there. `W_CONTRAST` is the wrong code for that, so use `W_COLORS`.
  - Nothing set, or `{}`: Relay's palette and no warning.
- Invalid inputs, all `E_INPUT` naming the role and the value: `url(…)`, `var(…)`, `currentColor`, `calc()`, an empty string, a number, `NaN` channels, a string of 10,000 characters (no slow regular expression), an unknown role, an unknown mode, `__proto__`, a getter that throws (use `readOptions` as other options do).
- Mutations: contrast without the sRGB curve; blending skipped; the missing-mode warning repeated per role; a derived token ignoring a changed `paper`.
- Decisions already made: `swatches` isn't an option yet and is refused as unknown.
- Out of scope: drawing, CSS, where the option is set.
- Done when: `tests/palette.test.mjs`, `tests/color-values.test.mjs` pass and `npm run check` is clean.

#### Lane 3b brief

- Goal: every colored thing in a drawing names its role, and the stylesheet goes by role.
- Interface: `drawing(view, frame, layout, theme, prefix)` keeps its arguments and uses `view.palette` or Relay's own. `render/plates.ts` gives the three sets a drawing uses, ordinary, plate and waiting. Each color in a set knows its value and its token.
- Behavior:
  - Each `fill` and `stroke` keeps its fixed color and gains `data-fill` or `data-stroke` with the token. `none` gets neither. Colors on a plate have the same value in both modes and carry their plate token.
  - `parts.ts` stops comparing palettes by identity (`p === inverse`) and values by hex. `#f4b740` and `#1e2a33` become tokens.
  - `styles.mjs`: the dark rules of an `auto` figure and of the camera are one rule for each token, `[data-fill=store] { fill: var(--relay-store) }`. The rules that look for a hex value go, and so does the special case for `#ffffff`. Fixed themes keep the colors in their attributes.
  - `figure.css` in `src/` has no color of its own, only the variables. The scaffold already writes the variables, `theme.css` and the palette in the figure's `style`.
  - `inverse` and `waiting` in `ink.ts` go. The plate sets come from the palette's tokens.
  - DESIGN.md's token table lists every token under its name in `ink.ts` (`onPlate`, not `on-plate`), and says what it's for.
- Entry points: `text`, `icon`, `status`, `offset`, `outline`, `lines`, `board`, `content`, `plate`, `enclosures`, `drawing`, `routes`, `legend`, `swatch`, `renderFigure`. `author/sheet.ts` imports `light` and `dark` and stays as it is.
- Invalid inputs: a palette where two roles share a color; one where `face` equals `store`; an exported SVG opened with no stylesheet.
- Mutations: one element without its role; a plate that turns with the theme; a stylesheet rule by value left in.
- Decisions already made: geometry doesn't change by a pixel. Relay's own colors don't change either. If a hash in `tests/published.test.mjs` changes, the lane broke something.
- Out of scope: author colors in the source, `colors` as an option, player and explorer styles.
- Done when: `tests/color-roles.test.mjs`, `tests/theme.test.mjs`, `tests/render.test.mjs`, `tests/published.test.mjs`, `node scripts/bundles.mjs` pass and `npm run check` is clean.

#### Lane 3c brief

- Goal: a playing figure, its controls, the breadcrumbs and the camera all keep the palette.
- Interface: the variables the scaffold writes. No file here has a list of colors for each theme.
- Behavior:
  - `player.css`, `controls.css` and `explorer.css` read `--relay-*`. The short names they define today (`--ink`, `--blue`, `--line` and the rest) go, or are defined once from the new ones. Two of today's values have no token (`--line: #dce1df`, `--wash: #f4f6f5`): mix them from `paper` and `ink`, so they follow a palette.
  - Focus rings use `action`. Fixed grays such as `#85948d` and `#94a099` become mixes of `line` or `border`.
  - `reader.css` uses the same variables for its own marks, and article text keeps the page's color. Its quotes and notices have a line on one side, which Riley doesn't want in Relay: draw them as full outlines with an even radius.
  - `camera.ts`: the stage sits outside the figure, so it takes the palette from the section. When the section has none it copies the figure's.
  - `motion.ts` and `draw.ts`: anything drawn or recolored while playing uses the scene's palette and carries its role.
  - Changing the system between light and dark in the middle of a step changes colors and keeps the step.
- Entry points: `painter`, `focusView`, `animate`, `controls`, the track, the deliveries list, `navigation`, `transition`, `targets` (the enter buttons), print and forced colors.
- Invalid inputs: a page that sets `--ink` or `--blue` for itself, which must no longer change Relay's controls.
- Mutations: a short name left with a fixed color; the camera without the palette; the moving dot in Relay's blue.
- Decisions already made: motion, sizes and timing don't change. The explorer and the player stay inside their size budgets.
- Out of scope: the drawing code in `src/render/`, the `colors` option, new controls.
- Done when: `tests/playing-colors.test.mjs`, `tests/interactive.test.mjs`, `tests/controls.test.mjs`, `tests/explorer.test.mjs`, `tests/reader.test.mjs` pass and `npm run check` is clean. Take before and after screenshots of the shop playing, light and dark, compare the pixels, and report any difference.

### Phase 4: Shared pieces and where colors are set

Demo: a published document, the reader and VS Code each show a team palette, and a flowchart uses `a o--x b`, `<br/>`, an 80 character link text, a note and a stacked part.
Depends on: phase 2, phase 3
Scaffold: ccc49cb907dfdc61bd23d3e49d7cfe6f521a2b67
Tag: mermaid-foundation-phase-4

Test cases:
- Every pair of ends Mermaid can write (`---`, `-->`, `--o`, `--x`, `<-->`, `o--o`, `x--x`) and a mixed pair (`o--x`), on solid, dotted and thick links, in LR and TB, draws the marks in the mock and reads as text without the picture.
- A story sends along a link with a circle at one end. The delivery's own mark shows where it arrives, blocked and attention included, and the written end comes back at the next step.
- `<br/>`, `<br>` and `<br />` start a new line in a part's name and in link text. Everywhere a name is one line (a status row, "Locked by", the walkthrough, the breadcrumbs, a file name), the break is a space.
- Link text of 80 characters wraps, and no line crosses it, wide and at 328 px, on repeated links and loops too. 81 is `E_LIMIT` at the text.
- A stacked part and a note draw as in the mock, and links from all four sides end on a drawn outline.
- `publish`, the remark plugin, the reader, `renderSvg`, `renderFigure`, `renderSheet` and VS Code take the same `colors` and give the same palette. A document with connected diagrams carries the palette once.
- Opening a part and going back keeps the palette, light, dark and `auto`.
- `plain` replaces `plainFlowcharts` everywhere, and the old name is refused with the new one in the repair.
- A document without `colors`, new ends, breaks or shapes publishes byte for byte as before.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/source/mermaid/connectors.ts, src/render/routes.ts, src/render/ends.ts, src/render/legend.ts, src/render/description.ts, src/render/window.ts, src/story/account.ts, src/player/draw.ts, src/player/motion.ts | contracts | tests/link-ends.test.mjs | opus | merged | deliver/mermaid-foundation-4a | every end draws and reads as text |
| b | M | src/source/mermaid/labels.ts, src/source/mermaid/parts.ts, src/source/mermaid/shapes.ts, src/layout/, src/render/parts.ts, tests/layout.test.mjs | contracts | tests/wrapped-text.test.mjs, tests/outlines.test.mjs | opus | merged | deliver/mermaid-foundation-4b | lines, long link text and both outlines draw clear |
| c | M | src/publish/, src/payload/views.ts, src/payload/index.ts, src/explorer/index.ts, src/explorer/targets.ts, src/color/roles.ts, src/reader/render.ts, src/reader/session.ts, src/reader/worker.ts, src/reader/bootstrap.ts, src/author/sheet.ts, src/render/options.ts, src/render/figure.ts, src/render/svg.ts, src/player/index.ts, apps/vscode/, apps/site/page.mjs, apps/web/playground/index.mjs, apps/web/read/index.mjs, apps/landing/src/sections/write/file/compile.ts, scripts/demo/compile.mjs, scripts/consumer.mjs, docs/install.md, Architecture.md, tests/publish.test.mjs, tests/reader.test.mjs, tests/fit.test.mjs, tests/vscode.test.mjs, tests/sheet.test.mjs, tests/candidate/ | contracts | tests/team-colors.test.mjs | opus | merged | deliver/mermaid-foundation-4c | every host takes `colors` and `plain` |

`review: lane` in phases 2 and 4, because each changes the published format or a public option: 2/a, 2/c, 4/b and 4/c.

#### Contracts, set by the scaffold of phase 4

```ts
// contract.ts
/** What a link draws where it meets a part. `open` is for messages in sequence diagrams. */
type End = 'none' | 'arrow' | 'open' | 'circle' | 'cross'
interface Edge { ends?: { from: End; to: End } }        // left out for the usual: none, arrow
/** The ends of a link, with the usual ones filled in. */
function endsOf(edge: Pick<Edge, 'ends'>): { from: End; to: End }
interface Part { shape: 'round' | 'square' | 'diamond' | 'cylinder' | 'stacked' | 'note' }
interface Route { label: (Point & { lines?: string[] }) | null }   // y is the first baseline; lines only when there are two or more
/** A name as one line, for places with room for one: its line breaks become spaces. */
function oneLine(text: string): string

// outline.ts: sizes that layout, the payload check and the drawing have to agree on
const sheet = 5            // each of the two sheets behind a stacked part shows this much, up and to the right
const fold = 12            // the folded corner of a note
const labelLine = 15       // from one baseline of link text to the next
/** Whether a point on the box of a part is on an outline that is drawn there. */
function onOutline(shape: Part['shape'], box: Rect, point: Point): boolean

// color/roles.ts
interface PublishOptions { colors?: Colors; plain?: boolean }
// payload/views.ts
interface ViewIndex { palette?: Palette }                // the palette of every figure in the section
// player/index.ts, internal
interface Internal { palette?: Palette }                 // from the section, when the scene has none
```

A `label` holds its breaks as `\n`: part names and link text only. Group names, titles, captions and everything in a `%%@` command stay one line. `payload/check.ts` gets `lines(max)`, which is `text(max)` with single breaks allowed inside it, never at an end or doubled. A box is the whole outline, sheets included, so a stacked part of 150 px has a front sheet of 140 and `onOutline` leaves out the two empty corners. The strict checks refuse `ends` that spell the usual ones, a `lines` of one, and both a section palette and a scene palette in one section.

The scaffold also exports `spelledPath` from `relay-diagrams/source`, with its line in the consumer test, because the apps show paths to people. It adds the fields, `outline.ts` and the checks in `contract.ts`, `payload/scene.ts`, `payload/geometry.ts`, `payload/story.ts` and `layout/input.ts`, and carries them through `source/graph.mjs` and `source/mermaid/flowchart.ts`. The lanes fill in what the fields mean.

#### Lane 4a brief

- Goal: a link's ends draw as they're written, and someone who can't see the drawing gets the same facts.
- Interface: `Edge.ends`, `endsOf`, `Route.label.lines`. New file `render/ends.ts`: one end as markup, given its kind, place, angle and color, and how far the line stops before the part.
- Behavior:
  - `connectors.ts` reads each end from the source, because Mermaid's model drops the first of a mixed pair (`a o--x b` comes back as a cross only, one step longer). `ends` is left out for a plain arrow. An end is Mermaid's: `x` and `o` count only where Mermaid reads them as an end, so `a---oB` is whatever its parser says.
  - The marks and sizes are those in `mocks/032/flowchart-shapes.html`. The arrowhead stays exactly as it is, so published hashes hold. The line stops short of a circle and a cross. A circle is filled with `paper`. Ends take the link's color and carry its role in `data-fill` or `data-stroke`.
  - Every mark is one element placed with `transform="translate(x y) rotate(a)"` at the end of the link, inside the link's `data-terminal` group. Marks other than today's arrowhead also have `data-end` with their kind. The tests find them that way.
  - At rest a link shows its written ends. Once a message has traveled it, the mark of that delivery (arrow, blocked or attention) shows where it arrived, whichever end that is, in place of the written one. The other end keeps its written mark. The small starting dot shows only where the written end is `none`.
  - In text: `a → b`, `a ← b`, `a ↔ b`, and `a — b` when neither end is an arrow. A circle or a cross is added in words: `a → b · circle at a`. A delivery keeps `→`.
  - Names in the walkthrough and the inventory go through `oneLine`. `names()` is where both get them.
  - Wrapped link text draws one line under the other, centered, with the paper outline around it. `window.ts` and `player/draw.ts` count every line when they work out how much room a drawing needs.
  - The legend doesn't explain ends. Its "main path" and "without waiting" samples keep an arrow.
- Entry points: `connectorOf`, `readLink`, `routes`, `swatch`, `describe`, `names`, `events`, `windowFor`, `painter`, `animate` (the terminal moves during a send) and the summary for phones.
- Invalid inputs: a link with no arrow that a story sends along, both ways; a loop with a circle at both ends; an end at a diamond, where the angle isn't square; a dotted link so short that the marks nearly touch; `<-->` in a thick link that is the main path.
- Mutations: the ends swapped; a delivery drawing over a circle; the other end losing its mark while a message travels; a mixed pair read from the model.
- Decisions already made: no legend entry. An end says nothing by itself, so its words go in the text only.
- Out of scope: longer links, `~~~`, colors from the source, measuring text.
- Done when: `tests/link-ends.test.mjs`, `tests/render.test.mjs`, `tests/interactive.test.mjs`, `tests/published.test.mjs` pass and `npm run check` is clean. Draw the second sheet of the mock with Relay and compare them side by side.

#### Lane 4b brief

- Goal: names and link text can have several lines, and two new outlines draw clear of everything.
- Interface: `\n` in a label, `Route.label.lines`, `outline.ts`. New file `mermaid/shapes.ts`: Mermaid's shape names to Relay's outlines.
- Behavior:
  - `labels.ts` turns `<br/>`, `<br>` and `<br />`, in either case, into a break, in part names and link text. Spaces around a break go. A break at an end or two in a row is dropped. Any other tag is still refused. An entity that spells a tag (`#lt;br#gt;`) stays text. In a group's name a tag is refused as now.
  - The limit of 80 counts a break as one character.
  - `wrap()` starts a new line at a break and wraps each line on its own. Every width that asks for "the whole name on one line" means its longest line. Text in a row of a status board and in "Locked by" goes through `oneLine` first.
  - Link text wraps at 140 px wide in the wide drawing and at what the lane has at 328, up to five lines. ELK gets the real width and height of the block. Today's one-line labels keep their exact place.
  - `labelBranches`, `verify` and message placement treat the label as a block. A message in a story still takes one line and its place is found as now.
  - A stacked part is measured as a rectangle, plus twice `sheet` in both directions. Text sits on the front sheet. Ports avoid the two empty corners. A note has regular text at 13 px and room for `fold`. It's never drawn in a job's color.
  - `parts.ts` in the parser reads `a@{ shape: st-rect, label: "Many" }`. In `shapes.ts` the names for a stack and for a note give the new outlines, and the names of the four outlines Relay already has give those. Any other shape is refused at its name, as `E_UNSUPPORTED`. So is any key but `shape` and `label`, at the key. A second `a` later in the source keeps the outline.
  - `%%@kind` on a note is `E_CONFLICT`, because a note isn't a part of the system. State, rows and an inside view on a note are the same error.
- Mermaid's names: a stack is `st-rect`, `procs`, `processes`, `stacked-rectangle`, `docs`, `documents`, `st-doc`, `stacked-document`. A note is `note`, `comment`, `brace` and `brace-l`. Mermaid draws `note` as a rectangle. We don't, because the word says what it is.
- Entry points: `wrap`, `wordWidth`, `nameWidth`, `preferredWidth`, `ownerText`, `labelWidth`, `textWidth`, `naturalWidth`, `measure`, `measureBox`, `boardRows`, the label nodes in `engine.mjs`, `routes.mjs`, `stack.mjs`, `clearance.ts`, `messages.ts`, `terminals.mjs`, `fit.ts`, `orient`; in `render/parts.ts` `outline`, `plate`, `onlyName`, `job`, `offset` and the enter button's `.face`.
- Invalid inputs: a name that is only breaks; 80 characters without a space in link text; a break inside a Markdown string; ten breaks in a name; a stacked cylinder (`shape` twice); a stacked part with a job color, a state, an owner and something inside; a note as the only part; a note in a group; `@{ shape: }`; a shape name in capitals; `label` with a `"` in it.
- Mutations: a break measured as a space; a port in an empty corner; the label's height left at one line; the front sheet taking the full width.
- Decisions already made: today's drawings don't move by a pixel. A stack's sheets sit up and to the right. A note's link keeps the style its author wrote.
- Out of scope: the other shapes, link ends, groups, sequence notes.
- Done when: `tests/wrapped-text.test.mjs`, `tests/outlines.test.mjs`, `tests/layout.test.mjs`, `tests/render.test.mjs`, `tests/published.test.mjs`, `tests/repeated-links.test.mjs` pass and `npm run check` is clean. Render the cases at 1088, 720 and 328 px, light and dark, look at them beside the mock, and give the paths.
- Review: `lane`.

#### Lane 4c brief

- Goal: a team sets its colors in one place, whichever host it uses, and every drawing follows.
- Interface: `Colors` and `finish`, `PublishOptions.colors`, `PublishOptions.plain`, `ViewIndex.palette`, `Internal.palette`.
- Behavior:
  - `options()` checks `colors` with `finish` and passes on the finished palette and its warnings, so nothing works them out twice. An error names the role and the value and has the location `colors.light.store`. Warnings (`W_CONTRAST`, `W_COLORS`) go in the publication's diagnostics once, before the document's own, with no range. A strict build still succeeds with warnings.
  - `publish`, `remarkRelay`, `renderMarkdown`, `mountReader`, `renderSvg`, `renderFigure` and `renderSheet` take `colors`. In `renderSvg` and `renderFigure` it wins over the scene's palette. Those two return only a string, so their docs say to use `publish` or the sheet to see warnings.
  - A single figure keeps the palette in its scene and its `style`. In a section with connected diagrams it's written once, in the index and in the section's `style`, and the figures have neither. The explorer passes it to the player. A figure without a story has no scene, and its colors are in the drawing and the variables.
  - The sheet's page uses the palette for its own background and text.
  - `plainFlowcharts` becomes `plain` in the library, the apps, scripts, tests and docs. The old name is an unknown option, and the repair says `plain`.
  - VS Code gets `relay.colors` in `apps/vscode/package.json`: an object with `light` and `dark`, each with the ten roles, described so that Settings completes them. A change redraws. A bad value shows the message once, names the setting, and the drawing keeps Relay's colors. It works in both trust modes, because a color can't run anything.
  - `apps/vscode/src/panel.css` marks each error with a line on its left. Riley doesn't want single-sided lines: draw a full outline with an even radius.
  - VS Code shows a view's path with `spelledPath` in its panel and its export dialog (`host.mjs`, `panel.mjs`), and keeps the stored path in messages.
  - `docs/install.md` and Architecture.md get the new option names in this lane. Phase 5 writes the longer explanation.
- Entry points: `options`, `ArticleOptions`, `render`, `mountReader` (the list in its `readOptions`), the worker message, `remarkRelay` (its own error text lists the options), `buildRoot`, `encodeIndex`, `decodeIndex`, `attach`, `attachExplorer`, `readSheetOptions`, `settings.mjs`, `worker.mjs`, `grep -rn plainFlowcharts` outside `evidence/`, `proof/`, `experiments/` and `mocks/`.
- Invalid inputs: `colors: null`, an array, a class instance; a getter; `colors.light.store` of 10,000 characters; an index whose palette is missing a token; a section with a palette and a figure with another; `relay.colors` as a string.
- Mutations: the palette left in every figure; the explorer mounting without it; warnings once per root; the worker dropping `colors`.
- Decisions already made: no alias for `plainFlowcharts`, because nothing is published. `swatches` stays refused.
- Out of scope: colors written in Mermaid, Playground's panel, the landing page's design.
- Done when: `tests/team-colors.test.mjs`, `tests/publish.test.mjs`, `tests/reader.test.mjs`, `tests/fit.test.mjs`, `tests/vscode.test.mjs`, `tests/sheet.test.mjs`, `tests/explorer.test.mjs`, `tests/playing-colors.test.mjs`, `tests/published.test.mjs` and `node scripts/bundles.mjs` pass and `npm run check` is clean.
- Review: `lane`.

### Phase 5: Docs, Playground and the landing page

Tag: mermaid-foundation-phase-5
Demo: the landing page shows the shop in a team's own colors and a pasted Mermaid flowchart drawn by Relay. Playground has a colors panel with "Copy as options".
Depends on: phase 4

Test cases:
- On the landing page a visitor switches the docs site between Relay's colors and the site's, by mouse, touch and keyboard, and the shop, its controls and an opened part all follow, light and dark. Without scripts the page shows the drawing in the site's colors.
- The landing page draws an ordinary Mermaid flowchart, with no `%%@` in it, and shows its source beside it.
- No Relay color is typed in `apps/landing` or `apps/web`. Each comes from the generated theme or a Relay variable.
- In Playground, setting a role redraws, a weak pair shows its warning beside that role, "Copy as options" gives text that `publish` accepts, and "Relay's colors" goes back. The panel works at phone width.
- Playground recognizes every flowchart phase 2 reads as a pasted flowchart: no direction, front matter, a directive, and `;` on the header line.
- Every fence in `docs/` and `Language.md` that is meant to draw compiles, and every one meant to fail gives the error it shows.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | apps/landing/src/, apps/landing/e2e/, apps/landing/README.md | DESIGN.md, .claude/rules/landing.md | | opus | merged | deliver/mermaid-foundation-5a | landing gate passes, no typed copy of a Relay color left |
| b | M | apps/web/, tests/playground.test.mjs | DESIGN.md | | opus | merged | deliver/mermaid-foundation-5b | panel sets, resets and copies a palette |
| c | M | docs/author-guide.md, docs/install.md, Product.md, Language.md, Apps.md, Architecture.md, README.md, RFCs/README.md, tests/docs.test.mjs | RFCs/032-mermaid.md | | opus | merged | deliver/mermaid-foundation-5c | docs match what shipped, and every example in them compiles |

#### Lane 5a brief

- Goal: a visitor sees that Relay draws the Mermaid they already have, and that it can wear their colors.
- Interface: `relay-diagrams/theme.css`, `publish` with `colors` and `plain`. Load `ce:design` and `ai-slop-design`.
- Behavior:
  - The docs site in Hosts is a site with its own colors, so its diagram uses them. One control, drawn like Relay's own, switches between the site's colors and Relay's. Pick a palette that looks nothing like Relay's and passes every contrast check.
  - The Start section, or Compare if it fits better there, takes a plain Mermaid flowchart with `<br/>`, a link with no arrow, a repeated link and an ID with a dash, and shows it drawn, next to its source. Say in one sentence that existing Mermaid works as it is.
  - `global.css` imports the generated theme. Its typed copies of Relay's colors go, and the utilities that used them take the generated names. Colors that belong to the page alone stay.
  - `scale/links.ts` finds a link's parts from the view's data, never by splitting `data-route`.
  - `relay-theme.ts` still turns the figure's dark rules into the page's theme. Check that the variable block follows the page's button too.
- Entry points: `Hosts.astro`, `DocsSite.astro`, `hosts-list.ts`, `hosts.ts`, `Start.astro`, `Compare.astro`, `publish.ts`, `Diagram.astro`, `global.css`, `relay-theme.ts`, `links.ts`.
- Invalid inputs: reduced motion, no scripts, 320 px wide, dark system with a light page, and the switch used while a story plays.
- Mutations: a typed Relay color put back; the switch changing the drawing and not its controls.
- Decisions already made: no line on one side of anything, no eyebrow labels, no badge that says "new". The order of the page stays.
- Out of scope: other diagram types. Each comes to the page in the run that builds it.
- Done when: `npm run build:web && npm --prefix apps/landing run verify` passes (`write.spec.ts:135` fails about half the time under load, before this work too). Pictures of both sections at 1440 and 390 px, light and dark.

#### Lane 5b brief

- Goal: a team can try its colors on its own diagram and take them away as options.
- Interface: `mountReader` with `colors`, `finish` for the warnings.
- Behavior:
  - A Colors panel with the ten roles in the words the colors plan uses, for light and for dark. Each has a color field and a text field that takes any accepted color. A role that isn't set shows Relay's color and says so.
  - A change redraws and keeps the open view and step. The palette stays through a reload, like the text does. "Copy as options" copies `colors: { … }` with only the roles that were set. "Relay's colors" clears them and can be undone the way other edits can.
  - "Download SVG" uses the palette.
  - The export label and the copied explanation show a path with `spelledPath`.
  - `app.css` reads the generated theme. Its own `--ink`, `--blue` and `--paper` go. The lines on one side (`.read-issue`, the underline of the current page in the navigation) become full outlines or a filled ground.
  - `classify()` accepts what the library accepts, by asking the library's own test for an unmarked flowchart.
- Invalid inputs: a half-typed color; saved colors from storage that no longer parse; storage turned off; pasting ten roles at once isn't supported and isn't offered.
- Mutations: the exported SVG in Relay's colors; the copied text with every role in it.
- Done when: `tests/playground.test.mjs` and `node scripts/bundles.mjs` pass, `npm run check` is clean, and there are pictures at 1440 and 390 px, light and dark.

#### Lane 5c brief

- Goal: the docs say what Relay reads and draws after this run, in words a new author can follow. Load `ce:writer` and `ai-slop-writing`.
- Behavior:
  - Language.md owns syntax: any ID and when it needs quotes, link IDs and `via`, repeated links and loops, ends, breaks, link text of 80, `@{ shape, label }`, front matter, what gives `W_IGNORED`.
  - The author guide shows them with examples, and what to do with an existing Mermaid file.
  - `docs/install.md` explains `colors` (the ten roles, light and dark, the warnings, where each host sets it) and `plain`, and Tailwind sites get `theme.css`.
  - Product.md, Apps.md and Architecture.md match: Playground's panel, `relay.colors`, `src/color/`, `source/mermaid/`, `paths.ts`, `outline.ts`, and the project tracker in README.md.
  - `tests/docs.test.mjs` compiles every example. A fence meant to fail says which code it gives.
- Mutations: an example with a typo.
- Done when: `tests/docs.test.mjs` passes and every link between the documents resolves.

## Log

- 23 December: ELK tried through Relay's wrapper before planning. It routes two and three links between the same parts and a self-link in both directions, with fixed and free ports. A self-link wraps the whole part when its ports are on opposite sides, so phase 2 puts both on one side.
- 23 December: plan critique, eight findings, all correct about the code. Fixed: the reader pulls the compiler into the web app's first script; the palette had no path from the option to the page; phase 4's shared records had no owner; `reverse` was wrong for a send on a self-link; a written link ID could equal a generated one; a link can continue on the next line; five later lanes needed `review: lane`. Rejected in part: a stylesheet fallback for pages from an earlier build, because none exist outside this repository.
- 23 December: baseline gate on the untouched branch: 614 tests, 0 failures, 50 seconds. `validate` was 87 KB compressed, the explorer 25 KB, the player 20 KB.

- 23 December: the state, ER, class, mixed, Gantt and chart mocks are approved under Riley's go-ahead and merged into this branch. A Gantt task opens the map with its parts tagged, because the inside of one part can show only one of two changes.

- 23 December: lane 1/c merged. Accepted: both web views import `dist/reader/session.js`, because the reader's public entry also exports `renderMarkdown` and pulls the compiler into the first script.
- 23 December: lane 1/a merged after review, five findings, all correct. Fixed on the branch: tests for a delivery on the wrong link, for a named link with text, and for the range of a layout error, and a missing hold link is refused by location again. The other two are follow-ups.

- 23 December: lane 1/b merged. It adds `mermaid/parts.ts` and moves `mermaid/preamble.ts` up from phase 2. Accepted: a bare `%%` line and blanks after a group title are rewritten before Mermaid sees them, with no offset moved. Four rare forms the old scanner took are now errors, because Mermaid 13 refuses them or reads them differently: `accDescr{Text}`, round labels such as `a(- item)`, `a["%%{x}%%"]`, and group titles with `|` or a leading backslash. `subgraph s[App (US)]` is Mermaid's own syntax error now.

- 23 December: phase 1 review, no blocking findings and three follow-ups, all fixed: two Quick Fix requests at once both get an answer, the repair for brackets in a plain label says to quote it, and finding a line no longer slows down with the length of the graph.
- 23 December: the landing gate's `write.spec.ts:135` fails about half the time on this machine while other projects' tests load it. It fails as often on the commit before this work, so it doesn't block a tag.
- 23 December: lane 2/b merged. 109 of Mermaid's 405 cases parse, up from 19. Valid Mermaid that Relay can't draw is now always `E_UNSUPPORTED`, so Mermaid can still draw it. Of the 268 valid cases left, 122 need shapes or classes, 46 need groups without `id[Title]` or nested ones, 43 need other link kinds.
- 23 December: lanes 3/a and 3/c merged. A role that is set in one mode only leaves the plates of the other mode as they were.

- 23 December: lanes 2/c and 3/b merged. The review of 2/c found two rules without a test and a file name that could get too long. All three are fixed. The apps still show stored paths, which is now in the briefs of 4/c and 5/b.

- 23 December: phase 3 review, three blocks and two follow-ups, all fixed. Text on a store and on a queue has its own three colors each (`storeInk`, `storeMuted`, `storeAction`, `laterInk`...) in place of `softOn` and `actionOn`, a waiting status on a board has `plateWaiting`, navigation sits on `paper`, and an article follows the theme without a figure. A dark `waiting` that differs from the light one is `W_COLORS`.
- 23 December: lane 2/a merged after review, two blocks and a follow-up, all fixed. Labels that share a side lane get columns of their own when the usual spacing leaves no room, so three labels between two parts scroll on a phone. Parallel links in a lane no longer cross.

- 23 December: phase 2 review, five blocks and a follow-up, all correct. Four blocks are fixed: `direction` as an ID, the repair for an ID with a dot, a tab in a quoted ID, and the range of a statement over two lines. The control characters an entity code can still write (`labels.ts`) and the retry in `stack.mjs` that hides an unexpected error wait for lane 4/b, which owns both files.
- 23 December: lane 4/c also owns `src/color/roles.ts` and `src/explorer/targets.ts`, at its request, so a bad color carries its location from the start and a section's palette is checked where the index is read.

- 23 December: the flaky landing test at `write.spec.ts:135` had a 5 second wait for a demo that takes longer on a busy machine. It uses `DEMO_TIMEOUT` now, like the tests beside it.

- 23 December: lane 4/a merged. 149 of Mermaid's 405 cases parse, up from 109. A reply over a plain arrow turns that arrow around, as it did before, so published drawings don't change.
- 23 December: lane 4/c merged after review, two blocks and a follow-up, all fixed: a warning about the colors no longer lands on line 1 of the document and names `relay.colors`, the remark plugin's refusals are tested, and a sheet takes the palette its documents were prepared in. `apps/vscode/package.json` changed for the setting only.

- 23 December: lane 4/b merged. 178 of Mermaid's 405 cases parse, up from 149. It merged into this branch before its lane review, once both gates passed, and the review runs beside phase 5. Its patch for files it didn't own is in the merge. A numeric entity is now checked by itself, so `#128;` is refused and `#65533;` is allowed. The retry in `stack.mjs` lets an unexpected error through. A note no longer puts "does work" in the legend. Accepted: link text of up to 40 characters without a break stays on one line, so today's drawings don't move. `layout.mjs` is 282 lines.
- 23 December: the startup test in `packaging.test.mjs` counted a file that adds no bytes to the VS Code bundle. It counts only code that ends up there now, and still fails on a real parser import.

- 23 December: phase 4 review, four blocks and three follow-ups. Fixed: a part with a break in its name opens, a dotted link to a note isn't background work, `renderSheet` takes a root with no views, messages to authors keep a name on one line, a note is called a note in the text, and the player has one `Internal`. The width of a drawing with wrapped text has a test. Rejected: a test that the phone crop counts every line of link text. A part grows to hold the text beside its loop, so no drawing today can show the difference.

- 23 December: review of lane 4/b, five blocks, all correct. The first is the one the phase review found too. Also fixed: two texts of three lines beside a group have a layout, links keep off the folded corner of a note and a published page can't end one there, `label` in `@{…}` reads entity codes as brackets do, and two mutations the tests let through are caught (a front sheet of the full width, and link text reserved at one line).

- 23 December: lane 5/c merged. `docs.test.mjs` compiles every example, so the older test of the author guide in `guides.test.mjs` is gone. The Colors item in Apps.md describes lane 5/b from its brief and has to be checked against the panel.

- 23 December: lane 5/b merged. The Colors item in Apps.md matches the panel. The lane hid the reader's one-sided lines in the web app only, so they're gone at the source now: under the preview line, between walkthrough steps, under table rows, and under the VS Code panel's header. A team's own background reaches 12 px past the drawing in Playground.

- 23 December: lane 5/a merged and phase 5 tagged. Both gates passed at `c6d864a`.

- 23 December: final review by three reviewers, 20 findings, all correct. Reading: a title is text whatever marks it has, a label of open brackets no longer takes quadratic time, a rename adds a space where the new ID would run into its link, and notes aren't counted as parts. Drawing: marks have room inside a group, a step of up to 8 px before a part is taken out, and a note shows its subtitle. Pages: a part can't own itself through a loop, prepared text keeps its author's breaks, and an article's links and notices take the site's colors. Hosts: `reader.update` takes `colors`, which replaced Playground's own preview, so a color change keeps the place in every diagram, and Playground calls a flowchart Relay can't draw a graph. `npm run diagrams` draws unmarked flowcharts.

- 23 December: fix review. 12 of the 13 fixes held, and it found three regressions. Fixed: many links with marks widen a part, link text with a combining accent publishes, a Markdown link after a flowchart is still Markdown, and a named diagram can hold only a note. `Examples/platform` has a new recorded page: three links lost a step of 1 to 7 px.

## Follow-ups

- On a phone, a note whose author broke its text can wrap again inside a line and leave one word alone.
- Between two small parts in a group on a phone, four links with marks can still have a small step, because there's no room to move an end.

- `subgraph one`, a group with no title in brackets, is ordinary Mermaid and needs no new drawing. First thing in the flowchart half of run 2.
- A part called `-` can't be a holder in `%%@owner`, because the story reads `-` as a release. The error says so.

- On a phone, three links between neighbors in a group leave the group's outline and come back. It reads, but lanes inside the outline would look better.
- `scripts/preview.mjs` splits a view path on dots. It's a local gallery of fixed examples with plain IDs.
