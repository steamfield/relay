/** Reading a Mermaid state diagram: names, marks, limits, warnings, commands, and what Relay refuses. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compileDocument } from 'relay-diagrams/markdown'
import { parse, toView } from 'relay-diagrams/source'
import { value } from './fixtures.mjs'

const header = 'stateDiagram-v2\n'
const relay = '%%@relay 1\n'
const textAt = (source, range) => range && source.slice(range.start, range.end)
const read = (body) => value(parse(header + body))
const viewOf = (body) => value(toView(read(body)))
const fence = (body) => '```mermaid\n' + body + '\n```\n'
const document = (markdown) => value(compileDocument(markdown))
/** These fields of each item, as rows. */
const rows = (items, ...keys) => items.map((item) => keys.map((key) => item[key]))
const links = ({ edges }) => rows(edges, 'from', 'to')

/** The only problem in a diagram, with the text it points at. */
function problem(body, first = header) {
  const source = first + body
  const parsed = parse(source)
  assert.equal(parsed.ok, false, source)
  assert.equal(parsed.diagnostics.length, 1)
  const [{ code, message, repair, range }] = parsed.diagnostics
  assert.ok(message && repair)
  return { code, message, repair, at: textAt(source, range), line: range.line }
}

for (const [what, body, label, subtitle] of [
  ['nothing but an ID is called that', 'a', 'a', ''],
  ['a quoted name has that name', 'state "Order placed" as a', 'Order placed', ''],
  ['one description is called that', 'a : Order placed', 'Order placed', ''],
  ['a quoted name and a description has both', 'state "Placed" as a\na : We have it', 'Placed', 'We have it'],
  ['a description above its name has both too', 'a : We have it\nstate "Placed" as a', 'Placed', 'We have it'],
  ['two descriptions keeps its ID as its name', 'a : We have it\na : Not paid', 'a', 'We have it Not paid'],
  ['a name and two descriptions joins the two', 'state "Placed" as a\na : One\na : Two', 'Placed', 'One Two'],
  ['two quoted names keeps the first', 'state "One" as a\nstate "Two" as a', 'One', ''],
  ['a line break in both keeps them', 'state "In<br/>stock" as a\na : One<br>two', 'In\nstock', 'One\ntwo'],
  ['entities has the characters they stand for', 'a : Order #35;1 #59; paid', 'Order #1 ; paid', ''],
])
  test('a state with ' + what, () => {
    const { nodes } = read(body)
    assert.deepEqual(rows(nodes, 'id', 'label', 'subtitle'), [['a', label, subtitle]])
  })

test('a composite state has a heading from either way to name it, and is never a state too', () => {
  const body = 'pay --> Ship : go\nShip : On its way\nstate Ship {\nvan\n}\nstate "At home" as Home {\ndoor\n}'
  const { nodes, groups } = read(body)
  assert.deepEqual(rows(nodes, 'id', 'group'), [['pay', null], ['van', 'Ship'], ['door', 'Home']])
  assert.deepEqual(rows(groups, 'id', 'label', 'nodes'), [
    ['Ship', 'On its way', ['van']],
    ['Home', 'At home', ['door']],
  ])
})

for (const [what, body, expected] of [
  [
    'named in two composite states is in the last',
    'state A {\nx --> z\n}\nstate B {\nx --> y\n}',
    { x: 'B', y: 'B', z: 'A' },
  ],
  ['linked again outside its composite state stays in it', 'state A {\nx\n}\nx --> y', { x: 'A', y: null }],
  [
    'in the second block of a composite state joins the first',
    'state A {\nx\n}\nstate A {\ny\n}',
    { x: 'A', y: 'A' },
  ],
])
  test('a state ' + what, () => {
    assert.deepEqual(Object.fromEntries(rows(read(body).nodes, 'id', 'group')), expected)
  })

test('states called start, root_start and A_end stand beside the real marks', () => {
  const body = '[*] --> root_start\nroot_start --> start\nstart --> A\nstate A {\nA_end --> [*]\n}\nA --> [*]'
  const view = read(body)
  assert.deepEqual(rows(view.nodes, 'id', 'mark', 'group'), [
    ['start of diagram', 'start', null],
    ['root_start', undefined, null],
    ['start', undefined, null],
    ['A_end', undefined, 'A'],
    ['end of A', 'end', 'A'],
    ['end of diagram', 'end', null],
  ])
  assert.deepEqual(links(view), [
    ['start of diagram', 'root_start'],
    ['root_start', 'start'],
    ['start', 'A'],
    ['A_end', 'end of A'],
    ['A', 'end of diagram'],
  ])
})

