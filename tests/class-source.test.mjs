/** Reading a Mermaid class diagram: classes, members, links, notes, namespaces, limits and refusals. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compileDocument } from 'relay-diagrams/markdown'
import { parse, toView } from 'relay-diagrams/source'
import { source as orderCode, view as orderView } from './class-fixtures.mjs'
import { value } from './fixtures.mjs'

const header = 'classDiagram\n'
const relay = '%%@relay 1\n'
const textAt = (source, range) => range && source.slice(range.start, range.end)
const read = (body) => value(parse(header + body))
const viewOf = (body) => value(toView(read(body)))
/** These fields of each item, as rows. */
const rows = (items, ...keys) => items.map((item) => keys.map((key) => item[key]))
const lines = (count, line) => Array.from({ length: count }, (_, index) => line(index + 1)).join('\n')
/** The sections of a class with these lines in its braces. */
const sections = (...members) => read('class A {\n' + members.join('\n') + '\n}').nodes[0].sections
const notesIn = ({ nodes }) => nodes.filter(({ shape }) => shape === 'note')
/** The classes with colors: fill, line and text, without the places. */
const painting = ({ parts }) =>
  [...parts].map(([id, { fill, line, text }]) => [id, [fill?.color, line?.color, text?.color]])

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

test('the order code gives the complete view before layout', () => {
  assert.deepEqual(value(toView(value(parse(orderCode)))), { ...orderView, anyDirection: true })
})

for (const [what, body, id, label] of [
  ['nothing but an ID is called that', 'class Order', 'Order', 'Order'],
  ['the ID class is called that', 'class class', 'class', 'class'],
  ['an ID in backticks can have a space', 'class `Order line`', 'Order line', 'Order line'],
  ['a generic type has it in angle brackets', 'class Box~Item~', 'Box', 'Box<Item>'],
  ['a generic type and backticks has both', 'class `Gift box`~Item~', 'Gift box', 'Gift box<Item>'],
  ['two names keeps the last', 'class A["One"]\nclass A["Two"]', 'A', 'Two'],
  ['a name of blanks is called by its ID', 'class A["  "]', 'A', 'A'],
  ['entities and breaks has both', 'class A["Order #35;1<br/>is\\npaid"]', 'A', 'Order #1\nis\npaid'],
])
  test('a class with ' + what, () => {
    assert.deepEqual(rows(read(body).nodes, 'id', 'label'), [[id, label]])
  })

test('a class’s name points at its text inside the quotes', () => {
  const body = 'class Two\nclass One["Two"]'
  const [, { labelRange }] = read(body).nodes
  assert.deepEqual([textAt(header + body, labelRange), labelRange.line, labelRange.column], ['Two', 3, 12])
})

test('a class with a generic type is the same class in links, members, notes and colors', () => {
  const { nodes, edges, styles } = read(
    'class Box~Item~\nBox~Item~ --> Shop\nBox~Item~ : size\nnote for Box~Item~ "Heavy"\n' +
      'cssClass "Box~Item~" hot\nclassDef hot fill:red',
  )
  assert.deepEqual(rows(nodes, 'id', 'label', 'attached'), [
    ['Box', 'Box<Item>', undefined], ['Shop', 'Shop', undefined], ['note 1', 'Heavy', 'Box'],
  ])
  assert.deepEqual(rows(edges, 'from', 'to'), [['Box', 'Shop']])
  assert.deepEqual(nodes[0].sections, [{ kind: 'fields', rows: [{ name: 'size' }] }])
  assert.deepEqual([...styles.parts.keys()], ['Box'])
})

