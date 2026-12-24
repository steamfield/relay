/** Reading a Mermaid ER diagram: tables, fields, links, subgraphs, limits, colors, commands and refusals. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compileDocument } from '@steamfield/relay/markdown'
import { parse, toView } from '@steamfield/relay/source'
import { source as store, view as storeView } from './er-fixtures.mjs'
import { value } from './fixtures.mjs'

const header = 'erDiagram\n'
const relay = '%%@relay 1\n'
const textAt = (source, range) => range && source.slice(range.start, range.end)
const read = (body) => value(parse(header + body))
const viewOf = (body) => value(toView(read(body)))
/** These fields of each item, as rows. */
const rows = (items, ...keys) => items.map((item) => keys.map((key) => item[key]))
const lines = (count, line) => Array.from({ length: count }, (_, index) => line(index + 1)).join('\n')
/** The rows of the first table. */
const fields = (body) => read(body).nodes[0].sections?.flatMap((section) => section.rows)
/** What a color map gives a table or a subgraph, without the places. */
const paint = (colors) => colors && [colors.fill?.color, colors.line?.color, colors.text?.color]

/** The only problem in a diagram, with the text it points at. */
function problem(body) {
  const source = header + body
  const parsed = parse(source)
  assert.equal(parsed.ok, false, source)
  assert.equal(parsed.diagnostics.length, 1)
  const [{ code, message, repair, range }] = parsed.diagnostics
  assert.ok(message && repair)
  return { code, message, repair, at: textAt(source, range), line: range.line }
}

const warningsIn = (body) =>
  read(body).warnings.map(({ code, range }) => [code, textAt(header + body, range), range.line])

test('the order store gives the complete view before layout', () => {
  assert.deepEqual(value(toView(value(parse(store)))), { ...storeView, anyDirection: true })
})

for (const [what, body, id, label] of [
  ['nothing but an ID is called that', 'order', 'order', 'order'],
  ['an ID in quotes can have a space', '"Order line"', 'Order line', 'Order line'],
  ['two aliases keeps the first', 'a["One"]\na["Two"]', 'a', 'One'],
  ['an alias below its fields has it', 'a {\nint id\n}\na["Late"]', 'a', 'Late'],
  ['an alias of blanks is called by its ID', 'a["  "]', 'a', 'a'],
  ['an alias with entities and a break has both', 'a["Order #35;1<br/>paid"]', 'a', 'Order #1\npaid'],
  ['a word for a cardinality in quotes is called that', '"one"', 'one', 'one'],
])
  test('a table with ' + what, () => {
    assert.deepEqual(rows(read(body).nodes, 'id', 'label'), [[id, label]])
  })

for (const [end, words, spellings] of [
  ['one', 'one', ['||', 'one', 'only one', '1']],
  ['maybe', 'one or none', ['|o', 'o|', 'one or zero', 'zero or one']],
  ['any', 'any number', ['}o', 'o{', 'zero or more', 'zero or many', 'many(0)', 'many', '0+']],
  ['some', 'at least one', ['}|', '|{', 'one or more', 'one or many', 'many(1)', '1+']],
])
  test('every way to write "' + words + '" gives its mark and words, at the end it is written', () => {
    // The other end differs, so words at the wrong end show.
    const [other, otherEnd, otherWords] =
      end === 'one' ? ['o|', 'maybe', 'one or none'] : ['||', 'one', 'one']
    for (const spelling of spellings) {
      const { edges } = read(`a ${spelling} to ${other} b : x\nc ${other} to ${spelling} d : x`)
      assert.deepEqual(
        rows(edges, 'ends', 'endWords'),
        [
          [{ from: end, to: otherEnd }, { from: words, to: otherWords }],
          [{ from: otherEnd, to: end }, { from: otherWords, to: words }],
        ],
        spelling,
      )
    }
  })

for (const [style, spellings] of [
  ['solid', ['--', ' to ']],
  ['dotted', ['..', '.-', '-.', ' optionally to ']],
])
  test('the line of a link is ' + style + ' for ' + spellings.join(', '), () => {
    const { edges } = read(spellings.map((line, i) => `a${i} ||${line}|| b : x`).join('\n'))
    assert.deepEqual(rows(edges, 'style'), spellings.map(() => [style]))
  })

