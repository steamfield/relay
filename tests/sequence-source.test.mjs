/** Reading a Mermaid sequence diagram: what each line becomes, where it is, and what Relay refuses. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compileDocument } from 'relay-diagrams/markdown'
import { parse, toView } from 'relay-diagrams/source'
import { value } from './fixtures.mjs'
import { source as shop, view as shopView } from './sequence-fixtures.mjs'

const header = 'sequenceDiagram\n'
const relay = '%%@relay 1\n'
const textAt = (source, range) => range && source.slice(range.start, range.end)
const read = (body) => value(parse(header + body))
const fence = (body) => '```mermaid\n' + body + '\n```\n'
const document = (markdown) => value(compileDocument(markdown))
/** These fields of each item, as rows. */
const rows = (items, ...keys) => items.map((item) => keys.map((key) => item[key]))

/** The only problem in a diagram, with the text it points at. */
function problem(body, first = header) {
  const source = first + body
  const parsed = parse(source)
  assert.equal(parsed.ok, false, source)
  assert.equal(parsed.diagnostics.length, 1)
  const [{ code, message, repair, expected, range }] = parsed.diagnostics
  assert.ok(message && repair)
  return { code, message, repair, expected, at: textAt(source, range), line: range.line, column: range.column }
}

test('a sequence reads as participants in columns and messages in source order', () => {
  const parsed = value(parse(shop))
  assert.deepEqual(value(toView(parsed)), shopView)
  assert.deepEqual(parsed.warnings, [])
})

test('a participant only a message names gets its column where it first appears', () => {
  const said = 'shop->>card provider: Pay\nparticipant mail\nmail->>api.v2/eu-1: Send'
  const { nodes } = read('participant shop as Shop\n' + said)
  const ids = ['shop', 'card provider', 'mail', 'api.v2/eu-1']
  assert.deepEqual(rows(nodes, 'id', 'label'), [['shop', 'Shop'], ...ids.slice(1).map((id) => [id, id])])
})

for (const [declaration, kind, shape] of [
  ['participant p', 'service', 'square'],
  ['actor p', 'person', 'square'],
  ['participant p@{ "type": "actor" }', 'person', 'square'],
  ['participant p@{ "type": "database" }', 'service', 'cylinder'],
  ['participant p@{ "type": "entity" }', 'service', 'cylinder'],
  ['participant p@{ "type": "queue" }', 'queue', 'square'],
  ['participant p@{ "type": "collections" }', 'service', 'stacked'],
  ['participant p@{ "type": "boundary" }', 'service', 'square'],
  ['participant p@{ "type": "control" }', 'service', 'square'],
])
  test(declaration + ' is a ' + kind + ' drawn as a ' + shape, () => {
    const { nodes, warnings } = read(declaration + '\nother->>p: Hi')
    assert.deepEqual([nodes[0].id, nodes[0].kind, nodes[0].shape], ['p', kind, shape])
    assert.deepEqual(warnings, [])
  })

test('a participant takes its name from an alias in its data', () => {
  assert.equal(read('participant p@{ "type": "queue", "alias": "Print jobs" }').nodes[0].label, 'Print jobs')
})

test('an unknown participant type draws a plain part, with a warning at the type', () => {
  const body = 'participant p@{ "type": "robot" }\nother->>p: Hi'
  const { nodes, warnings } = read(body)
  assert.deepEqual([nodes[0].kind, nodes[0].shape], ['service', 'square'])
  assert.equal(warnings.length, 1)
  assert.equal(warnings[0].range.line, 2)
  assert.match(textAt(header + body, warnings[0].range), /robot/)
  assert.match(warnings[0].message, /robot/)
})

test('a participant declared again takes the later name and its place, and keeps its column', () => {
  const body = 'participant a as One\nparticipant b\nactor a as Two\nparticipant a\na->>b: Hi'
  const { nodes } = read(body)
  assert.deepEqual(rows(nodes, 'id', 'label', 'kind'), [['a', 'Two', 'person'], ['b', 'b', 'service']])
  assert.deepEqual([textAt(header + body, nodes[0].labelRange), nodes[0].labelRange.line], ['Two', 4])
})

