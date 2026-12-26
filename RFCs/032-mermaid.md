# 032 Mermaid 13, the diagram types people use

**Status:** built, 24 December 2026. All nine steps are built, the last being the charts Mermaid draws. Delivery: [foundation and flowcharts](../Plans/done/mermaid-flowcharts.md), [colors](../Plans/done/theming.md), [sequence diagrams](../Plans/done/sequence.md), [state, ER and class diagrams](../Plans/done/structure-diagrams.md), [Gantt](../Plans/done/gantt.md) with [its lanes](../Plans/done/mermaid-gantt.md), [charts and other types](../Plans/done/pictures.md) with [its lanes](../Plans/done/mermaid-pictures.md).

## The problem

Relay says it takes the Mermaid you already write. Mostly it doesn't. We ran the examples in Mermaid 13's own documentation through Relay on 22 December 2026:

| Source | Valid in Mermaid 13 | Relay accepts |
| --- | --- | --- |
| Flowchart examples in Mermaid's docs | 116 | 14 |
| Mermaid's flowchart test cases | 377 | 19 |
| Sequence examples in Mermaid's docs | 36 | 0 |
| Every other type (32 more doc pages) | all | 0 |

The test cases are chosen to be awkward, so 19 of 377 overstates the problem. The documentation examples don't. Most failures are ordinary: a node shape, `-->` without spaces around it, `&`, a link with text in the middle.

Riley asked for feature parity with Mermaid, sequence diagrams with the same experience as our flowcharts, and types that work together: a sequence diagram can be what's inside a flowchart part. Riley also decided that we build against Mermaid 13, that people can set their own colors, that the common types come first and rare ones can wait, that OpenChart is used only if it fits without extra work there, and that a Gantt task should be able to lead to the system diagram it changes.

## What parity means

1. **The five types that describe a system** get the Relay experience: flowchart, sequence, state, ER and class. That means Relay's design, readable on a phone, parts that open, checks for authors and rename, with steps that play wherever something happens in order.
2. **Gantt charts** get Relay's design too, and a task can lead to the parts of the system it changes.
3. **Five more common types display** in Relay's colors: pie, XY chart, mindmap, timeline and Git graph.
4. **Types combine freely.** All eleven can be inside a part, and any part, participant, state, table, class or task of the first six can hold any of the eleven. That includes a chain such as a flowchart that opens to a sequence that opens to states. Back, the path, `%%@same`, rename and `check` work the same across every pair, and a table test covers all of them.
5. **People's own colors work**, set once for a site or written in one diagram.
6. **Nothing disappears without a word.** Anything Relay leaves out is a warning that names it. A type we haven't reached stays as source, as today.

Parity doesn't mean looking like Mermaid. Relay's own look is the reason to use it.

## Decisions

### 1. Use Mermaid 13's parsers instead of extending ours

Mermaid 13 ships one npm package per diagram type under the MIT license, such as `@mermaid-js/diagram-sequence`. Each exports a plugin with a `parse` function that returns a model, a syntax tree and diagnostics.

We wrote our own scanner because Relay needs the exact position of every name, for errors, repairs, jumping to source and rename. Mermaid 13 has those positions. A message `A->>+B: Pay` comes back with separate ranges for `A`, `B` and the arrow, counted in UTF-16 offsets like ours, and errors come with a range and a list of what was expected.

We compared both parsers on all 34 flowcharts in our examples, docs and landing page. Links, order and labels were identical.

| | Extend our scanner | Use Mermaid's parsers |
| --- | --- | --- |
| Flowchart syntax to write | About 45 shapes, 5 ways to write a link, nested groups, entities, front matter | None. Translate a tree into our `View` |
| Sequence, state, ER, class | A new parser each | Same translation step |
| Staying right as Mermaid changes | On us | Upgrade a pinned version and run the tests |
| Size | 8 KB | 148 KB compressed for flowchart and sequence, 211 KB for those plus state, ER and class |
| Risk | Slow, and always behind | 13.0.0 is new, and the syntax tree isn't documented as a stable API |

