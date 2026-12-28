/** Loopback QA page. The server only serves fixed resources. Drafts stay in the browser. */
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { build } from 'esbuild'
import { prepareDocument } from '@steamfield/relay/publish'
import { examples } from './examples.mjs'

const read = (file) => readFileSync(new URL(file, import.meta.url), 'utf8')
const shop = await prepareDocument(examples.shop)
if (!shop.ok) throw new Error(JSON.stringify(shop.diagnostics))
const html = read('index.html').replace('__POSTER__', () => shop.value.roots[0].html)
const assets = new Map([
  ['/', ['text/html', html]],
  ['/examples', ['application/json', JSON.stringify(examples)]],
  ['/page.css', ['text/css', read('page.css')]],
])
for (const [name, path] of [
  ['figure', 'render'],
  ['interactive', 'player'],
]) {
  // Let QA switch palettes without reinitializing a playing diagram.
  const css = read('../../dist/' + path + '/' + name + '.css')
    .replace(/@media\s*\(prefers-color-scheme:\s*dark\)/g, '@media all')
    .replaceAll('[data-mode=auto]', ':is([data-dark] [data-mode=auto])')
    .replaceAll("[data-mode='auto']", ":is([data-dark] [data-mode='auto'])")
  assets.set('/' + name + '.css', ['text/css', css])
}
await Promise.all(
  ['demo', 'compile'].map(async (name) => {
    const bundle = await build({
      entryPoints: ['scripts/demo/' + name + '.mjs'],
      bundle: true,
      write: false,
      format: 'esm',
      target: 'es2023',
      conditions: name === 'compile' ? ['worker'] : [],
      minify: true,
    })
    assets.set('/' + name + '.js', ['application/javascript', bundle.outputFiles[0].contents])
  }),
)
export function server() {
  return createServer((req, res) => {
    const path = req.url.split('?')[0]
    const host = req.headers.host
    if (
      !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host ?? '') ||
      (req.headers.origin && req.headers.origin !== 'http://' + host)
    )
      return res.writeHead(403).end()
    if (path === '/favicon.ico') return res.writeHead(204).end()
    const asset = assets.get(path)
    if (!asset || req.method !== 'GET') return res.writeHead(404).end('Unknown preview asset')
    res
      .writeHead(200, {
        'Content-Type': asset[0] + '; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy':
          "default-src 'none'; script-src 'self'; worker-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'",
        'X-Content-Type-Options': 'nosniff',
      })
      .end(asset[1])
  })
}
if (import.meta.main) {
  const port = Number(process.env.PORT ?? 4321)
  for (const host of ['127.0.0.1', '::1'])
    server().listen(port, host, () => console.log('Relay interactive preview ready on', host, port))
}
