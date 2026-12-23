/** Task addresses when a click also calls a function, and what a plan with times keeps on its way to a drawing. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile } from 'relay-diagrams'
import { parse } from 'relay-diagrams/source'
import { value } from './fixtures.mjs'

function assertRefused(body, code, at) {
  const source = 'gantt\n' + body
  const [{ range, ...found }] = parse(source).diagnostics
  assert.deepEqual([found.code, source.slice(range.start, range.end)], [code, at])
}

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

for (const [what, body, code, at] of [
  ['a task', '<br> :a, 2027-01-04, 1d', 'E_SYNTAX', '<br>'],
  ['a section', 'section <br>\nPack :a, 2027-01-04, 1d', 'E_SYNTAX', '<br>'],
  ['a marker', 'Pack :a, 2027-01-04, 1d\n<br> :vert, v, 2027-01-04, 1d', 'E_SYNTAX', '<br>'],
])
  test(what + ' named only with a line break is refused where its name is', () => assertRefused(body, code, at))

test('a code for a character in a task ID is refused at the ID', () =>
  assertRefused('Pack :a#35;b, 2027-01-04, 1d', 'E_UNSUPPORTED', 'a#35;b'))

test('commas in a setting on the line of a task don’t move its ID', () => {
  const source = 'gantt\nPack :a, 2027-01-04, %%{init: {"a":1,"b":2}}%% 1d'
  const [{ range }] = value(parse(source)).nodes
  assert.equal(source.slice(range.start, range.end), 'a')
})
