# Plan: Relay draws the charts, and tables show what they keep

Skill: deliver. Profile: deliver. On resume, re-read shared/lane-dag.md before anything else.
plan_graph: /Users/riley/.claude/plugins/cache/claude-essentials/ce/6.3.2/shared/scripts/plan_graph.py
Started: 25 December 2026. Timebox: none. Landing branch: deliver/picture-design, in /Users/riley/Projects/relay-worktrees/picture-design.
Gate: `rr verify`, `rr cli`, `rr landing` (library about 5 minutes with the wait for the host). Filtered tests: `rr t tests/<file>.test.mjs`. Typecheck: `npm run check`.
Runner: `rr` for every test. It queues on the host's lock. Never unlock it, and never run tests on this machine.
Worktree setup: `for d in . apps/cli apps/landing; do [ -e $d/node_modules ] || ln -s /Users/riley/Projects/relay-diagrams/$d/node_modules $d/node_modules; done && npm run build`.
Suppressions: test.skip, test.only, test.todo, @ts-expect-error, @ts-nocheck
Manifests: apps/landing/package.json, apps/landing/package-lock.json, apps/vscode/package.json

## Spec

The pie, XY chart, mindmap, timeline and Git graph look like guests: Mermaid draws them, and Relay only colors them. Relay will draw all five itself with the outlines, offset print and words of its flowcharts. ER tables get the store color, because teal already means "keeps data". [DESIGN.md](../../DESIGN.md#charts) has the rules. The owner approved the direction on 25 December 2026 from mocks, which are in `/Users/riley/Projects/relay-worktrees/picture-design/.qa/mocks/` as `.png`, `.html` and the `.mjs` that made them. DESIGN.md wins where a mock differs.

In scope:
- The five drawings, wide and phone, light and dark, with team and author colors.
- ER tables in the store color, and a plate behind key fields.
- Richer examples on the landing page: three branches for the Git graph, sections for the timeline.
- Mermaid's drawing code, the corrections of its SVG and `Picture.source` go away. Its parsers stay.

Out of scope:
- New syntax. Steps, or anything that opens, in these five types. Class diagrams keep their look.
- The words in the text version, except where they name something a drawing no longer has.
- The payload's form for a drawing. It stays a marked SVG that `parseMarked` checks.

Assumptions:
- Relay draws all five, so RFC 032's "Mermaid draws them" no longer holds. The RFC is a record and isn't changed. DESIGN, Language, Architecture and the docs are.
- Topic shapes of a mindmap, such as `((round))` and `{{hexagon}}`, are read and drawn as plates. They mean nothing to a reader.
- Every setting and theme variable Language.md lists keeps working, or Language.md stops listing it in the same change.
- Tests of how Mermaid's SVG was corrected go with the code they test. A test of what a reader sees stays, and is changed only where DESIGN.md changed.

Error model:
- A picture that breaks a rule of `checkPicture` is `E_LAYOUT`, "Invalid picture for layout.", or `E_LIMIT`, as now. A drawing over 256 KiB, 65,536 px or 5,000 elements is `E_LIMIT`, "This drawing is too large.", "Split the diagram."
- A drawer throws only for a state its input can't have. `layoutPicture` turns that into `E_LAYOUT` with the cause kept, as it does now for Mermaid's errors.
- A drawing `parseMarked` refuses for another reason is a mistake of Relay's: `E_LAYOUT`, "Relay couldn’t draw this pie chart.", "Report this.", with an `Error` as its cause that says the markup was refused.
- When only the phone's drawing fails, the phone gets the wide one, which scrolls, as now. That's on purpose: a page shows something. `prepare.ts` isn't changed.
- `E_RUNTIME` for a chart whose code didn't load goes away with that code.

## Contracts (scaffold commit)

    src/contract.ts               PictureData: showsValues, isLying, x.range, y.range, runsDown, direction, parents, highlighted
    src/picture/
      drawing/contract.ts         Column, PictureDrawing, DrawPicture. Only types
      drawing/elements.ts         writes marked elements, words and the root
      drawing/measure.ts          how wide words are, and wrapping
      drawing/path.ts             paths with round corners
      drawing/print.ts            plates, dots, tracks, sections, arrowheads: everything out of register
      drawing/key.ts              the key under a drawing
      drawing/roles.ts            the role of a theme variable, with the author's color in its place
      <type>/draw.ts              one drawer each: pie, xychart, mindmap, timeline, git-graph
      <type>/*.ts                 its layout, kept apart from its markup
      draw.ts                     picks the drawer, checks limits, makes the geometry
      svg.ts, paint.ts            new roles: plate, onPlate, plateStroke, ground1 to ground12, ground-ownN

A drawer is pure: no clock, no DOM, no fonts of the machine. Layout functions return places as data, and only markup functions write strings. Colors are only ever roles.

## Phases

### Phase 1: a pie in Relay's own hand, and teal tables (MVP)

Scaffold: f9ab998f16e1e79758caae1e73fd952b63a42454
Tag: picture-design-phase-1
Demo: `npm run diagrams -- Examples/pie.md --out .qa/pie`, and the same for a file with an ER diagram.

Lanes write their own tests, and the reviewer comes from another provider. Test cases:
- Pie: slices start at the top and go clockwise in source order; the wedge of 25% covers a quarter; one slice of 100% is a whole circle; zeros and shares under 1% have no wedge and are in the key; shares don't overlap and those left out are in the key; the key is beside at 720, below at 328; values only with `showData`; `donutHole`, `highlightSlice`, `textPosition`, `legendPosition`, stroke widths; 24 slices; an 80-character name wraps in the key; author colors, a color for the stroke; dark.
- Readers: every new field appears when written and is absent when not; ranges are extended as `rangeLine` does today; a falling range with bars is turned around; parents of a fork, a merge, a copy, a commit after a checkout back, and a repeated ID.
- Tables: the color only at the edge; key plates for a run of key fields, two runs, wrapped types, a table with no keys and one with only keys; an author's color fills the table as now, and no teal shows; the legend; a class diagram's bytes don't change.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/render/figure.css, tests/pictures-fixtures.mjs, tests/pictures/pie-wide.svg, tests/pictures/pie-wide.json, tests/pictures/pie-phone.svg, tests/pictures/pie-phone.json, tests/pictures-payload.test.mjs, src/picture/drawing/, src/picture/pie/, src/picture/draw.ts, src/picture/types/pie.ts, src/picture/arrange/pie.ts, src/picture/arrange/pie-words.ts, tests/pictures-pie.test.mjs, tests/pictures-drawing-kit.test.mjs, tests/pictures-draw.test.mjs, tests/pictures-draw-regressions.test.mjs, tests/pictures-paint.test.mjs, tests/pictures-page.test.mjs, tests/pictures-page-regressions.test.mjs, tests/pictures-publish.test.mjs, tests/pictures-cases.test.mjs, tests/pictures-hosts.test.mjs, tests/apps-pictures.test.mjs | contracts, DESIGN.md | | astra | merged | deliver/picture-design-1a | pie tests pass |
| b | M | src/source/mermaid/pictures/, tests/pictures-source.test.mjs, tests/pictures-source-regressions.test.mjs, tests/pictures-xychart-source.test.mjs, tests/pictures-xychart-source-regressions.test.mjs, tests/pictures-git-graph.test.mjs, tests/pictures-git-graph-regressions.test.mjs, tests/pictures-mindmap-timeline.test.mjs, tests/pictures-mindmap-timeline-regressions.test.mjs, tests/pictures-mindmap.test.mjs, tests/pictures-timeline.test.mjs, tests/pictures-types-fixtures.mjs, tests/pictures-data.test.mjs | contracts | | astra | merged | deliver/picture-design-1b | source tests pass |
| c | S | src/render/tables.ts, src/render/tables-legend.ts, src/render/rows.ts, tests/er-render.test.mjs, tests/er-render-regressions.test.mjs, tests/structure-guides.test.mjs, tests/structure-guides-regressions.test.mjs | contracts, DESIGN.md | | astra | merged | deliver/picture-design-1c | ER and class render tests pass |

#### Lane a brief

- Goal: implement the kit in `src/picture/drawing/` and draw the pie with it, so every later type only does its own layout.
- Interface: every signature in `src/picture/drawing/*.ts` as committed, and `drawPie`. `draw.ts` gets a table of drawers by kind, with only `pie` in it now. A kind in the table never loads Mermaid. The other four keep the old path until phase 2.
- Behavior: DESIGN.md, "Charts": "All five" and "A pie". Mock: `.qa/mocks/pie-mindmap.png` and `mock-pm.mjs`. `wordsWidth` uses `rowWidth` as `arrange/mermaid-svg.ts` does. The pie is 224 px across on a wide page, and as wide as the column allows down to 180 on a phone. `donutHole` cuts a hole of that share of the radius. `highlightSlice` moves that slice, with its fill, 10 px outward. `textPosition` is where along the radius a share is, 0.64 without it. `legendPosition` wins on a wide page when it fits: `left`, `right`, `top`, `bottom`; `center` is in the hole when the key fits there, and otherwise the same as none. `pieStrokeWidth` and `pieOuterStrokeWidth` keep their meaning, and `pieLegendTextColor` colors the key's words.
- Entry points: `layoutPicture` (wide, article, phone), `canBorrow` and `phoneLayout` in `src/core/prepare.ts`, `picturePaint` for both modes, `src/render/picture.ts` for drawing, `src/color/author.ts` for repainting a scene. Only the first is changed.
- Invalid inputs: all shares 0 is refused by the reader; `value` up to `Number.MAX_VALUE`, where a sum overflows (divide first); an empty name; names with `<`, `&`, quotes and Japanese; a width under 180.
- Mutations: slices go counterclockwise; the fill isn't moved; a dropped share is missing from the key; the sum overflows for the largest numbers.
- Decisions already made: text isn't scaled; a drawing wider than its column scrolls. The pie's key is inside the drawing's SVG.
- Out of scope: the other four types; `marks.ts` and `mermaid.ts`; `Picture.source`.
- Done when: `rr t` of every test file you own passes.

#### Lane b brief

- Goal: the readers fill the new fields of `PictureData`, so a drawer never needs `Picture.source`.
- Interface: `PictureData` and `PictureCommit` in `src/contract.ts`, checked by `src/picture/data.ts`.
- Behavior: a pie's `showsValues` from its header. A timeline's `runsDown` from `timeline TD`. An XY chart's `isLying` from its header or `chartOrientation`, the header first, as `isLying` in `arrange/xychart.ts` decides now. `x.range` from an x axis of numbers. `y.range` is the author's range with `rangeLine`'s extension, and absent without one, where the drawer chooses. No value just under zero goes in it: that was for Mermaid. A Git graph's `direction` from its header. `parents` from Mermaid's model, as places in the list of commits that are drawn, and `highlighted` from `customType ?? type`. `Picture.source` stays as it is until phase 3.
- Also split `tests/pictures-mindmap-timeline.test.mjs` and its regressions into `tests/pictures-mindmap.test.mjs` and `tests/pictures-timeline.test.mjs`, and delete the two old files. Move tests without changing what they hold.
- Entry points: the five readers and `readPicture`; `settings` that decide the same thing as a header, from front matter and from a directive.
- Invalid inputs: a range with equal ends (refused now, so keep its diagnostic); a parent that a repeated ID replaced, so that it's drawn later or not at all (use its nearest surviving ancestor, found by following the replaced commit's own history through its branch and where that branch forked, or none); a second root, which gives `[]`, as in `branch dev`, `commit`, `checkout main`, `commit`; a merge of a branch without its own commits, whose parent is the commit the branch started at.
- Mutations: `parents` counts commits that aren't drawn; a header loses to a setting; the extension of a range is left out; a fork from an older commit is taken for the one just before.
- Out of scope: drawing; the words in `src/render/words/`.
- Review: `lane`, because `PictureData` is part of the published format.
- Done when: `rr t` of every test file you own passes.

#### Lane c brief

- Goal: an ER table shows the store color, and its key fields lie on a pale plate.
- Interface: none changes. `tables.ts` tells an ER view from a class view by `view.type`.
- Behavior: DESIGN.md, "ER diagrams", the bullets on a table and on fields with a key mark. Mock: `.qa/mocks/er.png`. The print is the table's own shape 6 px down and right in `store`, behind the face, as `parts.ts` draws the edge of a part in a story, so reuse that. Key plates are per run of rows with a key mark, from the top of the first row to the bottom of the last, wrapped rows included, in `storeGround`. The legend starts with a 30 by 20 sample and "keeps data", with the words and room `legend.ts` has for stores. No geometry changes, so no layout file is touched. A link's mark is drawn over the print.
- Entry points: `table` for a table, one an author colored, one that opens, one drawn from a cylinder, in the wide and compact layouts; the legend of an ER diagram with and without author colors; `sectionRows` is shared with classes and must give them the same bytes.
- Invalid inputs: a table without rows; one whose rows are all keys; "6 more" straight after a key row.
- Mutations: the plate covers a row without a key; a class diagram gets the print; an author's color leaves teal showing.
- Out of scope: classes, notes, lollipops, layout.
- Done when: `rr t tests/er-render.test.mjs tests/er-render-regressions.test.mjs tests/class-render.test.mjs tests/class-render-regressions.test.mjs tests/author-colors-render.test.mjs tests/architecture.test.mjs` passes.

### Phase 2: the other four

Scaffold: 3cfba43597f3fb1126b55c56e15eefcca50db7ee
Tag: picture-design-phase-2
Demo: `npm run diagrams -- Examples/<type>.md --out .qa/<type>` for each.
Depends on: phase 1
The scaffold registers all four drawers in `src/picture/draw.ts`, with stubs, and deletes `tests/pictures-types-fixtures.test.mjs`, which compares stored drawings with Mermaid's.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/picture/git-graph/, src/picture/types/git-graph.ts, tests/pictures-git-graph.test.mjs, tests/pictures-git-graph-regressions.test.mjs, tests/pictures-git-graph-draw.test.mjs | src/picture/pie/draw.ts | | astra | merged | deliver/picture-design-2a | Git graph tests pass |
| b | M | src/picture/timeline/, src/picture/types/timeline.ts, tests/pictures-timeline.test.mjs, tests/pictures-timeline-draw.test.mjs | src/picture/pie/draw.ts | | astra | merged | deliver/picture-design-2b | timeline tests pass |
| c | M | src/picture/mindmap/, src/picture/types/mindmap.ts, tests/pictures-mindmap.test.mjs, tests/pictures-mindmap-draw.test.mjs | src/picture/pie/draw.ts | | astra | merged | deliver/picture-design-2c | mindmap tests pass |
| d | M | src/picture/xychart/, src/picture/types/xychart.ts, src/picture/kinds.ts, src/render/picture.ts, src/render/picture-legend.ts, tests/pictures-xychart-draw.test.mjs, tests/pictures-xychart-draw-regressions.test.mjs | src/picture/pie/draw.ts | | astra | merged | deliver/picture-design-2d | XY tests pass |

Every lane of this phase: layout functions return places as data, and only markup functions write strings. Use the kit for everything out of register, for words, keys and paths. Export measured places through nothing but the drawing. Types keep their entries in `src/picture/types/<type>.ts`, with roles changed to what is drawn now. A variable the drawing has no use for goes from the table, and is reported so that Language.md follows. Old tests of a correction to Mermaid's SVG go, and tests of what a reader sees stay. Geometry is checked in a browser test for every type: no words cross a line, a plate or other words that aren't theirs, and nothing is outside the view box, at 328 and 720.

What phase 1 taught, for every lane:

- `section()` takes the lines of a name from `wrapped()`, and `sectionHead(lines)` says how much room they need.
- In forced colors, `figure.css` hides a path that has a stroke, no fill and a `transform`, because that is a track's band. So a line that has to be seen has its places in `d`, and no `transform`. An arrowhead comes from `arrowhead()`.
- An SVG arc whose rounded ends are in one place isn't drawn. Split an arc that is over half a turn.
- `data` was checked before a drawer gets it, so don't check it again: a value is inside `y.range`, a parent is before its commit and only once, and the first commit has no `parents`.
- A chart with a label, a size or a color that other tests expect: grep `tests/`, `apps/cli/tests`, `apps/landing/e2e` and `tests/candidate` for it. Those files aren't yours, so list each line that has to change, with its new value, in the report.
- Run your own test files with `rr t`. The other three types throw "not implemented" in your worktree, so tests that draw them fail, and that's not yours to fix.

#### Lane 2a brief: Git graph

- Goal: `drawGitGraph` in `src/picture/git-graph/draw.ts` draws the graph from `PictureData` alone.
- Behavior: DESIGN.md, "A Git graph". Mock: `.qa/mocks/git-timeline.png`, `mock.mjs`. Modules: `places.ts` (rows for branches, columns for commits), `labels.ts` (level, turned, or down), `across.ts` and `down.ts` (markup), `marks.ts` (commit, merge, highlight, undone, tag). Rows are in the order of `data.branches`, 92 px apart, more where labels or tags need it. Columns are in the order of the commits, as close as 44 px, spread to fill the column up to 110 px each, and pushed apart by labels and plates on the same row. A branch's plate stands on its row between the commit it leaves and its own first commit. A branch without commits has its plate alone at the left, and no track. `parents` gives each fork and merge. A second root starts its own track with no link. A copy has a dotted 1.5 px line from the commit it copies. When a track would pass under a dot or plate of a row between, it goes up or down in the gap beside that column instead.
- Down: `BT` runs up the page. On a phone it's always `TB` unless the author wrote `BT`. Lanes are 36 px apart. Twelve lanes with labels scroll.
- Settings: `showBranches: false` leaves out plates and names. `showCommitLabel: false` leaves out labels. `rotateCommitLabel: false` never turns labels, so a crowded graph runs down. `parallelCommits` gives commits with the same distance from the root the same column. `commitLabelFontSize`, `tagLabelFontSize`, `git0` to `git7`, `gitBranchLabel0` to `7`, and the label and tag colors work. The branches take `fill1` and up now, not lines.
- Entry points: `compile`, a chart inside a part, an article under 480 px, the phone, Playground's worker. All go through `layoutPicture`.
- Invalid inputs: 100 commits on 12 branches; 1,000 tags on one commit (`E_LIMIT`); commits without labels; an 80-character label, wrapped at 160 px down the page; a merge right after a fork; a branch that forks from a branch; a branch merged twice; `mainBranchOrder` that puts main last.
- Mutations: a fork starts at the commit just before instead of its parent; the arrowhead is on the wrong end; a label on the first row is below and crosses a fork; the merge's ring is missing.

#### Lane 2b brief: timeline

- Goal: `drawTimeline` in `src/picture/timeline/draw.ts`.
- Behavior: DESIGN.md, "A timeline". Mock: `.qa/mocks/git-timeline.png`, `mock.mjs`. Modules: `across.ts`, `down.ts` (places), `markup.ts`. Across, a column is as wide as its longest event up to 150 px, at least 116, and shares spare room up to 180. Words wrap, and a plate grows. Every period plate is on the line, in a row as high as the highest. When the columns don't fit, time runs down. `runsDown` always runs down. Down, the period column is as wide as the widest period up to 140 px, and events take the rest up to 420.
- A period without events has a plate and no arrow. A period above the first section stands outside any group, with the first fill. A section without periods has its name and an empty group. The line is behind plates, in front of grounds and outlines, and never crosses a section's name.
- Settings: `disableMulticolor` gives everything the first fill. `cScale0` to `11` are the sections' fills, or the first one's without sections. `cScaleLabel` colors the words on events. `lineColor` colors the line.
- Invalid inputs: 40 periods, 120 events, 20 sections (fills repeat after 12); an 80-character period; Japanese; empty names.
- Mutations: periods without sections get different fills; the arrow of an empty period stays; the line crosses a section's name; the last event isn't inside its group.

#### Lane 2c brief: mindmap

- Goal: `drawMindmap` in `src/picture/mindmap/draw.ts`.
- Behavior: DESIGN.md, "A mindmap". Mock: `.qa/mocks/pie-mindmap.png`, `mock-pm.mjs`. Modules: `tree.ts` (topics by depth to a tree), `sides.ts` (both sides and one side), `list.ts` (the phone's), `markup.ts`. A tidy tree: a parent is centered on its children, siblings are 12 px apart and branches 28, and a level starts 40 px past the widest plate of the level before on that side. The middle is centered between its first and last branch on each side. The sides are split by count, the first half (rounded up) to the right, top to bottom, and the rest to the left, top to bottom. Three arrangements are tried: both sides, all to the right, the list. The first that fits the column wins, and the list is always used on a phone.
- Settings: `maxNodeWidth` is where words wrap, 200 without it. `colorBy: depth` gives each level the next fill in place of each branch. `git0` and `gitBranchLabel0` color the middle's plate and words, and then it's a filled plate in that color. `cScale1` to `11` are the branches' fills in order, starting with the second fill of DESIGN.md, so the role table shifts by one. `cScaleLabel` colors words on a filled plate.
- Invalid inputs: one topic alone; 60 topics in one chain of depth 60, which scrolls; 59 branches; 80-character words without spaces; Japanese; an empty name.
- Mutations: the two sides overlap; a link ends inside a plate; a branch's children take another branch's fill; the list loses the order of the source.

#### Lane 2d brief: XY chart

- Goal: `drawXyChart` in `src/picture/xychart/draw.ts`. The key moves into the drawing, so `src/render/picture-legend.ts` goes and `src/render/picture.ts` draws every picture the same way.
- Behavior: DESIGN.md, "An XY chart". Mock: `.qa/mocks/xychart.png`, `mock-xy.mjs`. Modules: `scale.ts` (range, round numbers and their words), `bars.ts`, `lines.ts`, `values.ts` (where a value goes, and when it's left out), `names.ts` (level, turned), `standing.ts` and `lying.ts` (places), `markup.ts`. The value axis: the author's `y.range` as its ends, otherwise zero and the values with bars, and the values alone without, out to round steps of 1, 2 or 5. An author's end that isn't round is shown too. Numbers have the same decimals, and thousands take a comma as in the table. The size is 720 by 340 on a wide page, scaled to the column's width but not its text, 328 by 300 on a phone, and `width` and `height` replace it as they do now.
- An x axis of numbers has round numbers and spreads values evenly over its `range`, as `readSeries` does. A point's `label` is beside its dot, clear of other dots, values and lines, as today's tests ask. A missing value breaks a line. A line with one value is a dot. Lines are in front of bars whatever their order.
- `src/picture/kinds.ts`: `variablesOf` keeps the names `plotColorPalette0` and up, and a line takes a fill now, counted with the bars, so no two series share one.
- Settings: `showDataLabel: false` leaves values out, `showDataLabelOutsideBar` never puts one inside, `chartOrientation`, `width`, `height`, and the eight axis colors.
- Invalid inputs: eight series of 60; all values equal; all 0; negative and mixed values, where bars hang from zero; `1e300` and `1e-9`; a falling range with only lines; names of three lines; 60 names on a phone.
- Mutations: color hangs below the axis; a value covers a line; a negative bar grows upward; the key's order differs from the source's.

### Phase 3: Mermaid's drawing code goes, and the page shows the new ones

Lane a removes `Picture.source` from the published format, so it's `review: lane`. No version is on npm yet, so no page of anyone's has the old form.

Demo: the landing page's kinds, and the size `scripts/bundles.mjs` reports.
Depends on: phase 2

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/, scripts/, tests/, package.json, package-lock.json, Architecture.md, AGENTS.md | | | astra | merged | deliver/picture-design-3a | library and command gates pass |
| b | M | apps/, Examples/, docs/, Language.md, README.md, CHANGELOG.md, Product.md | | | astra | merged | deliver/picture-design-3b | landing gate passes |

#### Lane 3a brief: Mermaid's drawing code goes

- Goal: nothing in the repository draws with Mermaid any more, and nothing that only served that is left.
- Remove: `src/picture/arrange/`, `arrangement.ts`, `marks.ts`, `mermaid.ts`, and in `draw.ts` everything only `mermaidDrawing` uses. All five kinds are in one full `Record` of drawers. `layoutPicture` stays async only if a caller needs a promise. In `types/` and `type.ts`: `config`, `fixed`, `section`, and variables or options that no drawer reads, unless they're needed to refuse or warn about one in a source. `git-graph-names.ts` and `kinds.ts` only as far as nothing uses them.
- `Picture.source` leaves the contract, the readers, `input.ts`, the payload check and every fixture. A payload that has it is refused like any unknown field. What the readers did to build a source for Mermaid (IDs for commits, extended ranges, quoting) goes too, unless `data` needs it. Data stays byte for byte the same: compare it for every example, for `typeExamples` and for Mermaid's own examples in `docsExamples`, before and after.
- `parseMarked` stays strict and is still the check of what a page gets. Element, attribute or role support only Mermaid's markup needed goes when no drawer writes it, with its tests.
- `canBorrow`: find out whether a phone's drawing can still fail when the wide one doesn't, for example from `E_LIMIT`. If it can, keep it and test it with a real source. If it can't, remove it and the branch in `prepare.ts`, and say which argument you relied on.
- `src/render/figure.css`: rules for charts that nothing draws now.
- Packages: `package.json` keeps the pinned Mermaid parser packages, and drops the renderer if parsing doesn't import it. Check how `src/source/mermaid/` imports it first. Licenses, `scripts/bundles.mjs`, `scripts/candidate/` and the size limits follow: a limit goes down to what's needed, with the room other limits have. Report the bundle sizes before and after.
- Tests: a test of how Mermaid's SVG was corrected goes. A test of what a reader sees stays. `tests/pictures/` loses fixtures nothing reads. `tests/pictures-hosts.test.mjs` and the manifest tests stop expecting a Mermaid drawing chunk, and gain one check that no built bundle has Mermaid's renderer.
- `Architecture.md`: the lines on `src/picture/`, on what imports Mermaid and why, and on bundle sizes say what is true now. AGENTS.md too: its first section and the `picture/` line in the map.
- Also: a pie's values are written as an XY chart's are, `1,200` from 1,000 on, in the drawing and in its table. Move `src/picture/xychart/numbers.ts` to where both can use it.
- Not yours: `apps/`, `Examples/`, `docs/`, Language.md, README.md, CHANGELOG.md, Product.md. When something there has to change because of you, such as a script or license list in `apps/`, list the file, line and new text in the report.
- Done when: `npm run check` and `rr verify` pass, and `rr cli` passes. Say which tests you removed and why each had nothing left to hold.

#### Lane 3b brief: the page and the docs show the new drawings

- Goal: the site, examples and docs show and describe charts Relay draws.
- Landing page, `apps/landing/src/sections/kinds/kinds.ts`: `git` gets three branches and `timeline` gets sections, as in `.qa/mocks/git-timeline.png` in the landing worktree. The Git graph: main has "Checkout", then "Fix login" with tag v1.1, merges search with v1.2 and refunds with v2.0; search has "Index" and "Ranking"; refunds has "Refund form", "Emails" and "Partial refunds". The timeline: "Market" with 2019 (Market stall, Sourdough only) and 2020 (Home delivery); "Shops" with 2021 (First shop, Four people) and 2023 (Online orders); "Growing" with 2026 (Second shop, Night baking, Twelve people). In `xychart`, last year's September is 420, so the line and the bars tell different stories. An example that types itself still ends in a drawing that makes sense. The board has to fit all of these at 1440, 768 and 375 px without its size jumping as a kind is picked.
- `Examples/git-graph.md`, `timeline.md`, `mindmap.md`, `pie.md` and `xychart.md`: keep them. Change one only where its words describe the old drawing, because tests read them.
- Language.md: "Charts Mermaid draws" becomes "Charts", with every link to its anchor in the repository changed. It says what Relay draws, which syntax it reads, and what it changes or leaves out. Go through every setting and theme variable it lists and check it against `src/picture/types/*.ts` and the drawers: what no longer does anything leaves the list, and what is new is described. Numbers: values have a comma from 1,000 on, places on an x axis never do. A label that has no room near its point is only in the table. DESIGN.md "Charts" is the owner of how it looks, so link to it and don't repeat it. Don't edit DESIGN.md.
- `docs/`, README.md, Product.md, CHANGELOG.md (the Unreleased or 0.1.0 section it's in, no new version), `apps/*/README.md`, the VS Code extension's README and description, and the site's pages about docs, SEO and `llms.txt`: wherever they say Mermaid draws charts, or that Relay only colors them, they say Relay draws them. Pictures in the README made by `scripts/readme-images.mjs` change only if one shows a chart or an ER diagram. Say which.
- Plain, specific words. No hype, no emoji, no em dashes. Someone who doesn't know the code reads these.
- Not yours: `src/`, `scripts/`, `tests/`, Architecture.md, AGENTS.md, DESIGN.md. Report what has to change there, with file, line and new text. Lane 3a removes `Picture.source` at the same time, so don't describe it.
- Done when: `rr landing` passes, and you have looked at the board in light and dark at the three widths. Report the paths of the screenshots.

## Log

- Scaffold choice: lanes own their test files instead of getting them read-only, because most of the work is changing about 4,000 lines of tests that hold Mermaid's drawings. Every phase is reviewed by a model of another provider than the lanes'.

- Critique: 8 findings, all held. Changed: `parents` can be empty, table fill stays, drawers registered in the phase 2 scaffold, fixtures moved to lane 1a, error codes corrected, refused markup and element limit specified, phase 3 split, two lanes marked for review.

- Lane 1a also owns `src/render/figure.css`: in forced colors an outline of width 0 has to come back, and the new pie draws fills and outlines as separate paths.

- Lane 1b review: 2 findings, both held, both fixed in the lane. A parent replaced by a repeated ID was looked for on the child's branch, so a merge could lose the branch it brings in and a fork could become a second root. It's now the replaced commit's nearest surviving ancestor. The brief's wording was ambiguous and is corrected.

- Landing check of 1a: a donut's shares now default to the middle of the ring. At 0.64 of the radius they overlapped the hole, so all of them went to the key.

- Phase 1 review (Opus): 8 findings, all held, all fixed on the landing branch. A nearly full slice vanished; tracks and arrowheads were wrong in forced colors; `on-groundN` was accepted without a color; the data rules now hold what `contract.ts` says; the new refusals have tests; a share can't sit on a cut; `section()` takes the lines of a name, with `sectionHead()` for its height; the drawing and the table share `src/picture/pie/shares.ts`. Found while fixing: a first commit could get `parents: []`.

- Phase 1 gate, first run: 3 library, 2 command and 3 landing tests failed, all of them outside the lanes' files and all expecting the old drawing: "Late parcel [42]" as one label, a pie too wide for its column, `range` nowhere in a view, and the shop page's hash. The hash's page was compared with the one before, and only the ER tables differ. A phase 2 lane that changes a type has to grep `tests/`, `apps/cli/tests`, `apps/landing/e2e` and `tests/candidate` for its old labels.

- Phase 2, on landing: `arrowhead()` takes the color of its line, because an author's `lineColor` left the tips behind. Names beside a lying bar wrap at 40% of the column. Tests that make Mermaid fail (in `pictures-draw-regressions`) can't reach it any more once all five types have a drawer, so they go with the Git graph's merge, and `relayDrawing`'s own tests stay.

- Lane 2a landed. Forced colors made the gap of a crossing track an 18 px bar, so `figure.css` gives a line in paper the color of the page. The tests that made Mermaid's drawing fail are gone from publish, hosts, draw and draw-regressions, because no picture reaches it. Lost with them, for 3a to decide: a phone that borrows the wide drawing (`canBorrow`), which no real source is known to reach now.

- Phase 2 review (Opus): 10 findings, all held. Fixed on landing: grounds were three parts of the fill instead of one (`paint.ts`), and plates with words, and the timeline's measuring, have one place each. Sent back to lane 2a: gaps that erase joins, tags far from their commit, the ragged label column, tracks in a file of their own. Sent back to lane 2d: labels nearer to another point, years with a comma, slow labels, titles that widen a phone's chart, numbers written as code.
- Decision: a number in an XY chart is written the same in the drawing and in its table. Numbers on an x axis never have a comma, because they're often years. Values have one from 1,000 on.
- Phase 2 fix review: a branch must leave its commit before the next commit on that row. Branches from one commit leave in order, the one going furthest first, so they never cross each other. A history that can't do that across the page runs down it.
- A label on a bar goes straight past the bar's end or on the bar, never beside it, where it could be read as the next bar's.

- Final review (Opus, two halves): 7 and 5 findings. Fixed on landing: the list said a REVERSE commit was "undone" where the key says it undoes a change; a pie said 100% with other slices there; two copies shared one dotted line; a cross vanished on a dark branch; the list left out marked commits; a share in the key read as part of the name; tags are counted over a whole graph; `canBorrow` is gone, because every drawer writes at 13 px or more; three old comments.

## Follow-ups

- In forced colors, the samples in a key all look the same, so series and slices are told apart only by order and by the table. Give them a difference that isn't color.
- `heightAt`, the scale in `render/picture.ts` and view boxes that don't start at 0 are left from Mermaid's drawings. `checkDrawings` could require `0 0 width height`.
- `apps/cli/package-lock.json` has an old copy of the root's dependencies (`hast-util-from-html`, `markdown-it`). It was so before this plan.