for (const [what, member, expected] of [
  ['TypeScript: a name and a type', '+name: string', { name: 'name', type: 'string', visibility: 'public' }],
  ['TypeScript: a modifier', 'readonly id: string', { name: 'readonly id', type: 'string' }],
  ['TypeScript: a type with blanks', 'owner: User | null', { name: 'owner', type: 'User | null' }],
  ['TypeScript: no blanks', '-id:number', { name: 'id', type: 'number', visibility: 'private' }],
  ['Java: a type and a name', '#String email', { name: 'email', type: 'String', visibility: 'protected' }],
  ['Java: modifiers', 'private final String name', { name: 'name', type: 'private final String' }],
  ['Java: a list', '-List~int~ xs', { name: 'xs', type: 'List<int>', visibility: 'private' }],
  ['Java: a map', 'Map~String, Integer~ stock', { name: 'stock', type: 'Map<String, Integer>' }],
  ['Java: a list of lists', 'List~List~int~~ grid', { name: 'grid', type: 'List<List<int>>' }],
  ['Java: a constant', '+int MAX$', { name: 'MAX', type: 'int', visibility: 'public', static: true }],
  ['C#: a type that can be missing', '~decimal? fee',
    { name: 'fee', type: 'decimal?', visibility: 'package' }],
  ['C#: an array', 'string[] tags', { name: 'tags', type: 'string[]' }],
  ['C#: abstract', '+string Name*', { name: 'Name', type: 'string', visibility: 'public', abstract: true }],
  ['Python: brackets with a comma', 'stock: dict[str, int]', { name: 'stock', type: 'dict[str, int]' }],
  // The type comes first when there is no colon, so Go's order reads the wrong way round.
  ['Go: a name first', 'Items []Item', { name: '[]Item', type: 'Items' }],
  ['a value of an enumeration', 'PAID', { name: 'PAID' }],
  ['entities', '#35;1: int', { name: '#1', type: 'int' }],
  // Splitting these gives a column with nothing a reader could use.
  ['a value and no colon', 'int count = 0', { name: 'int count = 0' }],
  ['only a mark', '+', { name: '+' }],
])
  test('a field written with ' + what + ', is split into its name and type', () => {
    assert.deepEqual(sections(member), [{ kind: 'fields', rows: [expected] }])
  })

for (const [what, member, expected] of [
  ['TypeScript: a colon before what it returns', 'find(id: string): Promise~User~',
    { name: 'find(id: string)', type: 'Promise<User>' }],
  ['Python: an arrow before what it returns', 'pay(self, amount: float) -> Receipt',
    { name: 'pay(self, amount: float)', type: 'Receipt' }],
  ['Go: a type after it', '+Total() Money', { name: 'Total()', type: 'Money', visibility: 'public' }],
  ['Java: a generic parameter', '-sum(List~int~ xs) int',
    { name: 'sum(List<int> xs)', type: 'int', visibility: 'private' }],
  // Mermaid splits a method, and it reads a type only after the parentheses.
  ['C#: a type before it', 'Receipt Pay(decimal amount)', { name: 'Receipt Pay(decimal amount)' }],
  ['a mark for abstract after its type', '#go(int a, b) bool*',
    { name: 'go(int a, b)', type: 'bool', visibility: 'protected', abstract: true }],
  ['a mark for static before its type', 'next()$ String', { name: 'next()', type: 'String', static: true }],
  ['a blank after its mark', '+ pay()', { name: 'pay()', visibility: 'public' }],
  ['a call in a default value', 'pay(at = now()) int', { name: 'pay(at = now())', type: 'int' }],
  ['a parenthesis in a default value', 'pay(end = ")") int', { name: 'pay(end = ")")', type: 'int' }],
])
  test('a method written with ' + what + ', keeps its parameters and has its type apart', () => {
    assert.deepEqual(sections(member), [{ kind: 'methods', rows: [expected] }])
  })

test('members from braces and from lines are two lists, fields first, in the order written', () => {
  const { nodes } = read('class A {\ngo()\nint x\n}\nA : stop()\nclass A {\nint y\n}\nA --> B')
  assert.deepEqual(rows(nodes, 'id', 'shape', 'sections'), [
    ['A', 'square', [
      { kind: 'fields', rows: [{ name: 'x', type: 'int' }, { name: 'y', type: 'int' }] },
      { kind: 'methods', rows: [{ name: 'go()' }, { name: 'stop()' }] },
    ]],
    ['B', 'square', undefined],
  ])
})