test('an alias written the wrong way round draws what Mermaid reads, with a warning at that line', () => {
  const body = 'participant Long name as L\nL->>B: Hi'
  const { nodes, warnings } = read(body)
  assert.deepEqual(nodes.map(({ label }) => label), ['Long name as L', 'L', 'B'])
  assert.equal(warnings.length, 1)
  assert.match(warnings[0].message, /one name/)
  assert.match(warnings[0].repair, /participant L as Long name/)
  assert.equal(textAt(header + body, warnings[0].range), 'participant Long name as L')
})

test('the word as in an alias, or inside another word, gives no warning', () => {
  const { warnings } = read('participant L as Same as before\nparticipant Atlas gas\nL->>Atlas gas: Hi')
  assert.deepEqual(warnings, [])
})

const solid = [
  ['->>', 'none', 'arrow'],
  ['->', 'none', 'none'],
  ['-x', 'none', 'cross'],
  ['-)', 'none', 'open'],
  ['<<->>', 'arrow', 'arrow'],
  ['-|\\', 'none', 'half-top'],
  ['-|/', 'none', 'half-bottom'],
  ['-\\\\', 'none', 'half-top'],
  ['-//', 'none', 'half-bottom'],
  ['/|-', 'half-top', 'none'],
  ['\\|-', 'half-bottom', 'none'],
  ['//-', 'half-top', 'none'],
  ['\\\\-', 'half-bottom', 'none'],
]
for (const [arrow, from, to] of solid)
  test(arrow + ' has ' + from + ' at the sender and ' + to + ' at the receiver, solid and dotted', () => {
    const { edges } = read('a' + arrow + 'b: One\na' + arrow.replace('-', '--') + 'b: Two')
    const usual = from === 'none' && to === 'arrow'
    assert.deepEqual(
      edges.map((edge) => [edge.from, edge.to, edge.style, edge.weight, edge.ends]),
      ['solid', 'dotted'].map((style) => ['a', 'b', style, 'normal', usual ? undefined : { from, to }]),
    )
  })

for (const [what, written, label] of [
  ['a colon and an arrow', 'a->>b: again', 'a->>b: again'],
  ['the name of its receiver', 'b', 'b'],
  ['a Relay command', 'hi %%@step x', 'hi %%@step x'],
  ['a comment mark', 'hi %% there', 'hi %% there'],
  ['entities', 'Fee #35;1 #59; tax', 'Fee #1 ; tax'],
  ['a line break', 'Pay<br/>for order', 'Pay\nfor order'],
  ['quotes and Markdown marks', '"now" or *later*', '"now" or *later*'],
])
  test('message text with ' + what + ' is read whole, and its range covers only the text', () => {
    const body = 'participant b\na->>b:  ' + written + '  \nb->>a: Done'
    const { edges, actions } = read(relay + body)
    assert.equal(edges[0].label, label)
    assert.equal(textAt(header + relay + body, edges[0].labelRange), written)
    assert.deepEqual([edges[0].labelRange.line, edges[0].labelRange.column], [4, 9])
    assert.deepEqual(actions.map(({ name }) => name), ['relay'])
  })

test('a message can have a colon and no text', () => {
  assert.deepEqual(read('a->>b:\nb->>a: ').edges.map(({ label }) => label), ['', ''])
})

test('Mermaid’s own wrap: before the text isn’t part of it', () => {
  assert.equal(read('a->>b: wrap: Pay for order').edges[0].label, 'Pay for order')
})

test('two messages on one line each point at their own text', () => {
  const { edges } = read('a->>b: Same; b->>a: Same')
  assert.deepEqual(
    edges.map(({ from, label, labelRange }) => [from, label, labelRange.line, labelRange.column]),
    [['a', 'Same', 2, 8], ['b', 'Same', 2, 21]],
  )
})

test('Windows line endings don’t move a range or join a text', () => {
  const source = 'sequenceDiagram\r\nparticipant a as Shop\r\na->>b: Pay\r\nb-->>a: Paid\r\n'
  const { nodes, edges } = value(parse(source))
  assert.deepEqual([nodes[0].label, textAt(source, nodes[0].labelRange)], ['Shop', 'Shop'])
  assert.deepEqual(
    edges.map(({ label, labelRange }) => [label, textAt(source, labelRange), labelRange.line]),
    [['Pay', 'Pay', 3], ['Paid', 'Paid', 4]],
  )
})