test('an end written as u has no mark and no words, and one warning names every line with it', () => {
  const body = 'a u--o{ b : has\na u--|| c : has'
  const { edges, warnings } = read(body)
  assert.deepEqual(rows(edges, 'ends', 'endWords'), [
    [{ from: 'none', to: 'any' }, { to: 'any number' }],
    [{ from: 'none', to: 'one' }, { to: 'one' }],
  ])
  const [[code, at, line], ...more] = warningsIn(body)
  assert.deepEqual([code, line, more], ['W_IGNORED', 2, []])
  assert.ok(at.includes('u') && 'a u--o{ b : has'.includes(at), at)
  assert.match(warnings[0].message, /lines 2, 3/i)
})

test('links count per direction, and a table can link to itself', () => {
  const { edges } = read('a ||--|| b : x\nb ||--|| a : x\na ||--|| b : y\na ||--o{ a : z')
  assert.deepEqual(rows(edges, 'id', 'heavy'), ['a>b', 'b>a', 'a>b#2', 'a>a'].map((id) => [id, false]))
})

for (const [what, written, label] of [
  ['one word', 'has', 'has'],
  ['a colon and a #', '"is: # one"', 'is: # one'],
  ['entities', '"Fee #35;1 #amp; tax"', 'Fee #1 & tax'],
  ['a line break', '"paid<br/>by"', 'paid\nby'],
])
  test('link text with ' + what + ' is read whole, and its range is inside the quotes', () => {
    const body = 'a ||--|| b :  ' + written
    const [{ label: text, labelRange }] = read(body).edges
    assert.deepEqual([text, textAt(header + body, labelRange)], [label, written.replaceAll('"', '')])
  })

test('a link with empty text has none', () => {
  assert.deepEqual(rows(read('a ||--|| b : ""').edges, 'label'), [['']])
})

test('an alias points at its own text with Windows line endings too', () => {
  const source = 'erDiagram\r\na\r\nb["Order line"] {\r\n  int id\r\n}\r\n'
  const [, { labelRange }] = value(parse(source)).nodes
  assert.deepEqual([textAt(source, labelRange), labelRange.line], ['Order line', 3])
})

test('fields from two blocks are one list, around a link', () => {
  assert.deepEqual(fields('a {\nint id PK\n}\na ||--|| b : x\na {\ndate made\n}'), [
    { name: 'id', type: 'int', keys: ['primary'] },
    { name: 'made', type: 'date' },
  ])
})

test('a table with an empty block has no sections', () => {
  assert.equal(fields('a {\n}'), undefined)
})

for (const [what, row, expected] of [
  ['a size and a list in its type', 'varchar(255)[] tags', { name: 'tags', type: 'varchar(255)[]' }],
  ['a type that can be missing', 'string? middle', { name: 'middle', type: 'string?' }],
  ['a name spelled like its type', 'date date "date"', { name: 'date', type: 'date', comment: 'date' }],
  [
    'three keys in small letters',
    'int id pk, fk , uk',
    { name: 'id', type: 'int', keys: ['primary', 'foreign', 'unique'] },
  ],
  [
    'entities in its comment',
    'int nr UK "Order #35;1, or #"',
    { name: 'nr', type: 'int', keys: ['unique'], comment: 'Order #1, or #' },
  ],
])
  test('a field with ' + what + ' keeps it', () => {
    assert.deepEqual(fields('a {\n' + row + '\n}'), [expected])
  })

test('subgraphs are groups with a title or their ID, one inside another', () => {
  const body = 'subgraph shop["The shop"]\norder\nsubgraph "Back office"\nstock\nend\nend\nclient'
  const { nodes, groups } = read(body)
  assert.deepEqual(
    Object.fromEntries(groups.map(({ id, label, parent, nodes }) => [id, [label, parent, nodes]])),
    { shop: ['The shop', undefined, ['order']], 'Back office': ['Back office', 'shop', ['stock']] },
  )
  assert.deepEqual(rows(nodes, 'id', 'group'), [
    ['order', 'shop'], ['stock', 'Back office'], ['client', null],
  ])
})

