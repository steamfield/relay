/** Check the marks a reader sees when layout supplies the drawing instead of a hand-placed fixture. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile } from '@steamfield/relay'
import { layout } from '@steamfield/relay/layout'
import { renderSvg } from '@steamfield/relay/render'
import { value } from './fixtures.mjs'
import { automaticScene, scene, view } from './sequence-play-fixtures.mjs'

test('layout gives the checkout labels room for the widest font in both sizes', async () => {
  for (const width of [1088, 328]) {
    const { sequence } = value(await layout(view, width))
    assert.deepEqual(sequence.states.map(({ x, y, w, h }) => [x, y, w, h]), width === 1088
      ? [[234, 206, 252, 26], [323, 390, 74, 26]]
      : [[37, 164, 252, 26], [126, 340, 74, 26]])
  }
})

test('a long branch name leaves a line for the skipped explanation on a phone', async () => {
  const input = structuredClone(scene)
  input.sequence.items[3].branches[1].text = 'Declined by the card issuer'
  input.layouts.compact = value(await layout(input, 328))
  input.layouts.wide = value(await layout(input, 1088))
  const svg = value(renderSvg(input, { layout: 'compact', step: 'answer' }))
  const second = svg.match(/<text x="15" y="445" [^>]*>(.*?)<\/text>/)
  assert.match(second?.[1] ?? '', / · not this time<\/tspan>$/)
})

test('a step that creates a participant shows its whole name up to the next message label', async () => {
  const input = automaticScene(2)
  input.sequence.items.unshift({ type: 'create', key: 'item-7', part: 'payments' })
  const { sequence } = value(await layout(input, 328))
  assert.deepEqual(sequence.rows[0], { step: 'message-1', top: 64, bottom: 179 })
})

const purchase = `sequenceDiagram
%%@relay 1
%%@step ask "Ask"
a->>b: Hello
%%@step pay "Pay"
alt Approved
  b->>a: Paid
else Declined
  b->>a: Declined
end
Note over a,b: The receipt is kept for a year
%%@step ship "Ship"
a->>b: Shipped`

test('the receipt after a choice stays with payment on a phone', async () => {
  const { layouts } = value(await compile(purchase))
  const { rows, notes, frames } = layouts.compact.sequence
  assert.ok(rows[0].bottom < frames[0].y)
  assert.ok(rows[1].bottom > notes[0].y + notes[0].h)
  assert.ok(rows[2].top > notes[0].y + notes[0].h)
})

test('a note after a choice stays gray until the chosen message leaves', async () => {
  const input = value(await compile(purchase))
  for (const layout of ['compact', 'wide']) {
    for (const [step, ink] of [['ask', 'muted'], ['pay', 'ink']]) {
      const svg = value(renderSvg(input, { step, layout }))
      assert.equal(svg.match(/data-fill="(\w+)"[^>]*>The receipt is kept/)[1], ink)
    }
  }
})

test('a note after parallel work follows the last round, even across a skipped break', async () => {
  const input = value(await compile(`sequenceDiagram
%%@relay 1
par Pay
  opt Card
    a->>b: Charge
    b->>a: Approved
  end
and Pack
  a->>c: Prepare
end
break Cancel
  b->>a: Cancelled
end
Note over a,b: Ready
a->>b: Ship`))
  const { rows, notes } = input.layouts.compact.sequence
  assert.ok(rows[0].bottom < notes[0].y)
  assert.ok(rows[1].bottom > notes[0].y + notes[0].h)
  const svg = value(renderSvg(input, { step: 'message-1' }))
  assert.match(svg.match(/<text [^>]*>Ready/)[0], /data-fill="muted"/)
})

test('an opening note in a branch inherits the preceding message', async () => {
  const input = value(await compile(`sequenceDiagram
%%@relay 1
a->>b: Hello
b->>a: Pay
opt Receipt
  Note over a,b: Keep this
  a->>b: Received
end`))
  const { rows, notes } = input.layouts.compact.sequence
  assert.ok(rows[1].bottom > notes[0].y + notes[0].h)
  const svg = value(renderSvg(input, { step: 'message-1' }))
  assert.match(svg.match(/<text [^>]*>Keep this/)[0], /data-fill="muted"/)
})

test('a phone shows an introductory note and keeps adjacent notes and frames out of the margins', async () => {
  const { layouts } = value(await compile(`sequenceDiagram
%%@relay 1
participant a
participant b
Note over a,b: Start here
a->>b: Ask
Note over a,b: Keep this
opt Answer
  b->>a: Done
end
a->>b: Thanks`))
  const { rows, notes, frames } = layouts.compact.sequence
  assert.ok(rows[0].top < notes[0].y)
  assert.ok(rows[0].bottom < frames[0].y)
  assert.ok(rows[1].top > notes[1].y + notes[1].h)
})

test('a state after a block clears the offset color under the frame', async () => {
  const { layouts } = value(await compile(`sequenceDiagram
%%@relay 1
%%@step pay "Pay"
opt Paid
  a->>b: Charge
end
%%@step wait "Wait"
%%@state b waiting`))
  const { frames, rows } = layouts.compact.sequence
  assert.ok(rows[1].top >= frames[0].y + frames[0].h + 6)
})
