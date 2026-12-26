# Plan: Sequence diagrams and the rest of flowcharts

Skill: deliver. Profile: deliver. On resume, re-read shared/lane-dag.md before anything else.
plan_graph: /Users/riley/.claude/plugins/cache/claude-essentials/ce/6.3.2/shared/scripts/plan_graph.py
Started: 23 December 2026. Timebox: none. Landing branch: deliver/mermaid-run-2, in /Users/riley/Projects/relay-diagrams-mermaid-run2.
Gate: `npm run verify` (50s). When the landing page is affected, also `npm run build:web && npm --prefix apps/landing run verify` (about 3 min). Filtered tests: `npm run build && node --test tests/<file>.test.mjs`. Typecheck: `npm run check`.
Runner: plain commands.
Worktree setup: `npm ci && npm run build`.
Suppressions: test.skip, test.only, test.todo, @ts-expect-error, @ts-nocheck
Manifests: apps/landing/package.json, apps/landing/package-lock.json, apps/vscode/package.json

This is run 2 of six for [RFC 032](../../RFCs/032-mermaid.md), steps 4 and 5. It turns [the sequence plan](sequence.md), [phases 3 and 4 of the flowchart plan](mermaid-flowcharts.md) and [phase 2 of the colors plan](theming.md) into lanes. Those plans own the decisions, and the product design is approved. This file owns the order, the contracts and the tests. [DESIGN.md](../../DESIGN.md) owns the look.

The base is `main` after run 1 merges. This plan was written against e4d7493, which has run 1 up to lanes 4/a and 4/c. It assumes lane 4/b (`mermaid/shapes.ts`, `@{ shape, label }`, notes, stacked parts, wrapped text) and phase 5 (docs, Playground, landing page) have landed as [their briefs](mermaid-foundation.md) say. Check the names it takes from 4/b before the first scaffold: `readShapeData`, `names`, `outline.ts`.

## Spec

An author pastes a `sequenceDiagram` and gets a drawing someone who isn't an engineer can read, wide and on a phone. With `%%@relay 1` it plays. It can sit inside a flowchart part, and a flowchart can sit inside a participant. In the same run, flowcharts get the rest of Mermaid 13's syntax: all shapes, nested groups, links to groups, author colors, web links, embedded diagrams and larger graphs.

In scope:
- Every statement of Mermaid 13's sequence syntax, drawn, listed in the text version, or named in a warning.
- `%%@step`, `%%@state`, `%%@take` and the settings between messages, and a story made from the messages when there are no steps.
- Any diagram type inside any other, with Back, rename and `%%@same`.
- 14 outlines for every Mermaid shape name, groups four deep, links and sends to a group, `direction` in a group, longer links and `~~~`.
- `classDef`, `class`, `:::`, `style`, `linkStyle`, `%%@legend`, `swatches` in `colors`, and the ready-made `red` and `green`.
- `click` with a safe address. Embedded `mermaid id["Title"] { … }`, four levels.
- 60 parts, 100 links and 16 groups in a flowchart without a story.
- Docs, Playground, VS Code and live examples on the landing page.

Out of scope, with the run that has it:
- State, ER and class diagrams: run 3, [structure-diagrams.md](structure-diagrams.md). Gantt: run 4, [gantt.md](gantt.md). Pictures: [pictures.md](pictures.md).
- `%%@owner` and `%%@rows` in a sequence. Both are errors that say so.
- Icons, images, fonts, sizes and animation from the source. Each gives `W_IGNORED`.
- Embeds in a state diagram: run 3, on the ranges phase 4 adds.
- A second look at anything the mocks settle.

Assumptions:
- Temporary refusals between phases are fine, because nothing is published. Syntax a later phase draws is `E_UNSUPPORTED` at its keyword until then, never dropped without a word.
- A half arrowhead keeps its side, so `End` gains two values. Mermaid's filled and stick halves draw the same.
- Message IDs come from `linkId`: `shop>bank`, then `shop>bank#2`. A sequence has no written link IDs.
- A group with no parts, at any depth, is `E_UNSUPPORTED` at its name. Mermaid accepts it, and ELK gives it no size.
- `subgraph Some title` has a generated ID that changes when a group is added above it. The view draws. `%%@view` into it is refused, with a repair that says to write `subgraph id[Title]`.

Error model:
- As in run 1. Public functions return `Result`. `select()` is the only place that catches a positioned error. A diagnostic has a code, a sentence, a repair and the exact token.
- `E_SYNTAX` for what Mermaid refuses, `E_LIMIT` for a limit, `E_UNSUPPORTED` for valid Mermaid Relay doesn't draw, `E_CONFLICT` for two statements that can't both hold, `E_REFERENCE` for a name that isn't there.
- Past a limit, a marked diagram is an error. An unmarked one stays source, with a warning. `select()` does this for `E_UNSUPPORTED` today and has to do it for `E_LIMIT` too.
- `W_IGNORED` comes once per kind per diagram and lists the lines. `W_CONTRAST` says which color, which mode, and still or story. `W_CROWDED` starts at 25 parts.
- Tampered published data is `E_PAYLOAD`, and the page keeps its still.

Rules that hold in every lane:
- A document that works today publishes the same bytes. `tests/published.test.mjs` pins five of them. Every new field is left out when it isn't used.
- Published data stays version 1 and strict. The encoder, the validator and the reader change in one phase.
- `@mermaid-js/*` is exactly 13.0.0 and imported only in `src/source/mermaid/`. The player, the explorer and the payload never import the compiler, ELK or a Markdown parser.
- No single-sided border, bar, bracket or divider, in a drawing, a page or a doc. Tailwind stays out of Relay's own stylesheets.
- New modules are `.ts`. Tests go through public entries and compare with literal values.
- The scaffold owns `src/contract.ts`, manifests, lockfiles, stubs and registration. A lane that needs one of those changed stops and asks.

## Contracts (scaffold commit)

All the types below land in `src/contract.ts` in the scaffold of phase 1, except where a comment names a later phase. Later fields are listed here so that no lane shapes something they won't fit.

    src/
      contract.ts                        shared types
      source/
        mermaid/parse.ts                 the only caller of a Mermaid parser; gains parseSequence
        mermaid/sequence.ts              walks a sequence tree into a view; an allow-list
        mermaid/sequence-text.ts         finds the text and range of a message, label or note in the source
        mermaid/sequence-blocks.ts       blocks, notes, boxes, bars, created and ended parts (phase 2)
        mermaid/groups.ts                the group tree, group links and `direction` (phase 3)
        mermaid/styles.ts                classDef, class, :::, style, linkStyle into Paint (phase 4)
        mermaid/clicks.ts                click addresses, and one list of what is left out (phase 4)
        mermaid/embeds.ts                an embedded diagram's name, title and body (phase 4)
        sequence-commands.ts             places %%@ lines between messages and checks them (phase 5)
      story/sequence.ts                  messages and commands to steps; no geometry (phase 5)
      layout/sequence.ts                 rows, columns and widths of a sequence; no ELK
      layout/sequence-blocks.ts          rows and sizes of blocks, notes and bars (phase 2)
      render/sequence.ts                 lifelines, messages and the repeated names
      render/sequence-blocks.ts          blocks, notes, bars and frames (phase 2)
      render/outlines.ts                 one path per outline (phase 2)
      color/author.ts                    author colors that can be read where they are drawn; pure (phase 4)
      payload/sequence.ts                validates View.sequence and Geometry.sequence
      player/sequence.ts                 row crop, fading and pinned names (phase 5)

```ts
/** A flowchart is the default and is never written on the wire. Runs 3 and 4 add their own names here. */
export type DiagramType = 'flowchart' | 'sequence'

/** What a part or a group opens. A picture has no count. */
export interface Inside { type: DiagramType; count?: number }

export type End = 'none' | 'arrow' | 'open' | 'circle' | 'cross' | 'half-top' | 'half-bottom'

export interface Part {
  // kind gains 'person', in phase 1
  // shape gains 'pill' | 'circle' | 'ring' | 'hexagon' | 'pipe' | 'slanted' | 'document' | 'framed', in phase 2
  /** Phase 3. The part this view opens, drawn as itself. Never with `outside`. */
  self?: true
  /** Phase 3. Null when nothing opens. In phases 1 and 2 it is still today's number. */
  inside: Inside | null
  /** Phase 4. */
  paint?: Paint
  /** Phase 4. http, https, mailto or a relative address. */
  href?: string
}
export interface Group {
  /** The parts directly in it. Parts of a group inside it are only in that one. */
  nodes: string[]
  parent?: string                                  // phase 3
  direction?: View['direction']                    // phase 3, only when no link crosses its edge
  inside: Inside | null                            // phase 3
  paint?: Paint                                    // phase 4
}
export interface Edge {
  /** From phase 3 an end can be a group's ID. Parts and groups share one set of IDs. */
  from: string
  to: string
  paint?: Paint                                    // phase 4
  length?: 2 | 3                                   // phase 4, left out for an ordinary link. Layout reads it, nothing is published
}
export interface View {
  type?: Exclude<DiagramType, 'flowchart'>
  /** There exactly when `type` is 'sequence'. Participants are `nodes`, boxes are `groups`, messages are `edges`. */
  sequence?: Sequence
  /** For screen readers, from accTitle and accDescr. */
  accessible?: { title?: string; description?: string }
  legend?: { label: string; paint: Paint }[]       // phase 4
  spacers?: { from: string; to: string; length: 1 | 2 | 3 }[]  // phase 4: `~~~`. Layout reads it, nothing is published
}

export type BlockKind = 'alt' | 'opt' | 'loop' | 'par' | 'critical' | 'break'

/** Source order. `key` is unique in the view: an edge ID for a message, else `item-1`, `item-2` and so on. */
export type SequenceItem =
  | { type: 'message'; key: string; number?: string; central?: 'from' | 'to' | 'both' }
  | { type: 'note'; key: string; parts: string[]; side: 'left' | 'right' | 'over'; text: string }
  | { type: 'busy'; key: string; part: string; on: boolean }
  | { type: 'create' | 'end'; key: string; part: string }
  | { type: 'state'; key: string; part: string; state: State; detail: string }  // filled in phase 5
  | { type: 'ground'; key: string; items: SequenceItem[]; color?: Shade }       // color from phase 4
  | { type: 'block'; key: string; kind: BlockKind; branches: Branch[] }
export interface Branch {
  key: string
  text: string
  /** Phase 5. Left out on a still. */
  taken?: boolean
  items: SequenceItem[]
}
export interface Sequence {
  items: SequenceItem[]
  /** From link and links, for the text version. */
  links?: { part: string; label: string; href: string }[]
}

export interface Geometry {
  sequence?: SequenceGeometry
}
export interface SequenceGeometry {
  /**
   * One per participant, from the lower edge of its name. A part created on a phone hangs 9 px under its
   * message, and its line starts at that message. `ended` draws a cross at `bottom`, with the words from there.
   */
  lines: { part: string; x: number; top: number; bottom: number; ended?: Point & { lines: string[] } }[]
  /** Top of the repeated names. They are decoration and never a target. */
  repeat?: number
  /** How names sit on a phone, where they are drawn small. Left out on a wide drawing. */
  names?: 'row' | 'staggered' | 'scroll'
  /** The far end of a message in words, where a drawing scrolls. It starts at `x`, under the message's line. */
  far?: (Point & { key: string; lines: string[] })[]
  /** `id` is a branch's key. `level` starts at 0. */
  frames: (Rect & { level: number; heading: Point & { lines: string[] } })[]
  grounds: Rect[]
  notes: (Rect & { lines: string[] })[]
  bars: Rect[]
  /** Phase 5. `id` is the state item's key. */
  states: (Rect & { lines: string[] })[]
  /** Phase 5. What a phone shows during each step. */
  rows: { step: string; top: number; bottom: number }[]
}

/** Six-digit hex. */
export interface Shade { light: string; dark: string }       // phase 4
/** What is drawn and published, after `paintScene`. */
export interface Paint { fill?: Shade; line?: Shade; text?: Shade }  // phase 4

export interface Story {
  /** Phase 5. Steps made from messages: no button for each. */
  automatic?: true
  /** Phase 5, sequences only. Nobody wrote `%%@poster`, so the still shows every message and branch and no moment. */
  whole?: true
}
/** Phase 5. What a sequence draws. Null is the whole still. */
export type Moment =
  { step: string; facts: Facts; past: string[]; current: string[]; states: string[] } | null
```

How the types behave:

- A message's text is `Edge.label`, up to 80 characters. `Transfer.label` stays empty in a sequence, and the transcript reads the edge. `text(40)` in `payload/story.ts` doesn't grow.
- `boxes`, `routes` and `groups` in `Geometry` stay as they are, so the dot, the camera and click targets work. A message's route ends on a lifeline, on the side of a bar, or on a created part. `terminal()` in `payload/geometry.ts` gets that rule for sequences only.
- `inside` on the wire stays a plain number for a flowchart, and is `{ type, count }` for any other type. The payload reads both into `Inside`.
- `insideText(inside)` in `contract.ts` writes the words: "3 inside", "1 message", "6 messages". Measuring, drawing, buttons, the text version and tests all call it.
- `View.sequence` is the pattern for `state`, `gantt` and the others: one optional field per type, next to the shared `nodes`, `edges` and `groups`. ER and class need `lines` on `Part` and text at link ends. Nothing here takes those names. Run 3 uses `Group.parent` for composite states and `Paint` as it is.

Signatures the first scaffold stubs:

```ts
// source/mermaid/sequence.ts. ParsedView without its story and views.
export function readSequence(source: string): SequenceGraph
// layout/sequence.ts
export function layoutSequence(view: View, width: number): { geometry: Geometry; fit: Fit }
// render/sequence.ts. Returns the marks between the ground and the legend.
export function sequence(view: View, geometry: Geometry, moment: Moment, plates: Plates): string
// payload/sequence.ts
export const sequenceRule: Rule<Sequence>
export const sequenceGeometry: Rule<SequenceGeometry>
export function checkSequence(view: View, layouts: Diagram['layouts']): void
```

