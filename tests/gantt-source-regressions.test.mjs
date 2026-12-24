/** Task addresses when a click also calls a function, and what a plan with times keeps on its way to a drawing. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile } from '@steamfield/relay'
import { parse } from '@steamfield/relay/source'
import { value } from './fixtures.mjs'

function assertRefused(body, code, at) {
  const source = 'gantt\n' + body
  const parsed = parse(source)
  assert.equal(parsed.ok, false)
  const [{ range, ...found }] = parsed.diagnostics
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

test('a date format needs a date or time outside its literal words', () => {
  const source = 'gantt\ndateFormat [Launch]\nA :a, Launch, 1d'
  const parsed = parse(source)
  assert.equal(parsed.ok, false)
  assert.deepEqual(parsed.diagnostics.map(({ code, range, message, repair }) =>
    [code, source.slice(range.start, range.end), message, repair]), [
    ['E_UNSUPPORTED', '[Launch]', 'This format has no date or time.', 'Use a format such as YYYY-MM-DD.'],
  ])
})

test('a date format holds up to 100 characters even on a long plan with Sundays off', () => {
  const body = (extra) =>
    'dateFormat YYYY-MM-DD' + extra + '\nexcludes sunday\nA :a, 2027-01-04' + extra + ', 30000d'
  const suffix = '-'.repeat(90)
  assertRefused(body(suffix + '-'), 'E_LIMIT', 'YYYY-MM-DD' + suffix + '-')
  assert.deepEqual(value(parse('gantt\n' + body(suffix))).plan.tasks,
    [{ id: 'a', from: '2027-01-04', to: '2122-11-01' }])
})

test('only a date in includes overrides a weekend', () => {
  const chart = (day) => 'gantt\nexcludes weekends\nincludes ' + day + '\nA :a, 2027-03-05, 2d'
  const source = chart('saturday')
  const { warnings, plan } = value(parse(source))
  assert.deepEqual(warnings.map(({ code, message, range }) => [code, message, source.slice(range.start, range.end)]),
    [['W_IGNORED', 'Relay ignores unrecognized dates in includes.', 'saturday']])
  assert.equal(plan.tasks[0].to, '2027-03-09')
  const included = value(parse(chart('2027-03-06')))
  assert.deepEqual(included.warnings, [])
  assert.equal(included.plan.tasks[0].to, '2027-03-07')
})