test('every [*] on a side of a level is the same mark', () => {
  const view = read('[*] --> a\n[*] --> b\na --> [*]\nb --> [*]\n[*] --> [*]')
  const marks = view.nodes.filter(({ mark }) => mark)
  assert.deepEqual(marks.map(({ id }) => id), ['start of diagram', 'end of diagram'])
  assert.deepEqual(links(view).at(-1), ['start of diagram', 'end of diagram'])
})

test('a choice, a fork and a join are marks in either spelling, named for someone who can’t see them', () => {
  const { nodes } = read('state c <<choice>>\nstate f <<fork>>\nstate j [[join]]\nc --> f\nf --> j\nj --> done')
  assert.deepEqual(rows(nodes.slice(0, 3), 'id', 'mark', 'label'), [
    ['c', 'choice', 'Choice'],
    ['f', 'fork', 'Split'],
    ['j', 'join', 'Join'],
  ])
})

test('links count per direction, can go to their own state, and are never drawn heavier', () => {
  const ids = (body) => rows(read(body).edges, 'id', 'heavy')
  const each = ['a>b', 'b>a', 'a>b#2', 'a>a'].map((id) => [id, false])
  assert.deepEqual(ids('a --> b\nb --> a\na --> b : again\na --> a'), each)
  // A plain flowchart draws a chain like this one heavier.
  assert.deepEqual(ids('a --> b\nb --> c'), [['a>b', false], ['b>c', false]])
})

for (const [what, written, label] of [
  ['a colon and an arrow', 'info: a --> b', 'info: a --> b'],
  ['a # before a number', 'Order #42 paid', 'Order #42 paid'],
  ['a comment mark', 'done %% really', 'done %% really'],
  ['entities', 'Fee #35;1 #59; tax', 'Fee #1 ; tax'],
  ['a line break', 'Card<br>approved', 'Card\napproved'],
  ['a comparison', 'if n < 0', 'if n < 0'],
  ['quotes and Markdown marks', '"now" or *later*', '"now" or *later*'],
])
  test('link text with ' + what + ' is read whole, and its range covers only the text', () => {
    const body = 'a --> b :  ' + written + '  \nb --> c'
    const { edges, warnings } = read(body)
    assert.deepEqual([edges[0].label, textAt(header + body, edges[0].labelRange)], [label, written])
    assert.deepEqual([edges[0].labelRange.line, edges[0].labelRange.column], [2, 12])
    assert.deepEqual([edges[1].label, warnings], ['', []])
  })

test('a name points at its own text with Windows line endings too', () => {
  const source = 'stateDiagram-v2\r\nstate "Order placed" as a\r\nb : Paid\r\na --> b\r\n'
  const { nodes } = value(parse(source))
  assert.deepEqual(
    nodes.map(({ label, labelRange }) => [label, textAt(source, labelRange), labelRange.line]),
    [['Order placed', 'Order placed', 2], ['Paid', 'Paid', 3]],
  )
})

test('an ID can have a dot, an emoji or letters of any alphabet', () => {
  assert.deepEqual(links(read('v1.2 --> 😀\n😀 --> 状態')), [['v1.2', '😀'], ['😀', '状態']])
})

for (const [what, body, direction, anyDirection] of [
  ['without a direction goes any way that fits', 'a --> b', 'TB', true],
  ['with a direction only in a composite state does too', 'state A {\ndirection LR\na\n}', 'TB', true],
  ['that asks for TB goes down', 'direction TB\na --> b', 'TB', undefined],
  ['with two directions follows the last', 'direction LR\na --> b\ndirection RL', 'RL', undefined],
])
  test('a diagram ' + what, () => {
    const view = viewOf(body)
    assert.deepEqual([view.type, view.direction, view.anyDirection], ['state', direction, anyDirection])
  })

