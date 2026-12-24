# Install Relay

Relay turns the Mermaid diagrams in your Markdown into readable figures, with optional step-by-step playback. It draws flowcharts, sequence, state, ER and class diagrams, Gantt charts, pie charts, XY charts, mindmaps, timelines and Git graphs. This is a local candidate. Nothing is published to npm, a website or an extension marketplace, so install from the files you were given:

| File | Use it to |
| --- | --- |
| `steamfield-relay-0.1.0.tgz` | render figures in Node, publish Markdown, embed the reader or use the `relay` command |
| `relay-web.zip` | host the reader and Playground |
| `relay-example-site.zip` | see finished pages built with the library |
| `relay-diagrams-0.1.0.vsix` | preview diagrams in VS Code |
| `AUTHOR-GUIDE.md` | learn to write a diagram |

`manifest.json` lists the SHA-256 of each file. Compare it with `shasum -a 256 <file>` before installing.

## Supported runtimes

- Node 24 or newer for the library.
- A browser with ES2023 support. Relay is tested in Chromium and WebKit. Firefox is unverified.
- VS Code desktop 1.150.0 or newer. VS Code for the Web and virtual workspaces are not supported.

## Install the library

Copy the archive into your project and commit it with the lockfile, because npm records its path. The package is ESM only.

```sh
npm install ./steamfield-relay-0.1.0.tgz
```

npm also installs the library's dependencies, so it needs a registry or a filled cache.

## Check a file from the command line

The package comes with a command. Run it in the project where you installed the library:

```sh
npx @steamfield/relay check docs/checkout.md
```

It lists every diagram in the file with its size, then what's wrong and how to fix it. It exits 1 when the file has errors or no Relay diagram, and 2 when it couldn't run. `--strict` also exits 1 on warnings, which suits a CI job. `--width 720` checks the drawings for a 720 pixel column. `--json` prints the same facts for a program.

`npx @steamfield/relay guide` prints the author guide. A coding agent should start there.

### Look at the drawings

```sh
npx @steamfield/relay sheet docs/checkout.md --out drawings --png
```

This writes `drawings/index.html`, a page with every diagram in the file, and one PNG for each. `--phone` draws them as a phone shows them, and `--theme dark` uses the dark colors. The pictures need Chrome or Edge on the computer. Set `CHROME_PATH` if yours is somewhere unusual. It's tested on macOS, and nobody has tried it on Windows yet.

### Rename a part

```sh
npx @steamfield/relay rename docs/checkout.md shop.orders purchases
```

It changes the part's ID in every place that means the same part, including connected diagrams, and says how many it changed. `--json` lists each one. If the new ID is taken, or the part's diagram or one connected to it has an error, it explains why and leaves the file alone.

### Share a link

`npx @steamfield/relay link docs/checkout.md` prints a Playground address that holds the file's diagrams, and `open` opens it in your browser. The text around the diagrams is left out, but comments inside a fence are included. Nothing is uploaded: the diagrams are in the address itself, so anyone who has the link can read them.

Playground has no public address yet. Unpack `relay-web.zip`, serve it, and set `RELAY_PLAYGROUND_URL` to where it is, such as `http://localhost:4322/relay/`.

### Set up a coding agent

```sh
npx @steamfield/relay skill install --project
```

This adds a short skill to `.claude/skills` and `.agents/skills`, where Claude Code, Codex and other agents look. The agent then knows to check what it drew and look at the pictures. Without `--project` it goes in your home folder, for every project. A skill you've edited is only replaced with `--force`.

For an app that can't run commands, such as Claude Desktop, `@steamfield/relay mcp` offers the same tools over MCP: read the guide, check a diagram, draw it and rename a part. Add it to the app's settings with the full path to your project:

```json
{
  "mcpServers": {
    "relay": {
      "command": "node",
      "args": ["/path/to/your/project/node_modules/@steamfield/relay/dist/cli/relay.js", "mcp"]
    }
  }
}
```

It runs on your computer and writes nothing to your files. The diagrams go to the app that asked for them.

## Render a figure in Node

`compile` takes the text inside a `mermaid` fence. Relay functions return `{ ok: true, value }` or `{ ok: false, diagnostics }`, so check `ok` before using the value.