test('message IDs count per direction, and a message can go to its own sender', () => {
  const { edges, sequence } = read('a->>b: 1\nb->>a: 2\na-->>b: 3\na->>a: 4\nb->>a: 5')
  const ids = ['a>b', 'b>a', 'a>b#2', 'a>a', 'b>a#2']
  assert.deepEqual(edges.map(({ id }) => id), ids)
  assert.deepEqual(sequence.items, ids.map((key) => ({ type: 'message', key })))
})

test('messages in a chain aren’t drawn heavier, as the links of a plain flowchart are', () => {
  assert.deepEqual(read('a->>b: Ask\nb->>c: Ask').edges.map(({ heavy }) => heavy), [false, false])
})

for (const [body, numbers] of [
  ['autonumber\na->>b: 1\nb->>a: 2', ['1', '2']],
  ['a->>b: 1\nautonumber 10 5\nb->>a: 2\na->>b: 3', [undefined, '10', '15']],
  // Mermaid keeps counting while the numbers are off.
  ['autonumber 7\na->>b: 1\nautonumber off\na->>b: 2\nautonumber\na->>b: 3', ['7', undefined, '9']],
])
  test('numbers follow ' + body.match(/autonumber.*/g).join(', then '), () => {
    assert.deepEqual(
      rows(read(body).sequence.items, 'type', 'number'),
      numbers.map((number) => ['message', number]),
    )
  })

for (const [where, source, title] of [
  ['front matter', '---\ntitle: Front\n---\nsequenceDiagram\na->>b: Hi', 'Front'],
  ['a title line', 'sequenceDiagram\ntitle: Line\na->>b: Hi', 'Line'],
  ['a title line without a colon', 'sequenceDiagram\ntitle Line\na->>b: Hi', 'Line'],
  ['the later of two', '---\ntitle: Front\n---\nsequenceDiagram\ntitle: One\na->>b: Hi\ntitle: Two', 'Two'],
])
  test('the title comes from ' + where, () => {
    const parsed = value(parse(source))
    assert.deepEqual([parsed.title, parsed.warnings], [title, []])
  })

test('accTitle and accDescr reach the view, and a view without them has neither', () => {
  const accessible = (body) => value(toView(read(body + '\na->>b: Hi'))).accessible
  assert.deepEqual(accessible('accTitle: How paying works\naccDescr: The shop asks the bank'), {
    title: 'How paying works',
    description: 'The shop asks the bank',
  })
  assert.match(accessible('accDescr {\n  The shop\n  asks\n}').description, /^The shop\s+asks$/)
  assert.equal(accessible('participant a'), undefined)
})

test('settings before the first message apply, with participants before, between and after them', () => {
  const { path, title, summary, nodes } = read(
    'participant shop as Shop\n' +
      relay +
      '%%@view pay "Paying"\n%%@summary "How an order is paid"\n' +
      'participant mail\n%%@kind mail worker\n%%@subtitle shop "The website"\n' +
      '%%@kind "card provider" external\nparticipant extra\nshop->>card provider: Charge',
  )
  assert.deepEqual([path, title, summary], ['pay', 'Paying', 'How an order is paid'])
  assert.deepEqual(
    rows(nodes, 'id', 'kind', 'subtitle'),
    [
      ['shop', 'service', 'The website'],
      ['mail', 'worker', ''],
      ['extra', 'service', ''],
      ['card provider', 'external', ''],
    ],
  )
})

test('a participant can be a part of an earlier view', () => {
  const outer = 'flowchart LR\nweb --> pay[Payments]\nstock[Stock]\n%%@relay 1\n%%@view shop "Shop"'
  const settings = relay + '%%@view shop.pay\n%%@same shelf shop.stock\n'
  const inner = header + settings + 'participant shelf as Stock\nform->>shelf: Take'
  const { roots, diagnostics } = document(fence(outer) + '\n' + fence(inner))
  assert.deepEqual(diagnostics, [])
  const [, inside] = roots[0].views
  assert.deepEqual(rows(inside.nodes, 'id', 'same'), [['shelf', 'shop.stock'], ['form', undefined]])
})

test('every place that names a participant is listed in source order', () => {
  const said = 'shop->>bank: bank\nbank-->>shop: Paid'
  const body = 'participant shop as Shop\n' + relay + '%%@kind bank external\n' + said
  const { mentions } = read(body)
  assert.deepEqual(
    mentions.map(({ id, range }) => [id, textAt(header + body, range), range.line]),
    [
      ['shop', 'shop', 2],
      ['bank', 'bank', 4],
      ['shop', 'shop', 5],
      ['bank', 'bank', 5],
      ['bank', 'bank', 6],
      ['shop', 'shop', 6],
    ],
  )
})