test('a composite state keeps its own direction unless a link crosses its edge, as in a flowchart', () => {
  const inner = 'state A {\ndirection LR\na --> b\n}\n'
  assert.equal(viewOf(inner + 'A --> c').groups[0].direction, 'LR')
  assert.equal(viewOf(inner + 'b --> c').groups[0].direction, undefined)
})

test('the title, accTitle and accDescr reach the view', () => {
  const body = 'accTitle: An order’s life\naccDescr {\n  From placed\n  to shipped\n}\na --> b'
  const { title, accessible } = value(toView(value(parse('---\ntitle: Orders\n---\n' + header + body))))
  assert.equal(title, 'Orders')
  assert.deepEqual(accessible, { title: 'An order’s life', description: 'From placed to shipped' })
  assert.equal(viewOf('accDescr {\n}\na --> b').accessible, undefined)
})

for (const [what, body, at, line] of [
  ['a state that is only declared', 'a --> b\nstate X', 'X', 3],
  ['a scale', 'scale 350 width\na --> b', 'scale 350 width', 2],
  ['a floating note', 'a --> b\nnote "Later" as N', 'note "Later" as N', 3],
])
  test(what + ' isn’t drawn, and a warning says so there', () => {
    const { nodes, warnings } = read(body)
    assert.deepEqual(nodes.map(({ id }) => id), ['a', 'b'])
    assert.deepEqual(
      warnings.map(({ code, range }) => [code, textAt(header + body, range), range.line]),
      [['W_IGNORED', at, line]],
    )
  })

test('two warnings of one kind are one, with both lines', () => {
  const { warnings } = read('state X\na --> b\nstate Y')
  assert.deepEqual(rows(warnings, 'code'), [['W_IGNORED']])
  assert.match(warnings[0].message, /lines 2, 4/i)
})

test('hide empty description and a state declared before its first link give no warning', () => {
  const { nodes, warnings } = read('hide empty description\nstate a\na --> b')
  assert.deepEqual([nodes.map(({ id }) => id), warnings], [['a', 'b'], []])
})

for (const [what, body, line, words] of [
  ['a composite state that never closes', 'state A {\na --> b', 2, /\}/],
  ['a flowchart’s short arrow', 'a -> b', 2, /-->/],
  ['a quoted name in a link', '"a" --> b', 2, /state/],
  ['two headings for one composite state', 'A : One\nstate "Two" as A {\nb\n}', 2, /one description/],
])
  test(what + ' is Mermaid’s own error, without advice for another diagram', () => {
    const { code, message, repair, line: row } = problem(body)
    assert.deepEqual([code, row], ['E_SYNTAX', line])
    assert.match(message + ' ' + repair, words)
    assert.doesNotMatch(repair, /subgraph|flowchart|sequence|-\.->/)
  })

test('a tag in a name is refused at the name', () => {
  const { code, at } = problem('a : <b>Paid</b>')
  assert.deepEqual([code, at], ['E_UNSUPPORTED', '<b>Paid</b>'])
})

test('a header in capitals is an error that shows the right one, and a document leaves it alone', () => {
  const { code, at, repair } = problem('a --> b', 'STATEDIAGRAM\n')
  assert.deepEqual([code, at], ['E_SYNTAX', 'STATEDIAGRAM'])
  assert.match(repair, /stateDiagram/)
  const { blocks, diagnostics } = document(fence('STATEDIAGRAM\na --> b'))
  assert.deepEqual([blocks[0].disposition, diagnostics], ['preserve', []])
})

test('a state with the ID Relay gives a mark in the same diagram is refused at that name', () => {
  const { code, at } = problem('state "Ready" as start of diagram\n[*] --> a')
  assert.deepEqual([code, at], ['E_UNSUPPORTED', 'start of diagram'])
  assert.deepEqual(rows(read('state "Ready" as start of diagram\na').nodes, 'id'), [['start of diagram'], ['a']])
})

test('a choice declared after a link names it stays a plain state, as in Mermaid, with a warning', () => {
  const body = 'a --> c\nstate c <<choice>>\nc --> d'
  const { nodes, warnings } = read(body)
  assert.equal(nodes[1].mark, undefined)
  assert.deepEqual(
    warnings.map(({ code, range }) => [code, textAt(header + body, range)]),
    [['W_IGNORED', '<<choice>>']],
  )
})