`SequenceGraph` has what `readFlowchart` returns today (`nodes`, `edges`, `groups`, `mentions`, `statements`, title) plus `sequence`, `accessible` and `warnings`. `project()` in `source/graph.mjs` then builds both types.

### Limits

| | Flowchart | Sequence |
| --- | --- | --- |
| Parts | 60 without a story, 24 with one | 12 |
| Links or messages | 100 without a story, 40 with one | 60 |
| Groups | 16 without a story, 6 with one, 4 deep | 12 boxes, 1 deep |
| Steps | 40 | 60 |
| Phases one after another in a step | 4 | 8, and one more for states before the first message |
| Step caption | 140 | 140 written, 1,600 made from messages |
| Sends at once | 6 | 6 |
| Link or message text | 80 | 80 |
| Note text | the part limit | 200 |
| Blocks | none | 4 deep |

The payload's caps are per type, read from `type`, so a tampered flowchart can't use a sequence's limits. `ms` in `payload/story.ts` goes from 600,000 to 900,000 and the event cap from 216 to 432, for sequences only. Tree depth in `payload/sequence.ts` is capped at 8 before anything recurses, because grounds nest too.

### Budgets

| What | At e4d7493 | Limit |
| --- | --- | --- |
| Bootstrap, gzip | 27.7 KB | 35 KiB, 35.8 KB |
| Player | 21.6 KB | sequence is a file of its own from phase 5, at most 12 KB. Colors and shapes together 3 KB |
| Validator | 143.9 KB | 250 KB. The sequence parser adds about 13.5 KB |
| Layout of 60 parts, 100 links, 16 groups | about 28 s CPU for one width, at 60 parts and 90 links | 3 s CPU for both layouts |
| Layout of the largest sequence | new | 100 ms for both layouts |

A page loads the sequence's file only when it has a sequence. The bootstrap's limit isn't raised, and one KB of it stays free for run 3's state marks.

## Phases

Every phase depends on the one before, so ownership only has to be disjoint inside a phase.

### Phase 1: A still sequence, wide and on a phone

Scaffold: 6817b10
Tag: mermaid-run-2-phase-1

Demo: put the shop's messages from [the still mock](https://github.com/steamfield/relay/blob/research-archive/mocks/032/sequence-still.html), without its blocks, in a fence. `npm run diagrams -- demo.md --out out --phone` draws it both ways with one line per message. Remove `%%@relay 1` and open the same file in Read: it still draws.

Before the lanes start, the scaffold adds `@mermaid-js/diagram-sequence` 13.0.0 to `package.json` and the lockfile, the types, the stubs, and `tests/sequence-fixtures.mjs`: one literal `View` with its literal wide and phone `Geometry`, checked by hand against the mock. Where the brief and the fixture differ, the fixture wins. Lanes b, c and d test on those, so none waits for another. `tests/sequence.test.mjs` goes from Markdown to a figure, fails in the scaffold and passes when all four land. The scaffold also updates `Architecture.md`.

Test cases:
- Three participants and five messages draw in source order, with text above each line and names in one row.
- A participant that is only named in a message gets a column where it first appears.
- `actor`, `database`, `queue`, `entity`, `collections`, `boundary` and `control` get the drawings in the sequence plan's table.
- Each of the 26 arrows has the right end on the right side, and a solid or dotted line.
- A dotted message is ordinary ink and the legend says "reply". Only an open `-)` is pink and says "without waiting". A cross has no legend entry.
- A message to itself is a loop on the right of the line. On the last column the drawing gets wider for it.
- `autonumber`, `autonumber 10 5` and `autonumber off` number the right messages.
- Two messages from A to B have two IDs and two lines.
- A drawing over 640 px repeats the names at the bottom, and a screen reader hears them once.
- At 328 px: three participants, five with long names, and seven. Nothing overlaps, no text is under 12 px, and only seven scrolls.
- Eighty characters without a space wrap. Text wraps before a column passes its limit.
- `A->>B: hi %%@step x` keeps the whole text.
- Two messages on one line, split by `;`, each point at their own range.
- `participant Long name as L` draws what Mermaid reads, a part called "Long name as L", and warns at that line.
- Only a header, or only participants, draws names and lines, or gives an error if there are none.
- 13 participants, 61 messages and 81 characters: an error at the first token over when marked, a warning and the source when not.
- A block, a note or a box is `E_UNSUPPORTED` at its keyword for now.
- `accTitle` and `accDescr` reach the figure's label and description.
- A scene that sends to a missing participant, or whose message misses its lifeline, is refused.
- The five pinned documents publish the same bytes.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/source/mermaid/sequence.ts, src/source/mermaid/sequence-text.ts, src/source/mermaid/parse.ts, src/source/mermaid/preamble.ts, src/source/scanner.mjs, src/source/selection.mjs, src/source/graph.mjs, src/source/parse.ts, Language.md, tests/sequence-source-regressions.test.mjs | contracts, src/source/mermaid/flowchart.ts, src/source/mermaid/labels.ts | tests/sequence-source.test.mjs, tests/source.test.mjs, tests/mermaid.test.mjs, tests/mermaid-cases.test.mjs | opus | merged | deliver/mermaid-run-2-1a | source tests pass |
| b | M | src/layout/sequence.ts, src/layout/sequence-columns.ts, src/layout/place.ts, src/layout/input.ts, src/core/prepare.ts, tests/sequence-layout-regressions.test.mjs | contracts, src/layout/type.mjs, src/layout/measure.mjs | tests/sequence-layout.test.mjs, tests/layout.test.mjs, tests/fit.test.mjs | opus | merged | deliver/mermaid-run-2-1b | layout tests pass |
| c | M | src/render/sequence.ts, src/render/svg.ts, src/render/ends.ts, src/render/glyphs.ts, src/render/legend.ts, src/render/description.ts, src/render/figure.ts, src/render/routes.ts, src/render/window.ts, DESIGN.md, tests/sequence-render-regressions.test.mjs | contracts, src/render/parts.ts | tests/sequence-render.test.mjs, tests/render.test.mjs, tests/link-ends.test.mjs | opus | merged | deliver/mermaid-run-2-1c | render tests pass, compared with the mock |
| d | M | src/payload/, tests/sequence-payload-regressions.test.mjs | contracts, src/outline.ts | tests/sequence-payload.test.mjs, tests/payload.test.mjs, tests/published.test.mjs | opus | merged | deliver/mermaid-run-2-1d | payload tests pass |

#### Lane 1a brief

- Goal: `sequenceDiagram` source becomes a `ParsedView`.
- Interface: `readSequence`, `parseSequence(source)` beside `parseGraph`, and a `diagramType(source)` in `preamble.ts` that replaces `isFlowchart()` in `select()`.
- Behavior:
  - The package exports `parseSequence` from `@mermaid-js/diagram-sequence/language`. It returns `{ model, ast, diagnostics, symbols, statements }`. Take order and ranges from `ast`, kinds and arrows from `model`.
  - The tree has no range for message text. `sequence-text.ts` finds it between the colon and the end of the statement. Read the text from the source with the decoder `labels.ts` uses. Mermaid's model rewrites entities, `#59;` to `&#59;`.
  - `<br/>` is a line break, as in run 1. Front matter and a `title:` line both give the title, and the later one wins as in Mermaid.
  - A redeclared participant takes the later label. IDs can hold spaces, `-`, `.` and `/`. Quote them in repairs with `spelledId`.
  - `commandsAfterGraph` stays for flowcharts. A sequence accepts `%%@relay 1`, then `%%@view`, `%%@summary`, `%%@kind`, `%%@subtitle` and `%%@same`, all before the first message. `%%@step`, `%%@state`, `%%@take` and `%%@poster` are `E_UNSUPPORTED`, "Relay can't play a sequence yet.", until phase 5.
  - `%%@send` and `%%@then` are an error: the message lines already do this. `%%@owner` and `%%@rows` are an error: not supported in a sequence.
  - `participant Long name as L` gives a warning at the statement: "Mermaid reads this as one name." The repair is `participant L as Long name`. Warn only when an `as` is left inside the ID.
  - `select()` turns `E_LIMIT` into a warning for an unmarked fence, as it does for `E_UNSUPPORTED`.
  - Kinds come only from `actor` and `@{ "type": … }`. An unknown type draws a plain part with one `W_IGNORED` at the type.
  - `labels.ts` decodes only `&…;`, so `#59;` has to become `&#59;` before it, without moving a range. `labels.ts` isn't yours: do it in `sequence-text.ts`.
  - `project()` marks a chain of solid links `heavy`. A sequence never has a heavy message.
  - A half head follows the side it is written on: `/|-` is `half-top` at the sender.
- Entry points: `scan`, `select`, `childDeclaration`, `parse`, `toView` (it copies a fixed list of fields, so `type`, `sequence` and `accessible` have to be added), `project`, `refuseOtherDiagram`. `compileDocument` reaches all of them.
- Invalid inputs: an arrow with no colon; an unknown participant type; `create participant D` with no message, which Mermaid accepts without a word; a header in capitals; CRLF; a null character; the `%%@relay` line after a message.
- Mutations: text read from the model; a range that covers the arrow too; `%%@` inside message text taken as a command; an ID counted per pair in either direction.
- Decisions already made: steps come later. The order of columns is Mermaid's.
- Out of scope: blocks, notes, boxes, bars, `create`, `destroy`, `()`, `link`, `rect`. Each is refused at its keyword.
- Done when: the listed tests pass, `npm run check` is clean, and Language.md has the sequence header, participants, arrows and settings.

#### Lane 1b brief

- Goal: a sequence's geometry by arithmetic, with no ELK.
- Interface: `layoutSequence(view, width)`. `place()` calls it when `view.type` is `'sequence'`, with the same `Placement` around it. `messages()` isn't called.
- Behavior, wide (`mocks/032/tools/sequence.mjs` has the numbers):
  - Names are 160 by 48, smaller when many columns need it, 156 and then 150 as in the mocks. Top margin 14, inset 14. Rows are 50 apart. The first row is 8 below the names.
  - Message text is 13 px at weight 600, baseline 10 above its line. Wrapped lines are `messageLine` (16, in `outline.ts`) apart, and the last one keeps that baseline, so the row grows. `label.x` is always the middle of the text, also when it starts at the left. A number and two spaces go before the text and count in its width. Route points end on the lifelines. Drawing stops the line short, where `ends.ts` says.
  - A column gap is 248 between centers, as in the still mock, or more when the widest message that crosses it needs more, found left to right. The first and last names are 32 from the edges. When that is wider than the column, the 32 goes down to 14, then gaps shrink to what their text and names need, then names shrink. A drawing is never stretched to its column. A longer message shares its need over the gaps it spans. Past the column's limit, text wraps before the gap grows.
  - A loop to the same part is 30 wide and 22 high with a radius of 6. Its text starts 8 beyond.
  - A lifeline runs 26 past the last row. When the drawing is taller than 640, `repeat` is set.
- Behavior, phone: 328 wide. Rows are 46 apart, and the first is 12 below the names. Up to three names are 100 by 46 at 13 px in one row, with centers at 53, 163 and 273. A color slips 5 px, not 6. Four are 112 wide with centers at 58, 127, 196 and 265. Five are 100 wide, because three of them share a row, with centers at 53, 108, 163, 218 and 273. Both sit in two rows, 58 apart, with an icon above a name too long to share its line. Six or more sit in 104 px columns with 88 px names, the first at 52, and the drawing is wider than 328. Message text gets the full width above its line. In a scrolling drawing it starts at the left end plus 10, and "to Card provider" goes 18 below.
  - `prepareFitted` asks for one phone width. It doesn't try 480 and 688.
  - `fit` is `fits` or `wide`. A sequence is never turned.
- Entry points: `layout`, `place`, `prepare`, `prepareFitted`, `phoneLayout`, `validateGraph` (caps per type), `fitOf`.
- Invalid inputs: zero messages; one participant; 12 participants at 328 and at 480; a name of 80 characters with no space; a view with `type` and no `sequence`.
- Mutations: a gap measured from the message's own columns only; the loop on the last column cut off; text measured in one line and drawn in two; the phone drawing scaled down.
- Decisions already made: positions are whole pixels and come only from `advances.json`, so two builds give the same bytes.
- Out of scope: blocks, notes, bars, states, step rows. Leave their arrays empty.
- Done when: the listed tests pass, and the shop's messages give the fixture's numbers.

#### Lane 1c brief

- Goal: the geometry becomes Relay's drawing and its text version.
- Interface: `sequence(view, geometry, moment, plates)`, where `moment` is always null in this phase. `drawing()` in `svg.ts` calls it in place of `enclosures` and the link layer.
- Behavior:
  - Participants go through `plate` in `parts.ts`, so color, icon and outline follow the flowchart rules. The person icon is the path in the mock's tool: `M8 1.5a3 3 0 1 1 0 6a3 3 0 1 1 0 -6 M2 15v-1.5a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4V15Z`.
  - Lifelines are 1.25 px in `border`. Messages are 1.5 px. A reply's dash is `4 5`. The open tip is `M-8 -5L0 0L-8 5` at 1.75 px. Half heads are the upper or lower half of the ordinary head as the reader sees it, whichever way the message points. A mark turned around by 180 degrees swaps the two.
  - The pink rule for dotted links that touch a queue (`deferred()` in `routes.ts`) is off in a sequence. Pink is for an `open` end on a one-way message.
  - One `[data-node]`, one `data-route` and one `data-terminal` per participant or message, in order, because the player and explorer require it. The repeated names carry none of those and have `aria-hidden="true"`.
  - A two-way message has a head at both ends.
  - Every message has the mock's dot where it starts, unless a mark is there. On a participant the color shows only as an edge that slips out, in a still too, as in the mocks.
  - `label.lines` never holds the number: the drawing writes it before the first line. In a drawing where `names` is `scroll`, a message over more than one column names its other end below the arrow, "to Card provider", or "from" when it points left. No geometry says so.
  - "message" is in the legend only beside another entry about messages. A dotted message with an open end is "without waiting" and not "reply". A cross reads in the text version as it does for a flowchart.
  - The SVG of a sequence sets `direction="ltr"`, so a right to left page doesn't move its text. A flowchart's bytes don't change.
  - Legend widths are in the mock's tool: "message" 56, "reply" 34, "without waiting" 96. On a phone the legend wraps to 328 and sits outside the scrolling part.
  - The text version lists messages in order with their numbers: "Shop → Bank: Charge $42". `accessible` replaces "System diagram" as the label.