The size lands in the compiler, never in the player or the explorer. New drawing code does land in the player, and [has a budget](../Plans/done/mermaid-flowcharts.md#room-in-the-player). We contain the risk by pinning the exact version, touching Mermaid in one folder, and checking every upgrade against Mermaid's own test cases.

Relay still reads its own `%%@` lines. Mermaid treats them as comments.

### 2. A link gets its own identity

Today a link is `from>to`. That rules out two links between the same parts, a part linked to itself and, in a sequence diagram, a second message from A to B. The pair is used as the key in 18 files, from the source scanner to the published page.

Each link gets an `id`. This is the one change everything else stands on, so it goes first and alone.

### 3. A sequence diagram is a `View` with links that are messages

Participants are parts. Messages are links with an order. `box` is a group. The clock, state changes, the player's traveling dot, the explorer, view paths, borrowed parts and rename work on parts, links and groups, so they carry over. A sequence needs its own layout, drawing, story rules and phone crop. It doesn't need its own player.

### 4. Mermaid draws the charts and other common types

Mermaid 13 draws without a browser, and each type is its own package. So those five types are drawn by Mermaid with Relay's colors, and Relay writes the shapes and text into its own SVG. Until 23 December 2026 this said they would be placed as an image. [The plan](../Plans/done/pictures.md#phase-1-a-picture-in-a-figure) says why that changed. They have no steps and nothing in them opens. They can sit inside a part: we added `%%@relay` and `%%@view` under the first line of every example in Mermaid's docs, and all of them drew the same picture as before.

We tried OpenChart for the charts. It works for two types, and [the plan](../Plans/done/pictures.md#why-not-openchart) says why it isn't worth it here.

### 5. Two ways to put one diagram inside another

Relay's way today is separate fences linked by `%%@view shop.payments`. Mermaid 13 adds its own: `mermaid payments["Payments"] { sequenceDiagram … }` inside a flowchart. Mermaid draws that in place, and Relay will open it.

Both work in Relay. The guide keeps recommending separate fences, because a page that still runs Mermaid 12 or older draws those and fails on the new syntax.

### 6. Colors follow roles, and an author's color wins

Every color in a drawing belongs to a role, such as "keeps data" or "waiting". A team sets roles once. An author's `classDef` or `style` replaces the color of one part, and a new command puts its meaning in the legend. A story's state still wins while it lasts, because that's what the reader is following. [The plan](../Plans/done/theming.md) has the details.

### 7. A task can point to parts of another diagram

Until now a diagram opens what's inside its own parts. `%%@changes provider shop.payments` lets a Gantt task point to parts of a separate diagram in the same document. Clicking goes there and tags them, and a button returns. Diagrams that depend on each other across a document are new to the explorer, the reader, rename and publishing, and [the plan](../Plans/done/gantt.md#going-to-another-diagram) says what changes in each.

## Order of work

```mermaid
flowchart TB
  base[Parsers and link IDs] --> roles[Color roles]
  roles --> shared[Shared pieces]
  shared --> seq[Sequence diagrams]
  shared --> flow[Whole flowchart syntax]
  seq --> five[State, ER, class]
  flow --> five
  five --> gantt[Gantt]
  gantt --> cli[Agent tools]
  cli --> pics[Charts and pictures]

  %%@relay 1
  %%@summary "Parsers, link identity and color roles come first, because every drawing uses them. A few pieces shared by all types follow. Then sequence diagrams and the rest of flowcharts, then state, ER and class, then Gantt. The agent tools follow, then charts."
```

| Step | Someone can | Plan |
| --- | --- | --- |
| 1. Parsers and link IDs | Paste flowcharts that failed on spacing, `&`, a self-link, a repeated link or a missing direction | [Flowcharts, phase 1](../Plans/done/mermaid-flowcharts.md#phase-1-parsers-and-link-ids) |
| 2. Color roles | Set their own colors for a site or app | [Colors, phase 1](../Plans/done/theming.md#phase-1-color-roles-and-host-colors) |
| 3. Shared pieces | Write line breaks, longer link text and any arrow end | [Flowcharts, phase 2](../Plans/done/mermaid-flowcharts.md#phase-2-pieces-every-type-uses) |
| 4. Sequence diagrams | Read, play and open sequence diagrams, inside a flowchart or alone | [Sequence](../Plans/done/sequence.md) |
| 5. Whole flowchart syntax | Paste any flowchart, colors included, and get Relay's drawing | [Flowcharts, phases 3 and 4](../Plans/done/mermaid-flowcharts.md#phase-3-shapes-groups-and-colors) |
| 6. State, ER, class | Get the same for those | [State, ER and class](../Plans/done/structure-diagrams.md) |
| 7. Gantt | Read a plan and go from a task to what it changes | [Gantt](../Plans/done/gantt.md) |
| 8. Agent tools | Have an agent draw and check any of the six | [Agent tools](../Plans/done/agent-tools.md) |
| 9. Charts and pictures | See the five other types in place | [Pictures](../Plans/done/pictures.md) |

Color roles come before sequence diagrams so the new drawing code is written with roles from the start. Steps 4 and 5 can run side by side. The mock for sequence diagrams doesn't wait for any code, so it starts alongside step 1.

Gantt doesn't need state, ER or class. It's after them because those are the foundation Riley asked for first, and it can swap with them freely.

The agent tools come after the six types, so their guide and checks are written once. They don't need any of this to work, so they can move earlier if that changes.

## Documents to change

These own the current scope and change in the same commit as the behavior: [Product.md](../Product.md) (defers sequence diagrams and other types), [Language.md](../Language.md) (the supported syntax, and a check against Mermaid 11 and 12), [Apps.md](../Apps.md) and the [install guide](../docs/install.md) (both say sequences stay as source), [DESIGN.md](../DESIGN.md) and the [author guide](../docs/author-guide.md).

Each step also puts what it adds on the landing page, as a live example, before it's called done. Riley asked for that on 23 December 2026. A type with steps plays there, and one that opens another type opens it there.

## Not doing

- Copying Mermaid's look, named themes, `themeVariables` or layout options. The charts Mermaid draws are the exception: they take [some colors and settings](../Language.md#settings-and-colors-of-a-chart).
- Custom fonts or sizes. Relay measures text before it draws.
- Running callbacks from `click` lines, or loading icon packs and images from the network.
- Supporting Mermaid's older parsers. A file has to be valid in 13.
- Playing steps on Gantt charts, other charts, ER diagrams or class diagrams.
- The rarer types for now: C4, architecture, block, requirement, journey, quadrant, radar, Sankey, treemap, kanban and the rest.
