# Plan: State, ER and class diagrams

Skill: deliver. Profile: deliver. On resume, re-read shared/lane-dag.md before anything else.
plan_graph: /Users/riley/.claude/plugins/cache/claude-essentials/ce/6.3.2/shared/scripts/plan_graph.py
Started: 23 December 2026. Timebox: none. Landing branch: deliver/mermaid-run-3, in /Users/riley/Projects/relay-diagrams-mermaid-run3.
Gate: `npm run verify` (50s). When the landing page is affected, also `npm run build:web && npm --prefix apps/landing run verify` (about 3 min). Filtered tests: `npm run build && node --test tests/<file>.test.mjs`. Typecheck: `npm run check`.
Runner: plain commands.
Worktree setup: `npm ci && npm run build`.
Suppressions: test.skip, test.only, test.todo, @ts-expect-error, @ts-nocheck
Manifests: apps/landing/package.json, apps/landing/package-lock.json, apps/vscode/package.json, apps/site/package.json, apps/site/package-lock.json

This is run 3 of six for [RFC 032](../../RFCs/032-mermaid.md), step 6. It turns [the structure plan](structure-diagrams.md) into lanes. That plan owns the decisions, and the product design is approved. This file owns the order, the contracts and the tests. [DESIGN.md](../../DESIGN.md) owns the look.

The base is run 2's final commit, fcfe075, or `main` once [run 2](mermaid-sequence-flowcharts.md) is merged there.

## Spec

An author pastes a `stateDiagram-v2`, an `erDiagram` or a `classDiagram` and gets a drawing someone who isn't an engineer can read, wide and on a phone. A state diagram with `%%@relay 1` and steps plays: the reader sees where the order is now. Each of the three can sit inside a part of any other type, and any type can sit inside theirs.

In scope:
- Every statement of Mermaid 13's state, ER and class syntax, drawn, listed in the text version, or named in a warning. The table under [What each statement becomes](#what-each-statement-becomes) settles each one.
- Stories for state diagrams. In ER and class diagrams a step is an error that says so.
- `accTitle` and `accDescr` in every type, flowcharts included.
- Colors, `click`, notes, `direction`, embedded diagrams in a state diagram, `%%@view`, `%%@same` and rename for all three.
- The text version, the author summary, Playground, Read, VS Code, the guides, the owning docs, and a live example of each type on the landing page.

Out of scope, with the run that has it:
- Gantt: run 4, [gantt.md](gantt.md). Pictures: [pictures.md](pictures.md).
- Stories in ER and class diagrams. History states, which Mermaid doesn't have.
- `%%@kind`, `%%@rows` and `%%@owner` in the three new types. Each is an error that says so.
- Moving any flowchart or sequence. The new layout code runs only for the new types.
- A second look at anything the mocks settle.

Assumptions:
- Temporary refusals between phases are fine, because nothing is published. Syntax a later phase draws is `E_UNSUPPORTED` at its keyword until then.
- Mermaid's model decides what exists: `state X` alone declares nothing, a state named in two composites belongs to the last, and an entity's fields can come from several blocks.
- ER and class figures never play, so they carry no scene and load no code. The checks on their geometry run when they are built.

Error model:
- As in run 2. Public functions return `Result`, and a diagnostic has a code, a sentence, a repair and the exact token.
- `E_SYNTAX` for what Mermaid refuses, `E_LIMIT` for a limit, `E_UNSUPPORTED` for valid Mermaid Relay doesn't draw, `E_CONFLICT` for a story that can't happen, `E_REFERENCE` for a name that isn't there.
- Mermaid's own warnings become one `W_IGNORED` per kind, at their range.
- Tampered published data is `E_PAYLOAD`, and the page keeps its still.

Rules that hold in every lane:
- Every flowchart and sequence publishes the same bytes. `tests/published.test.mjs` pins five. Each layout lane also compares the geometry of every diagram in `docs/`, `examples/` and `apps/landing/src/diagrams/` before and after. The one change allowed is the title and description of a flowchart with `accTitle`, which was refused before.
- Published data stays version 1 and strict. Every new field is left out when it isn't used.
- `@mermaid-js/*` is exactly 13.0.0 and imported only in `src/source/mermaid/`. The player, the explorer and the payload never import the compiler, ELK or a Markdown parser.
- No single-sided border, bar, bracket or divider, in a drawing, a page or a doc. The bar of a fork is allowed because it stops 18 to 22 px past its links.
- New modules are `.ts`, at most about 250 lines, with functions under 40. Tests go through public entries and compare with literal values.
- The scaffold owns `src/contract.ts`, manifests, lockfiles, stubs and registration. A lane that needs one of those changed stops and asks.
- The words Relay adds live in `src/state-words.ts` and `src/table-words.ts`. Layout measures them, render draws them, and the text version says them, all from there.
- `tests/diagram-types.mjs` gets an entry when a type can sit inside another. No test code changes for it, except the one field named in lane 2d.

### Dependencies

Phase 1's scaffold adds `@mermaid-js/diagram-state`, phase 4's `@mermaid-js/diagram-er`, and phase 5's `@mermaid-js/diagram-class`, each at exactly `13.0.0`, to `package.json` and `package-lock.json`, and to `apps/site/package.json` and its lockfile, which list every parser by hand. Their peers, `@mermaid-js/core` and `@mermaid-js/shared` 13.0.0, are there. All are MIT. Nothing else is needed.

Together the three add at most 53 KB gzip to anything that reads Mermaid (state 28, ER 24, class 29, with shared code counted once).

### Mermaid's own cases

From the tag `mermaid@13.0.0`, `packages/conformance/corpus/` and `packages/docs/syntax/`, copied into `tests/mermaid/` as run 1 and 2 did. The license is there already.

| Files | Valid | Mermaid refuses | Examples in the docs |
| --- | --- | --- | --- |
| `state-cases.json`, `state-v12-specs.json`, `state-docs.md` | 141 | 15 | 19 |
| `er-cases.json`, `er-v12-specs.json`, `er-docs.md` | 577 | 45 | 23 |
| `class-cases.json`, `class-v12-specs.json`, `class-docs.md` | 401 | 69 | 36 |

Each type has one table test like `tests/sequence-cases.test.mjs`. A valid case gives the parts, links, groups and rows of Mermaid's model. A refused one gives `E_SYNTAX` at Mermaid's range. The exceptions are a literal list with the reason beside each. Counting the docs too, these are the ones found so far:

| Type | Valid in Mermaid, not drawn by Relay |
| --- | --- |
| State | 15 with no state at all, 1 with an empty composite state |
| ER | 8 with no entity, 1 empty subgraph, 1 name over 80 characters, 1 link text with a tag, 2 with a `;` in a color |
| Class | 120 with no class (most hold only a note), 1 empty namespace, 1 tag in a label, 1 unclosed backtick, 1 `;` in a color |

No valid case has more than 30 parts, more than 40 rows in a part, or groups deeper than four.

### What each statement becomes

State diagrams:

| Mermaid | Relay |
| --- | --- |
| `stateDiagram`, `stateDiagram-v2` | The same drawing for both |
| `a`, `a --> b`, `a --> b : text` | States and links |
| `state "Name" as a` | The name. The first one wins |
| `a : text` | The name, when it's the state's only description and there is no `state "Name" as a`. Otherwise descriptions are the subtitle, joined with a space. On a composite state it's the heading, as in Mermaid |
| `state X` alone | Mermaid declares nothing here. `W_IGNORED` at the name |
| `[*]` | A start mark where a link leaves it, an end mark where one arrives. One of each per level and region |
| `<<choice>>`, `<<fork>>`, `<<join>>`, and `[[…]]` | Marks |
| `state A { … }`, nested | A group. Empty is `E_UNSUPPORTED` at the name |
| `--` | Regions. One with nothing in it is dropped, with Mermaid's warning |
| `note left of`, `right of`, one line or many | An attached note |
| `note "text" as N` | Mermaid doesn't draw it. `W_IGNORED` |
| `direction` | At the top or in a composite state, as in flowcharts |
| `classDef`, `class`, `style`, `:::` | Colors, from top-level statements only. Mermaid ignores them inside a composite state, so Relay warns there |
| `click a "address"`, `href` | A link, as in flowcharts. On a composite state, a mark or a missing state it's `E_REFERENCE` |
| `mermaid a["Title"] { … }` | An embedded diagram, as in flowcharts |
| `scale`, `hide empty description` | `W_IGNORED` for `scale`. Nothing for the other, because it asks for what Relay does |
| `#` | Starts a comment only at the start of a line or after a whole statement. In text after a colon it's an ordinary character, unlike in a sequence. `;` ends that text |

ER diagrams:

