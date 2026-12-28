# Pick a theme

Change how every diagram on your site looks with one setting, then adjust that look until it's yours.

A theme sets the outlines, corners, links, font and colors of your diagrams. The diagrams themselves stay the same, with every part in the same place and the same words.

<!-- demo: themes -->

## Set a theme

Pass `theme` where you publish:

```js run
import { prepareDocument } from '@steamfield/relay/publish'

const markdown = `\`\`\`mermaid
flowchart LR
  shop[Shop] --> orders[(Orders)]
\`\`\`
`
const document = await prepareDocument(markdown, { plain: true, theme: 'press' })
if (!document.ok) throw new Error(document.diagnostics[0].message)
```

| Theme | What it looks like | Font |
| --- | --- | --- |
| `switchboard` | Relay's own look, with thin outlines and flat color printed slightly beside them. You get this one if you don't set a theme | The system's |
| `press` | A graphic in a newspaper, with heavy lines, colors made of dots, and serif letters | Bitter |
| `blueprint` | An architect's drawing, with thin double outlines on squared paper | The system's |
| `transit` | A metro map, with thick links, round corners, and outlines in color | The system's |
| `blocks` | Building blocks, with a darker side | Rubik |

Press and Blocks also need [their font on your page](#load-the-font). Any other name is `E_INPUT`, and the message lists the names that work.

## Where to pass it

| Where | How to set it |
| --- | --- |
| A Markdown build | `remarkRelay({ theme: 'press' })` or `prepareDocument(markdown, { theme: 'press' })` |
| The reader | `mountReader(element, { theme: 'press' })` or `renderMarkdown(markdown, { theme: 'press' })`. To change it later, pass `theme` to `reader.update` |
| One drawing | `renderSvg(diagram, { theme: 'press' })` or `renderFigure(diagram, { instanceId, theme: 'press' })` |
| Every view on one page | `renderSheet(roots, { theme: 'press' })` |
| VS Code | `"relay.theme": "press"` in settings |
| The command | `relay sheet shop.md --out drawings --theme press`, and the same with `relay preview` |
| A coding agent | `theme` in the [MCP server's](agents.md) `draw_diagram` tool |

The command and the MCP server take only the names. Everywhere else you can also pass [a theme of your own](#make-your-own).

[Playground](https://relay.steamfield.io/playground/) has the themes in its **Colors** panel, where you can try them on your own diagrams.

## Load the font

Import the font's stylesheet in the script where you import `figure.css`. Press uses Bitter:

```js
import '@steamfield/relay/figure.css'
import '@steamfield/relay/fonts/bitter.css'
```

Blocks uses Rubik, which is `@steamfield/relay/fonts/rubik.css`. The other themes use the system's font and need no import.

Your bundler copies the font file next to your styles, and a browser downloads it only for a page that uses it. With esbuild, add `--loader:.woff2=file`. If your site sends a content security policy, it needs [`font-src 'self'`](limits.md#content-security-policy).

Without the stylesheet, the text appears in the system's font and still fits. An SVG from `renderSvg` only names the font, so it looks right only where that font is loaded or installed.

## Make your own

Start from the theme that's closest and set what you want to change:

```js run
import { prepareDocument } from '@steamfield/relay/publish'

const theme = {
  from: 'press',
  corners: 'small',
  links: 'regular',
  colors: {
    light: { store: '#ffd6a5' },
    dark: { store: '#7a4a1a' },
  },
}
const markdown = `\`\`\`mermaid
flowchart LR
  shop[Shop] --> orders[(Orders)]
\`\`\`
`
const document = await prepareDocument(markdown, { plain: true, theme })
if (!document.ok) throw new Error(document.diagnostics[0].message)
```

| Field | What it sets | Values |
| --- | --- | --- |
| `from` | The theme you start from. You have to set this one | Any name from the first table |
| `corners` | The corners of parts and groups | `square`, `small`, `soft` |
| `line` | The weight of outlines | `fine`, `regular`, `heavy` |
| `links` | The weight of links. `track` is the heaviest and turns in wide curves | `fine`, `regular`, `heavy`, `track` |
| `font` | The font. Load it if it isn't the system's | `system`, `bitter`, `rubik` |
| `colors` | Your colors for `light` and `dark` | The [roles in the colors guide](colors.md#set-the-colors) |

What you leave out comes from the theme you started from. An unknown field or value is `E_INPUT`, and the message names the field.

You can also pass `colors` next to `theme`. If both set the same role, `colors` wins over the colors in your theme, and those win over the ones the theme came with.

If you draw a prepared diagram again with `renderSvg` or `renderFigure` and pass `colors`, pass `theme` again too. With `colors` alone, the roles you don't set go back to Relay's colors.

## What a theme can't change

Parts, links and words keep their place and size in every theme, so you can switch without checking your diagrams again.

What a shape or a line means stays too. You can tell a dashed link, a waiting part and the current step apart in every theme. States always have round corners, so `corners` doesn't change them.

The way color is put on and the paper come with `from`, such as the dots of Press or the squares of Blueprint. To get another one, start from another theme.

You can't use a font of your own. Relay makes room for the text before it draws, and in a font it doesn't know, words could run out of their parts.

## Light and dark

Every theme has colors for both. `mode` picks one, and it works the same with any theme: `light`, `dark`, or `auto` to follow the page. `renderSvg` and `renderSheet` draw one mode at a time, so they take only `light` or `dark`.
