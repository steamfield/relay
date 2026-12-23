# 032 Mermaid 13, every diagram type

**Status:** proposed, 22 December 2026. Delivery: [foundation and flowcharts](../Plans/mermaid-flowcharts.md), [sequence diagrams](../Plans/sequence.md), [every other type](../Plans/mermaid-types.md).

## The problem

Relay says it takes the Mermaid you already write. Mostly it doesn't. We ran the examples in Mermaid 13's own documentation through Relay on 22 December 2026:

| Source | Valid in Mermaid 13 | Relay accepts |
| --- | --- | --- |
| Flowchart examples in Mermaid's docs | 116 | 14 |
| Mermaid's flowchart test cases | 377 | 19 |
| Sequence examples in Mermaid's docs | 36 | 0 |
| Every other type (32 more doc pages) | all | 0 |

The test cases are chosen to be awkward, so 19 of 377 overstates the problem. The documentation examples don't. Most failures are ordinary: a node shape, `-->` without spaces around it, `&`, a link with text in the middle.

Riley asked for feature parity with Mermaid, sequence diagrams with the same experience as our flowcharts, and types that work together: a sequence diagram can be what's inside a flowchart part. Riley also decided we build against Mermaid 13.

## What parity means

1. **Every valid Mermaid 13 diagram displays** in Read, Playground, VS Code and a published page. Nobody sees source code where they expected a picture.
2. **System diagrams get the full Relay experience:** drawn in Relay's design, readable on a phone, steps that play, parts that open, checks for authors, rename. Flowcharts and sequence diagrams first, then state, ER and class.
3. **Any type can be inside a part**, and flowcharts and sequence diagrams can also be opened from.
4. **Nothing disappears without a word.** Anything Relay leaves out, such as an author's colors, is a warning that names it.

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

The size lands in the compiler, never in the player or the explorer. We contain the risk by pinning the exact version, touching Mermaid in one folder, and checking every upgrade against Mermaid's own test cases.

Relay still reads its own `%%@` lines. Mermaid treats them as comments.

### 2. A link gets its own identity

Today a link is `from>to`. That rules out two links between the same parts, a part linked to itself and, in a sequence diagram, a second message from A to B. The pair is used as the key in 18 files, from the source scanner to the published page.

Each link gets an `id`. This is the one change everything else stands on, so it goes first and alone.

### 3. A sequence diagram is a `View` with links that are messages

Participants are parts. Messages are links with an order. `box` is a group. The clock, state changes, the player's traveling dot, the explorer, view paths, borrowed parts and rename work on parts, links and groups, so they carry over. A sequence needs its own layout, drawing, story rules and phone crop. It doesn't need its own player.

### 4. Mermaid draws what Relay doesn't draw yet

Mermaid 13 draws without a browser. All 34 of its documentation pages rendered from Node, every example on every page, in a few milliseconds each. So a type Relay doesn't draw is drawn by Mermaid with Relay's colors and font, and placed as a picture inside a Relay figure. It can sit inside a part: we added `%%@relay` and `%%@view` under the first line of every example in Mermaid's docs, and all of them drew the same picture as before. It has no steps and nothing in it opens.

That gives requirement 1 for all types at once, and lets us redraw a type natively when someone needs it to move.

### 5. Two ways to put one diagram inside another

Relay's way today is separate fences linked by `%%@view shop.payments`. Mermaid 13 adds its own: `mermaid payments["Payments"] { sequenceDiagram … }` inside a flowchart. Mermaid draws that in place, and Relay will open it.

Both work in Relay. The guide keeps recommending separate fences, because a page that still runs Mermaid 12 or older draws those and fails on the new syntax.

## Order of work

```mermaid
flowchart LR
  base[Parsers and link IDs] --> all[Every type displays]
  base --> seq[Sequence diagrams]
  base --> flow[Whole flowchart syntax]
  seq --> more[State, ER, class]
  flow --> more

  %%@relay 1
  %%@summary "Parsers and link identity come first. Then three pieces of work that don't depend on each other. State, ER and class diagrams reuse what those build."
```

| Step | Someone can | Plan |
| --- | --- | --- |
| 1. Parsers and link IDs | Paste flowcharts that failed on spacing, `&`, a self-link, a repeated link or a missing direction | [Flowcharts, phase 1](../Plans/mermaid-flowcharts.md#phase-1-parsers-and-link-ids) |
| 2. Sequence diagrams | Read, play and open sequence diagrams, inside a flowchart or alone | [Sequence](../Plans/sequence.md) |
| 3. Every type displays | Open any Mermaid document in Relay and see every diagram | [Types, phase 1](../Plans/mermaid-types.md#phase-1-mermaid-draws-the-rest) |
| 4. Whole flowchart syntax | Paste any flowchart and get Relay's drawing | [Flowcharts, phases 2 and 3](../Plans/mermaid-flowcharts.md) |
| 5. State, ER, class | Get the full experience for those too | [Types, phase 2 on](../Plans/mermaid-types.md) |

Sequence diagrams come before the rest because that's what Riley asked for. Steps 2 to 4 can also run side by side after step 1.

[Agent tools](../Plans/agent-tools.md) doesn't depend on any of this. If it's built first, its `check` command and guide pick up new types as they land.

## Documents to change

These own the current scope and change in the same commit as the behavior: [Product.md](../Product.md) (defers sequence diagrams and other types), [Language.md](../Language.md) (the supported syntax, and a check against Mermaid 11 and 12), [Apps.md](../Apps.md) and the [install guide](../docs/install.md) (both say sequences stay as source), [DESIGN.md](../DESIGN.md) and the [author guide](../docs/author-guide.md).

## Not doing

- Copying Mermaid's look, themes or layout options.
- Running callbacks from `click` lines, or loading icon packs and images from the network.
- Supporting Mermaid's older parsers. A file has to be valid in 13.
- Playing steps on charts, such as pie or Gantt.

## Decisions for Riley

1. **Author colors.** `classDef` and `style` let an author paint a node red. I recommend leaving colors out of Relay's drawings and warning once per diagram, because Relay's colors already mean something and the legend explains them. The cost is real: some authors use red to mean "broken". The alternative is a small set of named classes Relay maps to its own colors.
2. **Charts.** I recommend Mermaid's own drawing for pie, XY, radar and similar charts, and never redrawing them in Relay. OpenChart is the better place for that.
