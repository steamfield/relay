import { build } from 'esbuild'
import { mkdir, readFile, writeFile, copyFile, rm } from 'node:fs/promises'
import { examples } from '../demo/examples.mjs'
import { renderMarkdown } from 'relay-diagrams/reader'

const outdir = '.qa/web'
await rm(outdir, { recursive: true, force: true })
await mkdir(outdir, { recursive: true })
const shared = { outdir, bundle: true, format: 'esm', minify: true, target: 'es2023', legalComments: 'eof' }
await build({ ...shared, entryPoints: ['scripts/web/embed.mjs'] })
const html = await renderMarkdown(examples.shop, { instanceId: 'embedded' })
if (!html.ok) throw Error(html.diagnostics[0].message)
await writeFile(
  outdir + '/embed.html',
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Relay · Shop</title>
<link rel="stylesheet" href="./reader.css"><style>body{max-width:920px;margin:4vw auto;padding:0 16px;color-scheme:light dark;color:CanvasText;background:Canvas}</style>
<main>${html.value.html}</main><p role="status"></p><script type="module" src="./embed.js"></script></html>`,
)
await build({ ...shared, entryPoints: { reader: 'src/reader/styles.css' } })
await build({
  ...shared,
  entryPoints: { worker: 'relay-diagrams/reader-worker' },
  splitting: true,
  conditions: ['worker'],
  chunkNames: 'worker-[name]-[hash]',
})
await build({
  ...shared,
  entryPoints: { app: 'apps/web/app.mjs' },
  splitting: true,
  loader: { '.md': 'text' },
  plugins: [
    {
      name: 'inline-examples',
      setup(b) {
        b.onLoad({ filter: /scripts\/demo\/examples\.mjs$/ }, () => ({
          contents: 'export const examples=' + JSON.stringify(examples),
        }))
      },
    },
  ],
})
const css = await readFile(outdir + '/app.css', 'utf8')
await writeFile(outdir + '/app.css', (await readFile(outdir + '/reader.css', 'utf8')) + '\n' + css)
await copyFile('apps/web/index.html', outdir + '/index.html')
console.log('Static app ready in', outdir)
