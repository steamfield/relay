/** Reading a state diagram’s regions, notes, colors and web links, and `accTitle` in a flowchart. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parse, toView } from 'relay-diagrams/source'
import { value } from './fixtures.mjs'
import { source as order, view as orderView } from './state-regions-fixtures.mjs'

const header = 'stateDiagram-v2\n'
const textAt = (source, range) => source.slice(range.start, range.end)
const read = (body) => value(parse(header + body))
/** These fields of each item, as rows. */
const rows = (items, ...keys) => items.map((item) => keys.map((key) => item[key]))
const groupOf = ({ nodes }) => Object.fromEntries(rows(nodes, 'id', 'group'))
const notesIn = ({ nodes }) => nodes.filter(({ shape }) => shape === 'note')
const lines = (count, line) => Array.from({ length: count }, (_, index) => line(index + 1)).join('\n')
/** What a color map gives a state or a composite state, without the places. */
const paint = (colors) => colors && [colors.fill?.color, colors.line?.color, colors.text?.color]

/** The only problem in a diagram: its code, the text it points at, and the line. */
function problem(body, first = header) {
  const source = first + body
  const parsed = parse(source)
  assert.equal(parsed.ok, false, source)
  assert.equal(parsed.diagnostics.length, 1)
  const [{ code, severity, message, repair, range }] = parsed.diagnostics
  assert.ok(message && repair)
  assert.equal(severity, 'error')
  return [code, textAt(source, range), range.line]
}

const warningsIn = (body) =>
  read(body).warnings.map(({ code, range }) => [code, textAt(header + body, range), range.line])

test('the order with two regions and two notes gives the complete view before layout', () => {
  assert.deepEqual(value(toView(value(parse(order)))), orderView)
})

const regions = ({ groups }) =>
  rows(groups.filter(({ region }) => region), 'id', 'label', 'parent', 'nodes', 'region')

test('each region says which of how many it is, and has a start and an end of its own', () => {
  const view = read('state A {\n[*] --> x\nx --> [*]\n--\n[*] --> y\ny --> [*]\n--\nz\n}')
  assert.deepEqual(regions(view), [
    ['A region 1', 'Together, 1 of 3', 'A', ['start of A 1', 'x', 'end of A 1'], { index: 1, count: 3 }],
    ['A region 2', 'Together, 2 of 3', 'A', ['start of A 2', 'y', 'end of A 2'], { index: 2, count: 3 }],
    ['A region 3', 'Together, 3 of 3', 'A', ['z'], { index: 3, count: 3 }],
  ])
  assert.deepEqual(rows(view.groups.filter(({ region }) => !region), 'id', 'nodes'), [['A', []]])
  assert.deepEqual(rows(view.edges, 'from', 'to'), [
    ['start of A 1', 'x'],
    ['x', 'end of A 1'],
    ['start of A 2', 'y'],
    ['y', 'end of A 2'],
  ])
})

test('a composite state with regions can stand in a region of another', () => {
  const view = read('state A {\na\n--\nstate B {\n[*] --> b\n--\nc\n}\n}')
  assert.deepEqual(Object.fromEntries(rows(view.groups, 'id', 'parent')), {
    A: undefined, 'A region 1': 'A', 'A region 2': 'A',
    B: 'A region 2', 'B region 1': 'B', 'B region 2': 'B',
  })
  assert.deepEqual(groupOf(view), {
    a: 'A region 1', 'start of B 1': 'B region 1', b: 'B region 1', c: 'B region 2',
  })
})

for (const [what, body] of [
  ['in the middle', 'state A {\n[*] --> a\n--\n%% nothing yet\n--\n[*] --> b\n}'],
  ['at the top', 'state A {\n%% nothing yet\n--\n[*] --> a\n--\n[*] --> b\n}'],
])
  test('a region with only a comment ' + what + ' is dropped, and the others are counted without it', () => {
    const view = read(body)
    assert.deepEqual(rows(regions(view), 0, 1), [
      ['A region 1', 'Together, 1 of 2'],
      ['A region 2', 'Together, 2 of 2'],
    ])
    assert.deepEqual(groupOf(view), {
      'start of A 1': 'A region 1', a: 'A region 1', 'start of A 2': 'A region 2', b: 'A region 2',
    })
  })

