# Install Relay

Relay turns `mermaid` flowcharts in Markdown into readable figures, with optional step-by-step playback. This is a local candidate. Nothing is published to npm, a website or an extension marketplace, so install from the files you were given:

| File | Use it to |
| --- | --- |
| `relay-diagrams-0.1.0-alpha.0.tgz` | render figures in Node, publish Markdown or embed the reader |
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
npm install ./relay-diagrams-0.1.0-alpha.0.tgz
```

npm also installs the library's dependencies, so it needs a registry or a filled cache.

## Render a figure in Node

`compile` takes the text inside a `mermaid` fence. Relay functions return `{ ok: true, value }` or `{ ok: false, diagnostics }`, so check `ok` before using the value.

```js run
import { writeFileSync } from 'node:fs'
import { compile, renderSvg } from 'relay-diagrams'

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

Pass the same `colors` option to `renderSvg`, `renderFigure`, `prepareDocument`, `remarkRelay`, `renderMarkdown`, `mountReader` or `renderSheet`. For example, `colors: { light: { store: '#ffd6a5' }, dark: { store: '#7a4a1a' } }` changes the color of stores. In VS Code, set `relay.colors` to the same object.

`renderSvg` and `renderFigure` return only the markup on success. Check `prepareDocument` diagnostics or `renderSheet` warnings for colors that are hard to read.

### Read a failed compile

This source sends to `apii`, which the graph does not declare:

```js run
import { compile } from 'relay-diagrams'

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

Put `remarkRelay` before any other Mermaid plugin. By default it converts only fences containing a Relay command. Pass `plain: true` to convert ordinary flowcharts too. Other Mermaid blocks stay as they are.

```sh
npm install remark-parse@11.0.0 remark-rehype@11.1.2 rehype-stringify@10.0.1 unified@11.0.5
```

```js run
import { mkdirSync, writeFileSync } from 'node:fs'
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkRehype from 'remark-rehype'
import rehypeStringify from 'rehype-stringify'
import { remarkRelay } from 'relay-diagrams/publish'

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

## Put a diagram in a plain HTML page

Without a Markdown build, run this once and commit the page it writes. The drawing and steps are in the HTML, so they show without a script.

```js run
import { mkdirSync, writeFileSync } from 'node:fs'
import { renderMarkdown } from 'relay-diagrams/reader'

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
import 'relay-diagrams/figure.css'
import 'relay-diagrams/interactive.css'
import { mountArticle } from 'relay-diagrams/bootstrap'

const figures = mountArticle(document.querySelector('main'))
if (!figures.ok) document.querySelector('[role=status]').textContent = figures.diagnostics[0].message
```

Bundle it. esbuild writes the imported CSS to `figures.css` beside the script:

```sh
npm install --save-dev esbuild@0.25.5
npx esbuild figures.js --bundle --format=esm --target=es2023 --outdir=public
```

Pages that never enable playback need only `relay-diagrams/figure.css`. If one figure is damaged, `mountArticle` starts none of them and returns the error. The drawings and text stay readable.

### Remove playback and add it again

`destroy()` stops playback and leaves the drawing and text in place. Call it before removing `main` from a live page. Calling `mountArticle` again starts afresh. Add this to `figures.js` to do both from the browser console with `playback.remove()` and `playback.add()`:

```js
let current = figures
globalThis.playback = {
  remove: () => current.ok && current.value.destroy(),
  add: () => (current = mountArticle(document.querySelector('main'))),
}
```

## Embed the reader

Use the reader when Markdown arrives in the browser. It shows nothing when scripts are off, so build pages with fixed content as above. Save this as `reader.js` and use it on a page with a `main` element:

```js
import 'relay-diagrams/figure.css'
import 'relay-diagrams/interactive.css'
import 'relay-diagrams/reader.css'
import { mountReader } from 'relay-diagrams/reader'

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
npx esbuild worker=relay-diagrams/reader-worker --bundle --splitting --format=esm --target=es2023 --conditions=worker --chunk-names='worker-[name]-[hash]' --outdir=public
```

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

Open a Markdown file and run **Relay: Open Side Preview**. This preview draws Relay figures and playback, follows unsaved edits and reports problems in the editor. VS Code's own **Markdown: Open Preview to the Side** is unchanged: it does not play Relay stories. Use it for Mermaid diagrams Relay doesn't support, such as sequences, which the Relay preview shows as source.

**Relay: Show All Views** draws every diagram in the file on one page, with its size and anything to fix. If your site's column is narrower than 1088 pixels, set `relay.columnWidth` to its width, and Relay draws and warns for that. **Rename Symbol** (F2) on a part's ID changes it everywhere the part appears.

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
| Library | Install the previous `.tgz`, then rebuild every page and script | `npm uninstall relay-diagrams`, then remove its imports and rebuild |
| Web build or example site | Replace the whole directory with the previous one | Delete the directory |
| VS Code extension | `code --install-extension <previous.vsix> --force`, then reload | `code --uninstall-extension relay-local.relay-diagrams` |

Rebuild pages and scripts together, since a script can refuse figures from another version with `E_PAYLOAD`. Your Markdown needs no change: without Relay, the fences are ordinary Mermaid flowcharts and the `%%@` lines are comments.

## Known limits

- Relay has no project license yet, so this candidate grants no right to redistribute it. `THIRD-PARTY-NOTICES.txt` in each artifact covers its dependencies.
- GitHub rendering is unverified. GitHub does not run Relay, so expect at most the plain Mermaid graph there.
- Relay supports a subset of Mermaid flowcharts and no other diagram type.
- A diagram can have 24 nodes, 40 links, six groups, 40 steps and 32 KiB of source. A document can have 50 selected diagrams and 2 MiB of text. Going over reports `E_LIMIT`.
- The reader escapes raw HTML, shows images as their alt text and does not open relative links. With remark, your own pipeline decides.
- Screen readers, physical phones and tablets, and third-party HTML sanitizers have not been tested.
