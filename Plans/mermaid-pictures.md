# Plan: Pie, XY, mindmap, timeline and Git graph, drawn by Mermaid

Skill: deliver. Profile: deliver. On resume, re-read shared/lane-dag.md before anything else.
plan_graph: /Users/riley/.claude/plugins/cache/claude-essentials/ce/6.3.2/shared/scripts/plan_graph.py
Started: 23 December 2026. Timebox: none. Landing branch: deliver/mermaid-run-6.
Gate: `npm run verify` (50s). When the command is affected, also `npm --prefix apps/cli run verify`. When the landing page is affected, also `npm run build:web && npm --prefix apps/landing run verify` (about 3 min). Filtered tests: `npm run build && node --test tests/<file>.test.mjs`. Typecheck: `npm run check`.
Runner: plain commands.
Worktree setup: `npm ci && npm run build`.
Suppressions: test.skip, test.only, test.todo, @ts-expect-error, @ts-nocheck
Manifests: apps/landing/package.json, apps/landing/package-lock.json, apps/vscode/package.json, apps/site/package.json, apps/site/package-lock.json, apps/cli/package.json, apps/cli/package-lock.json

**Status:** ready, 23 December 2026. No code yet.

This is run 6, the last of [RFC 032](../RFCs/032-mermaid.md), step 8. It turns [the pictures plan](pictures.md) into lanes. That plan owns the decisions, [DESIGN.md](../DESIGN.md#charts-mermaid-draws) and the [pie](../mocks/032/chart-pie.html) and [XY](../mocks/032/chart-xy.html) mocks own the look, and this file owns the order, the contracts and the tests. The mocks are locked and are acceptance criteria.

The base is 50b62fa. Every statement about Mermaid here comes from running 13.0.0, either in the trial (branch `trial/pictures`, 3296992) or while writing this plan.

## Spec

An author pastes a pie chart, an XY chart, a mindmap, a timeline or a Git graph, and gets it in Relay's colors, or their team's, with text anyone can read at any width. It can sit inside a part of any other diagram. Mermaid draws it, and Relay supplies the colors, the size, the heading, the legend of an XY chart and the version in words.

In scope:
- All five types, wherever a Relay figure works: a build, Read, Playground, VS Code, a published site, `renderSvg`, `renderFigure`, `renderSheet`, a Playground link, the `relay` command and its MCP server.
- An author's own colors and options, a team's colors, light, dark and `auto`.
- Mermaid's 74 documentation examples of these types, and its own test cases.

Out of scope:
- Steps, and anything that opens inside a picture. Tooltips, hover and links in labels.
- Icon packs and math in labels. Mermaid shows both as they are written, and Relay warns.
- Every rarer type. `journey`, `quadrantChart` and the rest stay source.
- Text in a web font. A web font never reaches an image.

Assumptions:
- Between phases 1 and 2 the other four types stay refused, as today.
- A picture's text is in the reader's system font, as Relay's own is.

Error model:
- As in the earlier runs. Public functions return `Result`, and a diagnostic has a code, a sentence, a repair and the exact token. [The messages](#what-an-author-sees) are settled.
- A drawing that fails is an error on its own fence. `arrange` in `publish/root.ts` already drops a view whose layout fails and stops its parent from opening it, so the rest of the root publishes.
- Tampered input is `E_PAYLOAD`.

Rules that hold in every lane:
- Every other type publishes the same bytes. `tests/published.test.mjs` pins five documents.
- `@mermaid-js/*` is exactly 13.0.0. Parsers are imported only in `src/source/mermaid/`, and what draws only in `src/picture/mermaid.ts`, which is only loaded with `import()`.
- The page's main script gets no larger than its limit. See [Budgets](#budgets).
- No color is ever chosen by Mermaid. A test finds any that is.
- No single-sided border, rule, bracket or divider, in a drawing, a table or a doc.
- New modules are `.ts`, at most about 250 lines, with functions under 40. Tests go through public entries and compare with literal values.
- The scaffold owns `src/contract.ts`, manifests, lockfiles, stubs and registration. A lane that needs one of those changed stops and asks.

### Dependencies

Phase 1's scaffold adds `@mermaid-js/mermaid-base` and `diagram-pie`, and phase 2's adds `diagram-xychart`, `diagram-mindmap`, `diagram-timeline` and `diagram-gitgraph`, all at exactly `13.0.0`, to `package.json` and `apps/site/package.json` with their lockfiles. All are MIT. `core` and `shared` are installed already. Together they are 2.2 MB unpacked. `scripts/candidate/notices.mjs` walks the dependencies, so their licenses are included without a change.

### Mermaid's own cases

From the tag `mermaid@13.0.0`, copied into `tests/mermaid/` with the names earlier runs used. The scaffold of each phase copies its own types.

| Type | Docs examples | `packages/conformance/corpus/` | Cases | Mermaid draws |
| --- | --- | --- | --- | --- |
| pie | 2 | `pie-cases`, `pie-v12-specs` | 174 | 118 |
| xychart | 8 | `xychart-cases`, `xychart-recovery`, `xychart-v12-specs` | 237 | 129 |
| mindmap | 15 | `mindmap-cases`, `mindmap-v12-specs` | 128 | 85 |
| timeline | 14 | `timeline-cases`, `timeline-v12-specs` | 127 | 100 |
| gitGraph | 35 | `gitGraph-cases`, `gitGraph-v12-specs` | 159 | 107 |

The docs pages are `packages/docs/syntax/{pie,xyChart,mindmap,timeline,gitgraph}.md`. `tests/pictures-cases.test.mjs` runs all of them: Relay draws what Mermaid draws, apart from a literal list of exceptions with their codes, and refuses what Mermaid refuses.

## How a picture gets its colors

This is the main decision, and it differs from the trial, which had one finished image for each mode.

Colors are chosen when a figure is written, by `renderSvg`, `renderFigure` or `renderSheet({ colors })`, long after a layout exists, and those functions are synchronous. So Mermaid draws once for each width, with a marker color for every variable, such as `#0b0001`. Relay replaces each marker with the name of a role, `fill="@fill1"`, and puts the real colors in when it writes the image. One drawing then serves light, dark and any team, and "no Mermaid color is left" is a plain test: every `fill` and `stroke` has to be a role, `none` or `transparent`.

It was tried on all 74 examples with their own settings, in light, dark, and a team's light and dark: 296 images and no color that isn't Relay's, the team's or the author's. The 539 test cases Mermaid draws gave one kind of stray, a series written `BAR`, which the prototype looked for with a pattern. The parsed model has it.

Mermaid is called with `theme: 'base'`, `deterministic: true`, `output: { cssVariables: false, dataAst: false }` and `fontFamily: 'system-ui, sans-serif'`. Without those, its output has CSS variables, `hsl(from …)` and `color-mix`, and a worker measures text differently from Node.

### Roles

`fill1` to `fill12`, `line1` to `line8`, and `paper ink heading muted line border stroke face tint` from the palette. `on-X` is the text on X.

- `fill1` to `fill6` are gateway, store, later, `#C9E08F` or `#4C6420`, tint, and `#F4A6A0` or `#8C3A35`, as DESIGN.md has them. Each is moved with `shade()` until ink reads at 4.5 to 1. Relay's own dark gateway and tint become `#4D59B8` and `#53655E`, which are written down because the mocks are locked. `fill7` to `fill12` are the same six mixed half with paper, and checked again.
- `line1` to `line3` are stroke, action and laterLine. `line4` to `line6` are store, the green and the red, moved until they have 4.5 to 1 on paper. Then they repeat.
- `on-fillN` is ink. `on-lineN` is paper or ink, whichever reads.
- `on-ownN` is the first of ink, paper, black and white that reads on the author's color.

Values this gives for Relay's own palette, for the tests:

| | Light | Dark |
| --- | --- | --- |
| fill1–6 | `8b9dff 8fdfe6 ffb0d5 c9e08f e4ece8 f4a6a0` | `4d59b8 1d6b74 8c3768 4c6420 53655e 8c3a35` |
| fill7–12 | `c5ceff c7eff3 ffd8ea e4f0c7 f2f6f4 fad3d0` | `313a69 194347 502941 30401d 34403c 502b27` |
| line1–6 | `36443e 2254b5 a62a70 2f7f86 687f2e ab5d57` | `a9bbb2 95baff ff9ccb 3f8d96 728a46 be6c67` |

### From Mermaid's variables to roles

"A / B" is the role where Mermaid uses the variable as a fill, and where it uses it as a stroke. The last column says which of the author's variables Relay takes, and how it uses the color. All others are ignored with a warning.

| Type | Variable | Role | Author's |
| --- | --- | --- | --- |
| pie | `pie1`–`pie12` | `fill1`–`fill12` | the same, ground |
| | `pieStroke1`–`12`, `pieEmptyStrokeColor` | stroke | `pieStrokeColor`, line |
| | `pieStrokeColor`, `pieOuterStrokeColor` | stroke | the same, line |
| | `pieLegendTextColor` | heading | the same, text |
| | `pieSectionTextColor`, `pieTitleTextColor` | ink | – |
| xychart, inside `xyChart` | `plotColorPalette`, in the order of the plots | bars `fillN`, lines `lineN`, each kind counted alone | the same list, ground for bars and line for lines |
| | `xAxisTitleColor`, `xAxisLabelColor`, and for `yAxis` | muted | the same, text |
| | `xAxisLineColor`, `xAxisTickColor`, and for `yAxis` | line | the same, line |
| | `backgroundColor` | paper | – |
| | `titleColor`, `dataLabelColor`, `dataLabelOutsideColor` | ink | – |
| | `legendTextColor` | heading | – |
| xychart, top level | `xyChartBarStrokeColor` | stroke | – |
| mindmap | `mainBkg`, `cScale0` | face / stroke | `git0` for the first, `cScale0`, area |
| | `nodeBorder` (the root's text, and the branches) | `on-face` / line | `gitBranchLabel0`, text |
| | `cScale1`–`11` | `fill1`–`11` / stroke | the same, area |
| | `cScaleLabel0`, `cScaleLabel1`–`11` | `on-face`, `on-fillN` | the same, text |
| | `textColor`, `lineColor`, `borderColorArray: [one]` | ink, line, stroke | `lineColor`, line |
| timeline | `timelineSlotFill0`–`11` | `fill1`–`12` | `cScale0`–`11`, area |
| | `cScaleLabel0`–`11` | `on-fillN` | the same, text |
| | `timelineSlotBorder0`–`11`, `borderColorArray: [twelve]` | stroke | – |
| | `textColor`, `lineColor` | ink, line | `lineColor`, line |
| gitGraph | `git0`–`git7` | `line1`–`line8` | the same, line |
| | `gitBranchLabel0`–`7` | `on-lineN` | the same, text |
| | `gitInv0`–`7` | paper / `lineN` | – |
| | `commitLabelColor`, `commitLabelBackground` | ink, paper | the same, text and area |
| | `tagLabelColor`, `tagLabelBackground`, `tagLabelBorder` | ink, tint, stroke | the same, text, area and line |
| | `primaryColor`, `mainBkg`, `gitCherryPickInk` | paper | – |
| | `nodeBorder`, `textColor`, `lineColor`, `commitLineColor` | stroke, ink, border, border | – |

Set without a role:
- pie: `pieOpacity: 1`, `pieStrokeWidth: 1.25`, `pieLegendStrokeWidth: 1.25`, `pieOuterStrokeWidth: 0`.
- xychart: `xyChartBarStrokeWidth: 1.25`, `xyChartLineWidth: 2`, both at the top level.
- mindmap: `mindmapRoundedNodes`, `mindmapOutlinedNodes` and `mindmapBorderEdges` true, `mindmapTintedNodes` and `useGradient` false, `mindmapRootFontWeight: 600`, `strokeWidth: 1.25`, `radius: 5`, `dropShadow: 'none'`. Without the first two, Mermaid draws a rule under each topic. An empty `borderColorArray` turns the map to one color.
- timeline: `timelineScaleColors: false` and `timelineTintedBoxes: true`, for the same reason, `timelineRadius: 5`, `timelineLabelOffset: '0.5 * padding'`, `timelineEventLabelShift: 0`, `strokeWidth: 1.25`, `dropShadow: 'none'`, `useGradient: false`.
- gitGraph: `gitNodeColors: false`, `gitPaletteColors: true`, `gitCommitRadius: 8`, `gitArrowWidth: 3`, `gitMergeRadius: 4`, `gitHighlightInnerSize: 9`, `gitReverseCrossSize: 4`, `gitBranchLabelRadius: 4`, `commitLabelFontSize: 13`, `tagLabelFontSize: 13`, `strokeWidth: 1.25`, `dropShadow: 'none'`, `useGradient: false`. The two font sizes answer the 10 px labels the trial found.

An author's color is used in one of four ways, following what Relay does for a part:
- area: stays as written, and the text on it changes when it can't be read.
- ground: one text color lies on all of them, so the color itself moves with `shade()` until ink reads. A bar without a value on it stays as written.
- text: stays if it has 4.5 to 1 on what it's on, else `on-` that.
- line: stays if it has 3 to 1 on paper, else moves until it does, keeping its hue so branches stay apart.

Each change of a written color is `W_CONTRAST`, with the sentence and repair `color/author.ts` has now, once for each mode.

## How each type is drawn

The column is 1088 px unless the author says otherwise, and a phone is 328. A drawing is never enlarged. "Fits" means its smallest text is at least 12 px after it's scaled down to the column. Each row is tried from the left, and the first that fits is used. When none does, the last is drawn at its natural size and scrolls in `.relay-map`. On a wide page that is `W_WIDE`, as for any type.

| Type | Wide | Phone |
| --- | --- | --- |
| Pie | Legend beside it, text 17. Then legend below | Legend below, with text at 18, 20 and 22 |
| XY | 720 × 384, or the column's width at the same proportions when that is narrower | 328 × 323 |
| Mindmap | Topics up to 200 px wide, text 15. Then up to 120 | Topics up to 120 px, text 13 |
| Timeline | The author's direction, text 15. Then `TD` | `TD`, text 24 |
| Git graph | The author's direction. Then `TB` | `TB`, with level labels |

Measured with the trial's samples and the docs: a pie of 490 × 538 comes to 12.05 px at 328. A long label makes it 527 wide and 11.2 px, which is why 20 is next. A timeline's `TD` is 610 wide whatever it says, so text of 24 becomes 12.9. A Git graph of two branches is 302 × 397 and isn't scaled. Six branches are 507 and scroll. A mindmap can't be narrower than about 750 with three levels on both sides, so it scrolls.

What Relay changes in each:
- Pie: slices under 1% have no wedge in Mermaid. They are in the legend and the table.
- XY: `showTitle` and `showLegend` false, `xAxis.showTick`, `yAxis.showTick` and `yAxis.showAxisLine` false. Relay draws the legend under the chart when there are two series or more.
- XY: values are in the bars when there is exactly one bar series and Mermaid sizes them at 12 px or more. It draws once with them, reads their size, and draws again without them if they're smaller. With two bar series one bar covers the other's value.
- XY: names along the bottom are turned with `labelRotation: -45` when they don't fit side by side, measured with `wordsWidth`. Mermaid lets them overlap.
- XY: a chart with bars starts at zero when its author gives no range. Mermaid starts it at the smallest value, so the lowest bar has no height. Relay rewrites the `y-axis` statement to `y-axis "Title" <min(0, lowest)> --> <max(0, highest)>`.
- Timeline: `leftMargin: 0`, `padding: 10`. Mermaid's own margins leave a third of the drawing blank.
- Git graph: the ground behind a commit's label is half see-through in Mermaid, so branch lines run through the words. Relay drops every `opacity`. When no commit has an ID or a message of its own, `showCommitLabel` is false, because the labels would be made-up numbers such as `0-9e3779b`. On a phone `rotateCommitLabel` is false.

The author's `width` and `height` for an XY chart, `rotateCommitLabel`, `legendPosition` and the rest are used on the wide drawing. On a phone Relay's own arrangement wins, and nothing is reported.

## What Mermaid gets

Only text Relay has put together, never the author's front matter or directives. `codeOf` already blanks those and comments. The reader also blanks `title`, `accTitle` and `accDescr` by their ranges, and rewrites a direction or an XY axis where the table above says so. The options go in as the config of the call.

So nothing in a document can set `securityLevel`, `secure`, `themeCSS`, `linkSchemes`, `layout` or a font, or make Mermaid load anything: Relay reads the author's settings itself and passes on only these, each checked for its kind.

| Type | Options the author can set |
| --- | --- |
| pie | `textPosition` 0 to 1, `donutHole` 0 to 0.9, `highlightSlice` (text), `legendPosition`. Variables `pieStrokeWidth` and `pieOuterStrokeWidth`, 0 to 12 |
| xyChart | `showDataLabel` and `showDataLabelOutsideBar` (true or false), `chartOrientation`, `width` and `height` 200 to 2000 |
| mindmap | `colorBy` (`branch` or `depth`), `maxNodeWidth` 120 to 400 |
| timeline | `disableMulticolor` |
| gitGraph | `showBranches`, `showCommitLabel`, `rotateCommitLabel`, `parallelCommits`, `mainBranchName` (text), `mainBranchOrder` 0 to 100. Variables `commitLabelFontSize` and `tagLabelFontSize`, 12 to 24 |

`config` in the front matter comes first, then each `%%{init}%%`, and the last one wins, as in Mermaid. Everything else is one `W_IGNORED` that names the keys, including `theme`, `look` and `logLevel`. RFC 032 has no named themes.

## What an author sees

| What | Code | Message. Repair |
| --- | --- | --- |
| Pie without slices | `E_UNSUPPORTED`, header | This pie chart has no slices. Add a line such as "Late parcel" : 42. |
| Pie where all are 0 | `E_UNSUPPORTED`, first value | Every slice of this pie chart is 0. Give at least one a value above 0. |
| Negative slice | `E_SYNTAX`, the value | A slice can’t be less than 0. Write a value of 0 or more. |
| Slice repeated | `W_IGNORED`, the line | Relay draws only the first slice called “A”. Give each slice its own name. |
| XY without a series | `E_SYNTAX`, header | This chart has nothing to draw. Add a line such as bar [12, 18, 9]. |
| Fewer or more values than names | `W_IGNORED`, the series | “Goal” has 5 values for 6 names. Give each name one value. |
| A bar covered in full | `W_HIDDEN`, the first series | Some bars of “2026” are hidden behind “2027”. Write the taller series first, or draw one of them as a line. |
| Second root in a mindmap | `E_SYNTAX`, the topic | A mindmap has one topic in the middle, and “B” is a second one. Indent it under the first. |
| Timeline without periods, Git graph without commits | `E_UNSUPPORTED`, header | This timeline has no periods. Add a line such as 2027 : First order. / This Git graph has no commits. Add commit id: "Start". |
| Commit ID repeated | `W_IGNORED`, the ID | Relay draws only the last commit called “a”. Give each commit its own ID. |
| Unknown branch, commit or merge | `E_REFERENCE`, the name | Mermaid's own sentence, without its backticks. |
| Any other mistake | `E_SYNTAX`, Mermaid's range | Mermaid's own sentence, as for other types. |
| Icons, math, links or HTML in a label | `W_IGNORED`, the header | Relay ignores icons in a mindmap. Remove it, or keep it for Mermaid. |
| Settings Relay leaves out | `W_IGNORED`, the first key | Relay ignores these settings: theme, logLevel. Remove them, or keep them for Mermaid. |
| Too much | `E_LIMIT`, the first one over | A diagram can have up to 24 slices. Split the diagram. |
| `%%@step`, `%%@send`, `%%@then`, `%%@poster`, `%%@state` | `E_UNSUPPORTED` | The sentence `still-commands.ts` has now. |
| Any other command but `%%@relay`, `%%@view` and `%%@summary` | `E_UNSUPPORTED` | This diagram can’t use %%@legend. Remove this command. |
| A command above the header | `E_SYNTAX` | Command before the chart. Put Relay commands after pie. |
| `%%@view shop.support.picture.more` | `E_REFERENCE` | Nothing opens inside a picture. Use the path of a part in another diagram. |
| `%%@same x shop.support.picture` | `E_REFERENCE` | A picture isn’t a part of a system. Borrow a part of the system. |
| Mermaid fails to draw it | `E_LAYOUT`, the view | Relay couldn’t draw this pie chart. Check it in Mermaid, or report this. The cause is kept |
| The drawing file didn't load | `E_LAYOUT`, the view | The code that draws charts didn’t load. Try again. |

Commands can be on any line after the header. All five parsers read `%%@view` there as a comment, and Relay blanks it anyway.

Limits, which are ours: 24 slices; 8 series of 60 values; 60 topics; 40 periods and 120 events; 100 commits and 12 branches. A drawing at those limits took 5 to 9 ms and was at most 105 KB before Relay removed the names Mermaid adds. A name is at most 80 characters, as in every type. Markdown in a label loses its marks through `readText`.

Titles:
- A chart's title is the last `title` statement, else `title` in the front matter, as in Mermaid. A mindmap has only the front matter, because `title Hello` there is a topic.
- At the root it's the view's title. Inside a part the view still takes the part's name, for the path and the button back, and the chart keeps its own in `picture.title`, which is the heading above the words. So `titledByParent` doesn't warn about a picture's title.

## The version in words

`<figcaption>` has the heading, the summary, `accDescr`, and one closed `<details class="relay-numbers">`. Nothing needs a script. The description of the drawing for a screen reader says the same in sentences.

| Type | Summary line | What opens |
| --- | --- | --- |
| Pie | See the numbers | A table: Name, Value, Share. Shares are whole percent, and "under 1%" |
| XY | See the numbers | A table: the x axis's title or "Name", then a column for each series. A series without a name is the y axis's title when it's the only one, else "Bars 1" or "Line 1". A missing value is "–" |
| Mindmap | See it as a list | Nested lists |
| Timeline | See it as a list | A list of periods under their sections, each with its events |
| Git graph | See it as a list | The commits in order: "Refunds, on payments, tagged v1.1-beta", "payments merged into main, tagged v1.2", "Card form copied to main". One without a name is "Commit 3" |

The table has pale rows with 2 px between them and no rules, as in the mock. Figures are right-aligned with tabular numerals, and it scrolls by itself when it's wider than the column.

## Contracts (scaffold commit)

A picture is a view with exactly one part, called `picture`, that nobody wrote. The trial made views with no parts instead, and had to change eight places that refuse an empty view, one that throws on it and two that count it. With one part all of those stay as they are.

```
src/
  picture/
    kinds.ts        the tables above for each type: variables, sizes, options, limits, words. Data only
    mermaid.ts      the drawing file: Mermaid's base and the plugins. The only import of either, loaded by draw.ts
    marks.ts        markers in, role names out, and only the allowed SVG kept
    draw.ts         tries the arrangements of a type for a width and returns the geometry
    paint.ts        role names to colors for one palette and mode; what it had to change
    svg.ts          the grammar a marked drawing has to match; used by marks.ts and the payload
  source/mermaid/
    pictures.ts     reads the types into a View with `picture`
    settings.ts     reads the author's front matter and directives for a picture
  payload/
    picture-scene.ts   checks a prepared picture
  render/
    picture.ts      the figure's image or images, and the XY legend
    picture-text.ts the words, tables and lists
```

```ts
// contract.ts
export type DiagramType = /* today's */ | 'picture'
export type PictureKind = 'pie' | 'xychart' | 'mindmap' | 'timeline' | 'gitGraph'
export interface Inside {
  type: DiagramType
  count: number
  /** What a picture is called: "Pie chart", "Chart", "Mindmap", "Timeline" or "Git graph". It's shown instead of the count. */
  name?: string
}
/** A color an author gave a picture. */
export interface OwnColor {
  name: string
  color: string
  use: 'area' | 'ground' | 'text' | 'line'
  /** On `text`, the mark it's drawn on. */
  on?: string
  range: Span
}
/** What a picture adds to a view. Its nodes are one part, `picture`. */
export interface Picture {
  kind: PictureKind
  /** The chart's own title, when the view is inside a part and has the part's name. */
  title?: string
  /** What Mermaid draws: only statements. */
  source: string
  options: Record<string, string | number | boolean>
  own: OwnColor[]
  data: PictureData
}
export type PictureData =
  | { kind: 'pie'; slices: { name: string; value: number }[] }
  | { kind: 'xychart'; x: { title: string; names: string[] }; y: { title: string }; series: { type: 'bar' | 'line'; name: string; values: (number | null)[] }[] }
  | { kind: 'mindmap'; topics: { name: string; depth: number }[] }
  | { kind: 'timeline'; sections: { name: string; periods: { name: string; events: string[] }[] }[] }
  | { kind: 'gitGraph'; commits: { name: string; branch: string; tags: string[]; merges?: string; copies?: string }[] }
// View gets `picture?: Picture`, there exactly when `type` is 'picture'.
// Geometry gets `picture?: { svg: string; width: number; height: number }`: a marked drawing, and the size it's shown at.

// picture/draw.ts
export function layoutPicture(view: View, width: number): Promise<{ geometry: Geometry; fit: Fit }>
// picture/paint.ts
export function paintPicture(svg: string, own: OwnColor[], ink: Ink, mode: 'light' | 'dark'): { svg: string; swaps: { own: number; mode: 'light' | 'dark' }[] }
// picture/svg.ts
export function isMarked(svg: string, own: number): boolean
// render/picture.ts. A figure passes its theme, so `auto` gets both images.
export function pictures(theme: 'auto' | 'light' | 'dark'): Draw
// render/picture-text.ts
export function pictureWords(view: Diagram): { label: string; html: string; spoken: string }
```

`Geometry.boxes` has one box over the image, with the name of the part as its line, so `checkGeometry` holds. `solves` is 0 and `routes` and `groups` are empty.

`limitsOf` in `payload/views.ts` gets `picture` with the limits of a Gantt chart. `shareParts` is already false for it: a picture is no system, and nothing opens in one.

### The image

`isMarked` accepts `svg g path circle rect polygon line text tspan` and nothing else, with these attributes, each with its own pattern: `viewBox transform d points x y x1 y1 x2 y2 cx cy r rx ry width height fill stroke stroke-width stroke-dasharray stroke-linecap font-family font-size font-weight font-style text-anchor dominant-baseline xml:space`. `fill` and `stroke` are a role, `none` or `transparent`. `font-family` is the one string above. `d`, `points` and numbers have only digits, signs and command letters. Text has only the five XML entities. The whole is at most 256 KiB.

`marks.ts` writes that form. It drops `id`, `class`, `style`, `role`, `opacity`, `aria-*` and `data-*`, where Mermaid repeats the author's text, and `title` and `desc`. It replaces `<a>` with what's in it: a Markdown link in a mindmap or a pie comes out as a real link. Anything else it doesn't know is a failure to draw, not something to pass on.

`render/picture.ts` paints it, gives the root `width` and `height` in pixels, since Mermaid writes `width="100%"`, adds the one `<style>` below, and writes `<image href="data:image/svg+xml,…">` with `encodeURIComponent`. For `auto` there are two, `class="relay-light"` and `class="relay-dark" display="none"`, and `figure.css` shows one with the selectors `scripts/styles.mjs` uses. A page without the stylesheet shows the light one.

```css
@supports not (-moz-appearance:none){text{font-optical-sizing:none}}
```

WebKit draws text in an image about 6% wider without it. No font is named besides `system-ui` and `sans-serif`.

A picture never has a story, so its scene is never published. What a page carries is the finished image and, in the index of a root, `{ "type": "picture", "count": 1, "name": "Pie chart" }`. A tampered index can change a word on a button, which is escaped. A tampered scene in memory has to pass `isMarked`, so what comes out is a still image whatever goes in.

### Hosts

- An `<img>` or `<image>` with a `data:` address needs `img-src data:`. It's missing in `apps/vscode/src/host.mjs:28`, `scripts/preview.mjs:101` and `:103`, and `scripts/demo/server.mjs:59`. `scripts/web/server.mjs`, `apps/vscode/src/views.mjs`, the candidate's server and the policy in `docs/install.md` have it.
- `renderSvg` gives a file with the image in it. The image also shows when that file is itself in an `<img>`, checked in Chromium and WebKit. Firefox is a test case.
- The worker of Read and Playground is built with splitting, so the drawing file is a chunk beside it. VS Code's worker is one CommonJS file, so esbuild puts the drawing code inside it and runs it on first use.
- The `relay` command marks `relay-diagrams/*` as external. The drawing file is resolved from the installed package and isn't bundled, so `apps/cli/build.mjs` doesn't change.

### Registration, all in the scaffold of phase 1

`contract.ts`; `picture` in `limitsOf`, `inside` and the scene table; `types` in `render/svg.ts`; the exclusion in `player/playable.ts`; `readers` in `scanner.mjs`; the `picture` field in `toView` and `graph.mjs`; the entry in `tests/diagram-types.mjs`, which has no `outside`, and the line in `any-inside-any` that skips such a type as an opener; stubs. No public export is added. `tests/candidate/consumer.test.mjs` gets a pie in the document it renders.

### Budgets

| Bundle, gzip | Today | With pie | With all five | Limit |
| --- | --- | --- | --- | --- |
| Main script of a page | 35,832 | 35,823 | 35,823 | 35,840, unchanged |
| `validate` | 257,805 | about 263,700 | about 286,700 | 266,240 now, 294,912 (288 KiB) from phase 1 |
| Drawing file, first request | – | 137,167 | 202,588, and 3,162 for a mindmap | 150 KiB in phase 1, 215 KiB in phase 2 |

The parsers' numbers are measured. Relay's own new code comes on top, and the limits leave about 8 KB for it.

The main script has 8 bytes free, and the new type costs 27. The scaffold pays for them with four edits that change no behavior, tried in this order on the built files: `insideText` returns `name ??` and looks the noun up without a variable; `!node.self === !opened`; no `?? null` before `sameInside`, which treats both alike; and "Invalid opened part." for "The opened part must say it is itself." If a real build comes out over the limit, the scaffold shortens another message in `payload/views.ts`. The limit doesn't move.

`validate` gets the parsers and a higher limit. The alternative is to load them when a document has a picture. `validateDocument` is synchronous, so it would have to become a promise or answer "can't tell yet", for every host that checks while someone types. That's a worse interface to save 28.9 KB, 11%, in code that only editors, builds and workers load. No published page has it.

`scripts/bundles.mjs` also checks that no entry's first download contains `mermaid-base` or a plugin's drawing code.

## Phases

Tests are written from the case lists before the lanes start, by another model than the lane's, and land red with the scaffold.

### Phase 1: A pie, everywhere a figure works

Demo: `npm run diagrams -- tests/fixtures/pie-inside.md --out .qa/pie`, a shop whose Support part holds the mock's pie. Then the same file in Read, and in VS Code: open Support and go back, light, dark and at 328 px. It looks like `mocks/032/chart-pie.html`.

Test cases:

| | Case | File |
| --- | --- | --- |
| 1 | The mock's pie gives four slices, its title, `showData` and one part | pictures-source |
| 2 | The last of two titles wins, a title in the front matter is used without one, and neither reaches `picture.source` | pictures-source |
| 3 | `accTitle` and `accDescr` in both forms, CRLF, an emoji and `&amp;` in a name, and a Markdown name without its marks | pictures-source |
| 4 | Each pie message above, at its token, with the text it covers | pictures-source |
| 5 | `donutHole` and `pie2` from the front matter and from a directive, where the later wins. A wrong kind, `secure`, `themeCSS`, `theme` and `fontFamily` are one warning that names them, and are nowhere in the options | pictures-source |
| 6 | Each command: three work after the header, on any line, and the rest give their message | pictures-source |
| 7 | An unmarked pie draws with `plain` and stays with the host without it. A bad unmarked one stays too | pictures-source |
| 8 | Inside a part it has the part's name and keeps its title, without a warning. Written in braces inside a flowchart part, the same | pictures-source |
| 9 | `%%@same` and `%%@view` that point into a pie | pictures-source |
| 10 | The pie at 720, 1088 and 328, and with long names: the smallest text is 12 px or more, and the size is what the drawing says | pictures-draw |
| 11 | Every color of every pie case and docs example is a role | pictures-draw |
| 12 | The same bytes in Node, in a worker thread and in a browser's module worker | pictures-draw |
| 13 | Labels with `<script>`, `<img onerror>`, `[x](javascript:…)` and `url(…)` come out as text, with no `a`, `href` or `style` | pictures-draw |
| 14 | A plugin that throws is an error on that fence, the parent's part opens nothing, and the other diagrams publish | pictures-draw |
| 15 | The table of fills and lines above, light and dark, literally | pictures-paint |
| 16 | With the `strange` palette, `renderSvg`, `renderFigure` and `renderSheet({ colors })` have no color of Relay's but the green and the red, which no palette holds | pictures-paint |
| 17 | An author's slice that ink can't be read on moves in that mode only, with one `W_CONTRAST` | pictures-paint |
| 18 | `auto` has two images and shows the right one for the system and for the host's setting. Without a stylesheet it shows the light one | pictures-page |
| 19 | The table has the numbers and shares from the source, closed, with "under 1%" and a slice of 0 | pictures-page |
| 20 | `renderSvg` has a title and a description, and shows in an `<img>` in three browsers | pictures-page |
| 21 | Each refused form: an element, attribute, color, entity, second root, comment, CDATA, `data:` in a path, an accessor and 256 KiB and one byte | pictures-payload |
| 22 | An index with another name, a count of 2 or a picture that opens something | pictures-payload |
| 23 | A pie in every type, wide and on a phone: it opens, closes and leaves the other views alone | any-inside-any |
| 24 | A page without a pie never requests the drawing file. One with a pie requests it once | pictures-hosts |
| 25 | Read, Playground and VS Code draw it under their real policies, with nothing in the console | pictures-hosts |
| 26 | `relay check` says "Pie chart" and the total doesn't count it as a part. `sheet --png`, a link there and back, and MCP's picture | apps/cli/tests/pictures.test.ts |
| 27 | `relay rename` of the part around it moves its path | apps/cli/tests/pictures.test.ts |
| 28 | The packed library and the VSIX draw a pie offline | tests/candidate |

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/source/, src/markdown/, src/parts.ts, tests/pictures-source-regressions.test.mjs, tests/mermaid.test.mjs, tests/markdown.test.mjs | contracts, src/source/mermaid/gantt.ts | tests/pictures-source.test.mjs, tests/pictures-cases.test.mjs | opus | pending | | cases 1 to 9 |
| b | M | src/picture/kinds.ts, src/picture/mermaid.ts, src/picture/marks.ts, src/picture/svg.ts, src/picture/draw.ts, src/layout/, src/core/prepare.ts, tests/pictures-draw-regressions.test.mjs | contracts, src/layout/gantt.ts | tests/pictures-draw.test.mjs | opus | pending | | cases 10 to 14 |
| c | M | src/picture/paint.ts, src/color/, src/payload/, src/render/, src/author/, tests/pictures-page-regressions.test.mjs | contracts, src/render/gantt.ts | tests/pictures-paint.test.mjs, tests/pictures-page.test.mjs, tests/pictures-payload.test.mjs | opus | pending | | cases 15 to 22 |
| d | S | apps/vscode/src/, apps/cli/src/, apps/web/, scripts/, src/reader/, tests/pictures-hosts-regressions.test.mjs | contracts, tests/gantt-reader.test.mjs | tests/pictures-hosts.test.mjs, tests/any-inside-any.test.mjs, apps/cli/tests/pictures.test.ts, tests/candidate/ | codex | pending | | the hosts' policies and budgets hold |

Cases 23 to 28 need all four lanes. Lane d proves its own part against the stubs, and the landing gate runs the cases.

#### Lane 1a brief

- Goal: a pie in Markdown becomes a view with one part and everything the drawing and the words need.
- Interface: `readPicture(source: string): Graph & { type: 'picture'; picture: Picture }` in `pictures.ts`; `readSettings(kind: PictureKind, source: string, locate: Locate): { title: string; options; own: OwnColor[]; warnings: Notice[] }` in `settings.ts`. It reads the names it may accept from `picture/kinds.ts`, which the scaffold fills in for the pie.
- Behavior:
  - `diagramType` recognizes `pie` followed by a blank, `;`, `:` or the end. `refuseOtherDiagram` corrects `Pie` with "Expected pie." and "Write pie in small letters.", and its list of what to use gains "a pie chart".
  - `parsePie` from `@mermaid-js/diagram-pie/language`, behind `checkSyntax`, like every other parser. A repeated slice arrives as Mermaid's warning, and its model keeps the first.
  - The title statement's node covers `title …`. In `pie title Pets` it's on the header's line, so blank only that range. Every title is blanked, not just the last.
  - The one part: `id: 'picture'`, the kind's name as its label, `shape: 'square'`, `generated: true`, no mention and no ID range. `contentsOf` in `parts.ts` gives `{ type: 'picture', count: 1, name }`.
  - `own` has each color with its range. `own[n]` is what `ownN` in a drawing means, so the order is the order in `kinds.ts`, not in the source.
  - Settings: keys of the front matter through `parseYaml`, where a quoted key counts. A directive's keys all have the directive's range.
- Entry points: `scan`, `select` with its `Start with …` list, `readView` for a block in braces, `toView`, `project`, `titledByParent`, `destination` and `lookUp` in `same.mjs`. `parse` alone, without a document, has to work.
- Invalid inputs: a header alone; `"A" : 1e3`, which Mermaid refuses at `e`; `config: 3`; a front matter that never closes; `pie1: url(x)`; a color of 300 characters.
- Mutations: blanking the whole header line for `pie title Pets`; taking the first title; letting an unknown key through; giving the part an ID an author can point at.
- Decisions already made: a chart's title isn't warned about inside a part. No color is judged here.
- Out of scope: the other four types, and anything about contrast.
- Done when: its test files pass, and `published.test.mjs` with them. `tests/mermaid.test.mjs:42` moves pie from the refused types to the drawn ones, and `journey` stays refused.

#### Lane 1b brief

- Goal: a prepared pie has two marked drawings that fit their columns.
- Interface: `layoutPicture`, `isMarked`, and in `marks.ts` `variables(kind, own)`, which returns the theme variables with a marker for each, and `marked(svg, markers)`, which returns the canonical drawing.
- Behavior:
  - `draw.ts` loads `mermaid.ts` with `import()` once and keeps the promise. A failed load isn't kept, so the next try loads again.
  - One `createMermaid()` for each load, with only our plugins registered. It isn't Mermaid's shared instance, so a host's own Mermaid isn't touched.
  - Markers are `#0b0001` and up. An author who writes that color gets their own color, because it never reaches Mermaid.
  - `marked` reads tags in order and writes them again. It checks its own result with `isMarked`.
  - The smallest text is the smallest `font-size` in the drawing, including the root's, times the scale.
  - `prepareFitted` gives a picture one phone width, 328, through `onePhoneWidth`, and never tries 288.
  - `LIMIT` from Mermaid becomes `E_LIMIT`. Anything else it throws is the `E_LAYOUT` above, with the cause.
- Entry points: `place` and `prepareFitted`. `layout()` in `relay-diagrams/layout` also takes a view, and has to give the same.
- Invalid inputs: a width of 100; a source that no longer parses, because someone changed the view; `own` with a color that isn't one.
- Mutations: reading the size of the slice text and not of the legend; dropping `deterministic`; taking `width="100%"` as a number; passing an unknown element through.
- Decisions already made: four `render` calls at most for one drawing. No cache.
- Out of scope: real colors, the words, and the other types' arrangements.
- Done when: its test files pass, and the drawing of the mock's pie at 720 is 663 × 450 or smaller.
- Review: lane. `isMarked` is what keeps a tampered payload harmless.

#### Lane 1c brief

- Goal: the drawing gets its colors, its place in the figure and its words, and nothing unsafe gets in.
- Interface: `paintPicture`, `pictures`, `pictureWords`, and `pictureScene: SceneType` in `picture-scene.ts`.
- Behavior:
  - `figure.ts` and `still` in `svg.ts` pass `pictures(theme)` the way `figure.ts` passes `plans(addresses)`. The palette is `view.palette`, else Relay's.
  - `paintScene` asks `paintPicture` for both modes and turns its swaps into warnings. It doesn't keep the colors, because `repainted` runs again with a host's.
  - The heading is `picture.title`, else the view's title. The part's name stays in the path.
  - `describe` uses `pictureWords().spoken` as the inventory. The kind's name is the title when there is no other.
  - `summarizeView` gives a picture `parts: 0`, `type: 'picture'` and `picture: 'pie'`, and `counts` in `describe.ts` says "Pie chart".
  - The disclosure is written into the HTML. `player.css` styles `.relay-walkthrough` only where a player ran, so `.relay-numbers` gets the same look in `figure.css`.
- Entry points: `renderFigure`, `renderSvg`, `renderSheet`, `drawView`, `write` in `root.ts`, `forDrawing`, `validateScene`. Printing shows the image the page shows.
- Invalid inputs: a palette from an older build; `own2` in a drawing with one own color; a `picture` on a flowchart; a pie without `picture`.
- Mutations: colors from the wrong mode in the second image; the swap reported once for both modes; a fixed table of fills that ignores the team; text in a cell that isn't escaped.
- Decisions already made: an author's stroke on a slice is used only when it has 3 to 1. Two images, not one with a media query, because the host can force a theme.
- Out of scope: the XY legend and the lists.
- Done when: its test files pass, and a screenshot of the mock's pie, wide and at 328, light and dark, matches the mock side by side.
- Review: lane. The payload rule is a public contract.

#### Lane 1d brief

- Goal: a pie shows in every host under that host's real policy, and no bundle grows unnoticed.
- Interface: none of its own.
- Behavior: `img-src data:` in the four places above, keeping each policy as strict otherwise. New limits and the check for drawing code in `bundles.mjs`. `scripts/pictures-sheet.mjs <files> --out <folder>` marks every fence of a docs page with `%%@relay 1` after its header and writes sheets in light, dark and the team colors in `tests/palettes.mjs`, wide and for a phone. The scaffold adds those colors there, readable ones, because `strange` is made to be told apart and not to be looked at. Playground recognizes a bare `pie`, as it does a bare `gantt`.
- Entry points: `scripts/preview.mjs` answers `/diagram.svg` under a policy of its own. Read's worker loads a chunk from its own folder, also under a base path such as `/relay/`.
- Invalid inputs: the drawing chunk answers 404. The pie is an error in place, and the rest of the page is there.
- Mutations: `img-src *`; the drawing file as part of the worker's first request; a policy fixed in the test and not in the host.
- Decisions already made: `apps/cli/build.mjs` stays as it is. The skill's text names no types, so it doesn't change in this phase.
- Out of scope: examples and docs.
- Done when: `tests/vscode.test.mjs`, `tests/packaging.test.mjs` and `node scripts/bundles.mjs` pass on the lane's branch.

### Phase 2: XY, mindmap, timeline and Git graph

Demo: `node scripts/pictures-sheet.mjs tests/mermaid/{pie,xychart,mindmap,timeline,gitGraph}-docs.md --out .qa/pictures`. The orchestrator looks at all 74 examples in light, dark and team colors, wide and on a phone, and writes what they found in the log. This step can't be skipped or handed to a lane.
Depends on: phase 1

The scaffold adds the four packages, their plugins to `mermaid.ts`, their docs and cases, and their rows in `kinds.ts` as data. After it, all contracts exist, so the lanes are the layers again.

Test cases:

| | Case | File |
| --- | --- | --- |
| 1 | One full example of each type gives its `PictureData`, literally | pictures-types-source |
| 2 | The messages above for these four, at their tokens. Every sentence of Mermaid's has its backticks removed | pictures-types-source |
| 3 | `xychart-beta`, `horizontal`, `BAR`, a line above the axis, labels on points, a numeric x axis and a missing value | pictures-types-source |
| 4 | A title for each type, and `title Hello` in a mindmap as the topic it is | pictures-types-source |
| 5 | `timeline XY` draws a period called XY, as Mermaid does. A Git graph's `TB:`, `BT:` and `LR:` | pictures-types-source |
| 6 | A bar hidden in full warns. One that shows a strip doesn't, and neither does a negative one over a positive one | pictures-types-source |
| 7 | All docs examples and test cases draw or give their listed code | pictures-cases |
| 8 | Every color in all of them is a role | pictures-cases |
| 9 | Every row of the table of arrangements, at 1088, 720 and 328, with 12 px or a scroll | pictures-types-draw |
| 10 | Bars start at zero without a range, keep the author's range, and go below zero for a negative value | pictures-types-draw |
| 11 | Values in one bar series at 720, none at 328, none with two series, none when the author turns them off | pictures-types-draw |
| 12 | Twelve names on a phone are turned, and no two overlap in a browser | pictures-types-draw |
| 13 | No topic, period or tag has text outside its box in Chromium and WebKit, with "WMWMWM" and Japanese | pictures-types-draw |
| 14 | A Git graph with no names has no labels, and one with a single ID has them | pictures-types-draw |
| 15 | Limits: the largest allowed draws within 256 KiB, one more is `E_LIMIT` | pictures-types-draw |
| 16 | An author's `cScale1`, `git1`, `plotColorPalette` and `tagLabelColor`, readable and not, with their text, in both modes and on a team's paper | pictures-types-draw |
| 17 | The XY legend: the author's words, bars as swatches, lines as lines, wrapped on a phone, in a team's colors | pictures-types-page |
| 18 | The table or list of each type, literally, and what a screen reader hears | pictures-types-page |
| 19 | Each type inside a flowchart part, a state and a Gantt task, opened and closed | pictures-types-page |

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/source/, tests/pictures-source-regressions.test.mjs | contracts, src/picture/kinds.ts | tests/pictures-types-source.test.mjs, tests/pictures-cases.test.mjs | opus | pending | | cases 1 to 8 |
| b | M | src/picture/, src/layout/, tests/pictures-draw-regressions.test.mjs | contracts, src/render/legend.ts | tests/pictures-types-draw.test.mjs | opus | pending | | cases 9 to 16 |
| c | M | src/render/, src/author/, tests/pictures-page-regressions.test.mjs | contracts, src/picture/paint.ts | tests/pictures-types-page.test.mjs | codex | pending | | cases 17 to 19 |

What the briefs, written during phase 1, have to say:
- a: `pictures.ts` may split by type when it passes 250 lines. The y axis has a source range when the author wrote one. Otherwise the new line goes after the header. A series' colors follow `model.plots`, which is in source order. A timeline's period text has trailing blanks. `customId` and `message` say whether a commit has a name.
- b: `paint.ts` is its job in this phase, for the text that follows an author's area, branch or tag. Rewriting a direction goes through the header's range. The second draw for bar values is part of the four calls.
- c: `Draw` returns `legend`, which `drawing.ts` already calls. A swatch is 30 × 20 with stroke at 1.25, a line sample 30 wide at 2, as in the mock.

### Phase 3: Guides, examples and the landing page

Demo: on the landing page, in the shop, open Reporting and then Dashboards, and see the shop's orders a day as a chart, with "See the numbers" below it. Then choose the same chart among Playground's examples.
Depends on: phase 2

No scaffold. The lanes share no file.

The live example goes inside the shop that's already on the page, so there's no new section and no new code. `shop.md` gets a fence `%%@view shop.reporting.dashboards` with an XY chart, "Orders a day", as bars for six months and a line for the goal. The page then shows a chart where a reader would look for one. A picture counts no parts, so the copy's "109 parts" stays true, and the 18 diagrams inside become 19 in `apps/landing/README.md` and the comment in `Scale.astro`. `tests/published.test.mjs` pins `shop.md`, so its hash is recorded again after someone has looked at the drawing. The text next to the shop gets one sentence: "Open Reporting, then Dashboards, for the orders of the last six months."

Test cases:

| | Case | File |
| --- | --- | --- |
| 1 | Each guide's example of a picture draws without a finding | pictures-guides |
| 2 | README, Product, the guides, the extension's README and AGENTS.md name the five types, and none says they are still to come or that Relay draws six | pictures-guides |
| 3 | `relay guide` prints the new section, and the skill tells an agent when to use a chart instead of a flowchart | apps/cli/tests/pictures-guide.test.ts |
| 4 | Playground has an example of each type. Each draws cleanly, and what it copies draws in a strict build | apps-pictures |
| 5 | Read and the VS Code preview draw all five on a phone's width and in dark | apps-pictures |
| 6 | On the landing page, Reporting and then Dashboards show the chart at 1440, 768 and 375 px in both themes, and Back returns twice | apps/landing/e2e/pictures.spec.ts |
| 7 | Without scripts the table is there and opens | apps/landing/e2e/pictures.spec.ts |
| 8 | The page requests no file of Mermaid's | apps/landing/e2e/pictures.spec.ts |

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | docs/, README.md, Product.md, Apps.md, Architecture.md, Language.md, DESIGN.md, AGENTS.md, .claude/rules/diagrams.md, RFCs/032-mermaid.md, Plans/README.md, Plans/pictures.md, apps/cli/src/guide/, apps/cli/README.md, tests/guides.test.mjs, tests/pictures-guides-regressions.test.mjs | contracts, Plans/mermaid-pictures.md | tests/pictures-guides.test.mjs, tests/docs.test.mjs, apps/cli/tests/pictures-guide.test.ts | opus | pending | | someone with only the guide writes each type |
| b | S | Examples/, apps/web/, apps/vscode/README.md, tests/apps-pictures-regressions.test.mjs | contracts, apps/web/examples.mjs | tests/apps-pictures.test.mjs, tests/playground.test.mjs | codex | pending | | the examples draw in all three apps |
| c | S | apps/landing/src/, apps/landing/README.md, tests/published.test.mjs | contracts, .claude/rules/landing.md | apps/landing/e2e/pictures.spec.ts, apps/landing/e2e/scale.spec.ts | opus | pending | | the chart is two steps into the shop |

What each document says:
- Language.md owns the options, the variables, the commands, the limits and the messages, from the tables here, and loses the five from its list of refused types.
- DESIGN.md gets mindmaps, timelines and Git graphs under "Charts Mermaid draws", the lines after the third, and the rule for bars that start at zero. "Not built yet" goes.
- docs/install.md: `img-src data:` is needed, what `plain` draws, the size of the drawing file, that publishing never sends it to a reader, and that a page's own font and its CSS variables don't reach a picture.
- The author guide says when each type is the right one, in a sentence each, and to write the taller bar series first.
- AGENTS.md: `picture/` in the map. Architecture.md: the marked drawing, and the second place that imports Mermaid.

## Where the source plans are wrong about the code

- "About 50 KB each" for Mermaid's chart packages: the base has to come too. Pie is 137 KB on first request and all five 203 KB. The trial's 279 KB is the same code as one file, with everything Mermaid would load later. Its layouts, themes and text output are in separate chunks we never ask for.
- "A light and a dark image" in the prepared data: one marked drawing for each width. Fixed images can't follow `renderFigure({ colors })`.
- "It has no parts": it has one, which nobody wrote.
- "The source in a closed disclosure": the table or list says the same to more people. The source is in the document.
- "Commands straight after the first line": any line after the header is safe.
- "Anything the author sets in the config wins": what's listed wins. The rest is named in a warning.
- The trial's "`publish/prepare.ts:96` drops the whole root": only when writing HTML fails. A drawing fails in `arrange`, which already keeps the rest.

## Decisions on the questions this plan raised

1. Marked drawings, so that one layout serves every palette.
2. One made-up part, so that no code has to accept an empty view.
3. One type, `picture`, with the kind inside. Page code then knows one name, and a sixth type would cost it nothing.
4. The parsers go in `validate`, and its limit goes up, so that checking stays synchronous.
5. The author's settings are read by Relay and never by Mermaid.
6. A chart says "Chart" on its part, because "XY" means nothing to most readers.
7. Bars start at zero, because a bar's length is what people compare.
8. Values are in the bars only with one bar series.
9. A Git graph where nothing has a name shows no names.
10. A mindmap scrolls on a phone. Mermaid has no narrow layout for it, and the list is right below.
11. An author's fill stays and its text changes, as on a part. Only where one text color is on several fills does the fill change.
12. A bar that can't be seen is a warning, not an error, because Mermaid accepts it and the table has it.
13. The landing page's example is inside the shop, not in a section of its own.

No question is left for the owner.

## Log

- 23 December 2026: written on `plan/pictures`, from 50b62fa. Nothing is built.

## Follow-ups

- With only shapes, text and roles left in a drawing, it could go into the figure as SVG and not as an image. Colors would follow CSS variables, WebKit's text wouldn't need a fix, and no host would need `img-src data:`. RFC 032 settled on an image, so this run keeps it.
