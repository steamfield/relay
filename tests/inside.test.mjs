/** What a view inside a part, a group, a box or a participant means, whatever type is on either side. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { checkMarkdown, describe, partAt, renamePart } from '@steamfield/relay/author'
import { compileDocument } from '@steamfield/relay/markdown'
import { prepareDocument } from '@steamfield/relay/publish'
import { value } from './fixtures.mjs'

const fence = (...lines) => ['```mermaid', ...lines, '```', ''].join('\n')
const flowchart = (view, graph, ...commands) =>
  fence('flowchart LR', graph, '%%@relay 1', '%%@view ' + view, ...commands)
const sequence = (view, ...lines) => fence('sequenceDiagram', '%%@relay 1', '%%@view ' + view, ...lines)

const compiled = (markdown) => value(compileDocument(markdown))
/** The last view of a document without a problem in it. */
function innermost(markdown) {
  const { roots, diagnostics } = compiled(markdown)
  assert.deepEqual(diagnostics, [])
  return roots[0].views.at(-1)
}
/** Each part by its ID, and whether it is the opened part, one from outside, or new here. */
const roles = ({ nodes }) =>
  nodes.map(({ id, self, outside }) => id + (self ? ' (self)' : '') + (outside ? ' (outside)' : ''))
/** Every finding as its code and the source it points at. */
const findings = (markdown) =>
  compiled(markdown).diagnostics.map(({ code, range }) => [code, markdown.slice(range.start, range.end)])
const rename = (markdown, view, id, next) => renamePart(compiled(markdown), { root: 0, view, id }, next)
const renamed = (...args) => value(rename(...args)).markdown

const shop = flowchart('shop "Shop"', 'checkout[Checkout] --> payments[Payments] --> bank[Card provider]')
const charge = [
  'participant checkout as Checkout',
  'participant payments as Payments',
  'participant bank as Card provider',
  'checkout->>payments: Pay for order',
  'payments->>bank: Charge $42',
  'alt Approved',
  'bank-->>payments: Approved',
  'payments-->>checkout: Paid',
  'else Declined',
  'bank-->>payments: Declined',
  'end',
]
const checkout = shop + sequence('shop.payments', ...charge)
const backend = flowchart(
  'shop "Shop"',
  `subgraph backend[Backend]
api[API] --> db[(Orders)]
end
web[Website] --> api
db --> mail[Mail]
audit[Audit]`,
)
/** Groups three deep, with a link out of the innermost and one that ends on the outermost. */
const nested = flowchart(
  'shop "Shop"',
  `subgraph backend[Backend]
api[API]
subgraph data[Data]
db[(Orders)]
subgraph archive[Archive]
old[(Old orders)]
end
end
end
web[Website] --> backend
api --> db
old --> tape[Tape]
audit[Audit]`,
)

test('in a sequence, the participant with the ID of the opened part is that part', () => {
  const lines = ['checkout->>payments: Pay', 'payments->>fraud: Check']
  const view = innermost(shop + sequence('shop.payments', ...lines))
  assert.deepEqual(roles(view), ['checkout (outside)', 'payments (self)', 'fraud'])
  assert.equal(view.nodes[1].inside, null)
})

test('the index a page carries says which participant is the opened part', () => {
  const { index } = compiled(checkout).roots[0]
  assert.deepEqual(
    index.views.map(({ nodes }) => nodes.map(({ id, self, outside }) => [id, self, outside])),
    [
      [['checkout', undefined, false], ['payments', undefined, false], ['bank', undefined, false]],
      [['checkout', undefined, true], ['payments', true, false], ['bank', undefined, true]],
    ],
  )
})

test('in a sequence in a group, a participant is the group’s own part, its neighbor or a new one', () => {
  const lines = [
    'web->>api: Order', 'api->>db: Save', 'db->>mail: Send', 'api->>backend: Log', 'api->>audit: Go',
  ]
  assert.deepEqual(roles(innermost(backend + sequence('shop.backend', ...lines))), [
    'web (outside)',
    'api (self)',
    'db (self)',
    'mail (outside)',
    'backend (self)',
    'audit',
  ])
})

const depths = [
  [
    'the outermost', 'shop.backend',
    ['web (outside)', 'api (self)', 'db (self)', 'old (self)', 'tape (outside)', 'audit'],
  ],
  [
    'a middle', 'shop.data',
    ['web (outside)', 'api (outside)', 'db (self)', 'old (self)', 'tape (outside)', 'audit'],
  ],
]
for (const [name, path, expected] of depths)
  test('a sequence in ' + name + ' group knows its parts at every depth, and their neighbors', () => {
    const lines = [
      'web->>api: Order', 'api->>db: Save', 'db->>old: Move', 'old->>tape: Copy', 'api->>audit: Go',
    ]
    assert.deepEqual(roles(innermost(nested + sequence(path, ...lines))), expected)
  })

