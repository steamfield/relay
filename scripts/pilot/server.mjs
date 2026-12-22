/** Serves the participant pages of the pilot. The moderator's keys, facts and scripts are never served. */
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'

const pilot = resolve(import.meta.dirname, '../../pilot')
const types = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml; charset=utf-8',
}
const participantDirectories = ['ballots', 'recovery']

/** Returns the file for a request path, or nothing when a participant may not open it. */
export function participantFile(path) {
  let name
  try {
    name = decodeURIComponent(path).slice(1) || 'index.html'
  } catch {
    return
  }
  const file = resolve(pilot, name)
  const inside = participantDirectories.some((directory) => file.startsWith(join(pilot, directory) + sep))
  if (file !== join(pilot, 'index.html') && !inside) return
  return types[extname(file)] && file
}

/** Creates the study server without starting it. */
export function pilotServer() {
  return createServer(async (request, response) => {
    const file = participantFile(new URL(request.url, 'http://localhost').pathname)
    const content = file && (await readFile(file).catch(() => undefined))
    if (!content) return response.writeHead(404).end('Not part of the study.')
    response.writeHead(200, { 'Content-Type': types[extname(file)], 'Cache-Control': 'no-store' }).end(content)
  })
}

if (import.meta.main) {
  const port = Number(process.env.PORT ?? 4330)
  pilotServer().listen(port, '127.0.0.1', () => console.log(`Study pages at http://127.0.0.1:${port}/`))
}
