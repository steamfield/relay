/** A link is found by its own ID, from the published data to the drawing. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { prepare, renderFigure } from '@steamfield/relay'
import { decodeIndex, decodeScene, encodeIndex, encodeScene } from '@steamfield/relay/payload'
import recordedIndex from './fixtures/scenes/index.json' with { type: 'json' }
import recorded from './fixtures/scenes/scene.json' with { type: 'json' }
import { parse } from '@steamfield/relay/source'
import { value } from './fixtures.mjs'

/** The recorded drawing: a caller takes a lock, and the lock replies along the same link. */
function named(id) {
  const scene = structuredClone(recorded)
  scene.edges[0].id = id
  scene.focus[0].routes = [id]
  for (const layout of Object.values(scene.layouts)) layout.routes[0].key = id
  for (const step of scene.story.steps) step.timed[0].transfers[0].key = id
  return scene
}
const sentAlong = (scene) =>
  scene.story.steps.flatMap(({ timed }) => timed[0].transfers.map(({ key, reverse }) => [key, reverse]))
const refusal = (result) => [result.ok, result.diagnostics?.[0].code, result.diagnostics?.[0].location]

test('a link with its own ID keeps it on the page and in the drawing', () => {
  const page = value(encodeScene(named('pay')))
  const scene = value(decodeScene(page))
  assert.deepEqual([scene.edges[0].id, sentAlong(scene)], ['pay', [['pay', false], ['pay', true]]])
  const html = value(renderFigure(scene, { instanceId: 'lock' }))
  assert.deepEqual(
    [...html.matchAll(/data-(?:route|terminal)="([^"]*)"/g)].map((m) => m[1]),
    ['pay', 'pay', 'pay', 'pay'],
  )
})

test('an ID that only repeats its parts stays off the page', () => {
  assert.deepEqual(JSON.parse(value(encodeScene(named('caller>lock')))).edges, recorded.edges)
  const index = structuredClone(recordedIndex)
  for (const view of index.views) for (const edge of view.edges) edge.id = edge.from + '>' + edge.to
  assert.deepEqual(JSON.parse(value(encodeIndex(index))), recordedIndex)
})

test('a dot follows its link in the direction it was sent, whatever the link is called', async () => {
  const view = structuredClone(
    value(parse('flowchart LR\na --> b\n%%@relay 1\n%%@step go "Go"\n%%@send a -> b "Out"\n%%@then\n%%@send b -> a "Back"')),
  )
  view.edges[0].id = 'pay'
  for (const phase of view.story.steps[0].timed) for (const sent of phase.transfers) sent.key = 'pay'
  const scene = value(await prepare(view))
  assert.deepEqual(
    scene.story.steps[0].timed.map(({ transfers: [{ key, reverse }] }) => [key, reverse]),
    [
      ['pay', false],
      ['pay', true],
    ],
  )
  for (const layout of ['wide', 'compact'])
    assert.deepEqual(scene.layouts[layout].routes.map((route) => [route.key, route.messages.length]), [['pay', 1]])
  assert.deepEqual(scene.focus.map((area) => area.routes), [['pay']])
})

test('a page is refused when a link is unnamed, unknown or sent the wrong way', () => {
  const broken = (change) => {
    const scene = named('pay')
    change(scene)
    return refusal(decodeScene(JSON.stringify(scene)))
  }
  const [reply] = [named('pay').story.steps[1].timed[0].transfers[0]]
  assert.equal(reply.reverse, true)
  assert.deepEqual(
    [
      broken((scene) => (scene.edges[0].id = '')),
      broken((scene) => (scene.edges[0].id = 7)),
      broken((scene) => (scene.focus[0].routes = ['caller>lock'])),
      broken((scene) => (scene.story.steps[1].timed[0].transfers[0].key = 'other')),
      broken((scene) => (scene.story.steps[1].timed[0].transfers[0].reverse = false)),
    ],
    [
      [false, 'E_PAYLOAD', '$.edges[0].id'],
      [false, 'E_PAYLOAD', '$.edges[0].id'],
      [false, 'E_PAYLOAD', '$.focus.routes'],
      [false, 'E_PAYLOAD', '$.story.steps[1].timed[0].transfers'],
      [false, 'E_PAYLOAD', '$.story.steps[1].timed[0].transfers'],
    ],
  )
})

test('two links of one diagram cannot share an ID', () => {
  const index = structuredClone(recordedIndex)
  index.views[0].edges[0].id = index.views[0].edges[1].id = 'same'
  assert.deepEqual(refusal(decodeIndex(JSON.stringify(index))), [false, 'E_PAYLOAD', '$.views[0].edges'])
})
