/** Sequences inside a page: one whose messages are all skipped, and one that takes its names from its parent. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile } from '@steamfield/relay'
import { parse } from '@steamfield/relay/source'
import { prepareDocument } from '@steamfield/relay/publish'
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

test('a mistyped command after a message is unknown, and stays where it was written', () => {
  const source = 'sequenceDiagram\n%%@relay 1\nShop->>Bank: Pay\n%%@stat Bank done'
  const [{ code, message, range }] = parse(source).diagnostics
  assert.deepEqual([code, message, source.slice(range.start, range.end)],
    ['E_UNSUPPORTED', 'Unknown Relay command.', 'stat'])
})

test('a step after a taken break says that the story has ended, and one in another branch says why too', () => {
  const { notes } = value(parse(`sequenceDiagram
%%@relay 1
%%@step pay "Pay"
Shop->>Bank: Pay
break Refused
  %%@take
  Bank-->>Shop: No
end
%%@step ship "Ship"
opt Gift
  Shop->>Shop: Wrap
end
alt Post
  Shop->>Bank: Bill
else Courier
  %%@step courier "Courier"
  Shop->>Bank: Bill more
end`))
  assert.deepEqual(notes, [
    'Step ship isn’t played, because the story ends at a break before it.',
    'Step courier isn’t played, because its branch isn’t taken.',
  ])
})