test('a composite state with only a comment after its line has no regions, and a warning says so', () => {
  const body = 'state A {\n[*] --> a\n--\n%% nothing yet\n}'
  const { groups } = read(body)
  assert.deepEqual(rows(groups, 'id', 'nodes', 'region'), [['A', ['start of A', 'a'], undefined]])
  assert.deepEqual(warningsIn(body), [['W_IGNORED', '--', 4]])
})

test('links go into regions, out of them, between them and to the composite state around them', () => {
  const view = read(
    'state split <<fork>>\nstate meet <<join>>\nsplit --> x\nsplit --> y\n' +
      'state A {\nx\n--\ny\n}\nx --> y : after\nx --> meet\ny --> meet\nmeet --> A : again',
  )
  assert.deepEqual(rows(view.edges, 'from', 'to', 'label'), [
    ['split', 'x', ''],
    ['split', 'y', ''],
    ['x', 'y', 'after'],
    ['x', 'meet', ''],
    ['y', 'meet', ''],
    ['meet', 'A', 'again'],
  ])
  assert.deepEqual(groupOf(view), { split: null, meet: null, x: 'A region 1', y: 'A region 2' })
})

test('a composite state can link to itself', () => {
  const { edges, groups } = read('A --> A : again\nstate A {\nx\n}')
  assert.deepEqual(rows(edges, 'id', 'from', 'to', 'label'), [['A>A', 'A', 'A', 'again']])
  assert.deepEqual(rows(groups, 'id', 'nodes'), [['A', ['x']]])
})

const pair = (n) => 'state P' + n + ' {\na' + n + '\n--\nb' + n + '\n}'

test('regions count toward the 16 groups and the four levels', () => {
  assert.equal(read(lines(5, pair) + '\nstate Last {\nz\n}').groups.length, 16)
  const over = lines(5, pair) + '\nstate Last {\nz\n}\nstate More {\nm\n}'
  assert.deepEqual(problem(over), ['E_LIMIT', 'More', 30])
  const nested = (inner) => 'state A {\na\n--\nstate B {\nb\n--\n' + inner + '\n}\n}'
  assert.equal(read(nested('c')).groups.length, 6)
  assert.deepEqual(problem(nested('state C {\nc\n}')), ['E_LIMIT', 'C', 8])
})

for (const [what, body, label] of [
  ['one line', 'note right of a : Can be cancelled', 'Can be cancelled'],
  ['several lines', 'note left of a\n  Can be\n  free\n\n  for all\nend note', 'Can be\nfree\nfor all'],
  ['breaks and entities', 'note right of a : Order #35;1<br/>is paid', 'Order #1\nis paid'],
])
  test('a note in ' + what + ' is attached to its state', () => {
    const [note] = notesIn(read('a --> b\n' + body))
    assert.deepEqual(rows([note], 'id', 'label', 'attached', 'group'), [['note 1', label, 'a', null]])
  })

test('notes are counted in source order, two on one state included, and add no link', () => {
  const view = read('a --> b\nnote right of b : One\nnote left of a : Two\nnote right of b : Three')
  assert.deepEqual(rows(notesIn(view), 'id', 'attached', 'label'), [
    ['note 1', 'b', 'One'],
    ['note 2', 'a', 'Two'],
    ['note 3', 'b', 'Three'],
  ])
  assert.deepEqual(rows(view.edges, 'from', 'to'), [['a', 'b']])
})