for (const [what, body] of [
  ['one after another', 'subgraph g\na\nend\nsubgraph h\na\nb\nend'],
  ['one inside another', 'subgraph h\na\nb\nsubgraph g\na\nend\nend'],
])
  test('a table in two subgraphs, ' + what + ', is in the first that closes', () => {
    const { nodes } = read(body)
    assert.deepEqual(rows(nodes, 'id', 'group'), [['a', 'g'], ['b', 'h']])
  })

test('a link can end on a subgraph, which doesn’t become a table', () => {
  const { nodes, edges } = read('subgraph g\na\nend\ng ||--o{ b : has\nb }o--|| g : in')
  assert.deepEqual(rows(nodes, 'id'), [['a'], ['b']])
  assert.deepEqual(rows(edges, 'from', 'to'), [['g', 'b'], ['b', 'g']])
})

for (const [what, body, line] of [
  ['the ID of an earlier one', 'subgraph g\na\nend\nsubgraph g\nb\nend', 5],
  ['nothing in it', 'a\nsubgraph g\nend', 3],
])
  test('a subgraph with ' + what + ' is refused at its name', () => {
    const { code, at, line: row } = problem(body)
    assert.deepEqual([code, at, row], ['E_UNSUPPORTED', 'g', line])
  })

for (const [what, body, direction, anyDirection] of [
  ['without a direction goes any way that fits', 'a ||--|| b : x', 'TB', true],
  ['with a direction only in a subgraph does too', 'subgraph g\ndirection LR\na\nend', 'TB', true],
  ['that asks for TB goes down', 'direction TB\na', 'TB', undefined],
  ['with two directions follows the last', 'direction LR\na\ndirection RL', 'RL', undefined],
])
  test('a diagram ' + what, () => {
    const view = viewOf(body)
    assert.deepEqual([view.direction, view.anyDirection], [direction, anyDirection])
  })

test('a subgraph keeps its own direction unless a link crosses its edge, as in a flowchart', () => {
  const inner = 'subgraph g\ndirection LR\na ||--|| b : x\nend\n'
  assert.equal(read(inner + 'g ||--|| c : x').groups[0].direction, 'LR')
  assert.equal(read(inner + 'b ||--|| c : x').groups[0].direction, undefined)
})

test('the title, accTitle and accDescr reach the view', () => {
  const body = 'accTitle: The order store\naccDescr {\n  What the shop\n  keeps\n}\norder'
  const { title, accessible } = value(toView(value(parse('---\ntitle: Orders\n---\n' + header + body))))
  assert.equal(title, 'Orders')
  assert.deepEqual(accessible, { title: 'The order store', description: 'What the shop keeps' })
})

for (const [what, body, line, words] of [
  ['a link without text', 'a ||--o{ b\nc', 2, /:/],
  ['a table called one', 'a\none ||--o{ b : x', 3, /"one"/],
  ['a field without a name', 'a {\nstring\n}', 4, /name/],
  ['a table that never closes', 'a {\nint id', 2, /\}/],
])
  test(what + ' is Mermaid’s own error, without advice for another diagram', () => {
    const { code, message, repair, line: row } = problem(body)
    assert.deepEqual([code, row], ['E_SYNTAX', line])
    assert.match(message + ' ' + repair, words)
    assert.doesNotMatch(repair, /flowchart|sequence|state|-->/)
  })

const tables = (count) => lines(count, (n) => 't' + n)
const links = (count) => lines(count, (n) => 'a ||--|| b : x' + n)
const block = (count, from = 1) => 'a {\n' + lines(count, (n) => 'int f' + (n + from - 1)) + '\n}'
const subgraphs = (count) => lines(count, (n) => 'subgraph g' + n + '\nin' + n + '\nend')
const nested = (count) => lines(count, (n) => 'subgraph g' + n) + '\ndeep\n' + lines(count, () => 'end')
const x = 'x'.repeat(80)
const long = '😀'.repeat(80)

