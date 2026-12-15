/** A loopback-only preview with an explicit list of local resources. */
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { SourceError } from './contract.mjs'
import { examples } from './examples.mjs'
import { renderRequest } from './request.mjs'

const assets = new Map(
  [
    'app.mjs',
    'clock.mjs',
    'view.mjs',
    'controls.mjs',
    'draw.mjs',
    'links.mjs',
    'motion.mjs',
    'plates.mjs',
    'page.css',
    'ink.css',
  ].map((file) => ['/' + file, 'public/' + file]),
)
assets.set('/', 'public/index.html')
assets.set('/sample.mjs', '../../experiments/004/sample.mjs')

async function serve(req, res) {
  const { port } = req.socket.address()
  const host = req.headers.host
  const local = host === '127.0.0.1:' + port || host === 'localhost:' + port
  if (!local || (req.headers.origin && req.headers.origin !== 'http://' + host)) return res.writeHead(403).end()
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
  )
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  if (req.method === 'POST' && req.url === '/render') return res.end(JSON.stringify(await renderRequest(req)))
  if (req.method === 'GET' && req.url === '/examples') return res.end(JSON.stringify(examples))
  if (req.method === 'GET' && req.url === '/favicon.ico') return res.writeHead(204).end()
  const file = assets.get(req.url)
  if (!file || req.method !== 'GET') return res.writeHead(404).end()
  const mime = file.endsWith('.css') ? 'text/css' : file.endsWith('.html') ? 'text/html' : 'text/javascript'
  const bytes = await readFile(new URL(file, import.meta.url))
  res.writeHead(200, { 'Content-Type': mime + '; charset=utf-8' }).end(bytes)
}

/** Create an unbound HTTP server so each browser test can use its own port. */
export function preview() {
  return createServer((req, res) =>
    serve(req, res).catch((error) => {
      if (error instanceof SourceError) return res.writeHead(422).end(JSON.stringify(error.diagnostic))
      console.error('Unable to serve the preview', error)
      res
        .writeHead(500)
        .end(JSON.stringify({ message: 'Could not render the diagram.', repair: 'Check the preview server log.' }))
    }),
  )
}

if (import.meta.main) {
  const port = Number(process.env.PORT ?? 4317)
  preview().listen(port, '127.0.0.1', () => console.log('Relay is ready at http://127.0.0.1:' + port))
}
