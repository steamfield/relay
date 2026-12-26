# Plan: Mermaid 13 foundation and flowcharts

**Status:** done, merged to `main` 23 December 2026, in the lanes of [the foundation](mermaid-foundation.md) and [sequence diagrams and flowcharts](mermaid-sequence-flowcharts.md). Decisions are in [RFC 032](../../RFCs/032-mermaid.md).

Phase 1 is the base for [sequence diagrams](sequence.md), [state, ER and class diagrams](structure-diagrams.md) and [pictures](pictures.md). Phase 2 is a small set of pieces sequence diagrams also need. Phases 3 and 4 finish flowcharts and can run beside sequence diagrams.

## Done when

- All 116 flowchart examples in Mermaid 13's documentation compile, and a person has looked at the drawings.
- Every valid case in Mermaid's flowchart tests compiles, or gives an error that names the limit it hit.
- Documents that work today draw exactly as before.
- Anything left out of a drawing has a warning.

## Phase 1: Parsers and link IDs

Documents that work today look the same after this. It lands in three steps, in this order, so a mistake in one can't hide in another.

### 1a. Give each link an ID

`Edge` gains `id`. It is `from>to` for the first link between two parts, then `from>to#2`. A link ID written in Mermaid (`e1@-->`) is used as it is. The characters `%`, `>`, `@` and `#` inside a part's ID are percent-encoded in link IDs, which is Mermaid's own rule, so a part called `B#2` can't collide with a second link to `B`.

18 files build or read the pair today:

| Module | Files |
| --- | --- |
| `source/` | `chain.mjs`, `graph.mjs`, `commands.mjs` |
| `story/` | `account.ts`, `compile.ts` |
| `layout/` | `layout.mjs`, `routes.mjs`, `messages.ts`, `input.ts`, `place.ts` |
| `payload/` | `views.ts`, `geometry.ts`, `scene.ts`, `story.ts` |
| `render/` | `routes.ts`, `window.ts` |
| `explorer/`, `author/` | `targets.ts`, `rename.ts` |

`story/compile.ts` decides that a message travels backwards when the key isn't `from>to`. With real IDs it has to compare the link's ends, or every link with its own ID would send its dot the wrong way.

The published page leaves `id` out when it equals `from>to`, so existing documents publish the same bytes.

`%%@send a -> b` still names two parts. When more than one link joins them it takes the first in that direction. `%%@send a -> b via e1 "Pay"` picks another, with `via` before the message text. Two simultaneous sends on different links between the same parts are allowed.

### 1b. Read flowcharts with Mermaid's parser

A new folder, `src/source/mermaid/`, is the only place that imports `@mermaid-js/*`. It has one file per diagram type that turns Mermaid's tree into the records `project()` already takes. `scanner.mjs` keeps finding `%%@` lines and hands the rest over. `chain.mjs` goes away.

The translation is an allow-list. Mermaid will parse hexagons, `classDef` and nested groups before Relay can draw them, and anything the translation doesn't handle yet gives `E_UNSUPPORTED` at that token, as today. This step accepts exactly what the old scanner did.

| Concern | Decision |
| --- | --- |
| Versions | `@mermaid-js/core`, `shared` and `diagram-*` pinned to exactly `13.0.0` |
| Errors | Mermaid's range and expected list, with Relay's codes. Its message becomes our message, and `expected` becomes the repair |
| Several errors | Relay reports the first, as it does now. Mermaid recovers and returns more, and later work can show them all |
| Commands | Parsed by Relay, as now |
| Front matter | `title:` becomes the diagram's title if `%%@view` doesn't set one. Other keys are ignored with `W_IGNORED` |
| Extension and web app | `host.mjs`, `playground/source.mjs` and `read/files.mjs` compile on their main thread today. Those checks move into the worker each already has, so the parsers don't load up front |

`relay-diagrams/validate` and `relay-diagrams/markdown` grow from about 87 KB compressed to about 235 KB. The player, explorer and bootstrap don't grow. `scripts/bundles.mjs` asserts both.

### 1c. Wider IDs and simple syntax

Mermaid allows IDs that Relay's rule refuses, such as `api-gateway` and `Größe`. Sequence participants often have spaces: `participant API Gateway`.

- A part's ID can be anything Mermaid accepts.
- In a `%%@` command, an ID with a character outside letters, digits, `_` and `-` is quoted: `%%@state "API Gateway" running`. A view path quotes the segment: `%%@view shop."API Gateway"`.
- The stored path percent-encodes those characters, dots included, so splitting on dots still works in the payload, the explorer and a link to a view.
- Rename picks the spelling for each place, because a new name can need quotes in a command and none in the graph.
- Lookups in the page use `CSS.escape`.

This step also accepts what needs no new drawing: any spacing, `;`, `&`, text in the middle of a link, a missing direction, quoted labels anywhere, entity codes, Markdown emphasis shown as plain text, repeated links and self-links.

The last two need layout work:

- `ranks()` skips self-links. Today one makes it give up on rows for the whole drawing.
- In the phone stack, only the first link between two neighbors runs straight down. The others take a side lane, because two straight ones would overlap.
- A self-link gets a real loop at the side of its part. The stack gives it the same start and end point today.
- The checks in `layout/input.ts` and `payload/views.ts` that refuse both kinds go.

ELK should route both in the wide drawing. We haven't tried it through our wrapper, so that's the first thing to test in this step.

### Tests

- The four example documents, the landing page's shop and the guides publish the same bytes before and after 1a and 1b.
- Mermaid's flowchart cases run as one table test: each valid source compiles or gives `E_LIMIT` or `E_UNSUPPORTED`, and each invalid one gives an error with a range inside the source. The number that compile is recorded and can only go up. The case files are copied into `tests/mermaid/` with their license, because the package that holds them isn't published.
- A story sends on the second of two links between the same parts, and the player moves the dot along that one, in the right direction.
- Three links between neighbors and a self-link have no overlapping lines or text, wide and at 328 px.
- Rename a part to a name that needs quotes, used in a link, a command, a view path and another view's boundary.

