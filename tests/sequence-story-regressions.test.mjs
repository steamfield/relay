/** Sequences inside a page: one whose messages are all skipped, and one that takes its names from its parent. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile } from 'relay-diagrams'
import { prepareDocument } from 'relay-diagrams/publish'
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

test('the captions made from messages use the names a participant takes from the diagram above', async () => {
  const markdown = `~~~mermaid
flowchart LR
  shop[Web shop] --> pay[Payment service]
%%@relay 1
%%@view site "Site"
~~~
~~~mermaid
sequenceDiagram
%%@relay 1
%%@view site.pay
  shop->>pay: Pay
  pay->>Bank: Charge
~~~
`
  const { roots } = value(await prepareDocument(markdown, { strict: true }))
  const { story, transcript } = roots[0].views[1].scene
  const captions = ['Web shop to Payment service: Pay', 'Payment service to Bank: Charge']
  assert.deepEqual(story.steps.map((step) => step.caption), captions)
  assert.deepEqual(transcript.map((step) => step.caption), captions)
})