```js run
import { writeFileSync } from 'node:fs'
import { compile, renderSvg } from '@steamfield/relay'

const diagram = await compile(`flowchart LR
  app[Checkout] --> api[Orders API]

  %%@relay 1
  %%@step submit "Checkout submits the order"
  %%@send app -> api`)
if (!diagram.ok) throw new Error(diagram.diagnostics[0].message)

const svg = renderSvg(diagram.value, { theme: 'light', step: 'submit' })
if (!svg.ok) throw new Error(svg.diagnostics[0].message)
writeFileSync('checkout.svg', svg.value)
```

The SVG shows how the diagram looks once that step has finished. It needs no stylesheet or script.

### Read a failed compile

This source sends to `apii`, which the graph does not declare:

```js run
import { compile } from '@steamfield/relay'

const diagram = await compile(`flowchart LR
  app[Checkout] --> api[Orders API]

  %%@relay 1
  %%@step submit "Checkout submits the order"
  %%@send app -> apii`)
for (const { code, range, message, repair } of diagram.diagnostics)
  console.log(`${code} at ${range.line}:${range.column} ${message} ${repair}`)
```

```text
E_REFERENCE at 6:18 Unknown node apii. Use one of: app, api.
```

`code` is stable, so match on it in scripts. `range` counts lines and columns from 1 in the source you passed. Some errors, such as invalid options, have no `range`.

## Publish Markdown with remark