test('a note is in the group of its state, and in the composite state it is about', () => {
  const view = read('state A {\nx\n--\ny\nnote right of y : Inside\n}\nnote right of A : About it all')
  assert.deepEqual(rows(notesIn(view), 'attached', 'group'), [['y', 'A region 2'], ['A', 'A']])
  assert.deepEqual(rows(view.groups, 'id', 'nodes'), [
    ['A', ['note 2']],
    ['A region 1', ['x']],
    ['A region 2', ['y', 'note 1']],
  ])
})

// Mermaid's model has this state, and four of its own cases rely on it.
test('a note about a state nothing else names makes that state', () => {
  const view = read('a --> b\nnote right of c : Not linked yet')
  assert.deepEqual(rows(view.nodes, 'id', 'mark', 'attached'), [
    ['a', undefined, undefined],
    ['b', undefined, undefined],
    ['c', undefined, undefined],
    ['note 1', undefined, 'c'],
  ])
})

for (const [what, body, at, line] of [
  ['a choice', 'state c <<choice>>\na --> c\nnote right of c : Paid?', 'c', 4],
  ['a start', '[*] --> a\nnote right of [*] : Here', '[*]', 3],
])
  test('a note on ' + what + ' is refused at the mark', () => {
    assert.deepEqual(problem(body), ['E_UNSUPPORTED', at, line])
  })

test('a note that never ends is Mermaid’s own error', () => {
  assert.deepEqual(problem('a --> b\nnote right of a\nCan be cancelled'), ['E_SYNTAX', 'note', 3])
})

test('a note can have 200 characters', () => {
  const body = (count) => 'a --> b\nnote right of a : ' + 'x'.repeat(count)
  assert.equal(notesIn(read(body(200)))[0].label.length, 200)
  const [code, at, line] = problem(body(201))
  assert.deepEqual([code, line], ['E_LIMIT', 3])
  assert.ok(at.includes('x'.repeat(201)), at)
})

test('notes and marks share a limit of 20, and leave room for 30 states', () => {
  const choices = lines(10, (n) => 'state c' + n + ' <<choice>>')
  const notes = (count) => lines(count, (n) => 'note right of s' + n + ' : Note ' + n)
  const body = (count) => lines(30, (n) => 's' + n) + '\n' + choices + '\n' + notes(count)
  assert.equal(read(body(10)).nodes.length, 50)
  const [code, , line] = problem(body(11))
  assert.deepEqual([code, line], ['E_LIMIT', 52])
})

for (const [id, body] of [
  ['note 1', 'state "Mine" as note 1\na\nnote right of a : Hi'],
  ['A region 1', 'state "Mine" as A region 1\nstate A {\na\n--\nb\n}'],
])
  test('a state called ' + id + ' is refused at its name when Relay needs that ID', () => {
    assert.deepEqual(problem(body), ['E_UNSUPPORTED', id, 2])
  })

for (const command of ['%%@subtitle "note 1" "Why"', '%%@view shop.pay\n%%@same "note 1" shop.stock'])
  test('a note can’t be the target of ' + /%%@s\w+/.exec(command)[0], () => {
    const [code, at] = problem('a --> b\nnote right of a : Hi\n%%@relay 1\n' + command)
    assert.deepEqual([code, at], ['E_UNSUPPORTED', '"note 1"'])
  })

const colored = 'a --> b\nstate A {\nx\n}\nb --> A'
for (const [what, body] of [
  ['class', colored + '\nclassDef hot fill:#f4a6a0,stroke:navy,color:black\nclass a, A hot'],
  ['style', colored + '\nstyle a,A fill:#f4a6a0,stroke:navy,color:black'],
  [
    ':::',
    'a:::hot --> b\nstate A {\nx\n}\nb --> A:::hot\nclassDef hot fill:#f4a6a0,stroke:navy,color:black',
  ],
])
  test(what + ' colors a state and a composite state, and nothing inside it', () => {
    const { styles, warnings } = read(body)
    assert.deepEqual([[...styles.parts.keys()], [...styles.groups.keys()]], [['a'], ['A']])
    assert.deepEqual(paint(styles.parts.get('a')), ['#f4a6a0', 'navy', 'black'])
    assert.deepEqual(paint(styles.groups.get('A')), ['#f4a6a0', 'navy', 'black'])
    assert.deepEqual(warnings, [])
  })