test('annotations are the subtitle, joined with a comma, wherever they are written', () => {
  const { nodes } = read(
    'class A <<interface>>\n<<service>> A\nclass A {\n<<one of many>>\nint x\n}\n' +
      'class B {\n<<enumeration>>\n}',
  )
  assert.deepEqual(rows(nodes, 'id', 'subtitle'), [
    ['A', 'interface, service, one of many'], ['B', 'enumeration'],
  ])
  assert.deepEqual(nodes[0].sections, [{ kind: 'fields', rows: [{ name: 'x', type: 'int' }] }])
})

for (const [words, style, end, left, right] of [
  ['is a kind of', 'solid', 'triangle', '<|--', '--|>'],
  ['acts as', 'dotted', 'triangle', '<|..', '..|>'],
  ['is part of', 'solid', 'diamond', '*--', '--*'],
  ['is part of', 'dotted', 'diamond', '*..', '..*'],
  ['belongs to', 'solid', 'hollow-diamond', 'o--', '--o'],
  ['belongs to', 'dotted', 'hollow-diamond', 'o..', '..o'],
  ['knows about', 'solid', 'open', '<--', '-->'],
  ['uses', 'dotted', 'open', '<..', '..>'],
  ['is linked to', 'solid', 'none', '--', '--'],
  ['is related to', 'dotted', 'none', '..', '..'],
])
  test(`${left} and ${right} say “${words}” and have the mark where it is written`, () => {
    const { edges } = read(`A ${left} B\nC ${right} D`)
    assert.deepEqual(rows(edges, 'from', 'to', 'ends', 'style', 'label', 'relation', 'endWords'), [
      ['A', 'B', { from: end, to: 'none' }, style, words, true, undefined],
      ['C', 'D', { from: 'none', to: end }, style, words, true, undefined],
    ])
  })

test('marks at both ends stay, and Relay adds no words', () => {
  const { edges } = read('A <|--* B\nA <..> B\nA o--o B : swaps')
  assert.deepEqual(rows(edges, 'ends', 'label', 'relation'), [
    [{ from: 'triangle', to: 'diamond' }, '', undefined],
    [{ from: 'open', to: 'open' }, '', undefined],
    [{ from: 'hollow-diamond', to: 'hollow-diamond' }, 'swaps', undefined],
  ])
})

test('the author’s text replaces Relay’s words, with its breaks and entities', () => {
  const body = 'A <|-- B : is made by\\nteam #35;1'
  const [{ label, relation, labelRange }] = read(body).edges
  assert.deepEqual([label, relation], ['is made by\nteam #1', undefined])
  assert.equal(textAt(header + body, labelRange), 'is made by\\nteam #35;1')
})

for (const [written, words] of [
  ['1', 'one'], ['0..1', 'one or none'], ['*', 'any number'], ['0..*', 'any number'],
  ['1..*', 'at least one'], ['n', 'n'], ['many', 'many'], ['2..5', '2..5'],
])
  test('"' + written + '" at an end of a link says “' + words + '” at that end', () => {
    const { edges } = read(`A "${written}" --> B\nA --> "${written}" B\nA "${written}" --> "7" B`)
    assert.deepEqual(rows(edges, 'endWords'), [
      [{ from: words }], [{ to: words }], [{ from: words, to: '7' }],
    ])
  })

test('blanks in the quotes at an end give no words', () => {
  const { edges } = read('A "  " --> "1" B\nA " " --> B')
  assert.deepEqual(rows(edges, 'endWords'), [[{ to: 'one' }], [undefined]])
})

