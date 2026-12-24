/** State diagrams in views, embedded blocks, borrowing, renaming and the published format. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkMarkdown, describe, renamePart } from '@steamfield/relay/author'
import { compileDocument } from '@steamfield/relay/markdown'
import { decodeIndex, decodeScene, encodeIndex, encodeScene, validateScene } from '@steamfield/relay/payload'
import { prepareDocument } from '@steamfield/relay/publish'
import flow from './fixtures/scenes/scene.json' with { type: 'json' }
import { value } from './fixtures.mjs'
import { scene, source as shipping } from './state-regions-fixtures.mjs'

const states = (...lines) => ['stateDiagram-v2', ...lines].join('\n')
const chart = (...lines) => ['flowchart LR', ...lines].join('\n')
const embed = (head, body) => 'mermaid ' + head + ' {\n' + body + '\n}'
const plain = (body) => '~~~mermaid\n' + body + '\n~~~\n'
/** A sequence takes its settings at the top. */
const fence = (body, ...commands) => {
  const lines = body.split('\n')
  lines.splice(lines[0] === 'sequenceDiagram' ? 1 : lines.length, 0, '%%@relay 1', ...commands)
  return plain(lines.join('\n'))
}
const root = (body) => fence(body, '%%@view shop "Shop"')
const viewsOf = (markdown) => value(compileDocument(markdown, { strict: true })).roots[0].views
const at = (markdown, range) => range && markdown.slice(range.start, range.end)

test('a flowchart embedded in a state opens from that state and leaves its links alone', () => {
  const body = embed('paying["Taking the money"]', chart('api[API] --> ledger[Ledger]'))
  const [outer, inner] = viewsOf(root(states('[*] --> paying', body, 'paying --> sent')))
  assert.deepEqual(
    outer.nodes.filter((n) => !n.mark).map((n) => [n.id, n.label, n.inside]),
    [
      ['paying', 'Taking the money', { type: 'flowchart', count: 2 }],
      ['sent', 'sent', null],
    ],
  )
  assert.deepEqual(outer.edges.map((e) => e.id), ['start of diagram>paying', 'paying>sent'])
  assert.deepEqual([inner.path, inner.title, inner.edges.length], ['shop.paying', 'Taking the money', 1])
})

test('a diagram embedded in a composite state opens from a state of that group', () => {
  const markdown = root(states('state Shipping {', embed('moving', chart('van')), 'moving --> door', '}'))
  const [outer, inner] = viewsOf(markdown)
  assert.deepEqual(outer.nodes.map((n) => [n.id, n.group]), [['moving', 'Shipping'], ['door', 'Shipping']])
  assert.deepEqual([inner.path, inner.title], ['shop.moving', 'moving'])
})

/** Flowcharts and state diagrams in turn, from the outside in. */
const nested = (last) =>
  chart(embed('orders', states(embed('paying', chart(embed('card', states(embed('asking', last))))))))

test('flowcharts and state diagrams open in each other four levels down', () => {
  const views = viewsOf(root(nested(chart('bank'))))
  assert.deepEqual(
    views.map((v) => [v.path, v.type ?? 'flowchart', v.nodes.find((n) => n.inside)?.id]),
    [
      ['shop', 'flowchart', 'orders'],
      ['shop.orders', 'state', 'paying'],
      ['shop.orders.paying', 'flowchart', 'card'],
      ['shop.orders.paying.card', 'state', 'asking'],
      ['shop.orders.paying.card.asking', 'flowchart', undefined],
    ],
  )
})

test('a fifth level is refused at its opening line', () => {
  const markdown = root(nested(chart(embed('desk', states('a --> b')))))
  const { ok, diagnostics } = compileDocument(markdown, { strict: true })
  assert.equal(ok, false)
  assert.deepEqual(diagnostics.map((d) => [d.code, d.line]), [['E_LIMIT', 11]])
})