test('an unknown name in a setting is answered with the names there are, quoted where they need it', () => {
  const found = problem(relay + '%%@kind bnk external\nshop->>card provider: Charge')
  assert.deepEqual([found.code, found.at], ['E_REFERENCE', 'bnk'])
  assert.deepEqual(found.expected, ['shop', '"card provider"'])
})

for (const line of ['%%@step go "Go"', '%%@state a waiting "Why"', '%%@take', '%%@poster go'])
  test(line.split(' ')[0] + ' says that a sequence can’t play yet', () => {
    const { code, at, line: row, message } = problem(relay + 'participant a\n' + line + '\na->>b: Hi')
    assert.deepEqual([code, row], ['E_UNSUPPORTED', 4])
    assert.ok(at && line.includes(at), at)
    assert.match(message, /can.t play a sequence yet/)
  })

for (const [line, reason] of [
  ['%%@send a -> b', /message/i],
  ['%%@then', /message/i],
  ['%%@owner a b', /sequence/i],
  ['%%@rows a b', /sequence/i],
])
  test(line.split(' ')[0] + ' is an error that says why a sequence doesn’t take it', () => {
    const { at, line: row, message, repair } = problem(relay + line + '\na->>b: Hi')
    assert.equal(row, 3)
    assert.ok(at && line.includes(at), at)
    assert.match(message + ' ' + repair, reason)
  })

for (const [what, body, late, line] of [
  ['the Relay line', 'a->>b: Hi\n%%@relay 1', '%%@relay 1', 3],
  ['a setting', relay + 'a->>b: Hi\n%%@kind a client', '%%@kind a client', 4],
])
  test(what + ' after the first message is an error there', () => {
    const { code, at, line: row, message, repair } = problem(body)
    assert.deepEqual([code, row], ['E_SYNTAX', line])
    assert.ok(at && late.includes(at), at)
    assert.match(message + ' ' + repair, /before the first message/i)
  })

for (const [statement, at] of [
  ['loop Daily\na->>b: Hi\nend', 'loop'],
  ['alt Paid\na->>b: Hi\nelse Not\na->>b: No\nend', 'alt'],
  ['opt Gift\na->>b: Hi\nend', 'opt'],
  ['par One\na->>b: Hi\nand Two\nb->>a: Hi\nend', 'par'],
  ['par_over One\na->>b: Hi\nend', 'par_over'],
  ['critical Pay\na->>b: Hi\noption Fail\nb->>a: No\nend', 'critical'],
  ['break Fail\na->>b: Hi\nend', 'break'],
  ['rect rgb(1, 2, 3)\na->>b: Hi\nend', 'rect'],
  ['box Team\nparticipant c\nend', 'box'],
  ['Note over a: Hi', 'Note'],
  ['activate a', 'activate'],
  ['a->>+b: Hi', '+'],
  ['a->>()b: Hi', '()'],
  ['a()->>b: Hi', '()'],
  ['create participant c\na->>c: Hi', 'create'],
  // Mermaid takes this one without a word, though nothing ever creates the part.
  ['create participant c', 'create'],
  ['destroy b\na-xb: Bye', 'destroy'],
  ['link a: Docs @ https://example.com', 'link'],
  ['links a: {"Docs": "https://example.com"}', 'links'],
  ['properties a: {"class": "internal"}', 'properties'],
  ['details a: more', 'details'],
])
  test('Relay can’t draw ' + JSON.stringify(statement) + ' yet, and says so at ' + at, () => {
    const found = problem('a->>b: First\n' + statement)
    assert.deepEqual([found.code, found.at, found.line], ['E_UNSUPPORTED', at, 3])
  })

for (const [what, body, line] of [
  ['an arrow with no colon', 'a->>b: Hi\na->>b', 3],
  ['a kind of participant used as a keyword', 'robot d\na->>d: Hi', 2],
  ['an end with nothing to close', 'a->>b: Hi\nend', 3],
])
  test(what + ' is Mermaid’s own error, with a repair for a sequence', () => {
    const found = problem(body)
    assert.deepEqual([found.code, found.line], ['E_SYNTAX', line])
    assert.notEqual(found.at, '')
    assert.doesNotMatch(found.repair, /subgraph|flowchart|a --> b/)
  })