for (const [what, statements, expected] of [
  ['class', 'class a one\nclass a two', ['green', 'navy', undefined]],
  ['classDef of the same name', 'class a one\nclassDef one fill:white', ['white', 'navy', undefined]],
  ['style', 'style a fill:pink,color:black\nstyle a fill:white', ['white', undefined, 'black']],
])
  test('a later ' + what + ' wins, property by property', () => {
    const classes = 'classDef one fill:red,stroke:navy\nclassDef two fill:green\n'
    const { styles } = read('a --> b\n' + classes + statements)
    assert.deepEqual(paint(styles.parts.get('a')), expected)
  })

test('a style wins over a class, also when the class comes later', () => {
  const { styles } = read('a --> b\nstyle a fill:pink\nclassDef hot fill:red,stroke:navy\nclass a hot')
  assert.deepEqual(paint(styles.parts.get('a')), ['pink', 'navy', undefined])
})

test('a color and a class without a classDef point at their own text', () => {
  const body = 'a:::late --> b\nclass b hot\nstyle a stroke: #333'
  const { styles } = read(body)
  const at = (range) => [textAt(header + body, range), range.line, range.column]
  const { swatch, line } = styles.parts.get('a')
  const { swatch: hot } = styles.parts.get('b')
  assert.deepEqual([swatch.name, ...at(swatch.range)], ['late', 'late', 2, 5])
  assert.deepEqual([line.color, ...at(line.range)], ['#333', '#333', 4, 17])
  assert.deepEqual([hot.name, ...at(hot.range)], ['hot', 'hot', 3, 9])
})

test('a color Relay can’t read is an error at the value', () => {
  assert.deepEqual(problem('a --> b\nstyle a fill:#12,stroke:navy'), ['E_SYNTAX', '#12', 3])
})

test('colors inside a composite state do nothing, with one warning for each kind', () => {
  const body = 'state A {\nclassDef hot fill:red\nclass x hot\nstyle x fill:blue\nx:::hot --> y\n}'
  const { nodes, styles, warnings } = read(body)
  assert.deepEqual(rows(nodes, 'id', 'group'), [['x', 'A'], ['y', 'A']])
  assert.equal(styles?.parts.size ?? 0, 0)
  assert.deepEqual(warningsIn(body), [['W_IGNORED', 'classDef hot fill:red', 3], ['W_IGNORED', 'x:::hot', 6]])
  assert.match(warnings[0].message, /\b3\b.*\b4\b.*\b5\b/)
})

test('a class on a state that stands alone does nothing, as in Mermaid, and a warning says so', () => {
  const body = 'a:::hot\nb --> c\nclassDef hot fill:red'
  assert.equal(read(body).styles?.parts.size ?? 0, 0)
  assert.deepEqual(warningsIn(body), [['W_IGNORED', 'a:::hot', 2]])
})

test('the legend explains a class with its color, or by its name when it has none', () => {
  const { styles, notes } = read(
    'a:::late --> b:::hot\nclassDef hot fill:red\n%%@relay 1\n' +
      '%%@legend hot "Costs money"\n%%@legend late "Too late"',
  )
  assert.deepEqual(
    styles.legend.map(({ label, color }) => [label, color.fill?.color ?? color.swatch.name]),
    [['Costs money', 'red'], ['Too late', 'late']],
  )
  assert.deepEqual(notes, [])
})

test('a legend for a class the diagram doesn’t have is an error at its name', () => {
  assert.deepEqual(problem('a:::hot --> b\n%%@relay 1\n%%@legend cold "Free"'), ['E_REFERENCE', 'cold', 4])
})

