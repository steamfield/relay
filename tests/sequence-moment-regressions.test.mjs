/** Check the marks a reader sees when layout supplies the drawing instead of a hand-placed fixture. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { layout } from 'relay-diagrams/layout'
import { renderSvg } from 'relay-diagrams/render'
import { value } from './fixtures.mjs'
import { automaticScene, scene, view } from './sequence-play-fixtures.mjs'

test('layout gives the checkout labels their full mock bounds in both sizes', async () => {
  for (const width of [1088, 328]) {
    const { sequence } = value(await layout(view, width))
    assert.deepEqual(sequence.states.map(({ x, y, w, h }) => [x, y, w, h]), width === 1088
      ? [[245, 206, 230, 26], [324, 390, 72, 26]]
      : [[48, 164, 230, 26], [127, 340, 72, 26]])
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

test('a step that creates a participant shows its whole name and the margin below it', async () => {
  const input = automaticScene(2)
  input.sequence.items.unshift({ type: 'create', key: 'item-7', part: 'payments' })
  const { sequence } = value(await layout(input, 328))
  assert.deepEqual(sequence.rows[0], { step: 'message-1', top: 64, bottom: 181 })
})
