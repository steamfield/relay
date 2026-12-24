/** Counts at the bottom and the far right of a drawing. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { layout } from '@steamfield/relay/layout'
import { value } from './fixtures.mjs'
import { clear } from './geometry.mjs'
import { storyOf } from './state-play-fixtures.mjs'
import { view as order } from './state-regions-fixtures.mjs'

const join = order.nodes.find((node) => node.mark === 'join')
const work = (id) => ({ ...order.nodes[0], id, label: 'Work' })

async function draw(inputs, width, label = '') {
  const edges = inputs.map(({ id }, i) => ({
    ...order.edges[0], id: id + '>meet', from: id, to: 'meet', label: i === 0 ? label : '',
  }))
  const machine = { ...order, nodes: [...inputs, join], edges, groups: [] }
  const story = storyOf(machine, [{ id: 'wait', phases: [[edges[0].id]] }])
  const view = { ...machine, story }
  const g = value(await layout(view, width))
  clear(view, g)
  return { g, bar: g.boxes.find(({ id }) => id === 'meet') }
}

test('a two-line link label leaves the count below the last standing join on the page', async () => {
  const start = order.nodes.find((node) => node.mark === 'start')
  const { g, bar } = await draw([work('Pay'), start], 1088, 'card\napproved')
  assert.equal(bar.w, 6)
  assert.ok(bar.y + bar.h + 8 + 16 <= g.height)
})

test('a phone keeps the full count “12 of 12 here” inside the drawing', async () => {
  const inputs = Array.from({ length: 12 }, (_, i) => work('Job ' + i))
  const { g, bar } = await draw(inputs, 328)
  assert.ok(bar.x + bar.w + 8 + 95 <= g.width)
})
