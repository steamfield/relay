# Plan: Charts and other types, drawn by Mermaid

**Status:** done, merged to local `main` 24 December 2026. Since 25 December Relay draws these types itself, in [its own design](picture-design.md). [The lanes](mermaid-pictures.md) have the contracts, the tests and the exact tables. The [pie](https://github.com/steamfield/relay/blob/research-archive/mocks/032/chart-pie.html) and [XY](https://github.com/steamfield/relay/blob/research-archive/mocks/032/chart-xy.html) designs are locked, 23 December 2026, with rules in [DESIGN.md](../../DESIGN.md#charts-mermaid-draws). Where the two plans differ, the lanes are newer. Decisions are in [RFC 032](../../RFCs/032-mermaid.md). Needs [the foundation](mermaid-flowcharts.md#phase-1-parsers-and-link-ids) and [color roles](theming.md#phase-1-color-roles-and-host-colors). Comes after the [agent tools](agent-tools.md).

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
- It adds 378 KB compressed. Mermaid's base and its pie are 137 KB, and all five types are 203 KB. Pages for readers get neither.
- A quadrant chart needs its labels built from annotations, there's no radar, and Sankey can't draw on a server. Closing those means work in OpenChart for Relay's sake.

Mermaid's pie, bar chart and Gantt look at home in Relay's colors. We drew them to check.

## Phase 1: A picture in a figure

| Concern | Decision |
| --- | --- |
| Drawing | `@mermaid-js/mermaid-base` and one package per type, pinned to `13.0.0`. They load when a document has such a type, as a file next to the worker. Published pages carry only the finished SVG |
| Placement | Shapes and text inside Relay's own `<svg>`, once for wide and once for phone, as the face of the view's one part. The explorer expects those two drawings and that part, and its camera copies them, so a bare `<img>` would make every connected view on the page fail to open |
| Safety | Relay reads Mermaid's drawing with a strict parser that knows a few shapes and text, and writes new markup from what it read. No script, link, style, ID or address gets through, so no host's policy has to change |
| Colors | The theme's roles. Mermaid draws with a marker color for each of its variables, and Relay puts the real color in when it writes the figure, so one drawing serves light, dark and a team's colors. Each type has a short table from its variables to roles, because one left out keeps Mermaid's color: the Gantt we drew had a pure red task. Charts have [their own order of fills](../../DESIGN.md#charts-mermaid-draws), and a team's colors are darkened or lightened until the text on them reads. An `auto` figure holds one drawing, and CSS changes its colors as in any other |
| Title | Relay shows it as the figure's heading and leaves it out of what Mermaid draws. XY has `showTitle: false`. A pie has no such option, so its title is cut from the text Mermaid gets, by the range the parser gives |
| Text version | The title, `accTitle` and `accDescr`, and a closed disclosure. On a chart it says "See the numbers" and holds a table. A mindmap is a nested list, a timeline a list of periods, and a Git graph its commits in order, under "See it as a list" |
| Commands | `%%@relay`, `%%@view` and `%%@summary` only, on any line after the diagram's first. All five parsers read them there as comments |
| Inside a part | The part says what's in it, "Pie chart", instead of a count. [Sequence phase 2](sequence.md#inside-other-diagrams) makes room for that in the index |
| Published data | A prepared picture has one marked drawing for each width, and its data. It has one part, which nobody wrote, because every view needs one. It has no links or story, so a page carries only the finished drawings, the words and an entry in the index |
| Phone | Drawn again for the column where the type has a size, as XY does. Otherwise its text is set larger and the picture scaled down, as for a pie. A timeline and a Git graph run from top to bottom. Scrolled if its text would still go under 12 px, which is the case for most mindmaps and for a Git graph of three branches or more |
| Author's options | Relay's settings are defaults. The author's colors win, and so do the options in [the lanes' list](mermaid-pictures.md#what-mermaid-gets). Relay reads them itself, so nothing else reaches Mermaid, and a warning names what was left out. A size or a legend position that doesn't fit the column gives way, and a color nobody could read is adjusted |
| When | Marked with `%%@relay 1`, or unmarked where [`plain`](mermaid-flowcharts.md#phase-2-pieces-every-type-uses) is on |

**Inline since 23 December 2026.** The first version of this plan put each drawing in an `<image>` with a `data:` address. By then only checked shapes, text and names of colors were left in it, so the image protected nothing more. It cost a second copy for dark, a wider policy in four hosts and a fix for WebKit's text. A prototype opened and closed an inline pie in three browsers with images forbidden.

**What drawing the mocks showed.** Mermaid 13.0.0 ran in Node with no browser and both charts look right in Relay's colors, shown through `<image>` in Chromium. These need care:

- The SVG has a width of 100% and no height. Its size comes from its `viewBox`, which doesn't always start at 0.
- A pie's slices are 70% opaque and its legend squares aren't, so the two don't match until `pieOpacity` is 1.
- A legend square has no outline unless each slice has its own, `pieStroke1` to `pieStroke12`.
- `xyChartBarStrokeColor` and `xyChartBarStrokeWidth` go at the top level of the theme variables. Inside the `xyChart` section they are ignored without a warning.
- XY has one list of colors for bars and lines, in the order they are written. Relay reads the parsed plots first, so a line never gets a pale fill.
- XY drops its legend without a warning when it doesn't fit, which happens on a phone. Relay turns it off and draws its own.
- XY sizes the values in bars from the bar's width, about 10 px on a phone. They are turned off when they would be under 12 px.
- XY leaves a small gap below zero, so a bar starts slightly under its 0 label, and a bar for 0 has a height. Relay ends the bars at zero when it writes the drawing again.

Drawing the other types for the lanes added these:

- XY starts its bars at the smallest value when the author gives no range, so the lowest bar has no height. Relay asks for an axis from zero.
- XY draws several bar series on top of each other. Relay puts them side by side.
- XY lets long names along the bottom overlap. Relay turns them.
- A mindmap and a timeline have a rule under each box in Mermaid's default look. Two settings give them outlines.
- A Git graph labels a commit without a name with a made-up number. Relay shows the author's ID or message instead, and nothing when there is neither.

**The trial** opened and closed a pie inside a part in Chromium, WebKit and Firefox, light, dark and on a phone, without a blank frame. Mermaid ran in Node, in a worker and in an edge runtime, and drew the same bytes in each once `deterministic` was on. The explorer, the camera and the reader needed no change. The trial used an image. WebKit draws text in one about 6% wider, which is one more reason the drawing is inline now.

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
