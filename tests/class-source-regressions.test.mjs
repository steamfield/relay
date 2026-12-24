/** Class source ranges, renames and the local identities of lollipops. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { renamePart } from '@steamfield/relay/author'
import { parse } from '@steamfield/relay/source'
import { compileDocument } from '@steamfield/relay/markdown'
import { value } from './fixtures.mjs'

const fence = (body, path) => '```mermaid\nclassDiagram\n' + body + '\n%%@relay 1\n%%@view ' + path + '\n```\n'
const shop = fence('Checkout --() Pay', 'shop "Shop"')

test('the view index counts classes and leaves out the small end of a lollipop link', () => {
  const { roots: [root] } = value(compileDocument(shop, { strict: true }))
  assert.deepEqual(root.index.views[0].nodes, [
    { id: 'Checkout', outside: false, inside: null },
    { id: 'interface 1', outside: false, inside: null, note: true },
  ])
})

test('two lollipops numbered 1 in adjacent views keep their own names and stay local', () => {
  const inside = fence('Card --() Refund', 'shop.Checkout')
  const { roots: [root], diagnostics } = value(compileDocument(shop + inside, { strict: true }))
  assert.deepEqual(diagnostics, [])
  assert.deepEqual(root.views.map(({ nodes }) => {
    const { id, label, outside } = nodes.find(({ shape }) => shape === 'round')
    return [id, label, outside]
  }), [['interface 1', 'Pay', false], ['interface 1', 'Refund', false]])
  assert.deepEqual(root.index.views[1].nodes, [
    { id: 'Card', outside: false, inside: null },
    { id: 'interface 1', outside: false, inside: null, note: true },
  ])
})

test('a subtitle over 40 characters points at the annotation that took it over the limit', () => {
  const source = 'classDiagram\nclass A <<interface>>\nclass A {\n  <<' + 'x'.repeat(30) + '>>\n}'
  const { diagnostics } = parse(source)
  assert.deepEqual(diagnostics.map(({ code, range }) => [code, source.slice(range.start, range.end)]), [
    ['E_LIMIT', '<<' + 'x'.repeat(30) + '>>'],
  ])
})

test('renaming a namespace with a space keeps its quoted ID in the path to the inside', () => {
  const source = fence('namespace `Old shop` {\nclass Sale\n}', 'shop "Shop"') +
    fence('class Item', 'shop."Old shop"')
  const part = { root: 0, view: 'shop', id: 'Old shop' }
  const renamed = value(renamePart(value(compileDocument(source, { strict: true })), part, 'New shop'))
  assert.equal(renamed.markdown,
    fence('namespace `New shop` {\nclass Sale\n}', 'shop "Shop"') + fence('class Item', 'shop."New shop"'))
})

test('a member with only a line break has no name to draw', () => {
  const source = 'classDiagram\nclass Order {\n<br>\n}'
  const { diagnostics } = parse(source)
  assert.deepEqual(diagnostics.map(({ code, range }) => [code, source.slice(range.start, range.end)]), [
    ['E_UNSUPPORTED', '<br>'],
  ])
})

test('a lollipop keeps the mark at the far end and the words that read toward it', () => {
  const { nodes, edges, mentions } = value(parse('classDiagram\nbar ()--|> Foo'))
  assert.deepEqual(nodes.map(({ id, shape, label }) => [id, shape, label]), [
    ['Foo', 'square', 'Foo'], ['interface 1', 'round', 'bar'],
  ])
  assert.deepEqual(mentions.map(({ id }) => id), ['Foo'])
  assert.deepEqual(edges.map(({ from, to, ends, label, relation }) => [from, to, ends, label, relation]), [
    ['interface 1', 'Foo', { from: 'none', to: 'triangle' }, 'is a kind of', true],
  ])
})

test('renaming a backticked word leaves the generic and the same word on a lollipop alone', () => {
  const source = fence('class `Car`~T~\n`Car` ()--|> `Car`', 'shop "Shop"')
  const part = { root: 0, view: 'shop', id: 'Car' }
  const renamed = value(renamePart(value(compileDocument(source, { strict: true })), part, 'New car'))
  assert.equal(renamed.markdown, fence('class `New car`~T~\n`Car` ()--|> `New car`', 'shop "Shop"'))
})

test('a lollipop needs a visible name', () => {
  const source = 'classDiagram\nA --() `   `'
  const { diagnostics } = parse(source)
  assert.deepEqual(diagnostics.map(({ code, range }) => [code, source.slice(range.start, range.end)]), [
    ['E_UNSUPPORTED', '`   `'],
  ])
})

test('a line break in a member becomes a space', () => {
  const [{ sections }] = value(parse('classDiagram\nclass A {\n+go(a<br>b) c\n}')).nodes
  assert.doesNotMatch(JSON.stringify(sections), /\\n/)
  assert.match(JSON.stringify(sections), /a b/)
})

for (const [body, at, repair] of [
  ['A -->\n%% later', '>', 'Put the name of a class here.'],
  ['A -->\n%%{init: {}}%%', '>', 'Put the name of a class here.'],
  ['A -> B', 'B', 'Write a relationship as A --> B or A <|-- B.'],
  ['class A[Order line]', 'Order', 'Put the words in quotes.'],
  ['note "Paid', '"', 'Add a closing quote.'],
])
  test(JSON.stringify(body) + ' is refused with a repair that fits', () => {
    const source = 'classDiagram\n' + body
    const { diagnostics } = parse(source)
    assert.deepEqual(
      diagnostics.map((given) => [given.code, source.slice(given.range.start, given.range.end), given.repair]),
      [['E_SYNTAX', at, repair]],
    )
  })

test('classdiagram is pointed at the capital letter it needs', () => {
  const [{ range, repair }] = parse('classdiagram\nA --> B').diagnostics
  assert.deepEqual([range.start, range.end, repair], [0, 12, 'Write classDiagram with a capital D.'])
})

test('a line break in a count becomes a space', () => {
  const [{ endWords }] = value(parse('classDiagram\nA "many<br>here" --> B')).edges
  assert.deepEqual(endWords, { from: 'many here' })
})

test('a comment without words is no member, and is allowed in a namespace', () => {
  const { nodes } = value(parse('classDiagram\nnamespace Shop {\n%%\nclass A {\n%%\n+int id\n}\n}'))
  assert.deepEqual(nodes.map(({ sections }) => sections.map(({ rows }) => rows.map(({ name }) => name))), [[['id']]])
})

for (const [member, expected] of [
  ['std::string name', { name: 'name', type: 'std::string' }],
  ['vector~std::string~ names', { name: 'names', type: 'vector<std::string>' }],
  ['String format = "HH:mm"', { name: 'String format = "HH:mm"' }],
  ['at: std::time', { name: 'at', type: 'std::time' }],
  ['Map~String, List~Order~~ byCustomer', { name: 'byCustomer', type: 'Map<String, List<Order>>' }],
  ['List~Map~String, int~~ rows', { name: 'rows', type: 'List<Map<String, int>>' }],
])
  test(member + ' is split into its name and type', () => {
    const [{ sections }] = value(parse('classDiagram\nclass A {\n' + member + '\n}')).nodes
    assert.deepEqual(sections[0].rows, [expected])
  })

test('a generic with angle brackets is pointed at tildes', () => {
  const [{ code, repair }] = parse('classDiagram\nclass A {\nList<String> names\n}').diagnostics
  assert.deepEqual([code, repair], ['E_UNSUPPORTED', 'Write List~String~ for List<String>.'])
})

test('a cssClass colors and renames every class in its list, with or without blanks around the commas', () => {
  for (const list of ['Box,Big', 'Box, Big', ' Box , Big ']) {
    const body = 'Box <|-- Big\ncssClass "' + list + '" hot\nclassDef hot fill:red'
    const source = 'classDiagram\n' + body
    assert.deepEqual([...value(parse(source)).styles.parts.keys()].sort(), ['Big', 'Box'], list)
    const doc = value(compileDocument('```mermaid\n' + source + '\n%%@relay 1\n```\n', { strict: true }))
    const { markdown } = value(renamePart(doc, { root: 0, view: 'diagram', id: 'Big' }, 'Crate'))
    assert.ok(markdown.includes('cssClass "' + list.replace('Big', 'Crate') + '" hot'), markdown)
  }
})

for (const member of ['+name: string', '+get(id: number): string'])
  test('Foo : ' + member + ' is told to go inside braces', () => {
    const [{ code, repair }] = parse('classDiagram\nclass Foo\nFoo : ' + member).diagnostics
    assert.deepEqual([code, repair],
      ['E_SYNTAX', 'Put a member with a colon inside braces, as in class Order { total: Money }.'])
  })

test('a field that holds a function is a field, and its type is the function', () => {
  const [{ sections }] = value(parse('classDiagram\nclass C {\n+onChange: (x: number) => void\n+go(x) int\n}')).nodes
  assert.deepEqual(sections, [
    { kind: 'fields', rows: [{ name: 'onChange', type: '(x: number) => void', visibility: 'public' }] },
    { kind: 'methods', rows: [{ name: 'go(x)', type: 'int', visibility: 'public' }] },
  ])
})

for (const member of ['Class<?> type', 'List <String> names'])
  test(member + ' is pointed at tildes', () => {
    const [{ repair }] = parse('classDiagram\nclass A {\n' + member + '\n}').diagnostics
    assert.equal(repair, 'Write List~String~ for List<String>.')
  })

test('a callback is ignored in Relay’s own words', () => {
  const [{ message, repair }] = value(parse('classDiagram\nA --> B\nclick A call f()')).warnings
  assert.deepEqual([message, repair], ['Relay ignores click callbacks.', 'Remove it, or keep it for Mermaid.'])
})

test('a class after a generic one with the same argument is renamed where it is named', () => {
  const lines = 'classDiagram\nclass Box~Item~\nclass Item\ncssClass "Box~Item~, Item" hot'
  const doc = value(compileDocument('```mermaid\n' + lines + '\n%%@relay 1\n```\n', { strict: true }))
  const { markdown } = value(renamePart(doc, { root: 0, view: 'diagram', id: 'Item' }, 'Crate'))
  assert.ok(markdown.includes('class Crate\ncssClass "Box~Item~, Crate" hot'), markdown)
})

for (const type of ['((x: number) => void) | null', '() => () => void'])
  test('a field can hold ' + type, () => {
    const [{ sections }] = value(parse('classDiagram\nclass A {\n+onChange: ' + type + '\n}')).nodes
    assert.deepEqual(sections, [{ kind: 'fields', rows: [{ name: 'onChange', type, visibility: 'public' }] }])
  })

test('a colon where a class belongs asks for the class', () => {
  for (const line of ['A --> : has', 'note for : "hello"'])
    assert.equal(parse('classDiagram\n' + line).diagnostics[0].repair, 'Put the name of a class here.', line)
})

test('a break in capitals can stand between two capitalized words', () => {
  const [{ sections: [{ rows }] }] = value(parse('classDiagram\nclass A {\n+name: First <BR/> Last\n}')).nodes
  assert.deepEqual(rows, [{ name: 'name', type: 'First Last', visibility: 'public' }])
})