- Entry points: `renderSvg`, `renderFigure`, `figure`, `drawing`, `describe`, `legend`, `windowFor`, the sheet.
- Invalid inputs: message text with `<`, `&` and quotes; right to left text; 60 messages; a drawing with no legend entry.
- Mutations: `data-node` on the repeated row; a reply in pink; the legend saying "reply" with no dotted message; text drawn from Mermaid's rewritten string.
- Decisions already made: DESIGN.md, "Sequence diagrams". A still has its title and no "Step 1 of 4".
- Out of scope: play, blocks, colors from the source.
- Done when: the listed tests pass, and you have looked at the wide and phone drawings beside `sequence-still.html` in light and dark. In DESIGN.md, change "Not built yet" to say what is built.

#### Lane 1d brief

- Goal: the published format can carry any sequence, including fields later phases fill.
- Interface: `sequenceRule`, `sequenceGeometry`, `checkSequence`, wired into `scene.ts`, `geometry.ts` and `views.ts`. The index entry gets `type`.
- Behavior:
  - `type`, `sequence`, `accessible` and the sequence's geometry are optional and refused on a flowchart. `type: 'sequence'` without `sequence` is refused.
  - Every message item names one edge, every edge has one item, and order in `items` is the order of `edges`. Keys are unique. Parts in items exist. A block has 1 to 60 branches, and depth is checked before recursing.
  - Geometry matches: a line per participant, a frame per branch, a note per note item, all inside the drawing. Text in lines equals the text in the view, as `rendered()` does.
  - A route starts and ends on its lifeline's x, on a bar beside it, or on a created part's outline.
  - A bar has the key of the `busy` item that opens it. A frame's `heading.lines` is the author's text without Relay's words before it, and empty for an empty text.
  - Caps come from the limits table, by type.
- Entry points: `encodeScene`, `decodeScene`, `validateScene`, `encodeIndex`, `decodeIndex`.
- Invalid inputs: depth 1,000; a cycle; a getter; an edge named twice; a frame past the drawing; `NaN`; `type: 'flowchart'` written out; an unknown type; a flowchart with 41 links and a story; an empty group label in a flowchart, which only a sequence may have.
- Mutations: caps raised for flowcharts too; depth checked after recursing; `type` written for a flowchart.
- Decisions already made: version stays 1.
- Out of scope: story rules (phase 5), `inside` (phase 3), paint (phase 4).
- Done when: the listed tests pass and `node scripts/bundles.mjs` is under its limits.
- Review: `lane`. It is the published format.

### Phase 2: Everything a sequence can say, and every shape

Scaffold: 6809d54
Tag: mermaid-run-2-phase-2

Demo: `npm run diagrams -- tests/mermaid/sequence-docs.md --out out --phone` draws all 36 sequences in Mermaid's documentation, or names a limit. A fence with all 14 outlines looks like [the shapes sheet](https://github.com/steamfield/relay/blob/research-archive/mocks/032/flowchart-shapes.html). `subgraph one` draws.
Depends on: phase 1

The scaffold adds the new `Part.shape` values in `contract.ts`, `payload/scene.ts` and `outline.ts`'s types, and stubs `sequence-blocks.ts` twice and `outlines.ts`. It copies Mermaid's sequence cases into `tests/mermaid/` with their license, from `packages/diagram-sequence/src/v12-specs` at the 13.0.0 tag, and copies the 36 examples in the documentation at that tag into `sequence-docs.md`. `src/sequence-words.ts` has every word Relay adds: `branchWords`, `farWords`, `endWords` and `unnamedGroup`. Layout measures with them, drawing writes them and the text version says them, so no lane writes its own. `tests/sequence-blocks-fixtures.mjs` is the still mock with its `alt`, by hand, and wins over a brief that differs. `tests/sequence-blocks.test.mjs` goes from source to a scene and compiles all 36 documentation examples. It passes when the lanes have landed.

Geometry of what is new: a frame's `heading` holds only the author's text, and layout wraps it with the words of `branchWords` before the first line. A box is a `Geometry.groups` entry around its names only. A bar's `id` is the key of the `busy` item that opens it. On a wide drawing a created part's box is centered on its message, which ends at the box's side. On a phone the message ends on the part's own line, the box hangs 9 px under it, and the line starts at the message, as in the mock. `create` and `end` come before their message in the items, and `busy` after it. `end` puts its words 14 px right of the cross, or left of it where the last column of a phone has no room, wrapped by layout with `endWords`.

Lanes a to c share no file with d. They would meet in `render/parts.ts` and `layout/measure.mjs`, which d owns and the sequence lanes only call.

Test cases:
- `alt`, `opt`, `loop`, `par`, `critical` and `break` have the labels in the sequence plan's table, with and without text.
- Each branch has its own complete outline. The branches of a block share a width. In a still only the outermost have a ground.
- Blocks four deep fit at 328 px. The fifth is `E_LIMIT` at its keyword.
- An empty first branch, an empty `break` and a block at the end each draw.
- `par_over` draws as `par`.
- Notes left, right, over one and over two. A note on the outermost column widens the drawing. 200 characters wrap, 201 are an error.
- Bars open with `+` and `activate`, close with `-` and `deactivate`, and nest.
- `activate` for a name nobody declared is an error at the name.
- A created part is drawn at its row and its line starts there. An ended one has a cross and "Printer ends".
- A box without a name draws an unnamed frame. Two boxes with one name both draw.
- `box` frames only names. On a staggered phone the legend lists the members.
- `rect` is a ground under its messages. Two nested ones both show.
- `()` draws a small circle where the message meets the line.
- `link` to an https address is in the text version. `javascript:` gives `W_IGNORED`.
- All valid Mermaid sequence cases draw or name their limit.
- Every name `shapeNames()` returns has an outline. An unknown one is Mermaid's own error at the name.
- Text fits inside a slanted part, a circle, a ring and a hexagon at 80 characters.
- A pipe is a queue and takes its color, icon and legend entry.
- A link ends on the outline of each shape, wide and on a phone.
- `subgraph one` and `subgraph "Two words"` draw their title.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/source/mermaid/sequence.ts, src/source/mermaid/sequence-text.ts, src/source/mermaid/sequence-blocks.ts, src/source/mermaid/parse.ts, tests/sequence-blocks-source-regressions.test.mjs, tests/sequence-cases.test.mjs | contracts, src/source/mermaid/labels.ts | tests/sequence-blocks-source.test.mjs, tests/sequence-cases.test.mjs, tests/sequence-source.test.mjs | opus | merged | deliver/mermaid-run-2-2a | every Mermaid case parses or names a limit |
| b | M | src/layout/sequence.ts, src/layout/sequence-blocks.ts, src/layout/sequence-columns.ts, tests/sequence-blocks-layout-regressions.test.mjs, tests/sequence-layout-regressions.test.mjs | contracts, src/layout/type.mjs | tests/sequence-blocks-layout.test.mjs, tests/sequence-layout.test.mjs | opus | merged | deliver/mermaid-run-2-2b | layout tests pass |
| c | M | src/render/sequence.ts, src/render/sequence-blocks.ts, src/render/legend.ts, src/render/description.ts, src/render/svg.ts, src/payload/sequence.ts, src/payload/sequence-geometry.ts, src/payload/geometry.ts, DESIGN.md, tests/sequence-blocks-render-regressions.test.mjs | contracts, src/render/parts.ts | tests/sequence-blocks-render.test.mjs, tests/sequence-blocks-payload.test.mjs, tests/sequence-render.test.mjs, tests/sequence-payload.test.mjs | opus | merged | deliver/mermaid-run-2-2c | render tests pass, compared with the mocks |
| d | M | src/source/mermaid/flowchart.ts, src/source/mermaid/parts.ts, src/source/mermaid/shapes.ts, src/outline.ts, src/layout/measure.mjs, src/layout/type.mjs, src/layout/input.ts, src/layout/terminals.mjs, src/layout/layout.mjs, src/render/parts.ts, src/render/outlines.ts, Language.md, docs/author-guide.md, src/source/parse.ts, tests/shapes-regressions.test.mjs, tests/outlines.test.mjs, tests/mermaid.test.mjs, tests/source.test.mjs, tests/markdown.test.mjs | contracts | tests/shapes.test.mjs, tests/layout.test.mjs, tests/published.test.mjs | opus | merged | deliver/mermaid-run-2-2d | shape tests pass, compared with the mock |

#### Lane 2a brief

- Goal: every sequence statement becomes a `SequenceItem`, a group, a link in the text, or a warning.
- Interface: `readSequence` returns the full tree. `sequence-blocks.ts` reads one fragment, note, box or rect.
- Behavior:
  - In the tree, the statements of a fragment's first branch are its direct children. Later branches are `Section` nodes. The first label has no range, so find it in the source after the keyword.
  - Mermaid checks some of this for us: a note over three parts, `deactivate` of an idle one, and a destroyed part with no message are errors. Keep its message and range. `SEQUENCE_AFTER_DESTROY` is a warning and stays one.
  - Mermaid says nothing when `activate Z` names nobody, or when `create participant D` has no message. Both are `E_REFERENCE` at the name.
  - `()` can't be followed by `+`, because Mermaid refuses it. It opens no bar. Mermaid starts one that nothing can end, `deactivate` after it is an error, and an unended bar isn't drawn there.
  - `box` colors and `rect` colors are read and checked. Until phase 4 draws them, each kind gives one `W_IGNORED`.
  - A box's ID is its name when no other box or participant has it. Mermaid takes a box with no name and two with the same one, and numbers them. Those get `box-1`, `box-2` and so on, skipping names in use, and are marked `generated` like a flowchart's unnamed group. The label stays what the author wrote, and is empty for an unnamed box. The text version calls that one "Unnamed group".
  - `link` and `links` go to `Sequence.links` when the address is http, https, mailto or relative. `properties` and `details` are `W_IGNORED`.
- Entry points: `readSequence`, and `toView`, which already copies `sequence`.
- Invalid inputs: `create` with a message to itself; two branches that each create a part, where a message in one reaches the part from the other (Mermaid accepts it, and so does Relay); `end` missing; `else` in an `opt`; `rect` with `url(...)`.
- Mutations: the first branch lost; branch text taken from the model; depth counted with `rect` in it.
- Decisions already made: the mapping table and the limits in the sequence plan.
- Out of scope: `%%@take`, steps, drawing.
- `tests/sequence-cases.test.mjs` lets a valid case end in `E_UNSUPPORTED`, because the tests came first. At the end, replace that with the list of cases that still do and why.
- Done when: the listed tests pass. Log how many of Mermaid's cases draw, and the reason for each that doesn't.

#### Lane 2b brief

- Goal: rows and rectangles for everything 2a can produce, tested on literal views.
- Behavior, from the mocks' generator:
  - Branches are 14 apart, 22 before the first. The label is at +14, +21. Its heading takes 28, the bottom 20, and 6 follow the block. Nested frames are inset 12 wide and 6 on a phone. A frame reaches 74 past its outermost lines, or as far as a created part, the text beside a loop or a note in it needs, and never outside the drawing. A note beside the outermost column widens a wide drawing and wraps inside a phone's. On a phone it fills the column.
  - A note is `16 + 18n` high with 12 padding, a 12 fold and a 14 gap.
  - A bar is 8 wide. A nested one moves 4 to the right.
  - A created part sits at its row, and the row is as high as the part. An ended line stops at its last message.
  - A bar nobody closes ends with its line.
  - A box on a staggered phone keeps its entry in `groups` and moves nothing, because the legend lists its members.
  - A box frame is 8 left, 14 right and 44 taller than its names, less on a phone where that would leave the drawing or touch the next name. The names start 40 down, and the first row is 28 below them.
  - A long label wraps inside its frame.
- Entry points: `layoutSequence` for both widths.
- Invalid inputs: a block with only a note; a note wider than the drawing; a part created on the last row; a bar never closed; a box of one; a part created inside a block on a phone.
- Mutations: branch widths measured one by one; a note's height at one line; the ended line running to the bottom.
- Decisions already made: `par` branches stay stacked.
- Out of scope: state labels and step rows.
- Done when: the listed tests pass, and 12 participants, 60 messages and blocks four deep lay out at both widths in under 100 ms.

#### Lane 2c brief

- Goal: those rectangles look like the mocks, and the text version says the same.
- Behavior:
  - A frame is a complete hairline outline with radius 7. The outermost has the ground, offset 9 wide and 6 on a phone. The label covers its line by 16. Nothing divides or brackets.
  - A `rect` ground has radius 4 and no outline. Notes use the note drawing from run 1 at 12 px or more.
  - A cross at the end of a line is 12 px with "Printer ends" 14 to its right. "busy" is in the legend when there is a bar.
  - In the text version a block is a nested list headed by its label, and notes are in order between messages. Links from `Sequence.links` come after.
  - The published format changes in four places. A bar sits on its own participant's line, moved 4 for each open one, and is 8 wide. Only the message that creates a part ends on its outline. With small names it ends on the part's line, which then starts 9 above the part, and only a created part's line may. A line with a cross ends at that participant's last message. A box without a name has a `headingWidth` of 0.
  - A new number in the contract needs asking first.
