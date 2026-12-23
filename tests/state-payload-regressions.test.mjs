/** State names, subtitles and descriptions have to survive publication for readers of both drawings. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decodeScene, encodeScene, validateScene } from 'relay-diagrams/payload'
import { value } from './fixtures.mjs'
import { scene } from './state-fixtures.mjs'

test('a state diagram keeps its accessible title and description', () => {
  const accessible = { title: 'Orders', description: 'An order can ship or be refunded.' }
  const described = { ...scene, accessible }
  assert.deepEqual(value(decodeScene(value(encodeScene(described)))), described)
})

test('both drawings keep the line breaks an author put in a state subtitle', () => {
  const order = structuredClone(scene)
  order.nodes[0].subtitle = 'Payment\npending'
  for (const layout of Object.values(order.layouts)) layout.boxes[0].subtitle = ['Payment', 'pending']
  value(validateScene(order))
  order.layouts.compact.boxes[0].subtitle = ['Payment pending']
  const { diagnostics } = validateScene(order)
  assert.deepEqual(diagnostics.map((d) => [d.code, d.location]), [
    ['E_PAYLOAD', '$.layouts.compact.boxes[0].subtitle'],
  ])
})

test('a choice cannot announce itself as an end', () => {
  const order = structuredClone(scene)
  order.nodes[3].label = 'End'
  const { diagnostics } = validateScene(order)
  assert.deepEqual(diagnostics.map((d) => [d.code, d.location]), [['E_PAYLOAD', '$.nodes[3].label']])
})
