# Show Markdown in an app

Draw the diagrams in Markdown that arrives in the browser, such as a file a user opens.

The reader shows a whole Markdown document, with its diagrams drawn and ready to play. It draws in the browser, so it shows nothing when scripts are off. If you have the Markdown when your site builds, [publish it then](publish.md) instead.

<!-- demo: reader -->

## Add it to a page

You need a page with a `main` element, and the Markdown at an address you can fetch. Save this as `reader.js`:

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

Bundle the reader and its worker into the same folder:

```sh
npm install --save-dev esbuild
npx esbuild reader.js --bundle --splitting --format=esm --target=es2023 --outdir=public
npx esbuild worker=@steamfield/relay/reader-worker --bundle --splitting --format=esm --target=es2023 --conditions=worker --chunk-names='worker-[name]-[hash]' --outdir=public
```

Put `manual.md` in `public` beside this `index.html`:

```html
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Manual</title>
<link rel="stylesheet" href="./reader.css">
<main></main>
<script type="module" src="./reader.js"></script>
</html>
```

Then serve the folder and open `http://127.0.0.1:8080/`:

```sh
npx esbuild --servedir=public --serve=127.0.0.1:8080
```

## What it shows

The reader draws every type Relay knows, with or without a `%%@relay 1` line. Pass `plain: false` to draw only the fences that have one. A broken diagram shows its error in place, and the rest of the document still opens.

It escapes raw HTML, shows an image as its alt text and doesn't open relative links.

## Update and close it

Call `reader.update` with new Markdown whenever it changes. To change the colors or the theme, pass `colors` or `theme` with the same Markdown, and the reader keeps every open part and step. [Use your own colors](colors.md) has the format.

`destroy()` stops playback, the listeners and the worker.

You can leave out the `worker` option. Relay then draws on the main thread, and a long document can freeze the page for a moment.

## Content security policy

The example needs one more directive than the [policy for published pages](limits.md#content-security-policy), because it fetches `manual.md`. Add `connect-src 'self'`, or the origin your Markdown comes from. The worker needs `worker-src 'self'`, which that policy has.

Pie charts, XY charts, mindmaps, timelines and Git graphs load about 200 KB of compressed Mermaid code the first time a document has one. It's one of the files esbuild wrote, so it comes from your own site and the policy doesn't change.