- Entry points: `drawing`, `describe`, `legend`, `renderSvg`, the sheet.
- Invalid inputs: a label with markup in it; a link label with quotes; a block with no text in any branch.
- Mutations: a ground on nested blocks; the label words changed for a loop; a box drawn as a full-height frame.
- Decisions already made: the label table. The author's text is never changed.
- Out of scope: "not this time", colors from the source.
- Done when: the listed tests pass and the drawings match `sequence-together.html` and `sequence-long.html`, wide, phone, light and dark.

#### Lane 2d brief

- Goal: every Mermaid shape name draws as one of 14 outlines with its text inside, and `subgraph one` draws.
- Interface: `outlines.ts` returns the path of a shape for a width and a height. `onOutline` in `outline.ts` is the same shape as numbers, for the payload.
- Behavior:
  - First: `subgraph one` has the ID and title `one`. Mermaid's title range there is the ID's range. `subgraph Some title` gets a generated ID, and the parsed group is marked `generated`, which `toView` drops. Lane 3a refuses to open or rename it.
  - Names come from the table in the flowchart plan. `shapeNames()` in the parser is the full list. A test fails when Mermaid adds a name we don't map.
  - Sizes from the mock: pill radius `h/2`, slanted 16, hexagon 16, stacked sheets 5, framed inset 5 with radius 2, ring 5 inside, note fold 12. Names are centered in pill, diamond, slanted, circle, ring and hexagon.
  - Both leanings and both trapezoids draw as the one slanted outline.
  - A circle and a hexagon need their own measuring rule, as `slope` does for the diamond. A circle with a long name grows. It never shrinks its text.
  - `validateGraph` in `layout/input.ts` lists the shapes it takes. Read the list from `outline.ts`, so there is one.
  - `finish()` in `terminals.mjs` moves a link's end onto the outline for diamonds only. Do it for every outline that isn't its box, along the link's own direction, also when several links share a side and none is in the middle.
  - `pipe` has the job `later` without a `%%@kind`, and the queue icon. The rest stay plain.
  - `icon` and `img` draw a rectangle with the label and give `W_IGNORED`.
- Entry points: `readPart`, `readShapeData`, `readGroupHeader`, `job`, `outline`, `offset`, `plate`, `onlyName`, `naturalWidth`, `measure`, `onOutline`, `terminals.mjs`, `decisions.mjs` and `legend.ts` (calls `job`, no change needed).
- Invalid inputs: `((( )))` with 80 characters; a ring with a state, rows and an owner; a second mention with another shape; `@{ shape: }`.
- Mutations: a pipe that is a store; text measured on the bounding box of a circle; a link ending in the empty corner of a slanted part.
- Decisions already made: today's outlines don't move by a pixel. A circle and a ring stay round when their row or their links need more height: `layout.mjs` centers them in the row, or grows both sides. A name the table leaves open gets the outline of the closest thing it means, and all its aliases get the same one. A wrong name in `@{ shape }` is an error at the name, not at the block. `%%@rows` stays limited to the parts that take it today.
- Tests that change with the behavior, and only in these rows: the hexagon, `bolt`, quoted list, Windows line ending and count rows in `mermaid.test.mjs`; the group without an ID and the emoji in `source.test.mjs`; `a{{team@dev}}` and `subgraph API Gateway` in `markdown.test.mjs`; `bolt` and `icon` in `outlines.test.mjs`. The lane updates them.
- Out of scope: nested groups, colors.
- Done when: the listed tests pass, the sheet matches the mock, and the author guide has the full table.
- Review: `lane`. Its outline rules decide which published geometry is accepted.

### Phase 3: Any diagram inside any other, and nested groups

