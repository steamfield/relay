# Plan: Charts and other types, drawn by Mermaid

**Status:** proposed, 22 December 2026. The [pie](../mocks/032/chart-pie.html) and [XY](../mocks/032/chart-xy.html) designs are locked, 23 December 2026, with rules in [DESIGN.md](../DESIGN.md#charts-mermaid-draws). No code yet. Decisions are in [RFC 032](../RFCs/032-mermaid.md). Needs [the foundation](mermaid-flowcharts.md#phase-1-parsers-and-link-ids) and [color roles](theming.md#phase-1-color-roles-and-host-colors). Comes after the [agent tools](agent-tools.md).

## Which types

| Types | What happens |
| --- | --- |
| Pie, XY chart, mindmap, timeline, Git graph | Mermaid draws them, in Relay's colors |
| [Gantt](gantt.md) and the other types with their own plan | Relay draws them |
| Everything else | Stays as source, as now |

We have no usage numbers behind the first row. It's our judgment of what turns up most in READMEs and design docs. Adding a type is one line and a look at its drawings, so a request can decide it.

The result is a still figure. It can sit inside a part, nothing in it opens, and `%%@step` is an error that says this type can't play.

## Why not OpenChart

OpenChart can draw pie and XY charts here. We tried it with data from Mermaid's documentation, and it needed no browser and no changes. It's still the wrong fit:

- It covers two of the five types, so the picture path below is needed anyway, and that path draws both.
- Every option in Mermaid's chart syntax would need a mapping. One documented pie sets a donut hole and a pulled-out slice, and Mermaid draws those already.
- It adds 378 KB compressed. Mermaid's two chart packages are about 50 KB each.
- A quadrant chart needs its labels built from annotations, there's no radar, and Sankey can't draw on a server. Closing those means work in OpenChart for Relay's sake.

Mermaid's pie, bar chart and Gantt look at home in Relay's colors. We drew them to check.

## Phase 1: A picture in a figure

| Concern | Decision |
| --- | --- |
| Drawing | `@mermaid-js/mermaid-base` and one package per type, pinned to `13.0.0`. They load when a document has such a type, as a file next to the worker. Published pages carry only the finished SVG |
| Placement | An `<image>` inside Relay's own `<svg>`, once for wide and once for phone. The explorer expects those two drawings and its camera copies them, so a bare `<img>` would make every connected view on the page fail to open |
| Safety | The image has a `data:` address. An SVG in an image can't run scripts, load anything or clash with IDs on the page. The VS Code preview blocks those addresses today and needs `img-src data:` |
| Colors | The theme's roles, passed as Mermaid theme variables. Each type has a short table from its variables to roles, because one left out keeps Mermaid's color: the Gantt we drew had a pure red task. Charts have [their own order of fills](../DESIGN.md#charts-mermaid-draws), and a team's colors are darkened or lightened until the text on them reads. An `auto` figure holds a light and a dark image, and CSS shows one |
| Title | Relay shows it as the figure's heading and leaves it out of what Mermaid draws. XY has `showTitle: false`. A pie has no such option, so its title is cut from the text Mermaid gets, by the range the parser gives |
| Text version | The title, `accTitle` and `accDescr`, and the source in a closed disclosure. On a chart the disclosure says "See the numbers" and starts with a table of them |
| Commands | `%%@view` and `%%@summary` only, straight after the diagram's first line. That position is safe in every type |
| Inside a part | The part says what's in it, "Pie chart", instead of a count. [Sequence phase 2](sequence.md#inside-other-diagrams) makes room for that in the index |
| Published data | A picture view has a size, a light and a dark image, and its text. It has no parts, links or story. Every view needs a part today, so this is a second kind of view in the check |
| Phone | Drawn again for the column where the type has a size, as XY does. Otherwise its text is set larger and the picture scaled down, as for a pie. Scrolled if its text would still go under 12 px |
| Author's options | Relay's settings are defaults. Anything the author sets in the diagram's own config wins, except a legend position that doesn't fit the column |
| When | Marked with `%%@relay 1`, or unmarked where [`plain`](mermaid-flowcharts.md#phase-2-pieces-every-type-uses) is on |

**What drawing the mocks showed.** Mermaid 13.0.0 ran in Node with no browser and both charts look right in Relay's colors, shown through `<image>` in Chromium. These need care:

- The SVG has a width of 100% and no height. Inside an image it needs both in pixels, from its `viewBox`.
- A pie's slices are 70% opaque and its legend squares aren't, so the two don't match until `pieOpacity` is 1.
- A legend square has no outline unless each slice has its own, `pieStroke1` to `pieStroke12`.
- `xyChartBarStrokeColor` and `xyChartBarStrokeWidth` go at the top level of the theme variables. Inside the `xyChart` section they are ignored without a warning.
- XY has one list of colors for bars and lines, in the order they are written. Relay reads the parsed plots first, so a line never gets a pale fill.
- XY drops its legend without a warning when it doesn't fit, which happens on a phone. Relay turns it off and draws its own.
- XY sizes the values in bars from the bar's width, about 10 px on a phone. They are turned off when they would be under 12 px.
- XY leaves a small gap below zero, so a bar starts slightly under its 0 label. We can't change that from outside.

**First, a trial:** a pie chart inside a part, opened and closed in Read and in VS Code, light and dark. We know the picture shows in an `<img>` and in an `<image>` in Chromium. We haven't tried the camera, other browsers or Mermaid inside our worker. If one fails, this phase changes before anything else is built on it.

**Done when** the pie chart works everywhere a Relay figure does.

## Phase 2: The other four

Turn on XY, mindmap, timeline and Git graph.

**Done when** someone has looked at all 74 documentation examples of the five types in Relay's colors, light and dark, and one with a custom theme.

## Tests

- A label holding markup shows as text.
- A page without one of these types never requests Mermaid's drawing file.
- A drawing that fails reports an error on that fence and the rest of the document still publishes.
- The table in a pie's text version has the numbers from the source.
- A picture inside a part opens and closes, on a page with other connected views that still open.
