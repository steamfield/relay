# Plan: themes

Skill: deliver. Profile: deliver. On resume, re-read shared/lane-dag.md before anything else.
plan_graph: /Users/riley/.claude/plugins/cache/claude-essentials/ce/6.4.0/shared/scripts/plan_graph.py
Started: 27 December 2026. Timebox: none. Landing branch: deliver/themes, in /Users/riley/Projects/relay-worktrees/themes.
Gate: `rr verify && rr cli && rr landing` (about 3 min, 20 s and 6 min). Filtered tests: `rr t tests/<file>.test.mjs …` for the library, the extension and the web app, `rr page e2e/<file>.spec.ts` for the landing page, `rr run "npm run build:cli && npm --prefix apps/cli test -- <file>"` for the command. Typecheck: `npm run check`, `npm --prefix apps/cli run typecheck`, `npm --prefix apps/landing run check`.
Runner: `rr` for tests, started in the background with a limit over 50 minutes, because it queues. Never unlock a host. Builds, typechecks, `node scripts/bundles.mjs` and `node mocks/033/same.mjs` run locally.
Worktree setup: `npm ci --no-audit --no-fund --silent && npm --prefix apps/cli ci --no-audit --no-fund --silent && npm --prefix apps/landing ci --no-audit --no-fund --silent && npm run build:web --silent && node apps/cli/build.mjs`.
Lanes: written by Codex Astra (`gpt-6.3-astra`, high) and Claude Opus (`claude-opus-5-6`), about half each, through T3's `delegate_task` with a worktree. The provider that didn't write a phase's riskier half reviews it.

## Spec

Build [RFC 033](../RFCs/033-themes.md): a site picks one of five looks for its diagrams, or changes one into its own. The people who choose are developers who publish docs. The people who read the diagrams mustn't have to learn anything new.

In scope, decided by the owner on 27 December 2026:

- `theme` picks the look. Today's `theme` (light, dark, auto) is called `mode` everywhere, in 0.2.0.
- Switchboard stays the default. The new themes are Blueprint, Press, Transit and Blocks. Press comes first.
- The five decisions of the RFC: a theme never moves anything, never changes what a drawing says, is a short list of choices, and the site picks it.
- All of the RFC's phases, end to end. That settles its open question about when.
- A guide with interactive examples, and themes in the landing page's demo.