Demo: open the checkout document from [the sequence plan](sequence.md#how-its-written), without its steps, states and `%%@take`, in Read. Those are phase 5. The Payments part says "5 messages". Open it and go Back. Rename Payments in VS Code and both fences change. A flowchart with groups four deep fits a phone.
Depends on: phase 2
Scaffold: 8ea0337
Tag: mermaid-run-2-phase-3

The scaffold does one mechanical change alone, because it crosses every module: `inside: number` becomes `Inside | null`. The places are `contract.ts` (`heading`), `source/graph.mjs`, `markdown/views.mjs` (`attach`), `markdown/document.ts` (`viewIndex`), `payload/views.ts` and `scene.ts`, `layout/{input.ts,type.mjs,measure.mjs,layout.mjs}`, `render/{parts,description}.ts`, `publish/prepare.ts` (`prune` and the index), `explorer/targets.ts`, `player/controls.ts` and `author/rename.ts`. The pinned documents prove the bytes stay. It also adds `self`, `Group.parent` and `Group.direction`, and lets a link end on a group in the types. A new `src/groups.ts` has what every module asks about groups: `groupsAround`, `partsWithin`, `neighborsOf` (the one rule for what is outside an opened part or group), `linkEnds(view)` (the parts and groups a link or a send can end on, with their names) and `stateTargets(view)` (parts only). Lane c has `scanner.mjs` pass the last two to `parseCommands`, which gets only the parts today. `contentsOf(view)` in `src/parts.ts` is the one place that counts what a view holds. `tests/nested-fixtures.mjs` has a finished diagram with groups in groups, written by hand. The lane that writes tests for 3a adds `tests/diagram-types.mjs`, a list with one entry per type: a source to open from, a source to put inside, the ID to open and the words to expect. `tests/any-inside-any.test.mjs` runs every pair. Runs 3 and 4 add an entry each and no test code. The other three lanes each get their test files first, written by the other provider.

Test cases:
- Every type opens every type, through the table: parse, publish, decode, open, Back, rename, `%%@same`.
- Flowchart to sequence to flowchart, three levels, by click and by address.
- A participant with the opened part's ID is that part: solid, not openable, renamed with it.
- In a sequence inside a group, a participant called `api` is the `api` in that group.
- A participant that matches a neighbor is dashed.
- A sequence with no new parts opens, and says "1 message" or "6 messages". One with no messages is refused.
- A flowchart that shows only neighbors is still refused.
- A box with a name of its own opens, as a group does. `%%@view` or a rename on an unnamed or repeated one is an error that says to give it its own name.
- `Payments` renamed to `API Gateway` is spelled right in the flowchart and the sequence. A name one of them can't hold is an error that says which diagram, and neither changes.
- `%%@view` or a rename on a group with a generated ID is an error that says to write `subgraph id[Title]`.
- A tampered index is refused: a `self` part in a flowchart, a wrong count, a wrong type.
- Groups two, three and four deep draw wide and at 328 px. Five is `E_LIMIT` at the group.
- Only the outermost group has a ground.
- A link to a group ends on its outline, from outside and from a part in it.
- `%%@send shop -> backend` travels there. `%%@state backend waiting` is an error, because state belongs to parts.
- A labeled send from one group to another publishes, decodes, plays and stays in view on a phone, with the group's name in the transcript.
- `direction TB` in a group is followed when no link crosses its edge, and otherwise ignored as in Mermaid.
- A part listed in two groups stays in the first, with a warning at the second.
- An empty group is an error at its name.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/markdown/views.mjs, src/markdown/same.mjs, src/markdown/document.ts, src/publish/prepare.ts, src/author/rename.ts, src/author/mentions.ts, src/author/summary.ts, src/author/describe.ts, src/source/mermaid/ids.ts, docs/large-systems.md, tests/inside-regressions.test.mjs | contracts, src/paths.ts | tests/inside.test.mjs, tests/rename.test.mjs, tests/same.test.mjs, tests/author.test.mjs, tests/markdown.test.mjs | opus | merged | deliver/mermaid-run-2-3a | view, rename and summary tests pass |
| b | M | src/payload/, src/explorer/, src/player/index.ts, src/player/controls.ts, Product.md, tests/inside-payload-regressions.test.mjs | contracts, src/render/parts.ts | tests/inside-payload.test.mjs, tests/explorer.test.mjs, tests/payload.test.mjs, tests/published.test.mjs | opus | merged | deliver/mermaid-run-2-3b | payload and explorer tests pass |
| c | M | src/render/sequence.ts, src/render/sequence-blocks.ts, src/render/legend.ts, tests/mermaid.test.mjs, src/source/mermaid/flowchart.ts, src/source/mermaid/groups.ts, src/source/graph.mjs, src/source/scanner.mjs, src/source/commands.mjs, src/story/, src/render/svg.ts, src/render/parts.ts, src/render/routes.ts, src/render/description.ts, Language.md, DESIGN.md, tests/source.test.mjs, tests/nested-groups-regressions.test.mjs | contracts, src/links.ts, src/groups.ts | tests/nested-groups.test.mjs, tests/render.test.mjs, tests/story.test.mjs, tests/mermaid-cases.test.mjs | opus | merged | deliver/mermaid-run-2-3c | group source and render tests pass |
| d | M | src/layout/, src/outline.ts, tests/nested-layout-regressions.test.mjs | contracts | tests/nested-layout.test.mjs, tests/layout.test.mjs, tests/fit.test.mjs, tests/sequence-layout.test.mjs | opus | merged | deliver/mermaid-run-2-3d | layout tests pass |

#### Lane 3a brief

- Goal: a view path means the same whatever type is on either side.
- Behavior:
  - `attach()` sets `self` on a participant with the opened part's ID. For an opened group, each participant with a member's ID gets it too. Only sequences do this. In a flowchart inside Payments, a part called `payments` stays what it is today.
  - The count is `messages` for a sequence and local parts for a flowchart. The least is one. Each type says its own count in one function, so run 3 adds a case.
  - `mentionsIn` ties a `self` part to the original, as it does for `outside`. Its test for "is this a command" is `range.start >= actions[0]`, which is wrong when commands sit between messages. Look the range up in `view.actions`.
  - `sourceOf`, `original` in `same.mjs`, and `meaningOf` treat `self` like a neighbor's copy. `%%@same` to the opened part keeps its own error.
  - `resolve()` and `renamePart` refuse a group or box marked `generated`.
  - A box, and `subgraph one`, has its ID as its label. Renaming one changes both, so `meaningOf` compares the label as an ID when it is one. Today the rename is refused with an `E_CONFLICT` that says something else.
  - `refusal()` in `source/mermaid/ids.ts` knows only flowchart IDs. Give it the diagram's type. For a sequence, parse `participant <name>` and a message from and to it with Mermaid, and check that the same name comes back each time: `note` and `a+b` pass the first and break the second. A flowchart can't hold `API Gateway`, so that rename is refused when one of the diagrams is a flowchart.
  - A participant with the opened group's own ID is `self` too. A `self` part isn't counted again in the document's total. Opening one with `%%@view` is `E_REFERENCE`. `renamePart` asks for every diagram it would edit before it edits one, and spells the name in each diagram's own way.
  - The summary has `messages` for a sequence, and `describe` writes "3 parts, 5 messages".
- Entry points: `compileDocument`, `renamePart`, `partAt`, `summarize`, `describe`, `checkMarkdown`, `prepareDocument`, the VS Code worker through `partAt`.
- Invalid inputs: `%%@view` into a `self` part; a group and a participant with the same ID; a renamed ID that hits a member of the opened group; a parent that failed to lay out.
- Mutations: `self` treated as `outside`; group members left out; a count of participants; a rename that changes one of the two fences.
- Decisions already made: the three rules in the sequence plan.
- Out of scope: embeds, the payload.
- Done when: the listed tests pass.
- Review: `lane`. It changes the exported `ViewSummary` and what rename accepts.

#### Lane 3b brief

- Goal: published pages carry and check the new links between views, and the explorer opens them.
- Behavior:
  - `views.ts` reads a bare number as a flowchart's count and an object as any other type. The scaffold did this. It also takes `{ type: 'flowchart' }`, because a scene in memory has it and the same rule reads both. The encoder always writes the number. The count is checked against the inner view: messages or local parts. The rule "needs a local part" becomes "a count of at least one".
  - `self` is allowed only in a sequence, on the opened part or a member of the opened group, and never opens.
  - `parent` names another group, with no cycle, at most four levels. A part is in one group. A link can end on a group, and its route ends on that group's outline.
  - `payload/story.ts` takes a transfer that ends on a group. `checkFocus` requires both ends in `focus.nodes` today. A group's end passes when all its parts are there.
  - `boundary()` counts a link to the opened group itself and to a group around it. Follow what `neighbors()` in `views.mjs` does. Both use `neighborsOf` in `src/groups.ts`.
  - The explorer finds the button by `insideText`. Focus goes back to the part that was opened. A box can be in the legend instead of on a frame, with its text on several lines, so the button goes over the first line of the one `data-group` element.
- Entry points: `encodeIndex`, `decodeIndex`, `validateScene`, `mountExplorer`, `resolve` in `targets.ts`, `targets` in `player/index.ts`, the walkthrough's part list.
- Invalid inputs: a parent cycle; a link from a group to itself; a group with no parts and no groups; a sequence whose `self` part also has `inside`.
- Mutations: the bare number dropped, which changes published bytes; the count checked by parts for every type.
- Out of scope: play, embeds.
- Done when: the listed tests and `node scripts/bundles.mjs` pass. Add "any type inside any other" to Product.md.
- Review: `lane`. It is the published format.

#### Lane 3c brief

- Goal: nested groups and links to groups from source to drawing.
- Behavior:
  - Mermaid's `model.subgraphs` is innermost first and its members are reversed. Take the order from the tree and membership from the model: `a --> two` inside `one` puts `two` in `one`, and a part named in an outer and an inner group is in the inner one, without a warning.
  - `g --> g` on a group is `E_UNSUPPORTED` at the link. `g[Other]` for a group keeps the title its `subgraph` line gives it, as Mermaid does, with `W_IGNORED` at the text.
  - A participant or a box can open. A small name on a phone has a last line with `insideText`, in the color and with the thicker outline a flowchart part has, and no icon. Its baseline is 10 px above the name's lower edge. A box writes `heading(group)`. Each box has exactly one `data-group` element: its frame, or its legend entry when the frame has no name (staggered names, or `listed`).
  - A group used in a link, or named by `style`, also appears in `model.vertices`. Don't draw it as a part. `tests/mermaid-cases.test.mjs` compares parts with vertices, so take groups out there.
  - Story sends accept a group at either end. `%%@state`, `%%@owner`, `%%@rows` and `%%@kind` don't.
  - `neighborhood()` for a send to a group puts all the group's parts in `focus.nodes`. A focused route may end on a group when every part in it, at any depth, is focused. Lane b's `checkFocus` holds the same rule.
  - In a drawing with groups in groups, headings are 14 px at +12, +21. Any other drawing keeps its 13 px, and its bytes. Only the outermost ground prints. `ground()` counts all parts inside, at any depth.
  - The text version nests groups as lists.
- Entry points: `readFlowchart`, `project`, `components`, `emphasis`, `parseCommands`, `account`, `enclosures`, `describe`, `names`.
- Invalid inputs: a group that contains itself by name; a link from a part to the group it is in; a group with only groups; `direction XX`; `%%@send` between a group and its own part.
- Mutations: a group's vertex drawn as a part; a ground on every level; a member of an inner group listed in both.
- Out of scope: layout, author colors.
- Done when: the listed tests pass on literal geometry, and the drawings match `flowchart-groups.html` when the phase is merged.

#### Lane 3d brief

- Goal: nested groups lay out wide and on a phone, and links reach a group's outline.
- Behavior:
  - Wide: `nest()` builds the tree. 24 px between levels and 40 per heading. `project()` already visits children at any depth, and its lookup of `edge.container` needs no change.
  - A link to a group uses a port on the group. A link from a part to a group around it needs its own rule: ELK routes it through the inside to the far edge. Route it from the part straight to the nearest edge.
  - A group with its own `direction` needs `elk.hierarchyHandling: SEPARATE_CHILDREN`, its own algorithm options, and its links inside it. With `INCLUDE_CHILDREN`, ELK ignores the direction. That's why the rule is "no link crosses its edge".
  - `messages()` in `layout/messages.ts` finds names among parts only. Take them from `linkEnds`, so a labeled send to a group gets its note.
  - A small name in a sequence that opens something gets 18 px more for its last line, which `insideText` has to fit in at 13 px, or the names get wider. All names in the row grow together. A box's heading is `heading(group)`, also when `nameGroups` decides whether it fits.
  - Phone: 8 px per level and 32 per heading, so the outlines are 316, 300, 284 and 232 or wider. `stack.mjs` keeps a group's parts together at every level.
  - Dense graphs with groups fail today with "needs more room near its terminal", at 24 parts and 40 links on a random graph. Find the cause here. A drawing that can't fit in its own direction may fall back to the column, never to a failure that hides it.
- Entry points: `arrange`, `engine.mjs`, `project`, `stack`, `trace`, `verify`, `terminals`, `clearance`, `fitOf`, `orient`, `validateGraph`.
- Invalid inputs: 6 groups, 4 deep, at 288 px; a heading wider than its group; two links between the same two groups.
- Mutations: a member placed outside an inner group; a link to a group ending on its first part; direction applied when a link crosses.
- Decisions already made: drawings without nested groups don't move by a pixel.
- Out of scope: more than 24 parts (phase 5).
- Done when: the listed tests pass. Test 50 seeded random graphs with groups for overlaps and failures. Give the seeds in the test.

### Phase 4: Author colors, web links, longer links and diagrams inside a fence

Tag: mermaid-run-2-phase-4
Demo: paste [the colors mock's](https://github.com/steamfield/relay/blob/research-archive/mocks/032/colors.html) source in Playground: the red part is explained in the legend, and in a story it still turns amber when it waits. Paste a flowchart with `mermaid pay["Payments"] { … }` and open it.
Depends on: phase 3

The scaffold gives `ParsedView` a `fence: Span` beside `range`, which becomes the view's own body. For a view that isn't embedded, both keep today's value. It moves every caller that uses `range.start` to find a fence: `replaceFences` in `publish/remark.ts`, `finding` in `publish/checks.ts`, `resolved` in `markdown/document.ts`, `fencesOf`, `verify` and `changedView` in `author/rename.ts`, `reader/session.ts`, `apps/web/read/index.mjs`, `apps/web/playground/{index,source}.mjs` and `apps/vscode/src/worker.mjs`. `PreparedView` gets `fence` too, which `publish/prepare.ts` fills, because the reader only sees prepared views. In `reader/prose.mjs` the map from line to HTML is keyed by the fence, and the first view of a fence wins, so an embedded view can't blank its own root. It adds `ParsedView.notes: string[]`, sentences `describe` prints that aren't warnings. It adds `Paint`, wires calls to `readStyles`, `readClicks` and `readEmbeds` into `flowchart.ts` and `sequence.ts`, and stubs them, so lanes a and c don't meet there. It adds `Edge.length` and `View.spacers`, carries them through `project()` and `toView()`, and leaves both out of what is published. Lane d owns `flowchart.ts` after that. Lane c would also meet a in `source/commands.mjs`, and doesn't touch it.

As the scaffold has it, which differs in places from what was first planned here:

```ts
// contract.ts: Shade, Paint, WrittenColor, Authored and Styles. Styles.links is keyed by link ID.
// source/mermaid/styles.ts
export function readStyles(tree: Tree, source: string, ignored: Ignored): WrittenStyles   // links by Mermaid's number, and `classes`
/** Called by `project()`. Moves ranges through the block, gives links their IDs, joins the legend to its classes. */
export function placeStyles(written, edges, legend: LegendLine[], locate): { styles?: Styles; notes: string[] }
// source/mermaid/clicks.ts. `Ignored` is Map<kind, Span[]>, and both readers add to one.
export function readClicks(tree: Tree, source: string, ignored: Ignored): Map<string, string>
export function ignoredWarnings(ignored: Ignored): Diagnostic[]
// source/mermaid/embeds.ts. One statement at a time, because its part takes its place in the graph.
export function readEmbed(statement, source: string, locate: Locate): Embed   // Named & { body: Range }
// color/author.ts
export interface HostColors { palette: Palette; swatches: Record<string, Shade> }
export function readable(paint, of: 'part' | 'group' | 'link', place: 'plain' | 'story', palette): { paint; swaps }
export function paintScene(scene, colors: HostColors): { scene; warnings; notes: string[] }
export function repainted(scene, colors?: HostColors): { scene; warnings }
// color/roles.ts: Colors.swatches, ownSwatches, and `finish` returns `swatches` too
```

`graph.embeds` from `scan()` has each embedded body for `select()`. A sequence's colors go into `graph.styles`, `grounds` by the key of the item. `parseCommands` gets the classes as its last argument. In a sequence, which has no classes, `%%@legend` names the color word a box or `rect` was given. `describe` prints notes as `file:line note sentence`, from `ParsedView.notes` and from `paintScene`.

A shape with an author color is written `fill="#f4a6a0" data-fill="own"`, with `--own` and `--own-dark` in its `style`. `figure.css` gets fixed rules for `own` in the dark theme and on an `auto` page. A host that strips `style` still shows the light color, as with a palette.

Colors stay as written until the host's palette is known, because paper and swatches come from it. `prepareFitted` paints every scene, with Relay's colors or the ones `prepareDocument` was given, and keeps `styles` in memory beside the paint. `renderSvg` and `renderFigure` go through `repainted`: with `colors` they paint again, and without them they keep the paint and take `styles` off. `renderSheet` has to do the same with its own colors (lane b). The encoder refuses `styles`, so a host that forgets the call fails a test and publishes nothing wrong.

Test cases:
- `classDef default`, a class and `style` on one part: the later in that list wins, property by property.
- `linkStyle 0`, `linkStyle 0,2`, `linkStyle default` and a class on a link ID color the line and its ends.
- A color on a group changes its ground and outline.
- `linkStyle 2` after a `~~~` colors the link Mermaid colors.
- `a ---> b` and `a ----> b` put `b` one and two rows further away. A longer one counts as `---->`. `~~~` places a part and draws nothing, and its ends aren't neighbors of each other.
- White on dark red stays white in a still and turns to ink in a story, with one warning.
- `stroke:#333` keeps its color in light and gets Relay's line in dark, with a warning that says dark.
- `%%@legend broken "Down right now"` adds a row. A class with no legend is a note in `check`.
- A red store no longer counts for "keeps data". A colored part that waits turns amber.
- `:::red` and `:::green` work with no `classDef`. A team's swatch replaces ours, and an author's `classDef` replaces both.
- `box` and `rect` in a sequence have their color.
- `url(...)` and `var(...)` are refused in the source, in options and in published data.
- `fill:#ff000080` mixes with the host's own paper, and gives two results on two palettes. A sheet with other colors than its document resolves both the color and the swatch again.
- `stroke-width`, `stroke-dasharray`, fonts and themes: one `W_IGNORED` each, with the lines.
- `click a "https://…"` makes the name a link that works without scripts. On a part that opens, opening wins and the link is in the text.
- `javascript:` in any case, with entities or with a tab in it, never reaches the page.
- An embedded sequence in a flowchart, and an embedded flowchart in that flowchart: four levels open, the fifth is `E_LIMIT`.
- An error in an embedded body points at the outer document's line.
- A part with both an embed and a fence is an error at the second.
- Two pasted files with no `%%@view` have the roots `diagram` and `diagram-2`, and both open.
- `%%@` in an embedded body without `%%@relay 1` outside is an error that says so. A marker only inside doesn't mark the outer diagram.
- A fence with three embedded views is replaced once by the remark plugin.
- In Read, pasting a diagram with no `%%@view` above another moves the second to `diagram-2`, and its links and address follow.
- An embedded view that is broken, beside one that works: Read draws the root and the working one and shows the error at its line. Remark in strict mode fails with the same range.
- Renaming a part in an embedded body changes only the right ranges.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/source/mermaid/styles.ts, src/source/mermaid/clicks.ts, src/source/mermaid/sequence-menus.ts, src/source/mermaid/preamble.ts, src/address.ts, src/source/arguments.mjs, src/source/commands.mjs, src/color/roles.ts, src/source/mermaid/sequence-blocks.ts, src/publish/options.ts, Language.md, docs/install.md, tests/author-colors-source-regressions.test.mjs | contracts, src/color/value.ts | tests/author-colors-source.test.mjs, tests/color-roles.test.mjs, tests/team-colors.test.mjs, tests/clicks.test.mjs | codex | merged | deliver/mermaid-run-2-4a | source and option tests pass |
| b | M | src/color/author.ts, src/render/, src/payload/, src/publish/prepare.ts, src/author/sheet.ts, scripts/styles.mjs, DESIGN.md, tests/author-colors-render-regressions.test.mjs | contracts, src/color/derive.ts | tests/author-colors-render.test.mjs, tests/author-colors-payload.test.mjs, tests/render.test.mjs, tests/payload.test.mjs, tests/playing-colors.test.mjs, tests/published.test.mjs | codex | merged | deliver/mermaid-run-2-4b | render and payload tests pass, compared with the mock |
| c | M | src/source/mermaid/embeds.ts, src/source/scanner.mjs, src/source/selection.mjs, src/markdown/, src/reader/, src/publish/remark.ts, src/publish/checks.ts, src/author/rename.ts, src/author/mentions.ts, docs/large-systems.md, tests/embeds-regressions.test.mjs | contracts, src/source/mermaid/parse.ts | tests/embeds.test.mjs, tests/embeds-publish.test.mjs, tests/markdown.test.mjs, tests/rename.test.mjs, tests/publish.test.mjs, tests/any-inside-any.test.mjs | codex | merged | deliver/mermaid-run-2-4c | embed tests pass |
| d | S | src/source/mermaid/flowchart.ts, src/source/mermaid/connectors.ts, src/layout/engine.mjs, src/layout/layout.mjs, src/layout/input.ts, src/core/prepare.ts, docs/author-guide.md, tests/longer-links-regressions.test.mjs | contracts, src/layout/stack.mjs | tests/longer-links.test.mjs, tests/layout.test.mjs, tests/published.test.mjs | codex | merged | deliver/mermaid-run-2-4d | longer and invisible links place parts as Mermaid does |

#### Lane 4a brief

- Goal: Mermaid's style statements, web links and the team's named colors become checked values.
- Behavior:
  - Mermaid gives raw strings (`vertices[].styles`, `classes[].styles`) and a range for the whole statement only. Scan the statement in the source for the property a warning is about, so the range is the exact token. Mermaid adds `fill:none` to link styles by itself. Read what the author wrote.
  - Colors go through `readColor`. One it can't read is `E_SYNTAX` at the value. `url()`, `var()` and gradients can't be read.
  - Box and `rect` colors, which lane 2a read and warned about, now go into `Styles`, with their range.
  - `linkStyle 5` past the last link is Mermaid's error. `style` for an unknown part is its warning. A class nobody defined gives nothing in Mermaid. Here it can be a swatch, so keep the name and its range in `Authored.swatch`.
  - `%%@legend name "Words"` takes up to 60 characters. An unknown class is `E_REFERENCE`. Two lines for one class are `E_CONFLICT`. It works in a sequence.
  - `swatches`: up to 24 names, each `{ light, dark }`. An error has the location `colors.swatches.broken.dark`.
  - `click`: http, https, mailto and relative addresses are kept, checked with `URL` after decoding, never with a prefix test. Others are `E_UNSUPPORTED` at the address. A callback is `W_IGNORED`. Mermaid is silent when `click zz` names nobody. Relay gives `E_REFERENCE`. It also adds a class called `clickable`, which isn't the author's.
  - All `W_IGNORED` of a diagram go through one list in `clicks.ts`, grouped by kind.
- Entry points: `readStyles`, `readClicks`, `argumentsFor`, `parseCommands`, `finish`, `options`, `readOptions`. The option reaches `publish`, `remarkRelay`, `renderSvg`, `renderFigure`, `renderSheet`, `mountReader` and the worker through `finish`.
- Invalid inputs: `fill:#12`; 10,000 characters of style; a swatch called `__proto__`; a getter in `swatches`; `//evil.example`; `java\tscript:`; a color with alpha, which this lane keeps as written.
- Mutations: the later statement losing to the earlier; the range of the whole statement; `clickable` listed as an author's class.
- Decisions already made: the table in the colors plan. No other public option changes.
- Out of scope: contrast, drawing.
- Done when: the listed tests pass, and docs/install.md shows `swatches`.
- Review: `lane`. It changes a public option and decides which addresses reach a page.

#### Lane 4b brief

- Goal: author colors print like job colors, always readable, in every mode and theme.
- Behavior:
  - `readable` checks text at 4.5 to 1 against what is behind it: the fill in a still, the face in a story. Lines need 3 to 1 against paper. What fails turns into Relay's own color for that mode only. `paintScene` turns each swap into `W_CONTRAST` at the color's own range, once per class or statement.
  - `paintScene` is the only place that mixes alpha, resolves a swatch and checks contrast. Published scenes carry the colors and no names. A name with no swatch draws nothing special and is a note in `check`.
  - `readSheetOptions` in `author/sheet.ts` keeps only `palette` and `warnings` from the options today. Pass `swatches` too, and return the sheet's own contrast warnings.
  - `job()` still decides the icon. `legend.ts` leaves out parts with a fill of their own, and puts the author's row 32 below on 30 by 20 swatches, offset 4.
  - Amber, blue and red state colors win while they last.
  - `payload`: `paint` holds six-digit hex only, `href` is checked by the same rule as in the source, `legend` has at most 24 rows.
  - The name of a part with `href` is an SVG `<a>` with `rel="noopener noreferrer"`. Opening wins when the part has `inside`.
- Entry points: `plate`, `outline`, `offset`, `enclosures`, `routes`, `mark`, `legend`, `sequence`, `describe`, `renderSvg` with styles off, the sheet, `styles.mjs`, forced colors in `figure.css`.
- Invalid inputs: every color the same; a paint on a gateway plate; a colored diamond in a story; a published `fill` of `red;background:url(x)`.
- Mutations: contrast checked in light only; checked against paper when a fill is behind it; the legend counting a red store; amber losing to the author.
- Decisions already made: no cap on the number of colors, because each shape carries its own.
- Out of scope: Playground's panel.
- Done when: the listed tests pass, the bundle grows by no more than its budget, and the drawing matches both colors mocks.
- Review: `lane`. It is the published format.

#### Lane 4c brief

- Goal: one fence can hold several views, and everything that finds or edits a view still works.
- Behavior:
  - Mermaid doesn't parse the body. It gives the text and its offset, so `select()` runs on the body with a `locate` that adds the outer position. Fences in a quote or a list have a prefix on each line, so go through `block.locate`, not an offset sum.
  - `embed.type` on the vertex tells it from an ordinary part. An embed without a title has an empty label: use its ID.
  - Mermaid counts a body line that ends in `{` as an opening brace. A message that ends in `{` makes the block "Unclosed". Keep Mermaid's error and add that cause to the repair.
  - The search for `%%@relay`, `%%@view` and orphan commands skips embedded bodies. An embedded body has its view path from its place, so `%%@view` in it is an error.
  - Generated roots are `diagram`, `diagram-2` by order in the document. An authored path with that name wins, and the generated one takes the next number. A root without embedded views keeps the path `diagram` it has today, so documents that work now publish the same bytes, but it uses up its number.
  - `matches()` in `reader/session.ts` reuses a figure when its source is the same. With generated roots the path can change while the source doesn't, so it compares the path too.
  - Edits in `rename.ts` stay sorted and never overlap when a body is inside a fence that also changes.
- Entry points: `compileDocument`, `parse` (direct mode: an embed is refused there with a repair that names `compileDocument`), `prepareDocument`, `remarkRelay`, `renamePart`, `partAt`, `editBlock`, `tokenAt`, `finding`.
- Invalid inputs: an embed that is a pie chart; one with front matter; an empty body; one in a subgraph; the same ID embedded twice; a fence in a list with an embed; 50 views in one fence.
- Mutations: the fence replaced once per view; an inner marker marking the outer; ranges off by the outer fence's prefix.
- Decisions already made: four levels, and no part with both an embed and a fence.
- Out of scope: embeds in state diagrams, changes to the apps.
- Done when: the listed tests pass, and the any-inside-any table runs once with fences and once with embeds.
- Review: `lane`. It changes the public document contract, `ParsedView` and `PreparedView`.

#### Lane 4d brief

- Goal: longer links leave more room, and `~~~` places parts without drawing.
- Behavior:
  - ELK has no minimum length for a link. For a link of length `n`, add a chain of `n - 1` invisible parts of 1 by 1 px between the same two ends, beside the real link, and drop the chain from the result. Tried with the installed ELK on 23 December: each one moves the target one layer further, down and right. The real link stays one route.
  - Mermaid's `length` is 1 for `-->`, 2 for `--->`, 3 for `---->` and 4 for `----->`. Above 3 is 3.
  - `~~~` goes in `spacers`: an invisible link in ELK, with the same chain when it is longer. It is never in `edges` and isn't published. It doesn't count for `heavy`, `components` or neighbors.
  - Mermaid counts `~~~` when it numbers links. `addLink` finds the model's link by `edges.length`, which is wrong after the first `~~~`. Count every link statement, and look up `Styles.links` and the model by that number.
  - On a phone, lengths change nothing.
- Entry points: `readStatement`, `connectorOf`, `readLink`, `addLink`, `arrange`, `validateGraph`, `prepare`.
- Invalid inputs: `a ~~~ b` as the only link between two halves; `~~~` with a label; a long link in a loop; one between two parts of a group, and one that crosses its edge.
- Mutations: a spacer drawn; a spacer making a neighbor; a chain part left in the geometry; the style of the wrong link after a `~~~`.
- Decisions already made: drawings with neither don't move by a pixel.
- Out of scope: the limits, and speed (phase 5).
- Done when: the listed tests pass, and the author guide shows both.

### Phase 5: Press Play, and graphs of 60 parts

Demo: open the checkout sequence in Read. Press Play, drag, go Back a step, turn on reduced motion. Move `%%@take` to Declined and play the other ending. Then delete the steps and play the same file by messages. Draw a 60-part flowchart: `time npm run diagrams -- large.md`.
Depends on: phase 4
Scaffold: 5b9ca1c
Tag: mermaid-run-2-phase-5

The scaffold settles what the lanes share. The code is in place, with a comment on each field in `contract.ts`:

- `Branch.taken`, `Story.automatic`, `Story.whole`, `Phase.states`, and `Moment`, which `story/moment.ts` makes from a frame. `past` and `current` are messages, and `states` lists the labels that have taken effect.
- State labels are items with keys numbered after all the others. `stateWords` and `notTaken` in `sequence-words.ts` are their words. The reason isn't in `Part.details`, because the name never shows it.
- A frame whose `step` is null is the whole still. `still(view)` in `story/sample.ts` gives it for a view without a story and for a `whole` one. `outcome(view)` returns it, so `figure()` writes no preview line. `poster` is still the end of the first step.
- Each type has its own story limits, in `payload/limits.ts`. The fields are read. The rules between them are for lane a.
- `player/playable.ts` knows which types a page can play. A flowchart is always there. A sequence is `player/sequence.ts`, a file of its own. `loadPlayers(container)` loads it when a figure has `data-type="sequence"`, and hosts await it before they mount. Without it the figure stays a still, and its controller answers `E_UNSUPPORTED`. The reader registers the sequence directly.
- `tests/sequence-play-fixtures.mjs` has the checkout story with both layouts, and `automaticScene(count)`. Both pass `validateScene`, so b and c need nothing from a.

**Why a second file.** Measured before this phase, the code that draws and checks a sequence takes the bootstrap from 31.9 to 37.6 KB, over its 35.8. The plan allowed for this. It also gives runs 3 and 4 a place for their types. The bootstrap is now 33.8 KB, since two files compress a little worse than one, and the sequence 6.4 KB. Lane c can add 1 KB to the bootstrap. The sequence's file can reach 12 KB. `scripts/bundles.mjs` checks both.

- `readFlowchart(source, { story })` learns from `scan` whether there is a story. Lane d gives the two cases their limits.

Lane d is the flowchart half. It owns `payload/limits.ts` and `payload/scene.ts`, and lane a owns the rest of the story's rules.

Test cases:
- Every test in the sequence plan's "Tests that matter most".
- With only `%%@relay 1`, each message is a step of 1.8 s, `message-1` and on, with the caption "Checkout to Payments: Pay for order", or "Checkout to Payments" with no text. There are Back, Next, a slider and "14 of 60", and no button per step.
- A state after a message takes effect when it arrives. Before a step's first message, it takes effect as the step starts.
- `%%@take` works in `alt`, `opt`, `critical` and `break`. Two in one block are an error at the second. In a `loop`, a `par` or outside a block it is an error.
- A taken `break` ends the story.
- `%%@step` in a `par` is an error with a repair. Without steps, one round is one step and its caption joins the messages.
- The longest automatic round, six messages of 80 characters between names of 80 with line breaks in them, survives encode and decode. Its caption is one line of text.
- Eight messages in a step with a state before the first are allowed.
- Steps in a branch not taken don't play or count, and `check` lists them.
- A step with no messages is a pause.
- Untaken branches fade and say "· not this time". The still shows them in full.
- Later messages and states are gray from the start, and nothing moves in any step.
- A waiting label is amber until the reply arrives, then keeps its words. Its row never changes size.
- On a phone a step shows its rows, with the names pinned, their state and reason, and a button to open one. "Show all 5 messages" shows the rest. Seven participants scroll with their names.
- A two-way message travels there and back.
- Leaving mid-play and returning keeps the moment. Keyboard, reduced motion, print and no scripts work as for flowcharts.
- With no `%%@poster`, the page shows the whole sequence before Play, in print and after Back from another view. With `%%@poster` on the first step, it shows that step and its preview line in all three. A page with a story that isn't `whole` and no preview is refused.
- Nine messages in a step, or seven branches of a `par`, are `E_LIMIT`.
- 60 parts, 100 links and 16 groups lay out inside the budget. The same graph with a story is `E_LIMIT` with a repair.
- 25 parts give `W_CROWDED`. 24 don't.

The tests settled these:

- `critical` plays its own body and then the option taken. Without `%%@take` it plays the body.
- A command in the wrong place is `E_SYNTAX`, a second `%%@take` in a block is `E_CONFLICT`, and a poster for a skipped step is `E_REFERENCE`. A step someone calls `message-1` is `E_SYNTAX`.
- Steps that are skipped don't count toward the 60.
- `W_CROWDED` points at the whole header, `flowchart LR`.
- Above 24 parts, the wide layout solves at most three times and the phone's once.
- An arrival mark stays until the step ends. A two-way dot turns around halfway through its phase, at 350 ms.
- The words of a label that has taken effect use the ordinary face, unless it is waiting. A note that comes later is in muted ink.

Left from phase 1: `payload/sequence-geometry.ts` doesn't check the words of a state label or that a phone has rows for every step. Lane b does both. The 40 `messages` of a route in `payload/geometry.ts` stay, because only a flowchart has them.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/source/sequence-commands.ts, src/source/arguments.mjs, src/source/commands.mjs, src/source/scanner.mjs, src/source/graph.mjs, src/source/mermaid/sequence.ts, src/source/mermaid/sequence-blocks.ts, src/story/, src/payload/story.ts, src/payload/sequence.ts, Language.md, tests/sequence-story-regressions.test.mjs | contracts | tests/sequence-story.test.mjs, tests/sequence-branches.test.mjs, tests/story.test.mjs, tests/sequence-payload.test.mjs, tests/published.test.mjs | codex | merged | deliver/mermaid-run-2-5a | story tests pass |
| b | M | src/layout/sequence.ts, src/layout/sequence-blocks.ts, src/layout/sequence-columns.ts, src/layout/sequence-states.ts, src/render/sequence.ts, src/render/sequence-blocks.ts, src/render/sequence-states.ts, src/render/window.ts, src/render/figure.ts, src/render/description.ts, src/payload/sequence-geometry.ts, DESIGN.md, tests/sequence-moment-regressions.test.mjs | contracts, src/render/parts.ts | tests/sequence-moment.test.mjs, tests/sequence-states.test.mjs, tests/sequence-render.test.mjs, tests/sequence-layout.test.mjs, tests/render.test.mjs | codex | merged | deliver/mermaid-run-2-5b | drawings match the checkout mocks |
| c | M | src/player/, src/explorer/, Product.md, tests/sequence-play-regressions.test.mjs | contracts, src/render/window.ts | tests/sequence-play.test.mjs, tests/sequence-play-phone.test.mjs, tests/interactive.test.mjs, tests/controls.test.mjs, tests/explorer.test.mjs | codex | merged | deliver/mermaid-run-2-5c | browser tests pass, bundle inside its budget |
| d | M | src/layout/layout.mjs, src/layout/engine.mjs, src/layout/input.ts, src/layout/ports.mjs, src/layout/fit.ts, src/core/prepare.ts, src/source/mermaid/flowchart.ts, src/payload/check.ts, src/payload/views.ts, src/payload/scene.ts, src/payload/limits.ts, src/payload/geometry.ts, src/publish/fit.ts, docs/author-guide.md, tests/large-graphs-regressions.test.mjs | contracts, src/layout/stack.mjs | tests/large-graphs.test.mjs, tests/layout.test.mjs, tests/fit.test.mjs, tests/payload.test.mjs, tests/published.test.mjs | codex | merged | deliver/mermaid-run-2-5d | the largest graph lays out in 3 s CPU |

#### Lane 5a brief

- Goal: messages and the commands between them become a story.
- Behavior:
  - `%%@` lines are comments to Mermaid and aren't in its tree. Place each by its offset between statements, and find the branch it is in.
  - Settings come first, then the story. `%%@relay 1` is the first command. A setting after the first message is `E_SYNTAX`, "Put this before the first message."
  - In a step, messages follow one another, one phase each, 700 ms per phase with the durations `timeline()` has. A `par` round is one phase with several sends.
  - A state before a step's first message is a phase with writes and no sends. `checkStory` refuses that today unless the step has a single phase. Allow it for the first phase of a step in a sequence. It isn't one of the eight message phases, so `timed` holds nine there.
  - `payload/story.ts` caps the caption at 140 in the step and in the transcript. Both take 1,600 when the story is `automatic`, and 140 otherwise. A made caption turns line breaks into spaces.
  - A message label isn't copied to `Transfer.label`. `events()` reads the edge.
  - `skipped` steps go to `ParsedView.notes`: "Step declined isn't played, because its branch isn't taken."
  - `account(view)` rebuilds the transcript and has to match what is published, so untaken branches are left out there and in the payload's recheck.
  - The state items get their key and place in `Sequence.items`, in the untaken branches too, because the still shows all of them.
- Entry points: `scan`, `parse`, `frameAt`, `outcome`, `compile`, `account`, `neighborhood`, `sample`, `validateScene`.
- Invalid inputs: `%%@take` before the block or after `end`; `%%@state` for an unknown name; an authored step called `message-1`; two steps with the same ID in two branches, only one of them taken (still an error); 61 steps; `%%@poster` for a skipped step.
- Mutations: the state at the start of its message; branches chosen by order when `%%@take` is in the second; a shorter `par` branch ending the step; the transcript with both branches.
- Decisions already made: the tables in the sequence plan.
- Out of scope: `%%@owner`, `%%@rows`, drawing.
- Done when: the listed tests pass. Language.md has the commands, the branch rules and the timing.
- Review: `lane`. It changes the published format's story rules.

#### Lane 5b brief

- Goal: any moment of the story draws like the checkout mocks, and nothing moves between moments.
- Behavior:
  - A state label is 26 high with radius 4 and a 1.25 line, its icon at 9,7 and its text at 26,17.5. It sits 12 below its message. The row is 40, or 32 when two follow each other. Neighbors get a row each.
  - The part at the top shows its state during play only. The reason is on the line only. On a phone where the label can't be centered, it starts with the name, "Customer waiting".
  - A wait that never gets a reply stays amber to the end, because amber means waiting now.
  - The current message is blue, 2.5 px, its text at weight 700. Later ones are gray. Untaken ones are 1.25 px in the quiet inks of the mock: light `#b3bdb8` and `#6a7772`, dark `#4c5c55` and `#8fa39a`. Derive them from `line` and `paper` with `mix`, so a team's palette works. The words need 4.5 to 1.
  - The branch that plays has the ground. The others have only an outline.
  - `rows` has the top and bottom of each step on a phone. They start 20 px above the step's highest mark and end 20 px below its lowest, inside the drawing and never over the names. A block the step enters counts from the top of its outline. One it finishes counts to the bottom of its last branch, so the reader sees what didn't happen. The last step reaches the foot of the drawing. A step with no marks repeats the rows of the one before it, or of the one after it at the start. A wide drawing has no rows.
  - Every message of the current step that has left is blue, and stays blue until the next step. Messages of earlier steps are ordinary ink.
  - A state label that has taken effect and isn't the participant's last one, or isn't waiting, has a plain outline. On the whole still every waiting label is amber.
  - A note looks like the message above it in its branch: gray before that message has left, quiet in a branch that isn't taken. Bars and crosses stay as they are, except in such a branch.
  - A still ignores all this unless `%%@poster` picks a moment. The preview line "Step 1 of 4" is left out, which the scaffold does.
- Entry points: `layoutSequence`, `sequence`, `windowFor`, `figure`, `describe`, `renderSvg` with a time.
- Invalid inputs: two waits on neighboring lines in one row; a state on a created part; a step with only a state; a state reason of 40 characters on the last column at 328.
- Mutations: a row that shrinks when the wait ends; amber kept after the reply; the still drawn as step one.
- Out of scope: the player's DOM.
- Done when: the listed tests pass, and the drawings match `sequence-checkout.html` and `sequence-dark.html`, wide and on a phone.

#### Lane 5c brief

- Goal: a sequence plays, on a phone too, inside the size budget.
- Behavior:
  - The dot follows the route as now. For a two-way message it goes there and back in the one phase.
  - `animate` marks an arrival only for the last phase of a step. In a sequence each message keeps its own mark once it has arrived.
  - `automatic` replaces the step buttons with "14 of 60" next to Back and Next. The slider's text is the caption.
  - Pinned names are HTML above the crop: gap 4, padding 7 by 6 by 8, name 14 px, state 13, reason 12, a complete outline each. They hold the open button. They are one row for up to three, two staggered rows for four and five, and scroll with the drawing from six.
  - The crop is `rows`, not the boxes `focusView` uses. "Show all 5 messages" replaces "Show full map". With `beside` space, nothing is cropped.
  - The explorer opens a participant from the names row and returns focus to it.
  - The legend of a cropped drawing stays under the crop, as in the mock.
  - Before Play a whole still has no current step. The controls say how much there is, "2 steps" or "14 messages", show the first caption in quiet ink, and mark no step as current. The drawing isn't cropped and no names are pinned. Next plays the first step.
  - What only a sequence needs goes in `player/sequence.ts`, behind fields of `Playable`. The bootstrap grows by at most 1 KB.
- Entry points: `mount`, `loadPlayers`, `mountExplorer`, `targets`, `focusView`, `painter`, `flight`, `animate`, `controls`, `track`, `deliveries`, destroy, theme change, resize across 480 px during play, reduced motion during play, print.
- Invalid inputs: a scene with rows missing for a step; a participant with an 80-character name; a page at 200% zoom; two sequences on a page.
- Mutations: names that stay after the crop is turned off; a resize that restarts the step; a repeated name that can be clicked; the open button missing from the pinned name.
- Decisions already made: budgets, and the file the scaffold split off.
- Out of scope: new controls for flowcharts.
- Done when: the listed tests and `node scripts/bundles.mjs` pass, and you have recorded the checkout playing wide and at 360 px.

#### Lane 5d brief

- Goal: a pasted file with up to 60 parts draws in seconds, at the top or inside another diagram.
- Behavior:
  - Today `plans()` in `layout.mjs` tries up to five plans for a dense graph. Two have `bound: 1` and take 12.5 to 13.1 s of CPU each at 60 parts and 90 links. The plans with `bound: 4` take 0.6 to 0.9 s. Above 24 parts, use only the cheaper ones, stop at the first that fits, and try one phone width.
  - Turning off `NETWORK_SIMPLEX` makes all of it fast and the drawing 3,912 px wide in place of 1,712. Don't.
  - Drawings up to 24 parts take the path they take today, to the pixel.
  - Limits depend on whether there is a story, in `flowchart.ts`, `input.ts` and the payload. `check.ts` caps `table()` at 24. Facts exist only with a story, so it stays.
  - `layout()` treats a graph as dense only when it isn't inside another view (`!view.path?.includes('.')`). Drop that condition above 24 parts, so a 60-part child takes the cheap plans too.
  - The invisible parts lane 4d adds for longer links count toward the time. Measure a graph with ten of them.
  - `W_CROWDED` points at the header: "This diagram has 31 parts. Move some of them inside another part."
- Entry points: `layout`, `place`, `prepareFitted`, `phoneLayout`, `orient`, `fitOf`, `fitWarning`, `validateScene`.
- Invalid inputs: 61 parts; 60 parts with no links; one part with 59 links; 16 groups four deep; a 60-part view inside another; a story with 25 parts.
- Mutations: the cheap plans used for small graphs; a large child sent down the slow plans.
- Decisions already made: a test counts solves, and only logs time, because CI machines differ. `scripts/` isn't touched. Run the timing by hand and put the CPU times in the log.
- Out of scope: another layout engine.
- Done when: the listed tests pass, and someone has looked at five real files of 30 to 60 parts.
- Review: `lane`. It raises the published format's caps.

### Phase 6: Docs, Playground, VS Code and the landing page

Demo: on the landing page, open Payments and play the conversation with the bank. In Playground, paste any example from the docs. In VS Code, rename a participant.
Depends on: phase 5
Scaffold: 3bf1529
Tag: mermaid-run-2-phase-6

Hosts now await `loadPlayers` before they mount. The example site does. The VS Code panel, the landing page and docs/install.md still have to.

The scaffold adds the shared example, `Examples/checkout.md`, from the sequence plan, with `Examples/colors.md` and `Examples/inside.md` (a sequence written inside a part), and their entries in `apps/web/examples.mjs` and `apps/web/app.mjs`. It raises the author guide's limit from 900 to 1,300 words, because the guide gains sequences and colors. Each phase already updated the doc that owns its behavior. This phase writes the guides and the live examples.

Test cases:
- Every fence in the guides compiles, and draws without a warning unless the text is about one.
- Playground recognizes a pasted `sequenceDiagram`, with front matter, with `%%` lines above it, and without a fence.
- Playground's error marks point at the right token in an embedded body and between messages.
- The colors panel offers named colors, and what it copies is accepted by `options()`.
- VS Code previews a sequence, renames a participant across two fences, and shows a message for a diagram type Relay doesn't draw yet.
- On the landing page Payments opens to a sequence and plays, at 1280, 768 and 360 px, with no sideways page scroll.
- The landing page works with scripts off and with reduced motion.
- The public list of types in the README, the guide and the landing page is the same.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | docs/, README.md, Plans/README.md, RFCs/README.md, Apps.md, Architecture.md, Product.md, .claude/rules/diagrams.md, tests/docs-regressions.test.mjs | Language.md, DESIGN.md | tests/docs.test.mjs, tests/guides.test.mjs | codex | merged | deliver/mermaid-run-2-6a | every example compiles |
| b | M | apps/web/playground/, apps/web/read/, apps/web/app.css, apps/vscode/src/, tests/apps-sequence-regressions.test.mjs | contracts, src/author/index.ts | tests/apps-sequence.test.mjs, tests/playground.test.mjs, tests/read.test.mjs, tests/vscode.test.mjs | codex | merged | deliver/mermaid-run-2-6b | app tests pass, checked by hand |
| c | M | apps/landing/src/, apps/landing/e2e/scale.spec.ts, apps/landing/e2e/start.spec.ts, apps/landing/e2e/compare.spec.ts, apps/landing/e2e/hosts.spec.ts, apps/landing/README.md | .claude/rules/landing.md, Examples/checkout.md | apps/landing/e2e/demos.spec.ts, apps/landing/e2e/access.spec.ts, apps/landing/e2e/fit.spec.ts | codex | merged | deliver/mermaid-run-2-6c | the landing gate passes |

#### Lane 6a brief

- Goal: an author learns sequences, shapes, colors, groups and embeds from the guides alone.
- Behavior: the author guide gets a sequence section, within 1,300 words for the whole guide: header, participants, steps, states, branches, limits, a phone. It tells the author to name the reply in a waiting reason, "For the bank's answer". The colors section says a class needs a legend and which properties are ignored. The guide says which syntax needs Mermaid 13. `docs/large-systems.md` covers types inside types, embeds, and why a root needs `%%@view` for a lasting link. The README tracker marks steps 4 and 5 done. Product.md no longer defers `sequenceDiagram`.
- Entry points: links from README.md, `docs/` and `.claude/rules/diagrams.md`.
- Invalid inputs: each wrong example in a guide is marked as wrong, and the test expects its code.
- Mutations: a fence with an old limit; a wrong path in the README.
- Decisions already made: rr and Foreman appear only as reference cases. Don't touch `evidence/`, `experiments/`, `proof/` or `mocks/`.
- Out of scope: new behavior. A gap in the library is a finding.
- Done when: the listed tests pass, and someone who hasn't read the plans can write the checkout example from the guide.

#### Lane 6b brief

- Goal: the apps treat a sequence like a flowchart.
- Behavior: `classify()` in `playground/source.mjs` accepts what `diagramType` accepts, by calling the library instead of its own pattern. Playground's Colors panel offers the named colors. Editing a view that is written inside a part opens only its own lines, in Playground and Read. Playground's examples include a sequence, colors and an embed. The VS Code worker finds a view by `fence` and a part by `partAt`. Export names a sequence by its path.
- Entry points: paste, open, examples, share and copy in Playground; the file list in Read; preview, rename, export and settings in VS Code.
- Invalid inputs: a pie chart; an empty paste; a sequence cut in the middle; a document that changes while it draws.
- Mutations: an embedded view that edits the outer fence; a pasted sequence wrapped as a flowchart.
- Decisions already made: parsers load with `import()`, as run 1 left them. `apps/vscode/package.json` needs no change, because `relay.colors` is an object. If its schema has to list `swatches`, tell the coordinator.
- Out of scope: a new editor feature.
- Done when: the listed tests pass, `npm run candidate:desktop` has been run once by the coordinator, and you have used both apps by hand.

#### Lane 6c brief

- Goal: a visitor sees and plays the new diagrams.
- Behavior:
  - Scale: `diagrams/shop.md` has no Payments part. Stripe, in the first drawing, opens to a sequence called `shop.stripe` with the story of `Examples/checkout.md` told between Orders, Stripe and the customer's bank. The section's copy and its counts (90 parts, 14 diagrams) follow the file.
  - Start: a switch between a pasted flowchart and a pasted `sequenceDiagram`, each beside Relay's drawing, both plain Mermaid with none of Relay's lines. The copy no longer says only flowcharts work.
  - Compare: a second switch, Flowchart or Sequence. The sequence is one file drawn by Mermaid 13 and by Relay. The movement between the two drawings stays for the flowchart. The sequence swaps at once.
  - Hosts: the diagram shows an author's color with its legend, wherever the host can draw it.
  - `mountDiagram` and the other places that mount await `loadPlayers` first. A choice made while that loads is kept.
  - `sections/scale/links.ts` already finds links by ID. It has to work for a sequence too: pointing at a participant lights its messages, or does nothing.
- Entry points: `diagrams/publish.ts`, `source.ts`, the sections' scripts, Mermaid's own still in `checkout.mermaid.svg`.
- Invalid inputs: no scripts, reduced motion, 320 px, 200% zoom, a slow network.
- Mutations: a demo that plays a story without `%%@take`; a section that shows a picture where the others are live.
- Decisions already made: no new section. Copy is plain. No single-sided borders, no eyebrow labels. Riley has approved the design direction, so no sample is needed.
- Out of scope: a redesign, the logo and the name.
- Done when: `npm run build:web && npm --prefix apps/landing run verify` passes, and the page has been looked at in light and dark at three widths.

## Where the source plans are wrong about the code

Each was checked at e4d7493. The plan above already allows for them.

1. The sequence plan says the published limits "change together". Two more caps are tied to them. `ms` in `payload/story.ts` stops at 600,000, which is 40 steps of 15 s, so 60 steps can pass it. The event cap, 216, is four phases of 54, and a sequence has eight.
2. "`%%@state` before a step's first message takes effect as the step starts" can't be published today. `checkStory` refuses a phase with no sends unless the step has only that phase.
3. "Click targets work as they do now" holds only with new rules. `terminal()` in `payload/geometry.ts` wants every link to end on a part's outline, and a message ends on a lifeline. `targets()` in the player and `resolve()` in the explorer want exactly one `data-node` per part, so the repeated names can't have it.
4. "ELK already lays out nested boxes, so the wide drawing is a matter of passing the tree through" is only partly true. In trials with elkjs, a `direction` on a group is ignored under `INCLUDE_CHILDREN`, a link from a member to its own group runs through the inside, and an empty group gets no size.
5. "Raise them to 60, 100 and 16" is a layout change too. At 60 parts and 90 links, today's plans took about 28 s of CPU for one width. Dense graphs with groups can fail at 24 parts already.
6. The flowchart plan lists four places that tie a view to its fence. There are more: `finding()` in `publish/checks.ts`, `resolved` in `markdown/document.ts`, `reader/session.ts` and `apps/web/read/index.mjs`.
7. "Rename treats it as the same part" needs more than IDs. `mentionsIn` takes everything after the first command as a command, which is false when commands sit between messages.
8. DESIGN.md lists the tokens `markRed` and `markGreen`. `render/ink.ts` has neither.
9. The colors plan puts `swatches` in its phase 1. Run 1 moved it here.
10. The colors plan expects a warning at each color. Mermaid gives the range of the whole statement, so Relay has to find the property itself.
11. The sequence plan counts five arrow ends and "half" among them. Mermaid has an upper and a lower half, and `End` has neither.
12. An unmarked diagram past a limit is meant to stay source with a warning. `select()` does that only for `E_UNSUPPORTED`, so `E_LIMIT` is an error today.

## Decisions on the questions this plan raised

1. A group with an ID Mermaid generates, `subgraph Some title`, draws. `%%@view` and rename refuse it, with a repair that says to write `subgraph id[Title]`.
2. An empty group is an error at its name.
3. A diagram inside another can have 25 to 60 parts, with the same `W_CROWDED`.

## Log

- 23 December: written on `plan/mermaid-run-2` from the approved plans and mocks. The parser, ELK and layout times were tried outside the repository. No product code changed, and the repository's tests weren't run.
- 23 December: Codex Astra checked the plan against the code. All eight findings held and are in the plan. The still is told apart from step one (`Story.whole`). Colors stay as written until the palette is known (`paintScene`). Prepared views carry their fence. Sends to a group have a full path. Boxes without a name of their own have a generated ID. Captions made from messages have their own limit. Longer links are lane 4d. Lane 2d owns the files its tests need. Reviews were added to 2d, 3a and 4c.
- 23 December: phase 1's lanes merged. Lane 1/d had its own review, with 13 findings. Fixed: a subtitle left out of small names, a combining accent beside a line break, an ended line without its cross, repeated names past the bottom, a line that starts away from its name, and a title or description over its limit. Moved to phase 2 (lane c): bar positions, which message may end on a created part, where an ended line stops. Moved to phase 5: the words of a state label. Rejected: a proxy in memory, which decoded JSON can't be; an unmatched closing bar, which Mermaid refuses; a malformed https address, which does no harm; and how exact an error's path is.
- 23 December: Codex Astra reviewed phase 1. All six findings held and are fixed: long far-end names ran out of a scrolling drawing (layout now places them, in `SequenceGeometry.far`), a second legend showed at narrow publication widths, a sequence took any column width, an empty `accTitle:` failed to compile, five authored breaks stopped a long line from wrapping, and an arrow drawn backwards named its far end the wrong way round. `sequence-words.ts` holds the words that layout, drawing, checks and the text version share.
- 23 December: lane 2/a merged on my own check. All 124 valid cases of Mermaid's and its 36 examples are read. In Mermaid a `#` starts a comment, so `rect #ff0000` loses its color and a link loses `#pay`, both without a word. The author guide says so in phase 6, and phase 4 warns for the color.
- 23 December: lanes 2/b and 2/c merged on my own check, against the mocks and all 36 documentation examples at both widths. Two fixes after the merge: the text version nests in its figure, and the words beside a cross stay clear of the message line on a phone.
- 23 December: lane 2/d merged after its own review by Opus. All three blocking findings held and are fixed: a circle took the width of its column, its neighbors took its height, and the single column stretched it until the drawing was refused. Circles now take their size from their longest word. A queue is called a queue in the text version.
- 23 December: phase 2 passed both gates. The first library run failed on one of Mermaid's cases: an empty group is valid Mermaid, so it's now `E_UNSUPPORTED` at its name, as the spec says.
- 23 December: Codex Astra reviewed phase 2. All six findings held and are fixed: a `destroy` no message carried out crashed the layout, a long box name ran out of its frame (the legend has it now, through `listed` on a group's geometry), words beside a cross met the far end's name, one message that creates and ends a participant failed to draw, a box framed a participant that isn't in it, and a page could put a small created name on its message. Words beside a cross also move off an arrow that leaves on that side.
- 23 December: phase 3's tests are in, 212 of them, each lane's by the provider that won't write its code. They found what the briefs left out, and the briefs have it now: nobody drew what a participant or a box opens, a sender can't have every name a participant can, and membership comes from Mermaid's model. Lane b merges first, because publishing refuses `self` and `parent` until then.
- 23 December: lanes 3a, 3b and 3c are merged, each of 3a and 3b after a review by the other provider. The reviews found nine things and all held. Renames now know about an alias, a type and a box of the same name. A page is refused when two elements claim a group, parts are swapped or a group holds a resource. The bootstrap had passed its limit, so drawing and checking are split by type and the player carries only flowcharts: 31.0 KB of 35.8. Phase 5 adds `player/sequence.ts` as the second file, with `flowchart` and `sequence` passed to `drawing` and `sceneRule`.
- 23 December: lane 3d is merged. The groups mock, written out as source, draws top to bottom at 1088 px and not left to right. The engine puts every step in a column of its own and needs 1236 px, where the mock tucks Background work under Shop. The shapes, colors and headings match. Left for later: links may sit 5 px apart in the most crowded phone drawing, a few of 150 random nested graphs were refused or ran wide, and `column.ts` has functions over 40 lines.

## Follow-ups

- `accTitle` and `accDescr` are refused in a flowchart. A sequence already reads them, and Mermaid's own examples use them. Run 3 adds three more types that have them, so it should read them for every type.
Carried over from run 1:
- A part called `-` can't be a holder in `%%@owner`, because the story reads `-` as a release. The error says so.
- On a phone, three links between neighbors in a group leave the group's outline and come back. Lane 3d touches the code and can fix it if it's small.
- `scripts/preview.mjs` splits a view path on dots. It's a local gallery with plain IDs.

From the review of lane 2/d:
- Links into the lid of a cylinder, or beside the corner of a rounded part, stop up to 2.6 px short of the line drawn. This was so before the run. Fixing it means teaching `inset` in `src/outline.ts` both outlines, and moves link ends in existing drawings.
- Renaming `subgraph one` is refused, saying the new ID is taken. Lane 3a covers it: the label of a group whose title is its ID changes with the ID (`src/author/rename.ts`).
- 23 December: phase 4 is merged. Mermaid's own flowchart cases that Relay draws rose from 283 to 317. Lane 4c had its own review, and two reviews at a056527 covered 4a, 4b and the whole phase. Eighteen findings, sixteen held. Rejected: decoding `#46;` in an address (it is Mermaid's own way to write a character, and the author can name any host without it), and unreadable colors on a dark page whose host strips `style` (the brief already accepts the light color there).
- 23 December: found by looking at real drawings. The color of a group, a sequence box or a `rect` fades until links and words on it can be read, because a pale `rect` hid its messages in dark mode. A short graph with a link leaving its group stays left to right. A part repeated without a label takes its name from the drawing above. A `rect` with no color no longer stops the drawing, and a hex color there gets a warning.
- 23 December: phase 5's tests are in, and lanes 5c and 5d are merged. Lane 5d had its own review, by Codex. All five findings held and are fixed: many long links took over 20 s, one fan of labeled links was refused, a phone kept the spacing of a wide page, an unusual space before `%%@step` gave a story the larger limits, and `layout()` took any number of invisible links. Above 24 parts, more than ten extra columns in all are ignored.
- 23 December: measured on random graphs, nearly half of those with 25 to 60 parts were refused for lack of room beside a link, and a third of those with 12 to 24 parts and long link text. Large graphs now leave that room, and a still graph of any size that no arrangement fits gets it as a last resort. None of 300 random graphs of either size is refused on a wide page, and the slowest took 6.6 s of CPU. The 41 flowcharts in the docs, examples and landing page keep their drawings to the byte.
- Follow-up: a large graph too wide for a phone scrolls, and its first part can start off screen. The decision tree of 30 parts does this.
- 23 December: phase 5 passed both gates at 490e1c1 (2,884 library tests, 101 landing page tests). Lane 5a's review, by Opus, found the story logic sound over 50,000 random sequences. Four of its five findings are fixed. Rejected: comparing an automatic caption with its messages, because whoever can edit one can edit the other. For automatic playback the slider now sits where the steps go.
- 23 December: two reviews of phase 5 are in, by Opus on drawing and playing and by Codex on crowded flowcharts. Twelve findings, all hold. Three fix lanes started from ab151de: drawing, playing and layout. Left for later: on a wide page a 60-message story is taller than the window and plays on below it, because playback never scrolls the page.
- 23 December: lane 6a is merged. Writing the guides turned up three gaps, now fixed: `Order #42` in a sequence lost its number without a word and now warns, every Mermaid type Relay doesn't draw is named in the message, and Language.md no longer refuses a diagram inside a part. The apps lane loses one line of its brief: no app moves the cursor when a step or a part is chosen, not even for a flowchart, so that would be a new feature.
- 23 December: lanes 6b, 6c and the layout fixes of phase 5 are merged. The apps lane's tests asked for a cursor that follows the chosen step, which no brief asks for, so those four cases are out. A graph now counts as large above 40 links as well as above 24 parts, and a small one ignores longer links past 20 extra columns.
- 23 December: the final review of c4d2245 had three reviewers: Codex on source, story and author, Opus on drawing, data and playback, Codex on layout and the apps. All 21 findings were taken on. Fixed by the integrator: a message with its arrow at the start played from the wrong end, small names didn't show a state, a box couldn't be opened on a phone during a step, a waiting name lost its hatching, a phone drawing could leave out how its names sit, Playground copied a bare sequence as a fence that doesn't draw, and the landing page left large gaps under Mermaid's drawing and under a chosen place and drew GitHub's example in light colors on a dark page without scripts. The rest went to two lanes from 9c4088c, source and layout.
- 23 December: a sequence keeps its controls above the drawing on the landing page's phone layout too. The landing page's place switcher holds the tallest height only while it changes by itself.
- Follow-up: 70 labeled links between 19 parts take about 15 s to lay out for both widths.
- 23 December: the source and layout lanes of the final review are merged, and Codex reviewed the fixes. Five needed another case, and two fixes broke something: a message to oneself with its arrow at the start, Playground's copy when `sequenceDiagram` shares its line, sits in an embedded diagram or in front matter, the landing page's height when a reader takes over what already shows, and boxes side by side whose buttons overlapped on a phone. All are fixed with tests. Rejected: the callback warning marks the wrong word when a directive sits between `call` and its callback, which nobody writes.
- 23 December: the candidate's tests expected the ordinary sequence in `Examples/relay-walkthrough.md` to stay as source. Relay draws it now, so they count four diagrams.
- 23 December: both gates, `candidate`, `candidate:check` (48) and `candidate:desktop` pass at fcfe075. Waiting for approval to merge to `main`.
