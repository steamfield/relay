# Plan: Pie, XY, mindmap, timeline and Git graph, drawn by Mermaid

Skill: deliver. Profile: deliver. On resume, re-read shared/lane-dag.md before anything else.
plan_graph: /Users/riley/.claude/plugins/cache/claude-essentials/ce/6.3.2/shared/scripts/plan_graph.py
Started: 23 December 2026. Timebox: none. Landing branch: deliver/mermaid-run-6.
Gate: `npm run verify` (50s). When the command is affected, also `npm --prefix apps/cli run verify`. When the landing page is affected, also `npm run build:web && npm --prefix apps/landing run verify` (about 3 min). Filtered tests: `npm run build && node --test tests/<file>.test.mjs`. Typecheck: `npm run check`.
Runner: plain commands.
Worktree setup: `npm ci && npm --prefix apps/cli ci && npm run build:cli`.
Suppressions: test.skip, test.only, test.todo, @ts-expect-error, @ts-nocheck
Manifests: apps/landing/package.json, apps/landing/package-lock.json, apps/vscode/package.json, apps/site/package.json, apps/site/package-lock.json, apps/cli/package.json, apps/cli/package-lock.json

**Status:** done, merged to local `main` 24 December 2026.

This is run 6, the last of [RFC 032](../../RFCs/032-mermaid.md), step 8. It turns [the pictures plan](pictures.md) into lanes. That plan owns the decisions, [DESIGN.md](../../DESIGN.md#charts-mermaid-draws) and the [pie](https://github.com/steamfield/relay/blob/research-archive/mocks/032/chart-pie.html) and [XY](https://github.com/steamfield/relay/blob/research-archive/mocks/032/chart-xy.html) mocks own the look, and this file owns the order, the contracts and the tests. The mocks are locked and are acceptance criteria.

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
- Text in a web font. A picture's text is in the reader's system font, as Relay's own is.

Assumptions:
- Between phases 1 and 2 the other four types stay refused, as today.
- An unmarked picture is drawn where `plain` is on, as any other type is.

Error model:
- As in the earlier runs, and a mistake in an unmarked picture behaves as one in any other unmarked diagram: `E_SYNTAX` is an error, and `E_UNSUPPORTED` or `E_LIMIT` leaves the fence to the host with a warning. Public functions return `Result`, and a diagnostic has a code, a sentence, a repair and the exact token. [The messages](#what-an-author-sees) are settled.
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
| xychart | 8 | `xychart-cases`, `xychart-recovery`, `xychart-v12-specs` | 237 | 102 |
| mindmap | 15 | `mindmap-cases`, `mindmap-v12-specs` | 128 | 85 |
| timeline | 14 | `timeline-cases`, `timeline-v12-specs` | 127 | 99 |
| gitGraph | 35 | `gitGraph-cases`, `gitGraph-v12-specs` | 159 | 107 |

The docs pages are `packages/docs/syntax/{pie,xyChart,mindmap,timeline,gitgraph}.md`. 70 of their 74 examples are in `mermaid-example` fences, which Relay leaves to the host. The copies keep them, and `docsExamples` in `tests/pictures-fixtures.mjs` reads both names. Every run over the docs checks the number in this table first, and the number of views it drew after. `tests/pictures-cases.test.mjs` runs all of them: Relay draws what Mermaid draws, apart from a literal list of exceptions with their codes, and refuses what Mermaid refuses.

## How a picture gets its colors

This is the main decision, and it differs from the trial, which had one finished image for each mode.

Colors are chosen when a figure is written, by `renderSvg`, `renderFigure` or `renderSheet({ colors })`, long after a layout exists, and those functions are synchronous. So Mermaid draws once for each layout, with a marker color for every variable, such as `#0b0001`. Relay replaces each marker with the name of a role, `fill="@fill1"`, and that marked drawing is what a prepared diagram holds. The renderer reads it with a strict parser and writes its shapes into Relay's own SVG, with real colors. One drawing then serves light, dark and any team, and "no Mermaid color is left" is a plain test: every `fill` and `stroke` has to be a role, `none` or `transparent`.

It was tried on all 74 examples with their own settings, in light, dark, and a team's light and dark: 296 images and no color that isn't Relay's, the team's or the author's. The 539 test cases Mermaid draws gave one kind of stray, a series written `BAR`, which the prototype looked for with a pattern. The parsed model has it.

Mermaid is called with `theme: 'base'`, `deterministic: true`, `output: { cssVariables: false, dataAst: false }` and `fontFamily: 'system-ui, sans-serif'`. Without those, its output has CSS variables, `hsl(from …)` and `color-mix`, and a worker measures text differently from Node.

### Roles

`fill1` to `fill12`, `line1` to `line8`, `own0` and up for an author's colors, and `paper ink heading muted line border stroke face tint` from the palette. `on-X` is the text on X, and `text-ownN` a line's color used for words.

- `fill1` to `fill6` are gateway, store, later, `#C9E08F` or `#4C6420`, tint, and `#F4A6A0` or `#8C3A35`, as DESIGN.md has them. Each is moved with `shade()` until ink reads at 4.5 to 1. Relay's own dark gateway and tint become `#4D59B8` and `#53655E`, which are written down because the mocks are locked. `fill7` to `fill12` are the same six mixed half with paper, and checked again.
- `line1` to `line3` are stroke, action and laterLine. `line4` to `line6` are store, the green and the red, moved until they have 4.5 to 1 on paper. Then they repeat.
- `on-fillN` is ink. `on-lineN` is paper or ink, whichever reads.
- `on-ownN` is the first of ink, paper, black and white that reads on the author's color.

The roles from the palette are drawn as tokens, with `data-fill` and `data-stroke`, so a page and the camera change them as in any drawing. The others are worked out from the palette for both modes at once and drawn as a light and dark pair, which is how authored colors work today. A page that sets one of Relay's CSS variables itself doesn't recompute them, and `colors` does. `on-fillN` is ink's token.

Values this gives for Relay's own palette, for the tests:

| | Light | Dark |
| --- | --- | --- |
| fill1–6 | `8b9dff 8fdfe6 ffb0d5 c9e08f e4ece8 f4a6a0` | `4d59b8 1d6b74 8c3768 4c6420 53655e 8c3a35` |
| fill7–12 | `c5ceff c7eff3 ffd8ea e4f0c7 f2f6f4 fad3d0` | `313a69 194347 502941 30401d 34403c 502b27` |
| line1–6 | `36443e 2254b5 a62a70 2f7f86 687f2e ab5d57` | `a9bbb2 95baff ff9ccb 3f8d96 728a46 be6c67` |

### From Mermaid's variables to roles

"A / B" is the role where Mermaid uses the variable as a fill, and where it uses it as a stroke. The last column says which of the author's variables Relay takes, and how it uses the color. All others are ignored with a warning. Every text of the author's is checked against what is behind it: paper for a pie's legend and the axes, and for the rest the fill, line or label its name goes with.

| Type | Variable | Role | Author's |
| --- | --- | --- | --- |
| pie | `pie1`–`pie12` | `fill1`–`fill12` | the same, ground |
| | `pieStroke1`–`12`, `pieEmptyStrokeColor` | stroke | `pieStrokeColor`, line |
| | `pieStrokeColor`, `pieOuterStrokeColor` | stroke | the same, line |
| | `pieLegendTextColor` | heading | the same, text |
| | `pieSectionTextColor`, `pieTitleTextColor` | ink | – |
| xychart, inside `xyChart` | `plotColorPalette`, in the order of the plots | bars `fillN`, lines `lineN`, each kind counted alone | the same list, area for bars and line for lines. In `own` each color has its place, as `plotColorPalette0` |
| | `xAxisTitleColor`, `xAxisLabelColor`, and for `yAxis` | muted | the same, text |
| | `xAxisLineColor`, `xAxisTickColor`, and for `yAxis` | line | the same, line |
| | `backgroundColor` | paper | – |
| | `titleColor`, `dataLabelOutsideColor` | ink | – |
| | `dataLabelColor` | `on-fill1` | – |
| | `legendTextColor` | heading | – |
| xychart, top level | `xyChartBarStrokeColor` | stroke | – |
| mindmap | `mainBkg` | face / stroke | `git0`, area |
| | `cScale0`, only the outline of the middle topic | face / stroke | – |
| | `nodeBorder` (the root's text, and the branches) | `on-face` / line | `gitBranchLabel0`, text |
| | `cScale1`–`11` | `fill1`–`11` / stroke | the same, area |
| | `cScaleLabel1`–`11` | `on-fillN` | the same, text |
| | `textColor`, `lineColor`, `borderColorArray: [one]` | ink, line, stroke | – |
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
- ground: one text color lies on all of them, so the color itself moves with `shade()` until ink reads. Only a pie's slices are this. A bar is an area, because values are drawn only on a chart's one bar series.
- text: stays if it has 4.5 to 1 on what it's on, else `on-` that.
- line: stays if it has 3 to 1 on paper, else moves until it does, keeping its hue so branches stay apart. Mermaid writes the labels on an XY line in the line's color. Where that marker fills, it stands for `text-ownN`, which needs 4.5.

Each change of a written color is `W_CONTRAST`, with the sentence and repair `color/author.ts` has now, once for each mode.

## How each type is drawn

The column is 1088 px unless the author says otherwise, and a phone is 328. A drawing is never enlarged. "Fits" means its smallest text is at least 12 px after it's scaled down to the column. Each row is tried from the left, and the first that fits is used. When none does, the last is drawn at its natural size and scrolls in `.relay-map`. On a wide page that is `W_WIDE`, with a repair for a picture: "Shorten its names, or split it into two diagrams."

Phone means the layout, not the width. `layout(view, 328)` is an article that happens to be narrow, and gets the wide column with the author's own options. If only the phone's drawing fails, the wide one is used there and scrolls, as for other types. Its smallest text has to be 12 px at the size it's shown, or the failure is an error on the fence.

| Type | Wide | Phone |
| --- | --- | --- |
| Pie | Legend beside it, text 17. Then legend below | Legend below, with text at 18, 20 and 22 |
| XY | 720 × 340, or the column's width when that is narrower, with values in the bars. Then without them | 328 × 280, with values in the bars. Then without them |
| Mindmap | Topics up to 200 px wide, text 15. Then up to 120 | Topics up to 120 px, text 13 |
| Timeline | The author's direction, text 15. Then `TD`, text 15, then 24 | `TD`, text 24 |
| Git graph | The author's direction, text 15. Then `TB` with level labels | `TB`, with level labels and tags |

Measured with the trial's samples and the docs: a pie of 490 × 538 comes to 12.05 px at 328. A long label makes it 527 wide and 11.2 px, which is why 20 is next. A timeline's `TD` is 610 wide whatever it says, so text of 24 becomes 12.9. A Git graph of two branches is 302 × 397 and isn't scaled. Six branches are 507 and scroll. A mindmap can't be narrower than about 750 with three levels on both sides, so it scrolls.

What Relay changes in each is in the brief of its lane, and measured there. The rules that a reader sees:
- Pie: slices under 1% have no wedge in Mermaid. They are in the legend and the table.
- XY: bars start at zero when their author gives no range, a 0 has no height, and the axis line is at the zero. Two bar series stand side by side. Names along the bottom are turned when they don't fit side by side. Relay draws the legend under the chart when there are two series or more.
- Mindmap: branches are 2 px thick. Mermaid's are 8 to 2 px and outweigh the topics.
- Timeline: words are in the middle of their boxes, boxes have four round corners, and a dashed line ends at the last event.
- Git graph: the ground behind a commit's label is half see-through in Mermaid, so branch lines run through the words. Relay drops every `opacity`. A commit's label is the ID its author wrote, else the message, else nothing. No label covers a tag, and on a phone everything is level.

The author's `width` and `height` for an XY chart, `rotateCommitLabel`, `legendPosition` and the rest are used on the wide drawing. On a phone Relay's own arrangement wins, and nothing is reported.

What each option does was checked by drawing with it. `disableMulticolor` gives a timeline without sections one color instead of one for each period. `colorBy: depth` colors topics by level instead of by branch. `parallelCommits` puts commits of the same age at one place. `mainBranchName` also decides which names the source can check out, so the parser needs it too. `showDataLabelOutsideBar` does nothing without `showDataLabel`.

## What Mermaid gets

Only text Relay has put together, never the author's front matter or directives. `codeOf` already blanks those and comments. The reader also blanks `title`, `accTitle` and `accDescr` by their ranges. The reader of an XY chart adds a last line with the range of the y axis, and a Git graph's adds an ID or a tag at the end of a statement. An arrangement gives a drawing another direction by rewriting the header, and `picture.source` keeps the author's. The options go in as the config of the call.

`Picture.source` and `options` reach Mermaid through `layout(view)` and `prepare(view)` too, and Mermaid reads front matter again when it draws. So `picture/input.ts` checks every picture before Mermaid gets it, and the payload uses the same rule. It refuses front matter, a directive, a kind or option that isn't in the table, a wrong type or range, a color that isn't one, and anything over a limit. The config is built from the checked fields.

So nothing in a document can set `securityLevel`, `secure`, `themeCSS`, `linkSchemes`, `layout` or a font, or make Mermaid load anything: Relay reads the author's settings itself and passes on only these, each checked for its kind.

| Type | Options the author can set |
| --- | --- |
| pie | `textPosition` 0 to 1, `donutHole` 0 to 0.9, `highlightSlice` (text), `legendPosition`. Variables `pieStrokeWidth` and `pieOuterStrokeWidth`, 0 to 12, also as `"5px"` |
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
| Series written above an x axis | `W_IGNORED`, the axis | Mermaid places “Goal” before it reads this axis. Put the axes above the bars and lines. |
| Second root in a mindmap | `E_SYNTAX`, the topic | A mindmap has one topic in the middle, and “B” is a second one. Indent it under the first. |
| Timeline without periods, Git graph without commits | `E_UNSUPPORTED`, header | This timeline has no periods. Add a line such as 2027 : First order. / This Git graph has no commits. Add commit id: "Start". |
| Commit ID repeated | `W_IGNORED`, the ID | Relay draws only the last commit called “a”. Give each commit its own ID. |
| Unknown branch, commit or merge | `E_REFERENCE`, the name | Mermaid's own sentence, without its backticks. |
| Any other mistake | `E_SYNTAX`, Mermaid's range. An empty range is the header | Mermaid's own sentence, as for other types. |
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

`checkSyntax` turns every parser error into `E_SYNTAX` with Mermaid's words, so a picture translates its own errors by their code first and hands over the rest.

Commands can be on any line after the header. All five parsers read `%%@view` there as a comment, and Relay blanks it anyway.

Limits, which are ours: 24 slices; 8 series of 60 values and 60 names on an axis; 60 topics; 20 sections, 40 periods and 120 events; 100 commits and 12 branches. A drawing at those limits took 5 to 9 ms and was at most 105 KB before Relay removed the names Mermaid adds. A name is at most 80 characters, as in every type. The largest of each also has to fit the payload: 65,536 px each way and 256 KiB.

The words have to match what is seen. A label's Markdown marks are removed and it shows as plain text, HTML shows as the text it is, and neither stops the drawing. `readText` can't do this, because it keeps the marks and refuses HTML, so pictures have a label reader of their own, which uses the parsed label.

Titles:
- A chart's title is the last `title` statement, else `title` in the front matter, as in Mermaid. A mindmap has only the front matter, because `title Hello` there is a topic.
- At the root it's the view's title. Inside a part the view still takes the part's name, for the path and the button back, and the chart keeps its own in `picture.title`, which is the heading above the words. So `titledByParent` doesn't warn about a picture's title.

## The version in words

`<figcaption>` has the heading, the summary, `accDescr`, and one closed `<details class="relay-numbers">`, which isn't inside `.relay-relations`. Nothing needs a script. The description of the drawing for a screen reader says the same in sentences.

| Type | Summary line | What opens |
| --- | --- | --- |
| Pie | See the numbers | A table: Name, Value, Share. Shares are whole percent, and "under 1%" |
| XY | See the numbers | A table: the x axis's title or "Name", then a column for each series. Rows are the places where Mermaid plots values: two series on a numeric axis can have different ones. A series without a name is the y axis's title when it's the only one, else "Bars 1" or "Line 1". A missing value is "–" |
| Mindmap | See it as a list | Nested lists |
| Timeline | See it as a list | A list of periods under their sections, each with its events |
| Git graph | See it as a list | The commits in order: "Refunds, on payments, tagged v1.1-beta", "payments merged into main, tagged v1.2", "Card form copied to main". One without a name is "Commit 3" |

The table has pale rows with 2 px between them and no rules, as in the mock. Figures are right-aligned with tabular numerals, and it scrolls by itself when it's wider than the column.

## Contracts (scaffold commit)

A picture is a view with exactly one part, called `picture`, that nobody wrote. The trial made views with no parts instead, and had to change eight places that refuse an empty view, one that throws on it and two that count it. With one part all of those stay as they are.

The drawing side is in `src/picture/`, where `types/` has the tables above as data and `mermaid.ts` is the drawing file. The reader is `source/mermaid/settings.ts` and a file for each type in `source/mermaid/pictures/`, the check `payload/picture-scene.ts`, and the figure `render/{picture,picture-text}.ts`. Each stub has its signature and says what it does.

The types are in `src/contract.ts`, each with its rule in a comment. What isn't obvious from them:

- `Inside.name` is there exactly when `type` is `picture`, is one of five names, and `sameInside` compares it. An index entry for a picture carries the same name, so a part that says "Timeline" can't open a pie.
- `Picture.own` keeps the author's colors with their places, for the warnings. `own[n]` is what `ownN` means, in the order `variablesOf` in `kinds.ts` gives.
- `PictureSeries.points` holds x, an optional y and an optional label for each value, where Mermaid plots it. On `x-axis 0 --> 10` three values are at 0, 5 and 10, and two are at 0 and 10, so one list of names can't serve both series. A missing value has no y.
- `PictureData` of a Git graph has `branches`, in the order they are drawn, because a branch without a commit is drawn and counted too. A commit of the type REVERSE is `reversed`.
- `PictureCommit` has only what the author wrote in `id` and `message`. What a merge or a copy says comes from `merges` and `copies`.

`Geometry.boxes` has one box over the drawing, with the name of the part as its line, so `checkGeometry` holds. `solves` is 0 and `routes` and `groups` are empty.

`graph()` in `payload/views.ts` gives a picture limits of one part, no link and no group, and checks that the part is called `picture` and opens nothing. `shareParts` is false for it, `isOriginal` too, so nothing borrows it.

### The drawing in the figure

The explorer looks for exactly one `[data-node="picture"]` in each layout, with exactly one `.face` in it, and refuses the whole root otherwise. A figure on its own is a still like an ER diagram, so the player only counts its drawings. So `render/picture.ts` writes this, and an XY legend goes outside it:

```html
<g data-node="picture"><g class="face" transform="scale(s) translate(-minX -minY)">…</g></g>
```

The view box doesn't always start at 0: a timeline gave `-10 40 860 522` and a Git graph `-126.02 -38.67 485 203`. What the root sets for everything in it, such as the font size, goes on the face.

`parseMarked` accepts one root and in it `g path circle rect polygon line text tspan` and nothing else, with these attributes, each with its own pattern: `transform d points x y x1 y1 x2 y2 cx cy r rx ry width height fill stroke stroke-width stroke-dasharray stroke-linecap font-family font-size font-weight font-style text-anchor dominant-baseline xml:space`. `fill` and `stroke` are a role that exists, `none` or `transparent`, and an `ownN` has to be in the list of colors. `font-family` is the one string above. Tags close in order, attributes are quoted and never repeated, numbers are finite, the view box is larger than 0, and text is only in `text` and `tspan`, with the five XML entities. Depth, the number of elements, coordinates and the 256 KiB of UTF-8 have limits.

`marks.ts` writes that form. It drops `id`, `class`, `style`, `role`, `opacity`, `aria-*` and `data-*`, where Mermaid repeats the author's text, and `title` and `desc`. It replaces `<a>` with what's in it: a Markdown link in a mindmap or a pie comes out as a real link. Anything else it doesn't know is a failure to draw, not something to pass on.

The renderer writes new markup from the parsed drawing and never copies a piece of its text. Only Relay adds `class`, `data-*` and `style`. One element can have a fill and a stroke that are both pairs, and today each would write a `style` of its own with the same variables. So a pair on a stroke next to one on a fill gets variables of its own, in one `style`. An element with only one pair keeps `--own` and `--own-dark`, so other types' bytes stay the same. `scripts/styles.mjs` has the rules. In forced colors the slices keep an outline and the text stays readable.

A picture never has a story, so its scene is never published. What a page carries is the finished SVG and, in the index of a root, `{ "type": "picture", "count": 1, "name": "Pie chart" }`. The figure has `data-type="picture"`, which other types without a story or a plan still leave out. A tampered scene in memory has to pass `parseMarked`, so what comes out is still shapes and text whatever goes in.

### Hosts

- No host's policy changes. The critic's prototype opened and closed an inline pie in Chromium, WebKit and Firefox under `img-src 'none'`, with the right colors in the camera's copy.
- `renderSvg` gives a file with concrete colors, which also shows in an `<img>`.
- The worker of Read and Playground is built with splitting, so the drawing file is a chunk beside it. VS Code's worker is one CommonJS file, so esbuild puts the drawing code inside it and runs it on first use.
- The `relay` command marks `relay-diagrams/*` as external. The drawing file is resolved from the installed package and isn't bundled, so `apps/cli/build.mjs` doesn't change.

### Registration, all in the scaffold of phase 1

Every list of diagram types has `picture`, from `contract.ts` to `render/svg.ts`, `ViewSummary.type`, `W_HIDDEN` in `notices.ts` and the dispatch in `layout/place.ts`. `diagramType` doesn't know `pie` until lane a adds it, so nothing in a document reaches a stub. No public export is added.

The scaffold also moves every test that used one of the five as a type Relay refuses to `journey`, teaches `any-inside-any` about a type that opens nothing, has a name for a count and holds one part nobody wrote, and adds the entry `picture` in `tests/diagram-types.mjs`. The test author puts that entry in `types`.

`tests/pictures-fixtures.mjs` is what lets a lane finish alone. It has the mock's pie as source, as a view, as marked drawings for both layouts made by the real Mermaid, as what `parseMarked` returns for them, and as a prepared scene, plain and with two authored colors, and a drawing whose view box doesn't start at 0.

### Budgets

| Bundle, gzip | Before | Phase 1 | Phase 2's scaffold | With the four parsers | Limit |
| --- | --- | --- | --- | --- | --- |
| Main script of a page | 35,832 | 35,748 | 35,748 | the same | 35,840, unchanged |
| `validate` | 257,801 | 258,401 in its scaffold | 269,313 | 293,295 | 307,200 (300 KiB), 294,912 in phase 1 |
| Drawing file, first request | – | 137,173 | 202,276 | the same, and 3,162 for a mindmap | 220,160 (215 KiB), 150 KiB in phase 1 |
| `reader-worker` | 261,802 | 278,987 in its scaffold | 290,922 | 313,335 | none |

All of these are measured. For the fifth column each stub called its parser. The lanes' own code comes on top. Phase 1's limit for `validate` left 1,617 bytes for four readers, so it goes up by 12 KiB. The arrangements are part of `layout` and not of the drawing file.

The worker grows by 17 KB before anyone draws a picture, and so do `core`, `publish` and `author`. The parsers and the drawing file share modules of `@mermaid-js/core`, and a bundler that splits puts everything either needs in the shared part. No reader of a published page downloads any of these.

The main script had 8 bytes free, and checking the names in the index costs over 120. `player`, `explorer` and `bootstrap` said the same few things in different words, so they now share shorter messages: "Already mounted.", "Session ended.", "Invalid figure." and "Rebuild the article." Their codes and causes are the same. The limit doesn't move.

`validate` gets the parsers and a higher limit. The alternative is to load them when a document has a picture. `validateDocument` is synchronous, so it would have to become a promise or answer "can't tell yet", for every host that checks while someone types. That's a worse interface to save 35 KB, 12%, in code that only editors, builds and workers load. No published page has it.

`scripts/bundles.mjs` also checks that no entry's first download contains `mermaid-base` or a plugin's drawing code. Phase 2 adds its plugins to that pattern.

## Phases

Tests are written from the case lists before the lanes start, by another model than the lane's, and land red with the scaffold.

A lane has to finish without the others. So its own test files use only its own code, the scaffold and the checked fixtures. Cases that need two lanes are in integration files, which no lane waits for: they run at the landing gate, and the orchestrator sends a failure to the lane whose code it is in.

### Phase 1: A pie, everywhere a figure works

Demo: `npm run diagrams -- tests/fixtures/pie-inside.md --out .qa/pie`, a shop whose Support part holds the mock's pie. Then the same file in Read, and in VS Code: open Support and go back, light, dark and at 328 px. It looks like `mocks/032/chart-pie.html`.

Scaffold: 7135ce9

Test cases:

| | Case | File |
| --- | --- | --- |
| 1 | The mock's pie gives four slices, its title, `showData` and one part | pictures-source |
| 2 | The last of two titles wins, a title in the front matter is used without one, and neither reaches `picture.source` | pictures-source |
| 3 | `accTitle` and `accDescr` in both forms, CRLF, an emoji and `&amp;` in a name, and a Markdown name without its marks | pictures-source |
| 4 | Each pie message above, at its token, with the text it covers | pictures-source |
| 5 | `donutHole` and `pie2` from the front matter and from a directive, where the later wins. A wrong kind, `secure`, `themeCSS`, `theme` and `fontFamily` are one warning that names them, and are nowhere in the options | pictures-source |
| 6 | Each command: three work after the header, on any line, and the rest give their message | pictures-source |
| 7 | An unmarked pie is selected with `plain` and stays with the host without it. In an unmarked one a missing colon is an error, and 25 slices or none leave it to the host with a warning, as for a Gantt chart | pictures-source |
| 8 | The one part is `picture`, generated, with the header's range and no mention, and an index entry with its name. Inside a part it has the part's name and keeps its title, without a warning. Written in braces inside a flowchart part, the same | pictures-source |
| 9 | `%%@same` and `%%@view` that point into a pie | pictures-source |
| 10 | The fixture's view at 720, 1088 and 328, and with long names: the smallest text is 12 px or more, and the size is what the drawing says. `layout(view, 328)` keeps the author's legend and `prepare`'s phone drawing doesn't | pictures-draw |
| 11 | `layout` and `prepare` refuse a view whose source has front matter or a directive, or whose options or colors aren't in the table. A limit is `E_LIMIT` | pictures-draw |
| 12 | The same bytes in Node and in a worker thread | pictures-draw |
| 13 | Labels with `<script>`, `</text></svg>`, `<img onerror>`, `[x](javascript:…)` and `url(…)` come out as text, with no `a`, `href` or `style` | pictures-draw |
| 14 | `parseMarked` returns the fixtures' trees, and nothing for each refused form: an element, attribute, color, entity, second root, comment, CDATA, wrong nesting, repeated attribute, unquoted value, bad transform, infinite number, empty view box, `own2` of two, too deep, and 256 KiB and one byte | pictures-draw |
| 15 | The table of fills and lines above, light and dark, literally | pictures-paint |
| 16 | On the fixture's scene with the `strange` palette, `renderSvg`, `renderFigure` and `renderSheet({ colors })` have no color of Relay's but the green and the red, which no palette holds | pictures-paint |
| 17 | An author's slice that ink can't be read on moves in that mode only, with one `W_CONTRAST`. White legend text on white paper changes too. Both warn when a sheet is painted again | pictures-paint |
| 18 | A slice with an authored fill and stroke has one `style` and shows both, light and dark. A drawing whose view box doesn't start at 0 fills its box, and its words have the root's size | pictures-page |
| 19 | One drawing for each layout follows the system, a forced theme and the camera's copy. Without a stylesheet it's light. In forced colors the text and the outlines are there | pictures-page |
| 20 | The table has the numbers and shares from the scene, closed, with "under 1%" and a slice of 0. `renderSvg` has a title and a description | pictures-page |
| 21 | `validateScene` takes the fixture and refuses another part, a box of another size, `picture` on a flowchart, a picture without one, an accessor and a drawing `parseMarked` doesn't know | pictures-payload |
| 22 | An index with another name than the child's, a name on a flowchart, no name on a picture, a count of 2, a second part or one that opens something | pictures-payload |
| 23 | No bundle's first download draws pictures, and the packed library and the VSIX carry the drawing file and its notices | pictures-hosts |

Integration cases, for the landing gate:

| | Case | File |
| --- | --- | --- |
| 24 | Every pie case and docs example draws or gives its listed code, 118 and 2 of them, and every color is a role | pictures-cases |
| 25 | A plugin that throws is an error on that fence, the parent's part opens nothing, and the other diagrams publish. If only the phone's drawing fails, the wide one scrolls | pictures-publish |
| 26 | A pie in every type, wide and on a phone: it opens, closes and leaves the other views alone | any-inside-any |
| 27 | The same bytes in a browser's module worker. A page without a pie never requests the drawing file, and one with a pie requests it once | pictures-publish |
| 28 | Read, Playground and VS Code draw it under the policies they have today, and a page with `img-src 'none'` too, with nothing in the console | pictures-publish |
| 29 | `relay check` says "Pie chart" and the total doesn't count it as a part. `sheet --png`, a link there and back, and MCP's picture. `relay rename` of the part around it moves its path | apps/cli/tests/pictures.test.ts |
| 30 | The packed library and the VSIX draw a pie offline | tests/candidate |

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/source/, src/markdown/, src/parts.ts, tests/pictures-source-regressions.test.mjs, tests/mermaid.test.mjs, tests/markdown.test.mjs | contracts, src/source/mermaid/gantt.ts | tests/pictures-source.test.mjs | opus | merged | run6/1a | cases 1 to 9 |
| b | M | src/picture/kinds.ts, src/picture/mermaid.ts, src/picture/input.ts, src/picture/marks.ts, src/picture/svg.ts, src/picture/draw.ts, src/layout/, src/core/prepare.ts, tests/pictures-draw-regressions.test.mjs | contracts, src/layout/gantt.ts | tests/pictures-draw.test.mjs | opus | merged | run6/1b | cases 10 to 14 |
| c | M | src/picture/paint.ts, src/color/, src/payload/, src/render/, src/author/, scripts/styles.mjs, tests/pictures-page-regressions.test.mjs | contracts, src/render/gantt.ts | tests/pictures-paint.test.mjs, tests/pictures-page.test.mjs, tests/pictures-payload.test.mjs | opus | merged | run6/1c | cases 15 to 22 |
| d | S | apps/vscode/src/, apps/cli/src/, apps/web/, src/reader/, scripts/bundles.mjs, scripts/pictures-sheet.mjs, scripts/web/, scripts/candidate/, tests/pictures-hosts-regressions.test.mjs | contracts, tests/gantt-reader.test.mjs | tests/pictures-hosts.test.mjs | codex | merged | run6/1d | case 23, and the hosts load the file |

Lane c worked with stand-ins for lane b's `parseMarked` and `pictureRule`, which went when the lanes landed.

#### Lane 1a brief

- Goal: a pie in Markdown becomes a view with one part and everything the drawing and the words need.
- Interface: `readPicture(source): PictureGraph` in `pictures.ts`; `readSettings(kind, source, locate): Settings` in `settings.ts`. It reads the names it may accept from `picture/kinds.ts`, which the scaffold fills in for the pie.
- Behavior:
  - `diagramType` recognizes `pie` followed by a blank, `;`, `:` or the end. `refuseOtherDiagram` corrects `Pie` with "Expected pie." and "Write pie in small letters.", and its list of what to use gains "a pie chart".
  - `parsePie` from `@mermaid-js/diagram-pie/language`, called in `parse.ts` like every other parser. Its errors are translated by code, for the rows of the table with a sentence of ours, before `checkSyntax` sees the rest. A label is read by a reader of pictures' own, not `readText`. A repeated slice arrives as Mermaid's warning, and its model keeps the first.
  - The title statement's node covers `title …`. In `pie title Pets` it's on the header's line, so blank only that range. Every title is blanked, not just the last.
  - The one part: `id: 'picture'`, the kind's name as its label, `shape: 'square'`, the header's range as `idRange`, `declared: false` and no mention. `graph.mjs` then marks it as generated. `contentsOf` in `parts.ts` already gives `{ type: 'picture', count: 1, name }`.
  - `own` has each color with its range, in the order of `kinds.ts`, not of the source. Variables with the same `from` share one entry. The scaffold's `graph.mjs` moves the ranges to the document.
  - Settings: keys of the front matter through `parseYaml`, where a quoted key counts. A directive's keys all have the directive's range.
- Entry points: `scan`, `select` with its `Start with …` list, `readView` for a block in braces, `toView`, `project`, `titledByParent`, `destination` and `lookUp` in `same.mjs`. `parse` alone, without a document, has to work.
- Invalid inputs: a header alone; `"A" : 1e3`, which Mermaid refuses at `e`; `config: 3`; a front matter that never closes; `pie1: url(x)`; a color of 300 characters.
- Mutations: blanking the whole header line for `pie title Pets`; taking the first title; letting an unknown key through; giving the part an ID an author can point at.
- Decisions already made: a chart's title isn't warned about inside a part. No color is judged here.
- Out of scope: the other four types, and anything about contrast.
- Done when: its test files pass, and `published.test.mjs` with them. They stop at the compiled document, because drawing is lane b's.

#### Lane 1b brief

- Goal: a prepared pie has two marked drawings that fit their columns.
- Interface: `layoutPicture`, `parseMarked`, `pictureRule` and `checkPicture`, and in `marks.ts` `variables`, which returns the theme variables with a marker for each, and `marked`, which returns the marked drawing.
- Behavior:
  - `draw.ts` loads `mermaid.ts` with `import()` once and keeps the promise. A failed load isn't kept, so the next try loads again.
  - One `createMermaid()` for each load, with only our plugins registered. It isn't Mermaid's shared instance, so a host's own Mermaid isn't touched.
  - Markers are `#0b0001` and up. An author who writes that color gets their own color, because it never reaches Mermaid.
  - `marked` reads tags in order and writes them again. `draw.ts` checks the result with `parseMarked`.
  - The smallest text is the smallest `font-size` in the drawing, including the root's, times the scale.
  - `prepareFitted` gives a picture one phone width, 328, through `onePhoneWidth`, and never tries 288.
  - `place` turns every exception into `E_LAYOUT` today. `LayoutError` gets an optional code, so that `LIMIT` from Mermaid and a limit of `checkPicture` stay `E_LIMIT`. Anything else Mermaid throws is the `E_LAYOUT` above, with the cause.
  - `place` already gets the mode, wide unless `phoneLayout` asks. `phoneLayout` falls back to the wide drawing without a word, so for a picture it first checks that its text is 12 px.
- Entry points: `place` and `prepareFitted`. `layout()` in `relay-diagrams/layout` also takes a view, and has to give the same. `validateGraph` calls `checkPicture`, so no way in goes around it.
- Invalid inputs: front matter that sets a font and a width, put into `picture.source`; a width of 100; a source that no longer parses, because someone changed the view; `own` with a color that isn't one.
- Mutations: reading the size of the slice text and not of the legend; dropping `deterministic`; taking `width="100%"` as a number; passing an unknown element through.
- Decisions already made: four `render` calls at most for one drawing. No cache.
- Out of scope: real colors, the words, and the other types' arrangements.
- Done when: its test files pass, which start from the fixture's view and not from Markdown, and the drawing of the mock's pie at 720 is 663 × 450 or smaller.
- Review: lane. `parseMarked` is what keeps a tampered payload harmless.

#### Lane 1c brief

- Goal: the drawing gets its colors, its place in the figure and its words, and nothing unsafe gets in.
- Interface: `picturePaint`, `inlined`, `pictures`, `pictureWords`, and `pictureScene: SceneType` in `picture-scene.ts`.
- Behavior:
  - `pictures` is an ordinary `Draw`: the plates have the mode. The palette is `view.palette`, else Relay's. `plates.ts` learns to write a fill and a stroke pair in one `style`, and `scripts/styles.mjs` the rules for it.
  - `paintScene` asks `picturePaint` and turns its swaps into warnings. Both it and `repainted` return early without `styles` today, and a picture's colors aren't there, so the picture comes before that. It doesn't keep the colors, because `repainted` runs again with a host's.
  - A line's sample in an XY legend, its warnings and the drawing all use the one `PicturePaint`.
  - The heading is `picture.title`, else the view's title. The part's name stays in the path.
  - `describe` uses `pictureWords().spoken` as the inventory. The kind's name is the title when there is no other.
  - `summarizeView` gives a picture `parts: 0`, `type: 'picture'` and `picture: 'pie'`, and `counts` in `describe.ts` says "Pie chart".
  - The disclosure is written into the HTML. `player.css` styles `.relay-walkthrough` only where a player ran, so `.relay-numbers` gets the same look in `figure.css`. It goes outside `.relay-relations`, which the landing page hides.
  - The largest drawing, an XY chart of eight series of 60 bars, is 572 elements for each layout, and the camera copies and visits all of them. Measure one move there and write it in the log.
- Entry points: `renderFigure`, `renderSvg`, `renderSheet`, `drawView`, `write` in `root.ts`, `forDrawing`, `validateScene`. Printing shows the wide drawing.
- Invalid inputs: a palette from an older build; `own2` in a drawing with one own color; a `picture` on a flowchart; a pie without `picture`.
- Mutations: the light color in both halves of a pair; two `style` attributes on one slice; text of the source copied into the page; the swap reported once for both modes; a fixed table of fills that ignores the team; text in a cell that isn't escaped.
- Decisions already made: an author's stroke on a slice is used only when it has 3 to 1. The drawing is inline, not an image. Its roles don't join `Ink`, which would grow every palette and every page.
- Out of scope: the XY legend and the lists.
- Done when: its test files pass, and a screenshot of the mock's pie, wide and at 328, light and dark, matches the mock side by side.
- Review: lane. The payload rule is a public contract.

#### Lane 1d brief

- Goal: every host can load the drawing file, and no bundle grows unnoticed.
- Interface: none of its own.
- Behavior: every worker, server and package carries the drawing file. No policy changes. The scaffold has the new limits and the check for drawing code in `bundles.mjs`. `scripts/pictures-sheet.mjs <files> --out <folder>` takes the fences of a docs page through `docsExamples`, checks their number, marks each with `%%@relay 1` after its header and writes sheets in light, dark and the team colors in `tests/palettes.mjs`, wide and for a phone. The team is `team` there, because `strange` is made to be told apart and not to be looked at. Playground recognizes a bare `pie`, as it does a bare `gantt`.
- Entry points: Read's worker loads a chunk from its own folder, also under a base path such as `/relay/`.
- Invalid inputs: the drawing chunk answers 404. The pie is an error in place, and the rest of the page is there.
- Mutations: the drawing file as part of the worker's first request; a looser policy.
- Decisions already made: `apps/cli/build.mjs` stays as it is. The skill's text names no types, so it doesn't change in this phase.
- Out of scope: examples and docs.
- Done when: `tests/pictures-hosts.test.mjs`, `tests/vscode.test.mjs`, `tests/packaging.test.mjs` and `node scripts/bundles.mjs` pass on the lane's branch.

### Phase 2: XY, mindmap, timeline and Git graph

Demo: `node scripts/pictures-sheet.mjs tests/mermaid/{pie,xychart,mindmap,timeline,gitGraph}-docs.md --out .qa/pictures`. The orchestrator looks at all 74 examples in light, dark and team colors, wide and on a phone, and writes what they found in the log. This step can't be skipped or handed to a lane.
Depends on: phase 1
Scaffold: 9abbea5
Tag: mermaid-pictures-phase-2

The lanes are types, not layers. Each type has a file of its own in every layer, so a lane learns one type and no two lanes share a file. XY is as large as the other three together, and its two halves meet only in `PictureData` and `picture.source`, which the fixture has, so it gets two lanes.

What the scaffold did, so no lane has to:
- `source/mermaid/pictures/` has one reader for each type, with `index.ts` as the list and `graph.ts` for what they share: `pictureGraph`, `only` and `placed`. `header.ts` recognizes a type and corrects its capitals from that list. A reader with `admitted: false` leaves its type with the host, so its lane turns that to `true`.
- `picture/types/` has each type's table, `picture/arrange/` how it's drawn, and `render/words/` what it says. `arrangement.ts` has the contract: an arrangement can add options, sizes and config, replace the source, and `adjust` Mermaid's SVG. `draw.ts` picks the first that can be read.
- The tables were checked on all 74 examples and every case Mermaid draws: every color becomes a role.
- `picture/data.ts` checks what each type says. `input.ts` lets the source of an XY chart and of a Git graph be longer than the fence, by the 200 bytes and 16 KiB their readers can add. `settings.ts` reads the colors in `xyChart` and a color for each series. When the author colors a ground, the text on it follows, in `marks.ts` and in `on`.
- `words/markup.ts` has the table and nested lists, and `figure.css` their look.
- `tests/pictures-types-fixtures.mjs` has an example of each type as source, view, drawings, trees and scene. The drawings are Mermaid's own, before any `adjust`. They are something to read and paint, and not what a lane's drawing has to equal.

Test cases:

| | Case | File |
| --- | --- | --- |
| 1 | The fixture's XY source gives its `PictureData` and its `picture.source`, literally | pictures-xychart-source |
| 2 | `xychart-beta`, `horizontal`, `HORIZONTAL`, `BAR`, `Xychart` as a mistake, a title for each place, labels on points | pictures-xychart-source |
| 3 | Points: a missing value has no y, extra values warn, and two and three values on `x-axis 0 --> 10` are at 0 and 10 and at 0, 5 and 10. A series above the x axis warns at the axis, and one above the y axis doesn't | pictures-xychart-source |
| 4 | The range: `[180, 430]` gives `-0.0005 --> 500`, `[0, 0]` gives `-0.000001 --> 1`, `[-5, -1]` gives `-5 --> 0`, `[-1, 5]` gives `-1 --> 5`, `0.0000001` has no exponent, `0 --> 3` of the author keeps its 3, `100 --> 500` stays, and a chart of only lines gets none. The title of the axis stays | pictures-xychart-source |
| 5 | The XY messages at their tokens, and 8 series, 60 values and 60 names, and one more of each | pictures-xychart-source |
| 6 | The table, literally: with names, with numbers, with a missing value, a series without a name, and what a screen reader hears | pictures-xychart-source |
| 7 | The fixture at 1088, 720, 328 and for a phone: the size, 12 px or a scroll, and values in the bars only where they are 12 px or more | pictures-xychart-draw |
| 8 | Bars by their rectangles, standing and lying: a 0 has no height, the axis line is at the zero, negative bars hang from it, and two and three series are side by side in order without covering each other | pictures-xychart-draw |
| 9 | No values in the bars with two bar series, when the author turns them off, or in a bar too short for its number | pictures-xychart-draw |
| 10 | Six short names are level, twelve on a phone are turned, sixty make the chart wider, 80 characters are all there, and no two names overlap in a browser. The end of each turned name is at its bar | pictures-xychart-draw |
| 11 | An author's `plotColorPalette`, white axis text and `xAxisLineColor`, in both modes and on a team's paper. Fewer colors than series leave Relay's on the rest | pictures-xychart-draw |
| 12 | The legend: the author's words, bars as swatches, lines as lines, "Bars 1" without a name, wrapped on a phone, in a team's and an author's colors. One series has none | pictures-xychart-draw |
| 13 | The fixtures' mindmap and timeline give their data and source, literally. `title Hello` in a mindmap is a topic, `timeline XY` has a period called XY, and a period above the first section has a section without a name | pictures-mindmap-timeline |
| 14 | Their messages at their tokens, their limits and one more of each, 21 sections among them. An icon isn't drawn and warns | pictures-mindmap-timeline |
| 15 | A mindmap wide and on a phone: 12 px, branches 2 px thick, and every topic there at the limit | pictures-mindmap-timeline |
| 16 | A timeline: across for six periods, down for seven, `TD` as its author says, and on a phone. Words are in the middle of boxes with four round corners, and no dashed line passes the last event | pictures-mindmap-timeline |
| 17 | No topic, period or event has text outside its box in Chromium and WebKit, with "WMWMWM" and Japanese | pictures-mindmap-timeline |
| 18 | Their lists, literally, and what a screen reader hears. An author's `cScale1` with readable and unreadable text | pictures-mindmap-timeline |
| 19 | The fixture's Git graph gives its data and source, literally. An ID, else the message, else none, for each commit by itself: two commits with the message "Fix" both say it, and one without either has no label | pictures-git-graph |
| 20 | `TB:`, `BT:` and `LR:`, `mainBranchName` with a `checkout` of that name, an unnamed merge, a cherry-pick with and without a tag, REVERSE | pictures-git-graph |
| 21 | Its messages at their tokens without backticks, and 100 commits and 12 branches, and one more of each | pictures-git-graph |
| 22 | In a browser no label covers a tag, another label or a branch name, across and down. Two tags on neighbors send the drawing down. On a phone everything is level | pictures-git-graph |
| 23 | Its list, literally, and what a screen reader hears. An author's `git1` and `tagLabelColor`, readable and not | pictures-git-graph |

Integration cases, for the landing gate:

| | Case | File |
| --- | --- | --- |
| 24 | All 74 docs examples and the cases draw or give their listed code, 102, 85, 99 and 107 of them, and every color in them is a role | pictures-cases |
| 25 | Each type inside a flowchart part, a state and a Gantt task, opened and closed | pictures-publish |
| 26 | The largest allowed of each draws within 256 KiB and 65,536 px each way | pictures-cases |
| 27 | The largest XY chart opens and closes with the camera, and no frame of it takes longer than the largest flowchart's by more than half | pictures-publish |

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/source/mermaid/pictures/xychart.ts, src/source/mermaid/pictures/xychart-range.ts, src/render/words/xychart.ts, tests/pictures-xychart-source-regressions.test.mjs | contracts, src/source/mermaid/pictures/pie.ts | tests/pictures-xychart-source.test.mjs | opus | merged | run6/2a | cases 1 to 6 |
| b | M | src/picture/arrange/xychart.ts, src/picture/arrange/xychart-adjust.ts, src/picture/types/xychart.ts, src/render/picture-legend.ts, tests/pictures-xychart-draw-regressions.test.mjs | contracts, src/render/legend.ts | tests/pictures-xychart-draw.test.mjs | opus | merged | run6/2b | cases 7 to 12 |
| c | M | src/source/mermaid/pictures/mindmap.ts, src/source/mermaid/pictures/timeline.ts, src/picture/arrange/mindmap.ts, src/picture/arrange/timeline.ts, src/picture/types/mindmap.ts, src/picture/types/timeline.ts, src/render/words/mindmap.ts, src/render/words/timeline.ts, tests/pictures-mindmap-timeline-regressions.test.mjs | contracts, src/source/mermaid/pictures/pie.ts | tests/pictures-mindmap-timeline.test.mjs | codex | merged | run6/2c | cases 13 to 18 |
| d | M | src/source/mermaid/pictures/git-graph.ts, src/source/mermaid/pictures/git-graph-labels.ts, src/picture/arrange/git-graph.ts, src/picture/arrange/git-graph-adjust.ts, src/picture/types/git-graph.ts, src/render/words/git-graph.ts, tests/pictures-git-graph-regressions.test.mjs | contracts, src/source/mermaid/pictures/pie.ts | tests/pictures-git-graph.test.mjs | opus | merged | run6/2int | cases 19 to 23 |

True for every lane:
- A parser comes from `@mermaid-js/diagram-<type>/language` and is called in the type's own reader, which ends in `checkSyntax` as `pie.ts` does. `placed` puts an error without a place on the header. Errors with a sentence of ours are translated by their code first.
- `pictureText` reads every label but a Git graph's. It gives one line without marks, and collects icons, math, links and HTML in `ignored`. Mermaid reads Markdown in a label written as ``"`**Fast** delivery`"``, and in a mindmap in every label. Whoever calls it takes the quotes and backticks off, and passes the range of what's left.
- `adjust` gets Mermaid's raw SVG as text, with class names and `data-id`. `data-id` holds the author's words, and an XML entity can be in them. Replace whole attributes by their class, and never parse words. `marked` drops the classes afterwards. Return the SVG with a new `viewBox` when something reaches outside.
- A reader's system font can be wider than the one Mermaid measures with. `picture/words.ts` makes room for a pie's legend that way, with `rowWidth`. Use the same measure where words reach the edge of a drawing or a box.
- `adjust` throws when a pattern it needs isn't there. A drawing half corrected would be wrong without a word.
- `labelWidth` in `layout/type.mjs` measures at 12 px, so 14 px is that times 14/12.
- Only `picture.data` reaches the words, and only checked fields the drawing.

#### Lane 2a brief

- Goal: an XY chart in Markdown becomes data, a source whose bars start at zero, and a table.
- Interface: `xychart: PictureReader` in `pictures/xychart.ts`, `xyChartWords(data)` in `words/xychart.ts`. In `xychart-range.ts`, a plain function from the series and the author's range to the line to add, or nothing.
- Behavior:
  - `parseXyChart(source)` gives `model.plots` in source order, each with `kind`, `name`, `values` and `data`. `data[].x` is where Mermaid plots a value, as text, and a missing value is there without `y`. It leaves out values past the last name. The labels of points are in the AST's `Plot.points[].label`, by place.
  - `readSettings('xychart', source, locate, types)` needs the types of the series, so read the plots first.
  - `x.names` are the categories, and left out on an axis of numbers. The header node includes `horizontal`, in any capitals.
  - `picture.source` is `only(…)` of the header, axes and plots, then the range as a last line: `y-axis "Title" <low> --> <high>`. The last axis wins and one without a title loses the earlier title, so copy the title's own slice of the source, quotes included. `model.yAxis.explicit` says whether the author gave a range, which is `data` on the AST's axis.
  - The range is added only when there is a bar. Mermaid draws a bar from the zero only when the lower bound is under zero or the upper one is zero. Otherwise it runs on to the edge, 8 px too far, and a 0 looks like something.
    - Without a range of the author's: `step` is the smallest of 1, 2 or 5 times a power of ten that is at least a fifth of the largest absolute value. `high` is the largest value, or 0, rounded up to a step, and `low` the smallest, or 0, rounded down. When all are 0, `high` is 1. When `low` is 0, write it as `-high / 1000000`. The ticks still say 0.
    - With a range from 0 up, write the same tiny step under its 0. With any other range add nothing.
    - Numbers have no exponent: this parser stops at the `e`. Rounding can leave `0.30000000000000004`, which would be a tick, so write as many decimals as the step has.
  - Messages: `XYCHART_NO_PLOT` is reported at an empty range after the header, and is the row "XY without a series". `XYCHART_PLOT_BEFORE_AXIS` is a warning Mermaid gives for either axis. Relay reports it only for the x axis, because where a value is plotted depends on nothing else. Its `related` names the plots.
  - The table's first column is the x axis's title or "Name", and its rows are the plotted places in order, joined over all series. A series without a name is the y axis's title when it's the only one, else "Bars 1" or "Line 1", counted as in the legend. A missing value is "–". A label of the author's goes after the number, as in "42 (record)".
  - Spoken: "Jan: 2027 180, Goal 200." for each row.
- Entry points: `readPicture` through `diagramType`, `compile` without a document, `validateDocument`, and `pictureWords` from `describe` and `renderFigure`.
- Invalid inputs: `xychart` alone; `bar [1e3]`; `bar []`; `x-axis 0 -->`; 61 names; `plotColorPalette: "#abc, url(x)"`; a title with `-->` in quotes; a value of 200 digits.
- Mutations: leaving out the title from the added line; reading `values` instead of `data` for the places; an exponent in a range; adding a range to a chart of lines; warning about the y axis.
- Decisions already made: the range is the reader's, because it follows from what the chart says. Relay's data has the author's numbers, never the tiny step.
- Out of scope: anything drawn, the legend, and `src/picture/`.
- Done when: its test files and `pictures-types-fixtures` pass. Drawing isn't there yet, so tests stop at the compiled document.
- Review: gate.

#### Lane 2b brief

- Goal: a chart a person can read at any width, with a legend.
- Interface: `arrangeXyChart` in `arrange/xychart.ts`, what it does to the SVG in `arrange/xychart-adjust.ts`, `seriesLegend` in `render/picture-legend.ts`.
- Behavior:
  - Sizes go in as `config: { width, height }`. Mermaid's view box is 1 to 4 px larger, which `draw.ts` scales away. The author's `width` and `height` replace 720 and 340 on the wide drawing, and a column narrower than 720 keeps the proportions. `chartOrientation` of the author's works through the options. On the phone it's 328 × 280.
  - Two arrangements when there is exactly one bar series and the author didn't turn `showDataLabel` off: with the values and then without. Mermaid sizes a value to its bar, so a chart whose values would be under 12 px falls to the second by itself. The fixture has them wide at 14 and on a phone at 10, so not there. With two bar series there are none.
  - A value that is higher than its bar would hang out of it, in a color chosen for the bar. Take out the text of a bar under 20 px, or lying, of one narrower than the text and 8 px. The table has the number.
  - Bars side by side: group `bar-plot-<i>` holds the `rect`s of series i, and all series have the same x and width. With n bar series, k counted among bars only, `width / n` and `x + k · width / n`. Lying down it's `height` and `y`. Lines stay on the middle of the band.
  - The axis line is the one `path` in `bottom-axis` › `axis-line`, or in `left-axis` › `axisl-line` when lying, as Mermaid spells it. It belongs at the zero, and Mermaid puts it 8 to 10 px beyond. The zero is the position of the value axis's own label "0", in `left-axis` or `top-axis`: `translate(48.97,158.2)`. Without a label "0" leave it.
  - Names along the bottom are level when the widest one and 8 px fit in `(width − 48) / names`, else turned with `xAxis: { labelRotation: -45 }`. Turned names need 26 px each, so the chart is at least `48 + 26 · names` wide, and scrolls.
  - Mermaid leaves out every name of an axis, without a word, when they need too much room. The table sets `plotReservedSpacePercent: 20`. A chart with turned names also gets higher, by `(widest + 16) · 0.71`, so the bars keep their height. Lying down, names have to be under 0.75 of the width, else the chart gets wider.
  - Mermaid hangs a turned name by the middle of its top edge. Its `translate(x,y)` has `x` at the tick less `sin(45°) · H / 2`, with H the height of the tallest name at 16.1 px a line, so 5.7 px left of the tick for one line. `y` is under the axis by half the longest name. So a name ends nowhere near its bar. Keep `x`, set `text-anchor="end"` and make `y` the axis line plus 8, still at −45. Then the middle of its end is under the bar. A name with a `<br>` is a `text` with `tspan`s, which take the anchor from it. A long first name reaches out on the left, so widen the view box by what it needs.
  - The legend: `drawing.ts` calls it with left, top and width. A swatch is 30 × 20 with a stroke of 1.25, a line's sample 30 wide at 2, text as in `render/legend.ts`, wrapped to the width. Names come from `picture.data`, else the words lane a's table uses. A color comes from `colorOf`: `ownN` when the author gave `plotColorPalette<i>`, else the role from `variablesOf`.
- Entry points: `layout`, `prepare`, and `renderFigure` through `pictures`. Everything in `render/index.ts` also asks for the words, which are a stub until lane a lands. So test the legend through `pictures` in `dist/render/picture.js`, with `platesFor` and the fixture's scene.
- Invalid inputs: a column of 100; 8 series of 60 values; a name of 80 characters among short ones; a chart of only lines; an author's range that leaves the zero out.
- Mutations: moving bars by all series instead of the bar series; the axis line moved to the last label instead of "0"; a legend with Relay's color where the author's was changed; a turned name anchored at its middle; `height` not growing with the names.
- Decisions already made: series stand side by side, because one behind the other hides values. There is no option to stack them.
- Out of scope: the reader and the table. `picture.source` already has the right range.
- Done when: its test files pass, and a screenshot of the fixture wide and at 328, light and dark, matches `mocks/032/chart-xy.html` side by side.
- Review: lane. It changes what Mermaid drew, and a mistake there misstates numbers.

#### Lane 2c brief

- Goal: mindmaps and timelines, from the source to the list, with words that sit in their boxes.
- Interface: `mindmap` and `timeline: PictureReader`, `arrangeMindmap`, `arrangeTimeline`, `mindmapWords`, `timelineWords`.
- Behavior, mindmap:
  - The document has no header node. The header is the first word of `codeOf(source)`. `title Hello` is a topic, and only the front matter has a title.
  - `model.nodes` are in source order with `label`, `depth` and `parent`. A topic without brackets keeps its quotes in `label`, and Mermaid draws plain ones. Quotes around backticks go. Inside brackets the parser has taken them off already. Mermaid reads Markdown in every topic (`markdownAlwaysOn`), so pass `markdown: true` for all.
  - `::icon(…)` and `:::class` are in the node's `decorations`, with ranges. Mermaid without icons prints the icon's name at 9 px, so blank every decoration and add `icons` to `ignored`. A class does nothing and isn't reported.
  - `MINDMAP_SECOND_ROOT` is the row in the table, at its topic. `mindmap` alone is `UNEXPECTED` at the end of the text: "This mindmap has no topics." and "Add a topic below it, such as Our shop."
  - A branch is a `path` with the class `edge`, 8 px thick at the first level, 6 at the next, down to 2. `adjust` makes all of them 2.
  - A phone draws it 690 px wide for this fixture and scrolls, with its left side in view first. Mermaid's tree puts branches on both sides and has no other layout.
- Behavior, timeline:
  - `model.periods[].section` is a place in `model.sections`, and missing for a period above the first section. `sections` of the data then starts with one whose name is empty, and it is empty too when there are none. Texts can end with blanks. `a :: b` is an event "a :" and one "b", as Mermaid reads it.
  - Mermaid accepts a timeline without periods and draws nothing, so the row "Timeline without periods" is ours to find. A section without periods is kept.
  - Quotes are drawn as written, and only quotes around backticks go. `**x**` alone isn't Markdown here.
  - `TIMELINE_EVENT_BEFORE_PERIOD` keeps Mermaid's sentence. `timeline XY` isn't a mistake: the header ends after `timeline`.
  - Down is the same source with `timeline TD` in the header. Across, four periods are 860 px and each more adds 200. Six are shrunk to 12.95 px at 1088, and the seventh sends it down. Down is 610 px wide, whatever it says.
  - Boxes: `g.timeline-node` has a `path.node-bkg`, `M50,116.05L50,55Q50,50 55,50L435,50Q440,50 440,55L440,116.05Z`, with square corners at the bottom, and a `text`. Write a `rect` of the same extent with `rx="5"`. Move the text so that the middle between its first and last baseline, less 0.35 of the font size, is the middle of the box. Mermaid's is 8 px too high across and 2 px too low down. The font size is on the root.
  - Lines: `g.lineWrapper` with a `data-id="per:…"` holds a dashed line down to an arrowhead that points at nothing. End it at the top of the period's last event, so it joins the events, and take out the arrowhead. Take out both when there is no event. Keep the ones with `data-id="ev:…"` when it runs down. The line without a `data-id` is time itself, and keeps its arrow.
  - Across, the view box starts 50 px before the first box. Start it 10 px before, and the time line with it.
- Behavior, words: both lists come from `nestedList`. A section without a name isn't a line: its periods are at the outer level. Spoken: "Our shop. Selling: Website, Two shops in town. …" and "First year. 2023 spring: One shop in town, Orders by phone. …".
- Entry points: `readPicture`, `layout`, `prepare`, `renderFigure`.
- Invalid inputs: a mindmap with two roots at one indent; a decoration above the first topic; tabs and blanks mixed; `timeline` and only a title; 61 topics; 41 periods in three sections; `<br>` in every kind of label.
- Mutations: the icon's name left in the source; a header search that takes `timeline LR` for a period; a period above the first section put into it; text centered by its first line only; the arrowhead of time taken out with the rest.
- Decisions already made: a mindmap scrolls on a phone, and its list is right below. No topic is moved to the other side.
- Out of scope: `title` for a mindmap, and XY and Git.
- Done when: its test files pass, and both fixtures were looked at wide and at 328, light and dark.
- Review: gate.

#### Lane 2d brief

- Goal: a Git graph someone who doesn't use Git can follow, from the source to the list.
- Interface: `gitGraph: PictureReader`, the labels and tags it adds in `pictures/git-graph-labels.ts`, `arrangeGitGraph` with `git-graph-adjust.ts`, and `gitGraphWords`.
- Behavior, reading:
  - `parseGitGraph(source, { mainBranchName, mainBranchOrder })`. The parser doesn't read those from the settings, and a `checkout` of that name fails without them. So read the settings first and pass the two options on.
  - Commits come from the statements, matched to `model.commits` by `astId`. The model says `customId`, `type`, `branch` and `parents`, but its `message` can be Mermaid's own, such as "merged branch b into main", so take the message from the statement. `commit "just text"` is a message.
  - Mermaid draws every word of a Git graph as it's written: `<br>`, backticks and stars too. So `pictureText` is wrong here. Use the parser's value with its blanks trimmed, and stop at more than 80 characters with the same sentence as `pictureText`.
  - `branches` is `model.branches`, sorted as they are drawn: by `order`, then as written. `reversed` is the type REVERSE. A merge has `merges`, the branch it names. A cherry-pick has `copies`: the label of the commit it names, or "Commit 3" by its place in `commits`.
  - Replaced by the fixes after its review: Mermaid now gets a short ID for each commit without one, and `git-graph-adjust.ts` writes every label and tag from `picture.data`. The two points below about labels describe the first version.
  - Mermaid labels a commit with its ID and makes one up when there is none, such as `0-9e3779b`. So the reader adds an ID at the end of the statement, where the last one wins and nothing before it moves. A commit with only a message gets ` id:` and the message's own slice of the source, quotes included. One with neither gets ` id:" "`. An ID that is taken gets blanks before its closing quote until it's free, and `"Fix"` and `"Fix "` are two commits that look the same. Authored IDs are taken first, all of them, and never change, because cherry-picks name them.
  - A merge draws no label without an `id:`, and a cherry-pick never draws one. Neither gets an ID. A cherry-pick without a tag gets one from Mermaid, `cherry-pick:<id>|parent:<made up>`, so add ` tag:"Copy of Card form"`. One with `tag:""` keeps none. Words with a quote in them take the other quote, and lose their double quotes when they have both.
  - `GIT_DUPLICATE_ID` is a warning, and the earlier commit is gone from the model. Codes that name something unknown (`GIT_UNKNOWN_BRANCH`, `GIT_MERGE_UNKNOWN_BRANCH`, `GIT_CHERRY_PICK_UNKNOWN_COMMIT`, `GIT_CHERRY_PICK_NOT_A_PARENT`) are `E_REFERENCE`. The other `GIT_…` errors are `E_SYNTAX`. All keep Mermaid's sentence without backticks. A graph without commits isn't an error to Mermaid, so that row is ours to find.
  - `gitGraph LR` without its colon is a mistake, and Mermaid's sentence says so.
- Behavior, drawing:
  - Down is the same source with `gitGraph TB:` in the header, and `rotateCommitLabel: false`. `BT:` of the author's is kept when wide.
  - Labels are in `g.commit-labels`, each in a `g` with the commit's `data-id`. Drop the groups whose `data-id` is only blanks, or their empty ground covers a line.
  - Across, commits are 50 px apart and lanes 90. A label turned by 45° reaches `0.71 · width + 12` down, and a tag 31 up from the next lane. So "Fix the totals" lies on the tag "Trial". Lanes have to be `45 + 0.71 · longest label` apart. The theme's `gitBranchLabelPaddingY: P` makes them `32.4 + P` when that is more than 90, and makes the boxes of the branch names P higher. `adjust` gives each `rect.branchLabelBkg` its height back, and adds P / 2 to its y. Then take P / 2 off the view box at the top and bottom, but nothing that is drawn: the first lane's tags reach up to −30.67.
  - Across, two tags on neighbors cover each other, because a tag is wider than 50 px. When two tags on one branch would touch, with tags centered on their commits, use only `TB`.
  - Down, tags are turned by 45°: `polygon.tag-label-bkg`, `circle.tag-hole` and `text.tag-label` have a `transform`. Replace it with `translate(14,10)`, which puts the tag level at the right of its commit, and with `translate(18,10)` on the text. Mermaid stacks two tags of one commit 20 px apart, and they stay so. With three, the lowest can touch a tag of the next commit, which is accepted. Widen the view box to the end of the longest tag.
  - Down, a branch name is 4 px left of the middle of its box. Center it with `text-anchor="middle"`.
- Behavior, words: `nestedList(items, true)`. "Refunds, on payments, tagged Trial", "payments merged into main, tagged Version 1", "Card form copied to main", "Commit 6, on main", and ", undone" for `reversed`. With `id` and a different message both are said: "a1: Fix the totals, on main". Spoken: the same lines as sentences.
- Entry points: `readPicture`, `layout`, `prepare`, `renderFigure`.
- Invalid inputs: `merge main` on main; a cherry-pick of a merge without `parent:`; a branch in quotes; an ID of 81 characters; a message with both kinds of quotes; a message equal to the ID of a later commit; 101 commits.
- Mutations: the made-up message of a merge in the data; an authored ID changed to make room for a message; both blank commits with the same ID; the label's ground dropped with its opacity; the padding left in the boxes of the branch names.
- Decisions already made: an unnamed commit has no label. A made-up ID means nothing to a reader.
- Out of scope: `commit.type` HIGHLIGHT in words.
- Done when: its test files pass, and the fixture was looked at wide and at 328, light and dark.
- Review: lane. It rewrites what an author wrote.

### Phase 3: Guides, examples and the landing page

Tag: mermaid-pictures-phase-3
Demo: on the landing page, in the shop, open Reporting and then Dashboards, and see the shop's orders a day as a chart, with "See the numbers" below it. Then choose the same chart among Playground's examples.
Depends on: phase 2

No scaffold. The lanes share no file.

The live example goes inside the shop that's already on the page, so there's no new section and no new code. `shop.md` gets a fence `%%@view shop.reporting.dashboards` with an XY chart, "Orders a day", as bars for six months and a line for the goal. The page then shows a chart where a reader would look for one. A picture counts no parts, so the copy's "109 parts" stays true, and the 18 diagrams inside become 19 in `apps/landing/README.md` and the comment in `Scale.astro`. `tests/published.test.mjs` pins `shop.md`, so its hash is recorded again after someone has looked at the drawing. The text next to the shop gets one sentence: "Open Reporting, then Dashboards, for the orders of the last six months."

Test cases:

| | Case | File |
| --- | --- | --- |
| 1 | Each guide's example of a picture draws without a finding | pictures-guides |
| 2 | README, Product, the guides and AGENTS.md name the five types, and none says they are still to come or that Relay draws six | pictures-guides |
| 3 | `relay guide` prints the new section, and the skill tells an agent when to use a chart instead of a flowchart | apps/cli/tests/pictures-guide.test.ts |
| 4 | Playground has an example of each type. Each draws cleanly, and what it copies draws in a strict build | apps-pictures |
| 5 | The extension's README names the five types. Read and the VS Code preview draw all five on a phone's width and in dark | apps-pictures |
| 6 | On the landing page, Reporting and then Dashboards show the chart at 1440, 768 and 375 px in both themes, "See the numbers" can be seen, takes focus and opens, and Back returns twice | apps/landing/e2e/pictures.spec.ts |
| 7 | Without scripts the table is there and opens | apps/landing/e2e/pictures.spec.ts |
| 8 | The page requests no file of Mermaid's | apps/landing/e2e/pictures.spec.ts |

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | docs/, README.md, Product.md, Apps.md, Architecture.md, Language.md, DESIGN.md, AGENTS.md, .claude/rules/diagrams.md, RFCs/032-mermaid.md, Plans/README.md, Plans/pictures.md, apps/cli/src/guide/, apps/cli/README.md, tests/guides.test.mjs, tests/pictures-guides-regressions.test.mjs | contracts, Plans/mermaid-pictures.md | tests/pictures-guides.test.mjs, tests/docs.test.mjs, apps/cli/tests/pictures-guide.test.ts | opus | merged | run6/3a | someone with only the guide writes each type |
| b | S | Examples/, apps/web/, apps/vscode/README.md, tests/apps-pictures-regressions.test.mjs | contracts, apps/web/examples.mjs | tests/apps-pictures.test.mjs, tests/playground.test.mjs | codex | merged | run6/3b | the examples draw in all three apps |
| c | S | apps/landing/src/, apps/landing/README.md, tests/published.test.mjs | contracts, .claude/rules/landing.md | apps/landing/e2e/pictures.spec.ts, apps/landing/e2e/scale.spec.ts | opus | merged | run6/3c | the chart is two steps into the shop |

What each document says:
- Language.md owns the options, the variables, the commands, the limits and the messages, from the tables here, and loses the five from its list of refused types.
- DESIGN.md gets mindmaps, timelines and Git graphs under "Charts Mermaid draws", the lines after the third, and the rule for bars that start at zero. "Not built yet" goes.
- docs/install.md: what `plain` draws, the size of the drawing file, that publishing never sends it to a reader, and that no policy has to change. A page that sets a CSS variable of Relay's itself changes the ink, the paper and the lines of a chart, but its fills are worked out when the figure is written. To change those, pass `colors`.
- The author guide says when each type is the right one, in a sentence each.
- AGENTS.md: `picture/` in the map. Architecture.md: the marked drawing, its one parser, and the second place that imports Mermaid.

## Where the source plans are wrong about the code

- "About 50 KB each" for Mermaid's chart packages: the base has to come too. Pie is 137 KB on first request and all five 203 KB. The trial's 279 KB is the same code as one file, with everything Mermaid would load later. Its layouts, themes and text output are in separate chunks we never ask for.
- "A light and a dark image" in the prepared data: one marked drawing for each layout. Fixed images can't follow `renderFigure({ colors })`.
- "It has no parts": it has one, which nobody wrote.
- The trial's "`publish/prepare.ts:96` drops the whole root": only when writing HTML fails. A drawing fails in `arrange`, which already keeps the rest.

## Decisions on the questions this plan raised

1. One type, `picture`, with the kind inside. Page code then knows one name, and a sixth type would cost it nothing.
2. The parsers go in `validate`, and its limit goes up, so that checking stays synchronous.
3. A chart says "Chart" on its part, because "XY" means nothing to most readers.
4. Bars start at zero, because a bar's length is what people compare.
5. A mindmap scrolls on a phone. Mermaid has no narrow layout for it, and the list is right below.
6. An author's fill stays and its text changes, as on a part. Only where one text color is on several fills does the fill change.
7. Bars of two series stand side by side. Mermaid draws them on top of each other, where a tall bar hides a short one and the rest looks stacked. This replaces the warning the plan had first, and phase 2's scaffold decided it.
8. The landing page's example is inside the shop, not in a section of its own.
9. The drawing goes inline, as shapes in Relay's own SVG. With only checked shapes, text and roles left, an image protects nothing more, and it needed two copies, a wider policy and a fix for WebKit's text.

No question is left for the owner.

## Log

- 23 December 2026: written on `plan/pictures`, from 50b62fa. Nothing is built.
- 23 December 2026: critique 6 found 15 things, and all of them held. The drawing is inline and not an image, which removed the policies, the second copy and the WebKit fix. Its other findings became:
  - Contracts: the wrapper and face the explorer needs (1), one check of every picture before Mermaid gets it (2), a checked name in the index (3), the summary's type and a generated part (4), points with their x (6), authored and made-up commit names (9), and the layout mode with `E_LIMIT` and a readable fallback (15).
  - Drawings: flat bars for zeros (5), limits on names and sections and room for turned names (7), a background for every text and warnings without `styles` (8), and a `data-type` so the landing page shows the numbers (10).
  - Work: refusal tests moved by the scaffold (11), lanes that finish alone with separate integration cases (12), both fence names read and counted (13), and errors translated before the generic step, with a label reader and `W_HIDDEN` (14).
  - Finding 10 offered to narrow the landing page's selector instead, and 9 to hide labels. Relay writes the `data-type`, and shows an authored message as the label.
- 23 December 2026: the page script came to 35,748 bytes with the checked index, against 35,772 in the critic's build.
- 23 December 2026: phase 1 had three reviews on Codex: lane 1b, the whole phase, and the fixes.
  - Fixed: layout draws a checked copy; percentages that would cover each other; room for legends in wider fonts, line by line; shares of enormous values; an outline for every slice in forced colors; the numbers table on pages that style tables; a picture is checked before new colors read it; a drawing's height has to follow from its shape; settings beside `config`; the repair in W_WIDE; warnings about colors that aren't drawn; and the source limit in bytes.
  - Not changed: a hand-made view whose source and data disagree draws harmless shapes. A page's own `svg text` rules change every Relay type. A changed index that calls a pie a timeline only shows a wrong word. A slice can have an empty name.
- 23 December 2026: phase 2's scaffold ran every rule here against Mermaid. What it changed:
  - A chart of two bar series is drawn side by side, so `W_HIDDEN` isn't used by a picture.
  - Bars don't have to be moved to the zero. A lower bound just under zero makes Mermaid end them there, and only the axis line moves. An axis written again loses its title, so the added line repeats it.
  - Mermaid leaves out every name of an axis, without a word, when they need more than half of the chart. `plotReservedSpacePercent: 20` and a taller chart keep them.
  - The mocks' charts are 721 × 340 and 329 × 280, and the plan had 720 × 384 and 328 × 323. The mocks are locked.
  - Mermaid draws 102 of the XY cases and 99 of the timeline ones, not 129 and 100.
  - The colors of a chart's series depend on its series, so `variablesOf(kind, series)` lists the variables and the checks read the data first.
  - Phase 1's limit for `validate` was too low for the four readers.
- 24 December 2026: looked at Mermaid's documentation examples in light, dark and a team's dark, wide and on a phone. 73 of 74 draw; the England timeline has an event over 80 characters and gives `E_LIMIT`. That found two problems no test had. A mindmap with `%%@relay 1` right below its header never drew, since Mermaid refuses the blank line Relay left there. The names of points in an XY chart were cut off at the right edge, sat on the numbers of the value axis, and ran into each other on a phone. They now move inside, and away from each other and from the lines. A long timeline on a wide page had the phone's large text, and now has 15.
- 24 December 2026: Codex's review of the XY lane found nine things, and all held. An axis that leaves out a value is made longer, with a warning, and one without a length is refused. Series above the x axis are placed on it. Bars without names no longer overlap. The table keeps places apart on an axis of large numbers. Limits are checked on every axis and before values are left out. Line breaks in names are kept for the drawing. A chart is at least 160 px high.
- 24 December 2026: a review of the Git graphs found that names sent through Mermaid could be cut, joined or read as markup. Mermaid now gets short IDs, and Relay writes the commits' names and the tags on the drawing.
- 24 December 2026: tests moved to a Linux host, which found four things the Mac didn't: rounding in view boxes, fonts that measure a little differently, a scrollbar that takes room on narrow pages, and a candidate build that needs a git checkout.
- 24 December 2026: the chart code was split so that each module has one job, with what several types need in one place. `tests/architecture.test.mjs` checks the module rules of [Architecture.md](../../Architecture.md) on the source.
- 24 December 2026: phase 3 put the five types in the guides, Playground, Read, VS Code and the landing page. A part's name now uses its padding before a word is broken, since "Dashboards" lost its last letter to a second line. One page of 24 changed.
- 24 December 2026: four final reviews, three of the library and one of the apps, then one review of the fixes.
  - Fixed: a legend that never finished wrapping in no room; axis titles missing from the words; a chart file that failed to load once and never again; colors that were only warned about on shapes; inline code in a mindmap; lists of colors; names of points on values and dots; tags on the commit above; and sizes with many digits.
  - Not changed: the standalone player takes a still whose markup was damaged after publishing. It does that for every type without steps. No reviewer found a way for markup, an address or a style from the source to reach the page.

## Follow-ups

- A legend in two columns, or left of the pie, can have a name of many emoji that runs into what is beside it. Only the right edge gets more room.
- Two neighbors that both round to the same percent keep the first one's text, which can be the slightly smaller slice.
- A view made by hand with a name over 80 characters gives `E_LAYOUT` where the parser gives `E_LIMIT`.
- The modules of `@mermaid-js/core` that the parsers and the drawing file share add 17 KB to Read's first download. A build that keeps them apart would send some code twice.
- Any color an author gives a slice of a pie brings `W_CONTRAST` in light or dark, because the text on it keeps one color in both.
- A Git tag at 24 px covers the top of its commit's dot.
- Two commit IDs that differ only in a control character give `E_LAYOUT`.
- A mindmap or a Git graph without a title gets its type as the caption.
