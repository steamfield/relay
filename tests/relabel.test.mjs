/** Changing the name a part shows, without touching its ID or its links. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { relabelPart } from '@steamfield/relay/author'
import { compileDocument } from '@steamfield/relay/markdown'
import { value } from './fixtures.mjs'

const fence = (...lines) => ['```mermaid', ...lines, '```', ''].join('\n')
const flow = (...lines) => fence('flowchart LR', ...lines, '%%@relay 1', '%%@view shop "Shop"')
const compiled = (markdown) => value(compileDocument(markdown, { mode: 'warn' }))
const relabel = (markdown, id, label, view = 'shop') => relabelPart(compiled(markdown), { root: 0, view, id }, label)
const labels = (markdown) => compiled(markdown).roots[0].views.map(({ nodes, groups }) =>
  Object.fromEntries([...nodes, ...groups].map(({ id, label }) => [id, label])))

for (const [what, source, id] of [
  ['in brackets', flow('a[Old] --> b[Bank]'), 'a'],
  ['in quotes', flow('a["Old (now)"] --> b[Bank]'), 'a'],
  ['in a store', flow('a[(Old)] --> b[Bank]'), 'a'],
  ['that is only an ID', flow('a --> b[Bank]', 'b --> a'), 'a'],
  ['of a group', flow('subgraph a[Old]', 'c', 'end', 'c --> b[Bank]'), 'a'],
  ['of a sequence’s participant', fence('sequenceDiagram', '%%@relay 1', '%%@view shop "Shop"', 'participant a as Old', 'a->>b: Hi'), 'a'],
  ['of a participant without a name', fence('sequenceDiagram', '%%@relay 1', '%%@view shop "Shop"', 'a->>b: Hi'), 'a'],
  ['of a state', fence('stateDiagram-v2', 'state "Old" as a', 'a --> b', '%%@relay 1', '%%@view shop "Shop"'), 'a'],
])
  test(`a name ${what} changes, and nothing else does`, () => {
    const { markdown } = value(relabel(source, id, 'New name'))
    const [before] = labels(source)
    assert.deepEqual(labels(markdown), [{ ...before, [id]: 'New name' }])
    const links = (text) => compiled(text).roots[0].views[0].edges.map(({ from, to, label }) => [from, to, label])
    assert.deepEqual(links(markdown), links(source))
    assert.deepEqual(errorsOf(markdown), [])
  })
const errorsOf = (markdown) => compiled(markdown).diagnostics.filter(({ code }) => code.startsWith('E_'))

for (const label of ['Say "hi"', 'Jobs [all] (now)', 'Order #42', 'Ship it 🚚', 'Two\nlines', '100% & <more>'])
  test(`${JSON.stringify(label)} reads back as it was asked for`, () => {
    const { markdown } = value(relabel(flow('a[Old] --> b[Bank]'), 'a', label))
    assert.equal(labels(markdown)[0].a, label)
  })

test('a copy with the same words follows, and one with its own words stays', () => {
  const inside = (view, copy) => fence('flowchart LR', copy + ' --> x', '%%@relay 1', '%%@view shop.' + view)
  const source = [flow('a[Old] --> b[Bank] --> c[Card]', 'd[Old] --> a'), inside('b', 'a[Old]'), inside('c', 'a[The old one]')].join('\n')
  const [shop, b, c] = labels(value(relabel(source, 'a', 'New')).markdown)
  assert.deepEqual([shop.a, shop.d, b.a, c.a], ['New', 'Old', 'New', 'The old one'])
})

test('the same name changes nothing', () => {
  const source = flow('a[Old] --> b[Bank]')
  assert.deepEqual(value(relabel(source, 'a', 'Old')), { markdown: source, edits: [] })
})

for (const [what, id, label, code] of [
  ['an empty name', 'a', ' ', 'E_INPUT'],
  ['a name that is too long', 'a', 'x'.repeat(5000), 'E_LIMIT'],
  ['a part that isn’t there', 'nope', 'New', 'E_REFERENCE'],
])
  test(`${what} is refused`, () => {
    const result = relabel(flow('a[Old] --> b[Bank]'), id, label)
    assert.equal(result.ok, false)
    assert.equal(result.diagnostics[0].code, code)
  })
