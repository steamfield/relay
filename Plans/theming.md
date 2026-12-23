# Plan: Colors people can set

**Status:** proposed, 22 December 2026. Not started. Decisions are in [RFC 032](../RFCs/032-mermaid.md). Phase 1 follows [the foundation](mermaid-flowcharts.md#phase-1-parsers-and-link-ids).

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
| Mermaid front matter, `config.themeVariables` | One diagram |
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

Relay works out the rest from these ten: quieter text, group grounds, hatching. If a team sets light and not dark, dark keeps Relay's colors, and a warning says which roles are missing.

**Swatches** are named colors a team offers its authors. `api:::broken` then works in any diagram without a `classDef`.

**How it works.** Today an SVG has fixed colors, and dark mode is a stylesheet that looks for each light color by its value and swaps it. Two roles with the same value can't be told apart, which any custom palette will run into. So each colored shape also says which role it uses, in `data-fill` and `data-stroke`, and the stylesheet goes by role. The fixed color stays on the shape, because exported files and sites that strip styles need it. The colors in `player.css`, `controls.css`, `figure.css`, `reader.css`, `explorer.css`, `parts.ts` and the author sheet move to the same roles.

**Safe values.** A color is hex, `rgb()`, `hsl()` or a CSS name. It's parsed and written back as hex. Anything else, such as `var()` or `url()`, is refused, in the options, the source and the published data.

**Readable values.** Text needs 4.5 to 1 against what's behind it, and lines need 3 to 1. For text on a colored part, Relay picks dark or light ink, whichever passes. For the ten roles, a pair that fails is a `W_CONTRAST` warning with both colors and the ratio. Relay uses the team's colors anyway.

**Where to set it:** `publish`, the remark plugin, the reader, `renderSvg`, `renderFigure`, the sheet, and a `relay.colors` setting in VS Code. Playground gets a panel with the ten roles, Relay's palette to go back to, and "Copy as options".

**Done when** the landing page's shop runs in a second palette, light and dark, playing and still, with no Relay color left in it, and existing documents without `colors` look the same.

## Phase 2: Colors in the source

Lands with [phase 2 of flowcharts](mermaid-flowcharts.md#phase-2-shapes-links-groups-and-colors), and every type Relay draws gets it.

| Mermaid | Relay |
| --- | --- |
| `fill` | The part's offset color, in place of the one for its job. It fills the part in a still drawing and shows at the edge in a story, as job colors do |
| `stroke` | The outline, or the link's line and its ends |
| `color` | The text, if it can be read on the fill. If not, Relay picks and warns |
| `stroke-dasharray` | A dashed outline or line |
| `stroke-width` | Over 2 px is a thick line |
| `fill`, `stroke` on a group | Its ground and outline |
| `linkStyle 3`, `linkStyle default`, a class on a link ID | The link |
| `themeVariables` | `background`, `primaryColor`, `primaryTextColor`, `primaryBorderColor`, `lineColor` and `clusterBkg` set the matching role for that diagram |
| `theme: forest`, fonts, sizes, animation, `themeCSS` | `W_IGNORED`, one warning per kind per diagram |

An author writes one color, for light and dark pages alike. Relay uses it as written on both and picks the text to suit.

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

**A mock first,** for Riley: one plain diagram with two author colors among Relay's own, and one step of a story with the same colors. It's the test of whether the two systems read as one.

**Done when** the styled examples in Mermaid's flowchart, state, ER and class documentation show the author's colors, and a red part in a story still turns amber when it waits.

## Tests

- Two roles with the same color in light and different ones in dark come out right on an `auto` page.
- White text on a pale author fill is replaced and reported.
- `fill:url(https://example.com/x)` never reaches the page, from the source or from tampered published data.
- An exported SVG has a team's colors with styles off.
- A theme change during a step keeps the step.
