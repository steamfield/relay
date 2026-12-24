/** Parts that hold plans, and names that look like parts or tasks. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compileDocument } from '@steamfield/relay/markdown'
import { parse } from '@steamfield/relay/source'
import { value } from './fixtures.mjs'

const fence = (...lines) => '~~~mermaid\n' + lines.join('\n') + '\n~~~\n'
const plan = (path) => fence('gantt', '%%@relay 1', '%%@view plan', '%%@changes a ' + path,
  'Move :a, 2027-01-04, 5d')

test('a part that holds a plan can itself change', () => {
  const shop = fence('flowchart LR', 'launch[Launch] --> bank', '%%@relay 1', '%%@view shop "Shop"')
  const inside = fence('gantt', '%%@relay 1', '%%@view shop.launch', 'Open :b, 2027-01-04, 1d')
  const { roots, diagnostics } = value(compileDocument(plan('shop.launch') + shop + inside))
  assert.deepEqual(diagnostics, [])
  assert.deepEqual(roots[0].views[0].plan.tasks[0].changes, {
    view: 'shop', parts: [{ id: 'launch', name: 'Launch' }], paths: [{ path: 'shop.launch', name: 'Launch' }],
  })
})

test('a class interface counts as a mark', () => {
  const shop = fence('classDiagram', 'API ()-- Store', '%%@relay 1', '%%@view shop "Shop"')
  const { diagnostics } = value(compileDocument(plan('shop."interface 1"') + shop))
  assert.deepEqual(diagnostics.map(({ code, message }) => [code, message]), [
    ['E_REFERENCE', 'A plan can’t change a mark.'],
  ])
})

test('the repair gives the first unnamed task with that name an ID', () => {
  const chart = ['gantt', '%%@relay 1', '%%@changes "Test" shop', 'Test :2027-01-04, 1d', 'Test :2d']
  const parsed = parse(chart.join('\n'))
  assert.equal(parsed.ok, false)
  assert.deepEqual(parsed.diagnostics.map(({ repair }) => repair), ['Write it as Test :test, 2027-01-04, 1d'])
})

test('a broken interior does not make the generated root name available', () => {
  const unnamed = fence('flowchart LR', 'mermaid launch["Launch"] {', 'flowchart LR', 'a -->', '}',
    'launch --> bank', '%%@relay 1')
  const { diagnostics } = value(compileDocument(plan('diagram.launch.a') + unnamed))
  assert.deepEqual(diagnostics.map(({ code, message }) => [code, message]), [
    ['E_REFERENCE', 'No diagram in this document is called diagram.'],
    ['E_SYNTAX', 'Expected a node id, got the end of the text.'],
  ])
})

test('a letter outside the basic multilingual plane counts once in a suggested name', () => {
  const shop = fence('classDiagram', 'class `𐐀a`', '%%@relay 1', '%%@view shop "Shop"')
  const { diagnostics } = value(compileDocument(plan('shop."𐐀b"') + shop))
  assert.deepEqual(diagnostics.map(({ repair }) => repair), ['Did you mean shop."𐐀a"?'])
})

for (const [what, ...lines] of [
  ['another task would mean a different one by its made-up ID',
    'A :a, 2027-01-04, 5d', 'Cut :3d', 'D :9d', 'C :c, after task1, 2d'],
  ['the start has a time the date format can’t write',
    'One :2027-01-04, 12h', 'Cut :12h', 'Three :crit, 12h', 'Four :12h'],
])
  test('no line to paste is given when ' + what, () => {
    const parsed = parse(['gantt', '%%@relay 1', '%%@changes "Cut" shop', ...lines].join('\n'))
    assert.deepEqual(parsed.diagnostics.map(({ message, repair }) => [message, repair]),
      [['This task has no ID.', 'Give it an ID before its dates, then check that no date moved.']])
  })

test('very long names are refused without comparing them letter by letter', () => {
  const [long, wrong] = ['p', 'q'].map((letter) => letter.repeat(30_000))
  const shop = fence('flowchart LR', long + '[Pay] --> bank', '%%@relay 1', '%%@view shop "Shop"')
  const started = performance.now()
  const { diagnostics } = value(compileDocument(plan('shop.' + wrong) + shop))
  assert.deepEqual(diagnostics.map(({ code }) => code), ['E_REFERENCE'])
  assert.ok(performance.now() - started < 2000)
})

test('parts inside two tasks of one plan aren’t one system', () => {
  const markdown = fence('gantt', '%%@relay 1', '%%@view plan', '%%@changes a plan.b.queue plan.b.provider plan.c.db',
    'A :a, 2027-01-04, 5d', 'B :b, 2027-01-11, 5d', 'C :c, 2027-01-18, 5d') +
    fence('flowchart LR', 'queue --> provider', '%%@relay 1', '%%@view plan.b') +
    fence('flowchart LR', 'db --> disk', '%%@relay 1', '%%@view plan.c')
  const { diagnostics } = value(compileDocument(markdown))
  assert.deepEqual(
    diagnostics.map(({ code, message, range }) => [code, message, markdown.slice(range.start, range.end)]),
    [['E_CONFLICT', 'One task can lead to one system.', 'plan.c.db']],
  )
})

for (const [type, ...lines] of [
  ['stateDiagram-v2', 'state S {', 'a --> b', '}'],
  ['flowchart LR', 'subgraph S', 'a --> b', 'end'],
  ['classDiagram', 'namespace S {', 'class a', '}'],
  ['sequenceDiagram', 'box S', 'participant a', 'end', 'a->>b: Hi'],
])
  test('a group in a path to a part is left out of the repair for ' + type, () => {
    const view = ['%%@relay 1', '%%@view shop "Shop"']
    const shop = type === 'sequenceDiagram' ? fence(type, ...view, ...lines) : fence(type, ...lines, ...view)
    const { diagnostics } = value(compileDocument(plan('shop.S.a') + shop))
    assert.deepEqual(diagnostics.map(({ code, repair }) => [code, repair]),
      [['E_REFERENCE', 'Did you mean shop.a?']])
  })

test('groups inside groups in a path to a part are all left out of the repair', () => {
  const shop = fence('stateDiagram-v2', 'state S {', 'state T {', 'a --> b', '}', '}', '%%@relay 1', '%%@view shop "Shop"')
  const { diagnostics } = value(compileDocument(plan('shop.S.T.a') + shop))
  assert.deepEqual(diagnostics.map(({ repair }) => repair), ['Did you mean shop.a?'])
})
