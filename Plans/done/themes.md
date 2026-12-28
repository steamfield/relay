# Plan: themes

Skill: deliver. Profile: deliver. On resume, re-read shared/lane-dag.md before anything else.
plan_graph: /Users/riley/.claude/plugins/cache/claude-essentials/ce/6.4.0/shared/scripts/plan_graph.py
Started: 27 December 2026. Timebox: none. Landing branch: deliver/themes, in /Users/riley/Projects/relay-worktrees/themes.
Gate: `rr verify && rr cli && rr landing` (about 3 min, 20 s and 6 min). Filtered tests: `rr t tests/<file>.test.mjs …` for the library, the extension and the web app, `rr page e2e/<file>.spec.ts` for the landing page, `rr run "npm run build:cli && npm --prefix apps/cli test -- <file>"` for the command. Typecheck: `npm run check`, `npm --prefix apps/cli run typecheck`, `npm --prefix apps/landing run check`.
Runner: `rr` for tests, started in the background with a limit over 50 minutes, because it queues. Never unlock a host. Builds, typechecks, `node scripts/bundles.mjs` and `node mocks/033/same.mjs` run locally.
Worktree setup: `npm ci --no-audit --no-fund --silent && npm --prefix apps/cli ci --no-audit --no-fund --silent && npm --prefix apps/landing ci --no-audit --no-fund --silent && npm run build:web --silent && node apps/cli/build.mjs`.
Lanes: written by Codex Astra (`gpt-6.3-astra`, high) and Claude Opus (`claude-opus-5-6`), about half each, through T3's `delegate_task` with a worktree. The provider that didn't write a phase's riskier half reviews it.

## Spec

Build [RFC 033](../../RFCs/033-themes.md): a site picks one of five looks for its diagrams, or changes one into its own. The people who choose are developers who publish docs. The people who read the diagrams mustn't have to learn anything new.

In scope, decided by the owner on 27 December 2026:

- `theme` picks the look. Today's `theme` (light, dark, auto) is called `mode` everywhere, in 0.2.0.
- Switchboard stays the default. The new themes are Blueprint, Press, Transit and Blocks. Press comes first.
- The five decisions of the RFC: a theme never moves anything, never changes what a drawing says, is a short list of choices, and the site picks it.
- All of the RFC's phases, end to end. That settles its open question about when.
- A guide with interactive examples, and themes in the landing page's demo.