Put `remarkRelay` before any other Mermaid plugin. By default it converts only fences with `%%@relay 1`, and leaves every other block as it is. See [ordinary Mermaid](#draw-ordinary-mermaid) to convert those too.

```sh
npm install remark-parse@11.0.0 remark-rehype@11.1.2 rehype-stringify@10.0.1 unified@11.0.5
```

```js run
import { mkdirSync, writeFileSync } from 'node:fs'
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkRehype from 'remark-rehype'
import rehypeStringify from 'rehype-stringify'
import { remarkRelay } from '@steamfield/relay/publish'

const markdown = `# Orders

\`\`\`mermaid
flowchart LR
  app[Checkout] --> api[Orders API]

  %%@relay 1
  %%@step submit "Checkout submits the order"
  %%@send app -> api
\`\`\`
`
const article = await unified()
  .use(remarkParse)
  .use(remarkRelay, { instanceId: 'orders' })
  .use(remarkRehype)
  .use(rehypeStringify)
  .process(markdown)

mkdirSync('public', { recursive: true })
writeFileSync(
  'public/orders.html',
  `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Orders</title>
<link rel="stylesheet" href="./figures.css">
<main>${article}</main>
<p role="status"></p>
<script type="module" src="./figures.js"></script>
</html>`,
)
```

A broken diagram makes `process` throw, so the build fails instead of publishing it. Give each document on a page its own `instanceId`. If you sanitize HTML, do it before Relay's output is added, because removing its attributes or data breaks playback.

### Draw ordinary Mermaid

Pass `plain: true` to `remarkRelay`, `prepareDocument` or `validateDocument`, and Relay also draws diagrams that have no Relay command in them: flowcharts, sequence, state, ER and class diagrams, Gantt charts, pie charts, XY charts, mindmaps, timelines and Git graphs. The default is `false`. The reader, `renderMarkdown`, Playground and the VS Code preview draw them unless you pass `plain: false`.

An unmarked diagram that uses something Relay doesn't draw stays in place for your Mermaid plugin, with an `E_UNSUPPORTED` warning. One over a [limit](#known-limits) stays too, with `E_LIMIT`. Other diagram types stay without a warning. A syntax error fails the build. So does a marked diagram that Relay can't draw or that is over a limit.

### The code that draws charts

Mermaid's own code draws the pie charts, XY charts, mindmaps, timelines and Git graphs. It's about 200 KB compressed, and Relay loads it when a document has the first of them. In a build that happens on your computer. A published page has only the finished drawing, so its readers never download that code. The [reader](#embed-the-reader) draws in the browser, so there it's one of the files that `--splitting` writes. It comes from your own site, and no [content security policy](#content-security-policy) has to change for it.

## Put a diagram in a plain HTML page

Without a Markdown build, run this once and commit the page it writes. The drawing and steps are in the HTML, so they show without a script.

```js run
import { mkdirSync, writeFileSync } from 'node:fs'
import { renderMarkdown } from '@steamfield/relay/reader'

const article = await renderMarkdown(
  `\`\`\`mermaid
flowchart LR
  app[Checkout] --> api[Orders API]

  %%@relay 1
  %%@step submit "Checkout submits the order"
  %%@send app -> api
\`\`\``,
  { instanceId: 'checkout' },
)
if (!article.ok) throw new Error(article.diagnostics[0].message)
if (!article.value.report.valid) throw new Error(article.value.report.diagnostics[0].message)

mkdirSync('public', { recursive: true })
writeFileSync(
  'public/checkout.html',
  `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Checkout</title>
<link rel="stylesheet" href="./figures.css">
<main>${article.value.html}</main>
<p role="status"></p>
<script type="module" src="./figures.js"></script>
</html>`,
)
```

## Load CSS and enable playback

Both pages above work without a script. To add playback and navigation between views, save this as `figures.js`:

```js
import '@steamfield/relay/figure.css'
import '@steamfield/relay/interactive.css'
import { loadPlayers, mountArticle } from '@steamfield/relay/bootstrap'

const article = document.querySelector('main')
const loaded = await loadPlayers(article)
const figures = mountArticle(article)
for (const result of [loaded, figures])
  if (!result.ok) document.querySelector('[role=status]').textContent = result.diagnostics[0].message
```

Wait for `loadPlayers` before you call `mountArticle`, or `mount` and `mountExplorer` if you start figures yourself. It loads the code for sequences, state stories or Gantt charts when the page has one. Flowcharts need nothing more. ER and class diagrams never play, and neither do pie charts, XY charts, mindmaps, timelines and Git graphs. A Gantt chart never plays either, but its tasks need this code to tag the parts they change and to bring the reader back. If that code can't load, those figures stay still and readable, and the rest play. The [reader](#embed-the-reader) doesn't need this call.

Bundle it. esbuild writes the imported CSS to `figures.css` beside the script. `--splitting` puts the code for sequences, state stories and Gantt charts in files of their own, so publish every file it writes:

```sh
npm install --save-dev esbuild@0.25.5
npx esbuild figures.js --bundle --splitting --format=esm --target=es2023 --outdir=public
```

Pages that never enable playback need only `@steamfield/relay/figure.css`. If one figure is damaged, `mountArticle` starts none of them and returns the error. The drawings and text stay readable.

### Remove playback and add it again

`destroy()` stops playback and leaves the drawing and text in place. Call it before removing `main` from a live page. Calling `mountArticle` again starts afresh. If you replaced the figures, wait for `loadPlayers` again first. Add this to `figures.js` to do both from the browser console with `playback.remove()` and `playback.add()`:

```js
let current = figures
globalThis.playback = {
  remove: () => current.ok && current.value.destroy(),
  add: () => (current = mountArticle(article)),
}
```

## Use your own colors

Pass `colors` once and every drawing follows, in light and in dark, playing or still. Each color belongs to a role. Set the ones you want, and Relay's own color stays on the rest.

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

Relay works out the shades that go with a role, such as the pale ground behind a group. A color is hex, `rgb()`, `hsl()` or a CSS name. A see-through one is blended with `paper`, which has to be solid itself. An unknown role, or a value such as `var(--brand)`, is `E_INPUT`. VS Code draws in Relay's colors then, and says what to fix.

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

Relay checks `ink`, `action`, `done` and `failed` as text on `paper`, at 4.5:1, and `line` at 3:1. Text on a colored part is made dark or light enough to read. `W_COLORS` means you set roles for one mode and none for the other, which then keeps Relay's colors. Gateways, status boards and waiting parts look the same in both modes and take their colors from `light`, so `W_COLORS` also reports a `dark.waiting` that differs. A warning never stops a build, and the drawing uses your colors.

| Where | How to set it | Where warnings go |
| --- | --- | --- |
| A Markdown build | `remarkRelay({ colors })` or `prepareDocument(markdown, { colors })` | The build's messages, or `diagnostics` |
| The reader | `mountReader(element, { colors })` or `renderMarkdown(markdown, { colors })` | `report.diagnostics` |
| One drawing | `renderSvg(diagram, { colors })` or `renderFigure(diagram, { instanceId, colors })` | Nowhere, so check the colors with `prepareDocument` |
| Every view on one page | `renderSheet(roots, { colors })` | `warnings` |
| VS Code | `"relay.colors": { "light": { "store": "#ffd6a5" } }` in settings | Above the preview |

### The colors of a chart

The first three fills in a pie chart, an XY chart, a mindmap or a timeline come from your `gateway`, `store` and `later`. The first three lines in an XY chart or a Git graph come from `line`, `action` and `later`. Relay works out the rest and makes each one readable.

It does that when it writes the figure. If your page sets one of Relay's CSS variables itself, such as `--relay-ink` or `--relay-stroke`, the text or the outlines of a chart that use it change, but its fills aren't worked out again. To change those, pass `colors`.

### Named colors for authors

Give your team a name for a color they use often. With this setting, an author can write `pay[Payments]:::broken` in any flowchart and add `%%@legend broken "Down right now"` after `%%@relay 1`.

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

Set up to 24 names under `colors.swatches`. Give each one both a light and a dark color. Use plain values and avoid the reserved names `__proto__`, `constructor` and `prototype`. A missing or invalid color gives `E_INPUT` at the field, for example `colors.swatches.broken.dark`.

Relay includes `red` and `green`. Your team can replace either one. An author's `classDef` takes precedence in that diagram, and `style` can change one part. Fonts and sizes stay fixed because Relay measures text before drawing.

### Match a Tailwind site

`@steamfield/relay/theme.css` gives a Tailwind 4 site Relay's own colors as utilities, such as `bg-relay-store` and `text-relay-ink`. Diagrams don't need it, and it doesn't follow your `colors`.

```css
@import "tailwindcss";
@import "@steamfield/relay/theme.css";

:root {
  color-scheme: light dark;
}
```

Every color has a light and a dark value, and the page's `color-scheme` picks one.

## Embed the reader

Use the reader when Markdown arrives in the browser. It shows nothing when scripts are off, so build pages with fixed content as above. Save this as `reader.js` and use it on a page with a `main` element:

```js
import '@steamfield/relay/figure.css'
import '@steamfield/relay/interactive.css'
import '@steamfield/relay/reader.css'
import { mountReader } from '@steamfield/relay/reader'

const session = mountReader(document.querySelector('main'), {
  instanceId: 'manual',
  worker: () => new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }),
})
if (!session.ok) throw new Error(session.diagnostics[0].message)

