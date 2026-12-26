# Plan: Colors people can set

**Status:** done, merged to `main` 23 December 2026, in the lanes of [the foundation](mermaid-foundation.md). Decisions are in [RFC 032](../../RFCs/032-mermaid.md). Phase 1 follows [the foundation](mermaid-flowcharts.md#phase-1-parsers-and-link-ids).

## What someone gets

- **A team** sets its own colors once for its site, editor or app, and every diagram follows, light and dark.
- **An author** marks a part in one diagram, "this one is broken", with the Mermaid they already know, and Relay shows it and explains it.
- **Everyone else** gets Relay's colors, which look finished without any of this.

Fonts and sizes stay fixed. Relay measures text before it draws, so a new font would move everything.

## Where a color comes from

Later rows win.

| Source | Reach |
| --- | --- |
| Relay's palette | Everything |
| `colors` option, or the editor's setting | A site or app |
| `classDef default`, then a class, then `style` or `linkStyle` | Parts and links |
| A story's state: waiting, done, failed | A part or link during a step |

State wins because it's what the reader is following. A red part that starts waiting turns amber, and gets its red back after.

## Phase 1: Color roles and host colors

```js
publish(source, {
  instanceId: 'docs',
  theme: 'auto',
  colors: {
    light: { action: '#7a3cff', store: '#ffd6a5' },
    dark: { action: '#b79aff', store: '#7a4a1a' },
    swatches: { broken: { light: '#f4a6a0', dark: '#8c3a35' } },
  },
})
```

`theme` stays as it is: light, dark or auto. `colors` is new, and every field is optional.

| Role | Colors |
| --- | --- |
| `paper`, `ink`, `line` | Background, text, links and outlines |
| `action` | The current step, focus |
| `store`, `later`, `gateway` | What a part does: keeps data, background work, routes traffic |
| `waiting`, `done`, `failed` | State |

**The rest follow from these ten.** Relay's own palette keeps the values picked by hand. When someone sets a role, only that role and what follows from it change:

| Set | What follows |
| --- | --- |
| `paper` | Part faces, and the quiet fills for decisions and outside parts, by mixing in some `ink` |
| `ink` | Quieter text, headings, and the dark plates of gateways and status boards, whose text is `paper` |
| `line` | Part outlines, group outlines, hatching |
| `store`, `later`, `gateway` | The pale ground of a group, by mixing with `paper`. A line version, darkened (or lightened on a dark page) until it reads as text, for links marked "without waiting" |
| `waiting` | The value is the fill, with `ink` or `paper` on top. A darkened version is for marks and words, because amber on white is 1.8 to 1 |
| `action`, `done`, `failed` | Used as they are for lines and words |

If a team sets light and not dark, dark keeps Relay's colors, and a warning says which roles are missing.

### One definition

Today the same hex values are typed into `ink.ts`, `player.css`, `figure.css`, the landing page's Tailwind theme, Read and Playground. The token table in [DESIGN.md](../../DESIGN.md#starting-tokens) had drifted from all of them.

- **`ink.ts` stays the source.** Relay writes colors into SVGs with no stylesheet in sight, so the values have to exist in code.
- **The build writes a Tailwind 4 theme from it,** `relay-diagrams/theme.css`: an `@theme` block with `--color-relay-*` for every token, using `light-dark()` as the landing page does. `scripts/styles.mjs` already generates a stylesheet from `ink.ts`, so it does this too.
- **The landing page imports that theme** and drops its typed copies. Any Tailwind site gets utilities such as `bg-relay-store`.
- **Relay's own stylesheets** read the same values as plain variables and don't need Tailwind. Relay's HTML goes into other people's pages, where a reset or utility classes could restyle the page around it, and [RFC 030](../../RFCs/030-landing.md) keeps the packages free of the dependency.
- **A test** fails when a color in the theme, the stylesheets or DESIGN.md's table differs from `ink.ts`.

`theme.css` is a public export, so it needs a line in `tests/candidate/consumer.test.mjs`.

**Swatches** are named colors a team offers its authors. Two come with Relay, `red` and `green`, from the token table. An author's `classDef red` replaces ours. `api:::broken` then works in any diagram without a `classDef`.

**How colors reach the page.** Today an SVG has fixed colors, and dark mode is a stylesheet that looks for each light color by its value and swaps it. Two roles with the same value can't be told apart, which a custom palette will run into. The player also redraws in the browser from Relay's built-in palettes, so a team's colors would vanish on the first step. So:

- **One finished palette for each mode**, worked out when the document is prepared, and only when `colors` is set. It goes in the published data once per set of connected diagrams, checked like everything else there.
- **`drawing()` takes a palette** instead of a theme name. The still, the player, exports and the sheet all pass one.
- **Each colored shape names its role** in `data-fill` and `data-stroke`. The fixed color stays on it too, because exported files and sites that strip styles need it.
- **The stylesheet goes by role**, reading variables set on the outer section and on each figure. The camera and the breadcrumbs sit outside the figure, so they take them from the section.
- **Relay's other styles** use the same variables: `player.css`, `controls.css`, `figure.css`, `reader.css`, `explorer.css` and the fixed colors in `parts.ts`.

**Safe values.** A color is hex, `rgb()`, `rgba()`, `hsl()`, `hsla()`, `transparent` or a CSS name. It's parsed and written back as hex. See-through colors are common in Mermaid's examples, so they're blended with the page color of each mode first. Anything else, such as `var()` or `url()`, is refused, in the options, the source and the published data.

**Readable values.** Text needs 4.5 to 1 against what's behind it, and lines need 3 to 1. For text on a colored part, Relay picks dark or light ink, whichever passes. The pairs checked for a team's palette are `ink`, `action`, `done` and `failed` on `paper` as text, and `line` on `paper` as a line. A pair that fails is a `W_CONTRAST` warning with both colors and the ratio, and Relay uses the team's colors anyway. Relay's own palette has to pass with no warnings.

**Where to set it:** `publish`, the remark plugin, the reader, `renderSvg`, `renderFigure`, the sheet, and a `relay.colors` setting in VS Code. Playground gets a panel with the ten roles, Relay's palette to go back to, and "Copy as options".

**Done when** the landing page's shop runs in a second palette, light and dark, playing and still, with no Relay color left in it, its Tailwind theme comes from the generated file, and existing documents without `colors` look the same.

## Phase 2: Colors in the source

Lands with [phase 3 of flowcharts](mermaid-flowcharts.md#phase-3-shapes-groups-and-colors), and every type Relay draws gets it.

| Mermaid | Relay |
| --- | --- |
| `fill` | The part's offset color, in place of the one for its job. It fills the part in a still drawing and shows at the edge in a story, as job colors do |
| `stroke` | The outline, or the link's line and its ends |
| `color` | The text |
| `fill`, `stroke` on a group | Its ground and outline |
| `linkStyle 3`, `linkStyle default`, a class on a link ID | The link's color |
| `stroke-width`, `stroke-dasharray` | `W_IGNORED`. In Relay a dashed outline means someone else's system, a heavier one means the part opens, a thick link is the main path and a dotted one can mean "without waiting". `==>` and `-.->` still say those things |
| `theme`, `themeVariables`, `themeCSS`, fonts, sizes, animation | `W_IGNORED`, one warning per kind per diagram |

**Each color is checked where it's drawn.** An author writes one color for light and dark pages, stills and stories, and it can work in one and fail in another:

- **Text** is checked against what's behind it. `fill:#8c0000,color:#fff` is fine in a still, where the red fills the part. In a story the red is only at the edge and the text is on a plain face, so white would disappear. There Relay uses its own ink.
- **Outlines and links** need 3 to 1 against the page. `stroke:#333` is in Mermaid's own examples and is 1.4 to 1 on Relay's dark page. There Relay uses its own line color.

A swap in either mode is a `W_CONTRAST` warning that says where it happened.

**What does the red mean?** A color without an explanation makes a reader guess, and Relay's legend already explains its own. An author can add the words:

````markdown
```mermaid
flowchart LR
  shop[Shop] --> pay[Payments]:::broken --> bank[Card provider]
  classDef broken fill:#f4a6a0

  %%@relay 1
  %%@legend broken "Down right now"
```
````

The legend shows that color with those words. A part with an author's color stops counting toward the job entries, so "keeps data" doesn't point at a store that's now red. A class without `%%@legend` isn't in the legend, and `check` mentions it.

**The mock is approved**, 23 December 2026: [light](https://github.com/steamfield/relay/blob/research-archive/mocks/032/colors.html) and [dark](https://github.com/steamfield/relay/blob/research-archive/mocks/032/colors-dark.html). The author's entries get their own legend row on a plain swatch. In dark, white text on the mock's pale red is 1.7 to 1 and dark text is 9.3 to 1, so the ink swap decides whether the name can be read at all.

**Done when** the styled examples in Mermaid's flowchart, state, ER and class documentation show the author's colors, and a red part in a story still turns amber when it waits.

## Tests

- Two roles with the same color in light and different ones in dark come out right on an `auto` page.
- White text on a dark author fill stays white in the still and turns to ink in the story, with a warning.
- `fill:url(https://example.com/x)` never reaches the page, from the source or from tampered published data.
- With a custom palette on an `auto` page in dark mode, playing a step, opening a part and going back never shows one of Relay's colors.
- An exported SVG has a team's colors with styles off.
- A theme change during a step keeps the step.
