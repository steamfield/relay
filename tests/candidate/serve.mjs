/** Serves an unpacked artifact the way an ordinary static host would. */
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'

const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.txt': 'text/plain', '.svg': 'image/svg+xml' }

/** The policy the install guide documents for the web build. */
export const documentedPolicy =
  "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; worker-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"

/**
 * Starts a server on a free local port.
 *
 * @param options.base - address prefix, with a slash at both ends.
 * @param options.change - edits a file's text before it is sent, to damage or rename something.
 */
export async function serve({ directory, base = '/', policy = documentedPolicy, change = (name, text) => text }) {
  const root = resolve(directory)
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost')
    const name = pathname.startsWith(base) ? decodeURIComponent(pathname.slice(base.length)) || 'index.html' : ''
    const file = resolve(root, name)
    const type = file.startsWith(root + sep) && types[extname(file)]
    const text = type && (await readFile(file, 'utf8').catch(() => undefined))
    if (text === undefined || !type) return response.writeHead(404).end()
    response.writeHead(200, { 'Content-Type': `${type}; charset=utf-8`, 'Content-Security-Policy': policy })
    response.end(change(name, text))
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  return {
    url: `http://127.0.0.1:${server.address().port}${base}`,
    close: () => new Promise((done) => {
      server.close(done)
      server.closeAllConnections()
    }),
  }
}