const commands = ['%%@relay 1', '%%@summary "Inner {words}"']
for (const [name, outer, inner] of [
  ['of a state diagram in a flowchart', chart, states('a --> b')],
  ['under labels with braces and quotes, in a flowchart', states, chart('a["It said } {"] --> b{"why {"}')],
  ['under labels with braces and quotes, in a state diagram', states,
    states('state "Say {" as a', 'a --> b : it’s } "so" { here')],
  ['two levels down', states, chart(embed('deep', states('a --> b', ...commands)), 'c --> deep')],
])
  test('the outer diagram never reads the commands ' + name, () => {
    const body = embed('pay["Pay {now}"]', [inner, ...commands].join('\n'))
    const markdown = fence(outer(body, 'pay --> done'), '%%@view shop "Shop"', '%%@summary "Outer"')
    const [first, second] = viewsOf(markdown)
    assert.deepEqual([first.summary, second.summary], ['Outer', 'Inner {words}'])
    assert.deepEqual(first.actions.map((a) => a.name), ['relay', 'view', 'summary'])
  })

test('a state called like an embedded block hides no command', () => {
  const body = states('state "mermaid pay {" as asking', 'asking --> done')
  const [view] = viewsOf(fence(body, '%%@view shop "Shop"', '%%@summary "Outer"'))
  assert.deepEqual([view.nodes[0].label, view.summary], ['mermaid pay {', 'Outer'])
})

test('a marker inside a state can’t claim the fence for a host that draws only marked diagrams', () => {
  const markdown = plain(states(embed('pay', [chart('a --> b'), ...commands].join('\n'))))
  const { blocks, roots, diagnostics } = value(compileDocument(markdown, { mode: 'marker' }))
  assert.deepEqual([blocks[0].disposition, roots, diagnostics], ['preserve', [], []])
})