for (const [what, body, fits] of [
  ['30 tables', tables(30), ({ nodes }) => nodes.length === 30],
  ['60 links', links(60), ({ edges }) => edges.length === 60],
  ['16 subgraphs', subgraphs(16), ({ groups }) => groups.length === 16],
  ['four levels', nested(4), ({ groups }) => groups.length === 4],
  ['40 fields', block(40), ({ nodes: [a] }) => a.sections[0].rows.length === 40],
  [
    'a name and link text of 80 characters',
    `a["${long}"]\na ||--|| b : "${long}"`,
    ({ nodes: [a], edges: [link] }) => a.label === long && link.label === long,
  ],
  [
    'a field with a type and a name of 80 characters and a comment of 200',
    `a {\n${x} ${x} "${'c'.repeat(200)}"\n}`,
    ({ nodes: [a] }) => {
      const [{ type, name, comment }] = a.sections[0].rows
      return type === x && name === x && comment.length === 200
    },
  ],
])
  test(what + ' fit', () => {
    assert.ok(fits(read(body)))
  })

for (const [what, body, token, line] of [
  ['31 tables', tables(31), 't31', 32],
  ['61 links', links(61), 'a ||--|| b : x61', 62],
  ['17 subgraphs', subgraphs(17), 'subgraph g17', 50],
  ['five levels', nested(5), 'subgraph g5', 6],
  ['41 fields', block(41), 'int f41', 43],
  ['41 fields in two blocks', block(30) + '\n' + block(11, 31), 'int f41', 45],
])
  test(what + ' are too many, at the first one over', () => {
    const { code, at, line: row } = problem(body)
    assert.deepEqual([code, row], ['E_LIMIT', line])
    assert.ok(at.length > 1 && token.includes(at), at)
  })

for (const [what, body, token, line] of [
  ['a table’s name', `a["${long}x"]`, long + 'x', 2],
  ['a link’s text', `a ||--|| b : "${long}x"`, long + 'x', 2],
  // The type and the comment repeat an earlier text, so a search for the letters finds the wrong place.
  ['a field’s type', `a {\nint ${x}\n${x}x id\n}`, x + 'x', 4],
  ['a field’s name', `a {\nint ${x}x\n}`, x + 'x', 3],
  ['a field’s comment', `a {\nint c "c"\nint d "${'c'.repeat(201)}"\n}`, 'c'.repeat(201), 4],
])
  test(what + ' over its limit is an error at that text', () => {
    const { code, at, line: row } = problem(body)
    assert.deepEqual([code, at.replaceAll('"', ''), row], ['E_LIMIT', token, line])
  })

test('a diagram is crowded from 16 tables', () => {
  assert.deepEqual(read(tables(15)).warnings, [])
  assert.deepEqual(rows(read(tables(16)).warnings, 'code'), [['W_CROWDED']])
})

const body = 'a ||--|| b : x\nsubgraph g\nc\nend\n'
const colors = 'fill:#f4a6a0,stroke:navy,color:black'
for (const [what, source] of [
  ['class', body + 'classDef hot ' + colors + '\nclass a,g hot'],
  ['style', body + 'style a,g ' + colors],
  ['style inside a subgraph', 'subgraph h\nd\nstyle a ' + colors + '\nend\n' + body + 'style g ' + colors],
])
  test(what + ' colors a table and a subgraph, and nothing inside it', () => {
    const { styles, warnings } = read(source)
    assert.deepEqual([[...styles.parts.keys()], [...styles.groups.keys()]], [['a'], ['g']])
    assert.deepEqual(paint(styles.parts.get('a')), ['#f4a6a0', 'navy', 'black'])
    assert.deepEqual(paint(styles.groups.get('g')), ['#f4a6a0', 'navy', 'black'])
    assert.deepEqual(warnings, [])
  })

test('::: colors a table by itself, with fields and in a link', () => {
  const { styles } = read('a:::hot\nb:::hot {\nint id\n}\nc:::hot ||--|| d : x\nclassDef hot fill:red')
  assert.deepEqual([...styles.parts].map(([id, color]) => [id, color.fill.color]), [
    ['a', 'red'], ['b', 'red'], ['c', 'red'],
  ])
})

