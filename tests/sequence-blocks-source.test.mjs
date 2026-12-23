/** What a sequence keeps besides its arrows, and the exact places an author can repair. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { validateDocument } from 'relay-diagrams/publish'
import { parse, toView } from 'relay-diagrams/source'
import { value } from './fixtures.mjs'

const header = 'sequenceDiagram\n'
const read = (body) => value(parse(header + body))
const items = (body) => value(toView(read(body))).sequence.items
const at = (source, range) => source.slice(range.start, range.end)

function problem(body, code, line, column, token) {
  const source = header + body
  const parsed = parse(source)
  assert.equal(parsed.ok, false, source)
  assert.equal(parsed.diagnostics.length, 1)
  const [found] = parsed.diagnostics
  const { range, message, repair } = found
  assert.deepEqual([found.code, found.severity], [code, 'error'])
  assert.deepEqual([range.line, range.column, at(source, range)], [line, column, token])
  assert.ok(message && repair)
  return message
}

test('each branch keeps its messages, numbering and decoded label on a shared line', () => {
  const body = 'autonumber\nalt wrap: Fee #35;1<br/>today; A->>B: Pay; else Cost #59; later; B->>A: Wait; end'
  assert.deepEqual(items(body), [
    {
      type: 'block', key: 'item-1', kind: 'alt',
      branches: [
        { key: 'item-2', text: 'Fee #1\ntoday', items: [{ type: 'message', key: 'A>B', number: '1' }] },
        { key: 'item-3', text: 'Cost ; later', items: [{ type: 'message', key: 'B>A', number: '2' }] },
      ],
    },
  ])
})

for (const [opening, section, kind] of [
  ['par Pack', 'and Ship', 'par'],
  ['par_over Pack', 'and Ship', 'par'],
  ['critical Pack', 'option Ship', 'critical'],
])
  test(opening + ' keeps later branches separate when the first has no messages', () => {
    const [block] = items(opening + '\n' + section + '\nA->>B: Go\nend')
    assert.deepEqual([block.kind, block.branches], [
      kind,
      [
        { key: 'item-2', text: 'Pack', items: [] },
        { key: 'item-3', text: 'Ship', items: [{ type: 'message', key: 'A>B' }] },
      ],
    ])
  })

test('a final empty break and branches without headings keep their places and empty text', () => {
  const body = 'participant A\nalt\nelse\nend\npar\nand\nend\ncritical\noption\nend\n' +
    'loop\nend\nopt\nend\nbreak\nend'
  assert.deepEqual(
    items(body).map(({ kind, branches }) => [kind, branches.map(({ text, items }) => [text, items])]),
    [
      ['alt', [['', []], ['', []]]],
      ['par', [['', []], ['', []]]],
      ['critical', [['', []], ['', []]]],
      ['loop', [['', []]]],
      ['opt', [['', []]]],
      ['break', [['', []]]],
    ],
  )
})

test('two nested grounds leave room for four blocks and keep the messages at each level', () => {
  const body = 'rect blue\nloop Daily\nrect green\nopt Sold\ncritical Pay\nbreak Failed\n' +
    'A->>B: Stop\nend\nend\nend\nend\nB->>A: Reply\nend\nend'
  const [outer] = items(body)
  const [loop] = outer.items
  const [inner, reply] = loop.branches[0].items
  const [opt] = inner.items
  const [critical] = opt.branches[0].items
  const [stop] = critical.branches[0].items
  assert.deepEqual([outer.type, inner.type, reply], ['ground', 'ground', { type: 'message', key: 'B>A' }])
  assert.deepEqual(
    [loop, opt, critical, stop].map(({ kind, branches }) => [kind, branches[0].text]),
    [['loop', 'Daily'], ['opt', 'Sold'], ['critical', 'Pay'], ['break', 'Failed']],
  )
  assert.deepEqual(stop.branches[0].items, [{ type: 'message', key: 'A>B' }])
})

for (const [marked, status, severity, row] of [[true, 'invalid', 'error', 8], [false, 'none', 'warning', 7]])
  test('a fifth block in a quoted list points at its keyword as a publication ' + severity, () => {
    const lines = [
      '~~~mermaid', 'sequenceDiagram', ...(marked ? ['%%@relay 1'] : []),
      'loop Daily', 'opt Sold', 'critical Pay', 'par Pack', '  break Failed', 'A->>B: Stop',
      'end', 'end', 'end', 'end', 'end', '~~~',
    ]
    const markdown = '- > ' + lines.join('\n  > ') + '\n'
    const report = value(validateDocument(markdown, { plain: true }))
    assert.equal(report.status, status)
    assert.deepEqual(
      report.diagnostics.map(({ code, severity, range }) =>
        [code, severity, range.line, range.column, at(markdown, range)]),
      [['E_LIMIT', severity, row, 7, 'break']],
    )
    assert.match(report.diagnostics[0].message, /4|four/i)
  })

test('notes introduce columns and keep their side, named order and text between messages', () => {
  const body = 'Note left of A: Before\nA->>B: Ask\nNote over B,A: wrap: Fee #35;1<br>due: now\n' +
    'Note over B: Check\nB-->>A: Done\nNote right of B: After'
  const { nodes, sequence } = read(body)
  assert.deepEqual(nodes.map(({ id }) => id), ['A', 'B'])
  assert.deepEqual(sequence.items, [
    { type: 'note', key: 'item-1', side: 'left', parts: ['A'], text: 'Before' },
    { type: 'message', key: 'A>B' },
    { type: 'note', key: 'item-2', side: 'over', parts: ['B', 'A'], text: 'Fee #1\ndue: now' },
    { type: 'note', key: 'item-3', side: 'over', parts: ['B'], text: 'Check' },
    { type: 'message', key: 'B>A' },
    { type: 'note', key: 'item-4', side: 'right', parts: ['B'], text: 'After' },
  ])
})

test('notes, bars, menus and destroy name participants at their written positions', () => {
  const body = 'participant A\nactivate A\nNote over A,B: ready\nlink B: About @ /about\n' +
    'deactivate A\ndestroy B\nA-xB: Done'
  const { mentions } = read(body)
  assert.deepEqual(
    mentions.map(({ id, range }) => [id, range.line, range.column, at(header + body, range)]),
    [
      ['A', 2, 13, 'A'], ['A', 3, 10, 'A'], ['A', 4, 11, 'A'], ['B', 4, 13, 'B'],
      ['B', 5, 6, 'B'], ['A', 6, 12, 'A'], ['B', 7, 9, 'B'], ['A', 8, 1, 'A'], ['B', 8, 4, 'B'],
    ],
  )
})

const note = '😀'.repeat(200)
test('a note holds 200 code points', () => {
  assert.equal(items('Note over A: ' + note)[0].text, note)
})

test('the 201st character makes the note text too long', () => {
  assert.match(problem('Note over A:  ' + note + 'x', 'E_LIMIT', 2, 15, note + 'x'), /200/)
})

test('explicit bars nest with a plus on the receiver and a minus on the sender', () => {
  const body = 'A->>+B: Start\nactivate B\nB-->>-A: Reply\ndeactivate B'
  const rows = items(body)
  assert.deepEqual(rows.filter(({ type }) => type === 'busy'), [
    { type: 'busy', key: 'item-1', part: 'B', on: true },
    { type: 'busy', key: 'item-2', part: 'B', on: true },
    { type: 'busy', key: 'item-3', part: 'B', on: false },
    { type: 'busy', key: 'item-4', part: 'B', on: false },
  ])
  assert.deepEqual(rows.filter(({ type }) => type === 'message').map(({ key }) => key), ['A>B', 'B>A'])
})

for (const [arrow, central, parts] of [
  ['()->>', 'from', ['A']],
  ['->>()', 'to', ['B']],
  ['()->>()', 'both', ['A', 'B']],
])
  test(arrow + ' opens a bar at each central connection without a plus', () => {
    const rows = items('A' + arrow + 'B: Call')
    const messages = rows.filter(({ type }) => type === 'message')
    assert.deepEqual(messages, [{ type: 'message', key: 'A>B', central }])
    const opened = rows.filter((item) => item.type === 'busy' && item.on)
    assert.deepEqual(opened.map(({ part }) => part).sort(), parts)
  })

test('a created actor keeps its name and a destroy marks its final exchange', () => {
  const body = 'participant A\ncreate actor P as Printer\nA->>P: Start\ndestroy P\nP-->>A: Done'
  const { nodes, sequence } = read(body)
  assert.deepEqual(nodes.map(({ id, kind, label }) => [id, kind, label]), [
    ['A', 'service', 'A'], ['P', 'person', 'Printer'],
  ])
  assert.deepEqual(sequence.items.filter(({ type }) => type !== 'message'), [
    { type: 'create', key: 'item-1', part: 'P' },
    { type: 'end', key: 'item-2', part: 'P' },
  ])
  const messages = sequence.items.filter(({ type }) => type === 'message')
  assert.deepEqual(messages.map(({ key }) => key), ['A>P', 'P>A'])
  assert.deepEqual(sequence.items.slice(0, 2).map(({ type }) => type), ['create', 'message'])
})

test('a message can reach a participant created in another branch', () => {
  const body = 'alt First\ncreate participant B\nA->>B: Start\nelse Second\n' +
    'create participant C\nA->>C: Start\nC->>B: Ask\nend'
  const [block] = items(body)
  assert.deepEqual(block.branches.map(({ items }) => items.map((item) => item.part ?? item.key)), [
    ['B', 'A>B'], ['C', 'A>C', 'C>B'],
  ])
})

test('a message after destroy stays in the diagram with a warning at that message', () => {
  const body = 'A->>B: Start\ndestroy B\nA-xB: Bye\nB->>A: Back'
  const { warnings, edges } = read(body)
  assert.deepEqual(edges.map(({ label }) => label), ['Start', 'Bye', 'Back'])
  assert.equal(warnings.length, 1)
  const [{ severity, message, range }] = warnings
  assert.deepEqual([severity, range.line, at(header + body, range)], ['warning', 5, 'B->>A: Back'])
  assert.match(message, /destroy|end/i)
})

test('a named box groups just its members, including a participant first seen outside', () => {
  const body = 'participant A\nbox Service team\nparticipant A as Agent\nactor B as Buyer\nend\nB->>C: Order'
  const { groups, nodes } = value(toView(read(body)))
  assert.deepEqual(groups, [{ id: 'Service team', label: 'Service team', nodes: ['A', 'B'], inside: 0 }])
  assert.deepEqual(nodes.map(({ id, group }) => [id, group]), [
    ['A', 'Service team'], ['B', 'Service team'], ['C', null],
  ])
})

test('unnamed and conflicting boxes skip IDs reserved by later participants and boxes', () => {
  const body = 'participant A\nbox\nparticipant B\nend\nbox Team\nparticipant C\nend\n' +
    'box Team\nparticipant D\nend\nbox A\nparticipant box-1\nend\nbox box-3\nparticipant E\nend'
  const parsed = read(body)
  assert.deepEqual(parsed.groups.map(({ id, label, generated }) => [id, label, generated]), [
    ['box-2', '', true],
    ['box-4', 'Team', true],
    ['box-5', 'Team', true],
    ['box-6', 'A', true],
    ['box-3', 'box-3', undefined],
  ])
  assert.ok(value(toView(parsed)).groups.every((group) => !('generated' in group)))
})

test('twelve boxes each have room for a participant', () => {
  const boxes = Array.from({ length: 12 }, (_, i) => 'box Team ' + i + '\nparticipant P' + i + '\nend')
  assert.equal(read(boxes.join('\n')).groups.length, 12)
})

test('box and rect colors each give one warning listing the lines of that kind', () => {
  const body = 'box red First\nparticipant A\nend\nbox rgb(0, 1, 2) Second\nparticipant B\nend\n' +
    'rect blue\nrect green\nA->>B: Hi\nend\nend'
  const { groups, warnings } = read(body)
  assert.deepEqual(groups.map(({ label }) => label), ['First', 'Second'])
  assert.deepEqual(warnings.map(({ code, severity, range }) => [code, severity, range.line]), [
    ['W_IGNORED', 'warning', 2], ['W_IGNORED', 'warning', 8],
  ])
  assert.match(warnings[0].message, /2, 5/)
  assert.match(warnings[1].message, /8, 9/)
})

test('link and links keep web, mail and relative addresses and leave out a script address', () => {
  const body = 'participant A\nlink A: Docs @ https://example.org/docs\n' +
    'links A: {"Local":"../help","Site":"http://example.org","Mail":"mailto:help@example.org"}\n' +
    'link A: Skip @ javascript:alert(1)'
  const parsed = read(body)
  assert.deepEqual(value(toView(parsed)).sequence.links, [
    { part: 'A', label: 'Docs', href: 'https://example.org/docs' },
    { part: 'A', label: 'Local', href: '../help' },
    { part: 'A', label: 'Site', href: 'http://example.org' },
    { part: 'A', label: 'Mail', href: 'mailto:help@example.org' },
  ])
  assert.deepEqual(parsed.warnings.map(({ code, range }) => [code, range.line]), [['W_IGNORED', 5]])
})

test('a links menu can introduce a participant and keep a safe sibling of an unsafe link', () => {
  const body = 'links A: {"Guide":"./guide","Old":"javascript:alert(1)"}'
  const { nodes, sequence, warnings } = read(body)
  assert.deepEqual(nodes.map(({ id }) => id), ['A'])
  assert.deepEqual(sequence.links, [{ part: 'A', label: 'Guide', href: './guide' }])
  assert.deepEqual(warnings.map(({ code, severity, range }) => [code, severity, range.line]), [
    ['W_IGNORED', 'warning', 2],
  ])
})

test('properties and details each warn once at their first keyword and list all their lines', () => {
  const body = 'participant A\nproperties A: {"class":"one"}\ndetails A: more\n' +
    'properties A: {"icon":"star"}\ndetails A: later'
  const { warnings, sequence } = read(body)
  assert.deepEqual(sequence, { items: [] })
  assert.deepEqual(warnings.map(({ code, range }) => [code, range.line, at(header + body, range)]), [
    ['W_IGNORED', 3, 'properties'], ['W_IGNORED', 4, 'details'],
  ])
  assert.match(warnings[0].message, /3, 5/)
  assert.match(warnings[1].message, /4, 6/)
})

for (const [what, body, line, column, token, reason] of [
  ['a third note participant', 'A->>B: Hi\nNote over A,B,C: Three', 3, 14, ',', /note over/i],
  ['an idle participant', 'A->>B: Hi\ndeactivate B', 3, 1, 'deactivate B', /not active/i],
  ['an unrelated destroy', 'A->>B: Hi\ndestroy B\nA->>C: Go', 3, 1, 'destroy B', /next message/i],
  ['an unrelated create', 'create participant C\nA->>B: Go', 2, 1, 'create participant C', /next message/i],
  ['a missing end', 'opt Wait\nA->>B: Hi', 2, 1, 'opt Wait', /unclosed.*opt/i],
  ['else inside opt', 'opt Wait\nA->>B: Hi\nelse No\nend', 4, 1, 'else', /else.*alt/i],
  ['a plus after a central connection', 'A->>()+B: Hi', 2, 7, '+', /participant id/i],
  ['a box in a box', 'box Outer\nbox Inner\nparticipant A\nend\nend', 2, 1, 'box Outer', /participant/i],
])
  test(what + ' keeps Mermaid’s explanation and range', () => {
    assert.match(problem(body, 'E_SYNTAX', line, column, token), reason)
  })

for (const [what, body, code, line, column, token] of [
  ['activation of an unknown participant', 'A->>B: Hi\n  activate Z', 'E_REFERENCE', 3, 12, 'Z'],
  ['creation without a message', 'A->>B: Hi\ncreate participant D', 'E_REFERENCE', 3, 20, 'D'],
  ['destruction without a message', 'A->>B: Hi\ndestroy B', 'E_REFERENCE', 3, 9, 'B'],
  ['a box with no members', 'box Empty\nend\nparticipant A', 'E_UNSUPPORTED', 2, 5, 'Empty'],
  ['a URL as a ground', 'rect url(x)\nA->>B: Hi\nend', 'E_SYNTAX', 2, 6, 'url(x)'],
  ['a CSS-wide box color', 'box inherit Team\nparticipant A\nend', 'E_SYNTAX', 2, 5, 'inherit'],
  ['a control in the opening label', '  alt  Fee #0;\nA->>B: Hi\nend', 'E_SYNTAX', 2, 8, 'Fee #0;'],
  ['a control in a later label', 'alt OK\nA->>B: Hi\nelse Bad #0;\nend', 'E_SYNTAX', 4, 6, 'Bad #0;'],
])
  test(what + ' is refused at ' + token, () => {
    problem(body, code, line, column, token)
  })

test('a participant cannot send its own creation message', () => {
  const body = 'create participant D\nD->>D: Start'
  const parsed = parse(header + body)
  assert.equal(parsed.ok, false)
  const [{ code, range, message, repair }] = parsed.diagnostics
  assert.ok(['E_CONFLICT', 'E_UNSUPPORTED', 'E_REFERENCE'].includes(code), code)
  assert.ok(['D', 'D->>D: Start'].includes(at(header + body, range)))
  assert.match(message + ' ' + repair, /creat|itself/i)
})