test('a null character is an error at the character', () => {
  const found = problem('a->>b: Hi\0there')
  assert.deepEqual([found.code, found.at, found.line, found.column], ['E_SYNTAX', '\0', 2, 10])
})

test('a header in capitals is an error, and a document leaves it alone', () => {
  const found = problem('a->>b: Hi', 'SEQUENCEDIAGRAM\n')
  assert.deepEqual([found.code, found.at], ['E_SYNTAX', 'SEQUENCEDIAGRAM'])
  const { blocks, diagnostics } = document(fence('SEQUENCEDIAGRAM\na->>b: Hi'))
  assert.deepEqual([blocks[0].disposition, diagnostics], ['preserve', []])
})

test('participants without messages are a diagram, and a header alone is an error at the header', () => {
  const { nodes, edges, sequence } = read('participant a\nactor b')
  assert.deepEqual([nodes.length, edges, sequence.items], [2, [], []])
  const found = problem('')
  assert.deepEqual([found.at, found.line], ['sequenceDiagram', 1])
})

test('a document finds a sequence below front matter, a directive and comments', () => {
  const above = '---\ntitle: Paying\n---\n%%{init: {"theme": "dark"}}%%\n%% flowchart LR\n'
  const { roots, diagnostics } = document(fence(above + header + 'a->>b: Hi'))
  assert.deepEqual([roots.length, roots[0]?.views[0].type, roots[0]?.views[0].title], [1, 'sequence', 'Paying'])
  assert.deepEqual(diagnostics.map(({ code }) => code), ['W_IGNORED'])
})

test('an error in a quoted list keeps its place in the document', () => {
  const body = ['```mermaid', 'sequenceDiagram', '  %%@relay 1', '  a->>b: Hi', '  loop Daily', '  end', '```']
  const markdown = '- > ' + body.join('\n  > ') + '\n'
  const [{ code, range }] = document(markdown).diagnostics
  assert.deepEqual([code, textAt(markdown, range), range.line], ['E_UNSUPPORTED', 'loop', 5])
})

const lines = (count, line) => Array.from({ length: count }, (_, index) => line(index + 1))
const participants = (count) => lines(count, (n) => 'participant p' + n)
const messages = (count) => lines(count, (n) => 'a->>b: m' + n)

test('12 participants, 60 messages and 80 characters fit', () => {
  const long = '😀'.repeat(80)
  const body = [...participants(12), ...lines(59, (n) => 'p1->>p2: m' + n), 'p1->>p2: ' + long]
  const { nodes, edges } = read(body.join('\n'))
  assert.deepEqual([nodes.length, edges.length, edges[59].label], [12, 60, long])
})

for (const [what, body, token] of [
  ['13 participants', participants(13), 'p13'],
  ['61 messages', messages(61), 'a->>b: m61'],
  ['81 characters', ['a->>b: ' + 'm'.repeat(81)], 'm'.repeat(81)],
])
  test(what + ' are an error in a marked diagram, and a warning that leaves the source in another', () => {
    for (const [marker, severity, disposition] of [
      [[], 'warning', 'fallback'],
      [['%%@relay 1'], 'error', 'error'],
    ]) {
      const markdown = fence(['sequenceDiagram', ...marker, ...body].join('\n'))
      const { roots, blocks, diagnostics } = document(markdown)
      assert.deepEqual(
        diagnostics.map((found) => [found.code, found.severity, found.range.line]),
        [['E_LIMIT', severity, 2 + marker.length + body.length]],
      )
      const at = textAt(markdown, diagnostics[0].range)
      assert.ok(at && token.includes(at), at)
      assert.deepEqual([roots, blocks[0].disposition], [[], disposition])
    }
  })

test('an unmarked flowchart past a limit stays source with a warning too', () => {
  const { blocks, diagnostics } = document(fence('flowchart LR\n' + lines(25, (n) => 'p' + n).join('\n')))
  assert.deepEqual(
    diagnostics.map(({ code, severity, range }) => [code, severity, range.line]),
    [['E_LIMIT', 'warning', 27]],
  )
  assert.equal(blocks[0].disposition, 'fallback')
})