// Phase 2 draws these. The notes, regions, colors and classes of whole diagrams are in state-cases.test.mjs.
for (const [keyword, body, line] of [
  [':::', 'a:::hot --> b', 2],
  ['click', 'a --> b\nclick a "https://example.com" "Open"', 3],
  ['mermaid', 'a --> pay\nmermaid pay["Payments"] {\nflowchart LR\ncard\n}', 3],
])
  test(keyword + ' is refused there until phase 2', () => {
    const found = problem(body)
    assert.deepEqual([found.code, found.at, found.line], ['E_UNSUPPORTED', keyword, line])
  })

const lines = (count, line) => Array.from({ length: count }, (_, index) => line(index + 1))
const states = (count) => lines(count, (n) => 's' + n)
const choices = (count) => lines(count, (n) => 'state c' + n + ' <<choice>>')
const transitions = (count) => lines(count, (n) => 'a --> b : t' + n)
const composites = (count) => lines(count, (n) => 'state G' + n + ' {\nin' + n + '\n}')
const nested = (count) => [...lines(count, (n) => 'state L' + n + ' {'), 'deep', ...lines(count, () => '}')]
const long = '😀'.repeat(80)

for (const [what, body, fits] of [
  ['30 states and 20 marks', [...states(30), ...choices(20)], ({ nodes }) => nodes.length === 50],
  ['60 links', transitions(60), ({ edges }) => edges.length === 60],
  ['16 composite states', composites(16), ({ groups }) => groups.length === 16],
  ['four levels', nested(4), ({ groups }) => groups.length === 4],
  [
    'a name, a subtitle and link text of 80 characters',
    ['state "' + long + '" as a', 'a : ' + long, 'a --> b : ' + long],
    ({ nodes: [a], edges: [link] }) => [a.label, a.subtitle, link.label].every((text) => text === long),
  ],
])
  test(what + ' fit', () => {
    assert.ok(fits(read(body.join('\n'))))
  })

for (const [what, body, token, line] of [
  ['31 states', states(31), 's31', 31],
  ['21 marks', choices(21), 'state c21 <<choice>>', 21],
  ['61 links', transitions(61), 'a --> b : t61', 61],
  ['17 composite states', composites(17), 'state G17 {', 49],
  ['five levels', nested(5), 'state L5 {', 5],
  ['a name of 81 characters', ['a : ' + long + 'x'], long + 'x', 1],
  ['a subtitle of 81 characters', ['state "Paid" as a', 'a : ' + long + 'x'], long + 'x', 2],
  ['link text of 81 characters', ['a --> b : ' + long + 'x'], long + 'x', 1],
  ['an accTitle of 81 characters', ['accTitle: ' + 'x'.repeat(81), 'a'], 'accTitle: ' + 'x'.repeat(81), 1],
  ['an accDescr of 301 characters', ['accDescr: ' + 'x'.repeat(301), 'a'], 'accDescr: ' + 'x'.repeat(301), 1],
  ['an empty composite state', ['a --> b', 'state A {', '}'], 'A', 2],
])
  test(what + ' is an error in a marked diagram, and a warning that leaves the source in another', () => {
    const code = what.startsWith('an empty') ? 'E_UNSUPPORTED' : 'E_LIMIT'
    for (const [marker, severity, disposition] of [
      [[], 'warning', 'fallback'],
      [['%%@relay 1'], 'error', 'error'],
    ]) {
      const markdown = fence(['stateDiagram-v2', ...body, ...marker].join('\n'))
      const { roots, blocks, diagnostics } = document(markdown)
      assert.deepEqual(
        diagnostics.map((found) => [found.code, found.severity, found.range.line]),
        [[code, severity, 2 + line]],
      )
      const at = textAt(markdown, diagnostics[0].range)
      assert.ok(at && token.includes(at), at)
      assert.deepEqual([roots, blocks[0].disposition], [[], disposition])
    }
  })

for (const [what, body, token] of [
  ['25 states', states(25), 's25'],
  ['17 marks', choices(17), 'state c17 <<choice>>'],
  ['41 links', transitions(41), 'a --> b : t41'],
  ['7 composite states', composites(7), 'state G7 {'],
])
  test(what + ' are too many when the diagram has a step', () => {
    const { code, at } = problem(body.join('\n') + '\n' + relay + '%%@step one "It moves"')
    assert.equal(code, 'E_LIMIT')
    assert.ok(at && token.includes(at), at)
  })