## Phase 2: Pieces every type uses

Sequence diagrams need these too, so they land first and on their own.

- **Link ends.** Relay draws one arrowhead on every link. This adds no arrowhead, open, circle and cross ends, and an end at either side.
- **Line breaks.** `<br/>` starts a new line in part names and link text. Published text refuses line breaks today, so the payload check changes too.
- **Longer link text.** From 40 characters to 80, wrapped.
- **Two outlines**, a note and a stacked part.
- **One option for unmarked diagrams.** `plainFlowcharts` becomes `plain`, and covers every type Relay can show. Read, Playground and VS Code turn it on. A published site has it off, because the site may have its own Mermaid.

### Room in the player

The player draws in the browser, so new drawing code lands in it. The largest page script is about 26 KB compressed, and the limit is 35. Sequence drawing gets 4 KB, colors and flowchart shapes together 3, and state marks 1. ER, class and picture drawing stay out, because those never play. `scripts/bundles.mjs` checks each budget as its phase lands. If one doesn't fit, the player gets a second file loaded by the page that needs it, before anyone raises the limit.

## Phase 3: Shapes, groups and colors

**Longer links and `~~~`.** They change placement. `~~~` isn't drawn.

**The look is approved,** 23 December 2026: [sample](https://github.com/steamfield/relay/blob/research-archive/mocks/032/flowchart.html), [dark](https://github.com/steamfield/relay/blob/research-archive/mocks/032/flowchart-dark.html), [shapes and link ends](https://github.com/steamfield/relay/blob/research-archive/mocks/032/flowchart-shapes.html) and [groups](https://github.com/steamfield/relay/blob/research-archive/mocks/032/flowchart-groups.html). [DESIGN.md](../../DESIGN.md#more-flowchart-shapes-link-ends-and-groups) has the rules.

**Shapes.** Mermaid 13 has about 45 shapes under more than 100 names. Relay draws 14 outlines and maps every name to one of them:

| Relay outline | Mermaid shapes |
| --- | --- |
| Rectangle, rounded, pill, circle, double circle | process, event, terminal, start, stop, junction |
| Diamond, hexagon | decision, prepare |
| Cylinder, cylinder on its side | database, disk, stored data, direct access storage |
| Slanted, document, stacked, framed, note | input and output, manual steps, documents, multi-process, subprocess, comments |

The full table goes in the author guide. A shape that means something Relay colors gets that color: a cylinder keeps data, a sideways cylinder is a queue. Text always fits inside the outline, so slanted shapes and circles get their own measuring rule, as the diamond has.

**Nested groups.** Up to four levels. `Group` gains `parent`. ELK already lays out nested boxes, so the wide drawing is a matter of passing the tree through. On a phone each level is inset 8 px, so four outlines leave 268 px for a column of parts. [The mock](https://github.com/steamfield/relay/blob/research-archive/mocks/032/flowchart-groups.html) shows all four, which keeps a place for a link to a group to end. Only the outermost group has a ground.

**Links to a group** end at the group's outline. A `%%@send` can name a group. The story's state still belongs to parts.

**`direction` inside a group** is honored when no link crosses the group's edge, which is Mermaid's own rule.

**Colors.** `classDef`, `class`, `:::`, `style` and `linkStyle` set colors, as the [colors plan](theming.md#phase-2-colors-in-the-source) describes.

**What's left out.** One warning per kind per diagram, `W_IGNORED`, listing the lines: `click` with a callback, icons, images, fonts, sizes and animation settings. `click` with an `http`, `https`, `mailto` or relative address becomes a real link on the part's name. When that part also opens, opening wins and the link goes in the text below the drawing. Any other address is refused.

## Phase 4: Embedded diagrams and larger graphs

**One fence, several views.** Today a view and its fence are the same thing. The remark plugin, rename, the VS Code worker and the Playground all find a view by where its fence starts, and a publish fails if a view has no fence of its own. So before anything is embedded, each view records two ranges: its fence and its own body. The plugin replaces each fence once. The search for `%%@relay` and `%%@view` stops at the edge of an embedded body, so a marker inside doesn't mark the outer diagram.

**`mermaid id["Title"] { … }`** in a flowchart becomes a view inside that part (Mermaid allows it in state diagrams too, and those get it when they land), like a separate fence with `%%@view`. Its positions map back to the outer fence, so errors, repairs and rename work in place. Four levels, as in Mermaid. A part can't have both an embedded diagram and a fence.

A pasted file has no `%%@view`, so its outer diagram gets a generated path, `diagram-2` for the second in the document. Views opened from it work, but a link to one can break when diagrams are added above it, and the guide says to add `%%@view` for a lasting link. `%%@` lines inside an embedded diagram need `%%@relay 1` on the outer one, and the error says so.

**Larger graphs.** The limits are 24 parts, 40 links and six groups. They exist because a bigger drawing is hard to read. Real Mermaid files go past them. Raise them to 60, 100 and 16 for diagrams without a story, measure layout time on the largest, and warn from 25 parts up that some of it belongs inside a part (`W_CROWDED`).

## Risks

| Risk | What we do |
| --- | --- |
| Mermaid changes its syntax tree in 13.1 | One folder to fix. The table test shows what moved. If it becomes a habit, copy the parsers in; the license allows it |
| Someone's page runs an older Mermaid | Relay's guide marks the syntax that needs 13. Relay's own drawings don't depend on the page |
| Wider syntax makes worse drawings | Someone looks at the drawing of every documentation example before each phase closes |