test('links count per direction, and a class can link to itself', () => {
  const { edges } = read('A --> B\nB --> A\nA ..> B\nA --> A')
  assert.deepEqual(rows(edges, 'id', 'heavy'), ['A>B', 'B>A', 'A>B#2', 'A>A'].map((id) => [id, false]))
})

test('each () is a small part of its own with a plain link, also when a class has its name', () => {
  const { nodes, edges } = read('bar ()-- Foo\nFoo --() bar\nbar ()-- Foo : opens\nclass bar')
  assert.deepEqual(
    Object.fromEntries(nodes.map(({ id, label, shape, sections }) => [id, [label, shape, sections]])),
    {
      Foo: ['Foo', 'square', undefined], bar: ['bar', 'square', undefined],
      'interface 1': ['bar', 'round', undefined], 'interface 2': ['bar', 'round', undefined],
      'interface 3': ['bar', 'round', undefined],
    },
  )
  const plain = { from: 'none', to: 'none' }
  assert.deepEqual(rows(edges, 'from', 'to', 'ends', 'label', 'relation'), [
    ['interface 1', 'Foo', plain, 'is linked to', true],
    ['Foo', 'interface 2', plain, 'is linked to', true],
    ['interface 3', 'Foo', plain, 'opens', undefined],
  ])
})

test('a note for a class is attached to it, before it is declared too, and a free one stands alone', () => {
  const view = read('note for A "Two\\nlines"\nnote "About<br>it #35;1"\nclass A')
  assert.deepEqual(rows(notesIn(view), 'id', 'label', 'attached'), [
    ['note 1', 'Two\nlines', 'A'], ['note 2', 'About\nit #1', undefined],
  ])
  assert.deepEqual(view.edges, [])
})

test('a note for a class nobody declared is an error at its name', () => {
  const { code, at, line } = problem('class A\nnote for B "Where?"')
  assert.deepEqual([code, at, line], ['E_REFERENCE', 'B', 3])
})

// A class can't be called `note 1`, because Mermaid reads the keyword even in backticks.
test('a class called interface 1 is refused at its name when Relay needs that ID', () => {
  const { code, at, line } = problem('class `interface 1`\nbar ()-- `interface 1`')
  assert.deepEqual([code, at.replaceAll('`', ''), line], ['E_UNSUPPORTED', 'interface 1', 2])
})

const groupsIn = ({ groups }) =>
  Object.fromEntries(groups.map(({ id, label, parent, nodes }) => [id, [label, parent, nodes]]))

test('a namespace with dots and one inside another are groups in groups, each with its last name', () => {
  const view = read(
    'namespace Shop.Orders {\nclass Order\nnamespace Lines.Old["Old lines"] {\nclass Line\nnote "Kept"\n}\n}',
  )
  assert.deepEqual(groupsIn(view), {
    Shop: ['Shop', undefined, []],
    'Shop.Orders': ['Orders', 'Shop', ['Order']],
    'Shop.Orders.Lines': ['Lines', 'Shop.Orders', []],
    'Shop.Orders.Lines.Old': ['Old lines', 'Shop.Orders.Lines', ['Line', 'note 1']],
  })
})

test('a namespace opened twice is one group, and a class stays in it when it is named outside', () => {
  const view = read('namespace N {\nclass A\n}\nclass A\nA --> C\nnamespace N {\nclass B\n}')
  assert.deepEqual(groupsIn(view), { N: ['N', undefined, ['A', 'B']] })
  assert.deepEqual(rows(view.nodes, 'id', 'group'), [['A', 'N'], ['C', null], ['B', 'N']])
})

test('a class in two namespaces is in the last, and a namespace it leaves empty is refused', () => {
  const first = (more) => `namespace N {\nclass A\n${more}}\nnamespace M {\nclass A\n}`
  assert.deepEqual(groupsIn(read(first('class B\n'))), {
    N: ['N', undefined, ['B']], M: ['M', undefined, ['A']],
  })
  const { code, at, line } = problem(first(''))
  assert.deepEqual([code, at, line], ['E_UNSUPPORTED', 'N', 2])
})

