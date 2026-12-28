# Use your own colors

Pass your team's colors once and every drawing follows, in light and dark, playing or still.

To color one part in one diagram, you don't need this page. See [Colors](author-guide.md#colors) in the author guide.

## Set the colors

Pass `colors` where you publish. Set the roles you want, and Relay's own color stays on the rest.

```js run
import { prepareDocument } from '@steamfield/relay/publish'

const markdown = `\`\`\`mermaid
flowchart LR
  shop[Shop] --> orders[(Orders)]
\`\`\`
`
const colors = {
  light: { store: '#ffd6a5', action: '#c77dff' },
  dark: { store: '#7a4a1a', action: '#b79aff' },
}
const document = await prepareDocument(markdown, { plain: true, colors })
if (!document.ok) throw new Error(document.diagnostics[0].message)
for (const { code, message, repair } of document.value.diagnostics) console.log(`${code} ${message} ${repair}`)
```

This purple is too pale for text on white, so it prints:

```text
W_CONTRAST In light mode, action #c77dff on paper #ffffff has 2.7:1 contrast. Choose colors with at least 4.5:1 contrast.
```

<!-- demo: colors -->

| Role | What it colors |
| --- | --- |
| `paper` | The background |
| `ink` | Text, and the dark panels of gateways and status boards |
| `line` | Links and outlines |
| `action` | The current step and keyboard focus |
| `store` | Parts that keep data |
| `later` | Queues and workers, and dotted links to them |
| `gateway` | Parts that route traffic |
| `waiting` | Parts that wait |
| `done`, `failed` | Finished and failed work |

A color is hex, `rgb()`, `hsl()` or a CSS name. A see-through one is blended with `paper`, which has to be solid itself. An unknown role, or a value such as `var(--brand)`, is `E_INPUT`. Relay works out the shades that go with a role, such as the pale ground behind a group.

To change outlines, corners, links or the font as well, [pick a theme](themes.md). A theme has colors of its own, and the ones you pass go over them, role by role. If you draw a prepared diagram again with `colors`, pass its `theme` again too, or it loses the theme's colors.

[Playground](https://relay.steamfield.io/playground/) has a **Colors** panel where you can try them. **Copy as options** there copies the `colors` you set.

## Where to pass them

| Where | How to set it | Where warnings go |
| --- | --- | --- |
| A Markdown build | `remarkRelay({ colors })` or `prepareDocument(markdown, { colors })` | The build's messages, or `diagnostics` |
| The reader | `mountReader(element, { colors })` or `renderMarkdown(markdown, { colors })` | `report.diagnostics` |
| One drawing | `renderSvg(diagram, { colors })` or `renderFigure(diagram, { instanceId, colors })` | Nowhere, so check the colors with `prepareDocument` |
| Every view on one page | `renderSheet(roots, { colors })` | `warnings` |
| VS Code | `"relay.colors": { "light": { "store": "#ffd6a5" } }` in settings | Above the preview |

## What the warnings mean

`W_CONTRAST` means something is hard to read. Relay checks `ink`, `action`, `done` and `failed` as text on `paper`, at 4.5:1, and `line` at 3:1. Text on a colored part needs no check, because Relay makes it dark or light enough.

`W_COLORS` means you set roles for one mode and none for the other, which then keeps Relay's colors, or those of the [theme](themes.md) you use. Gateways, status boards and waiting parts look the same in both modes and take their colors from `light`, so `W_COLORS` also reports a `dark.waiting` that differs.

A warning never stops a build, and the drawing uses your colors.

## Name a color for authors

Give a name to a color your team uses often, and an author can write `pay[Payments]:::broken` in any flowchart. A `%%@legend` line says what it means:

```js run
import { prepareDocument } from '@steamfield/relay/publish'

const colors = {
  swatches: {
    broken: { light: '#f4a6a0', dark: '#8c3a35' },
  },
}
const markdown = `~~~mermaid
flowchart LR
  shop[Shop] --> pay[Payments]:::broken
  %%@relay 1
  %%@legend broken "Down right now"
~~~`
const document = await prepareDocument(markdown, { colors })
if (!document.ok) throw new Error(document.diagnostics[0].message)
```

Set up to 24 names under `colors.swatches`, each with a light and a dark color. You can't use `__proto__`, `constructor` or `prototype` as a name. A missing or invalid color gives `E_INPUT` at the field, for example `colors.swatches.broken.dark`.

Relay comes with `red` and `green`, and your team can replace either one. In a diagram, an author's own `classDef` wins over your swatch, and `style` can change one part.

## The colors of a chart

Relay uses your `gateway`, `store` and `later` colors for the first three slices, series, timeline sections or Git branches. Bars and lines take colors in the order you write them. In a mindmap, the middle topic takes the first color and the branches start with the second. Relay works out the remaining colors and adjusts them for contrast.

It does that when it writes the figure. If your page sets one of Relay's CSS variables itself, such as `--relay-ink` or `--relay-stroke`, the text or the outlines of a chart that use it change, but its fills aren't worked out again. To change those, pass `colors`.

## Match a Tailwind site

`@steamfield/relay/tailwind.css` works the other way: it gives a Tailwind 4 site Relay's own colors as utilities, such as `bg-relay-store` and `text-relay-ink`. Diagrams don't need it, and it doesn't follow your `colors`.

```css
@import "tailwindcss";
@import "@steamfield/relay/tailwind.css";

:root {
  color-scheme: light dark;
}
```

Every color has a light and a dark value, and the page's `color-scheme` picks one.