test('click links a state, with or without href, inside a composite state too', () => {
  const { nodes, warnings } = read(
    'a --> b\nstate A {\nx\n}\nclick a "https://example.org/a" "Open"\nclick x href "/guide#35;x"',
  )
  assert.deepEqual(rows(nodes, 'id', 'href'), [
    ['a', 'https://example.org/a'],
    ['b', undefined],
    ['x', '/guide#x'],
  ])
  assert.deepEqual(warnings, [])
})

for (const [what, address] of [
  ['a script', 'javascript:alert(1)'],
  ['a tab in the scheme', 'java\tscript:alert(1)'],
  ['another host without a scheme', '//evil.example'],
])
  test('click refuses ' + what + ' at the address', () => {
    assert.deepEqual(problem('a --> b\nclick a href "' + address + '"'), ['E_UNSUPPORTED', address, 3])
  })

for (const [what, body, at, line] of [
  ['a composite state', 'state A {\nx\n}\nclick A href "/a"', 'A', 5],
  ['a mark', 'state c <<choice>>\na --> c\nclick c href "/c"', 'c', 4],
  ['a missing state', 'a --> b\nclick zz href "/z"', 'zz', 3],
])
  test('click on ' + what + ' is an error at the name', () => {
    assert.deepEqual(problem(body), ['E_REFERENCE', at, line])
  })

test('colors, clicks and notes name a state where its ID stands, not where its letters come first', () => {
  const body =
    't:::t --> s\nclass s, t hot\nstyle s fill:red\nk --> t\nclick k href "/k"\nclassDef t fill:red\n' +
    'note right of t : t\nnote left of s\nabout t\nend note'
  assert.deepEqual(
    read(body).mentions.map(({ id, range }) => [id, textAt(header + body, range), range.line, range.column]),
    [
      ['t', 't', 2, 1], ['s', 's', 2, 11], ['s', 's', 3, 7], ['t', 't', 3, 10], ['s', 's', 4, 7],
      ['k', 'k', 5, 1], ['t', 't', 5, 7], ['k', 'k', 6, 7], ['t', 't', 8, 15], ['s', 's', 9, 14],
    ],
  )
})

const flowchart = 'flowchart LR\n'
const accessible = (body, first = flowchart) => value(toView(value(parse(first + body)))).accessible

for (const [what, body, expected] of [
  [
    'on a line each',
    'accTitle: Paying\naccDescr: The shop asks\na --> b',
    { title: 'Paying', description: 'The shop asks' },
  ],
  [
    'in braces, as one paragraph',
    'a --> b\naccDescr {\n  The shop\n  asks #35;2\n}',
    { description: 'The shop asks #2' },
  ],
  ['in a group', 'subgraph s\na\naccTitle: Paying\nend', { title: 'Paying' }],
  ['twice, and the last one wins', 'accTitle: One\na --> b\naccTitle: Two', { title: 'Two' }],
  ['with nothing in them', 'a --> b\naccDescr {\n}\naccTitle:', undefined],
  [
    'at their limits',
    'accTitle: ' + 't'.repeat(80) + '\naccDescr: ' + 'd'.repeat(300) + '\na',
    { title: 't'.repeat(80), description: 'd'.repeat(300) },
  ],
])
  test('a flowchart takes accTitle and accDescr ' + what, () => {
    assert.deepEqual(accessible(body), expected)
  })

for (const [name, count] of [['accTitle', 81], ['accDescr', 301]])
  test('a flowchart refuses ' + count + ' characters of ' + name, () => {
    const [code, at, line] = problem('a --> b\n' + name + ': ' + 'x'.repeat(count), flowchart)
    assert.deepEqual([code, line], ['E_LIMIT', 3])
    assert.ok(at.includes('x'.repeat(count)), at)
  })

for (const [type, first] of [['flowchart', flowchart], ['state diagram', header]])
  test('an accDescr that never closes describes nothing in a ' + type + ', as in Mermaid', () => {
    assert.equal(accessible('a --> b\naccDescr {\n  The shop', first), undefined)
  })
