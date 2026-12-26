# Plan: Authoring large systems

Skill: deliver. Profile: deliver. On resume, re-read shared/lane-dag.md before anything else.
plan_graph: /Users/riley/.claude/plugins/cache/claude-essentials/ce/6.3.2/shared/scripts/plan_graph.py
Started: 2026-12-22. Timebox: none. Landing branch: deliver/authoring (cut from deliver/landing at 3cf0ece). Finished and merged to main 2026-12-22, with deliver/landing.
Gate: `npm run verify && npm --prefix apps/landing run verify` (about 240s). Filtered tests: `npm run build && node --test tests/<file>.test.mjs`. Typecheck: `npm run check`.
Runner: plain commands.
Worktree setup: `npm ci --prefer-offline && npm run build`.

## Spec

[RFC 031](../../RFCs/031-authoring.md). Authors of large nested diagrams, agents first, can check, see, fix and rename a whole file, through library functions that VS Code uses now and a published command will use next.

In scope:
- `W_FOLD` and `W_WIDE` in every publication's diagnostics.
- `relay-diagrams/author`: `checkMarkdown`, `describe`, `renderSheet`, `partAt`, `renamePart`, and `npm run diagrams` for work in this repository.
- `%%@same`.
- VS Code: Rename Symbol on part IDs, Relay: Show All Views, and the `relay.columnWidth` setting.
- The landing page's shop uses `%%@same`, fails its build on `W_FOLD`, and drops the empty space under short views.

- The repository's agent instructions and internal docs describe the project as it is now.

Out of scope: the RFC's "Not doing" list. The published command and the MCP server moved to [agent-tools.md](agent-tools.md) on Riley's instruction after phase 1 was built. The hand-written command is parked on the local branch `park/relay-cli`.

Assumptions:
- The width that matters for `W_FOLD` is the publish width: 1088 unless the caller passes one.
- Unmarked flowcharts, which a reader may render without being asked, never get `W_FOLD`.
- `%%@same` may only point at a view earlier in the same run. That keeps references acyclic and resolvable in one pass.
- `%%@same` adds an optional `same` path to a node in the published view index, which stays version 1. Figures and the explorer that reads them ship together, and nothing has been published yet.
- `W_FOLD` and `W_WIDE` are raised only for views that were published, since the reader prints every finding on a fence it couldn't draw.
- Renaming covers nodes and named groups. It doesn't cover a root view's ID or step IDs.