const separate = [
  [
    'a part', shop + flowchart('shop.payments', 'checkout --> payments[Desk] --> rules'),
    ['checkout (outside)', 'payments', 'rules'],
  ],
  [
    'a group', backend + flowchart('shop.backend', 'web --> api[Desk] --> cache'),
    ['web (outside)', 'api', 'cache'],
  ],
]
for (const [name, markdown, expected] of separate)
  test('a flowchart in ' + name + ' can use an ID from there for a part of its own', () => {
    assert.deepEqual(roles(innermost(markdown)), expected)
  })

/** A box around some participants. */
const boxed = (heading, ...names) => ['box' + heading, ...names.map((name) => 'participant ' + name), 'end']
const root = sequence('shop "Shop"', ...boxed(' Backend', 'api', 'db'), 'web->>api: Order')
test('a flowchart in a participant or a box draws whoever it exchanges messages with as a neighbor', () => {
  assert.deepEqual(roles(innermost(root + flowchart('shop.web', 'form --> api'))), ['form', 'api (outside)'])
  const inBox = innermost(root + flowchart('shop.Backend', 'web --> cache'))
  assert.deepEqual([inBox.title, ...roles(inBox)], ['Backend', 'web (outside)', 'cache'])
})

/** What the part or group on the way to the last view says it opens. */
async function opener(markdown, id) {
  const [{ views, html }] = value(await prepareDocument(markdown, { strict: true })).roots
  const { nodes, groups } = views[0].scene
  return { inside: [...nodes, ...groups].find((item) => item.id === id).inside, html }
}
const counts = [
  ['a sequence with no part of its own', checkout, 'payments', 'sequence', 5, '5 messages'],
  [
    'one message from a part to itself', shop + sequence('shop.payments', 'payments->>payments: Check'),
    'payments', 'sequence', 1, '1 message',
  ],
  [
    'a flowchart in a participant', root + flowchart('shop.web', 'form --> cart --> api'), 'web', 'flowchart',
    2, '2 inside',
  ],
  [
    'a flowchart in a box', root + flowchart('shop.Backend', 'web --> cache'), 'Backend', 'flowchart', 1,
    '1 inside',
  ],
]
for (const [name, markdown, id, type, count, words] of counts)
  test('what opens ' + name + ' says "' + words + '"', async () => {
    const { inside, html } = await opener(markdown, id)
    assert.deepEqual(inside, { type, count })
    assert.match(html, new RegExp(`\\b${words}\\b`))
  })

test('a sequence without messages isn’t opened, and the repair asks for one', () => {
  const markdown = shop + sequence('shop.payments', 'participant payments', 'participant fraud')
  assert.deepEqual(findings(markdown), [['E_REFERENCE', 'shop.payments']])
  const [{ message, repair }] = compiled(markdown).diagnostics
  assert.match(message + ' ' + repair, /message/i)
})

test('the opened part and the parts of an opened group can’t be opened from their own sequence', () => {
  const inside = flowchart('shop.payments.payments', 'rules')
  assert.deepEqual(findings(checkout + inside), [['E_REFERENCE', 'payments']])
  const member = sequence('shop.backend', 'api->>db: Save') + flowchart('shop.backend.db', 'table')
  assert.deepEqual(findings(backend + member), [['E_REFERENCE', 'db']])
})

const desk = 'subgraph Order desk\na --> b\nend\nb --> c'
const unnamed = [
  ['a group with a title and no ID', flowchart('shop "Shop"', desk), 'subGraph0', /subgraph id\[Title\]/],
  [
    'a box without a name', sequence('shop "Shop"', ...boxed('', 'a'), 'a->>c: Go'), 'box-1',
    /own name/,
  ],
  [
    'a box called what another is',
    sequence('shop "Shop"', ...boxed(' Desk', 'a'), ...boxed(' Desk', 'c'), 'a->>c: Go'),
    'box-2', /own name/,
  ],
  [
    'a box called what a participant is',
    sequence('shop "Shop"', ...boxed(' a', 'a'), 'a->>c: Go'), 'box-1', /own name/,
  ],
]
for (const [name, outer, id, repair] of unnamed)
  test(name + ' can’t be opened or renamed, and the error says how to name it', () => {
    const markdown = outer + flowchart('shop.' + id, 'x --> y')
    const { roots, diagnostics } = compiled(markdown)
    assert.deepEqual(diagnostics.map(({ range }) => markdown.slice(range.start, range.end)), [id])
    assert.match(diagnostics[0].repair, repair)
    assert.deepEqual(roots[0].views.map(({ path }) => path), ['shop'])
    const refused = rename(outer, 'shop', id, 'desk')
    assert.equal(refused.ok, false)
    assert.match(refused.diagnostics[0].repair, repair)
  })

