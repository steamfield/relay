/** Task addresses when a click also calls a function, and what a plan with times keeps on its way to a drawing. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile } from 'relay-diagrams'
import { parse } from 'relay-diagrams/source'
import { value } from './fixtures.mjs'

test('quoted callback arguments on either side of href leave the task addresses intact', () => {
  const { nodes, warnings } = value(parse(`gantt
Write :a, 2027-01-04, 1d
Test :b, after a, 1d
click a href "/write" call go("first")
click b call go("second") href "/test"`))
  assert.deepEqual(nodes.map(({ href }) => href), ['/write', '/test'])
  assert.deepEqual(warnings.map(({ code, line }) => [code, line]), [['W_IGNORED', 4]])
})

test('a plan with times is drawn with its days off and a task of no length', async () => {
  const { plan, layouts } = value(await compile(`gantt
dateFormat YYYY-MM-DD HH:mm
excludes weekends
Pack :a, 2027-01-08 09:00, 3h
Ring the courier :b, after a, 0m
Deliver :c, after b, 4d`))
  assert.deepEqual(plan.off[0], { from: '2027-01-02T00:00:00.000', to: '2027-01-04T00:00:00.000' })
  const ring = plan.tasks[1]
  assert.deepEqual([ring.from, ring.to], ['2027-01-08T12:00:00.000', '2027-01-08T12:00:00.000'])
  assert.ok(layouts.wide.plan.off.length)
  assert.deepEqual(layouts.wide.plan.rows[1].when.lines, ['8 Jan, 12:00'])
})