Error model:
- Library functions return `Result`, as everywhere else. Nothing throws across a public boundary.
- `renamePart` returns edited Markdown only when it compiles to the same views, where every part keeps its identity: same place, label, `outside`, `inside` and `same`, apart from the new ID. Otherwise it returns an error and no text. `PartName.root` is the position of the run in the document, so two runs with one root ID stay apart.
- `npm run diagrams` exits 1 when the file has errors. It is a script for this repository, so a mistake in its arguments may throw.
- New codes: `W_FOLD`; `W_WIDE`; `W_SAME` (the label here differs from the original's); `E_REFERENCE` for a `%%@same` target that is missing, later, or itself a borrowed part, naming the original where there is one; `E_CONFLICT` for `%%@same` on a direct neighbor (it is already that part) and for a rename onto a taken ID.

## Contracts

    src/
      layout/fit.ts            decides whether a wide drawing turned, and what width it needed; pure
      layout/layout.mjs        also reports the narrowest left-to-right attempt it rejected
      layout/place.ts          lays a view out and says how it fits; layout/index.ts keeps the public half
      core/prepare.ts          prepare(view) as today; prepareFitted(view, width) also returns the fit
      publish/fit.ts           turns a fit into the W_FOLD or W_WIDE finding
      markdown/same.mjs        resolves %%@same against earlier views of a run
      author/summary.ts        checks Markdown and sums it up as data
      author/describe.ts       writes a summary as text; pure
      author/sheet.ts          lays prepared views out on one HTML page and says how large it is; pure
      author/mentions.ts       lists every place in a document that means one part; pure
      author/rename.ts         checks a new ID, applies the edits, verifies the result
      author/index.ts          the public entry; the lane that adds a function exports it here
    scripts/author.mjs         `npm run diagrams`: reads a file, prints its summary, writes its pictures

```ts
/** layout/fit.ts */
export type Fit =
  | { kind: 'fits' }
  /** Reads down although its source says LR or RL. `needs` is absent when no attempt could be routed. */
  | { kind: 'turned'; needs?: number; savings: { id: string; saves: number }[] }
  /** Too many parts for any left-to-right attempt. */
  | { kind: 'crowded' }
  /** Wider than its column, in any direction. */
  | { kind: 'wide'; width: number }
/** publish/prepare.ts: PreparedView gains */ fit: Fit
/** author/sheet.ts */
export function renderSheet(roots: PreparedRoot[], options?: { layout?: 'wide' | 'compact'; theme?: 'light' | 'dark'; column?: number }): Result<Sheet>
export interface Sheet { html: string; pictures: { name: string; html: string; width: number; height: number }[] }
/** author/rename.ts */
/** `root` is the index of the run in the document, since two runs in one file can use the same paths. */
export interface PartName { root: number; view: string; id: string }
export function partAt(document: Document, offset: number): (PartName & { range: Span }) | undefined
export function renamePart(document: Document, part: PartName, next: string): Result<{ markdown: string; edits: { range: Span; text: string }[] }>
```

## Phases

### Phase 1: say what was drawn (MVP)

Tag: authoring-phase-1
Demo: `npm run diagrams -- apps/landing/src/diagrams/shop.md --width 960`
Test cases:
- layout: an LR chain one step too long reports turned, the width it needs and its widest parts; publishing at that width keeps it left to right.
- layout: an LR drawing that fits, a TB drawing, and a phone-only turn report nothing.
- layout: an LR root of 18 parts reports crowded; a drawing no plan can fit reports its width; an LR drawing whose attempts can't be routed reports turned with no width.
- publish: W_FOLD points at the view's declaration, carries its path, and leaves the report valid and a strict build passing.
- publish: a turned child whose parent failed to lay out adds no W_FOLD to the notice a reader sees.
- publish: an unmarked LR flowchart that turns gets no warning; the reader's article HTML is the same with and without one.
- author: a nested document reads as a tree with own-part totals, sizes and the warning with its line; the same facts come back as data; errors are listed where they are; a document with no diagram says so.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/layout/, src/core/prepare.ts, src/publish/, src/author/, scripts/author.mjs, package.json, tests/fit.test.mjs, tests/author.test.mjs, tests/candidate/ | contracts | | inline | merged | deliver/authoring | the phase's tests pass |

### Phase 2: see every view, and name a part once

Tag: authoring-phase-2
Demo: `npm run diagrams -- apps/landing/src/diagrams/shop.md --out /tmp/shop`, then open the pictures
Depends on: phase 1
Test cases:
- sheet: every view of every root appears once, in order, under its title and path, with its size and any warning; two runs with one root ID get different picture names; labels with markup are escaped; wide and phone.
- script: with a real browser, one PNG per view at the view's own size, beside the page.
- same: a part marked as the root's Stripe is outside, isn't counted inside its view, and publishes a figure the explorer mounts; the same source without the command counts it.
- same: in a root view, onto a missing part, a later view, a view that failed, a borrowed part, and a direct neighbor, each give their one error at the argument; a different label gives W_SAME; opening a view on a borrowed part is refused as for any outside part.
- same: two hosts agree, and Mermaid-visible graph text is unchanged.
- landing: opening a short view shortens the section and Back restores it, with the height eased; with reduced motion it changes at once.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/author/sheet.ts, src/author/describe.ts, src/author/index.ts, scripts/author.mjs, tests/sheet.test.mjs, tests/candidate/consumer.test.mjs | contracts, src/author/summary.ts, src/render/svg.ts | tests/sheet.test.mjs | opus | merged | authoring-2a | sheet tests pass |
| b | M | src/source/, src/markdown/, src/payload/views.ts, src/publish/prepare.ts, tests/same.test.mjs, Language.md | contracts, src/publish/prepare.ts | tests/same.test.mjs | opus | merged | authoring-2b | same tests pass |
| c | S | apps/landing/src/sections/scale/, apps/landing/src/demo/, apps/landing/src/styles/diagram.css, apps/landing/src/diagrams/Diagram.astro, apps/landing/e2e/scale.spec.ts | apps/landing/src/motion/tools.ts | | opus | merged | authoring-2c | scale tests pass |

Lane b is `review: lane`: it changes the published format.

#### Lane a brief

Build `src/author/sheet.ts` and give `npm run diagrams` an `--out <folder>` option that writes the page and one PNG per view.

- `renderSheet(roots, { layout, theme, column })` is pure: prepared roots in, `Result<Sheet>` out. The page is one self-contained HTML document with no script and no outside request. Under each root: every view in source order, its title, its path, its size, its part count and its fit in the words `describe` uses. Share that wording by exporting it from `describe.ts`; don't write it twice.
- Drawings come from `renderSvg`. Its `<title>` and `<desc>` IDs repeat, so several drawings inlined in one page need unique IDs; an `<img>` with a data URL also solves it. Choose one and say why.
- `pictures` has one entry per view: a file name from its path (`shop.orders.png`), a page holding only that drawing, and its width and height as drawn including the legend. Two runs with one root ID, and diagrams with no view declaration (path `diagram`), must get different names that stay the same between runs.
- `scripts/author.mjs --out <folder>`: writes `index.html` and the PNGs with the `playwright-core` already in devDependencies, launched as the tests launch it, then prints the folder. Close the browser on every path. `--phone` draws the phone layout.
- Entry points: `src/author/index.ts` exports it; `tests/candidate/consumer.test.mjs` pins the exports and has a type sample.
- Invalid input: an unknown layout or theme returns `E_INPUT` as `renderSvg` does; no roots gives a page that says there are no diagrams. Labels with `<`, `&` and quotes are escaped in the page.
- Mutations: number names by view instead of by collision; drop the escape on titles; use the wide size for a phone sheet.
- Out of scope: warnings on the page beyond the fit note, VS Code, any change to rendering.

#### Lane b brief

Add `%%@same <id> <path.to.part>`: the part `id` in this view is the part at that path in an earlier view of the same run.

- Syntax: metadata, so it comes before steps, once per node, after `%%@view`. The path is a view path plus a part ID, so at least two segments, each a valid ID. Add it to `commands`, the `orphan` pattern, the scanner's placement rules and Language.md. An ordinary Mermaid viewer ignores it, and the graph is unchanged.
- Meaning: the node becomes `outside`, so it's drawn dashed, isn't counted, and can't be opened. `ParsedView` nodes gain `same?: string` (the resolved path) with the range of the argument kept for diagnostics. Nothing in rendering changes, because it already draws `outside`.
- Resolve in `src/markdown/same.mjs`, called from `attach` in `views.mjs` before the interior count, so a view whose only local part is borrowed fails with the existing "Only outside neighbors" error. `views.mjs` stays about views.
- Errors, each at the argument's range with `related` at the original where there is one: in a root view or a standalone diagram, `E_REFERENCE` (there is no earlier view); a missing part, a later view or a view that failed, `E_REFERENCE` naming which; a target that is itself outside or borrowed, `E_REFERENCE` naming the path of the original; a direct neighbor of the opened part, `E_CONFLICT` (it is already that part). A named group as the target is `E_REFERENCE`. A label that differs from the original's gives warning `W_SAME`, like `W_BOUNDARY`. One mistake gives one error.
- A view with a bad `%%@same` fails like any other bad view: it is listed in `run.failed`, and its children say their parent is unavailable.
- Published index: a node may carry `same`. Version stays 1. Omit the key when there is none, so documents without the command publish the same bytes as today. `indexRule` accepts an outside node that isn't a neighbor only when `same` names a non-outside node of an earlier view in the index, and rejects `same` anywhere else. When an earlier view was dropped because it failed to lay out, `buildRoot` in `src/publish/prepare.ts` omits it from the index, so a later `same` can point at nothing; you own that case and may edit `buildRoot` for it. Decide it so the borrowing view still publishes.
- Entry points: `compileDocument`, `prepareDocument`, `remarkRelay`, the reader and its worker all go through `attach` and `buildRoot`. The explorer reads the index: check `src/explorer/` for every use of `outside` and list what you found. Compiling a view directly (`mode: 'direct'`, `compile`) has no run: there it reports the standalone error.
- Mutations: skip the neighbor check; count borrowed parts; accept a later view; drop `same` from the index.
- Out of scope: opening the original from a borrowed part, `%%@same` on groups.

#### Lane c brief

In the landing page's large system, make the section as tall as the open view and ease between heights.

- Today `reserveViews` holds the tallest view's room, and `ownHeights` on `Diagram.astro` marks the diagram that shouldn't be measured per map. Read how the two interact first.
- After: with `ownHeights`, the diagram takes the open view's own height. Opening or leaving a view eases the height with GSAP along with the explorer's own zoom, using the timing constants in `src/motion/tools.ts`, and leaves no inline height behind. A second navigation during the ease continues from the current height. With reduced motion the height changes at once. A width change never leaves a stale height. Other diagrams keep their reserved room.
- The page must not jump under the reader: the diagram's top edge stays where it is in the viewport when its height changes.
- Test in `e2e/scale.spec.ts`: a short view is shorter than the overview by a real amount, the space between the drawing and what follows it is the same in both, Back restores the height, and reduced motion settles at once. Assert before and after, never a moment inside the ease.
- Mutations: keep the reserved minimum height; leave the inline height in place after the ease, then change the width.
- Run `npm --prefix apps/landing run check` and `npx playwright test e2e/scale.spec.ts e2e/fit.spec.ts` from `apps/landing` after `npm run build:web` at the root and `npm ci` in `apps/landing`.

### Phase 3: rename a part everywhere, and current docs

Tag: authoring-phase-3
Demo: rename `payclient` in the shop with `renamePart` and diff the file; read AGENTS.md
Depends on: phase 2
Test cases:
- rename: a part with a view inside it, drawn as an outside neighbor two levels down and borrowed with same, changes in every one of those places and nowhere else, byte for byte.
- rename: from a boundary copy or a borrowed copy, the original and every copy change.
- rename: links, chains, kind, subtitle, rows, send, owner and state all follow; a step with the same spelling, titles, captions and labels don't.
- rename: a group with a view inside it.
- rename: CRLF, a fence inside a quote, one in a list with tabs.
- rename: onto an ID taken in any view it appears in, onto one that would turn a local part into a neighbor, a reserved word and a malformed ID are each refused.
- rename: a second run with the same root ID stays as it is.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/author/mentions.ts, src/author/rename.ts, src/author/index.ts, src/source/, tests/rename.test.mjs, tests/candidate/consumer.test.mjs | contracts, src/markdown/ | tests/rename.test.mjs | opus | merged | authoring-3a | rename tests pass |
| b | M | AGENTS.md, CLAUDE.md, .claude/, README.md, Architecture.md, Apps.md, Product.md, Plans/README.md, RFCs/README.md, docs/, scripts/styles.mjs, tests/guides.test.mjs | the whole repository | | inline | merged | deliver/authoring | every command and path the docs name exists |

Lane a is `review: lane`: it is public API.

#### Lane a brief

Build `partAt(document, offset)` and `renamePart(document, part, next)`.

- What a name means. A part is a node or a named group in one view. The same part shows up again as an outside neighbor in the view inside a part it's linked to, at any depth, and as a `%%@same` copy. Its family is every such copy reached from it, in either direction, that is spelled with the same ID. So renaming from any copy changes all of them, and a borrowed copy given a different ID keeps its own name and can be renamed alone.
- What changes. For each family member: its declaration, every mention in links, and every command argument that refers to it. Then each view path and each `%%@same` path that passes through the part. Nothing else: step IDs, titles, captions and labels stay, even when spelled the same. A root view's ID isn't a part.
- Record mentions in the scanner. `scanChain` keeps one `idRange` per node, so mentions after the first are lost. Command arguments already have `argumentRanges`. Keep the new data off the nodes, where it could reach the published output, and check that published bytes don't change.
- `src/author/mentions.ts` lists every mention of every part of a run with its Markdown range, as data. `partAt` and `renamePart` both read it. `partAt` answers for a cursor anywhere in a mention, including its end, for a segment of a view path or a `%%@same` path, and returns `undefined` for a root ID, a step ID, a label, a comment or prose.
- `block.locate` returns the range of the whole fence when it can't map a position. Editing there would destroy the fence, so check the text at every range is the old ID and refuse the rename otherwise.
- Verify after editing. Compile the edited Markdown with the same host and compare the whole run with the old one, with the new ID substituted: views, paths, parts, labels, `outside`, `inside`, `same`, links and steps. Every other block has to be byte-identical. A part with no label is drawn with its ID, so its label may follow the rename. Anything else that differs is a refusal.
- Errors, never partial text: an unknown part, `E_REFERENCE`; a malformed or reserved ID, the parser's own error; an ID taken in any view the family appears in, `E_CONFLICT` with `related` at the holder; a rename that would turn a local part into a neighbor or the reverse, `E_CONFLICT` naming the view; a run with an error in it, that error, since the parts inside a broken view can't be found. An error in another run doesn't block. The same ID again succeeds with no edits.
- `edits` are in source order and don't overlap, so VS Code can apply them as they are. `markdown` is the result of applying them.
- Entry points: `src/author/index.ts` exports both; `tests/candidate/consumer.test.mjs` pins the exports and has a type sample.
- Mutations: rename only the first mention in a chain; skip `%%@same` paths; skip view paths two levels down; drop the comparison after editing; follow a copy that has a different ID; match by text instead of by part.
- Out of scope: roots, steps, VS Code, renaming across files.

### Phase 4: the same tools in VS Code

Tag: authoring-phase-4
Demo: open shop.md in VS Code, press F2 on a part, run Relay: Show All Views
Depends on: phase 3
Test cases:
- vscode: rename from a mention returns edits for the unsaved buffer; prepare-rename refuses on prose; a refused rename shows the reason and changes nothing; an edit made while it runs cancels it.
- vscode: Show All Views draws the active document, follows its edits, and says so when there are no diagrams.
- vscode: `relay.columnWidth` moves the width the warnings are judged at.
- guides: every diagram in `docs/large-systems.md` compiles, and the commands and settings it names exist.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | apps/vscode/, docs/install.md, tests/vscode.test.mjs | contracts | | inline | merged | deliver/authoring | vscode tests pass |
| b | S | apps/landing/src/diagrams/, apps/landing/src/sections/scale/Scale.astro | contracts | | inline | merged | deliver/authoring | the shop borrows Stripe and its build fails on W_FOLD |

## Log

- Plan critique: ten findings, all accepted. The design changes were a rename that compares identities, `crowded` and `wide` outcomes beside `turned`, one picture per view, a run ID in `PartName`, warnings only for published views, and a column width named in every warning. Lanes 2b and 3a are marked `review: lane` for the published format and the public API.

- Scope change from Riley during phase 1: the command and the MCP server are follow-up work. Merge to main is approved once this plan is production ready.
- Phase 1 review: five findings, all fixed with a test that was seen failing. The width in `W_FOLD` is now confirmed by laying the view out again. A name is only blamed for width it can give back. Link labels are named when they take the room. Read hides both warnings. A publication carries the width it was made for. 414 random graphs and the example documents lay out exactly as before.
- Lane 3b started early, while the review ran: AGENTS.md, CLAUDE.md, .claude/ and the README are committed. `docs/large-systems.md` describes phase 2 to 4 features and is checked again in phase 4.
- Lane 2a merged. Accepted choices: drawings are images, so their repeated IDs can't clash; repeated picture names get `-2`; captions show the sizes `describe` prints, without the legend; `--phone` needs `--out`. `summarizeView` is shared so the page needs no placeholder report.
- Lane 2c merged. The brief was wrong that `motion/tools.ts` has timing constants, so the ease has its own half second, close to Relay's zoom. `ownHeights` is for diagrams without a story.
- Lane 2b merged after its review. When the original's view can't be drawn, the lane moved the borrowed part into the view that still showed it and laid the root out again. The reviewer found two untested ways that could lose the root. It was replaced: the part stays borrowed, and the index may name a view it doesn't hold. That removed the code three of the findings were about. Four repeated tests were dropped.
- Lanes 4a (all but rename) and 4b were built while 3a ran. The landing build refuses a drawing that turned only where the section asks for it (`mustFit`), because the compare and editor examples turn on purpose. Rename in VS Code runs in a worker, so the layout engine never loads on the editor's own thread.
- Phase 2 review: three findings, all fixed with tests that were seen failing. `renderSheet` returns `E_INPUT` for anything that isn't a list of roots. Pressing Back while a view eases open is tested. A view can't draw one part under two IDs, or borrow the part it opens.
- Lane 3a merged after its review: four findings, all fixed. A rename is refused when a fence in the middle of the run lost its view declaration, because the views after it are cut off and can still name the part. A missing part is an error instead of a throw. The host and mode a rename compiles with are tested. The reviewer's 60,000 generated renames found no wrong edit.
- Lane 4a: F2 and Show All Views pass in real VS Code 1.150 with an offline throwaway profile, and `npm run candidate:desktop` checks both from now on.
- Final review: eight findings, all fixed. Show All Views left broken diagrams out without a word and lost its file after a close and reopen. A column width outside the setting's limits broke the preview. The fix review found two faults in the tests and none in the product.
- Closing run: the library and landing gates, `candidate:check` (48 of 48) and `candidate:desktop` in both trust modes pass, and 264 layouts match the ones from before this plan. `candidate:check` has its own stand-in for VS Code in `tests/candidate/editor.mjs`, which has to learn every new API the extension calls.

## Follow-ups

- `docs/large-systems.md` isn't part of a candidate, because its link to the author guide would break there. `relay guide systems` in [agent-tools.md](agent-tools.md) ships it.