const borrowed = [
  [
    'the opened part',
    checkout + flowchart('shop.bank', 'ledger --> desk', '%%@same desk shop.payments.payments'),
    'shop.payments.payments', 'shop.payments',
  ],
  [
    'a part of an opened group',
    backend +
      sequence('shop.backend', 'api->>db: Save') +
      flowchart('shop.audit', 'log --> store', '%%@same store shop.backend.db'),
    'shop.backend.db', 'shop.db',
  ],
]
for (const [name, markdown, target, original] of borrowed)
  test('a reference to ' + name + ' in its own sequence names the path of the original', () => {
    assert.deepEqual(findings(markdown), [['E_REFERENCE', target]])
    assert.equal(compiled(markdown).diagnostics[0].repair, 'Use ' + original + '.')
  })

test('a sequence can’t borrow a part of the group it opens that it draws already', () => {
  const settings = ['%%@same store shop.db', 'api->>db: Save', 'api->>store: Copy']
  assert.deepEqual(findings(backend + sequence('shop.backend', ...settings)), [['E_CONFLICT', 'shop.db']])
})

/** Names the part in every way a sequence can, with settings above, between and below the participants. */
const everywhere = (id, quoted = id) =>
  flowchart('shop "Shop"', `checkout[Checkout] --> ${id}[Payments] --> bank[Card provider]`) +
  sequence(
    'shop.' + quoted,
    'participant checkout as payments',
    `%%@kind ${quoted} gateway`,
    `participant ${id} as payments`,
    `%%@subtitle ${quoted} "payments"`,
    `checkout->>+${id}: payments`,
    `Note over ${id},bank: payments`,
    `${id}->>bank: Charge`,
    `${id}-->>-checkout: Paid`,
  )
test('the opened part is renamed from either diagram, wherever a sequence names it', () => {
  for (const view of ['shop', 'shop.payments'])
    assert.equal(renamed(everywhere('payments'), view, 'payments', 'billing'), everywhere('billing'))
})

test('a new name gets quotes in the commands of a sequence and none in its messages', () => {
  const quoted = everywhere('api.v2', '"api.v2"')
  assert.equal(renamed(everywhere('payments'), 'shop', 'payments', 'api.v2'), quoted)
  assert.equal(renamed(quoted, 'shop.api%2Ev2', 'api.v2', 'payments'), everywhere('payments'))
})

test('a cursor on a message finds the opened part, and its new name reaches the flowchart', () => {
  const document = compiled(checkout)
  const found = partAt(document, checkout.indexOf('payments->>bank') + 3)
  assert.deepEqual([found.view, found.id], ['shop.payments', 'payments'])
  const { markdown } = value(renamePart(document, found, 'billing'))
  assert.equal(markdown, checkout.replaceAll('payments', 'billing'))
})

test('a part of a group is renamed in the group and in the sequence that opens from it', () => {
  const both = (id) =>
    backend.replaceAll('db', id) + sequence('shop.backend', `api->>${id}: Save`, `${id}->>mail: Send`)
  assert.equal(renamed(both('db'), 'shop.backend', 'db', 'orders'), both('orders'))
  assert.equal(renamed(both('db'), 'shop', 'db', 'orders'), both('orders'))
})

test('a part is renamed through a flowchart, a sequence and a flowchart in that', () => {
  const three = (id) =>
    flowchart('shop "Shop"', `checkout --> ${id}[Payments]`) +
    sequence('shop.' + id, `checkout->>${id}: Pay`, `${id}->>fraud: Check`) +
    flowchart(`shop.${id}.fraud`, `${id} --> rules[Rules]`)
  for (const view of ['shop', 'shop.payments', 'shop.payments.fraud'])
    assert.equal(renamed(three('payments'), view, 'payments', 'billing'), three('billing'))
})

const titled = [
  [
    'a group with only a title',
    (id) =>
      flowchart('shop "Shop"', `subgraph ${id}\na --> b\nend\nb --> c`) + sequence('shop.' + id, 'a->>b: Go'),
    'one', 'two',
  ],
  [
    'a box',
    (id) =>
      sequence('shop "Shop"', ...boxed(' ' + id, 'a'), 'a->>b: Go') + flowchart('shop.' + id, 'x --> b'),
    'Desk', 'Office',
  ],
]
for (const [name, source, id, next] of titled)
  test(name + ' is renamed with the view inside it, and is drawn with its new name', () => {
    const markdown = renamed(source(id), 'shop', id, next)
    assert.equal(markdown, source(next))
    assert.equal(innermost(markdown).title, next)
  })