test('settings after the diagram apply, and a name with a space is in quotes', () => {
  const { path, title, summary, nodes, styles } = read(
    '"Order line":::hot ||--|| b : x\nclassDef hot fill:red\n' + relay +
      '%%@view store "The store"\n%%@summary "What the shop keeps"\n' +
      '%%@subtitle "Order line" "One thing in an order"\n%%@legend hot "Changes often"',
  )
  assert.deepEqual([path, title, summary], ['store', 'The store', 'What the shop keeps'])
  assert.deepEqual(rows(nodes, 'id', 'subtitle'), [['Order line', 'One thing in an order'], ['b', '']])
  assert.deepEqual(rows(styles.legend, 'label'), [['Changes often']])
})

// Mermaid's range for `end` reaches over the comments below it, and commands are comments.
test('settings right after the end of a subgraph apply', () => {
  assert.equal(read('subgraph g\na\nend\n' + relay + '%%@subtitle a "Paid"').nodes[0].subtitle, 'Paid')
})

test('a subtitle can have 40 characters, not the 80 of a state', () => {
  const subtitle = (count) => 'a\n' + relay + '%%@subtitle a "' + 'x'.repeat(count) + '"'
  assert.equal(read(subtitle(40)).nodes[0].subtitle.length, 40)
  assert.equal(problem(subtitle(41)).code, 'E_LIMIT')
})

for (const command of [
  '%%@step one "It moves"', '%%@send a -> b', '%%@then', '%%@poster one', '%%@state a done',
])
  test(command.split(' ')[0] + ' is an error that says where a step can go', () => {
    const { code, at, line, message, repair } = problem('a ||--|| b : x\n' + relay + command)
    assert.deepEqual([code, line], ['E_UNSUPPORTED', 4])
    assert.ok(at.length > 1 && command.includes(at), at)
    assert.match(message, /no steps/)
    assert.match(repair, /flowchart.*sequence.*state diagram/)
  })

for (const command of ['%%@kind a client', '%%@rows a b', '%%@owner a b', '%%@take'])
  test(command.split(' ')[0] + ' is an error with a sentence of its own', () => {
    const { code, at, line, message } = problem('a ||--|| b : x\n' + relay + command)
    assert.deepEqual([code, line], ['E_UNSUPPORTED', 4])
    assert.ok(at.length > 1 && command.includes(at), at)
    assert.ok(message.includes(command.split(' ')[0]), message)
    assert.doesNotMatch(message, /no steps/)
  })

for (const [what, source, at, line] of [
  ['above a statement is an error at the statement', relay + 'a', 'a', 3],
  ['between fields is an error there', 'a {\nint id\n%%@relay 1\n}', '%%@relay 1', 4],
])
  test('a command ' + what, () => {
    const found = problem(source)
    assert.deepEqual([found.code, found.at, found.line], ['E_SYNTAX', at, line])
  })

test('another kind of diagram inside a part is refused with an ER diagram among the choices', () => {
  const markdown = '```mermaid\nflowchart LR\nmermaid pay["Payments"] {\njourney\ntitle Day\n}\n%%@relay 1\n```\n'
  const { diagnostics } = value(compileDocument(markdown))
  assert.deepEqual(rows(diagnostics, 'code'), [['E_UNSUPPORTED']])
  assert.match(diagnostics[0].repair, /erDiagram/)
})

test('every place that names a table or a subgraph is listed in source order, with its quotes', () => {
  const source =
    '"a b"["a"] {\nint a "a"\n}\na:::a ||--o{ "a b" : a\nsubgraph g["a"]\na\nend\nclass g,a a\n' +
    'style a fill:red\nclassDef a fill:red\n' + relay + '%%@subtitle "a b" "a"'
  assert.deepEqual(
    read(source).mentions.map(({ id, range }) => [
      id, textAt(header + source, range), range.line, range.column,
    ]),
    [
      ['a b', '"a b"', 2, 1], ['a', 'a', 5, 1], ['a b', '"a b"', 5, 14], ['g', 'g', 6, 10], ['a', 'a', 7, 1],
      ['g', 'g', 9, 7], ['a', 'a', 9, 9], ['a', 'a', 10, 7], ['a b', '"a b"', 13, 13],
    ],
  )
})
