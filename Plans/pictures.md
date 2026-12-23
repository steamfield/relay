# Plan: Charts and other types, drawn by Mermaid

**Status:** proposed, 22 December 2026. Not started. Decisions are in [RFC 032](../RFCs/032-mermaid.md). Needs [the foundation](mermaid-flowcharts.md#phase-1-parsers-and-link-ids) and [color roles](theming.md#phase-1-color-roles-and-host-colors). Comes after the [agent tools](agent-tools.md).

## Which types

| Types | What happens |
| --- | --- |
| Pie, XY chart, Gantt, mindmap, timeline, Git graph | Mermaid draws them, in Relay's colors |
| Everything else Relay doesn't draw | They stay as source, as now |

We have no usage numbers behind the first row. It's our judgment of what turns up most in READMEs and design docs. Adding a type is one line and a look at its drawings, so a request can decide it.

The result is a still figure. It can sit inside a part, nothing in it opens, and `%%@step` is an error that says this type can't play.

## Why not OpenChart

OpenChart can draw pie and XY charts here. We tried it with data from Mermaid's documentation, and it needed no browser and no changes. It's still the wrong fit:

- It covers two of the six types, so the picture path below is needed anyway, and that path draws both.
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
| Colors | The theme's roles, passed as Mermaid theme variables. Each type has a short table from its variables to roles, because one left out keeps Mermaid's color: the Gantt we drew had a pure red task. An `auto` figure holds a light and a dark image, and CSS shows one |
| Text version | The title, `accTitle` and `accDescr`, and the source in a closed disclosure. Charts also get a table of their numbers |
| Commands | `%%@view` and `%%@summary` only, straight after the diagram's first line. That position is safe in every type |
| Inside a part | The part says what's in it, "Gantt chart", instead of a count |
| Phone | Scaled down to the column, and scrolled if its text would go under 12 px |
| When | In Read, Playground and VS Code: always. On a published site: fences with `%%@relay 1`, because the site may have its own Mermaid. `pictures: true` turns it on for all |

**First, a trial:** a Gantt chart inside a part, opened and closed in Read and in VS Code, light and dark. We know the picture shows in an `<img>` in Chromium. We haven't tried `<image>`, the camera, other browsers or Mermaid inside our worker. If one fails, this phase changes before anything else is built on it.

**Done when** the Gantt chart works everywhere a Relay figure does.

## Phase 2: The other five

Turn on pie, XY, mindmap, timeline and Git graph.

**Done when** someone has looked at all 85 documentation examples of the six types in Relay's colors, light and dark, and one with a custom theme.

## Phase 3: Diagrams over Relay's limits

A flowchart with too many parts can become a Mermaid picture, with a warning, if it has no steps and nothing opens from it. One big diagram inside a part then can't fail a whole site. With steps or parts that open, Relay's error stays. The same goes for sequence, state, ER and class diagrams.

## Tests

- A label holding markup shows as text.
- A page without one of these types never requests Mermaid's drawing file.
- A drawing that fails reports an error on that fence and the rest of the document still publishes.
- The table in a pie's text version has the numbers from the source.
- A picture inside a part opens and closes, on a page with other connected views that still open.
