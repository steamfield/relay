/** Larger flowcharts that were refused, took minutes, or passed a limit from another way in. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile } from 'relay-diagrams'
import { layout } from 'relay-diagrams/layout'
import { parse } from 'relay-diagrams/source'
import { value } from './fixtures.mjs'

const fan = (count, link) =>
  'flowchart TD\n' + Array.from({ length: count }, (_, i) => `hub ${link(i)} p${i}`).join('\n')
const drawn = async (source) => value(await compile(source))

test('a large graph full of longer links draws as if they were ordinary, on every page', async () => {
  const long = await drawn(fan(59, () => '---->'))
  const ordinary = await drawn(fan(59, () => '-->'))
  assert.deepEqual(long.layouts, ordinary.layouts)
})

test('a few longer links still move their parts in a large graph', async () => {
  const [long, ordinary] = await Promise.all(['--->', '-->'].map((first) =>
    drawn(fan(30, (i) => (i ? '-->' : first)))))
  assert.notDeepEqual(long.layouts.wide.boxes, ordinary.layouts.wide.boxes)
  assert.deepEqual(long.layouts.compact, ordinary.layouts.compact)
})

test('a fan whose first arrangement has no room for its words draws in the second', async () => {
  const { layouts } = await drawn(fan(24, (i) => (i % 2 ? '-->' : '-->|Sends request|')))
  assert.equal(layouts.wide.routes.filter((route) => route.label).length, 12)
})

test('a phone ignores a longer link even when it borrows a wider drawing', async () => {
  const link = (long) => (i) => (i === long ? '---->' : '-->') + '|Submit request to customer portal|'
  const [first, second] = await Promise.all([0, 1].map((long) => drawn(fan(25, link(long)))))
  assert.deepEqual(first.layouts.compact, second.layouts.compact)
})

test('a story keeps its lower limits when another kind of space comes before its step', () => {
  const parts = Array.from({ length: 25 }, (_, i) => 'p' + i).join('\n')
  const result = parse('flowchart LR\n' + parts + '\n%%@relay 1\n\u00a0%%@step act "Start"')
  assert.equal(result.ok, false)
  assert.deepEqual([result.diagnostics[0].code, result.diagnostics[0].range.line], ['E_LIMIT', 26])
})

test('layout refuses more invisible links than a drawing can have', async () => {
  const view = value(parse('flowchart LR\na --> b'))
  const spacers = Array.from({ length: 101 }, () => ({ from: 'a', to: 'b', length: 1 }))
  assert.equal((await layout({ ...view, spacers: spacers.slice(1) }, 1088)).ok, true)
  const refused = await layout({ ...view, spacers }, 1088)
  assert.equal(refused.ok, false)
})