test('settings after the diagram apply', () => {
  const { path, title, summary, nodes } = read(
    'placed --> paid\n' +
      relay +
      '%%@view order "An order"\n%%@summary "What happens to an order"\n%%@subtitle paid "The card was charged"',
  )
  assert.deepEqual([path, title, summary], ['order', 'An order', 'What happens to an order'])
  assert.deepEqual(rows(nodes, 'id', 'subtitle'), [['placed', ''], ['paid', 'The card was charged']])
})

test('a subtitle for a mark is an error at the mark', () => {
  assert.equal(problem('state c <<choice>>\na --> c\n' + relay + '%%@subtitle c "Paid?"').at, 'c')
})

test('a state can be a part of an earlier view', () => {
  const outer = 'flowchart LR\nweb --> pay[Payments]\nstock[Stock]\n%%@relay 1\n%%@view shop "Shop"'
  const inner = header + 'form --> shelf\n' + relay + '%%@view shop.pay\n%%@same shelf shop.stock'
  const { roots, diagnostics } = document(fence(outer) + '\n' + fence(inner))
  assert.deepEqual(diagnostics, [])
  const [, inside] = roots[0].views
  assert.deepEqual(rows(inside.nodes, 'id', 'same'), [['form', undefined], ['shelf', 'shop.stock']])
})

test('a state diagram opens from a part of a flowchart, which counts its states and not its marks', () => {
  const inner = 'stateDiagram-v2\n[*] --> due\nstate Late {\ndue --> paid\n}'
  const { roots, diagnostics } = document(fence('flowchart LR\nmermaid pay["Payments"] {\n' + inner + '\n}'))
  assert.deepEqual(diagnostics, [])
  const [outer, inside] = roots[0].views
  assert.deepEqual([outer.nodes[0].inside, inside.type], [{ type: 'state', count: 2 }, 'state'])
})

test('another kind of diagram inside a part is refused with a state diagram among the choices', () => {
  const body = 'flowchart LR\nmermaid pay["Payments"] {\nmindmap\nroot\n}\n%%@relay 1'
  const { diagnostics } = document(fence(body))
  assert.deepEqual(rows(diagnostics, 'code'), [['E_UNSUPPORTED']])
  assert.match(diagnostics[0].repair, /stateDiagram/)
})

for (const [command, reason] of [
  ['%%@step pay "The card is charged"', /can.t play a state diagram yet/i],
  ['%%@send a -> b', /can.t play a state diagram yet/i],
  ['%%@then', /can.t play a state diagram yet/i],
  ['%%@poster pay', /can.t play a state diagram yet/i],
  ['%%@state a running', /state diagram/i],
  ['%%@take', /state diagram/i],
  ['%%@kind a client', /state diagram/i],
  ['%%@rows a b', /state diagram/i],
  ['%%@owner a b', /state diagram/i],
])
  test(command.split(' ')[0] + ' is an error that names state diagrams', () => {
    const { code, at, line, message, repair } = problem('a --> b\n' + relay + command)
    assert.deepEqual([code, line], ['E_UNSUPPORTED', 4])
    assert.ok(at && command.includes(at), at)
    assert.match(message + ' ' + repair, reason)
  })

for (const [what, body, at] of [
  ['above a statement is an error at the statement', relay + 'a --> b', 'a --> b'],
  ['inside a composite state is an error there', 'state A {\n' + relay + 'a\n}', '%%@relay 1'],
])
  test('a command ' + what, () => {
    const found = problem(body)
    assert.deepEqual([found.code, found.at, found.line], ['E_SYNTAX', at, 3])
  })

test('every place that names a state is listed in source order, and [*] names none', () => {
  const body =
    '[*] --> a\nstate "Paid" as a\nstate Ship {\nb --> a : a\n}\nstate c <<choice>>\nstate b\n' +
    relay + '%%@subtitle a "Done"'
  assert.deepEqual(
    read(body).mentions.map(({ id, range }) => [id, textAt(header + body, range), range.line]),
    [['a', 'a', 2], ['a', 'a', 3], ['Ship', 'Ship', 4], ['b', 'b', 5], ['a', 'a', 5],
      ['c', 'c', 7], ['b', 'b', 8], ['a', 'a', 10]],
  )
})