const reader = session.value
const markdown = await (await fetch('./manual.md')).text()
const loaded = await reader.update(markdown, { documentId: 'manual' })
if (!loaded.ok) console.error(loaded.diagnostics)
else if (!loaded.value.report.valid) console.warn(loaded.value.report.diagnostics)

// Call this when the page no longer needs the reader.
export const close = () => reader.destroy()
```

Bundle the reader and its worker into the same directory:

```sh
npx esbuild reader.js --bundle --splitting --format=esm --target=es2023 --outdir=public
npx esbuild worker=@steamfield/relay/reader-worker --bundle --splitting --format=esm --target=es2023 --conditions=worker --chunk-names='worker-[name]-[hash]' --outdir=public
```

To change colors or the theme later, pass `colors` or `theme` to `reader.update` with the same Markdown. The reader keeps every open part and step.

Omit the `worker` option to render on the main thread, which can pause the page on long documents. A broken diagram shows its error in place and the rest of the document still opens. `destroy()` stops playback, listeners and the worker.

## Host the web build

Unzip `relay-web.zip` into any directory of a static host. Its addresses are relative, so a nested path works. Open it over HTTP, since browsers block module scripts from `file://`:

```sh
unzip relay-web.zip -d relay
python3 -m http.server 8080 --bind 127.0.0.1 --directory relay
```

Open `http://127.0.0.1:8080/`. Drafts live only in the tab, so download a copy before closing it. `embed.html` is a precompiled example. `relay-example-site.zip` is hosted the same way.

## Install the VS Code extension

Run **Extensions: Install from VSIX...** and choose `relay-diagrams-0.1.0.vsix`, or use the command line:

```sh
code --install-extension relay-diagrams-0.1.0.vsix
code --uninstall-extension relay-local.relay-diagrams
```

The second command removes it. The extension is unsigned.