for (const [what, body, direction, anyDirection] of [
  ['without a direction goes any way that fits', 'A --> B', 'TB', true],
  ['that asks for TB goes down', 'direction TB\nA --> B', 'TB', undefined],
  ['with two directions follows the last', 'direction LR\nA --> B\ndirection RL', 'RL', undefined],
])
  test('a diagram ' + what, () => {
    const view = viewOf(body)
    assert.deepEqual([view.direction, view.anyDirection], [direction, anyDirection])
  })

test('classDiagram-v2 is read the same, with its title, accTitle and accDescr', () => {
  const body = 'accTitle: The order code\naccDescr {\n  What the shop\n  runs\n}\nclass Order'
  const { type, title, accessible } = value(
    toView(value(parse('---\ntitle: Orders\n---\nclassDiagram-v2\n' + body))),
  )
  assert.deepEqual([type, title], ['class', 'Orders'])
  assert.deepEqual(accessible, { title: 'The order code', description: 'What the shop runs' })
})

for (const [what, body, at, line, repair] of [
  ['a class that never closes', 'class A {\nint x', '{', 2, /\}/],
  ['a link inside a namespace', 'namespace N {\nclass A\nA --> B\n}', 'A', 4, /after the namespace/],
  ['a namespace with nothing in it', 'class A\nnamespace N {\n}', '}', 4, /./],
  ['an annotation for a class nobody declared', 'class A\n<<interface>> B', 'B', 3, /./],
])
  test(what + ' is Mermaid’s own error, without advice for another diagram', () => {
    const found = problem(body)
    assert.deepEqual([found.code, found.at, found.line], ['E_SYNTAX', at, line])
    assert.match(found.repair, repair)
    assert.doesNotMatch(found.repair, /flowchart|sequence|state diagram|table/)
  })

const classes = (count) => lines(count, (n) => 'class C' + n)
const links = (count) => lines(count, (n) => 'A --> B : x' + n)
const block = (count, from = 1) => 'class A {\n' + lines(count, (n) => 'int f' + (n + from - 1)) + '\n}'
const namespaces = (count) => lines(count, (n) => 'namespace g' + n + ' {\nclass in' + n + '\n}')
const extras = (notes) => lines(10, (n) => 'bar ()-- C' + n) + '\n' + lines(notes, (n) => `note "Note ${n}"`)
const x = 'x'.repeat(80)

for (const [what, body, fits] of [
  [
    '30 classes with 20 notes and interfaces',
    classes(30) + '\n' + extras(10),
    ({ nodes }) => nodes.length === 50,
  ],
  ['60 links', links(60), ({ edges }) => edges.length === 60],
  ['16 namespaces', namespaces(16), ({ groups }) => groups.length === 16],
  ['four levels', 'namespace a.b {\nnamespace c.d {\nclass A\n}\n}', ({ groups }) => groups.length === 4],
  [
    '40 members',
    block(20) + '\n' + lines(20, (n) => 'A : go' + n + '()'),
    ({ nodes: [{ sections }] }) => sections.every(({ rows }) => rows.length === 20),
  ],
  [
    'a name and link text of 80 characters, a number of 40 and a note of 200',
    `class A["${x}"]\nA "${'n'.repeat(40)}" --> B : ${x}\nnote "${'t'.repeat(200)}"`,
    ({ nodes, edges: [link] }) =>
      nodes[0].label === x && nodes[2].label.length === 200 &&
      link.label === x && link.endWords.from.length === 40,
  ],
  [
    'a member with a type and a name of 80 characters',
    `class A {\n${x} ${x}\n}`,
    ({ nodes: [{ sections: [{ rows: [row] }] }] }) => row.type === x && row.name === x,
  ],
])
  test(what + ' fit', () => {
    assert.ok(fits(read(body)))
  })

