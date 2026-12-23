/** When every message is skipped, the conversation still has a drawing. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile } from 'relay-diagrams'
import { value } from './fixtures.mjs'

test('a sequence whose only message is in a skipped break compiles as a still', async () => {
  const scene = value(await compile(`sequenceDiagram
%%@relay 1
break Cancelled
  Shop->>Bank: Cancel
end`))
  assert.equal(scene.story, null)
  assert.deepEqual(scene.sequence.items[0].branches, [
    { key: 'item-2', text: 'Cancelled', items: [{ type: 'message', key: 'Shop>Bank' }] },
  ])
})
