/** Serve the same immutable loopback-only resources for evaluation and moderation. */
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { stories } from './stories.mjs'

/** Materialize the complete HTTP allowlist, including generated JSON. */
export function assets() {
  const files = new Map()
  for (const file of [
    'index.html',
    'page.css',
    'present.mjs',
    'figure.mjs',
    'routes.mjs',
    'text.mjs',
    '../../../proof/poc/public/clock.mjs',
    '../../004/sample.mjs',
  ]) {
    files.set('/' + file.split('/').at(-1), readFileSync(new URL(file, import.meta.url)))
  }
  const html = files.get('/index.html')
  files.delete('/index.html')
  for (const [name, story] of stories) {
    files.set('/' + name + '.json', Buffer.from(JSON.stringify(story)))
    for (const mode of ['still', 'manual', 'playback']) files.set('/' + name + '/' + mode, html)
  }
  return files
}

/** Bind a local study or the isolated verification copy. */
export function listen(files = assets(), port = 4320) {
  return createServer((req, res) => {
    const host = '127.0.0.1:' + req.socket.localPort
    if (req.headers.host !== host || req.method !== 'GET') return res.writeHead(403).end()
    if (req.url === '/favicon.ico') return res.writeHead(204).end()
    if (!files.has(req.url)) return res.writeHead(404).end()
    const type = req.url.endsWith('.css')
      ? 'text/css'
      : req.url.endsWith('.mjs')
        ? 'text/javascript'
        : req.url.endsWith('.json')
          ? 'application/json'
          : 'text/html'
    res
      .writeHead(200, {
        'Content-Type': type + '; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy':
          "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      })
      .end(files.get(req.url))
  }).listen(port, '127.0.0.1')
}
if (import.meta.main) listen().once('listening', () => console.log('Study at http://127.0.0.1:4320/rr/still'))