Open a Markdown file and run **Relay: Open Side Preview**. This preview draws Relay figures and playback, follows unsaved edits and reports problems in the editor. VS Code's own **Markdown: Open Preview to the Side** is unchanged: it does not play Relay stories. Use it for Mermaid diagrams Relay doesn't draw, such as `journey`, which the Relay preview shows as source.

**Relay: Show All Views** draws every diagram in the file on one page, with its size and anything to fix. If your site's column is narrower than 1088 pixels, set `relay.columnWidth` to its width, and Relay draws and warns for that. **Rename Symbol** (F2) on the ID of a part or a task changes it everywhere it appears.

Set `relay.colors` to draw in [your own colors](#use-your-own-colors).

**Relay: Insert Relay Diagram** adds a working example. **Relay: Export Diagram as SVG** saves the diagram under the cursor.

## Content security policy

The web build works with this policy:

```text
default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; worker-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'
```

Send it as an HTTP header, because browsers ignore `frame-ancestors` in a `meta` tag. Relay needs no `'unsafe-eval'` and no other origin.

- `worker-src 'self'` is needed only for a reader with a worker.
- `'unsafe-inline'` for styles covers the inline styles in `embed.html` and in SVGs from `renderSvg` pasted into HTML. Published figures with linked CSS work without it.
- The reader example above also needs `connect-src 'self'`, because it fetches `manual.md`.

## Without JavaScript

Published figures keep their drawing, connections and written steps when scripts are off or fail. Nested views appear one after another. Playback and view navigation need JavaScript. The reader and Playground do too, because they compile in the browser.

## Roll back

Keep the previous candidate's files until the new one has been checked.

| Artifact | Go back | Remove |
| --- | --- | --- |
| Library | Install the previous `.tgz`, then rebuild every page and script | `npm uninstall @steamfield/relay`, then remove its imports and rebuild |
| Web build or example site | Replace the whole directory with the previous one | Delete the directory |
| VS Code extension | `code --install-extension <previous.vsix> --force`, then reload | `code --uninstall-extension relay-local.relay-diagrams` |

Rebuild pages, stylesheets and scripts together, since a script can refuse figures from another version with `E_PAYLOAD`. Your Markdown needs no change: without Relay, the fences are ordinary Mermaid diagrams and the `%%@` lines are comments.

## Known limits

- Relay has no project license yet, so this candidate grants no right to redistribute it. `THIRD-PARTY-NOTICES.txt` in each artifact covers its dependencies.
- GitHub rendering is unverified. GitHub does not run Relay, so expect at most the plain Mermaid graph there.
- Relay draws Mermaid 13 flowcharts, sequence, state, ER and class diagrams, Gantt charts, pie charts, XY charts, mindmaps, timelines and Git graphs. It ignores scripts and callbacks. A part, state, class or task can link to a web page, an email address or a path on the site.
- Flowcharts, sequences and state diagrams can play steps. The other types can't.
- A flowchart without a story can have 60 parts, 100 links and 16 groups. With one it can have 24 parts, 40 links, 6 groups and 40 steps. A sequence can have 12 participants, 60 messages and 60 steps.
- A state diagram without a story can have 30 states, 60 links and 16 groups. With one it can have 24 states, 40 links, 6 groups and 40 steps. An ER diagram can have 30 tables, 60 links and 16 groups, and a class diagram 30 classes, 60 links and 16 namespaces. A table or a class can have 40 rows.
- A Gantt chart can have 60 tasks, 12 sections, 8 markers and 100 links from `after`, and cover 100 years. A task can change up to six parts, all in one system in the same document.
- A pie chart can have 24 slices. An XY chart can have 8 series of 60 values and 60 names on an axis. A mindmap can have 60 topics, a timeline 20 sections, 40 periods and 120 events, and a Git graph 100 commits and 12 branches.
- A diagram can have 32 KiB of source. A document can have 50 selected diagrams and 2 MiB of text. Going over any limit reports `E_LIMIT`.
- Relay draws from its own copy of Mermaid 13's parsers. Another Mermaid viewer needs Mermaid 13 for a diagram written inside a part with `mermaid id { … }`, and Mermaid 12 for a few shape names. `AUTHOR-GUIDE.md` lists them.
- The reader escapes raw HTML, shows images as their alt text and does not open relative links. With remark, your own pipeline decides.
- Screen readers, physical phones and tablets, and third-party HTML sanitizers have not been tested.
