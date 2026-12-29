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

const named = (header, ...lines) => fence(header, ...lines, '%%@relay 1', '%%@view shop "Shop"')
const sequence = (...lines) => fence('sequenceDiagram', '%%@relay 1', '%%@view shop "Shop"', ...lines)

for (const [type, source] of [
  ['flowchart', flow('a[Old] --> b')],
  ['sequence', sequence('participant a as Old', 'a->>b: Hi')],
  ['state', named('stateDiagram-v2', 'a : Old', 'a --> b')],
  ['ER', named('erDiagram', 'a["Old"]')],
  ['class', named('classDiagram', 'class a["Old"]')],
])
  test('punctuation and line breaks read back in ' + type + ' names', () => {
    for (const label of ['Pay; ship', '50%', 'Say "hi"', 'Jobs [all] (now)', 'Order #42', 'Ship it 🚚',
      'Two\nlines', '100% & <more>']) {
      const { markdown } = value(relabel(source, 'a', label))
      assert.equal(labels(markdown)[0].a, label)
    }
  })

for (const [what, source, id, expected = 'Big client'] of [
  ['the first table in a relationship', named('erDiagram', 'CUST ||--o{ ORD : places'), 'CUST'],
  ['the second table in a relationship', named('erDiagram', 'CUST ||--o{ ORD : places'), 'ORD'],
  ['a table with fields after its relationship', named('erDiagram', 'CUST ||--o{ ORD : places',
    'CUST {', 'int id PK', '}'), 'CUST'],
  ['a table with an unquoted alias', named('erDiagram', 'p[Person] {', 'int id PK', '}'), 'p'],
  ['a shape with settings', flow('a@{ shape: rect } --> b'), 'a'],
  ['a participant with settings', sequence('participant a@{ "type": "database" }', 'a->>b: Hi'), 'a'],
  ['a generic class', named('classDiagram', 'class List~T~'), 'List', 'Big client<T>'],
  ['a generic class with a label', named('classDiagram', 'class List~T~["Old"]'), 'List', 'Big client<T>'],
])
  test('a new name keeps the meaning of ' + what, () => {
    const { markdown } = value(relabel(source, id, 'Big client'))
    assert.deepEqual(labels(markdown), [{ ...labels(source)[0], [id]: expected }])
    assert.deepEqual(errorsOf(markdown), [])
  })

test('a missing part names the ID and view in the refusal', () => {
  assert.equal(relabel(flow('a --> b'), 'nope', 'New').diagnostics[0].message, 'There is no part nope in shop.')
})

test('naming a state keeps both lines of its description', () => {
  const source = named('stateDiagram-v2', 'a : First', 'a : Second', 'a --> b')
  const { markdown } = value(relabel(source, 'a', 'New name'))
  const [state] = compiled(markdown).roots[0].views[0].nodes
  assert.deepEqual([state.label, state.subtitle], ['New name', 'First Second'])
})

test('spaces around a new name are left out, and a tab in one is refused', () => {
  const source = flow('a[Old] --> b[Bank]')
  assert.equal(labels(value(relabel(source, 'a', ' New ')).markdown)[0].a, 'New')
  assert.equal(relabel(source, 'a', 'New\tname').diagnostics[0].code, 'E_INPUT')
})

test('an error in the diagram is what the refusal says', () => {
  const { diagnostics: [problem] } = relabel(flow('a --> b', 'c -->'), 'b', 'Bank')
  assert.deepEqual([problem.code, problem.range.line], ['E_SYNTAX', 4])
})

test('ordinary words stay without quotes, also the ones Mermaid uses itself', () => {
  for (const name of ['Order desk', 'end', 'graph', 'Zürich 2', 'default']) {
    const { markdown } = value(relabel(flow('a[Old] --> b[Bank]'), 'a', name))
    assert.ok(markdown.includes('a[' + name + '] --> b[Bank]'), markdown)
    assert.equal(labels(markdown)[0].a, name)
  }
})

test('a name in settings keeps its quotes, where a bare one could be read as something else', () => {
  const source = flow('a@{ shape: rect, label: Old } --> b[Bank]')
  assert.match(value(relabel(source, 'a', 'true')).markdown, /label: "true"/)
})

test('a name in single quotes can change, and can have an apostrophe', () => {
  const source = flow("a@{ shape: rect, label: 'Old' } --> b[Bank]")
  const { markdown } = value(relabel(source, 'a', "Bob's shop"))
  assert.match(markdown, /label: 'Bob#39;s shop'/)
})
