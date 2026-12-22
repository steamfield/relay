import test from 'node:test'
import assert from 'node:assert/strict'
import { request } from 'node:http'
import { pilotServer } from '../scripts/pilot/server.mjs'

test('participants can open the study but never its keys, facts or scripts', async (t) => {
  const server = pilotServer()
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  t.after(() => server.close())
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
    '/moderator/ballots.json',
  ])
    assert.equal(await status(path), 404, path)
})
