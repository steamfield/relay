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

/** Returns the file for a request target, or nothing when a participant may not open it. */
export function participantFile(target) {
  let name
  try {
    name = decodeURIComponent(new URL(target, 'http://localhost').pathname).slice(1) || 'index.html'
  } catch {
    return
  }
  const file = resolve(pilot, name)
  const inside = participantDirectories.some((directory) => file.startsWith(join(pilot, directory) + sep))
  if (file !== join(pilot, 'index.html') && !inside) return
  return types[extname(file)] && file
}

/** Reads a file, or returns nothing when it does not exist. */
async function readExisting(file) {
  try {
    return await readFile(file)
  } catch (error) {
    if (!['ENOENT', 'EISDIR', 'ENOTDIR'].includes(error.code)) throw error
  }
}

/** Creates the study server without starting it. A file that exists but cannot be read is logged and answered with 500. */
export function pilotServer() {
  return createServer(async (request, response) => {
    const file = participantFile(request.url)
    let content
    try {
      content = file && (await readExisting(file))
    } catch (error) {
      console.error(`Cannot serve ${file}.`, error)
      return response.writeHead(500).end('This page could not be read. Ask the moderator.')
    }
    if (!content) return response.writeHead(404).end('Not part of the study.')
    response.writeHead(200, { 'Content-Type': types[extname(file)], 'Cache-Control': 'no-store' }).end(content)
  })
}

if (import.meta.main) {
  const port = Number(process.env.PORT ?? 4330)
  pilotServer().listen(port, '127.0.0.1', () => console.log(`Study pages at http://127.0.0.1:${port}/`))
}