test('participants in two sequences can take a name with a space, which only commands quote', () => {
  const both = (id, quoted) =>
    sequence('shop "Shop"', `web->>${id}: Order`) +
    sequence('shop.' + quoted, `web->>${id}: Pay`, `${id}->>db: Save`)
  const markdown = renamed(both('api', 'api'), 'shop', 'api', 'API Gateway')
  assert.equal(markdown, both('API Gateway', '"API Gateway"'))
})

test('a participant that only a sequence draws can take a name a flowchart keeps for itself', () => {
  const inner = (id) => shop + sequence('shop.payments', `payments->>${id}: Check`)
  assert.equal(renamed(inner('fraud'), 'shop.payments', 'fraud', 'style'), inner('style'))
})

const store = checkout.replaceAll('shop', 'store').replace('"Shop"', '"Storefront"')
const unwritable = [
  ['a space, which a flowchart can’t hold', 'API Gateway', /Storefront|\bstore\b(?!\.)/],
  ['a comma, which a sequence can’t hold', 'a,b', /store\.payments/],
  ['a word that starts a note in a sequence', 'note', /store\.payments/],
]
for (const [name, next, diagram] of unwritable)
  test('a new name with ' + name + ' changes neither diagram, and the error says which one', () => {
    for (const view of ['store', 'store.payments']) {
      const result = rename(store, view, 'payments', next)
      assert.deepEqual(Object.keys(result), ['ok', 'diagnostics'])
      const [{ message, repair }] = result.diagnostics
      assert.match(message + ' ' + repair, diagram)
    }
  })

test('a box can’t take a name that Mermaid would read as its color', () => {
  const markdown = sequence('shop "Shop"', ...boxed(' Desk', 'a'), 'a->>b: Go')
  const { ok, diagnostics } = rename(markdown, 'shop', 'Desk', 'Blue team')
  assert.deepEqual([ok, diagnostics.map(({ code }) => code)], [false, ['E_SYNTAX']])
})

test('a new participant can’t take the ID of the part or the group’s part it would turn into', () => {
  const inPart = shop + sequence('shop.payments', 'checkout->>desk: Pay')
  const inGroup = backend + sequence('shop.backend', 'api->>desk: Save')
  const cases = [[inPart, 'shop.payments', 'payments'], [inGroup, 'shop.backend', 'db']]
  for (const [markdown, view, next] of cases) {
    const { ok, diagnostics } = rename(markdown, view, 'desk', next)
    assert.deepEqual(
      [ok, ...diagnostics.map(({ code, range }) => [code, markdown.slice(range.start, range.end)])],
      [false, ['E_CONFLICT', 'desk']],
    )
  }
})

test('a sequence in a flowchart that can’t be drawn isn’t published, and nothing opens', async () => {
  // Labels with no room between them fail the layout of Payments. Without a story it would get more room.
  const crowd = Array.from({ length: 9 }, (_, i) =>
    Array.from({ length: i }, (_, j) => `p${j} -->|${'W'.repeat(40)}| p${i}`),
  ).flat()
  const markdown =
    shop + flowchart('shop.payments', crowd.join('\n'), '%%@step count "Count"') + sequence('shop.payments.p0', 'p0->>p1: Ask')
  const { roots, diagnostics } = value(await prepareDocument(markdown))
  assert.deepEqual(diagnostics.map(({ code, path }) => [code, path]), [['E_LAYOUT', 'shop.payments']])
  assert.deepEqual(roots[0].views.map(({ scene }) => scene.path), ['shop'])
  assert.deepEqual(roots[0].views[0].scene.nodes.map(({ inside }) => inside), [null, null, null])
})

test('a summary counts the messages of a sequence beside its parts', async () => {
  const summary = value(await checkMarkdown(sequence('charge "Charge"', ...charge)))
  assert.deepEqual(summary.diagrams[0].map(({ parts, messages }) => [parts, messages]), [[3, 5]])
  assert.match(describe('pay.md', summary), /^ +charge +3 parts, 5 messages +\d+ x \d+/m)
  const short = value(await checkMarkdown(sequence('charge "Charge"', 'shop->>shop: Check')))
  assert.match(describe('pay.md', short), /1 part, 1 message\b/)
})

test('a summary says nothing of messages for a flowchart, and counts a part once in a document', async () => {
  const { diagrams, parts } = value(await checkMarkdown(checkout))
  assert.deepEqual(diagrams[0].map((view) => 'messages' in view), [false, true])
  assert.equal(diagrams[0][1].messages, 5)
  assert.equal(parts, 3)
})
