/** Verify the actual loopback boundary with bad payloads and nonlocal callers. */
import { test } from 'node:test'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { preview } from '../server.mjs'

test('local submission errors include a repair, and foreign pages cannot post or read files', async (t) => {
  const server = preview().listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve) => server.close(resolve)))
  const base = 'http://127.0.0.1:' + server.address().port
  const send = (body, headers = {}) =>
    fetch(base + '/render', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body })
  for (const [body, message, repair] of [
    ['{', 'Unreadable JSON request.', 'Send valid UTF-8 JSON.'],
    [
      JSON.stringify({ width: '328' }),
      'The preview width is outside the supported range.',
      'Choose a width from 288 to 1120 px.',
    ],
    [
      JSON.stringify({ width: 328, source: [] }),
      'Expected Markdown up to 96 KiB.',
      'Paste one graph or two adjacent views.',
    ],
    ['x'.repeat(262145), 'Request exceeds 256 KiB.', 'Paste a smaller example.'],
  ]) {
    const response = await send(body)
    assert.equal(response.status, 422)
    assert.deepEqual(await response.json(), { message, repair, line: 1, column: 1 })
  }
  const external = await send('{}', { origin: 'https://example.org' })
  assert.deepEqual([external.status, await external.text()], [403, ''])
  const file = await fetch(base + '/server.mjs')
  assert.deepEqual([file.status, await file.text()], [404, ''])
})
