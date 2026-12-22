import test from 'node:test'
import assert from 'node:assert/strict'
import { request } from 'node:http'
import { pilotServer } from '../scripts/pilot/server.mjs'

test('participants can open the study but never its keys, facts or scripts', { timeout: 10_000 }, async (t) => {
  const server = pilotServer()
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  t.after(() => {
    server.close()
    // A request the server never answered would otherwise keep this file running.
    server.closeAllConnections()
  })
  // `fetch` resolves dot segments before sending, so raw requests are needed here.
  const status = (path) =>
    new Promise((done, fail) =>
      request({ port: server.address().port, host: '127.0.0.1', path }, (response) => {
        response.resume()
        done(response.statusCode)
      }).on('error', fail).end(),
    )
  assert.equal(await status('/'), 200)
  for (const path of [
    '/tools/package.json',
    '/tools/node_modules/mermaid/dist/mermaid.min.js',
    '/ballots/../tools/cinegram.json',
    '/ballots/%2e%2e/tools/node_modules/mermaid/dist/mermaid.min.js',
    '/..%2fpackage.json',
    '/%',
    '//',
    '/moderator/ballots.json',
  ])
    assert.equal(await status(path), 404, path)
})

test('a page that cannot be read is reported as a server error, not as missing', async (t) => {
  const logged = t.mock.method(console, 'error', () => {})
  const server = pilotServer()
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  t.after(() => server.close())
  const response = await fetch(`http://127.0.0.1:${server.address().port}/ballots/%00.html`)
  assert.equal(response.status, 500)
  assert.equal(await response.text(), 'This page could not be read. Ask the moderator.')
  assert.match(logged.mock.calls[0].arguments[0], /Cannot serve .*ballots/)
})