Out of scope: everything under [Not doing](../../RFCs/033-themes.md#not-doing), Sketch, a team's own font, a font inside an exported SVG, publishing to npm, pushing.

Assumptions the owner can override:

- Themes go into 0.2.0 too, because it isn't released yet.
- A theme's extra shades, such as the side of a Block, are written much like an author's own colors: a light and a dark value on the shape, as `data-fill="shade"` with `--own` and `--own-dark`. The published palette doesn't change. `shade` is a name of its own because forced colors reset everything in a part that has `own`. It gets the same rules for dark pages, and forced colors leave it alone, as they do a job's color. Changing the `--relay-*` variables on a page doesn't recolor a shade, so the site's demos draw again when the theme or its colors change. The RFC wanted named tokens. The reason it gave, a shade that stays light on a dark page, is met.
- A chart never plays, so its shapes never travel in a page. Only a prepared diagram that a host saved can have the old form, and it draws as Switchboard.
- Blueprint's framed part with a job: the band between its two lines is filled with the job's color. Without a job the band is empty. An end point does the same.
- A page that doesn't await `loadPlayers` shows a themed story as its still, as it does today for a sequence.
- An author's `fill` is always one flat color behind the words, in every theme. A theme's dots, second line or side go beside it. So the contrast that `author.ts` and `picture-paint.ts` work out before drawing stays true, and so do their warnings. Only a job's color can be partial, and Relay picks the ink for that.
- No theme uses an SVG ID. Dots are the round caps of dashed lines, cut to the shape row by row, and a grid is one path. So the camera, the printed poster and two copies on a page can't clash.
- The owner raised the size limits on 28 December. `scripts/bundles.mjs` allows 37 KiB for the player, the explorer and the bootstrap, 13 for a sequence and 8 for a plan. They were 35, 12 and 7.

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
Scaffold: 08cd4c3a2142aadf6a994687daa05f9218c05d55
Tag: themes-phase-2
Depends on: phase 1

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/player/, src/explorer/, src/reader/, src/payload/, scripts/bundles.mjs, tests/look-page.test.mjs | contracts, src/player/playable.ts, src/render/figure.ts | | opus | merged | deliver/themes-2a | bundles pass with at least 300 bytes spare in the bootstrap |
| b | M | src/render/parts.ts, src/render/grounds.ts, src/render/outlines.ts, src/render/routes.ts, src/render/ends.ts, src/render/legend.ts, src/render/note-lines.ts, src/render/state.ts, src/render/state-now.ts, src/render/state-marks.ts, src/render/state-legend.ts, src/render/drawing.ts, src/render/look.ts, src/render/prints/sizes.ts, src/render/print-ink.ts, src/render/sequence-key.ts, tests/look-parts-regressions.test.mjs | contracts, src/render/look.ts | tests/look-parts.test.mjs, tests/look-fixtures.mjs | astra | merged | deliver/themes-2b | same.mjs finds no change |
| c | M | src/render/sequence.ts, src/render/sequence-blocks.ts, src/render/sequence-states.ts, src/render/sequence-still.ts, src/render/tables.ts, src/render/tables-legend.ts, src/render/rows.ts, src/render/relation-ends.ts, src/render/gantt.ts, src/render/gantt-bars.ts, src/render/gantt-sections.ts, src/render/gantt-legend.ts, src/render/figure.css, tests/look-rows-regressions.test.mjs | contracts, src/render/look.ts | tests/look-rows.test.mjs, tests/look-fixtures.mjs | opus | merged | deliver/themes-2c | same.mjs finds no change |
| d | M | src/picture/, src/render/picture.ts, tests/pictures-print.test.mjs | contracts, src/render/look.ts | tests/look-charts.test.mjs, tests/look-fixtures.mjs | astra | merged | deliver/themes-2d | same.mjs finds no change, and every printed layer says what it is |

Lane d is `review: lane`, because it changes the checked form of a saved drawing. `player.css` belongs to lane a and `figure.css` to lane c. `figure.ts` writes the variables they read, and only for a figure with a look, so each stylesheet keeps today's value as the fallback.

The scaffold did more than add types: `Diagram.look` is checked, `figure.ts` writes `data-print`, `--relay-font` and what `frame()` returns, `drawing.ts` writes the font, and every drawer already gets `plates.look`. `src/render/print.ts` and `src/render/look.ts` are the contracts in full, and where the block above differs they win.

Test cases:

- With no look, every drawing is the one it was. `same.mjs` says so.
- Relay's own look, spelled out, draws the same as none.
- Other corners, lines or links change only corners, weights, turns and heads. Every word, every size and every part stays where it is.
- Square corners leave no small radius anywhere. A rounded part, a pill and a circle keep theirs.
- An outline is heavier the more it says, in every weight.
- A look with a value Relay doesn't know or a field missing is `E_PAYLOAD`, with the field in the location. A field too many has the location `$.look`, as everywhere in the published data.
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

Demo: `relay sheet Examples/checkout.md --out <folder> --theme press`, and a page with all eleven types in Press, light and dark, wide and phone, playing.
Scaffold: e129661727c8cf732b3e9e39cea11b8a32cc1408
Tag: themes-phase-3
Depends on: phase 2

The scaffold brings what all four lanes need:

- `src/theme/themes.ts` with the look and the colors of Switchboard and Press, the colors as in `mocks/033/themes.mjs`. Phase 4 adds the other three.
- `HostColors` in `src/color/author.ts` gets `look?: Look | null`, and `repainted` and `paintScene` put it on the scene. `null` is Relay's own look and takes off the one a scene has. Without the field a scene keeps its look. So a theme travels wherever a team's colors travel.
- `src/theme/read.ts` with the signature `readTheme(theme: unknown, colors: Colors | undefined): Result<HostColors & { warnings: Diagnostic[] }>`, as a stub that only reads colors.
- `press` in `prints/all.ts` and in `src/player/prints.ts`, with `prints/halftone.ts` drawing outlines and flat faces until lane a fills it in.
- `fit(geometry, links): Links` in `src/render/link-room.ts`, as a stub that changes nothing. `sizes.ts` carries it and `lookOf` calls it, so a page in Relay's own look doesn't download it. `print.turn` is the radius of a turn.
- `src/player/prints.ts`, with its table of prints, loads only on a page with a theme. So another theme adds nothing to what every page loads.
- The package's exports `./fonts/bitter.css` and `./fonts/rubik.css`, which lane c fills. Until then `tests/packaging.test.mjs` misses the two files.

Test cases:

- `theme: 'press'` works in `renderSvg`, `renderFigure`, `renderSheet`, `prepareDocument`, `remarkRelay`, `renderMarkdown`, `mountReader`, a reader's `update`, and `--theme press` in `relay sheet`, `relay preview` and the MCP tool. All give the same drawing.
- `theme: 'switchboard'` gives the bytes that no theme gives.
- `theme` and `colors` together: a role in `colors` wins, a role that isn't there comes from the theme, in each mode by itself. Swatches come from `colors`.
- A scene that was prepared in one theme and is drawn with another gets the look and the colors of the second, whole.
- Each diagram type in Press, still and at each step, wide and compact, light and dark: every box, route and word where Switchboard has it.
- Stepping forward and back in a page gives the same markup as going there directly.
- In the most crowded phone drawing, there's a gap between any two links next to each other, and every arrow meets its part.
- Words have 4.5:1 against what's behind them, and outlines and links 3:1, in both modes.
- With forced colors every part has an outline, and without the font the words still fit.
- A drawing in Press is at most twice as large as Switchboard's, gzipped.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/render/prints/halftone.ts, src/render/prints/shades.ts, src/render/link-room.ts, tests/press.test.mjs | contracts, mocks/033/restyle.js | | opus | merged | deliver/themes-3a | Press draws every type, and its tests pass |
| b | M | src/theme/read.ts, src/theme/index.ts, src/publish/, src/author/, src/render/svg.ts, src/render/figure.ts, src/reader/, apps/cli/, tests/theme-option.test.mjs | contracts | | astra | merged | deliver/themes-3b | every host takes `theme` |
| c | S | src/fonts/, scripts/styles.mjs, scripts/consumer.mjs, apps/vscode/src/preview.mjs, apps/vscode/src/views.mjs, scripts/web/, scripts/demo/server.mjs, docs/limits.md, apps/landing/public/_headers, tests/fonts.test.mjs | contracts, mocks/033/fonts.mjs | | astra | merged | deliver/themes-3c | a page that imports the stylesheet shows Bitter |
| d | M | tests/theme-checks.mjs, tests/theme-checks.test.mjs | contracts | | opus | merged | deliver/themes-3d | the checks pass for Switchboard and find every planted mistake |

#### Lane a brief

- Goal: Press draws every shape Relay draws. A newspaper graphic: heavy black lines, square corners, and the job's color as dots.
- Interface: `Print` for `prints/halftone.ts`. `shades.ts` has pure functions from a color and what's behind it to a `Shade` pair, with the token `shade`, for this and the three later themes. `link-room.ts` has `fit`, from a drawing's routes and the theme's `Links` to the ones that fit.
- Behavior, with the numbers from the mock where they aren't said here:
  - A part at rest with a job: a pale flat fill of the job's color, then even dots of it, cut to the shape, then the outline: the same as in a chart and in the legend. `behind` returns the face and the job's color, and ink wins.
  - With `edge`, dots of the same size printed 6 px down and to the right, or `by`, and a clear face over them.
  - A group: small even dots in its ground's color. With an author's fill, one flat color instead, as everywhere.
  - A small shape and a sample: even dots. A bar in a plan: even dots, and the outline.
  - A current part or state: the action color in both the dots and the outline.
  - Charts: a slice, a bar, a plate and a dot have a pale flat fill of their color with even dots of the color over it. `plate-dark` has none. A track is a line of the color under the ink line, with no dots.
  - A turn has the radius 0. `reach` is `by`, because the print is where Switchboard's is.
- From the scaffold: `lookOf` already calls `fit` from `link-room.ts` with the drawing's geometry, and `print.turn` is the radius of a turn. `print-ink.ts` picks ink that reads on what `behind` returns. A drawing function never imports a print, only `prints/all.ts` and `src/player/prints.ts` do. Don't import `offset.ts`, because that moves it out of the file every page loads.
- Dots: rows of round-capped dashes with a length of 0, `stroke-dasharray="0 5.5"`, one path for each size of dot, cut to the shape by where each row starts and ends. No pattern, no clip, no ID. A row across a circle, a diamond, a hexagon or the drum of a store starts and ends inside the outline, so no dot shows outside it by more than half the outline. Work the row's ends out from the shape's own geometry; the six paths come from `outlines.ts`, and `Shape` has the box.
- Links that fit: find how close two parallel stretches of different links come, over the stretches where they run side by side. Make all four weights thinner by the same amount until the heaviest pair leaves at least 1.5 px between them, never below Switchboard's. Keep their order. Heads follow the weight, up to 12 px long. A drawing with one link keeps the theme's own.
- Entry points: every place that calls `print.draw` or `print.layer`: parts, notes, groups, regions, states, participants, blocks, tables, bars, sections, samples in five legends, and the ten kinds of chart layer.
- Invalid inputs: a shape 0 px wide, a bar shorter than one dot, a slice under one degree, a color that is the paper's own.
- Mutations: dots with an ID; a dot outside a circle; `behind` returning only the face; the darker mode's shade missing; `fit` ignoring links that touch only on a phone; the current part keeping its job's color.
- Out of scope: the other three prints, any layout, the numbers in `sizes.ts` unless one breaks a limit. Report that.
- Done when: `rr t tests/press.test.mjs` passes, `same.mjs` finds no change, the drawing is at most twice Switchboard's gzipped size in every example, and there is a sheet of every type in light and dark to look at, made with `npm run diagrams`-like code and named in the report.

#### Lane b brief

- Goal: a site picks the look with `theme`, wherever it can set `colors` now.
- Interface: `theme?: ThemeName` with `type ThemeName = 'switchboard' | 'press'` for now, exported with `Look`'s types from the package's root, `/publish`, `/render`, `/author` and `/reader`. `{ from, … }` is phase 5: until then an object is refused.
- Behavior: `readTheme` checks the name, puts the theme's colors under the site's, mode by mode and role by role, and runs `finish` once on the result, so the contrast warnings are about what's drawn. Their location stays `colors.…`. Without a theme everything is as it was. With one, a scene's earlier look and palette are replaced whole. `figure()` and the sections write the look into the page's data, and one figure of a section has the same look as the others. A reader's `update` with `theme` lasts for that update, as `colors` does, and the parts and steps stay open.
- From the scaffold and phase 2: `HostColors.look` is `null` for Switchboard, so `theme: 'switchboard'` takes a look off. The key in `src/reader/session.ts` that decides whether a drawing is reused is `[mode, palette, swatches]` and needs the look.
- Entry points: `renderSvg`, `renderFigure`, `renderSheet`, `drawView`, `prepareDocument`, `publish`, `remarkRelay` and the sentence it fails with, `renderMarkdown`, `mountReader`, `update`, the key that tells the reader whether anything changed, the reader's worker messages, `relay sheet`, `relay preview` and its page, `relay check` if it takes colors, the MCP drawing tool, the usage lines. The VS Code extension and Playground are phase 4.
- Invalid inputs, each `E_INPUT` with the location `theme` and the names in the repair: `'neon'`, `''`, `null`, `42`, `{}`, `['press']`, a getter, `'__proto__'`. `'dark'`, `'light'` and `'auto'` say that this is now `mode`. In remark, `file.fail` with the `ruleId` and the field in the message. `--theme neon` is a usage error.
- Mutations: one host ignoring `theme`; the theme's colors winning over the site's; a dark role from the site also dropping the theme's light one; the reader not redrawing when only the theme changed; the worker not getting the theme.
- Decisions already made: a document can't pick its own theme. `theme` is not read from front matter or `%%{init}%%`.
- Out of scope: how anything is drawn. Until lane a lands, Press looks like Switchboard with other corners, lines and colors.
- Done when: `rr t tests/theme-option.test.mjs tests/publish.test.mjs tests/reader.test.mjs tests/sheet.test.mjs tests/team-colors.test.mjs` and `rr cli` pass.

#### Lane c brief

- Goal: a site imports one stylesheet and gets Press's font, or later Blocks'.
- Interface: `@steamfield/relay/fonts/bitter.css` and `/fonts/rubik.css`, each with one `@font-face` named `Relay Bitter` or `Relay Rubik`, weights 400 to 700, `font-display: swap`, and a `url()` to the woff2 beside it. The files are in `mocks/033/fonts`; copy them to `src/fonts/` with the Open Font License of each and where they came from. The build copies them to `dist/fonts/`.
- Behavior: the font is under our own name, so a copy on the reader's computer is never used. Nothing loads a font by itself. The VS Code preview, Playground's server, the demo's server and the site's headers allow `font-src` from their own origin, and nothing wider. `docs/limits.md` says which `font-src` a site with a policy needs.
- The room: a test measures the widths of the 547 texts of `mocks/033/fonts.mjs` and of awkward ones, such as `JOB_ID_2024`, `WWWWWW`, `JJJJJJ` and `IIIIII`, in regular and bold. None is wider than what the layout keeps plus a part's padding.
- The archive: `scripts/consumer.mjs` checks that an installed package resolves both stylesheets, that their files are there, and that the licenses are. Report how much the archive grows.
- Invalid inputs: none. A font that doesn't load falls back to the system's.
- Mutations: the family's name without `Relay`; a missing license; `font-src *`; the bundler's `url()` pointing outside the package.
- Out of scope: Playground's picker, loading the font in the reader, the site.
- Done when: `rr t tests/fonts.test.mjs` passes, `node scripts/consumer.mjs` passes, and a page served with the policy shows Bitter in a real browser.

#### Lane d brief

- Goal: one set of checks that every theme has to pass, so phase 4 only adds a name to a list.
- Interface: `tests/theme-checks.mjs` exports `checkTheme(name)`, which registers node tests. `tests/theme-checks.test.mjs` calls it for the themes there are, and tests the checks themselves with mistakes planted in a finished SVG.
- Documents: one for each of the eleven types with the features the types have (a part that opens, is held, waits, is outside, has an author's fill and stroke; groups in groups; a composite state; a critical, a done and an active task; a closed section on a phone; a merge commit; a pie with a hole), a story for each type that plays, the most crowded phone drawing in the tests, and `Examples/`.
- Checks, each in light and dark, wide and compact:
  1. Boxes, routes and words are where Switchboard has them.
  2. Two links side by side have a gap, and the end of each arrow is on its part's outline or on the print around it.
  3. Contrast: 4.5:1 for words and 3:1 for outlines and links, against what a browser shows there. Draw the picture without its words, read the pixels under each word, and compare the ink with the darkest and the lightest of them, leaving out the ones under a line's edge.
  4. In gray, no two samples of a legend are the same, and none is a plain part's.
  5. Pairs that mean two things look like two things: plain and framed, plain and rounded, rounded and pill, a link at rest and a main one, plain and opens, opens and held, plain and critical.
  6. An author's fill covers the shape behind its words in one flat color, and the author's stroke shows.
  7. The current part and the current state differ from the same one at rest.
  8. Nothing covers a word, an arrow or another part: each is on top at its own place.
  9. With forced colors each part, group and link has a line that can be seen. In print and with the font missing, the words are inside their parts.
  10. A step reached by going back is the same markup as the one reached going forward.
  11. No ID in a drawing but Relay's own, and the size is at most twice Switchboard's, gzipped.
- Mutations: these are the planted mistakes: a moved word, a link of 9 px, gray words on dots, two samples alike, a framed part without its second line, a missing outline, a covered arrow, a new ID.
- Run time: the whole file under three minutes on `prod`, with one browser and shared pages.
- Out of scope: src/. A check that Switchboard fails today is a finding: report it, and don't loosen the check for the others.
- Done when: `rr t tests/theme-checks.test.mjs` passes for Switchboard. Press comes in when lane a has landed, and the orchestrator runs it.

### Phase 4: Blueprint, Transit and Blocks, and places to pick

Demo: the picker in Playground, and `"relay.theme": "blocks"` in VS Code.
Scaffold: 1c29a858dcd31b869360fe486fbb1710119ac99e
Tag: themes-phase-4
Depends on: phase 3

The scaffold brings what the lanes need:

- The look and the colors of the other three in `src/theme/themes.ts`, the colors as in `mocks/033/themes.mjs`: Blueprint `inline`, `square`, `fine`, `fine`, `grid`, `system`; Transit `outline`, `soft`, `heavy`, `track`, `plain`, `system`; Blocks `side`, `small`, `regular`, `heavy`, `plain`, `rubik`.
- `inline.ts`, `outline.ts` and `side.ts` as stubs that draw outlines and flat faces, in `prints/all.ts` and `src/player/prints.ts`.
- The three names in the command's `--theme`, its usage lines and the MCP tool.
- `src/render/prints/trace.ts`, out of Press's print: the corners of any shape's outlines, from its markup. Lanes a, b and c use it and don't change it.
- `grid` in `src/render/paper.ts`, as a stub that draws nothing. `sizes.ts` carries it and `drawing.ts` calls it right after the paper, so a page in Relay's own look doesn't download it.

Test cases:

- Each new theme passes `checkTheme` in every type, light and dark, wide and compact.
- A page loads the print it uses and no other.
- Every print takes a shape of each `size`, with and without `color`, `face`, `edge`, `inner`, `authored`, `current` and a dash, and each kind of chart layer.
- Playground: a theme picked there is drawn, is still there after a reload, and goes into what the person copies or downloads. A saved name that no longer exists gives Relay's own look.
- VS Code: `relay.theme` reaches the side preview, the Markdown preview, the page with all views, the exported SVG and the warnings, and a change redraws.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/render/prints/inline.ts, src/render/paper.ts, tests/blueprint.test.mjs | contracts, src/render/prints/halftone.ts | tests/theme-checks.test.mjs | astra | merged | deliver/themes-4a | Blueprint passes every check |
| b | M | src/render/prints/outline.ts, tests/transit.test.mjs | contracts, src/render/prints/halftone.ts | tests/theme-checks.test.mjs | opus | merged | deliver/themes-4b | Transit passes every check |
| c | M | src/render/prints/side.ts, tests/blocks.test.mjs | contracts, src/render/prints/halftone.ts | tests/theme-checks.test.mjs | astra | merged | deliver/themes-4c | Blocks passes every check |
| d | M | apps/web/, apps/vscode/, docs/vscode.md, tests/playground-theme.test.mjs, tests/vscode-theme.test.mjs | contracts | | opus | merged | deliver/themes-4d | a person can pick a theme in both |

#### What lanes a, b and c share

- Interface: `Print` in `src/render/print.ts`. `prints/halftone.ts` is the worked example, and `prints/shades.ts` makes a shade in both modes, under the token `shade`. Any color a print makes itself goes through it, or it stays light on a dark page.
- An author's fill is one flat color behind the words, whole. An author's stroke is the outline.
- A part someone else owns has a dashed outline and hatching, and both stay. A second outline that belongs to the shape (`inner`) stays too.
- With `current`, the line is the action color, and so is `color` on a part or a state. The print shows both.
- `patch` says what the words in a group lie on. Give it when a group's ground isn't the flat color it was given, or a patch of that color shows behind the words.
- No ID, no pattern, no clip, no filter. Nothing above or to the left by more than 3 px, or below or to the right by more than `by`.
- Never import another print. That moves code between the files a page loads.
- Entry points: everything that calls `print.draw` or `print.layer`: parts, notes, groups, regions, states, participants, blocks, tables, bars in a plan, sections, samples in the five legends, and the ten kinds of chart layer.
- Invalid inputs: a shape 0 px wide, a bar shorter than the print's own detail, a slice under one degree, a color that is the paper's own.
- Out of scope: any layout, `sizes.ts`, `link-room.ts`, `shades.ts`, the other prints. If a number there breaks a check, report it with the number that would pass, and don't change the check.
- The theme's own test file calls `checkTheme('<theme>', { … })` from `tests/theme-checks.mjs`, as `tests/press.test.mjs` does, so the themes run side by side. The only known problem it may list is `linesOnAuthorsGround`.
- Done when: `rr t tests/<theme>.test.mjs` passes, `node mocks/033/same.mjs` finds no change, a drawing is at most twice Switchboard's size gzipped, and there is a sheet of every type in light and dark, named in the report.

#### Lane a brief

- Goal: Blueprint draws every shape. A drafting sheet: thin lines that run past square corners, a second line in the job's color, and a faint grid.
- Behavior, with the numbers from `blueprint` in `mocks/033/restyle.js` where they aren't said here:
  - A part with a job: a pale face, a line of 1.5 px in the job's color 4 px inside the outline, 3 px in a small shape, then the outline. The inner line follows the shape: a circle in a circle, a hexagon in a hexagon. Its color reads 3:1 on the face.
  - A framed part (`inner.kind` is `outline`) with a job keeps its own second line in the color of the outline, and the job's line goes inside that one. So a framed part has two lines without a job and three with one. The job's line never crosses a word.
  - Without a job there is no second line. That is how a plain part and a job differ.
  - With `edge`, the face is clear and the job is only in the inner line.
  - Corners: at each corner of a square part or group the outline goes on for 3 px to the left and up, and 5 px to the right and down, 0.9 px wide. Not on a rounded shape, a small one, a sample or a chart. An outline with dashes has none.
  - A group: its ground at about half strength and a 1 px outline.
  - A chart: a flat pale fill, a line of the full color inside it where there are 14 px or more both ways, and the outline.
  - `reach` is 0. `frame` gives the folded section an inner line with `--relay-frame-inset`.
- The grid: lines 16 px apart over the whole paper, in ink at 8% in light and 9% in dark. Two `path`s are enough: a stroke as wide as the paper with dashes of 1 and 15 draws all the lines of one direction. It isn't there with forced colors or in print. Contrast is measured with it.
- Mutations: the job's line drawn on a framed part's own; the inner line of a circle as a square; corner lines above by 6 px; the grid with an ID; the grid left out of a compact drawing.

#### Lane b brief

- Goal: Transit draws every shape. A metro map: thick links with wide bends, and the outline of a part carries the job's color.
- Behavior, with the numbers from `transit` in `mocks/033/restyle.js` where they aren't said here:
  - A part with a job: a face tinted with 16% of the color in light and 35% in dark, and an outline in the job's color, dark enough for 3:1. Without a job the outline is ink. The outline's weight is the look's, plus 1 px at most.
  - With `edge`, the face is clear and only the outline has the color.
  - An author's `fill` fills the face, flat and whole. An author's `stroke` is the outline, in place of the job's color.
  - Opens, held and critical stay heavier than a part at rest, in that order, also next to a colored outline.
  - A second line of the shape, such as the lid of a store or a frame, has the color of the outline.
  - A group: its ground, flat, and an outline of 1.25 px.
  - A chart: one flat color, dark enough for 3:1 on the paper, with an outline in the same color. Two slices side by side keep a gap or a line between them.
  - Samples show the outline in its color. `reach` is 0. `print.turn` stays the look's 18, and a bend with less room gets a smaller one.
- Links: `track` is up to 5.9 px wide, so this theme is the one that needs `fit` most. A dotted link has round dots. In the most crowded phone drawing two links keep a gap.
- Mutations: the job's color missing from the outline; the author's stroke losing to the job; a part that opens as light as one at rest; words read against the full color; a link of 5.9 px in the crowded phone drawing.

#### Lane c brief

- Goal: Blocks draws every shape. Solid pieces with a side you can see below and to the right.
- Behavior, with the numbers from `blocks` in `mocks/033/restyle.js` where they aren't said here:
  - A side of 6 px, or `by` when it's smaller, 4 on a small shape. The right side is a little darker than the color and the lower one darker still, in shades from `shades.ts`.
  - A part with a job: the top is the job's color and so is the side. With `edge`, the top is clear and only the side has the color. Without a job the side is a neutral gray.
  - An author's `fill` is the top, and its shades are the side. An author's `stroke` is the rim.
  - The rim is an outline in a dark shade of the color, 3:1 on the paper. Opens, held and critical have a heavier rim. The current part has its rim and its side in the action color.
  - The side follows the shape: a circle, a hexagon, a store and a rounded part have a side with no gap at a corner, made from as few elements as it takes.
  - A group: a side in its ground's shades, and the ground on top.
  - A bar that grows up has a side on the right that is as high as the bar, and stops at the axis. A bar that grows sideways has it below. A slice, an area and a track have no side of their own if it would cover the next one: then a flat color and a rim.
  - `reach` is the side. An arrow meets the side where it comes from below or from the right. `frame` gives a folded section its side.
- Mutations: a side longer than `by`; the bar's side below the axis; the side of a dark page in the light shade; a circle with a square side; `reach` of 0.

#### Lane d brief

- Goal: a person picks a theme in Playground and in VS Code, where they can pick colors now.
- Playground: the panel that has the colors gets a list of themes above them, by name. The choice is kept in this browser the way the colors are, and goes to the same calls. A person's own colors win over the theme's, role by role, and each field shows the color that's drawn. What Playground copies or downloads has the theme in it. A shared link doesn't, as it doesn't have the colors: a link is the document, and a document can't pick a theme. The page, and the one `relay preview` opens, which is the same code and gets `theme` from the command, loads Bitter or Rubik only when a theme that needs it is picked, from its own origin.
- VS Code: `relay.theme`, one of the names, with a sentence for each about what it looks like. It is unset by default. `drawing()` in `apps/vscode/src/settings.mjs` reads it, `onDrawingChange` watches it, and every place that gets `colors` gets it. The previews and the page with all views show the font of the theme. The Markdown preview is VS Code's page with its own policy: find out if it can load a font from the extension, and if it can't, say so in `docs/vscode.md`. An exported SVG names the font and falls back to the system's.
- `docs/vscode.md` gets the setting. The guide itself is phase 5.
- Invalid inputs: a name that doesn't exist, in the setting and in storage; storage that's switched off; a theme and colors together where one color is refused.
- Design: plain controls in the style that's there. No cards, no pills, no line down one side.
- Mutations: the setting not watched; the Markdown preview without the theme; the saved theme read without a check; a color field that shows Relay's color under a theme.
- Out of scope: `src/`, the site, the command. A theme of one's own is phase 5.
- Done when: `rr t tests/playground-theme.test.mjs tests/vscode-theme.test.mjs tests/playground.test.mjs tests/vscode.test.mjs tests/vscode-preview.test.mjs tests/vscode-markdown.test.mjs` passes, and the report names a picture of Playground in each theme.

### Phase 5: a theme of your own, the guide and the demos

Demo: the new Themes guide on the site, where a reader picks a theme and changes it, and the docs site on the landing page, which switches between whole themes.
Scaffold: a7f7f6dfbe4107bffc598276971d34edc53b9f7e
Tag: themes-phase-5
Depends on: phase 4

The owner asked for this part on 27 December 2026: documentation with interactive examples, and themes in the landing page's demo.

- `docs/themes.md` is a guide of its own in the site's list, after Colors. It shows what each theme is for, how to set one in each host, how to make your own, how to load a font, and what a theme can't change.
- Its demo works like the colors guide's: a drawing on the page, a control for the theme, the corners, the lines, the links and the font, a choice of diagram type, and the `theme` object to copy. A choice redraws in place and never moves a part. Without scripts it is the drawing.
- Other guides link to it where a reader would look for it: colors, publish, render, reader, command, VS Code.
- The Hosts section of the landing page has a docs site with a palette picker. It gets the themes, so the page's words, panels and font follow the diagram's.
- Another decision: a team's own theme is an object wherever a name works. The command and the MCP tool keep to names, as they have no `colors` either.

The scaffold brings the type, so that lanes b and c can use it while lane a writes the reading:

```ts
/** A look of your own, made from one of ours. */
export interface OwnTheme {
  from: ThemeName
  corners?: Look['corners']
  line?: Look['line']
  links?: Look['links']
  font?: Look['font']
  colors?: Colors
}
export type Theme = ThemeName | OwnTheme   // every `theme` option takes it
```

It also brings the picker's shape on the site: `apps/landing/src/themes/themes.ts`, with the five themes by id, their names and one sentence each.

Test cases:

- `{ from: 'press', corners: 'small', colors: { light: { store: '#ffd6a5' } } }` draws Press with small corners and that color, in every host that takes a name.
- `{ from: 'press' }` gives the bytes of `'press'`, and `{ from: 'switchboard' }` those of no theme.
- Colors: the `colors` option wins over the theme's `colors`, and those over the colors of the theme it's made from. Role by role, in each mode by itself.
- Every combination of corners, line, links and font, on every print, passes the checks that don't need a browser, and a sample of them passes all.
- In the guide's demo each control changes the drawing in place, moves no part, and the object that's shown gives the same drawing when it's passed to Relay.
- On the landing page a theme changes the diagram and the site around it. A story goes on at the step it was at, and an opened part stays open.
- Without scripts both are the drawing.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/theme/, src/color/roles.ts, apps/vscode/, tests/theme-own.test.mjs | contracts | | astra | merged | deliver/themes-5a | a second team style has nothing of Switchboard left in it |
| b | M | docs/, apps/landing/src/themes/, apps/landing/src/docs/, apps/landing/src/pages/docs/, apps/landing/e2e/themes.spec.ts, tests/docs.test.mjs, tests/guides.test.mjs | contracts, apps/landing/src/colors/start.ts | | opus | merged | deliver/themes-5b | someone can set a theme from the guide alone |
| c | M | apps/landing/src/sections/hosts/, apps/landing/src/colors/, apps/landing/e2e/hosts.spec.ts, apps/landing/e2e/colors.spec.ts | contracts, apps/landing/src/sections/hosts/Hosts.astro | | astra | merged | deliver/themes-5c | the docs site changes with its diagram |
| d | S | DESIGN.md, Architecture.md, Product.md, Apps.md, AGENTS.md, README.md, CHANGELOG.md, apps/landing/README.md | contracts | | opus | merged | deliver/themes-5d | no document says something the themes made false |

#### Lane a brief

- Goal: a team makes its own look from one of ours, with data only.
- Interface: `OwnTheme` as above. `readTheme` in `src/theme/read.ts` reads both kinds. `relay.theme` in VS Code takes a name or the object, with a schema that completes the fields and their values, and `apps/vscode/README.md` says so.
- Behavior: `print` and `paper` come from the theme it's made from and can't be set. If someone sets one, the repair says to pick another `from`. Contrast is checked once, on what's drawn, and a warning's location is where the color was set: `colors.…` or `theme.colors.…`. An own theme that comes out the same as ours is ours, with the same bytes. The reader redraws when any field changes and doesn't when none does.
- Invalid inputs, each `E_INPUT` at its own field, such as `theme.corners`, with the values that work in the repair: no `from`; `from: 'neon'`; an unknown field; `corners: 'round'`; `font: 'Inter'`, whose repair says that a font of your own isn't possible, because Relay measures text before it draws; `print`; `paper`; a getter; an array; a class instance; `__proto__`; colors that `colors` would refuse.
- Mutations: the theme's own colors winning over `colors`; `line` ignored; a field with a wrong value taken as it is; the reader's key without the new fields; a warning at the wrong location.
- Out of scope: any drawing. If a combination breaks a check, report it with a picture.
- Done when: `rr t tests/theme-own.test.mjs tests/theme-option.test.mjs tests/vscode-theme.test.mjs` passes, and the report names a picture of a made-up company's look beside Press.

#### Lane b brief

- Goal: a guide from which someone picks a theme, sets it in their host, loads its font and makes one of their own.
- Say that a host that draws a prepared scene again with `colors` passes `theme` again too, or the theme's own colors are gone. In `docs/colors.md`, `W_COLORS` says the other mode keeps Relay's colors; with a theme it keeps the theme's.
- `docs/themes.md`, after Colors in the site's list. In this order: what a theme is in two sentences, the demo, how to set one with an example that runs, a table of where to pass it, the fonts, how to make your own, what a theme can't change and why, light and dark (`mode`). Write for someone who has never read our RFCs. Follow the voice of `docs/colors.md`, and load the skills `ai-slop-writing` and `ce:writer` before you write.
- The demo, in `apps/landing/src/themes/`, works like the one in the colors guide and reuses its parts where they fit: a drawing on the page; the five themes as a choice; then corners, lines, links and font, each a plain choice of its values with what the theme has marked; and the kind of diagram, one of flowchart, sequence, state, Gantt, pie and ER. A choice redraws in place. No part moves and the page doesn't jump. The object to copy is `theme: 'press'` until something is changed, and then `theme: { from: 'press', … }` with only what differs. A reset puts the theme back.
- It loads the compiler with the first change, not before, as the colors guide does. A font loads when a drawing uses it. The page's own button for light and dark changes the drawing's mode.
- By keyboard: each choice is a group of radio buttons with a name, and what was redrawn is said once in a status, in a few words.
- Other guides: `docs/colors.md` (it says fonts can't change), `publish.md`, `render.md`, `reader.md`, `command.md`, `vscode.md`, `getting-started.md` get one sentence or row each where a reader would look, with a link. `docs/limits.md` is there already.
- Invalid inputs: storage off; the compiler failing to load, which says so and keeps the drawing; a fast series of choices, where the last one wins.
- Design: load `ai-slop-design` first. No cards, no pills, no line down one side of a box, no uppercase labels with wide spacing. The drawing is the largest thing in the demo at every width. At 390 px nothing scrolls sideways.
- Mutations: the copied object with a field that's the theme's own; a choice that isn't drawn; an old answer replacing a newer one.
- Done when: `rr page e2e/themes.spec.ts e2e/docs.spec.ts e2e/guides.spec.ts` and `rr t tests/docs.test.mjs tests/guides.test.mjs` pass, and the report names pictures at 390 and 1280 px in light and dark.

#### Lane c brief

- Goal: the docs site on the landing page shows what a theme does: pick one, and the diagram and the site around it change together.
- What's there: a small manual in its own colors with a live diagram, and a row of four palettes that recolors only the diagram. `palettes.ts` changes CSS variables, so a story goes on playing.
- Behavior: a row of the five themes, by name, with a small sample of each drawn from the theme itself. The palettes stay under it as a second choice, and the last one, now "Relay's", is "The theme's own". Picking a theme puts that one on, and a palette after it keeps the look with other colors. The site around the diagram takes its paper, ink, lines, corners, weight of lines and font from the same theme and colors. It opens as it does now: Switchboard in Blue.
- A change of look needs another drawing, not only variables. Keep the reader's place: the open view, the step and whether it's playing. What the page loads before someone picks a theme doesn't grow by more than 2 KB compressed. Whatever draws the others loads with the first pick, or when the section's own demo gets to it.
- The section plays by itself once: its pointer picks a palette and goes back. Now it picks a theme, and ends where it starts, as today. With reduced motion nothing plays, and a pick shows at once.
- The height of the section doesn't change with a theme, because no part of a drawing moves. Nothing below it moves.
- Invalid inputs: a pick while the last is still loading, where the last wins; a drawing file that doesn't load, which leaves the diagram as it was and usable; no scripts, where there's no picker.
- Design: load `ai-slop-design` first. Keep the style of the picker that's there. At 390 px five themes fit without scrolling sideways.
- The colors guide uses `PalettePicker` too and stays as it is.
- Mutations: the step lost with a pick; the site keeping its font; the palette not drawn after a theme; the section's height changing.
- Done when: `rr page e2e/hosts.spec.ts e2e/colors.spec.ts e2e/fit.spec.ts` passes, and the report names pictures of the site in each theme, at 390 and 1280 px.

#### Lane d brief

- Goal: every document that describes how Relay looks or what it can do is true again.
- `DESIGN.md`: what's Switchboard's and what holds in every theme. It rules out background grids and gives numbers for corners and lines: those are Switchboard's. Add what a theme can't change: where things are, what a shape, a dash, a weight and amber mean. `Architecture.md`: the folders `src/theme/`, `src/render/prints/` and `src/fonts/`, what loads when, and what may import what. The limits on size are right already.
- `Product.md`, `Apps.md`, `README.md`, `apps/landing/README.md`: one mention each where colors are mentioned. `AGENTS.md`: the map, and that `checkTheme` holds every theme to the same rules. Keep it short, because every session loads it.
- `CHANGELOG.md`: 0.2.0 says that `theme` was renamed to `mode`, that `theme` now picks the look, what the five are, how to make one, the two font stylesheets, and `font-src` for a site with a policy.
- Read the code for each claim. Don't repeat the RFC, which is a record of what was planned.
- Load `ai-slop-writing` first. No marketing.
- Done when: every sentence about themes was checked against the code, the links work, and `rr t tests/docs.test.mjs tests/architecture.test.mjs` passes.

## Log

- 27 December 2026. The RFC was reviewed once before this plan. The plan got its own critique, by Codex, because its contracts are new. All eight findings held. They changed the contracts: an author's fill stays whole behind words, inner outlines are part of a shape, a print says how far it reaches, chart layers say which way a bar grows and how full a plate is, CSS frames get their values from the print, shades have a name of their own, no print uses an ID, and `data-print` says what to load.
- The option was renamed in `src/` in phase 1's scaffold, because all three lanes need it. `mocks/033/drawings.json` was recorded from that build.
- `prod` was overloaded by another project on 27 December, so phase 1's gate ran on `m4-mini`. It still has to pass on `prod` before the merge.
- Phase 1's review had three findings and all held. `same.mjs` failed after an edit to a document, and it left out most of `tests/mermaid/`, every Git graph there included. It now reads every example and every spec, names a document whose text changed instead of comparing it, and fails when a file of examples draws nothing. Its baseline was recorded from phase 1's build. The third was the mocks' build script, which still said `theme`.
- Lane 2/b got `drawing.ts`, `look.ts`, `prints/sizes.ts` and a new `print-ink.ts` while it ran. Flowcharts call `routes` and `enclosures` from `drawing.ts`, and picking an ink that reads on a print costs about 500 bytes, which a page without a theme shouldn't download.
- Phase 2's review of the player, the reader and the rows (Codex): six findings. Fixed: a message's head had another size in the key. Sent to lane 3/b: a cancelled `update()` waited for a print that never came. Fixed by phase 3's scaffold: a known print without a loader loaded in silence. Rejected: a figure whose type isn't loaded isn't checked against its data, because without its code the page can't read that data, and the still is right; an explorer mounted before `loadPlayers` has answered forgets where a story was, because the docs say to await it and a type's code does the same; an unknown field of a look is reported at `$.look`, because every published object is.
- Phase 2's review of the parts, the links and the charts (Opus): five findings, all fixed. A phone's pinned names ignored the corners and the lines of the look. The shared checks couldn't see a part or a link that moved. A choice had a `transform` that a print's copy would have doubled. A current state with an author's fill told its print the action color was the author's. A color for outlines only came to the print as a fill. `drawings.json` was recorded again: 13 drawings changed, all of them only in where the place of a choice is written.
- Lane 2/c merged by hand. `enclosures` moved to `parts.ts`, because without the sequence renderer `grounds.ts` became a file of its own in every page. Every drawing function now needs a look, so one that forgets it doesn't compile. Dashes have one rule, `dotted` in `routes.ts`: a gap of at least 5 px, and 2 px more than the line. Now the bootstrap is 35,643 bytes (197 spare) and a sequence 12,261 (27 spare).
- Lane 2/a: the lazy camera wasn't enough for the player's limit, so dragging along the story loads later too, from `src/player/controls/drag.ts`. Until it arrives, or without it, the step buttons and the keyboard work. The bootstrap is 35,649 bytes with 2/a, 2/b and 2/d merged, 191 under its limit.
- For phase 3: the key in `src/reader/session.ts` that decides whether a drawing is reused (`[mode, palette, swatches]`) needs the look.
- Follow-up, there before this work: the explorer says nested views in the wrong order, "Stock inside Shop inside Orders" (`src/explorer/navigation.ts`).
- Lane choices accepted in phase 1: the MCP tool refuses `theme` like any unknown field; comments and test names about Relay's light and dark say mode, and text about the site's own button keeps "theme".
- Lanes 3/b and 3/c landed. The list of names in the command and the MCP tool (`apps/cli/src/commands/inputs.ts`, `usage.ts`, `mcp/server.ts`) is written out, so phase 4's scaffold adds the three others there. `relay preview --theme` draws the look; its page loads the font when lane 4/d brings font loading to Playground, which it shares.
- Lane 3/a merged by hand: `check-lane` took the export `fit(` for a focused test. Added at the merge: `Print.patch`, what the words in a group lie on when its ground isn't flat; a lifeline has the weight of a group's outline, so it's lighter than a message; forced colors take the dots away. A drawing in Press is at most 1.8 times Switchboard's size in the examples.
- The owner approved the look of Press on 28 December, with one change: a part's dots are even. They had grown towards the lower right, as in the mock.
- Lane 3/d landed. At the merge its file was split in three: `theme-checks.mjs`, `theme-documents.mjs` and `theme-page.mjs`. Press passes all eleven checks. The checks found that a chart's far corner moves when a print is inside the outline, which is right, so they allow up to 6 px there.
- Phase 3's review of Press and the checks (Codex): six findings, three fixed. A very dark store had words at 1.17:1, because the fill under the dots had become pale and the ink was still chosen for the old one; the fill now stays dark enough that one ink reads on it and on the dots. The check of forced colors took a row of dots for an outline. The check of places compared only the turns of a link, so a straight one could move. Rejected: a chart's legend has colors that repeat after twelve, which Relay's own look does too, so the check covers legends that explain a meaning; a pie of 16 slices is 2.06 times as large, by a few hundred bytes; a dot's rim is up to 1 px into the hole of a donut that has no outline, which nobody can see.
- Phase 3's review of the option, the command and the fonts (Opus): four findings. Fixed: a theme turned off the warning for roles set in one mode only; the reader's previous version of a drawing lost the theme's font; an update refused during the first render left the outline on the page. For lane 5/b: `colors` without `theme` on a scene prepared in a theme replaces the theme's colors too. `HostColors` means it to, because a scene doesn't say which of its colors were the theme's, so the guide says to pass both.
- Lane 4/c landed. Short links between states lost too much of their length to arrowheads at 1.35 times, so a print can cap them (`Print.head`), and Blocks draws them at their usual size.
- Lane 4/a landed. Blueprint's ink on light paper and its paper in the dark are darker than in the mock (`#0e2a65`, `#0b2550`), because muted words and an author's line were hard to read. The rules that hide its grid in print and in forced colors are in `figure.css`, so a drawing has no style element that a page's policy could refuse.
- Lane 4/d merged by hand: `check-lane` takes any change of a `package.json` for a new dependency, and this one only declares the setting `relay.theme`. The two builds in `scripts/web/` copy the fonts beside their pages, and the hint about a mode without colors says whose are in use.
- Lane 4/b landed. Transit's gray for lines on light paper is darker than in the mock (`#636e88`), and its arrowheads are 1.4 times Relay's, so lifelines on a group and short links can be seen. A cross at the end of a link no longer gets smaller when a theme makes heads larger. Its dotted links have short round dashes, as in every theme, and not the round dots of the brief: they read as dotted, and a rule for one theme isn't worth it.
- Lane 5/d landed, written from the briefs of lanes 5/a, 5/b and 5/c. At their merges, compare `relay.theme` in `Apps.md` with 5/a, and the paragraph about the Hosts section in `apps/landing/README.md` with 5/c. `docs/publish.md` says `loadPlayers` only loads code for three types, and it also loads a theme's print: for 5/b.
- Phase 4's review of Transit and the pickers (Codex): six findings, all held. Fixed here: an author's fill was gone in a story when the part had an author's line too, and now shows as a band on both sides of it; a pie slice as pale as the paper disappeared; a store that opens was as heavy as a held part, so a colored outline gains 0.2 px and not 0.5; `relay preview --theme switchboard` lost to a theme picked earlier. Sent to lane 5/a, which owns the files: Show All Views and the Problems list warned about colors that the theme's drawing keeps.
- Phase 4's review of Blueprint and Blocks (Opus): four findings, all held. Fixed here: a figure's squares were missing between the sections of a folded plan and behind a scrolling sequence's key. They are now one CSS background behind the map (`--relay-squares`), so they also go on past a drawing narrower than its map; a standalone SVG still draws its own. The 3 px inset of a small part has a test. Fixed once lane 5/a let a test pick any mix: with fine lines the rims of the shaded sides were too thin, and with heavy lines a door looked like a plain part in gray. Blocks itself draws the same bytes.
- Lane 5/c landed. The five themes were looked at in both modes at 1280 and 390 px.
- Lane 5/a landed with its patch for `src/publish/options.ts` and the theme checks, and lane 5/b after it. Two kinds of link on an author's ground stay under the visibility limit in odd mixes (75% and 80%), listed as known in `tests/theme-mixes-*.test.mjs`.
- The final review was three reviews of the whole diff, split by area.
  - The site, the command and the fonts (Opus): six findings, five fixed. The command's PNGs and the MCP tool's pictures used the system font for Press and Blocks. A theme's own colors could cause a warning about a mode nobody set. A script of the Hosts demo that failed left its drawing pending, and a drawing the demo had asked for could replace the one the reader had started to use. One is a follow-up below.
  - The drawings, the player and the checks (Codex): seven findings, six fixed. A skipped branch inside another block had two `style` attributes on one element, so its SVG couldn't be opened. A standalone story lost its moment when a print didn't load, and its whole map on a phone after any change of theme. The lifeline in the key had another weight than the one in the drawing. The checks missed a link moved by its group's `transform` and a drawing that was hidden altogether. Rejected: arrowheads that overlap by 1 px where ten links meet one part. Relay's own look has the same heads at the same places there (9 px wide, 8 px apart), and no theme draws them smaller than Relay does.
  - The prints and an author's colors (Opus): six findings, five fixed. An author's color for words on a store, a queue or a worker was checked against the job's color and not against what the theme draws behind the words, so a readable one was replaced and an unreadable one could change without a warning. `src/color` can't use the prints, so whoever paints a scene passes `behindJobs` from `src/render/behind.ts`. In Blueprint a heavy line covered the color of its series. Blueprint and Blocks drew a series twice with forced colors. In Blocks with fine lines a part that opens looked like one at rest. The squared paper went away while the camera moved. Accepted as it is: in Relay's own look, the sample in the legend for a class that only colors lines or words no longer has a 4 px slab behind it. The slab had the color of the face, and the part it stands for has none, so the sample now matches the part. It's the one place where Relay's own look isn't drawn as before.
- The check of those fixes (Codex) found four that weren't complete and two mistakes they had made, and all but one held. Fixed: a part named after a font got that font embedded in a picture; the whole map on a phone was lost after a print that didn't load; the checks missed a drawing hidden with `visibility` or `opacity`; repeating Switchboard's own paper color worked out its palette again; a published scene drawn in another theme could keep an author's unreadable color for words. Rejected: with thin links a lifeline is 0.25 px heavier than a message of a skipped branch. That message is meant to recede.

## Follow-ups

Found by the theme checks in Relay's own look, and there before this work. Each is under 3:1 and listed as known in `tests/theme-checks.test.mjs`:

- The fold of a note on a dark page is about 2.6:1.
- The outline of a box and the lifelines on an author's `box` or `rect` color are 2.4 to 2.9:1. `groundFor` in `src/color/author.ts` keeps words and links clear of that color, and not these lines. It's the same in every theme.
- On a dark page, the outline around a part or a pie slice with a pale color of the author's is partly invisible.

And two more:

- In the lock example, the outline of a group crosses the word "Lock" at step `split`. The checks leave words on such a line out.
- The explorer says nested views in the wrong order, "Stock inside Shop inside Orders" (`src/explorer/navigation.ts`).
- In a wide window, the reader's previous version of a drawing is hidden while its source has a mistake, because the wide drawing has no `relay` container around it (`src/reader/session.ts`, `.relay-stale`).
- On the landing page, picking a theme inside an opened part starts the diagram around it again from its first step.
