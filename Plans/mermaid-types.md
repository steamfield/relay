# Plan: Every other Mermaid type

**Status:** proposed, 22 December 2026. Not started. Decisions are in [RFC 032](../RFCs/032-mermaid.md). Needs [phase 1 of the flowchart plan](mermaid-flowcharts.md#phase-1-parsers-and-link-ids).

## Who draws what

| Types | Drawn by | Why |
| --- | --- | --- |
| Flowchart, sequence | Relay | [Flowcharts](mermaid-flowcharts.md), [sequence](sequence.md) |
| State, ER, class | Mermaid first, then Relay in phases 2 to 4 | They describe systems and share the flowchart's parts and links |
| Swimlane, C4, architecture, block, requirement, use case | Mermaid. Relay if people ask | Also parts and links, but a Relay flowchart with groups says most of it |
| Mindmap, timeline, Gantt, Git graph, journey, kanban, tree view, fishbone, event modeling, agent flow, ZenUML | Mermaid | They don't describe a system someone would open and step through |
| Pie, XY, quadrant, radar, Sankey, treemap, Venn, packet, railroad, Wardley, Cynefin, JSON | Mermaid | Charts and reference drawings |

## Phase 1: Mermaid draws the rest

A diagram Relay doesn't draw goes to Mermaid 13, which returns an SVG. Relay places it in a figure like any other.

| Concern | Decision |
| --- | --- |
| When | In Read, Playground and VS Code: every type Relay doesn't draw. On a published site: only fences with `%%@relay 1`, because the site may have its own Mermaid. `mermaidPictures: true` turns it on for all |
| Diagrams Relay draws, but not this one | Also go to Mermaid with a warning, for example one over the size limit, if nothing would be lost: it has no steps and nothing opens from it. That includes marked ones, since every diagram inside a part has to be marked and one big one shouldn't fail a whole site. With steps, or parts that open, Relay's error stays |
| Look | Relay's ink, line, surface and font, passed as Mermaid theme variables. Drawn twice, light and dark |
| Placement | An `<image>` inside Relay's own `<svg>`, once for wide and once for phone. The explorer expects those two drawings and its camera copies them, so a bare `<img>` would make every connected view on the page fail to open |
| Safety | The image has a `data:` address. The VS Code preview blocks those today and needs `img-src data:` in its policy. An SVG in an image can't run scripts, load anything or clash with IDs on the page. The author's text is untrusted, as everywhere else |
| Text version | The diagram's `accTitle` and `accDescr` if written, and its source in a closed disclosure |
| Inside a part | `%%@view shop.payments` works on any type. The part says what's inside, "Gantt chart", instead of a count. Nothing in the picture opens |
| Commands | `%%@view` and `%%@summary` only, straight after the diagram's first line. That position is safe in every type. The end isn't: in a JSON diagram a command there breaks Mermaid. `%%@step` is an error that says this type can't play |
| Phone | The picture scales down to the column. If its text would go under 12 px, it scrolls instead |
| Size | All of Mermaid is about 930 KB compressed. It loads only when a document has such a diagram, as a separate file next to the worker |

The view index gains an entry type for a view with a picture and no parts. The explorer moves the camera into the part and out again as it does now.

**First, a trial.** One Gantt chart inside a part, opened and closed in Read and in VS Code, light and dark. It tests everything above that we haven't tried: the picture in an `<image>`, its fonts, the camera, the policy and Mermaid inside our worker. If Mermaid's fonts or colors don't hold up, this phase changes before the rest is built.

**Done when** every example on all 34 pages of Mermaid's documentation displays in Playground, in light and dark, and the shop example has a Gantt chart inside a part.

**Tests:** one document with one diagram of each type; an SVG label holding markup shows as text; a page that has no such diagram never requests the Mermaid file; a build where Mermaid fails reports an error on that fence and keeps the rest.

## Phase 2: State diagrams

The closest to a flowchart. States are rounded parts, transitions are links, a composite state is a group that can also be opened, and `<<choice>>` is a decision. The start and end marks, forks and joins are new small shapes. `--` regions sit side by side inside the group.

A story moves through states: `%%@send idle -> paid` marks the transition, and the part it reaches becomes the current one.

## Phase 3: ER diagrams

Entities are parts with rows. Relay has a row layout for status boards, which this extends to a type, a name and a key. Link ends need crow's-foot marks. For a reader who isn't an engineer, each end is also in words in the text version: "one customer has many orders".

Entities with many fields are tall, so an entity with more than eight shows the keys and "9 more fields", and the text version has them all.

## Phase 4: Class diagrams

The ER row work, plus two sections per part (fields and methods) and six link ends. Namespaces are groups.

## Before starting phases 2 to 4

Look again. Mermaid's drawing in Relay's colors may be good enough, and the time may be better spent elsewhere. Each of these gets its own mock and its own yes from Riley.