Out of scope: everything under [Not doing](../RFCs/033-themes.md#not-doing), Sketch, a team's own font, a font inside an exported SVG, publishing to npm, pushing.

Assumptions the owner can override:

- Themes go into 0.2.0 too, because it isn't released yet.
- A theme's extra shades, such as the side of a Block, are written much like an author's own colors: a light and a dark value on the shape, as `data-fill="shade"` with `--own` and `--own-dark`. The published palette doesn't change. `shade` is a name of its own because forced colors reset everything in a part that has `own`. It gets the same rules for dark pages, and forced colors leave it alone, as they do a job's color. Changing the `--relay-*` variables on a page doesn't recolor a shade, so the site's demos draw again when the theme or its colors change. The RFC wanted named tokens. The reason it gave, a shade that stays light on a dark page, is met.
- A chart never plays, so its shapes never travel in a page. Only a prepared diagram that a host saved can have the old form, and it draws as Switchboard.
- Blueprint's framed part with a job: the band between its two lines is filled with the job's color. Without a job the band is empty. An end point does the same.
- A page that doesn't await `loadPlayers` shows a themed story as its still, as it does today for a sequence.
- An author's `fill` is always one flat color behind the words, in every theme. A theme's dots, second line or side go beside it. So the contrast that `author.ts` and `picture-paint.ts` work out before drawing stays true, and so do their warnings. Only a job's color can be partial, and Relay picks the ink for that.
- No theme uses an SVG ID. Dots are the round caps of dashed lines, cut to the shape row by row, and a grid is one path. So the camera, the printed poster and two copies on a page can't clash.
- If the player can't be trimmed to make room, the run stops and asks before the limit of 35 KiB changes.

Error model:

- `theme` is checked by `readTheme`, like any other option. An unknown name, field or value is `E_INPUT` with the field in `location` and the names that work in the repair. `theme: 'dark'`, `'light'` or `'auto'` says that this is now `mode`. Nothing throws out of a public function.
- `colors` problems keep today's codes and locations. The contrast warnings run on the merged result, so a theme's own colors must raise none.
- A figure that isn't Switchboard says which print it needs in `data-print`, whatever its type. `loadPlayers` looks for that as well as `data-type`.
- `data-print` with a value Relay doesn't know, or one that differs from the published `look`, is `E_PAYLOAD` when the page mounts it. So is a `look` with an unknown field or value. The figure stays a still.
- A print that is known but not loaded: `loadPlayers` returns `E_RUNTIME`, and the figure mounts as a still that says `E_UNSUPPORTED` when asked to play, as a sequence does.
- The remark plugin fails the file with `file.fail`. It keeps the code as `ruleId`, and the message names the field, because VFile has no place for `location`.
- A font that doesn't load: the system font, and the words still fit. No diagnostic, because only the page can know.

## Contracts (scaffold commit)

Each phase's scaffold commits the part it needs.

    src/theme/
      look.ts          the Look type and the values each field can have. Only data
      themes.ts        the five themes: a look and colors each. Only data
      read.ts          checks the `theme` option and merges it with `colors`
    src/render/
      look.ts          turns a Look into the numbers and functions drawing uses: corners, line weights, links, font, print
      print.ts         what a print is, and the one shape it draws
      prints/offset.ts     Switchboard's print, in every bundle
      prints/halftone.ts   Press. Loaded when a page has it
      prints/inline.ts     Blueprint
      prints/outline.ts    Transit
      prints/side.ts       Blocks
      prints/all.ts        all five, for code that runs in Node
      prints/shades.ts     works out a shade in both modes from a color and what's behind it
      link-room.ts     how wide a link can be in one drawing before two touch
    src/fonts/         Bitter and Rubik (woff2), their stylesheets and license

```ts
// src/theme/look.ts
export interface Look {
  print: 'offset' | 'halftone' | 'inline' | 'outline' | 'side'
  corners: 'square' | 'small' | 'soft'
  line: 'fine' | 'regular' | 'heavy'
  links: 'fine' | 'regular' | 'heavy' | 'track'
  paper: 'plain' | 'grid'
  font: 'system' | 'bitter' | 'rubik'
}
// contract.ts: Diagram gets `look?: Look`, beside `palette`. Left out for Switchboard, so its pages keep their bytes.

// src/render/print.ts
/** A shape a theme draws: a part, a group, a bar, a sample in the legend. */
export interface Shape {
  tag: 'rect' | 'path' | 'circle'
  /** The attributes that place it, as Relay writes them. Corners are already the theme's. */
  geometry: string
  /** Its bounds, for a print that needs them. */
  box: { x: number; y: number; w: number; h: number }
  /** What it is. A print sizes its dots or its side by this. */
  size: 'part' | 'area' | 'small' | 'sample' | 'bar'
  /** How far Switchboard moves the color. */
  by: number
  /** The job's color or the author's fill. Without one the shape is plain. */
  color?: Color
  /** Without one nothing hides what's behind it. */
  face?: Color
  line: { color: Color; weight?: number; extra?: string; authored?: boolean }
  /** Keep the face clear, for a story and a plate. */
  edge?: boolean
  current?: boolean
  /** The color is the author's, so it fills everything behind the words. */
  authored?: boolean
  /** Lines inside the outline that belong to the shape: the lid of a store, or a whole second outline. */
  inner?: { kind: 'lid' | 'outline'; tag: Shape['tag']; geometry: string }
}
/** One layer of a printed shape in a chart, as `print` says it. */
export interface ChartLayer {
  layer: 'face' | 'color' | 'line'
  /** A plate says how much of its fill it shows, and a bar which way it grows, on every layer. */
  kind: 'plate' | 'plate-edge' | 'plate-dark' | 'area' | 'dot' | 'bar-up' | 'bar-side' | 'slice' | 'track' | 'sample'
  color: Color
  authored: boolean
  /** The element as Relay drew it. The face of a bar has its whole length, even when its color has none. */
  element: MarkedElement
  /** Writes the element with other attributes. */
  write(attributes: Record<string, string | number>, paint: { fill?: Color; stroke?: Color }): string
}
export interface Print {
  /** The whole shape, from the bottom up. Exactly one element has the class `face`. */
  draw(shape: Shape, on: Ground): string
  /** One layer of a chart's shape. A chart draws all its faces before its first outline. */
  layer(layer: ChartLayer, on: Ground): string
  /** What words on a part's color are read against. Left out when the color fills the part. */
  behind?(color: Color, face: Color, on: Ground): Color[]
  /** How far the print reaches below and right of the outline, where a link meets it. Zero for a print inside it. */
  reach(size: Shape['size'], by: number): number
  /** For what CSS draws: `--relay-frame-*` for a folded section and `--relay-name-*` for the pinned names. Colors are the page's variables. */
  frame(): Record<string, string>
}
/** The palette in both modes, and the mode that is drawn. */
export interface Ground { palette: Palette; mode: 'light' | 'dark' }

// src/render/plates.ts: Plates gets `look: DrawnLook`, so a drawer reads it where it reads its colors.
// src/render/look.ts
export interface DrawnLook {
  print: Print
  ground: Ground
  corner: Record<'part' | 'area' | 'sample' | 'row' | 'round', number>
  /** Outlines: at rest, opens a diagram, held, critical, current. */
  line: Record<'rest' | 'opens' | 'held' | 'critical' | 'current', number>
  /** Links: at rest, main path, active, held. And the radius of a turn, and the size of a head. */
  link: Record<'rest' | 'main' | 'active' | 'held' | 'turn' | 'head', number>
  font: string
}
export function lookOf(view: Diagram, mode: 'light' | 'dark', prints: Prints): DrawnLook
```

A chart's drawing stays the marked SVG it is, and each layer of a printed shape gets one attribute, `print="<layer>:<kind>:<role>"`, such as `print="color:bar-up:fill1"`. `ChartLayer` lists the layers and kinds. In Switchboard the renderer drops it. A drawing without it, from before, is read as it is and draws the same in every theme.

`node mocks/033/same.mjs` compares every drawing of the examples, the docs, the site's documents and `tests/mermaid/` with hashes recorded from phase 1's build: both layouts, both modes, the still and each step. Phase 2 passes when none changed.

## Phases

### Phase 1: `mode` picks light or dark

Demo: `npm run diagrams -- Examples/checkout.md --out /tmp/x`, `relay sheet <file> --out <folder> --mode dark`, and the site with its theme button.
Scaffold: cab075bc263b29ea313211631899f14580273731
Tag: themes-phase-1

Test cases:

- `renderSvg`, `renderFigure`, `renderSheet`, `drawView`, `prepareDocument`, `renderMarkdown`, the reader's `update` and the remark plugin take `mode` with the same values and defaults as before.
- `theme` in any of them is refused as an unknown option, and the message lists `mode`.
- A figure says `data-mode`, and so does an article. `auto`, `light` and `dark` color it as before.
- A page whose figure has no valid `data-mode` doesn't mount.
- `@steamfield/relay/tailwind.css` exports the colors, and `theme.css` is gone.
- `relay sheet --mode dark` and the MCP tool's `mode` work. `--theme` is refused as an unknown flag.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | tests/apps-pictures.test.mjs, tests/apps-sequence-regressions.test.mjs, tests/apps-sequence.test.mjs, tests/author-colors-render-regressions.test.mjs, tests/author-colors-render.test.mjs, tests/author-colors-source.test.mjs, tests/browser.test.mjs, tests/candidate/, tests/class-render.test.mjs, tests/color-roles.test.mjs, tests/er-render.test.mjs, tests/gantt-cases.test.mjs, tests/gantt-changes-render-regressions.test.mjs, tests/gantt-changes-render.test.mjs, tests/gantt-dates-regressions.test.mjs, tests/gantt-dates.test.mjs, tests/gantt-page.mjs, tests/gantt-page.test.mjs, tests/gantt-planned-page-regressions.test.mjs, tests/gantt-planned-page.test.mjs, tests/gantt-reader.test.mjs, tests/gantt-render-regressions.test.mjs, tests/gantt-render.test.mjs, tests/markdown.test.mjs, tests/mermaid-cases.test.mjs, tests/pictures-draw-regressions.test.mjs, tests/pictures-git-graph-regressions.test.mjs, tests/pictures-git-graph.test.mjs, tests/pictures-mindmap.test.mjs, tests/pictures-page-regressions.test.mjs, tests/pictures-page.test.mjs, tests/pictures-paint.test.mjs, tests/pictures-source-regressions.test.mjs, tests/pictures-source.test.mjs, tests/pictures-timeline-draw.test.mjs, tests/pictures-types-fixtures.mjs, tests/playing-colors.test.mjs, tests/publish.test.mjs, tests/reader.test.mjs, tests/readme.test.mjs, tests/render.test.mjs, tests/sequence-blocks-render.test.mjs, tests/sequence-moment.test.mjs, tests/sequence-play-phone.test.mjs, tests/sequence-render.test.mjs, tests/sequence-source.test.mjs, tests/sheet.test.mjs, tests/site-regressions.test.mjs, tests/state-more-render.test.mjs, tests/state-play-regressions.test.mjs, tests/state-play.test.mjs, tests/state-render.test.mjs, tests/swatches.test.mjs, tests/team-colors.test.mjs, tests/theme.test.mjs, tests/mode.test.mjs, tests/tailwind.test.mjs, scripts/readme-images.mjs, scripts/pictures-sheet.mjs, scripts/demo/, scripts/candidate/ | contracts, src/publish/options.ts | | astra | merged | deliver/themes-1a | `rr t` passes for the owned tests |
| b | M | apps/landing/, docs/, README.md, Architecture.md, DESIGN.md, Apps.md, CHANGELOG.md, tests/docs.test.mjs, tests/docs-regressions.test.mjs, tests/guides.test.mjs, tests/guides-regressions.test.mjs | contracts, src/publish/options.ts | | opus | merged | deliver/themes-1b | `rr landing` and the docs tests pass |
| c | M | apps/cli/, apps/vscode/, apps/web/, apps/site/, tests/vscode.test.mjs, tests/vscode-markdown.test.mjs, tests/vscode-grammar.test.mjs, tests/vscode-editor.mjs, tests/playground.test.mjs, tests/read.test.mjs, tests/preview-page.test.mjs | contracts, src/publish/options.ts | | astra | merged | deliver/themes-1c | `rr cli` and `rr t` for the owned tests pass |

#### Lane a brief

- Goal: the library's tests, the candidate's tests and the scripts say `mode` for light, dark and auto.
- Interface: the scaffold renamed the option, the CSS attribute (`data-mode`), the internal parameters and the package export. `scripts/styles.mjs` writes `dist/render/tailwind.css`.
- Behavior: every call that passed Relay's `theme` passes `mode`. Every selector or assertion on `data-theme` of a figure, an article or the camera says `data-mode`. Add a test in `tests/mode.test.mjs` for each case in the phase's list that no test has.
- Entry points: `rg -n "\btheme\b|data-theme|dataset\.theme|theme\.css"` in the owned files. Decide each by what it means. These stay: Mermaid's own `theme`, `themeVariables` and `themeCSS` in a diagram's source, `data-vscode-theme-kind`, and VS Code's color themes.
- Invalid inputs: `mode: 'sepia'`, `mode: null` and `theme: 'dark'` are each `E_INPUT` from every public function that returns a `Result`. The remark plugin fails the file instead: check that `ruleId` is `E_INPUT` and that the message lists `mode`.
- Mutations: `renderSheet` ignoring `mode`; `data-mode` missing from a figure inside a section; `figure.css` with a selector still on `data-theme`; the remark plugin accepting `theme`.
- Decisions already made: no alias and no deprecation. Nobody uses Relay yet.
- Out of scope: src/, a new name for the test files, any other cleanup. `tests/theme.test.mjs` covers the stylesheet of Tailwind colors, so rename it with `git mv` to `tests/tailwind.test.mjs`.
- Done when: `rr t` passes for every owned test file, and `npm run check` passes.

#### Lane b brief

- Goal: the site and everything a person reads use the new name.
- Interface: as in lane a. The package exports `@steamfield/relay/tailwind.css`.
- Behavior: the landing page passes `mode: "auto"` to Relay. `global.css`, `relay-colors.ts` and `relay-theme.ts` follow the new stylesheet name and the `data-mode` selectors. The site's own light and dark button, its `localStorage` key, Tailwind's `@theme` and Shiki's `theme` stay as they are. Docs, Architecture, DESIGN and Apps say `mode` where they mean Relay's option. `CHANGELOG.md` gets one line at the top of 0.2.0 that names the change as breaking, with the option, the flag, the attribute and the stylesheet.
- Entry points: `rg -n "\btheme\b|data-theme|theme\.css"` in the owned files, `*.astro` included. `apps/landing/src/styles/relay-theme.ts` rewrites Relay's stylesheet by matching text, so read what it matches.
- Invalid inputs: none beyond the library's.
- Mutations: a dark page whose diagrams stay light; the live color picker on the colors page changing nothing in dark mode; the exported stills section showing the light file in dark mode.
- Decisions already made: `RFCs/`, `Plans/` and `specs/` record the past, so they stay.
- Out of scope: any text about the new themes. That is phase 5.
- Done when: `rr landing` passes, and `rr t` for the owned tests.

#### Lane c brief

- Goal: the command, the extension, Playground, Read, the preview page and the example site use the new name.
- Interface: `relay sheet --mode light|dark`; the MCP drawing tool's input `mode`; `renderSvg`, `renderSheet` and `renderMarkdown` take `mode`.
- Behavior: the same defaults as before. Help texts, the usage line and the tool's description say mode. In `apps/web`, the attribute on `<html class="relay-article">` is `data-mode`, because Relay's stylesheet reads it there, and the pages' own CSS follows. The buttons keep their labels. The extension's `theme()` in `settings.mjs` and `markdown-page.mjs` becomes `mode()`; VS Code's own color theme API keeps its names.
- Entry points: `rg -n "\btheme\b|data-theme|dataset\.theme"` in the owned files, tests of the command included.
- Invalid inputs: `relay sheet --theme dark` fails as an unknown flag with exit code 2. `--mode sepia` names the two that work. The MCP tool refuses `theme`, or ignores it if that's how it treats an unknown field today. Say which in the report.
- Mutations: the extension's Markdown preview not redrawing when the editor turns dark; an SVG downloaded in the dark from Playground coming out light; `--mode dark` ignored with `--phone`.
- Out of scope: a theme picker and a `relay.theme` setting. That is phase 4.
- Done when: `rr cli` passes, and `rr t` for the owned tests.

### Phase 2: a drawing is made from a look

Demo: `node mocks/033/same.mjs` says every drawing is the same, and `node scripts/bundles.mjs` passes with room.
Depends on: phase 1

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/player/, src/explorer/, src/reader/, src/payload/, scripts/bundles.mjs, tests/look-page.test.mjs | contracts, src/player/playable.ts, src/render/figure.ts | | opus | pending | | bundles pass with at least 300 bytes spare in the bootstrap |
| b | M | src/render/parts.ts, src/render/grounds.ts, src/render/outlines.ts, src/render/routes.ts, src/render/ends.ts, src/render/legend.ts, src/render/note-lines.ts, src/render/state.ts, src/render/state-now.ts, src/render/state-marks.ts, src/render/state-legend.ts, tests/look-parts-regressions.test.mjs | contracts, src/render/look.ts | tests/look-parts.test.mjs, tests/look-fixtures.mjs | astra | pending | | same.mjs finds no change |
| c | M | src/render/sequence.ts, src/render/sequence-blocks.ts, src/render/sequence-states.ts, src/render/sequence-still.ts, src/render/tables.ts, src/render/tables-legend.ts, src/render/rows.ts, src/render/relation-ends.ts, src/render/gantt.ts, src/render/gantt-bars.ts, src/render/gantt-sections.ts, src/render/gantt-legend.ts, src/render/figure.css, tests/look-rows-regressions.test.mjs | contracts, src/render/look.ts | tests/look-rows.test.mjs, tests/look-fixtures.mjs | opus | pending | | same.mjs finds no change |
| d | M | src/picture/, src/render/picture.ts, tests/pictures-print.test.mjs | contracts, src/render/look.ts | tests/look-charts.test.mjs, tests/look-fixtures.mjs | astra | pending | | same.mjs finds no change, and every printed layer says what it is |

Lane d is `review: lane`, because it changes the checked form of a saved drawing. `player.css` belongs to lane a and `figure.css` to lane c. `figure.ts` writes the variables they read, and only for a figure with a look, so each stylesheet keeps today's value as the fallback.

The scaffold did more than add types: `Diagram.look` is checked, `figure.ts` writes `data-print`, `--relay-font` and what `frame()` returns, `drawing.ts` writes the font, and every drawer already gets `plates.look`. `src/render/print.ts` and `src/render/look.ts` are the contracts in full, and where the block above differs they win.

Test cases:

- With no look, every drawing is the one it was. `same.mjs` says so.
- Relay's own look, spelled out, draws the same as none.
- Other corners, lines or links change only corners, weights, turns and heads. Every word, every size and every part stays where it is.
- Square corners leave no small radius anywhere. A rounded part, a pill and a circle keep theirs.
- An outline is heavier the more it says, in every weight.
- A look with a value Relay doesn't know, a field too many or a field missing is `E_PAYLOAD`, with the field in the location.
- A figure whose `data-print` isn't known, or isn't the one in its data, doesn't mount.
- A figure whose print didn't load stays a still that says so, and the other figures on the page play.
- A chart prepared before this phase still draws.

These hold for all four lanes. Switchboard's drawings may not change by a byte that matters: run `node mocks/033/same.mjs` after each step. Every number comes from `plates.look`, never from a second table. No theme exists yet, so no code names one. A number that has a meaning of its own stays as it is: the 14 px of a rounded part, a capsule's half height, the radius inside a framed part, and the weights of icons and of the paper edge behind words. When a number isn't in the look, derive it from the nearest one so that it comes out the same for Relay's own, and list it in the report.

#### Lane a brief

- Goal: a page loads a theme's print when a figure asks for it, refuses what doesn't fit, and still downloads at most 35 KiB to play a flowchart.
- Interface: `loadPlayers(container)` keeps its signature. Add `printLoaders: Partial<Record<PrintName, () => Promise<Print>>>` in a new file `src/player/prints.ts`, which also loads `render/prints/sizes.js`. It has `offset` only, for a site that changes Switchboard's corners. Phases 3 and 4 add one line each. `prints` in `playable.ts` is what the page has loaded.
- Behavior: `loadPlayers` looks at `data-print` as it looks at `data-type`, on the container too, and loads each print once. `attach` in `src/player/index.ts` checks that `data-print` is a name in `lookValues.print` and is the same as the `look` in the data, and that a figure without the attribute has no `look`. A still has no data, so only the name is checked. A known print that isn't loaded leaves a still, whose controller answers `E_UNSUPPORTED`, with a repair that names `loadPlayers`. The reader and its worker compile and draw in one page, so they register what they need themselves: the drawings there pass through the same loader, and `update` waits for it.
- Bytes: the scaffold put the bootstrap at 36,454 bytes gzip, and the limit is 35,840. Loading `explorer/camera.js` when a reader first opens a part saves about 1,070. The first move can start before it arrives: then the view changes at once, without the animation, as it does with reduced motion. Start the download when the explorer mounts. A download that fails means no animation, never an error. A second move while one is waiting may not play the first one's animation. Then look for more, and leave at least 300 bytes spare. Don't change the limit and don't shorten a message a person reads.
- `player.css`: the pinned names of a sequence take `--relay-font`, `--relay-name-line` (default `1.25px`) and `--relay-name-radius` (default `4px`).
- Entry points: `loadPlayers`, `canPlay`, `decodeScene`, `attach`, `mount`, `staticMap`, the explorer's own mounting, `register` and `registerStill`, `src/reader/index.ts` and its worker, and `src/reader/bootstrap.ts`. Search for every reader of `data-type`.
- Invalid inputs: `data-print="neon"`, `data-print=""`, `data-print="__proto__"`, `data-print` on a figure whose data has no look, a look with no `data-print`, two different ones. Each is `E_PAYLOAD` and leaves the still as it was.
- Mutations: the loader looking only inside the container; a failed print also stopping the other figures; `attach` not comparing the two; the camera's failure becoming an unhandled rejection; the last animation of two fast moves missing its end state.
- Decisions already made: a print is a file of its own, so a page without themes downloads none of it. `scripts/bundles.mjs` gets a check that no print but `offset` and no `sizes.js` is in the first download.
- Out of scope: src/render/, src/theme/, the look rule in `src/payload/look.ts` unless a test shows it's wrong.
- Done when: `node scripts/bundles.mjs` passes with 300 bytes spare in the bootstrap, `rr t tests/look-page.test.mjs tests/browser.test.mjs tests/reader.test.mjs tests/sequence-play-phone.test.mjs tests/state-play.test.mjs` passes, and `same.mjs` finds no change.

#### Lane b brief

- Goal: flowcharts, state diagrams, their links and their legend are drawn from the look.
- Interface: `plates.look.print.draw(shape, plates.look.ground)` replaces `offset(...)` and every plain outline that stands for a part, a group or a sample. `look.corner`, `look.line` and `look.link` replace the numbers.
- Behavior: a part, a note, a group, a state, a current state and each sample in the legend is one `Shape`. The lid of a store, the fold of a note and the second outline of a framed part or an end point go in `inner`. Sheets behind a stack stay plain outlines. `by` stays what it is today: 6 for a part, 9 or 6 for a group, 4 for a sample. The author's fill sets `authored`. A current state sets `current`. A group without a face has none, and keeps no weight when `line.area` is undefined.
- Links: weights from `look.link`, `path()` gets `look.link.turn`, and a turn never takes more than half of a segment, as `inset` already ensures. Heads and other marks scale by `look.link.head`, and the gap where the line stops scales with them. No mark may be longer than 12 px at any scale, except `blocked` and `attention`, which are longer today: don't scale those two. The dot where a story's link starts scales too.
- Words on a part's color: `parts.ts` picks the ink today for a color that fills the face. When `print.behind` exists, pick the job's ink so that it reads at 4.5:1 on every color it returns. Relay's own has none, so nothing changes.
- State: `seats` moves a link's mark to the edge of the blue. Use `print.reach(slip)` for the distance. With 0 the mark stays where it is.
- Entry points: every use of `offset`, `rx=` and `stroke-width` in the owned files. `rg -n "offset\(|rx=|stroke-width" <file>` lists them.
- Invalid inputs: none of its own. The payload check refuses a bad look before drawing.
- Mutations: heads not scaling with a heavier line; an open part no heavier than a plain one; the fold of a note keeping its old weight; `seats` ignoring `reach`; the legend's samples keeping 3 px corners.
- Out of scope: `offset` in `grounds.ts` stays exported for the other lanes, though you stop using it. The orchestrator deletes it after both merge. `sequence*`, `tables*`, `gantt*`, `rows.ts`, `relation-ends.ts` are lane c's.
- Done when: `same.mjs` finds no change, and `rr t tests/look-parts.test.mjs tests/render.test.mjs tests/state-render.test.mjs tests/state-more-render.test.mjs tests/swatches.test.mjs` passes.

#### Lane c brief

- Goal: sequences, tables, plans and their legends are drawn from the look, and so are the frames CSS draws.
- Interface: as in lane b.
- Behavior: a participant, a block, a table's outline, a bar, a section, a state label and each sample is one `Shape`. A participant is `small` with `by` 5, a bar is `bar` with 4, a block and a section are `area`. A job's color, an active bar's action color and `authored` go where the contract says. The corner of a bar is `Math.min(corner.part, w / 2)`, so a short one stays round when the theme's are. A row and the ground under text use `corner.row`, and a date's paper `corner.sample`. A critical bar's line is `line.critical`. The activation bar on a lifeline is a plain outline of `line.rest`.
- Links: messages and relations take their weights, turns and heads from `look.link`, with the same rule about 12 px. The ends of ER and class relations say how many: scale them only if every one still fits the room `layout` left, and otherwise keep them. Say which in the report.
- `figure.css`: `.relay-section` reads `--relay-frame-line` (default `1px`), `--relay-frame-radius` (`7px`), `--relay-frame-inset` (`6px -6px -6px 6px`) and `--relay-frame-fill` (`var(--relay-work-ground)`). `.relay-map text` reads `--relay-font`. `cut()` in `gantt-sections.ts` writes `plates.look.font`, not a font of its own.
- Entry points: every use of `offset`, `rx=` and `stroke-width` in the owned files, the closed sections of a plan, the planned and slipped marks, and what `sequence-still.ts` draws again.
- Invalid inputs: none of its own.
- Mutations: a closed section keeping the old corners; a critical bar no heavier than a plain one in `heavy`; a message's head not scaling; a table's header keeping its radius when the outline is square.
- Out of scope: `grounds.ts`, `parts.ts`, `legend.ts`, `routes.ts` and `ends.ts` are lane b's. Until it lands, their functions have today's signatures. When you need a scaled head, ask for it by scaling the group around the mark, not by changing `ends.ts`.
- Done when: `same.mjs` finds no change, and `rr t tests/look-rows.test.mjs tests/sequence-render.test.mjs tests/sequence-blocks-render.test.mjs tests/er-render.test.mjs tests/class-render.test.mjs tests/gantt-render.test.mjs tests/gantt-page.test.mjs` passes.

#### Lane d brief

- Goal: the drawing of a chart says what each printed layer is, so a theme can print it its own way.
- Interface: one new attribute in the marked SVG, `print`, on elements inside the root. Its value is `<layer>:<kind>:<role>` with the layers and kinds of `ChartLayer`, or `link`, or `head`. `render/picture.ts` turns the first form into a `ChartLayer` and calls `print.layer`, multiplies a `link`'s stroke width by `look.link.rest / 1.5`, and scales a `head` by `look.link.head`. It never writes the attribute into a page.
- Behavior: `plate`, `dot`, `track`, `section`, an XY bar, a pie's slice and sample, a commit's mark and a tag write it on each of their layers. The role is the color of the whole shape, on its face and its outline too. A plate's kind says how full it is, for each of the three looks. A bar's face has its whole length even when its color has none, and a negative bar has the same kind as a positive one. Before `print.layer` is called, the renderer sets `rx` to `corner.sample` where the drawing has 3, and an outline of 1.25 to `line.rest`. A line inside a track of 2 px becomes `link.main`. Widths an author wrote, such as `pieStrokeWidth`, stay. The connecting lines of a mindmap, a timeline and a Git graph are `link`, and an arrowhead is `head`. Axes stay.
- Font: the root's `font-family` stays the fixed value. `render/picture.ts` writes `look.font` in its place.
- Reading: `parseMarked` accepts the attribute only with a layer, a kind and a role that exist, and an `own` number below the count. A drawing without it is valid and draws the same in every theme. The limit of 256 KiB is on what the drawing had before: measure it without the attribute, so that no chart that drew before is refused, and let the reader accept up to 384 KiB in all. `mostElements` doesn't change.
- Entry points: `picture/drawing/print.ts`, `xychart/markup.ts`, `pie/draw.ts`, `mindmap/markup.ts`, `timeline/markup.ts`, `git-graph/marks.ts` and `tracks.ts`, `drawing/key.ts`, `picture/svg.ts`, `picture/draw.ts`, `render/picture.ts`. Search for `translate(` with 3, 4, 5 and 6: each one is a color layer.
- Invalid inputs, each refused by `parseMarked`: `print=""`, `print="color:bar-up"`, `print="glow:plate:fill1"`, `print="face:plate:fill13"`, `print="face:plate:own2"` with two own colors, `print="face:plate:@fill1"`, `print` on the root, and the attribute twice.
- Mutations: the attribute reaching the page; the limit measured with the attribute; a new color layer without the attribute; a drawing without the attribute refused; a bar's kind the same in both directions.
- Test for completeness: in every type, each element with a `translate` layer or a face has the attribute, and the three layers of a shape agree on kind and role.
- Out of scope: any layout, any number in it, and every other file in `src/render/`.
- Done when: `same.mjs` finds no change, and `rr t tests/look-charts.test.mjs tests/pictures-print.test.mjs tests/pictures-source.test.mjs tests/pictures-draw-regressions.test.mjs tests/pictures-paint.test.mjs tests/pictures-git-graph.test.mjs tests/pictures-mindmap.test.mjs tests/pictures-timeline-draw.test.mjs` passes.

### Phase 3: Press, in every diagram type

Demo: a page with all eleven types in Press, light and dark, wide and phone, playing.
Depends on: phase 2

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/render/prints/halftone.ts, src/render/prints/shades.ts, src/render/link-room.ts, tests/press.test.mjs | contracts | | opus | pending | | |
| b | M | src/theme/, src/publish/, src/author/, src/render/svg.ts, src/render/figure.ts, src/reader/, apps/cli/, tests/theme-option.test.mjs | contracts | | astra | pending | | |
| c | S | src/fonts/, scripts/styles.mjs, scripts/consumer.mjs, apps/vscode/, apps/web/, tests/fonts.test.mjs | contracts | | astra | pending | | |
| d | M | tests/theme-checks.mjs, tests/theme-checks.test.mjs | contracts | | opus | pending | | |

### Phase 4: Blueprint, Transit and Blocks, and places to pick

Demo: the picker in Playground, and `"relay.theme": "blocks"` in VS Code.
Depends on: phase 3

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/render/prints/inline.ts, tests/blueprint.test.mjs | contracts, src/render/prints/halftone.ts | tests/theme-checks.test.mjs | astra | pending | | |
| b | M | src/render/prints/outline.ts, tests/transit.test.mjs | contracts, src/render/prints/halftone.ts | tests/theme-checks.test.mjs | opus | pending | | |
| c | M | src/render/prints/side.ts, tests/blocks.test.mjs | contracts, src/render/prints/halftone.ts | tests/theme-checks.test.mjs | astra | pending | | |
| d | M | apps/web/, apps/vscode/, tests/playground-theme.test.mjs, tests/vscode-theme.test.mjs | contracts | | opus | pending | | |

### Phase 5: a theme of your own, the guide and the demos

Demo: the new Themes guide on the site, where a reader picks a theme and changes it, and the docs site on the landing page, which switches between whole themes.
Depends on: phase 4

The owner asked for this part on 27 December 2026: documentation with interactive examples, and themes in the landing page's demo.

- `docs/themes.md` is a guide of its own in the site's list, after Colors. It shows what each theme is for, how to set one in each host, how to make your own, how to load a font, and what a theme can't change.
- Its demo works like the colors guide's: a drawing on the page, a control for the theme, the corners, the lines, the links and the font, a choice of diagram type, and the `theme` object to copy. A choice redraws in place and never moves a part. Without scripts it is the drawing.
- Other guides link to it where a reader would look for it: colors, publish, render, reader, command, VS Code.
- The Hosts section of the landing page has a docs site with a palette picker. It gets the themes, so the page's words, panels and font follow the diagram's.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/theme/, apps/cli/, tests/theme-own.test.mjs | contracts | | astra | pending | | |
| b | M | docs/, apps/landing/src/themes/, apps/landing/src/docs/, apps/landing/src/pages/docs/, apps/landing/e2e/themes.spec.ts, tests/docs.test.mjs, tests/guides.test.mjs | contracts, apps/landing/src/colors/start.ts | | opus | pending | | |
| c | M | apps/landing/src/sections/hosts/, apps/landing/src/colors/, apps/landing/e2e/hosts.spec.ts, apps/landing/e2e/colors.spec.ts | contracts, apps/landing/src/sections/hosts/Hosts.astro | | astra | pending | | |
| d | S | DESIGN.md, Architecture.md, Product.md, Apps.md, AGENTS.md, README.md, CHANGELOG.md, apps/landing/README.md, apps/vscode/README.md | contracts | | opus | pending | | |

## Log

- 27 December 2026. The RFC was reviewed once before this plan. The plan got its own critique, by Codex, because its contracts are new. All eight findings held. They changed the contracts: an author's fill stays whole behind words, inner outlines are part of a shape, a print says how far it reaches, chart layers say which way a bar grows and how full a plate is, CSS frames get their values from the print, shades have a name of their own, no print uses an ID, and `data-print` says what to load.
- The option was renamed in `src/` in phase 1's scaffold, because all three lanes need it. `mocks/033/drawings.json` was recorded from that build.
- `prod` was overloaded by another project on 27 December, so phase 1's gate ran on `m4-mini`. It still has to pass on `prod` before the merge.
- Phase 1's review had three findings and all held. `same.mjs` failed after an edit to a document, and it left out most of `tests/mermaid/`, every Git graph there included. It now reads every example and every spec, names a document whose text changed instead of comparing it, and fails when a file of examples draws nothing. Its baseline was recorded from phase 1's build. The third was the mocks' build script, which still said `theme`.
- Lane choices accepted in phase 1: the MCP tool refuses `theme` like any unknown field; comments and test names about Relay's light and dark say mode, and text about the site's own button keeps "theme".

## Follow-ups