for (const [what, body, token, line] of [
  ['31 classes', classes(31), 'class C31', 32],
  ['21 notes and interfaces', classes(10) + '\n' + extras(11), 'note "Note 11"', 32],
  ['61 links', links(61), 'A --> B : x61', 62],
  ['17 namespaces', namespaces(17), 'namespace g17 {', 50],
  ['five levels', 'namespace a.b {\nnamespace c.d.e {\nclass A\n}\n}', 'namespace c.d.e {', 3],
  ['41 members in two blocks', block(30) + '\n' + block(11, 31), 'int f41', 45],
  ['a name of 81 characters', `class A["${x}y"]`, `"${x}y"`, 2],
  ['link text of 81 characters', `A --> B : ${x}y`, `A --> B : ${x}y`, 2],
  ['a number of 41 characters', `A "${'n'.repeat(41)}" --> B`, `"${'n'.repeat(41)}"`, 2],
  ['a note of 201 characters', `class A\nnote "${'t'.repeat(201)}"`, `"${'t'.repeat(201)}"`, 3],
  ['a member’s type of 81 characters', `class A {\nint x\n${x}y id\n}`, x + 'y id', 4],
  ['a method of 81 characters', `class A {\nint x\n${x.slice(1)}()\n}`, x.slice(1) + '()', 4],
])
  test(what + ' over the limit is an error at the first one too many', () => {
    const { code, at, line: row } = problem(body)
    assert.deepEqual([code, row], ['E_LIMIT', line])
    assert.ok(at && token.includes(at), at)
  })

test('a diagram is crowded from 16 classes, and notes and interfaces don’t count', () => {
  assert.deepEqual(read(classes(15) + '\n' + extras(10)).warnings, [])
  assert.deepEqual(rows(read(classes(16)).warnings, 'code'), [['W_CROWDED']])
})

const colors = 'fill:#f4a6a0,stroke:navy,color:black'
for (const [what, body] of [
  ['cssClass', `class A\nclass B\nclass C\nclassDef hot ${colors}\ncssClass "A,B" hot`],
  [':::', `class A:::hot\nclass B:::hot {\nint x\n}\nclass C\nclassDef hot ${colors}`],
  ['style', `class A\nclass B\nclass C\nstyle A ${colors}\nstyle B ${colors}`],
])
  test(what + ' colors the classes it names', () => {
    const { styles, warnings } = read(body)
    const painted = ['#f4a6a0', 'navy', 'black']
    assert.deepEqual(painting(styles), [['A', painted], ['B', painted]])
    assert.deepEqual(warnings, [])
  })

test('the classes Mermaid gives every class itself are no colors, and need no legend', () => {
  // Mermaid's own model gives A this color, because the letters of `fa` are in `default`.
  const { styles, notes, warnings } = read(
    'class A\nlink A "/a"\nclass B:::fa\nclassDef fa fill:red\n' + relay + '%%@legend fa "Costs money"',
  )
  assert.deepEqual(painting(styles), [['B', ['red', undefined, undefined]]])
  assert.deepEqual([rows(styles.legend, 'label'), notes, warnings], [[['Costs money']], [], []])
})

test('classDef default colors every class', () => {
  const { styles } = read('class A\nclass B\nclassDef default fill:red')
  const red = ['red', undefined, undefined]
  assert.deepEqual(painting(styles), [['A', red], ['B', red]])
})

test('link and click href give a class a web link', () => {
  const { nodes, warnings } = read(
    'class A\nclass B\nclass C\nlink A "https://example.org/a" "Open" _self\nclick B href "/guide#35;b"',
  )
  assert.deepEqual(rows(nodes, 'id', 'href'), [
    ['A', 'https://example.org/a'], ['B', '/guide#b'], ['C', undefined],
  ])
  assert.deepEqual(warnings, [])
})