| Mermaid | Relay |
| --- | --- |
| `A`, `A["Name"]`, `"A name"` | A table. The first alias wins |
| `A ||--o{ B : places`, and the forms in words | A link with crow's feet, words at both ends and the text in the middle. An empty `""` draws no middle text |
| `--`, `to` and `..`, `.-`, `-.`, `optionally to` | Solid and dashed |
| `u--` (a parent in Mermaid's model-driven notation) | No mark and no words at that end, with `W_IGNORED`. Mermaid documents no meaning a reader could be told |
| `type name PK,FK,UK "comment"` | A row. The comment is in the text version |
| `subgraph` | A group. The same ID twice is `E_UNSUPPORTED` at the second, as in flowcharts |
| A link that ends on a subgraph | Ends on the group's outline |
| `direction`, `classDef`, `class`, `style`, `:::` | As in flowcharts |

Class diagrams:

| Mermaid | Relay |
| --- | --- |
| `classDiagram`, `classDiagram-v2` | The same drawing for both |
| `class A`, `class A["Name"]`, `A : member`, `class A { … }` | A class and its rows |
| `A~T~` | The name as `A<T>`. Nested ones too |
| `+int x`, `x: int`, `+go(a, b) int`, `$`, `*` | Rows. The parser keeps a field as one string, so Relay splits it: `name: type` at the colon, `type name` at the last space outside `<>`, and one word is only a name |
| `<<interface>>` | The subtitle. Several are joined with a comma |
| The eight relations | The table in DESIGN.md |
| A mark at both ends | Both marks, no words from Relay, and both marks in the legend |
| `"1"`, `"0..*"` | The words of the ER types. `n`, `many`, `2..5` and anything else stay as written |
| `bar ()-- foo` | A small part called `bar` with a plain link. Each one is its own part, as in Mermaid's model |
| `namespace A.B { … }` | Groups, one for each name between dots. Empty is `E_UNSUPPORTED` |
| `note "text"`, `note for A "text"` | A part without a link, and an attached note |
| `link`, `click … href` | A link, as in flowcharts |
| `callback`, `click … call` | `W_IGNORED`, once |
| `classDef`, `cssClass`, `style`, `:::`, `direction` | As in flowcharts |

`accTitle` and `accDescr` (one line or in braces) set the figure's label and description in all five types, up to 80 and 300 characters. Empty ones count as left out. An unknown directive or a scale keeps the drawing.

What `%%@` does in each type:

| Command | State | ER, class |
| --- | --- | --- |
| `%%@relay`, `%%@view`, `%%@summary`, `%%@subtitle`, `%%@same`, `%%@legend` | Yes | Yes |
| `%%@step`, `%%@send`, `%%@then`, `%%@poster` | Yes | `E_UNSUPPORTED`: "Nothing happens in this diagram, so it has no steps." Repair: "Put the step in a flowchart, a sequence or a state diagram." |
| `%%@state` | `E_UNSUPPORTED`, repair: "Move it with %%@send idle -> paid." | As for a step |
| `%%@kind`, `%%@rows`, `%%@owner`, `%%@take` | `E_UNSUPPORTED` | `E_UNSUPPORTED` |

Commands go after the diagram, as in a flowchart.

## Contracts (scaffold commit)

All the types below land in `src/contract.ts` in the scaffold of phase 1, except where a comment names a later phase. They are listed together so no lane shapes something the next one won't fit.

    src/
      contract.ts                        shared types
      parts.ts                           counts per type; whether two types share parts (phase 2)
      state-words.ts                     "Now", "1 of 2 here", names of marks, legend words
      table-words.ts                     words at link ends, relations, keys, visibility (phase 4)
      source/
        mermaid/parse.ts                 the only caller of a Mermaid parser; gains parseState, then parseEr, parseClass
        mermaid/reading.ts               what the three readers share: names, counts, ranges, direction
        mermaid/state.ts                 walks a state tree into a graph; an allow-list
        mermaid/state-marks.ts           `[*]`, choice, fork and join, and their IDs
        mermaid/state-notes.ts           notes (phase 2)
        mermaid/simple-styles.ts         classDef, class, style, ::: for the three types (phase 2)
        mermaid/accessible.ts            accTitle and accDescr for every type (phase 2)
        mermaid/er.ts                    tables, relations, subgraphs (phase 4)
        mermaid/class.ts                 classes, relations, namespaces (phase 5)
        mermaid/class-members.ts         a member's text into a row (phase 5)
        state-commands.ts                resolves %%@send against a state graph (phase 3)
        still-commands.ts                refuses story commands for ER and class (phase 4)
      story/states.ts                    where things are at an instant; the marks a send runs through (phase 3)
      story/state-account.ts             the transcript and focus of a state story (phase 3)
      layout/structure.ts                picks and runs the plans for the three types
      layout/marks.ts                    sizes of marks, and a bar's length after routing
      layout/strip.ts                    the phone column with link text beside it
      layout/strip-rows.ts               what stands in the column, and how high it gets
      layout/strip-lanes.ts              the links beside the column, and the outlines around them
      layout/attached.ts                 a part and its notes as one box, and apart again (phase 2)
      layout/rows.ts                     measures sections of rows (phase 4)
      layout/three-columns.ts            shares tables out over three columns (phase 4)
      layout/end-words.ts                places words at link ends (phase 4)
      render/state.ts                    draws a state diagram
      render/state-marks.ts              dots, diamonds, bars
      render/state-legend.ts             its legend
      render/tables.ts                   draws ER and class diagrams (phase 4)
      render/rows.ts                     rows, key marks, the plate of methods (phase 4)
      render/relation-ends.ts            crow's feet, triangles, diamonds (phase 4)
      render/tables-legend.ts            their legend (phase 4)
      render/structure-text.ts           the text version of the three types
      payload/state-scene.ts             checks a state scene
      payload/tables-scene.ts            checks an ER or class scene (phase 4)
      player/state.ts                    what a page loads to play states (phase 3)

```ts
export type DiagramType = 'flowchart' | 'sequence' | 'state' | 'er' | 'class'

export type Mark = 'start' | 'end' | 'choice' | 'fork' | 'join'

export type End =                                            // phase 4 adds the last seven
  | 'none' | 'arrow' | 'open' | 'circle' | 'cross' | 'half-top' | 'half-bottom'
  | 'one' | 'maybe' | 'any' | 'some'                         // crow's feet
  | 'triangle' | 'diamond' | 'hollow-diamond'

export interface Part {
  /** State diagrams. A small fixed drawing. `label` is its name for screen readers and is never drawn. */
  mark?: Mark
  /** Phase 2. On a note, the part or group it belongs to. No link says so. */
  attached?: string
  /** Phase 4. What a table or a class lists under its name. */
  sections?: Section[]
}
export interface Section {
  kind: 'fields' | 'methods'
  rows: Row[]
}
export interface Row {
  name: string
  type?: string
  keys?: ('primary' | 'foreign' | 'unique')[]
  visibility?: 'public' | 'private' | 'protected' | 'package'
  static?: true
  abstract?: true
  /** Only in the text version. */
  comment?: string
}
export interface Group {
  /** Phase 2. One of several regions. Its `label` is "Together, 1 of 2". */
  region?: { index: number; count: number }
}
export interface Edge {
  /** Phase 4. Already in plain words: "any number". */
  endWords?: { from?: string; to?: string }
  /** Phase 5. Relay wrote the label, so the legend doesn't name the mark. Left out when the author did. */
  relation?: true
}
export interface View {
  /** The author gave no direction. Layout reads it, nothing is published. */
  anyDirection?: true
}

export interface Box {
  /** Phase 4. One per drawn row, in order. `more` is how many are left out. */
  sections?: { plate?: { y: number; h: number }; rows: PlacedRow[]; more?: { y: number; count: number } }[]
}
/** Baselines from the top of the part. `typeY` differs from `y` when the type took a row of its own. */
export interface PlacedRow { y: number; lines: string[]; typeY?: number; type?: string[] }
export interface Route {
  /** Phase 4. The point is the side of the words nearest the link, on their first baseline. */
  ends?: { from?: EndText; to?: EndText }
  /** Phase 4. The first-named table is below or to the right, so the text gets an arrow. */
  reads?: 'up' | 'left'
}

/** Phase 3. Worked out from the sends, never published. */
export interface Whereabouts {
  /** States, marks and composite states where something is, in source order. */
  now: string[]
  /** Joins that have been reached. */
  joins: { id: string; here: number; of: number }[]
  /** Links taken so far in this step, for their color. */
  taken: string[]
}
export interface EndText extends Point { lines: string[]; anchor: 'start' | 'end' }
```

How the types behave:

- `nodes`, `edges` and `groups` are the shared part, as for every type. A state, a mark, a note, a table, a class and a lollipop are `nodes`. A composite state, a region, an ER subgraph and a namespace are `groups`. None of the three needs a field of its own on `View`: `type` is enough.
- A mark's ID can't be one an author can write, because a state may be called `start` or even `root_start`. Relay uses names with spaces: `start of diagram`, `end of Shipping`, `start of Active 1`. A region's ID is `Active region 1`. `ref` in a command turns `start`, `Shipping.start` and `Active.1.start` into them, unless a state has that name.
- Take marks from `[*]` in the tree. Mermaid gives a top-level start the model ID `root_start` and merges it with a state of that name, and then the mark is gone.
- Two links between the same states are `a>b` and `a>b#2`, from `linkId`.
- `insideText` says "5 states", "4 tables" and "6 classes", and "1 state", "1 table", "1 class". Marks, notes and lollipops aren't counted. Neither are composite states, because they are groups.
- `Facts` stay idle and `writes` stay empty in a state story. Where something is follows from the sends, so publishing it too would only give a page two answers that can differ. `story/states.ts` works it out for the drawing, the transcript and the check.
- ER and class stills have no `data-type`, as sequences without a story don't, so `loadPlayers` loads nothing for them. The index does name the type of each view.
- `rows` on `Part` and `Box` stays the status board's. `sections` is the new field, which the source plan calls `lines`: `Box.lines` already means the broken name.

Signatures the scaffolds stub:

```ts
// source/mermaid/state.ts, er.ts, class.ts. What readFlowchart returns, with `accessible` and `warnings`.
export function readState(source: string, options: { story: boolean }): Graph
export function readEr(source: string): Graph
export function readClass(source: string): Graph
// source/mermaid/accessible.ts
export function addAccessible(graph: Pick<View, 'accessible'>, statement: AccStatement, source: string, locate: Locate): void
// layout/structure.ts
export async function layoutStructure(view: View, width: number): Promise<Arrangement>
// render/state.ts and render/tables.ts
export const states: Draw
export const tables: Draw
// payload/state-scene.ts and payload/tables-scene.ts
export const stateScene: SceneType
export const erScene: SceneType
export const classScene: SceneType
// story/states.ts. One phase is `arrive(view, depart(view, place, sends), sends)`, and `follow` after it.
export function whereabouts(view: View, frame: Pick<Frame, 'step' | 't'>): Whereabouts
export function begin(view: View, from: string): Place
export function canLeave(view: View, place: Place, from: string): boolean
export function depart(view: View, place: Place, sends: Send[]): Place
export function arrive(view: View, place: Place, sends: Send[]): Place
export function follow(view: View, place: Place, most: number): { phases: Transfer[][]; place: Place }
// story/state-names.ts. "Now: On its way and Invoice due", and empty between two states.
export function nowWords(view: View, at: Whereabouts): string
export function stateNames(view: View): Map<string, string>
// state-words.ts. "1 of 2 here", and where its dot and words start beside a bar.
export const arrivedText, arrivedAt
// parts.ts
export function shareParts(outer: DiagramType, inner: DiagramType): boolean
// player/playable.ts, phase 3. Both get the frame, because idle facts don't say where something is.
summary?: (view: Diagram, facts: Facts, frame: Frame) => string
// payload/scene.ts, phase 3, on SceneType. What each step of the transcript says, and what else a story must obey.
account?: (view: View) => Pick<Diagram, 'focus' | 'transcript'>
checkStory?: (view: Diagram) => void
```

Registration, all in a scaffold: `diagramType` in `preamble.ts`, `scan` in `scanner.mjs`, `place` in `layout/place.ts`, `types` in `render/svg.ts`, the scenes in `payload/index.ts`, `mostInside`, `opened`, `entry` and `contentsOf` in `payload/views.ts`, `loaders` in `player/playable.ts`, `register` calls in `reader/session.ts`, and `scripts/bundles.mjs`. The bundle script finds the first entry by excluding `player/sequence.js` by name. It has to exclude `player/state.js` too, measure it, and refuse `dist/(render|payload)/(state|tables|rows|relation|structure)` and `dist/story/states` in the player, the explorer and the bootstrap.

`story/account.ts` and `payload/story.ts` are in the bootstrap, so neither may import `story/states.ts`. The state's transcript is built by `story/state-account.ts`. `core/prepare.ts` picks it by type, and a page gets it through `stateScene.account`, in the file that loads by type. `checkStory` compares the transcript with the scene's own `account`, or the usual one.

### Limits

| | State, still | State, with a story | ER | Class |
| --- | --- | --- | --- | --- |
| States, tables or classes | 30 | 24 | 30 | 30 |
| Marks and notes, on top of those | 20 | 16 | none | 20 notes and lollipops |
| Links | 60 | 40 | 60 | 60 |
| Groups, regions included | 16 | 6 | 16 | 16 |
| Levels | 4 | 4 | 4 | 4 |
| Rows in a part | none | none | 40, 10 drawn | 40, 10 drawn |

A name and a link's text can have 80 characters, a row's name and type 80 each, a comment 200, words at an end 40, a note 200. A state's subtitle can have 80 and wraps. The 40 of the other types stays, so this limit is read by type. Steps, captions and sends follow the flowchart. An author can write four phases in a step, and Relay can add up to eight more for starts and splits, so the published cap for a state is 12 phases. A phase can hold 12 sends in a state diagram, because a fork sends to all its targets at once, and a checkpoint 40 entries (24 states and 16 marks and notes). Both are 6 and 24 for the other types, and move from `phaseLimits` and `table()` into the limits of each type. A step whose added sends pass a limit is `E_LIMIT` at the author's `%%@send`, found when the story is built, never when it is published.

The caps in `payload/limits.ts` are per type, so a tampered flowchart can't use another type's limits.

`W_CROWDED` starts at 25 states and at 16 tables or classes. Sixteen tables are about 1,900 px high in three columns.

### Budgets

| What | At bf740e6 | Limit |
| --- | --- | --- |
| Bootstrap, gzip | 34,516 bytes | Under 35,500. The existing 35 KiB (35,840) isn't raised |
| Player, explorer | 28,188 and 33,821 | Same limit |
| What a state story loads | new | 9 KiB. The sequence's file is 10,996 bytes and stays under 12 KiB |
| Validator | 174,385 | 250 KiB (256,000). About 228,000 with the three parsers, before Relay's own code |
| Layout of the largest still state diagram, both widths | new | 3 s CPU |
| Layout of 30 tables and 60 links, both widths | new | 1 s CPU |

The bootstrap has 1.3 KB left, so only the index's three new types, the loader and `insideText` go there. A lane that adds more moves it to a file loaded by type.

### What ELK can and can't do

Tried with elkjs 0.12.2 outside the repository, on graphs with the sizes from the mocks. Times are CPU.

| Graph | Arrangement | Size | Time |
| --- | --- | --- | --- |
| The state mock's order, 10 parts and marks | Across | 1417 x 181 | 26 ms |
| | Across, wrapped | 1076 x 360 | 8 to 22 ms |
| | Down | 306 x 844 | 20 ms |
| The regions mock, 14 parts and marks | Across | 1144 x 340 | 29 ms |
| | Across, wrapped at an aspect ratio of 1.2 | 1004 x 441 | 20 ms |
| 30 states, 60 labeled links | Down, 4 in a rank | 1719 x 2744 | 1.1 s |
| The ER mock's shop, 6 tables | Across | 1702 x 370 | 9 ms |
| | Down | 576 x 1020 | 10 ms |
| | Three columns, middle text under the line | 1064 x 593 | 20 ms |
| 10 tables, 12 links | Across | 3174 x 609 | 14 ms |
| | Three columns | 1063 to 1071 x 1170 to 1220 | 20 ms |
| 15 tables, 20 links | Three columns | 1107 to 1143 x 1786 to 1909 | 30 ms |
| 30 tables, 60 links, 40 graphs | Three columns | 1623 to 2252 wide, none refused | 38 ms each |
| | Down, 2 in a rank | 1976 x 6388 | 3.3 s |
| One table with 29 others | Three columns | 961 x 4868 | 18 ms |

What follows from it:

- `elk.layered.wrapping.strategy: MULTI_EDGE` folds a chain that is too long into a second row, also when it has groups. With the order it gives almost the locked mock (1088 x 370). It only cuts where one or a few links pass, so it did nothing for random graphs of 12 states and more.
- Across, a rank of tables costs about 430 px, so more than three never fit. A link in an ER diagram has no direction the drawing must follow, because the words say how to read it. So Relay first gives each table one of three columns, with related tables in different ones, and then turns every link to run left to right for the engine.
- ELK takes text at the ends of a link (`HEAD` and `TAIL`) and keeps it off tables and other text. But it puts head, middle and tail in three ranks of their own, which makes a gap 60 to 100 px wider than the mock's 185. Relay asks for one label as wide as the end words together, and places the words itself.
- `COFFMAN_GRAHAM` with `NETWORK_SIMPLEX` placement throws "NEdge must have a source and target" for some graphs with ports on groups. `solveTree` already avoids that pair for groups in groups. Any throw goes to the next plan.
- The bound on a rank is what makes the engine slow: 60 links and two in a rank took 3.3 s, four in a rank 1 s.
- ELK can't lay out a phone. At 328 px a state diagram has to be one column.

The phone column that flowcharts have (`column.ts`) refuses state diagrams. It draws text beside its lanes on both sides, and an ordinary order of 8 states with text on its links has no room for that, whether 120 or 60 px wide. Laying the text beside each lane needs 450 to 570 px for 6 to 10 states. So the three types get a strip: the parts in one column, the text of each lane link beside the part it leaves, and all lanes to the right of the text. On random state diagrams it needs this much, with the text wrapped at 72 px:

| States and links | Middle one of 60 graphs | 9 of 10 are under |
| --- | --- | --- |
| 6 and 8 | 310 px | 347 px |
| 10 and 14 | 339 px | 355 px |
| 18 and 24 | 347 px | 363 px |
| 30 and 60 | 387 px | 403 px |

These graphs have text on every link and more links back than people write. What doesn't fit 328 scrolls sideways, by 20 to 75 px in this table. The strip is arithmetic so far, not drawn.

## Phases

Every phase depends on the one before, so ownership only has to be disjoint inside a phase.

### Phase 1: A still state diagram, wide and on a phone

Scaffold: ae1dda1
Tag: mermaid-run-3-phase-1
Demo: put the order from [the state mock](https://github.com/steamfield/relay/blob/research-archive/mocks/032/state.html) in a fence with `direction LR`, without steps. `npm run diagrams -- demo.md --out out --phone` draws it both ways, with its dots, its choice and Shipping as a group. The same file opens in Read.

The scaffold adds the parser, the types, the words in `state-words.ts`, the stubs and the registration for `state`, and copies Mermaid's state cases. It writes `tests/state-fixtures.mjs`: one literal `View` with its literal wide and phone `Geometry`, checked by hand against the mock. Where a brief and the fixture differ, the fixture wins, except that its two drawings are an example. Lane b doesn't have to reproduce their numbers. Lanes c and d test on it, and lane b on views written as literals, so none waits for another. Tests and code of a lane go to separate agents, tests first. `tests/state.test.mjs` goes from Markdown to a figure, fails in the scaffold and passes when all four land. The scaffold also changes `tests/markdown.test.mjs` and `tests/mermaid.test.mjs`, which use a state diagram as a type Relay refuses, and updates Architecture.md. Phase 5's scaffold does the same for `classDiagram` in the second.

Test cases:
- Every valid case of Mermaid's gives its states, links and composite states, and every refused one its range. The exceptions are listed.
- `state "Name" as a` names a state, and `a : text` is then its subtitle. Alone, `a : text` is the name. With two of them and no name, `a` is the name and both are the subtitle.
- A start, an end, a choice, a fork and a join are drawn at their size, and their names are heard and not seen.
- A state called `start`, and one called `root_start`, stand beside the real start.
- `[*]` in a composite state is a mark in that group.
- A state named in two composite states is in the last.
- Links to and from a composite state end on its outline.
- The order with `direction LR` stays across at 1088 px and folds into a second row.
- Without a `direction` the order goes across when that fits, and down when it doesn't, without `W_FOLD`.
- With `direction LR` and no room, it turns and `W_FOLD` says so.
- At 328 px the order, a machine of 10 states with links back, and a choice with three ways out: nothing overlaps, no text is under 12 px.
- A link's text on a phone is beside the state it leaves, or on the link itself when it goes to the next state.
- A bar stands across the flow when the drawing goes across, and lies when it goes down, also when wide and phone differ. It reaches 18 to 22 px past its links.
- The legend explains only the marks in use, and wraps at 328 px.
- 31 states, 61 links, five levels and an empty composite state give an error at the first token over when marked, and a warning when not.
- Fifty seeded random machines of up to 30 states and 60 links are drawn at both widths, inside the time limit.
- The text version says each link as a sentence and lists a composite state's own states under it.
- A scene with a mark that has a subtitle, or a link that misses its mark, is refused.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/source/mermaid/state.ts, src/source/mermaid/state-marks.ts, src/source/mermaid/reading.ts, src/source/mermaid/parse.ts, src/source/mermaid/preamble.ts, src/source/scanner.mjs, src/source/selection.mjs, src/source/graph.mjs, src/source/parse.ts, src/source/commands.mjs, Language.md, tests/state-source-regressions.test.mjs | contracts, src/source/mermaid/flowchart.ts, src/source/mermaid/labels.ts | tests/state-source.test.mjs, tests/state-cases.test.mjs, tests/source.test.mjs, tests/mermaid.test.mjs | codex | merged | deliver/mermaid-run-3-1a | source tests pass |
| b | M | src/layout/structure.ts, src/layout/marks.ts, src/layout/strip.ts, src/layout/place.ts, src/layout/input.ts, src/layout/measure.mjs, src/layout/engine.mjs, src/layout/project.mjs, src/layout/clearance.ts, src/layout/tree.ts, src/core/prepare.ts, tests/state-layout-regressions.test.mjs | contracts, src/layout/column.ts | tests/state-layout.test.mjs, tests/layout.test.mjs, tests/fit.test.mjs | opus | merged | deliver/mermaid-run-3-1b | layout tests pass, other drawings unchanged |
| c | M | src/render/state.ts, src/render/state-marks.ts, src/render/state-legend.ts, src/render/structure-text.ts, src/render/description.ts, src/render/drawing.ts, src/render/figure.ts, DESIGN.md, tests/state-render-regressions.test.mjs | contracts, src/render/parts.ts, src/render/routes.ts | tests/state-render.test.mjs, tests/render.test.mjs | opus | merged | deliver/mermaid-run-3-1c | render tests pass, compared with the mock |
| d | S | src/payload/, tests/state-payload-regressions.test.mjs | contracts, src/outline.ts | tests/state-payload.test.mjs, tests/payload.test.mjs, tests/published.test.mjs | codex | merged | deliver/mermaid-run-3-1d | payload tests pass |

#### Lane 1a brief

- Goal: `stateDiagram-v2` source becomes a `ParsedView`.
- Interface: `readState(source, { story })`, and `parseState` beside `parseGraph` in `parse.ts`. `diagramType` returns `'state'` for `stateDiagram` and `stateDiagram-v2`.
- Behavior:
  - `parseState` comes from `@mermaid-js/diagram-state/language` and returns `{ ast, model, diagnostics, symbols }`. Take membership, kinds and directions from `model`, order and ranges from `ast`.
  - Name and subtitle can't come from the model, which puts `state "Name" as a` and `a : text` in one list, `descriptions`. Read which statement each came from in the tree. A composite state has one description at most, and it's the heading.
  - Each `[*]` is read from the tree with the composite state and region it is in. The left side of a link is a start, the right side an end. IDs come from `state-marks.ts`.
  - Text goes through `labels.ts`. Mermaid 13 keeps a `#` in text after a colon, so `Order #42` is read whole and nothing warns. `;` ends a description or a link's text.
  - `<br>` is a line break in a name, a subtitle and a link's text. `id@{ view: collapsed }` belongs to embedded diagrams, so it comes with them in phase 2.
  - An author can write an ID with spaces, such as `state "x" as start of diagram`. When it's also the ID of a mark in this diagram, it's `E_UNSUPPORTED` at the name, with the repair to call it something else.
  - A state that was named before its `<<choice>>`, `<<fork>>` or `<<join>>` stays an ordinary state in Mermaid. Relay draws that and gives `W_IGNORED` at the `<<…>>`, with the repair to move the line above the first link that names it.
  - Take kinds from the tree where the model merges a `[*]` with a state called `root_start`.
  - `anyDirection` is set when no top-level `direction` is written. The model gives `TB` either way, so look for the statement.
  - `reading.ts` gets what ER and class will need too: checking an ID, counting against a limit at the first token over, collecting `mentions`, and turning Mermaid's warnings into notices.
  - `%%@step`, `%%@send`, `%%@then` and `%%@poster` are `E_UNSUPPORTED` until phase 3: "Relay can't play a state diagram yet."
  - `project()` marks a chain of solid links as `heavy`. It skips a sequence today. It must skip every type but a flowchart.
  - Regions, notes, colors, `click` and embedded diagrams are refused at their keyword until phase 2.
  - `accTitle` and `accDescr` are read here, with the limits a sequence has.
- Entry points: `scan`, `select`, `childDeclaration`, `parse`, `toView` (it copies a fixed list of fields), `project`, `refuseOtherDiagram` (it names this type as one Relay doesn't draw), `commandsAfterGraph`, `inside()` in `selection.mjs` (its repair names the two old types).
- Invalid inputs: only a header; `state A {` with no end; `[*] --> [*]`; a link from a state to the composite state it's in; an ID with dots, quotes or an emoji; `STATEDIAGRAM`; CRLF.
- Mutations: a state called `root_start` that swallows the start; a subtitle used as the name of a state that has one; a composite state's heading drawn as a part.
- Out of scope: regions, notes, colors, embeds, stories.
- Done when: the listed tests pass, `npm run check` is clean, and Language.md has the state syntax of this phase.

#### Lane 1b brief

- Goal: the geometry of a state diagram at both widths.
- Interface: `layoutStructure(view, width)`. `place()` calls it when the type is `state`, and later `er` and `class`, in place of `layout()`. The path of a flowchart doesn't change.
- Behavior, wide:
  - A state is 52 high, 84 wide or more, with its name 16 from the left. With a subtitle it's 18 higher for each line. In a story the name also needs 60 px for "Now". A still keeps no room.
  - Sizes: start 14 across, end 18, choice 30 by 30, a bar 6 thick. Links meet a mark at its middle, except a bar, where they are 22 apart. A bar's length is set after routing: from its first link to its last, and 20 past each.
  - Plans in order: with `anyDirection`, across, across wrapped, down, down with four in a rank. With `direction LR` or `RL` the same, and going down sets the fold that `fitOf` reports. With `TB` or `BT`, down first and never across. The first that fits the width wins. If none does, take the narrowest.
  - The gap between ranks is 52 px, or the text's width plus 44 across. The gap to or from a mark without text is 27.
  - Wrapping is `elk.layered.wrapping.strategy: MULTI_EDGE` with `elk.aspectRatio` 2.5, then 1.2. `project()` has to accept the longer routes it makes.
  - Groups use `tree.ts` as flowcharts do, with 24 px between levels and 40 above.
- Behavior, phone (`strip.ts`):
  - Parts stand in one column, 8 px from the left outline, and are 124 to 150 wide. Marks are centered on the column. Ranks come from `ranks.ts`, and groups stay together, as in `inOrder`.
  - A link to the next part runs down the middle of the column. Its text is centered on it with a halo in paper, as in the mock, so the gap is 58 plus 15 for each further line.
  - Every other link leaves the right side of its part. Its text starts 10 px from the part, above that first horizontal stretch, wrapped at 96 px and then 72. All lanes run to the right of the widest text, 8 px apart, the shortest link nearest. A part grows until its links and their text fit at its side.
  - A choice with two ways out where one goes to a state with no other link in, and that state fits in 128 px, puts that state beside it, as the mock does with Refunded. Otherwise the column.
  - A group's outline goes around the lanes and text of its own links. A link that crosses it passes at a right angle.
  - What doesn't fit 328 gets as wide as it needs. `phoneLayout` asks for one width. At 288 it would give up the state beside a choice.
- Changes to shared layout code, each behind an option only `structure.ts` passes, so a flowchart runs the same path:
  - `options()` in `engine.mjs` builds a fixed set and drops anything else. It gets `wrap`, an aspect ratio.
  - `project()` in `project.mjs` accepts the routes wrapping makes. `orient` is private, so export it if `structure.ts` needs it.
  - `verify` in `clearance.ts` refuses text on any link, its own included. The strip's text centered on its own link is allowed, and still clears every other link and part.
  - `validateSequence` in `input.ts` refuses every `type` but a sequence. A state passes without a `sequence`, and a state with one is refused.
- Entry points: `place`, `validateGraph` (caps, kinds and ends by type), `prepareFitted`, `phoneLayout`, `onePhoneWidth`, `fitOf`, `finish`, `orient`, `messages`.
- Invalid inputs: one state; a start alone with one state; 30 states in one chain; a mark with 12 links; two links between the same states in both directions; a link from a state to itself; a name of 80 characters without a space.
- Mutations: a bar's length taken before routing; the flowchart's minimum of 84 by 48 used for a dot; `layoutStructure` called for a flowchart; the text of a lane link beside another state.
- Decisions already made: whole pixels, and only `advances.json` measures text. The flowchart's `column.ts` isn't changed.
- Out of scope: regions, notes, a story's extra words.
- Done when: the listed tests pass, and every flowchart in the docs, examples and landing page keeps its geometry.

#### Lane 1c brief

- Goal: the geometry becomes the drawing in the mock, with its text version.
- Interface: `states`, a `Draw`, registered in `render/svg.ts`.
- Behavior:
  - `mocks/032/tools/states.mjs` has the numbers: corners of 14, a line of 1.25 in `stroke`, the start filled with radius 7, the end a ring of 9 with a dot of 4.5, the choice in `tint`. A state has no job color.
  - Links and groups go through `routes` and `enclosures`, which `drawing.ts` has to export. A still uses the darker line.
  - One `[data-node]` for each part, marks included, and one `data-route` and `data-terminal` for each link, in order. `drawsAll` needs them. A mark needs a `.face`, which `staticMap` looks for.
  - `drawing()` picks `direction="ltr"` for a sequence only, and `legend()` knows two types. Let a `Draw` return its own legend, so nothing about states goes into the bootstrap.
  - Legend words: "starts here", "ends here", "one or the other", "all of them start", "waits for all of them", from `state-words.ts`.
  - Text version, from `structure-text.ts`: "Placed goes to Paid: card approved." A mark is said by what it does: "It starts at Placed.", "After Paid (card approved), one or the other: Shipping if in stock, Refunded if sold out.", where the link into the choice has text,, "Delivered is an end." Names of marks never appear in a sentence.
  - `region` in `figure.ts` is "System diagram" for everything but a sequence. Use the title for the three new types too.
- Entry points: `drawing`, `types`, `describe`, `relations`, `names`, `figure`, `windowFor`, `onlyName`.
- Invalid inputs: a title with `<`; a state name in Arabic; a legend with all five marks at 288 px; two states with the same name.
- Mutations: a mark's name drawn; a legend entry for a mark that isn't there; a sentence that says "Choice".
- Done when: the listed tests pass, the drawing matches `state.html` without its story, and DESIGN.md no longer says "Not built yet" for what this lane built.

#### Lane 1d brief

- Goal: a state scene and its index entry are checked as strictly as a flowchart's.
- Behavior:
  - `stateScene` extends `sceneFields` with `mark`. A mark has no subtitle, status, rows, owners, href or inside. `stateLimits` go in `limits.ts`.
  - `checkGeometry` uses `onOutline` for a link's ends. A dot is a circle, a choice a diamond and a bar a rectangle, so give each its shape and add nothing to `outline.ts`.
  - Two rules treat every `type` as a sequence. `views.ts` lets only a flowchart's link end on a group, and `geometry.ts` skips the check of a link's ends. Make both ask for a sequence. The mock's Shipping, with links to and from the composite state, goes through compile and decode in the tests.
  - `views.ts`: the type in `opened`, `mostInside` and `entry`, and marks not counted by `contentsOf`. An entry needs to know which parts are marks, so it publishes `mark: true`, and `drawsAll` still counts them.
  - Each mark has one shape: `circle` for a start and an end, `diamond` for a choice, `square` for a bar. Any other is refused, in the scene. Its box has no `lines`.
  - A state has no rows and no owners, and its `status` is false. Until phase 3 a state scene's `story` is null and its `focus` and `transcript` are empty.
  - The five pinned documents don't change.
- Invalid inputs: a flowchart with `mark`; a mark with a subtitle; an index that counts marks; `count` over the limit; an unknown mark.
- Mutations: the flowchart's rule accepting `mark`; a limit read from the wrong type.
- Done when: the listed tests pass, and the bootstrap is under 35,000 bytes gzip.
- Review: lane. It is the published format.

### Phase 2: Everything else a state diagram can hold, and every type inside every other

Scaffold: 04e2789
Tag: mermaid-run-3-phase-2
Demo: [the regions mock](https://github.com/steamfield/relay/blob/research-archive/mocks/032/state-regions.html)'s source draws with both regions, the split, the join and its notes. A flowchart part opens to it, and a state in it opens to a flowchart. A flowchart with `accTitle` draws.
Depends on: phase 1

The scaffold adds `region`, `attached`, `shareParts` with its test, `addAccessible`, which sequences and state diagrams use already, and `tests/state-regions-fixtures.mjs`: the regions mock as a source, a literal `View` and a scene with the mock's own numbers. It moves the reading of `accTitle` out of `sequence.ts`. The tests of lane d add the entry for `state` in `tests/diagram-types.mjs`.

Test cases:
- Two and three regions draw as "Together, 1 of 2", each with its own start and end. They are stacked when the drawing goes across and on a phone.
- Regions count toward four levels and toward the groups.
- A link from a fork into two regions, and from both to a join, draws. The legend tells the two bars apart.
- A note of one line and of five is beside or above its state, joined by a dotted line, and no link crosses it. Two notes on one state don't overlap.
- A note on a composite state is the first thing in its group.
- At 328 px a note is beside its state when both fit, and below it otherwise.
- `classDef`, `class`, `style` and `:::` color a state and a composite state, and a later one wins. Inside a composite state they warn and do nothing.
- A class with no `classDef` uses the team's swatch. `%%@legend` explains it.
- `click` links a state, and `javascript:` never reaches the page.
- `accTitle` and `accDescr` reach the label and description of a flowchart, in front of the title and before the parts. Empty ones change nothing. 81 and 301 characters are `E_LIMIT`.
- An embedded flowchart in a state, an embedded state diagram in a flowchart, four levels deep. A command in the inner body isn't read as the outer one's.
- Every type opens from every other, comes back, and says its count.
- A state called `bank` in a diagram inside a part whose neighbor is `bank` is an ordinary state. In a flowchart there it's still the neighbor.
- `%%@same` borrows a part of any type into any type.
- Renaming a state changes its declaration, links, notes, colors, commands and paths, and nothing in a label. A name Mermaid can't read is refused with the reason. A mark can't be renamed.
- A page whose index gives a state the neighbor's place is refused.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/source/mermaid/state.ts, src/source/mermaid/state-marks.ts, src/source/mermaid/state-notes.ts, src/source/mermaid/simple-styles.ts, src/source/mermaid/accessible.ts, src/source/mermaid/styles.ts, src/source/mermaid/clicks.ts, src/source/mermaid/flowchart.ts, src/source/mermaid/sequence.ts, src/source/mermaid/reading.ts, src/source/mermaid/parse.ts, src/source/commands.mjs, src/source/graph.mjs, src/source/parse.ts, src/contract.ts, Language.md, tests/state-more-source-regressions.test.mjs | contracts, src/source/mermaid/reading.ts | tests/state-more-source.test.mjs, tests/state-cases.test.mjs, tests/accessible.test.mjs, tests/mermaid-cases.test.mjs | codex | merged | deliver/mermaid-run-3-2a | source tests pass, no state syntax is left out |
| b | M | src/layout/structure.ts, src/layout/marks.ts, src/layout/strip.ts, src/layout/strip-rows.ts, src/layout/strip-lanes.ts, src/layout/attached.ts, src/layout/regions.ts, src/layout/input.ts, src/layout/tree.ts, src/layout/engine.mjs, src/layout/project.mjs, src/layout/clearance.ts, src/layout/measure.mjs, tests/state-more-layout-regressions.test.mjs | contracts, src/layout/nesting.ts | tests/state-more-layout.test.mjs, tests/state-layout.test.mjs | opus | merged | deliver/mermaid-run-3-2b | layout tests pass |
| c | S | src/render/, DESIGN.md, tests/state-more-render-regressions.test.mjs | contracts, src/groups.ts | tests/state-more-render.test.mjs, tests/state-render.test.mjs, tests/render.test.mjs | opus | merged | deliver/mermaid-run-3-2c | drawings match the regions mock, light and dark |
| d | M | src/source/mermaid/embeds.ts, src/source/mermaid/ids.ts, src/source/selection.mjs, src/markdown/, src/author/, src/payload/, tests/diagram-types.mjs, tests/any-inside-any.test.mjs, docs/large-systems.md, tests/state-inside-regressions.test.mjs | contracts, src/parts.ts | tests/state-inside.test.mjs, tests/embeds.test.mjs, tests/rename.test.mjs, tests/same.test.mjs, tests/inside-payload.test.mjs, tests/published.test.mjs | codex | merged | deliver/mermaid-run-3-2d | every type opens from every other |

#### Lane 2a brief

- Goal: every statement in the state table becomes what the table says, and `accTitle` works in every type.
- Behavior:
  - Regions: `model.regions` has `{ id: 'Active:region1', parent }`, and states in one have that ID as parent. The label is written from `state-words.ts`. Mermaid keeps a first or middle region that has nothing in it. Drop it and number the others. When only one is left, there are no regions.
  - Notes: ID `note 1`, with a space so no state can have it. Shape `note`, `attached` to the target. A target that no other statement names is a state too, as in Mermaid. A note on a mark is `E_UNSUPPORTED` at the name. The side Mermaid gives isn't used: the drawing decides.
  - The tree's `Class`, `Style` and `Divider` have `refs` without ranges. Find each in its statement, as `targetsOf` does.
  - `styles.ts` and `clicks.ts` take a flowchart's tree. Share the reading of declarations (`declarations`, `writtenColor`, `apply`, `address`) with `simple-styles.ts`, and don't copy it. Colors on a flowchart mustn't change.
  - Mermaid gives `IGNORED_IN_COMPOSITE` and `CLASS_NOT_APPLIED` at their ranges. Each kind becomes one `W_IGNORED`.
  - In a flowchart `AccTitle` and `AccDescr` fall through to "Mermaid graph feature is outside the subset." today. The last one wins, as in Mermaid.
- Entry points: `readStatement` in `flowchart.ts`, `addAccessible` in `accessible.ts`, `readStyles`, `placeStyles`, `readClicks`, `ignoredWarnings`.
- Invalid inputs: `note right of` with no end; a note on a mark; a region that holds only a comment; `accDescr {` never closed; an address with a tab in it.
- Mutations: classes inside a composite state applied; a description that replaces the parts in the text version; regions numbered by Mermaid when one was dropped.
- Done when: the exceptions of the state cases are only the ones in this plan, and Language.md's examples of refused syntax no longer use `accTitle`.

#### Lane 2b brief

- Goal: regions, bars between them, and notes.
- A note on a state has its state's `group`, and one on a composite state is directly in that group. `input.ts` counts notes with marks, 20 together, lets a note have 200 characters and lets a composite state link to itself. The regions fixture has the mock's own gaps. The numbers here win.
- Behavior:
  - Regions stay one below the other, whatever the direction. ELK puts groups without a link between them where it likes, so each region is laid out by itself and stacked, 12 px apart and 12 from the outline (8 on a phone). The composite state is one box to the engine, with a port for each link that crosses, at the height the region gives it. All regions are as wide as the widest.
  - A link between two regions of one state is valid Mermaid. It runs outside both, on the right.
  - `attached.ts` gives the engine one box for a part and its notes: the note above when the drawing goes across, beside it when it goes down, 24 px away. The ports stay on the part's own sides. Afterwards the box comes apart again. A second note goes on top of the first.
  - A note on a composite state is laid out under its heading, across the whole width.
  - Phone: a note is 24 px beside its state when the note is at least 96 px wide there and no lane leaves that side, and 16 below otherwise. A lane passes a note on the outside.
  - A composite state can link to itself, which Mermaid's own specs do four times. Lane 2a stops refusing it, and the link leaves and returns at its right side. Remove the four cases from `phaseTwo` in `tests/state-cases.test.mjs`.
  - A free fork or join outside the composite state is long enough for the links to both regions.
- Invalid inputs: four regions in the fourth level; a region with one state; a note of 200 characters on a state 84 wide; a note on each of ten states.
- Mutations: a port on the box around state and note, so a link stops at nothing; regions side by side when the drawing goes down.
- Done when: the listed tests pass, and the regions mock's source is drawn across at 1088 px and in one column at 328.

#### Lane 2c brief

- Goal: draw what phase 2 adds.
- Behavior:
  - A state that opens a diagram says what is in it, as a flowchart part does (`insideText`), and gets the same control. `render/state.ts` draws no count today, and the explorer refuses a page without one.
  - A region has a complete outline with corners of 7 and its label at +12, +19. It has no ground of its own. The composite state prints its ground 9 px off, 6 on a phone.
  - `ground()` colors a group by its members' jobs. States have none, so it's always the work color. Don't let a note or a mark count.
  - A note's dotted line is 1.5 px, from its edge to the state's, with no ends. It has no `data-route`, because it's not a link.
  - The legend draws a fork and a join with three short links each, so they can be told apart.
  - Text version: "Active holds two things at once. In the first: … In the second: …". A note follows its state: "Note: …".
- Mutations: a divider between regions; a note read out as a state; the count of a group including its marks.
- Done when: the listed tests pass and the pictures match the mock in both themes.

#### Lane 2d brief

- Goal: a state diagram takes part in views, embedded diagrams, borrowing and renaming.
- Behavior:
  - `state.ts` belongs to lane a. This lane adds only its case for an embedded block there, calling a function in `embeds.ts`. A state's embed has its title as a string without a range.
  - A mark, a region or a note can't be renamed, borrowed or borrowed into: `E_REFERENCE`. A view into a note stays `E_CONFLICT`, as in flowcharts.
  - A sequence inside a state doesn't draw the opened state as itself, because the two don't share parts.
  - `shareParts(outer, inner)` is true between a flowchart and a sequence, and between two diagrams of the same type. Only then does an ID in the inner diagram that names a neighbor of the opened part mean that neighbor. `inheritedParts` in `markdown/views.mjs` and the boundary check of the index in `payload/views.ts` both call it. Without it a table called `customer` would turn into the shop's Customer part.
  - Notes count with marks, not with states, in the scene (`shape: 'note'`) and in the index (`note: true`). `graph()` counts everything without `mark` as a state today, a state's entry refuses `note`, and `stateScene` allows only the shape `round` for a state.
  - Marks never mean a neighbor. `neighborsOf` and `inheritedParts` leave them out since phase 1, because every state diagram calls its start `start of diagram`.
  - In a group with regions, `%%@view shop.orders.Active` opens the composite state. A region or a mark can't open: `E_REFERENCE`, "Only a state can hold another diagram."
  - `outerSource` hides commands inside a flowchart's embedded blocks with `flowchartTokens`. `stateTokens` has the same `EmbedOpen` and `EmbedEnd`, so the loop can serve both. It returns early for anything but a flowchart today.
  - `tests/diagram-types.mjs` gets a field, `shares`, with the types whose neighbors it can draw. The other types borrow `neighbor` with `%%@same` or leave it out. That's the one change in the test's code.
  - Rename: `refusal()` in `ids.ts` asks a flowchart or a sequence. Ask `isValidId` of the state language. A state's ID can't have a space or quotes, so such a name is refused. `mentions.ts` gets the ranges from `mentions`, and paths with `Shipping.start` in them follow a rename of `Shipping`.
  - `summary.ts` counts `parts` for every type. In a state diagram it's states, and `describe` says "8 states". Later phases add "tables" and "classes", so take the word from `insideText`.
- Entry points: `inheritedParts`, `resolve`, `borrow`, `original`, `generatedNameProblem`, `indexRule`, `isOpened`, `contentsOf` (there are two), `meaningOf`, `groupNames`, `changedView`, `counts`, `childrenOf`, `inside`.
- Invalid inputs: a view into `start`; `%%@same` that points at a mark; two states renamed to one name; an embedded body with an unclosed brace in a label.
- Mutations: the family rule in one of the two places only; a path split at the dot of `Active.1.start`; `outerSource` reading a flowchart's tokens in a state diagram.
- Done when: the listed tests pass.
- Review: lane. The rule decides what every nested document means, and it's in the published format.

### Phase 3: An order's life plays

Tag: mermaid-run-3-phase-3
Demo: [the state mock](https://github.com/steamfield/relay/blob/research-archive/mocks/032/state.html) plays inside the shop's Orders part, wide and on a phone. "Now" moves from Placed to Paid to Packing. In the regions source both regions say "Now", and the join says "1 of 2 here".
Depends on: phase 2

The scaffold gives `Playable.summary` its frame, `SceneType` its `account` and `checkStory`, and the limits their fields for sends and checkpoints. It implements `whereabouts` and `follow` in `story/states.ts`, because lanes a, b and c all call them, with their tests in `tests/states-at.test.mjs`. It stubs `player/state.ts`, adds the loader and the `register` call, and writes `tests/state-play-fixtures.mjs`: the two mocks' sources with the literal whereabouts at the end of each step.

Test cases:
- Before the first step nothing is current. After a send, its target is, and what it left isn't.
- The first send of a story can leave from any state. Every later one has to leave from where something is, and the error names the states that are current.
- Sending against an arrow, or where there is no link, is an error at the target. It says which states can follow.
- Two links between the same states: the text picks one, `via` isn't needed, and a text that matches none lists them.
- Entering a composite state runs through its start. The outline is blue and only the state inside says "Now". Without a start, the heading says "Now".
- Entering a state inside a composite state from outside makes both current, and starts the other regions.
- Leaving a composite state, by its own link or one from inside, ends everything in it.
- A fork makes all its targets current in the same send. Two sends from one state in one phase are an error.
- A join counts "1 of 2 here" and then "2 of 2 here". Leaving it early is an error that says who is missing. The composite state around it stays current until the join is left.
- After a join outside its composite state is left, the composite state isn't current. A second visit counts from zero. Arrivals in the other order, or both in one phase, end the same. Cancelling out of one region takes back the other's arrival.
- A step that ends on a choice is an error. `%%@then` after it isn't.
- `start`, `end`, `Shipping.start` and `Active.1.start` name the marks, and a state called `start` wins.
- `%%@state` is an error that shows the `%%@send` to write.
- Reaching an end says "Now: finished". In a composite state it's only that region that has finished.
- The words under the caption are "Now: On its way and Invoice due".
- Stepping back, dragging the slider, reduced motion, print and no scripts show the same place as playing.
- Nothing in the drawing moves between two steps.
- A page with a state story loads one more file, under 9 KiB. A page without one doesn't, and a page where that file fails keeps its still.
- On a page with both, either file can fail and the other story still plays. The error names the type that failed.
- A published story that sends from where nothing is, or leaves a join early, is refused.

Settled in the scaffold:
- A story can begin inside a composite state. The state it leaves is then current first, with the other regions at their starts.
- A start with several links out waits for the author's `%%@send`, as one that leads to a choice does.
- `now` lists states, marks and composite states: the parts in source order, then the groups. A region or a join is never in it.
- The words name states. A composite state is named only when nothing in it can be, and says "finished" when each of its regions has ended. With nothing else current, a join that waits says "Now: 1 of 2 here", and an end says "Now: finished". Between two states there are no words.
- In the transcript a choice, a split and a join are called by what led there when something leaves them, and by their meaning in the legend when something goes to them: "Placed → one or the other", "Placed → Charging", "Charging and Packing → Shipping". A start is "Start" or "Start of Shipping", an end "End" or "End of Shipping". The link's own text follows, after " · ". `Transfer.label` stays empty.
- A phone shows the parts a step travels between, every part in a composite state it enters or leaves, and the notes of the states among them.
- `tests/state-play-fixtures.mjs` has both mocks' sources with where each step ends, and the second as a finished scene with its story, `focus` and `transcript`. Its two drawings have the mock's room for "Now".
- `stateStoryLimits` has the limits of a story, for lanes a and c. `stateLimits` keeps `steps: 0`, and lane c chooses between the two, as `flowchartScene` does.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/source/state-commands.ts, src/source/scanner.mjs, src/source/commands.mjs, src/source/arguments.mjs, src/source/graph.mjs, src/source/mermaid/state.ts, src/story/, Language.md, tests/state-story-regressions.test.mjs | contracts, src/source/sequence-commands.ts | tests/state-story.test.mjs, tests/states-at.test.mjs, tests/story.test.mjs, tests/published.test.mjs | opus | merged | deliver/mermaid-run-3-3a | story tests pass |
| b | M | src/player/, src/render/, scripts/bundles.mjs, DESIGN.md, tests/state-play-regressions.test.mjs | contracts, src/story/states.ts | tests/state-play.test.mjs, tests/state-play-page.test.mjs, tests/interactive.test.mjs, tests/controls.test.mjs | opus | merged | deliver/mermaid-run-3-3b | play tests pass, compared with the mocks |
| c | S | src/payload/, tests/state-story-payload-regressions.test.mjs | contracts, src/story/states.ts | tests/state-story-payload.test.mjs, tests/payload.test.mjs | codex | merged | deliver/mermaid-run-3-3c | payload tests pass |
| d | S | src/layout/, tests/state-story-layout-regressions.test.mjs | contracts, src/state-words.ts | tests/state-story-layout.test.mjs, tests/state-layout.test.mjs, tests/state-more-layout.test.mjs | codex | merged | deliver/mermaid-run-3-3d | layout tests pass, stills unchanged |

#### Lane 3a brief

- Goal: commands become a story whose sends say everything. The scaffold's `follow` and `whereabouts` hold the rules below. This lane calls them, and fixes them if a rule is missing.
- Behavior:
  - `follow` adds the sends nobody writes: from a composite state's start to the state it leads to, one per region at the same time, and from a fork to all its targets. Each round is a phase of its own, so the dot is seen to run through it. A start that leads to a fork goes on. One that leads to a choice stops there and needs a send.
  - `whereabouts` reads the sends of all steps up to an instant. A send that hasn't arrived has left its state already, so between two states nothing says "Now". This is the only place with the rules for leaving, entering and joining.
  - Leaving: a send from a state to one outside a composite state ends that state and everything in it, except when it goes to a join. Then only the sender ends until the join is left.
  - A join's `of` is the number of links into it. Arrivals are a set of links, so their order and two in one phase make no difference. The same link twice counts once.
  - Leaving a join takes all its arrivals. It ends every composite state an arrival came from that doesn't contain the join, with all its regions, and sets the count to zero. So Active can be entered again and its join waits for two again.
  - When a composite state ends another way, by a send from one of its other states, its arrivals at a join outside go with it, and the count drops.
  - `parseCommands` builds the sends for a flowchart and allows a reply against an arrow. For a state diagram `state-commands.ts` finds the link first: exactly from `a` to `b`, and by text when there are several. The third argument picks a link. It isn't a message, so `Transfer.label` stays empty, as in a sequence. When there is one link and the text differs from its own, the error shows the right text.
  - An added phase takes 700 ms like any other. Twelve in a step at most. Past that, `E_LIMIT` at the step.
  - `state-account.ts` writes the transcript: "Placed → Paid · card approved", then "Now: Paid". It says "running" and "idle" nowhere.
  - `focus` for a phone is the states that are current at the start and the end of a step and what is between them.
- Entry points: `parseCommands`, `argumentsFor`, `project`, `timeline`, `account`, `neighborhood`, `sample`, `still`, `scan`, `stateTargets`.
- Invalid inputs: a send to a note; a send from an end; a send to the composite state something is in; a self link; a story whose first send leaves a join; a region left while the other has finished.
- Mutations: a composite state left without ending its other region; a fork's target that waits for a send; a join that opens at one of two; the text of a link used as a message.
- Decisions already made: whereabouts aren't published. Nothing moves by itself but starts and forks.
- Done when: the listed tests pass.
- Review: lane, and the scaffold's `story/states.ts` with it. Everything else in this phase reads them.

#### Lane 3b brief

- Goal: the current state is drawn and played.
- Behavior:
  - A current state prints `action` 6 px out of register, with a line of 1.75 and "Now": a dot of 4.5 at the width minus 48, the word at minus 38, weight 650. A colored state has its author's color on its face, with lettering that can be read on it, and `action` prints the slab and the line.
  - A composite state that is current has its outline in `action` at 1.75. A join prints blue with "1 of 2 here" beside it. An end that was reached has a blue ring.
  - Links taken in this step are blue, with the starts they ran through.
  - `player/state.ts` exports a `Playable` with `draw`, `scene`, `summary` and `focus`. `summary` writes "Now: …" from the frame, in place of what waits and what is held.
  - On a phone the drawing is cropped to the step, as a flowchart's is. What is current is never dimmed.
  - A still inside a page keeps the poster step's state. Without `%%@poster` it's the first step, as in a flowchart.
  - `scripts/bundles.mjs` measures the new file.
  - `loadPlayers` stops at the first file that fails, so a missing sequence file would also stop a state story. Load each type on its own, keep what loaded, and name the types that didn't in the error.
- Entry points: `loaders`, `register`, `drawsAll`, `enhance`, `painter`, `focusView`, `animate`, `pulses`, `summary` in `figure.ts` and in `controls.ts`.
- Invalid inputs: a step with three states current at 328 px; a story on a page whose loader failed; a team color as pale as paper.
- Mutations: "Now" on the composite state and on the state in it; `focusView` cutting off the heading of a current composite state.
- Done when: the listed tests pass, the bootstrap is under 35,500 bytes (35,371 after the scaffold, because the two files that load later share a third), and the pictures match both mocks.

#### Lane 3c brief

- Goal: a published state story is checked by playing it.
- Behavior: every send goes the way of its link, `writes` are empty, checkpoints are idle, and each send leaves from where something is, by `whereabouts`. The sends `follow` adds must be there, in the phase after. Up to 12 phases, with 12 sends in each. These rules are `stateScene.checkStory`. The rule that every focus covers its routes stays.
- Invalid inputs: a missing send into a region; a reversed send; a write; 13 phases; 13 sends in a phase; a checkpoint for 24 states and 16 marks, which is valid; a transcript that names another state.
- Mutations: checking only the first step; accepting a flowchart's reply.
- Done when: the listed tests pass, with `story/states.ts` in the file loaded by type and not in the bootstrap.
- Review: lane. It is the published format.

#### Lane 3d brief

- Goal: a story has room for its words from the start.
- Behavior: 60 px beside each state's name for "Now", also in a heading when its composite state has no start; 78 by 16 px for "2 of 2 here" beside a join, to its right when the bar lies and below when it stands. A send in a state diagram has no message, so `messages()` isn't called. Room depends only on whether there is a story, never on the step.
- Invalid inputs: a join with 12 links ("12 of 12 here"); a state name that fills its width.
- Mutations: room kept in a still.
- Done when: the listed tests pass, and stills from phase 2 are the same to the pixel.

### Phase 4: ER diagrams

Tag: mermaid-run-3-phase-4
Demo: the shop's order store opens to [its six tables](https://github.com/steamfield/relay/blob/research-archive/mocks/032/er.html), wide and on a phone, with words at both ends of each link. A step in it is an error that says why.
Depends on: phase 3

The scaffold adds the parser, the types marked phase 4, the new ends in `reach` (the type check asks for them), `table-words.ts`, the registration for `er` and `tests/er-fixtures.mjs`, checked against the mock as in phase 1. `tests/er.test.mjs` passes when all four lanes land.

Test cases:
- Every valid case of Mermaid's gives its tables, fields, links and subgraphs, and every refused one its range. The exceptions are listed.
- All ways to write a cardinality, as marks and in words, give one of four crow's feet with its words at the right end.
- Fields from two blocks are one list. A field with two keys has both marks, and the names in that table still line up.
- A type that doesn't fit beside its name goes on the next row. So does a name over the width.
- Ten fields are all drawn. Eleven draw ten and "1 more", and the text version has eleven.
- A comment is only in the text version.
- The shop is drawn in three columns at 1088 px, no higher than 620, and in one column at 328 px.
- `direction TB` and `LR` are used when they fit, and `W_FOLD` says when they don't.
- A link's text has an arrow when the first-named table is below or to the right, decided for wide and phone apart.
- Words at an end never touch a table, a line or other words, for the shop, for one table with 15 others, for a table linked to itself and for 40 seeded random stores of up to 30 tables.
- On a phone, a lane's end words and its text are between the tables and the lanes.
- A link to a subgraph ends on its outline, with its words.
- The legend explains keys and lines in use, and never the crow's feet.
- The text version says "One Customer places any number of Order.", and which table depends on the other.
- `%%@step`, `%%@kind` and `%%@rows` are errors with their own sentence.
- 31 tables, 61 links and 41 fields are over the limit.

Settled in the scaffold:
- A table has the shape `square` and the kind `service`. Without fields it has no `sections`.
- A diagram without a `direction` has `direction: 'TB'`, Mermaid's default, and `anyDirection` for the layout.
- Every link has `ends`. An end Mermaid writes as `u` is `none`, and `endWords` has only the other one. With `u` at both ends it is left out.
- A key written twice on one field counts once, and keys go in the order primary, foreign, unique.
- The words at an end are placed by the side nearest the link, with `anchor`, because layout measures text wider than most fonts draw it.
- In the mock's wide drawing "goes to" has an arrow down. Down is how people read anyway, so there is none.
- `relation-ends.ts` draws the four crow's feet. `ends.ts` is in the bootstrap, so its types leave them out. `reach` has 20 for all but the two with a ring, which need 23.
- An ER figure has no loader in `playable.ts`, and `scripts/bundles.mjs` already refuses `tables`, `rows` and `relation` in the player, the explorer and the bootstrap.
- `keyMeanings`, `lineMeanings`, `endWords`, `drawnRows`, `moreRows` and `readingArrows` are in `table-words.ts`.
- A page with only ER diagrams loads no code to play.
- It opens from and holds every other type, and renaming a table follows its links, styles and paths.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/source/, src/author/, src/markdown/, Language.md, tests/diagram-types.mjs, tests/er-source-regressions.test.mjs | contracts, src/table-words.ts | tests/er-source.test.mjs, tests/er-cases.test.mjs, tests/any-inside-any.test.mjs, tests/rename.test.mjs | codex | merged | deliver/mermaid-run-3-4a | source tests pass |
| b | M | src/layout/, src/core/prepare.ts, tests/er-layout-regressions.test.mjs | contracts, src/table-words.ts | tests/er-layout.test.mjs, tests/state-layout.test.mjs, tests/layout.test.mjs | opus | merged | deliver/mermaid-run-3-4b | layout tests pass, other drawings unchanged |
| c | M | src/render/, DESIGN.md, tests/er-render-regressions.test.mjs | contracts, src/table-words.ts | tests/er-render.test.mjs, tests/render.test.mjs | opus | merged | deliver/mermaid-run-3-4c | render tests pass, compared with the mock |
| d | S | src/payload/, scripts/bundles.mjs, tests/er-payload-regressions.test.mjs | contracts, src/table-words.ts | tests/er-payload.test.mjs, tests/payload.test.mjs, tests/published.test.mjs | codex | merged | deliver/mermaid-run-3-4d | payload tests pass |

#### Lane 4a brief

- Goal: `erDiagram` source becomes a `ParsedView`.
- Behavior:
  - `parseEr` from `@mermaid-js/diagram-er/language`. A relation in the model has `{ name, subgraph, cardinality }` at each end, with `onlyOne`, `zeroOrOne`, `zeroOrMore`, `oneOrMore` or `mdParent`. The ID is the name, and the label the alias.
  - `ends` gets `one`, `maybe`, `any` or `some`, and `endWords` their words. `identifying` is a solid line.
  - `PK`, `FK` and `UK` become `keys`, always in the order primary, foreign, unique, whatever order they're written in. The attribute's tree has a range for its name only. Find the type and the comment in the statement.
  - Subgraphs: the model lists the inner one first and gives a second one of the same name the ID `s:g@2`. Members are in one group only, the first that closes. A link can end on a subgraph that is already closed. Use `resolveGroups` for levels and empty groups if it can take these, and don't copy its rules.
  - Mermaid's range for a subgraph's `end` runs over the comments below it, where Relay's commands are. Trim it.
  - An alias of blanks falls back to the ID. The range of a name includes its quotes, and the range of a text doesn't. `type~T~` stays as written. A subtitle has up to 40 characters.
  - A table that a `style` or `class` line names can't be renamed to a name with a space, because Mermaid takes no quotes there.
  - The refusal of an unknown embedded type offers `erDiagram` too.
  - `anyDirection` as in a state diagram.
  - `simple-styles.ts` from phase 2 reads the colors. A `style` can name a subgraph.
  - `still-commands.ts` refuses what the command table says, and class diagrams use it as it is.
  - A name with a space is written in quotes in the source and in commands. Rename has to put the quotes there or take them away. `isValidId` of the ER language refuses a space because it judges the name without quotes.
- Entry points: `diagramType`, `scan`, `select`, `project`, `toView`, `refusal`, `mentions`, `contentsOf`.
- Invalid inputs: a relation without `: text`, which Mermaid refuses; a table called `one`; a type such as `varchar(255)[]`; a field with no name; an alias with only blanks.
- Mutations: words at the wrong end; the second alias winning; `u` read as `one`.
- Done when: the listed tests pass and Language.md has ER diagrams.

#### Lane 4b brief

- Goal: tables with rows, and links with words at both ends.
- Behavior:
  - `rows.ts`, with the numbers in `mocks/032/tools/rows.mjs`: rows 22 apart, the first 26 below the name (44 with a subtitle), 13 below the last. A table is 230 wide, and up to 300 when a name and its type need it. Three columns and the phone keep 230. A column of the page under about 1,060 px has no room for three, and goes down. Names start at 14, or at 17 plus 18 for each key mark in that table's widest row. The type ends 14 from the right, with 12 px between them at least.
  - Plans in order with `anyDirection`: three columns, then down, then down with four in a rank, and the first that fits. With two tables, across. A written direction comes first.
  - `three-columns.ts` takes the tables by number of links, and gives each the column with the least cost: 5,000 for a related table in the same column, 250 for one two columns away, and the height already there. Twelve more rounds move one table at a time. It has no randomness, and ties go to source order. A link inside a column, which only happens when four tables all relate, goes through the gap on the right.
  - A link's label for the engine is as wide as both end words with 20 px for each mark, or its text if that's more, and 38 high. After routing, `end-words.ts` puts the words 6 px from the table and 12 above the line, or 21 below when that's taken. The text goes in the middle of the longest stretch, above the line when all three fit on it, and under it otherwise. Down, words are 14 to the right of the line, 17 below the upper table and 8 above the lower.
  - Two ports on one side of a table are at least 38 apart when both have words, and the table grows for them.
  - `reads` follows the stretch of the link that its text is on, going from the first-named table: `up` where that goes up, `left` where it goes left. It needs 14 px in the text's width.
  - Phone, through `strip.ts`: tables at x 4 and 230 wide, a gap of 88 with a link and 40 without. A link to the next table runs down at x 90. Lanes start at x 294, 8 apart. Between them are 56 px for the end words and the text, wrapped, one under the other at the table's side. Up to four lanes fit at 328 px.
  - A link from a table to itself leaves and enters on the right.
- Entry points: `layoutStructure`, `measure`, `naturalWidth`, `validateGraph`, `trace`, `finish`, `verify`, `isLarge`, `fitOf`.
- Invalid inputs: a table without fields; 40 fields; four tables that all relate; one table with 29 others; a type of 80 characters; 60 links between two tables.
- Mutations: words measured without their mark; the arrow in the text left out of its width; rows measured with the flowchart's `rows`.
- Decisions already made: the bound on a rank is never under four with more than 40 links.
- Done when: the listed tests pass, and the largest store is laid out for both widths in 1 s of CPU.

#### Lane 4c brief

- Goal: tables, crow's feet and their text version.
- Behavior:
  - Every number and path for keys and ends is in `mocks/032/tools/rows.mjs`. `relation-ends.ts` has the new ends, because `ends.ts` is in the bootstrap. The line stops where the mark starts: 20 for all four.
  - A row's name is 13 px in ink, semibold with a primary key. Its type is in `muted`. No rules, stripes or cells. "6 more" is in `muted`, where the next row would be.
  - `reads` draws `↑` or `←` after the text, and a screen reader doesn't get it.
  - A table has no job color, also when it's opened from a cylinder. A table that opens says so on its last line, under the rows.
  - Text version: a list with one entry per table and its fields in it: "email, string, no two the same: comment". Each link is a sentence: "One Customer places any number of Order." Names stay as written, because Relay can't make a plural. Without text it is "One Customer goes with any number of Order." A solid line adds "Order line can't exist without Order." The table that depends is the one at the end that isn't exactly one, when the other end is. Otherwise add "One can't exist without the other."
  - Legend: "tells them apart", "points to another table", "no two the same", and the two kinds of line only when both are in the drawing or the solid one is.
- Invalid inputs: a field name with `<`; a table name in Hebrew; a legend with all five entries at 288 px.
- Mutations: a teal ground on every table; the crow's foot the wrong way round; "more" counted from the drawn rows.
- Done when: the listed tests pass and the pictures match the mock in both themes.

#### Lane 4d brief

- Goal: an ER view can be checked, indexed and kept out of the player.
- Behavior: `erScene` with `sections`, `endWords`, `sections` on a box, `ends` and `reads` on a route, and `story` always null. Drawn rows are the first ten of the part's, and `more` is the rest. Words at an end are on the drawing and 24 px from it at most. `reach` in `outline.ts` has the new ends from the scaffold. The index gets the type and its count. `scripts/bundles.mjs` refuses the new modules in the player, the explorer and the bootstrap.
- Invalid inputs: a flowchart with `sections`; an ER view with a story; a crow's foot in a state diagram; a row that isn't in the part; `more` that hides a row without saying so.
- Mutations: `End` checked against one list for all types.
- Done when: the listed tests pass, and the bootstrap has grown by less than 200 bytes.
- Review: lane. It is the published format.

### Phase 5: Class diagrams

Tag: mermaid-run-3-phase-5
Demo: the shop's Payments part opens to [its classes](https://github.com/steamfield/relay/blob/research-archive/mocks/032/class.html), wide and on a phone. Every link says what it means.
Depends on: phase 4

The scaffold adds the parser, `relation`, the words of the eight relations and four visibilities, the registration for `class` and `tests/class-fixtures.mjs`. Most of phase 4 is used as it is.

Test cases:
- Every valid case of Mermaid's gives its classes, members, relations and namespaces, and every refused one its range. The exceptions are listed.
- `+String name`, `name: String`, `-List~int~ xs` and `+go(int a, b) bool*` split into the right columns. A member Relay can't split keeps its whole text as the name.
- Fields and methods are two sections, in the order written. Methods are on a plate, also when there are no fields.
- Eleven or more rows: ten are drawn, methods keep at least three of them, and each section says what it leaves out.
- Static is underlined, abstract is italic, and the text version says both, and "private".
- The eight relations written from either side say the same words and have the mark at the same class.
- The author's text replaces Relay's words, and then the legend names the mark.
- Marks at both ends have no words from Relay.
- `"1"`, `"0..1"`, `"*"`, `"0..*"` and `"1..*"` are the ER words. `"many"` and `"2..5"` stay.
- Two lollipops of the same name are two small parts. They aren't counted.
- `namespace A.B` and a namespace in a namespace nest. A class keeps its place.
- A note for a class is attached, and a free one stands alone.
- `A~T~` in a link means the class `A`.
- Fifty seeded graphs of up to 30 classes with notes and namespaces draw at both widths without a touch.
- All 36 documentation examples draw at both widths.
- It opens from and holds every other type, and renaming a class follows its members, relations, notes, styles and paths.

Settled in the scaffold:
- A class has the shape `square` and the kind `service`. A lollipop has the shape `round` and no `sections`, and `contentsOf` leaves it out of the count.
- `sections` has only the ones with rows, fields first. A method's `name` has its parameters: "pay(amount)". Its return type is `type`.
- `Edge.relation` is there when Relay wrote the label. A link has `ends`, and `endWords` only when the author wrote a number at an end.
- The words of the relations, the marks of visibility and what they mean, and what the plate, italics and underline mean are in `table-words.ts`. A diamond says the same with a dashed line.
- The minus sign Relay draws is `−`, not the hyphen the author writes.
- 20 notes and lollipops together, on top of 30 classes. `classLimits.parts` is the sum.
- A class figure has no loader in `playable.ts`, as with ER.
- In the index a lollipop has `note: true`, because it isn't counted either. `viewIndex` in `markdown/document.ts` writes it. Every class diagram numbers its lollipops from 1, so one with the same ID in the diagram around it is never the same one, in the source or in the index.
- Fields draw up to ten rows less the three that methods keep, or less all the methods when there are fewer. Methods get the rest. The limit of 40 is for both sections together.
- An attached note has its class's `group`. It belongs to a class only, and no link ends on a note. A lollipop has no subtitle. A diagram needs a class.
- A link without text by the author has an empty label only when it has marks at both ends. A lollipop's link says "is linked to".
- The name of a field is a word: a member whose last part isn't one, such as Go's `Items []Item` or `int count = 0`, stays whole. Blanks and a `->` or `:` before a method's return type are dropped. `Receipt Pay(x)` stays whole.
- The last `["Name"]` of a class wins, as in Mermaid. A note or a `click` for a class nobody declared is `E_REFERENCE`. A namespace opened twice is one group, a class in two is in the last, and a namespace left empty by that is `E_UNSUPPORTED`.
- Mermaid's valid cases that Relay refuses are listed in `tests/class-cases.test.mjs`: 120 without a class, one empty namespace, a tag in a label, an unclosed backtick, and a `;` in a color.
- `class class` is valid in Mermaid, so it's drawn. A generic in a generic (`A~List~int~~`) works in members only.
- Renaming gives a name with a space backticks, except in the list of a `cssClass`. A name with a space is refused when a `style` line names the class, and so is one that starts with `note`. `STYLES` in `author/mentions.ts` takes every line that starts with `class` for a style, which is wrong in this type.
- A lollipop has one link, with no mark at the lollipop's end. Mermaid takes a mark at the other end (`bar ()--|> Foo`), and that link says what any link with the mark does.
- One visibility mark in a class moves all its names to 29. Without any they start at 14. Words at one end of a link are enough for the gap of 88.
- On a phone a class's notes come first, 16 px under it, and the words at that end of a link start under the notes. Free notes come after everything else, lollipops too.
- Text beside a lane never breaks a word that fits in the strip, so its column is as wide as its longest word.
- In a namespace too, at most four classes stand side by side when the drawing would be too wide otherwise.
- In `tests/class-fixtures.mjs` the numbers were checked against the mock's file.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/source/, src/author/, src/markdown/, Language.md, tests/diagram-types.mjs, tests/class-source-regressions.test.mjs | contracts, src/table-words.ts | tests/class-source.test.mjs, tests/class-cases.test.mjs, tests/any-inside-any.test.mjs, tests/rename.test.mjs | codex | merged | deliver/mermaid-run-3-5a | source tests pass |
| b | M | src/layout/, tests/class-layout-regressions.test.mjs | contracts, src/table-words.ts | tests/class-layout.test.mjs, tests/er-layout.test.mjs, tests/layout.test.mjs | codex | merged | deliver/mermaid-run-3-5b | layout tests pass, other drawings unchanged |
| c | M | src/render/, DESIGN.md, tests/class-render-regressions.test.mjs | contracts, src/table-words.ts | tests/class-render.test.mjs, tests/render.test.mjs | opus | merged | deliver/mermaid-run-3-5c | render tests pass, compared with the mock |
| d | S | src/payload/, tests/class-payload-regressions.test.mjs | contracts, src/table-words.ts | tests/class-payload.test.mjs, tests/payload.test.mjs, tests/published.test.mjs | codex | merged | deliver/mermaid-run-3-5d | payload tests pass |

#### Lane 5a brief

- Goal: `classDiagram` source becomes a `ParsedView`.
- Behavior:
  - `parseClass` from `@mermaid-js/diagram-class/language`. A relation has `start` and `end` with `id`, `type` and `multiplicity`, and a `line`. The types are `none`, `extension`, `composition`, `aggregation`, `dependency` and `lollipop`.
  - Relay's words read toward the mark. `Edge.from` and `to` stay as written, so when the mark is at the start, the sentence in the text version starts with `to`. An author's text always reads from the first-named class.
  - `dependency` with a solid line is "knows about", and dashed is "uses".
  - `interface0` is a lollipop's end in the model and isn't among its classes. Its name is only in the tree (`InterfaceRef`). Its ID is `interface 1`, with a space.
  - The model marks every class with the class `default`, and one with a `click` with `clickable`. Neither is something the author wrote, so neither is a swatch or a note about a legend.
  - Mermaid splits a method. A field is one string in `name`. `class-members.ts` splits it as the syntax table says, after `parseGenericTypes` has turned `~` into `<>`.
  - A dotted namespace gives a group for each part, and Mermaid marks the ones nobody wrote `explicit: false`. Their name is the last part. They can't be renamed.
  - `\n` in a note and in a label is a line break, as Mermaid has it in this type.
  - Relationships in a namespace are refused by Mermaid. Keep its range and add the repair: "Put it after the namespace."
- Invalid inputs: an unclosed brace; `+` alone; a method with `)` in a default value; a relation to a class nobody declared; a note for a class nobody declared.
- Mutations: words that read away from the mark; `default` treated as a color name; a field `int x` with its columns swapped.
- Done when: the listed tests pass and Language.md has class diagrams.

#### Lane 5b brief

- Goal: classes, their notes and their namespaces, on what phase 4 built.
- Behavior:
  - Methods start 12 below the last field, or 6 below the name when there is none. The plate is 6 px from the outline, with 9 px in it and 6 below. A visibility mark takes 15 px, so names start at 29.
  - Eleven or more rows: fields get what methods leave of ten, and methods get at least three, or all if there are fewer. Each "more" is a row of its own.
  - A lollipop is a round part of 84 by 48 and has no rows.
  - With `anyDirection` the plans are those of an ER diagram, and `reads` is never set. Text by the author follows the same rule as Relay's own.
  - A class with a note goes through `attached.ts`. A free note is a part without links, and goes after the others.
  - `three-columns.ts` doesn't know groups. With namespaces, use down, then down with four in a rank, through `tree.ts`.
  - A phone gap is 80, not 88, when neither end has words.
  - `table-engine.ts` turns relations that lead back and stacks what would stand side by side in a group. Both have to work for classes too, where the parent of a relation belongs above its kinds if the author wrote it first.
- Invalid inputs: 40 methods; a class with ten notes; a namespace four deep at 328 px; two classes with eight relations between them.
- Mutations: the plate's height left out of the ports' room; a namespace torn over two columns.
- Done when: the listed tests pass, and ER drawings are the same to the pixel.

#### Lane 5c brief

- Goal: a class diagram's drawing and text version.
- Behavior:
  - Paths for the triangle, the diamonds and the open arrow are in `mocks/032/tools/rows.mjs`. A hollow mark is filled with paper. The line stops at 13 for the triangle, 20 for a diamond and 1 for the open arrow, whose tip has nothing behind it but the line, as in the mock.
  - The plate is `tint` without an outline. It's the only thing between fields and methods.
  - Legend, in this order and only what's in use: "what it can do", the visibility marks, italic, underline, then a mark whose words the author replaced, drawn with its end on the right.
  - Text version: "PaymentMethod, interface. It can: pay(amount), gives Receipt, each kind does it its own way." Visibility by word: "private: number, String". Links are sentences: "Card acts as PaymentMethod.", "At least one OrderLine is part of one Order."
- Invalid inputs: all twelve legend entries at 288 px; a member with `&lt;` in it; a class whose name is only a generic type.
- Mutations: a rule between fields and methods; an underline that reads as a link; a filled triangle.
- Done when: the listed tests pass and the pictures match the mock in both themes.

#### Lane 5d brief

- Goal: a published class view is checked as strictly as an ER view.
- Behavior: `classScene` is `erScene` with visibility, both sections, notes and lollipops. The drawn rows of both sections are ten at most, methods keep at least three, and each `more` is the rest of its own section.
- Invalid inputs: an ER view with methods; a class view with keys or a story; a lollipop with rows; `more` on the wrong section.
- Mutations: one limit of ten for each section in place of both together.
- Done when: the listed tests pass, and the bootstrap has grown by less than 200 bytes.
- Review: lane. It is the published format.

### Phase 6: Guides, apps and the landing page

Tag: mermaid-run-3-phase-6
Demo: on the landing page, open the shop's Orders. From there Order writer plays an order's life, Order store opens to its tables, and Order API to its classes. All three can be pasted into Playground and opened in VS Code. Each guide shows one of each.
Depends on: phase 5

Test cases:
- A bare body of each type pasted in Playground is recognized, drawn, copied as a fence that draws, and keeps its Relay line in the right place.
- An error in each type puts the cursor on its token in Playground and VS Code.
- Read and the VS Code preview draw a file with all five types, nested, and play the state story. A remark site builds it with `plain: true`.
- VS Code renames a state, a table and a class, and refuses a mark with a sentence.
- `npm run diagrams` says "8 states", "6 tables" and "6 classes", with the size and the warnings.
- Every fence in the guides draws without a warning, and the ones that show an error give it.
- On the landing page each of the three opens, comes back and works with a keyboard, at 1440 and 375 px, in both themes, and without scripts.
- The landing page's scripts stay in their budget, and a state story's code loads only when it's near.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/author/summary.ts, docs/, examples/, README.md, Product.md, Apps.md, Language.md, Architecture.md, Problem-statement.md, .claude/rules/diagrams.md, AGENTS.md, RFCs/032-mermaid.md, Plans/README.md, Plans/structure-diagrams.md, tests/structure-guides-regressions.test.mjs | contracts, DESIGN.md | tests/structure-guides.test.mjs, tests/docs.test.mjs, tests/guides.test.mjs | opus | merged | deliver/mermaid-run-3-6a | every example draws |
| b | M | apps/web/, apps/vscode/src/, apps/vscode/README.md, src/reader/, tests/apps-structure-regressions.test.mjs | contracts, apps/web/playground/source.mjs | tests/apps-structure.test.mjs, tests/playground.test.mjs, tests/read.test.mjs, tests/vscode.test.mjs, tests/site.test.mjs | codex | merged | deliver/mermaid-run-3-6b | app tests pass, checked in a browser |
| c | M | apps/landing/src/, apps/landing/README.md, apps/landing/e2e/scale.spec.ts | contracts, .claude/rules/landing.md | apps/landing/e2e/demos.spec.ts, apps/landing/e2e/access.spec.ts, apps/landing/e2e/fit.spec.ts | opus | merged | deliver/mermaid-run-3-6c | the landing page's gate passes |

#### Lane 6a brief

- Goal: someone can write each type from the guides alone, and each owning document says what is now true.
- Behavior:
  - `docs/author-guide.md` gets a section for each type: when to use it, one small example, one that uses what people ask for, and what Relay leaves out. The section on states ends with a story of three steps. It says that `;` ends a text in a state diagram.
  - The guide's limit goes from 1,300 to 2,000 words, for three more types. Use fewer if you can.
  - The examples in `Language.md` that were fenced as `text` until their type could be drawn become `mermaid`.
  - It says `accTitle` and `accDescr` work everywhere, in place of the sentence that a flowchart refuses them.
  - `docs/large-systems.md` says when an ID inside means the neighbor outside, and when to write `%%@same`.
  - `docs/install.md` lists the types, limits, and that only sequences and state stories load code.
  - `.claude/rules/diagrams.md` says which type to pick for what. AGENTS.md no longer says that Relay draws only flowcharts.
  - README's tracker, `Plans/README.md` and the status lines of RFC 032 and the structure plan.
- Invalid inputs: none beyond the guides' own error examples.
- Mutations: an example that draws with a warning nobody mentions.
- Done when: the listed tests pass and `npm run diagrams` on each guide has no warning that the text doesn't explain.

#### Lane 6b brief

- Goal: the apps know three more types.
- Behavior:
  - `classify` in `apps/web/playground/source.mjs` accepts an unmarked body when `diagramType` says `sequence`. Accept any type but a flowchart. `markerEdit` already puts the Relay line after the header of a sequence and at the end of everything else, and `copyText` takes the compiler. Check both for the new types.
  - `apps/web/examples.mjs` gets one example for each type.
  - `apps/web/read` and the reader's worker need no list of types. Check that they have none.
  - VS Code: the grammar and commands don't change. Check the preview's bundle, the rename message for a mark and the diagnostics.
  - The reader has all players in it, through `register`.
  - `apps/vscode/src/panel.mjs` mounts nothing when one player's file fails to load. The other diagrams still have to work, as on a page.
    The preview says which type couldn't load, as a page does.
  - No app moves its cursor when a part is chosen. None does so today.
- Entry points: `classify`, `copyText`, `scope`, `proposal`, `session.ts`, `worker.mjs`, `rename.mjs`, `views.mjs`.
- Invalid inputs: prose that starts with "class" or "state"; a body with CRLF; an empty `classDiagram`.
- Mutations: a state diagram copied without its fence; prose taken for a diagram.
- Done when: the listed tests pass, and both apps were looked at in a browser at two widths.

#### Lane 6c brief

- Goal: a visitor meets each type live, where the shop already is.
- Behavior:
  - In `shop.md`, the large system in the scale section, `shop.orders` is a flowchart already and stays. Three of its parts open: Order writer to an order's life, with a story of four steps (`shop.orders.writer`), Order store to six tables (`shop.orders.db`), and Order API to six classes (`shop.orders.http`). Names come from the mocks.
  - The text beside the drawing names the three in words a visitor knows: "an order's life", "what the shop remembers", "how the code fits together". No new section, no row of cards.
  - The scale section's buttons and links use paths, so check `links.ts`, `pointing.ts` and their tests.
  - `apps/landing/src/demo/players.ts` says "A sequence" for every player that fails to load. It names the type that failed.
  - The shop's players load when a visitor scrolls near the shop, not with the page. The state player stays under 9 KiB gzip over all its files.
  - `mountDiagram` already awaits `loadPlayers`. Keep it so for a view that opens later.
  - `reserve.ts` holds a height while a drawing changes. A table view is far higher than a flowchart on a phone, so look at the jump.
- Invalid inputs: scripts off; the state file blocked; a 320 px screen.
- Mutations: a view that can only be reached by pointer; an example that needs a sideways scroll at 1020 px.
- Done when: `npm run diagrams -- apps/landing/src/diagrams/shop.md --width 1020` has no warnings, and the gate passes.

After this phase the coordinator runs `npm run candidate`, `npm run candidate:check` and, once, `npm run candidate:desktop`, because the packaging and the extension's bundle change. No public export is added. If one turns out to be needed, it gets a line in `tests/candidate/consumer.test.mjs`.

## Where the source plans are wrong about the code

- "They use the flowchart's `View`, ELK layout, phone stack": the phone stack and the phone column both refuse an ordinary state diagram, because it has text on almost every link. The three types get their own phone layout, `strip.ts`.
- "A gap between parts has to hold both end words, the marks and the middle text: 185 px across": ELK needs 240 to 290 for the same three. One label for the engine and words placed afterwards gives about 185, with the middle text under the line when it's tight.
- "The lane leaves about 60 px for the middle text, and where lanes overlap their texts sit at different heights": that works when the text sits between the tables and the lanes. Beside its own lane, the text of an inner link would lie across every lane outside it.
- "Rows is a new field, `lines`": `Box.lines`, `label.lines` and `Limits.labelLines` exist and mean broken text. The field is `sections`.
- "Its parts can open: any group": a region is a group in the drawing but not in the source. It has no name to open.
- "One KB of the bootstrap stays free for run 3's state marks" (run 2): 1.3 KB is left, and what draws and checks states is about six times that. It loads by type.
- Mermaid's model isn't enough for a state diagram: name and description are in one list, and a state called `root_start` replaces the start.
- "All 19, 23 and 36 documentation examples parse": they do. The counts of valid cases, 141, 577 and 401, leave out the documentation.
- A flowchart part and a table can have the same ID and mean different things. Run 2's rule, that an ID inside a view means the neighbor outside, would draw the table as someone else's part.

## Decisions on the questions this plan raised

The first fourteen change what a reader sees or hears.

1. Without a `direction`, Relay picks the way that fits. Mermaid's default is top to bottom for all three, but the approved mocks read across, and a drawing of 1088 by 360 fits a screen that 306 by 844 doesn't. A written direction is kept as in flowcharts.
2. On a wide page, tables and classes stand in three columns. It is as close to the mocks as a general arrangement gets: the shop is about 1064 by 593, and the mock, placed by hand, 1088 by 498.
3. When a gap is tight, the words of a link go under the line and the words at its ends stay above. Making the gap wider would leave room for two columns only.
4. On a phone a link's words stand beside the state it leaves, where someone reads "from here, if this happens". The mock's side branch is kept for a choice with a short way out.
5. A step can't end on a choice, because "Now" has to be somewhere with a name. It can end on a join, which says how many are there.
6. Starts and forks run by themselves, and nothing else does. The author writes one send, and the reader sees the dot go through.
7. A composite state without a start says "Now" in its heading, because no state in it can.
8. A note on a composite state goes in the group under its heading. Outside, it would seem to belong to what's next to it.
9. An ID inside a diagram means the neighbor outside only between flowcharts and sequences, or two diagrams of one type. A state, a table and a class aren't parts of a system, so the same word there is a coincidence. `%%@same` still borrows any part anywhere.
10. "8 states", "6 tables", "6 classes": the words a reader would use. "4 inside" stays for flowcharts.
11. More than ten rows draw the first ten and how many more, as the approved plan says, with no exception for eleven.
12. In a long class, methods keep at least three of the ten rows, because what a class can do matters as much as what it holds.
13. The text version says "any number of Order", with the name as written. A plural would be a guess in any language.
14. The end Mermaid writes as `u` in an ER diagram is drawn plain, with a warning. Any word there would be a guess.
15. A mark at both ends of a relation gets no words from Relay. There is no one way to read it.
16. `W_CROWDED` starts at 16 tables, not 25. A table is four times as high as a state.
17. Where something is isn't published. It follows from the sends, and a page that said both could contradict itself.
18. The limits of 30 count states, tables and classes. Marks and notes have a limit of their own, so adding a note never refuses a diagram for its number of states.
19. Subtitles can have 80 characters in a state diagram. Four of Mermaid's own cases pass 40.

20. `paid : Order paid` draws "Order paid" as the state's name, as Mermaid does, when the state has no `state "…" as` and just that one description. With a second description, or a name of its own, descriptions are the subtitle. This changes the approved table: someone who isn't an engineer would otherwise see an ID in large type.

## Log

- 23 December: written on `plan/mermaid-run-3` from the approved plan and mocks, against bf740e6. The parsers, ELK and the sizes of the parsers were tried outside the repository. The phone strip was only estimated by arithmetic (widths and lanes, no routes), so lane 1b has to confirm it first. No product code changed, and the repository's tests weren't run.
- 23 December: Codex's critique had eight findings. All were applied, except that methods keep at least three of the ten rows (decision 12): a long class that showed only its fields wouldn't say what it does.
- 23 December: all four lanes of phase 1 merged. The order's phone drawing is the mock's. The wide one is two rows, 1002 x 281, but folds after Paid and not after Shipping: ELK cuts only where one link passes, and no ratio or cutting strategy it has changes that. The strip was one file of 673 lines and is now three.
- 23 December: phase 1's review of reading and the page format, by Opus: six findings, all correct. A diagram without a `direction` didn't compile, because `anyDirection` reached the page, and no test compiled one. Every valid case of Mermaid's is now compiled, not only read. A composite state that links to itself and a diagram with only marks are refused at the source. A bar takes a link from the group around it. `W_FOLD` names `direction TB`. A choice that a description turns into a state gives a warning.
- 23 December: phase 1's review of layout and drawing, by Codex: six findings, all correct, one of them the missing `direction` again. A state beside a choice can lead back up. A choice that comes round to itself says "this point again". A chain of 30 states that all go back to the first took 7 s, so ranks aren't bounded once links pass more than 300 of them. A long word widens the phone's column, and the legend widens a narrow drawing.
- 23 December: lanes a, c and d of phase 2 merged. Opus reviewed lane d: five findings, all correct. Seven checks of published states, notes and regions now have a test that fails without them. A line break in a composite state's name is joined, a rename takes any name Mermaid takes in a link, and what a rename compares is in `author/meaning.ts`. A last `click` took Relay's commands with it, because Mermaid counts the comments under it as part of the line.
- 23 December: lane b of phase 2 merged. A drawing with regions that is too wide folds into rows in Relay's own code, because ELK's folding leaves it as wide. The regions module had three jobs, so it's split: `regions.ts` stacks, `region-links.ts` takes links in and out, `folding.ts` makes rows. The published page now takes a composite state's link to itself, and a heading by itself is measured at the size it's drawn.
- 23 December: phase 2's review of reading and the page format, by Opus: five findings, all correct. Comments inside `accDescr { … }` were read aloud, in a sequence too. A block written again without a region put a state beside the regions, which can't be laid out, so it's refused at its name. A color on a mark and `view: collapsed` give a warning. An error in `accTitle` points at the text.
- 23 December: phase 2's review of layout and drawing, by Codex: six findings. Notes were missing from the text version of a diagram without groups, a strip that failed its last check wasn't followed by the next one, ports could pass the end of a side, regions had different left edges on a phone, a link moved one region's heading, and an author's legend broke its words. Lane 3d fixed the four in the layout, and lane 3b has the two in the drawing.
- 23 December: lane d of phase 3 merged.
- 23 December: lanes a, b and c of phase 3 merged. Codex reviewed lane a: six findings, all correct. Two sends that left together gave another result in the other order, the words said "finished" while something was still moving, and two repairs suggested a send that fails. Opus reviewed lane c and found one thing, that a page changed by hand can leave the current state out of `focus`. Not fixed, because the drawing keeps what is current in sight whatever `focus` says. The same review met 9 stills in 2,430 random ones that didn't compile: a state with several links back to itself, or a link to the composite state around it, had a link end beside it. Fixed, and 7,500 random ones compile.
- 23 December: phase 3's review, by Codex: six findings, all correct. A current state on a dark color of its own had dark words. The heading said "Now" with reduced motion while something was on its way, and the caption named the composite state around one that had just been left. A tall diagram whose wide drawing fits a phone wasn't cropped. The map moved when a state with a long name was current for part of a step. A limit on what moves at once blamed the last send, not the one that caused it.
- 23 December: phase 4 merged. Tables stand in up to three columns of Relay's own making, because ELK bends links where the words at their ends stand. ELK places tables in groups. A relation reads both ways, so one that leads back to an earlier table is turned around for the engine. It went around the whole drawing before. In 300 random stores with groups the drawings got 24% smaller.
- 23 December: phase 4's review of reading and the page format, by Opus: seven findings, all correct. A line break in a field's comment reached the page format and was refused there, and class members had the same fault. A group linked to itself failed in the layout, and a table with a group's name disappeared. Both are refused at the source. A `%%` with no words is read as a comment, though Mermaid refuses it. An unfinished line is marked on that line and not at the comment below. ER and class diagrams have repairs of their own.
- 23 December: phase 4's review of layout and drawing, by Codex: seven findings. A group that no link crosses keeps its own direction. With a direction down or up, the engine's drawings come before the columns, which go across. A few tables that fit in one column take it before a drawing wider than the page. The text of a link stays off the outlines of groups: 90 of 1,300 random stores had one across an outline, and now none has. Taking a small step out of a link no longer brings the words of two links together. `W_FOLD` says what happened to tables, and its repair fits the type. Not applied: a table held to 300 px. The words at several upright links need the room, so DESIGN.md says when a table can be wider.
- 23 December: phase 5 merged. The library gate has four failures, all tests of the guides that phase 6 writes. The bundle, packaging and candidate checks pass.
- 23 December: phase 5's review of drawing, and of the fixes to phase 4, by Codex: eight findings, all correct. Several fixes for ER diagrams had missed classes: a line break in a count, and a `%%` with no words in a class or a namespace. An empty table with a group's name still disappeared. The words at the end of a link could cross the outline of a group on their way to the one around it. An author's count was capitalized in the text. `W_FOLD` told authors to shorten a name when a field set the width. A group that reads to the left had its tables' own links on the left. A line left unfinished above a `%%{init}%%` was marked there.
- 23 December: phase 5's review of reading and layout, by Opus: seven findings, all correct. A lollipop's name broke in the middle of a word. With `direction BT` a parent stood under its kinds when it was declared first. `std::string name`, a quoted colon and a generic with a comma inside another one were split in the wrong place, and `List<String>` now gets a repair with tildes. The folded drawing has its own module. The reviewer compiled 5,500 random class diagrams without a failure.
- 23 December: lane a of phase 6 merged. `npm run diagrams` counts tables and classes by name, which needed `src/author/summary.ts`.
- 23 December: lane c of phase 6 merged. The order's life on the landing page has no "arrives" and no start inside Shipping, which would make it 802 px high and not 281. A phone drawing of tables or classes is now as wide as it needs, and at least 288 px. It was always 328, so a 320 px screen scrolled.
- 23 December: the final review of the whole branch, by two Codex reviewers and one Opus reviewer: 21 findings, all correct and all fixed. A link into a group from outside it counts for the whole group when parts are ordered, so a parent, a subgraph with its own direction and a composite state no longer land on the wrong side (`layout/link-order.ts`). A long lollipop name or word on a phone went past the left edge, and the name stopped the compile. A blank after a comma in `style A, B` or `cssClass "A, B"` lost the second name. A published state diagram can't have a link out of an end or a note of a composite state elsewhere. Thirteen sends written together are refused at the thirteenth. The links in a figure's drawing left the tab order, because the text version has them. The repairs have their own module. On the landing page the shop stayed blank when a scroll ended just past the share that has to show.
- 23 December: the review of those fixes, by Codex: six findings, all correct and fixed. The landing page's demos now start at the exact share that has to show, also when the window changes height. A rename after a generic class in a `cssClass` hit the generic's argument, and two more kinds of TypeScript callback are fields.

## Follow-ups

- The index of a published page doesn't say which groups are regions, so a page changed by hand can open one. A compiled page can't.
- In 400 random dense state diagrams nothing overlapped, but 12 came out up to 20 px too wide for a phone, 4 were too wide at 1088 px, and 2 got the phone's column there.
- An ordinary composite state can put the start of a loop in the middle of its row. Regions don't.
- An ER diagram with groups never puts two groups side by side on a wide page, so a small store with two groups is one tall column. On a phone a word over about 75 px beside a lane still breaks.
- On a phone, three or more links beside the classes with a word such as "belongs" at them make the drawing up to 28 px too wide, so it scrolls a little. That was so in 135 of 400 random class diagrams of 3 to 8 classes. None was too wide at 1088 px.
- The words of a link that ends on a group inside another group can cross the outline of the outer one, in 14 of 1,300 random stores. The room between the two outlines isn't made for words.
- A table or class with several links on one side is drawn taller than its rows, with empty room below them.
- `click A href "/a"` in an ER diagram adds the tables `click`, `A` and `href`, as in Mermaid, and Relay doesn't warn about it.
- `npm run diagrams` counts the small end of a lollipop link as a class. The index of the views leaves it out.

Carried over from run 2, and not part of this run:
- 70 labeled links between 19 parts of a flowchart take about 15 s for both widths.
- A flowchart too wide for a phone scrolls, and its first part can start off screen. The strip keeps the three new types within a few pixels of a phone, so it could be tried for flowcharts too.
- Links into the lid of a cylinder stop up to 2.6 px short.
