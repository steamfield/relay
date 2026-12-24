/** A plan's row owns its ID and name. Its dates all use the same clock. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { validateScene } from '@steamfield/relay/payload'
import { value } from './fixtures.mjs'
import { plan } from './gantt-fixtures.mjs'

test('a row can wrap a name between words and inside one', () => {
  const scene = structuredClone(plan.scene)
  scene.layouts.compact.plan.rows[1].name.lines = ['Move to the', 'new card pro', 'vider']
  assert.deepEqual(value(validateScene(scene)), scene)
})

test('a bar cannot carry an ID of its own', () => {
  const scene = structuredClone(plan.scene)
  scene.layouts.wide.plan.rows[0].bar.id = 'other'
  const result = validateScene(scene)
  assert.equal(result.ok, false)
  assert.deepEqual(result.diagnostics.map(({ code, location }) => [code, location]), [
    ['E_PAYLOAD', '$.layouts.wide.plan.rows[0].bar'],
  ])
})

function withTimes() {
  const scene = structuredClone(plan.scene)
  scene.plan.times = true
  for (const span of [...scene.plan.tasks, ...scene.plan.off]) {
    const time = span.milestone ? 'T12:00:00.000' : 'T00:00:00.000'
    span.from += time
    span.to += time
  }
  for (const layout of Object.values(scene.layouts)) {
    layout.plan.first += 'T00:00:00.000'
    layout.plan.last += 'T00:00:00.000'
  }
  return scene
}

test('a timed key date moves when its hour changes within a day', () => {
  const scene = withTimes()
  assert.deepEqual(value(validateScene(scene)), scene)
  Object.assign(scene.plan.tasks[2], { from: '2027-01-25T00:00:00.000', to: '2027-01-25T00:00:00.000' })
  const result = validateScene(scene)
  assert.equal(result.ok, false)
  assert.equal(result.diagnostics[0].location, '$.layouts.wide.plan.rows[2].bar')
})

test('a plan with times needs a time even on a day off outside the drawing', () => {
  const scene = withTimes()
  assert.deepEqual(value(validateScene(scene)), scene)
  scene.plan.off[0].from = '2027-01-02'
  const result = validateScene(scene)
  assert.equal(result.ok, false)
  assert.equal(result.diagnostics[0].location, '$.plan.off[0].from')
})
