/** A page must play by the same rules as the author who wrote its sends. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile } from '@steamfield/relay'
import { decodeScene, encodeScene } from '@steamfield/relay/payload'
import { value } from './fixtures.mjs'
import { scene, storyOf } from './state-play-fixtures.mjs'

function refused(input, location) {
  const result = decodeScene(JSON.stringify(input))
  assert.equal(result.ok, false)
  assert.deepEqual(result.diagnostics.map(({ code, location }) => [code, location]), [['E_PAYLOAD', location]])
}

test('cancelling a composite state can coincide with a send to a join but not another move inside', async () => {
  const source = [
    'stateDiagram-v2', 'state Active {', '[*] --> Packing', '--', '[*] --> Due', 'Due --> Paid', '}',
    'state meet <<join>>', 'Placed --> Active', 'Packing --> Cancelled', 'Due --> meet', 'Packing --> meet',
    '%%@relay 1', '%%@step go "Go"', '%%@send Placed -> Active', '%%@then',
    '%%@send Due -> meet', '%%@send Packing -> Cancelled',
  ].join('\n')
  const compiled = value(await compile(source))
  const published = value(decodeScene(value(encodeScene(compiled))))
  assert.equal(published.transcript[0].outcome, 'Now: Cancelled')

  const edited = structuredClone(published)
  Object.assign(edited.story.steps[0].timed[2].transfers[0], { key: 'Due>Paid', to: 'Paid' })
  edited.focus[0].routes.push('Due>Paid')
  edited.transcript[0].events[3] = 'Due → Paid'
  refused(edited, '$.story.steps[0].timed[2].transfers')
})

test('a published step cannot stop on a choice', () => {
  const story = storyOf(scene, [{ id: 'go', phases: [['placed>check']] }])
  const focus = [{ nodes: ['placed', 'check'], routes: ['placed>check'], steps: ['go'] }]
  const transcript = [{ id: 'go', caption: 'go', events: ['Placed → one or the other'], outcome: '' }]
  refused({ ...scene, story, focus, transcript }, '$.story.steps[0].timed')
})

test('a send added by a split cannot carry a message', () => {
  const edited = structuredClone(scene)
  const send = edited.story.steps[1].timed[2].transfers[0]
  send.label = 'Urgent'
  for (const layout of Object.values(edited.layouts)) {
    const route = layout.routes.find(({ key }) => key === send.key)
    route.messages = [{ step: 'prepare', x: 80, y: 40, width: 60, lines: ['Urgent'] }]
  }
  refused(edited, '$.story.steps[1].timed[2].transfers')
})
