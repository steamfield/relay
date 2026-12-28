import { createServer } from 'node:http'
import { readFileSync, readdirSync } from 'node:fs'
import { extname } from 'node:path'

/** Serves one built app at both / and /relay/. */
export function webServer(dir = new URL('../../.qa/web/', import.meta.url)) {
  const assets = new Map(readdirSync(dir).map((file) => [file, readFileSync(new URL(file, dir))]))
  const types = {
    '.css': 'text/css',
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.svg': 'image/svg+xml',
    '.woff2': 'font/woff2',
  }
  return createServer((req, res) => {
    if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? ''))
      return res.writeHead(403).end()
    const path = req.url.split('?')[0]
    if (path === '/favicon.ico') return res.writeHead(204).end()
    if (path === '/relay') return res.writeHead(302, { Location: '/relay/' }).end()
    const file = path.replace(/^\/(?:relay\/)?/, '') || 'index.html'
    const type = types[extname(file)]
    if (!assets.has(file) || !type || !['GET', 'HEAD'].includes(req.method))
      return res.writeHead(404).end('Unknown preview asset')
    res.writeHead(200, {
      'Content-Type': type === 'font/woff2' ? type : type + '; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy':
        "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; worker-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
    })
    res.end(assets.get(file))
  })
}
if (import.meta.main) {
  const port = Number(process.env.PORT ?? 4322)
  for (const host of ['127.0.0.1', '::1'])
    webServer().listen(port, host, () => console.log('Relay web app ready on', host, port))
}