for (const [what, statement, code, at] of [
  ['to a script', 'link A "javascript:alert(1)"', 'E_UNSUPPORTED', 'javascript:alert(1)'],
  ['on a class nobody declared', 'click B href "/b"', 'E_REFERENCE', 'B'],
])
  test('a web link ' + what + ' is an error', () => {
    const found = problem('class A\n' + statement)
    assert.deepEqual([found.code, found.at, found.line], [code, at, 3])
  })

test('callbacks do nothing, and one warning says so at the first', () => {
  const body = 'class A\ncallback A "open"\nclick A call close()'
  assert.equal(read(body).nodes[0].href, undefined)
  const [[code, at, line], ...more] = warningsIn(body)
  assert.deepEqual([code, line, more], ['W_IGNORED', 3, []])
  assert.ok(at && 'callback A "open"'.includes(at), at)
})

test('settings after the diagram apply, and a name with a space is in quotes', () => {
  const { path, title, summary, nodes } = read(
    'class `Order line`\nnamespace N {\nclass B\n}\n' + relay +
      '%%@view code "The code"\n%%@summary "What the shop runs"\n%%@subtitle "Order line" "One thing"',
  )
  assert.deepEqual([path, title, summary], ['code', 'The code', 'What the shop runs'])
  assert.deepEqual(rows(nodes, 'id', 'subtitle'), [['Order line', 'One thing'], ['B', '']])
})

for (const command of [
  '%%@step one "It moves"', '%%@send A -> B', '%%@state A done', '%%@kind A client', '%%@rows A B',
])
  test(command.split(' ')[0] + ' in a class diagram is an error with a sentence of its own', () => {
    const { code, at, line, message } = problem('A --> B\n' + relay + command)
    assert.deepEqual([code, line], ['E_UNSUPPORTED', 4])
    assert.ok(at.length > 1 && command.includes(at), at)
    assert.equal(/no steps/.test(message), /step|send|state/.test(command), message)
  })

for (const [what, body, at, line] of [
  ['above a statement is an error at the statement', relay + 'class A', 'class A', 3],
  ['between members is an error there', 'class A {\nint x\n%%@relay 1\n}', '%%@relay 1', 4],
])
  test('a command ' + what, () => {
    const found = problem(body)
    assert.deepEqual([found.code, found.at, found.line], ['E_SYNTAX', at, line])
  })

test('another kind of diagram inside a part is refused with a class diagram among the choices', () => {
  const markdown = '```mermaid\nflowchart LR\nmermaid pay["Payments"] {\nmindmap\nroot\n}\n%%@relay 1\n```\n'
  const { diagnostics } = value(compileDocument(markdown))
  assert.deepEqual(rows(diagnostics, 'code'), [['E_UNSUPPORTED']])
  assert.match(diagnostics[0].repair, /classDiagram/)
})

test('every place that names a class or a namespace is listed in source order, and no other text', () => {
  const body =
    'class a~a~["a"]:::a {\na a\n}\na : a a\n`b c`~a~ "a" --> "b c" a~a~ : a\na ()-- a\nnote for a "a"\n' +
    '<<a>> a\ncssClass "b c,a" a\nstyle a fill:red\nclassDef a fill:red\nlink a "a"\n' +
    'namespace n["a"] {\nclass a\n}\n' + relay + '%%@subtitle "b c" "a"'
  const mentions = read(body).mentions.filter(({ id }) => id !== 'interface 1')
  assert.deepEqual(
    mentions.map(({ id, range }) => [id, textAt(header + body, range), range.line, range.column]),
    [
      ['a', 'a', 2, 7], ['a', 'a', 5, 1], ['b c', '`b c`', 6, 1], ['a', 'a', 6, 24], ['a', 'a', 7, 8],
      ['a', 'a', 8, 10], ['a', 'a', 9, 7], ['b c', 'b c', 10, 11], ['a', 'a', 10, 15], ['a', 'a', 11, 7],
      ['a', 'a', 13, 6], ['n', 'n', 14, 11], ['a', 'a', 15, 7], ['b c', '"b c"', 18, 13],
    ],
  )
})
