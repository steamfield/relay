/** Exercise source limits and the local-only public API without a browser. */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { preview } from '../server.mjs'
import { examples } from '../examples.mjs'
import { metrics } from '../audit/score.mjs'
import { compileDocument } from '../source/document.mjs'
import { layout } from '../geometry/layout.mjs'
let server, url
before(async () => {
  server = preview().listen(0, '127.0.0.1')
  await once(server, 'listening')
  url = 'http://127.0.0.1:' + server.address().port
})
after(() => new Promise((resolve) => server.close(resolve)))
test('bad input and cross-origin renders do not enter the worker', async () => {
  for (const [body, expected] of [
    ['{', 'Unreadable JSON request.'],
    ['null', 'Expected Markdown up to 96 KiB.'],
    ['{"source":{}}', 'Expected Markdown up to 96 KiB.'],
    ['{"source":"prose"}', 'No diagram found.'],
    [' '.repeat(262145), 'Request exceeds 256 KiB.'],
  ]) {
    const r = await fetch(url + '/render', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    })
    assert.equal(r.status, 422)
    const error = await r.json()
    assert.deepEqual([error.line, error.column, error.message], [1, 1, expected])
    assert.ok(error.repair)
  }
  const r = await fetch(url + '/render', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://example.org' },
    body: JSON.stringify({ source: examples.rr }),
  })
  assert.deepEqual([r.status, await r.text()], [403, ''])
})
test('diamond terminals land on the sloping boundary and a detached start fails the independent score', async () => {
  const view = compileDocument(examples.billing).roots[0].views[0]
  const g = await layout(view, 1088)
  assert.deepEqual(metrics(view, g).detached, [])
  const link = g.routes.find((r) => r.key === 'lookup>ready')
  link.points[0].x += 18
  assert.deepEqual(metrics(view, g).detached, ['lookup>ready'])
})