test('a brace at the end of a text leaves the block in a state open, and the error says so', () => {
  const markdown = root(states(embed('pay', states('a --> b : Start {'))))
  const [found] = value(compileDocument(markdown)).diagnostics
  assert.deepEqual([found.code, at(markdown, found.range)], ['E_SYNTAX', 'mermaid pay {'])
  assert.match(found.repair, /\{/)
})

const outside = {
  flowchart: chart('payments[Payments] --> bank[Card provider]'),
  sequence: 'sequenceDiagram\nparticipant bank as Card provider\npayments->>bank: Charge',
  state: states('state "Card provider" as bank', 'payments --> bank'),
}
const within = {
  flowchart: chart('api --> bank'),
  sequence: 'sequenceDiagram\napi->>bank: Charge',
  state: states('[*] --> api', 'api --> bank'),
}
const nestedBank = (outer, inner) => root(outside[outer]) + fence(within[inner], '%%@view shop.payments')
for (const [inner, outer, isNeighbor, count] of [
  ['state', 'flowchart', false, 2],
  ['state', 'sequence', false, 2],
  ['flowchart', 'state', false, 2],
  ['sequence', 'state', false, 1],
  ['state', 'state', true, 1],
])
  test(`bank in a ${inner} inside a ${outer} is ${isNeighbor ? 'the neighbor' : 'its own'}`, async () => {
    const { roots, diagnostics } = value(await prepareDocument(nestedBank(outer, inner), { strict: true }))
    assert.deepEqual(diagnostics, [])
    const { label, outside } = roots[0].views[1].scene.nodes.find((n) => n.id === 'bank')
    assert.deepEqual([label, outside], isNeighbor ? ['Card provider', true] : ['bank', false])
    const { views } = value(decodeIndex(/data-relay-index>([^<]+)/.exec(roots[0].html)[1]))
    assert.equal(views[1].nodes.find((n) => n.id === 'bank').outside, isNeighbor)
    assert.deepEqual(views[0].nodes.find((n) => n.id === 'payments').inside, { type: inner, count })
  })

const order = states(
  '[*] --> placed', 'placed --> Shipping',
  'state Shipping {', '[*] --> moving', '--', '[*] --> due', '}',
  'note right of placed : Can be cancelled',
)
const orders = root(chart('web --> desk')) + fence(order, '%%@view shop.desk')

for (const [name, id] of [['a composite state', 'Shipping'], ['a state in a region', 'moving']])
  test(name + ' opens another diagram', () => {
    const views = viewsOf(orders + fence(states('packed --> gone'), '%%@view shop.desk.' + id))
    const opened = [...views[1].nodes, ...views[1].groups].filter((item) => item.inside)
    assert.deepEqual(opened.map((item) => [item.id, item.inside]), [[id, { type: 'state', count: 2 }]])
    assert.deepEqual([views[2].path, views[2].title], ['shop.desk.' + id, id])
  })

for (const [name, id, code, says] of [
  ['a start', '"start of diagram"', 'E_REFERENCE', /Only a state can hold another diagram/],
  ['a start by its short name', 'start', 'E_REFERENCE', /./],
  ['a region', '"Shipping region 1"', 'E_REFERENCE', /Only a state can hold another diagram/],
  ['a note', '"note 1"', 'E_CONFLICT', /note/],
])
  test('a view can’t open from ' + name, () => {
    const markdown = orders + fence(chart('api'), '%%@view shop.desk.' + id)
    const { diagnostics, roots } = value(compileDocument(markdown))
    assert.deepEqual(diagnostics.map((d) => [d.code, at(markdown, d.range)]), [[code, id]])
    assert.match(diagnostics[0].message, says)
    assert.equal(roots[0].views.length, 2)
  })

for (const [name, id] of [
  ['a mark', '"start of diagram"'],
  ['a region', '"Shipping region 1"'],
  ['a note', '"note 1"'],
]) {
  test(name + ' can’t be borrowed', () => {
    const path = 'shop.desk.' + id
    const markdown = orders + fence(chart('api --> copy'), '%%@view shop.web', '%%@same copy ' + path)
    const { diagnostics } = value(compileDocument(markdown))
    assert.deepEqual(diagnostics.map((d) => [d.code, at(markdown, d.range)]), [['E_REFERENCE', path]])
  })

  test(name + ' can’t stand for a part from elsewhere', () => {
    const before = root(chart('web --> desk', 'stock --> van'))
    const markdown = before + fence(order, '%%@view shop.desk', `%%@same ${id} shop.stock`)
    const { diagnostics } = value(compileDocument(markdown))
    assert.deepEqual(diagnostics.map((d) => [d.severity, at(markdown, d.range)]), [['error', id]])
  })
}

test('a part counts the states in it, and not the marks, notes or composite states', () => {
  const [outer] = viewsOf(root(chart('web --> desk')) + fence(shipping.trimEnd(), '%%@view shop.desk'))
  assert.deepEqual(outer.nodes[1].inside, { type: 'state', count: 9 })
})

test('an author and a reader are told how many states a diagram has', async () => {
  const markdown = root(chart('web --> desk')) + fence(shipping.trimEnd(), '%%@view shop.desk')
  const told = describe('order.md', value(await checkMarkdown(markdown)))
  assert.match(told, /shop\.desk +9 states/)
  assert.match(told, /shop +2 parts/)
  const { html } = value(await prepareDocument(markdown, { strict: true })).roots[0]
  assert.match(html, />9 states</)
})

const rename = (markdown, view, id, next) =>
  renamePart(value(compileDocument(markdown, { strict: true })), { root: 0, view, id }, next)
const renamed = (...args) => value(rename(...args)).markdown

for (const [name, source] of [
  ['its declaration, its links and its commands', (ID) =>
    root(states(`state "paid" as ${ID}`, `[*] --> ${ID}`, `${ID} --> closed : paid`, 'closed : paid back')) +
    fence(states('open --> shut'), '%%@view shop.closed', '%%@summary "paid"') +
    fence(chart('job[paid] --> bill'), `%%@view shop.${ID}`)],
  ['its description, but not the text of one', (ID) =>
    fence(states(`${ID} : paid`, `${ID} --> closed`), '%%@view shop "paid"', `%%@subtitle ${ID} "paid"`)],
  ['its notes', (ID) =>
    root(states(`placed --> ${ID}`, `note right of ${ID} : paid`, `note left of ${ID}`, 'paid', 'end note'))],
  ['its colors and its address', (ID) =>
    root(states(
      `placed --> ${ID}`, `${ID}:::done --> closed`, 'classDef done fill:#eeeeee', `class placed, ${ID} done`,
      `style ${ID} stroke:#333333`, `click ${ID} href "https://example.org/paid"`,
    ))],
  ['the paths in other diagrams and the copies there', (ID) =>
    root(chart('web --> desk', 'stock --> van')) +
    fence(states(`placed --> ${ID}`), '%%@view shop.desk') +
    fence(chart(`job --> ${ID}`), `%%@view shop.desk.placed`, `%%@same ${ID} shop.desk.${ID}`) +
    fence(chart('paid[paid] --> copy'), '%%@view shop.stock', `%%@same copy shop.desk.${ID}`)],
  ['an embedded block', (ID) =>
    root(states(embed(`${ID}["paid"]`, chart('paid --> bill')), `${ID} --> closed`))],
])
  test('renaming a state changes ' + name, () => {
    const view = source('paid').includes('shop.desk') ? 'shop.desk' : 'shop'
    assert.equal(renamed(source('paid'), view, 'paid', 'settled'), source('settled'))
  })

for (const [name, lines] of [
  ['with a start of its own', ['[*] --> moving', 'moving --> [*]']],
  ['with regions', ['[*] --> moving', '--', '[*] --> due']],
])
  test('renaming a composite state ' + name + ' changes its links, its note and the paths through it', () => {
    const source = (ID) =>
      root(states(
        `placed --> ${ID}`, `state ${ID} {`, ...lines, '}',
        `${ID} --> done : Shipping`, `note right of ${ID} : Shipping`,
      )) +
      fence(chart('van --> road'), `%%@view shop.${ID}`) +
      fence(chart('wheel'), `%%@view shop.${ID}.van`)
    assert.equal(renamed(source('Shipping'), 'shop', 'Shipping', 'Delivery'), source('Delivery'))
  })

test('a state and a neighbor of the part around it are renamed apart, and may end up with one name', () => {
  const source = (part, state) =>
    root(chart(`payments --> ${part}[Card provider]`)) +
    fence(states(`api --> ${state}`), '%%@view shop.payments')
  assert.equal(renamed(source('bank', 'bank'), 'shop', 'bank', 'stripe'), source('stripe', 'bank'))
  assert.equal(renamed(source('bank', 'bank'), 'shop.payments', 'bank', 'asked'), source('bank', 'asked'))
  assert.equal(renamed(source('bank', 'asked'), 'shop.payments', 'asked', 'bank'), source('bank', 'bank'))
})

const till = root(states(
  '[*] --> placed', 'state check <<choice>>', 'placed --> check', 'check --> paid', 'check --> lost',
  'state Shipping {', 'moving', '--', 'due', '}', 'note right of paid : Thanks',
))
const copied = root(chart('web --> desk', 'stock --> van')) +
  fence(states('placed --> paid', 'paid --> stock'), '%%@view shop.desk', '%%@same stock shop.stock') +
  fence(chart('job --> paid'), '%%@view shop.web', '%%@same paid shop.desk.paid')
for (const [name, markdown, view, id, next, code, says] of [
  ['a start', till, 'shop', 'start of diagram', 'begin', 'E_REFERENCE', /./],
  ['a choice', till, 'shop', 'check', 'decide', 'E_REFERENCE', /./],
  ['a region', till, 'shop', 'Shipping region 1', 'first', 'E_REFERENCE', /./],
  ['a note', till, 'shop', 'note 1', 'thanks', 'E_REFERENCE', /./],
  ['a state to the name of another', till, 'shop', 'paid', 'placed', 'E_CONFLICT', /placed/],
  ['a state to the name of a composite state', till, 'shop', 'paid', 'Shipping', 'E_CONFLICT', /Shipping/],
  ['a composite state to the name of a state', till, 'shop', 'Shipping', 'paid', 'E_CONFLICT', /paid/],
  ['a state to a name with a space', till, 'shop', 'paid', 'order paid', 'E_SYNTAX', /space/],
  ['a state to a word of Mermaid’s', till, 'shop', 'paid', 'state', 'E_SYNTAX', /state/],
  ['a composite state to a name with a space', till, 'shop', 'Shipping', 'on its way', 'E_SYNTAX', /space/],
  ['a state to a word a flowchart with its copy can’t use',
    copied, 'shop.desk', 'paid', 'end', 'E_SYNTAX', /./],
  ['a part to a name a state diagram with its copy can’t use',
    copied, 'shop', 'stock', 'in-stock', 'E_SYNTAX', /./],
])
  test('renaming ' + name + ' is refused with the reason', () => {
    const result = rename(markdown, view, id, next)
    assert.equal(result.ok, false)
    assert.deepEqual(result.diagnostics.map((d) => d.code), [code])
    assert.match(result.diagnostics[0].message, says)
  })

function changed(original, change) {
  const copy = structuredClone(original)
  change(copy)
  return copy
}
function roundTrip(input) {
  assert.deepEqual(value(validateScene(structuredClone(input))), input)
  assert.deepEqual(value(decodeScene(value(encodeScene(structuredClone(input))))), input)
}
function indexRoundTrip(input) {
  assert.deepEqual(value(decodeIndex(value(encodeIndex(structuredClone(input))))), input)
}
function refused(...results) {
  for (const { ok, diagnostics } of results) {
    assert.equal(ok, false)
    assert.deepEqual(diagnostics.map((d) => [d.code, d.cause]), [['E_PAYLOAD', undefined]])
  }
}

test('an order with two regions and two notes survives publishing', () => {
  roundTrip(scene)
  const { nodes, groups } = JSON.parse(value(encodeScene(scene)))
  assert.deepEqual(nodes.filter((n) => n.attached).map((n) => [n.id, n.shape, n.attached]), [
    ['note 1', 'note', 'placed'],
    ['note 2', 'note', 'delivered'],
  ])
  assert.deepEqual(groups.map((g) => [g.label, g.region]), [
    ['Shipping', undefined],
    ['Together, 1 of 2', { index: 1, count: 2 }],
    ['Together, 2 of 2', { index: 2, count: 2 }],
  ])
})

test('a note can belong to a composite state', () => {
  roundTrip(changed(scene, (s) => {
    Object.assign(s.nodes[16], { attached: 'Shipping', group: 'Shipping' })
    s.groups[0].nodes.push(s.nodes[16].id)
  }))
})

for (const [name, change] of [
  ['a note that belongs to nothing', (s) => delete s.nodes[16].attached],
  ['a note on a state that isn’t there', (s) => (s.nodes[16].attached = 'missing')],
  ['a note of a composite state it isn’t in', (s) => (s.nodes[16].attached = 'Shipping')],
  ['a note on another note', (s) => (s.nodes[16].attached = 'note 2')],
  ['a note on a mark', (s) => (s.nodes[16].attached = 'check')],
  ['a state that belongs to another as a note does', (s) => (s.nodes[0].attached = 'delivered')],
  ['a region that says 1 of 3', (s) => (s.groups[1].label = 'Together, 1 of 3')],
  ['two regions with the same number', (s) => {
    Object.assign(s.groups[2], { label: 'Together, 1 of 2', region: { index: 1, count: 2 } })
  }],
  ['a region past the last', (s) => {
    Object.assign(s.groups[2], { label: 'Together, 3 of 2', region: { index: 3, count: 2 } })
  }],
  ['regions that count one more than there are', (s) => {
    for (const [i, group] of s.groups.slice(1).entries())
      Object.assign(group, { label: `Together, ${i + 1} of 3`, region: { index: i + 1, count: 3 } })
  }],
  ['a region outside any composite state', (s) => delete s.groups[1].parent],
  ['a region inside the other one', (s) => (s.groups[1].parent = 'Shipping region 2')],
  ['a region that opens a diagram', (s) => (s.groups[1].inside = { type: 'flowchart', count: 1 })],
])
  test('a scene refuses ' + name, () => {
    value(validateScene(scene))
    const input = changed(scene, change)
    refused(validateScene(input), encodeScene(input), decodeScene(JSON.stringify(input)))
  })

const titled = changed(value(validateScene(flow)), (s) => {
  s.accessible = { title: 'Orders', description: 'How an order is paid.' }
})
test('a flowchart keeps its title and description for screen readers', () => roundTrip(titled))
test('a flowchart refuses a title of 81 characters for screen readers', () => {
  value(validateScene(titled))
  refused(validateScene(changed(titled, (s) => (s.accessible.title = 'a'.repeat(81)))))
})

const part = (id, extra) => ({ id, inside: null, outside: false, ...extra })
const link = (from, to) => ({ id: from + '>' + to, from, to })
const index = (nodes, edges, child) => ({
  version: 1,
  scope: 'store',
  views: [
    { figureId: 'store-v0', path: 'store', title: 'Store', nodes, edges, groups: [] },
    { figureId: 'store-v1', path: 'store.orders', title: 'Orders', groups: [], edges: [], ...child },
  ],
})
const opens = (type, count) => part('orders', { inside: { type, count } })
const published = index([opens('state', 9)], [], {
  type: 'state',
  nodes: scene.nodes.map(({ id, mark, shape }) =>
    part(id, mark ? { mark: true } : shape === 'note' ? { note: true } : {})),
  groups: scene.groups.map(({ id, nodes, parent }) =>
    ({ id, nodes, inside: null, ...(parent && { parent }) })),
  edges: scene.edges.map(({ from, to }) => link(from, to)),
})
const bankIn = (type, count) =>
  index([opens(type, count), part('bank')], [link('orders', 'bank')], {
    ...(type === 'state' && { type }),
    nodes: [part('api'), part('bank')],
  })
/** An outer state diagram beside each inner type. */
const inState = (type, count) => changed(bankIn(type, count), ({ views }) => (views[0].type = 'state'))

test('the index carries regions, and tells notes and marks from states', () => indexRoundTrip(published))
test('the index lets a state share the ID of a neighbor of the flowchart part it is in', () => {
  indexRoundTrip(bankIn('state', 2))
})
test('the index lets a flowchart part share the ID of a neighbor of the state it is in', () => {
  indexRoundTrip(inState('flowchart', 2))
})
test('the index lets a state in a state diagram be the neighbor', () => {
  indexRoundTrip(changed(inState('state', 1), ({ views }) => (views[1].nodes[1].outside = true)))
})

const full = (extra) => {
  const nodes = Array.from({ length: 30 }, (_, i) => part('state ' + i))
  for (let i = 0; i < 10; i++)
    nodes.push(part('mark ' + i, { mark: true }), part('note ' + i, { note: true }))
  return index([opens('state', 30)], [], { type: 'state', nodes: [...nodes, ...extra] })
}
test('the index carries 30 states with 20 marks and notes', () => indexRoundTrip(full([])))

/** Taking the neighbor's place lowers the count too, so only the place itself is wrong. */
const takePlace = ([outer, inner]) => {
  inner.nodes[1].outside = true
  outer.nodes[0].inside.count = 1
}
for (const [name, original, change] of [
  ['a state in the place of the flowchart’s neighbor', bankIn('state', 2), takePlace],
  ['a flowchart part in the place of the state’s neighbor', inState('flowchart', 2), takePlace],
  ['a count that includes the notes', published, ([outer]) => (outer.nodes[0].inside.count = 11)],
  ['a note that no longer says it is one', published, ([, inner]) => delete inner.nodes[16].note],
  ['a note that is also a mark', published, ([, inner]) => (inner.nodes[16].mark = true)],
  ['a 21st mark or note', full([]), ([, inner]) => inner.nodes.push(part('one more', { note: true }))],
])
  test('the index refuses ' + name, () => {
    value(encodeIndex(structuredClone(original)))
    const input = changed(original, ({ views }) => change(views))
    refused(encodeIndex(input), decodeIndex(JSON.stringify(input)))
  })
