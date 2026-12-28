# Draw an SVG in Node

Turn the text of one diagram into an SVG file that needs no stylesheet and no script.

[Install Relay](getting-started.md#install-it), save this as `draw.mjs` and run `node draw.mjs`:

```js run
import { writeFileSync } from 'node:fs'
import { compile, renderSvg } from '@steamfield/relay'

const diagram = await compile(`flowchart LR
  app[Checkout] --> api[Orders API]

  %%@relay 1
  %%@step submit "Checkout submits the order"
  %%@send app -> api`)
if (!diagram.ok) throw new Error(diagram.diagnostics[0].message)

const svg = renderSvg(diagram.value, { mode: 'light', step: 'submit' })
if (!svg.ok) throw new Error(svg.diagnostics[0].message)
writeFileSync('checkout.svg', svg.value)
```

It writes `checkout.svg`, which shows the diagram as it looks once the `submit` step has finished. This is the same source in a Markdown file:

```mermaid
flowchart LR
  app[Checkout] --> api[Orders API]

  %%@relay 1
  %%@step submit "Checkout submits the order"
  %%@send app -> api
```

`compile` takes what's inside a `mermaid` fence, without the backticks. It draws any type in the [author guide](author-guide.md), with or without `%%@relay 1`.

The package is ESM only, so use `import`, not `require`.

## Read an error

Relay functions don't throw. They return `{ ok: true, value }` or `{ ok: false, diagnostics }`, so check `ok` before you use the value. This source sends to `apii`, which isn't in the graph:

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

It prints:

```text
E_REFERENCE at 6:18 Unknown node apii. Use one of: app, api.
```

In a script, match on `code`, because the words can change. The [language reference](../Language.md#diagnostics-and-limits) lists the codes. `range` counts lines and columns from 1 in the source you passed. Some errors, such as invalid options, have no `range`.

To draw it in another look, pass `theme: 'press'` to `renderSvg`. [Pick a theme](themes.md) shows the five looks and how to change one.

To draw every diagram in a Markdown file, see [Publish on your site](publish.md).
