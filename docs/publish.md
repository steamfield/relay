# Publish on your site

Draw the diagrams in your Markdown when your site builds, and let readers play them.

The drawing and its written steps are in the HTML, so a page is readable before any script runs, or without one. A small script adds playback.

If your site already uses remark, start with the next section. If you only have one page to make, skip to [a plain HTML page](#put-a-diagram-in-a-plain-html-page).

## Publish Markdown with remark

```sh
npm install @steamfield/relay unified remark-parse remark-rehype rehype-stringify
```

Save this as `build.mjs`. The one line that matters in your own build is `.use(remarkRelay)`, before any other Mermaid plugin:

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
for (const message of article.messages) console.warn(String(message))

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

`node build.mjs` writes `public/orders.html`. The page asks for `figures.css` and `figures.js`, which you make in [Add the styles and playback](#add-the-styles-and-playback).

This is the diagram on that page. It has one step, which readers can play:

```mermaid
flowchart LR
  app[Checkout] --> api[Orders API]

  %%@relay 1
  %%@step submit "Checkout submits the order"
  %%@send app -> api
```

A broken diagram makes `process` throw, so the build fails instead of publishing it. Warnings are in `article.messages`.

Give each document on a page its own `instanceId`, such as its file name. It starts with a letter and has only letters, digits, `-` and `_`. If your column is narrower than 1088 pixels, pass its `width`, from 480 up, and Relay draws for that.

If you sanitize HTML, do it before Relay adds its output. Removing its attributes or data breaks playback.

### Draw fences without a marker

By default `remarkRelay` draws only the fences that have a `%%@relay 1` line, and leaves the rest to your Mermaid plugin. Pass `plain: true` to draw ordinary Mermaid too: flowcharts, sequence, state, ER and class diagrams, Gantt charts, pie charts, XY charts, mindmaps, timelines and Git graphs.

With `plain: true`, a fence without a marker that Relay can't draw stays for your Mermaid plugin. You get an `E_UNSUPPORTED` warning when it uses something Relay doesn't draw, and `E_LIMIT` when it's over a [limit](limits.md#how-much-one-diagram-can-hold). Other diagram types, such as `journey`, stay without a warning. A syntax error fails the build. So does any error in a fence that has the marker.

Pass `plain: 'warn'` to treat every problem in ordinary Mermaid as a warning, including syntax errors. A fence with any `%%@` command still needs the marker.

## Put a diagram in a plain HTML page

Without a Markdown build, run this once and commit the page it writes:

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

It writes `public/checkout.html`. `renderMarkdown` takes a whole Markdown document, so the text around your diagrams comes along.

## Add the styles and playback

Save this as `figures.js`:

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

Then bundle it. esbuild writes `public/figures.js`, `public/figures.css` and a few more files that a page loads only when it needs them, so publish them all:

```sh
npm install --save-dev esbuild
npx esbuild figures.js --bundle --splitting --format=esm --target=es2023 --outdir=public
```

To see the pages, serve the folder. Browsers block module scripts on `file://` addresses.

```sh
npx esbuild --servedir=public --serve=127.0.0.1:8080
```

Open `http://127.0.0.1:8080/orders.html` and press **Play from start**.

Wait for `loadPlayers` before you call `mountArticle`. It loads the code for sequences, state diagrams with steps and Gantt charts when the page has one, and what any diagram in a [theme](themes.md) needs to play. If that code can't load, those figures stay still and readable, and the rest play. If the data of one figure is damaged, `mountArticle` starts none of them and returns the error.

Flowcharts, sequences and state diagrams play when they have steps. The other types never do, but a Gantt chart uses this script to lead readers to the parts a task changes and back. If nothing on your site plays or opens, you need only `@steamfield/relay/figure.css` and no script.

Rebuild pages, styles and scripts together when you update Relay, or a script can refuse a figure from another version with `E_PAYLOAD`.

### Remove playback from a live page

If your site swaps pages without a reload, call `destroy()` before you remove `main`. It stops playback and leaves the drawing and text in place. Calling `mountArticle` again starts afresh. If the figures are new, wait for `loadPlayers` again first.

Add this to `figures.js` to try both from the browser console, with `playback.remove()` and `playback.add()`:

```js
let current = figures
globalThis.playback = {
  remove: () => current.ok && current.value.destroy(),
  add: () => (current = mountArticle(article)),
}
```

## What your readers download

Relay draws all eleven types during the build. Readers get the finished drawings without downloading Mermaid or Relay's compiler.

If your site sends a content security policy, see [the one Relay works with](limits.md#content-security-policy). To use your own colors, see [Use your own colors](colors.md). To change the outlines, corners, links and font too, see [Pick a theme](themes.md).
