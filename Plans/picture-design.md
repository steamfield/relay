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

The pie, XY chart, mindmap, timeline and Git graph look like guests: Mermaid draws them, and Relay only colors them. Relay will draw all five itself with the outlines, offset print and words of its flowcharts. ER tables get the store color, because teal already means "keeps data". [DESIGN.md](../DESIGN.md#charts) has the rules. The owner approved the direction on 25 December 2026 from mocks, which are in `/Users/riley/Projects/relay-worktrees/picture-design/.qa/mocks/` as `.png`, `.html` and the `.mjs` that made them. DESIGN.md wins where a mock differs.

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

Demo: `npm run diagrams -- Examples/pie.md --out .qa/pie`, and the same for a file with an ER diagram.

Lanes write their own tests, and the reviewer comes from another provider. Test cases:
- Pie: slices start at the top and go clockwise in source order; the wedge of 25% covers a quarter; one slice of 100% is a whole circle; zeros and shares under 1% have no wedge and are in the key; shares don't overlap and those left out are in the key; the key is beside at 720, below at 328; values only with `showData`; `donutHole`, `highlightSlice`, `textPosition`, `legendPosition`, stroke widths; 24 slices; an 80-character name wraps in the key; author colors, a color for the stroke; dark.
- Readers: every new field appears when written and is absent when not; ranges are extended as `rangeLine` does today; a falling range with bars is turned around; parents of a fork, a merge, a copy, a commit after a checkout back, and a repeated ID.
- Tables: the color only at the edge; key plates for a run of key fields, two runs, wrapped types, a table with no keys and one with only keys; an author's color fills the table as now, and no teal shows; the legend; a class diagram's bytes don't change.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | tests/pictures-fixtures.mjs, tests/pictures/pie-wide.svg, tests/pictures/pie-wide.json, tests/pictures/pie-phone.svg, tests/pictures/pie-phone.json, tests/pictures-payload.test.mjs, src/picture/drawing/, src/picture/pie/, src/picture/draw.ts, src/picture/types/pie.ts, src/picture/arrange/pie.ts, src/picture/arrange/pie-words.ts, tests/pictures-pie.test.mjs, tests/pictures-drawing-kit.test.mjs, tests/pictures-draw.test.mjs, tests/pictures-draw-regressions.test.mjs, tests/pictures-paint.test.mjs, tests/pictures-page.test.mjs, tests/pictures-page-regressions.test.mjs, tests/pictures-publish.test.mjs, tests/pictures-cases.test.mjs, tests/pictures-hosts.test.mjs, tests/apps-pictures.test.mjs | contracts, DESIGN.md | | astra | pending | | pie tests pass |
| b | M | src/source/mermaid/pictures/, tests/pictures-source.test.mjs, tests/pictures-source-regressions.test.mjs, tests/pictures-xychart-source.test.mjs, tests/pictures-xychart-source-regressions.test.mjs, tests/pictures-git-graph.test.mjs, tests/pictures-git-graph-regressions.test.mjs, tests/pictures-mindmap-timeline.test.mjs, tests/pictures-mindmap-timeline-regressions.test.mjs, tests/pictures-mindmap.test.mjs, tests/pictures-timeline.test.mjs, tests/pictures-types-fixtures.mjs, tests/pictures-data.test.mjs | contracts | | astra | pending | | source tests pass |
| c | S | src/render/tables.ts, src/render/tables-legend.ts, src/render/rows.ts, tests/er-render.test.mjs, tests/er-render-regressions.test.mjs, tests/structure-guides.test.mjs, tests/structure-guides-regressions.test.mjs | contracts, DESIGN.md | | astra | pending | | ER and class render tests pass |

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
- Invalid inputs: a range with equal ends (refused now, so keep its diagnostic); a parent that a repeated ID replaced, so that it's drawn later or not at all (use the last earlier commit on the same branch, or none); a second root, which gives `[]`, as in `branch dev`, `commit`, `checkout main`, `commit`; a merge of a branch without its own commits, whose parent is the commit the branch started at.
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

Demo: `npm run diagrams -- Examples/<type>.md --out .qa/<type>` for each.
Depends on: phase 1
The scaffold registers all four drawers in `src/picture/draw.ts`, with stubs, and deletes `tests/pictures-types-fixtures.test.mjs`, which compares stored drawings with Mermaid's.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/picture/git-graph/, src/picture/types/git-graph.ts, tests/pictures-git-graph.test.mjs, tests/pictures-git-graph-regressions.test.mjs, tests/pictures-git-graph-draw.test.mjs | src/picture/pie/draw.ts | | astra | pending | | Git graph tests pass |
| b | M | src/picture/timeline/, src/picture/types/timeline.ts, tests/pictures-timeline.test.mjs, tests/pictures-timeline-draw.test.mjs | src/picture/pie/draw.ts | | astra | pending | | timeline tests pass |
| c | M | src/picture/mindmap/, src/picture/types/mindmap.ts, tests/pictures-mindmap.test.mjs, tests/pictures-mindmap-draw.test.mjs | src/picture/pie/draw.ts | | astra | pending | | mindmap tests pass |
| d | M | src/picture/xychart/, src/picture/types/xychart.ts, src/picture/kinds.ts, src/render/picture.ts, src/render/picture-legend.ts, tests/pictures-xychart-draw.test.mjs, tests/pictures-xychart-draw-regressions.test.mjs | src/picture/pie/draw.ts | | astra | pending | | XY tests pass |

### Phase 3: Mermaid's drawing code goes, and the page shows the new ones

Lane a removes `Picture.source` from the published format, so it's `review: lane`. No version is on npm yet, so no page of anyone's has the old form.

Demo: the landing page's kinds, and the size `scripts/bundles.mjs` reports.
Depends on: phase 2

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/, scripts/, tests/, Architecture.md | | | astra | pending | | library and command gates pass |
| b | M | apps/, Examples/, docs/, Language.md, README.md, CHANGELOG.md, Product.md | | | astra | pending | | landing gate passes |

## Log

- Scaffold choice: lanes own their test files instead of getting them read-only, because most of the work is changing about 4,000 lines of tests that hold Mermaid's drawings. Every phase is reviewed by a model of another provider than the lanes'.

- Critique: 8 findings, all held. Changed: `parents` can be empty, table fill stays, drawers registered in the phase 2 scaffold, fixtures moved to lane 1a, error codes corrected, refused markup and element limit specified, phase 3 split, two lanes marked for review.

## Follow-ups
