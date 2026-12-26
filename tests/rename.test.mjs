/** Renaming a part from any place that names it, and the renames that are refused. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { prepareDocument } from '@steamfield/relay/publish'
import { partAt, partsNamed, renamePart, renderSheet } from '@steamfield/relay/author'
import { compileDocument } from '@steamfield/relay/markdown'
import { value } from './fixtures.mjs'

const fence = (graph, ...commands) =>
  ['```mermaid', 'flowchart LR', graph, '%%@relay 1', ...commands, '```', ''].join('\n')
const rename = (markdown, view, id, next, { root = 0, ...options } = {}) =>
  renamePart(value(compileDocument(markdown, options)), { root, view, id }, next)
const renamed = (...args) => value(rename(...args)).markdown

/** Every error as its code, the source it points at and the source it relates to. */
function refusal(markdown, ...args) {
  const result = rename(markdown, ...args)
  assert.equal(result.ok, false)
  assert.deepEqual(Object.keys(result), ['ok', 'diagnostics'])
  const at = (range) => range && markdown.slice(range.start, range.end)
  return result.diagnostics.map(({ code, range, related }) => [code, at(range), at(related)])
}

const shop = `# The orders page

\`\`\`mermaid
flowchart LR
web[Website] --> orders[orders] --> stripe[Stripe]
stripe --> bank[Bank]
%%@relay 1
%%@view shop "All orders"
\`\`\`

\`\`\`mermaid
flowchart LR
cart[Cart] --> orders
%%@relay 1
%%@view shop.web
\`\`\`

\`\`\`mermaid
flowchart LR
form[Form] --> orders
%%@relay 1
%%@view shop.web.cart
\`\`\`

\`\`\`mermaid
flowchart LR
pricing[Pricing] --> stripe
%%@relay 1
%%@view shop.orders
\`\`\`

\`\`\`mermaid
flowchart LR
orders[Past orders] --> tax[Tax]
tax --> buying[orders]
%%@relay 1
%%@view shop.orders.pricing
%%@same buying shop.orders
\`\`\`

\`\`\`mermaid
flowchart LR
ledger[Ledger] --> orders
ledger --> pricing
%%@relay 1
%%@view shop.bank
%%@same orders shop.orders
%%@same pricing shop.orders.pricing
\`\`\`

The orders page again: shop.orders.
`
const shopWithSales = `# The orders page

\`\`\`mermaid
flowchart LR
web[Website] --> sales[orders] --> stripe[Stripe]
stripe --> bank[Bank]
%%@relay 1
%%@view shop "All orders"
\`\`\`

\`\`\`mermaid
flowchart LR
cart[Cart] --> sales
%%@relay 1
%%@view shop.web
\`\`\`

\`\`\`mermaid
flowchart LR
form[Form] --> sales
%%@relay 1
%%@view shop.web.cart
\`\`\`

\`\`\`mermaid
flowchart LR
pricing[Pricing] --> stripe
%%@relay 1
%%@view shop.sales
\`\`\`

\`\`\`mermaid
flowchart LR
orders[Past orders] --> tax[Tax]
tax --> buying[orders]
%%@relay 1
%%@view shop.sales.pricing
%%@same buying shop.sales
\`\`\`

\`\`\`mermaid
flowchart LR
ledger[Ledger] --> sales
ledger --> pricing
%%@relay 1
%%@view shop.bank
%%@same sales shop.sales
%%@same pricing shop.sales.pricing
\`\`\`

The orders page again: shop.orders.
`

test('a part path finds each run with that view, even when the part is missing there', () => {
  const first = fence('web --> orders', '%%@view shop "Shop"') + fence('api', '%%@view shop.orders')
  const second = fence('orders', '%%@view shop "Again"') + fence('db', '%%@view shop.orders')
  const document = value(compileDocument(first + fence('other') + second))
  assert.deepEqual(partsNamed(document, 'shop.orders.api'), [
    { root: 0, view: 'shop.orders', id: 'api', line: 1 },
    { root: 2, view: 'shop.orders', id: 'api', line: 18 },
  ])
  assert.deepEqual(partsNamed(document, 'diagram.other'), [
    { root: 1, view: 'diagram', id: 'other', line: 13 },
  ])
})

test('dots inside quoted IDs stay inside their segment and only the view is encoded', () => {
  const root = fence('api.v2 --> db', '%%@view "商品" "Shop"')
  const child = fence('line.item --> db', '%%@view "商品"."api.v2"')
  const document = value(compileDocument(root + child))
  assert.deepEqual(partsNamed(document, '"商品"."api.v2"."line.item"'), [
    { root: 0, view: '%E5%95%86%E5%93%81.api%2Ev2', id: 'line.item', line: 1 },
  ])
})

test('the path a summary gives names the same part as the one an author writes', () => {
  const document = value(compileDocument(fence('api.v2 --> db', '%%@view "api.v2" "API"')))
  const [written] = partsNamed(document, '"api.v2"."api.v2"')
  assert.deepEqual(partsNamed(document, 'api%2Ev2.api%2Ev2'), [written])
  for (const path of ['api%2ev2.db', 'api%2.db', 'api%zz.db', '%2E.db.', '"\ud800".a'])
    assert.deepEqual(partsNamed(document, path), [], path)
})

test('an incomplete path, a broken quote or an unknown view names no part', () => {
  const document = value(compileDocument(shop))
  for (const path of ['shop', 'shop.', 'shop..orders', 'shop."orders', 'shop.unknown.orders'])
    assert.deepEqual(partsNamed(document, path), [], path)
})

for (const [name, view] of [
  ['where it lives', 'shop'],
  ['a neighbor two levels down', 'shop.web.cart'],
  ['a borrowed copy', 'shop.bank'],
])
  test('a part renamed from ' + name + ' changes in every view that means it and nowhere else', () => {
    for (const host of ['markdown-it', 'remark'])
      assert.equal(renamed(shop, view, 'orders', 'sales', { host }), shopWithSales)
  })

test('the edits are in source order and give the same document', () => {
  const { edits, markdown } = value(rename(shop, 'shop', 'orders', 'sales'))
  let source = shop
  for (const { range, text } of edits.toReversed())
    source = source.slice(0, range.start) + text + source.slice(range.end)
  assert.equal(source, markdown)
  assert.deepEqual(edits[0], {
    range: { start: 60, end: 66, line: 5, column: 18, endColumn: 24 },
    text: 'sales',
  })
  for (const [i, { range }] of edits.slice(1).entries()) assert.ok(range.start >= edits[i].range.end)
})

test('a borrowed part with an ID of its own is renamed alone', () => {
  assert.equal(
    renamed(shop, 'shop.orders.pricing', 'buying', 'shopping'),
    shop.replace('buying[orders]', 'shopping[orders]').replace('%%@same buying', '%%@same shopping'),
  )
})

test('a local part that shares the spelling of another is renamed alone', () => {
  assert.equal(
    renamed(shop, 'shop.orders.pricing', 'orders', 'history'),
    shop.replace('orders[Past orders]', 'history[Past orders]'),
  )
})

const story = (ID) =>
  fence(
    `app[db] -->|db| ${ID}(db) --> disk[db]
app ==> log[Log] -.-> ${ID}
${ID} --> app`,
    '%%@view db "db"',
    '%%@summary "db"',
    `%%@kind ${ID} worker`,
    `%%@subtitle ${ID} "db"`,
    `%%@rows ${ID} disk`,
    `%%@rows app ${ID}`,
    '%%@poster db',
    '%%@step db "db"',
    `%%@send app -> ${ID} "db" attention`,
    `%%@send ${ID} -> disk`,
    `%%@state ${ID} running "db"`,
    `%%@owner disk ${ID}`,
    `%%@step free "db"`,
    '%%@owner disk -',
    `%%@owner ${ID} app`,
  )
test('links, chains and every command follow a part, and text and steps spelled the same stay', () => {
  assert.equal(renamed(story('db'), 'db', 'db', 'store'), story('store'))
})

test('a group is renamed with the path of the view inside it', () => {
  const source = (ID) =>
    fence(`subgraph ${ID}[ops]\na[A] --> b[B]\nend\nb --> c[C]`, '%%@view shop "Shop"') +
    fence('ops[Desk] --> c', `%%@view shop.${ID}`)
  assert.equal(renamed(source('ops'), 'shop', 'ops', 'staff'), source('staff'))
})

test('a part without a label is drawn with its new ID, and so is the view inside it', () => {
  const source = (ID) =>
    fence(`web --> ${ID}`, '%%@view shop "Shop"') + fence('api[API] --> web', `%%@view shop.${ID}`)
  const markdown = renamed(source('orders'), 'shop', 'orders', 'sales')
  assert.equal(markdown, source('sales'))
  assert.equal(value(compileDocument(markdown)).roots[0].views[1].title, 'sales')
})

const small = (ID) =>
  fence(`web[Web] --> ${ID}[API]\n${ID} --> db[DB]`, '%%@view shop "Shop"') +
  '\n' +
  fence('job[Job] --> db', `%%@view shop.${ID}`)
const places = {
  'CRLF lines': (source) => source.replaceAll('\n', '\r\n'),
  'a quote': (source) => source.replace(/^/gm, '> '),
  'a list with tabs': (source) => '- ' + source.replaceAll('\n', '\n\t'),
}
for (const [name, place] of Object.entries(places))
  test('a rename keeps every other byte of diagrams in ' + name, () => {
    for (const host of ['markdown-it', 'remark'])
      assert.equal(renamed(place(small('api')), 'shop', 'api', 'gateway', { host }), place(small('gateway')))
  })

test('a rename stays in its own run when two runs share a root ID', () => {
  const both = (first, second) => small(first) + '\nBetween.\n\n' + small(second)
  assert.equal(renamed(both('api', 'api'), 'shop', 'api', 'gateway'), both('gateway', 'api'))
  assert.equal(renamed(both('api', 'api'), 'shop', 'api', 'gateway', { root: 1 }), both('api', 'gateway'))
})

test('a diagram without commands is renamed too, and so is a single fence body', () => {
  const plain = '```mermaid\nflowchart LR\na --> b --> c\n```\n'
  assert.equal(
    renamed(small('api') + '\n' + plain, 'diagram', 'b', 'z', { root: 1 }),
    small('api') + '\n' + plain.replace('b', 'z'),
  )
  assert.equal(
    renamed('flowchart LR\na --> b\nb --> c', 'diagram', 'b', 'z', { mode: 'direct' }),
    'flowchart LR\na --> z\nz --> c',
  )
})

test('a rename reads the document with the host and mode it was compiled with', () => {
  // Only remark finds a fence this deep, and only marker mode allows this many diagrams.
  const deep = (source) => source.replace(/^/gm, '> '.repeat(101))
  assert.equal(renamed(deep(small('api')), 'shop', 'api', 'gateway', { host: 'remark' }), deep(small('gateway')))
  const many = '\n```mermaid\nflowchart LR\na --> b\n```\n'.repeat(50)
  assert.equal(renamed(small('api') + many, 'shop', 'api', 'gateway', { mode: 'marker' }), small('gateway') + many)
})

test('the same ID again succeeds with no edits', () => {
  assert.deepEqual(rename(shop, 'shop', 'orders', 'orders'), { ok: true, value: { markdown: shop, edits: [] } })
})

const ops = shop.replace('stripe --> bank[Bank]', 'stripe --> bank[Bank]\nsubgraph ops[Ops]\nlogs[Logs]\nend')
const refused = [
  ['an ID taken where the part lives', shop, 'shop', 'orders', 'stripe', ['E_CONFLICT', 'orders', 'stripe']],
  ['an ID taken where a copy is drawn', shop, 'shop', 'orders', 'form', ['E_CONFLICT', 'orders', 'form']],
  ['the ID of a group', ops, 'shop', 'orders', 'ops', ['E_CONFLICT', 'orders', 'ops']],
  ['a malformed ID', shop, 'shop', 'orders', 'sales[Sales]', ['E_SYNTAX', 'orders', undefined]],
  ['a reserved word', shop, 'shop', 'orders', 'end', ['E_SYNTAX', 'orders', undefined]],
  ['a Mermaid keyword', shop, 'shop', 'orders', 'style', ['E_UNSUPPORTED', 'orders', undefined]],
  ['a group keyword', ops, 'shop', 'ops', 'default', ['E_UNSUPPORTED', 'ops', undefined]],
  ['a value that is not text', shop, 'shop', 'orders', undefined, ['E_SYNTAX', 'orders', undefined]],
  [
    'an ID too long to draw as a label',
    fence('a --> b', '%%@view shop "Shop"'),
    'shop',
    'a',
    'a'.repeat(301),
    ['E_LIMIT', 'a', undefined],
  ],
]
for (const [name, source, view, id, next, expected] of refused)
  test('a part cannot be renamed to ' + name, () => {
    assert.deepEqual(refusal(source, view, id, next), [expected])
  })

test('a rename that would turn a local part into a neighbor names the view it would change', () => {
  // Orders is linked to the website, which its own view doesn't draw.
  assert.deepEqual(refusal(shop, 'shop.orders', 'pricing', 'web'), [['E_CONFLICT', 'pricing', 'web']])
  assert.match(rename(shop, 'shop.orders', 'pricing', 'web').diagnostics[0].message, /shop\.orders\.$/)
  // A view that still has a part of its own compiles, but the renamed part would no longer count as one.
  const roomy = small('api').replace('job[Job] --> db', 'job[Job] --> task[Task]')
  assert.deepEqual(refusal(roomy, 'shop.api', 'job', 'web'), [['E_CONFLICT', 'job', 'web']])
  // The other way round, the website takes the name of a part inside Orders.
  assert.deepEqual(refusal(shop, 'shop', 'web', 'pricing'), [['E_CONFLICT', 'web', 'pricing']])
  assert.match(rename(shop, 'shop', 'web', 'pricing').diagnostics[0].message, /shop\.orders\.$/)
})

test('a part, a view or a run that is not there is reported', () => {
  for (const [view, id, root] of [
    ['shop', 'paypal'],
    ['shop.paypal', 'orders'],
    ['shop', 'orders', 1],
    ['shop', 'shop'],
  ])
    assert.deepEqual(refusal(shop, view, id, 'sales', { root }), [['E_REFERENCE', undefined, undefined]])
})

test('a missing part, as partAt gives for prose, is an error and never a throw', () => {
  const document = value(compileDocument(shop))
  assert.equal(renamePart(document, partAt(document, 0), 'sales').diagnostics[0].code, 'E_INPUT')
})

test('an error anywhere in the run stops a rename, and one in another run does not', () => {
  const unclosed = fence('page[Page', '%%@view shop.web')
  const badPath = fence('page', '%%@view shop..web')
  assert.deepEqual(refusal(small('api') + unclosed, 'shop', 'api', 'gateway'), [['E_SYNTAX', '[', undefined]])
  assert.deepEqual(refusal(small('api') + badPath, 'shop', 'api', 'gateway'), [['E_SYNTAX', 'shop..web', undefined]])
  // The views after a fence that lost its declaration are cut off, and one of them names the part.
  const lost = fence('table[Table]')
  assert.deepEqual(refusal(small('api').replace('\n\n', '\n' + lost), 'shop', 'api', 'gateway'), [
    ['E_REFERENCE', 'shop', undefined],
  ])
  // The broken view is the only place that names the part, so the error explains why it isn't found.
  assert.deepEqual(refusal(small('api') + unclosed, 'shop.web', 'page', 'home'), [['E_SYNTAX', '[', undefined]])
  for (const other of [
    '\nBetween.\n\n' + unclosed,
    fence('page[Page', '%%@view site "Site"'),
    fence('page[Page]', '%%@view site "Site"') + fence('text[Text', '%%@view site.page'),
    '```mermaid\nflowchart LR\na[A\n```\n',
  ])
    assert.equal(renamed(small('api') + other, 'shop', 'api', 'gateway'), small('gateway') + other)
})

test('a mention that is only known by its fence is never edited or found', () => {
  const document = structuredClone(value(compileDocument(shop)))
  const [view] = document.roots[0].views
  view.mentions[1].range = view.range
  const { ok, diagnostics } = renamePart(document, { root: 0, view: 'shop', id: 'orders' }, 'sales')
  assert.deepEqual([ok, diagnostics[0].code, diagnostics[0].range], [false, 'E_INPUT', view.range])
  assert.equal(partAt(document, shop.indexOf('orders[orders]')), undefined)
})

/** What is named where `|` stands in the text, which must occur once in the shop. */
function named(text, source = shop) {
  const plain = text.replace('|', '')
  assert.equal(source.split(plain).length, 2, plain)
  const found = partAt(value(compileDocument(source)), source.indexOf(plain) + text.indexOf('|'))
  return found && [found.view, found.id, source.slice(found.range.start, found.range.end)]
}
const cursors = [
  ['at the start of a declaration', '|orders[orders]', ['shop', 'orders', 'orders']],
  ['just after a mention', 'cart[Cart] --> orders|', ['shop.web', 'orders', 'orders']],
  ['in a command', '%%@same or|ders', ['shop.bank', 'orders', 'orders']],
  ['in the middle of a view path', '%%@view shop.or|ders.pricing', ['shop', 'orders', 'orders']],
  ['at the end of a view path', 'shop.web.ca|rt', ['shop.web', 'cart', 'cart']],
  ['in the path of a borrowed part', 'pricing shop.orders.pri|cing', ['shop.orders', 'pricing', 'pricing']],
  ['in a root ID', '%%@view sh|op "All', undefined],
  ['in a label', 'orders[or|ders]', undefined],
  ['in prose', 'The or|ders page again', undefined],
]
for (const [name, text, expected] of cursors)
  test('a cursor ' + name + ' names ' + (expected ? 'its part' : 'nothing'), () => {
    assert.deepEqual(named(text), expected)
  })

test('a cursor in a step or a comment names nothing, and a group is a part', () => {
  const source = fence('subgraph ops[Ops]\na --> b\nend\n%% a note', '%%@view shop "Shop"', '%%@step a "Go"')
  assert.equal(named('%%@step |a', source), undefined)
  assert.equal(named('%% |a note', source), undefined)
  assert.deepEqual(named('subgraph o|ps', source), ['shop', 'ops', 'ops'])
})

test('a cursor in the second of two runs with one root ID gives that run', () => {
  const source = small('api') + '\nBetween.\n\n' + small('api')
  assert.equal(partAt(value(compileDocument(source)), source.lastIndexOf('api')).root, 1)
})

test('renaming a quoted reference to a number preserves the other names and the story', () => {
  const original = fence('web --> api[Orders]', '%%@step ask "Ask"', '%%@send web -> "api"')
  const numbered = fence('web --> 1[Orders]', '%%@step ask "Ask"', '%%@send web -> 1')
  assert.equal(renamed(original, 'diagram', 'api', '1'), numbered)
  assert.equal(
    renamed(numbered, 'diagram', '1', 'a%2Eb'),
    fence('web --> a%2Eb[Orders]', '%%@step ask "Ask"', '%%@send web -> "a%2Eb"'),
  )
})

test('a quoted root with a dot starts its own run even when its graph is broken', () => {
  const other = fence('page[Page', '%%@view "shop.v2" "Shop"')
  assert.equal(renamed(small('api') + other, 'shop', 'api', 'gateway'), small('gateway') + other)
})

test('renaming a part to a numbered ID leaves each drawing with its own file name', async () => {
  const markdown = [small('api'), small('api'), renamed(small('api'), 'shop', 'api', 'api-2')].join('\n')
  const { roots } = value(await prepareDocument(markdown, { strict: true }))
  assert.deepEqual(value(renderSheet(roots)).pictures.map(({ name }) => name), [
    'shop.png', 'shop.api.png', 'shop-2.png', 'shop.api-2.png', 'shop-3.png', 'shop.api-2-2.png',
  ])
})

test('a drawing deep inside parts with long names still gets a file name that fits', async () => {
  const [outer, inner] = ['支払い処理サービス係', '注文の受付と確認の係']
  const quoted = (...ids) => ids.map((id) => '"' + id + '"').join('.')
  const markdown = [
    ['a --> ' + outer, 'shop "Shop"'],
    ['b --> ' + inner, 'shop.' + quoted(outer)],
    ['c --> ' + outer + '\nc --> ' + inner, 'shop.' + quoted(outer, inner)],
    ['d', 'shop.' + quoted(outer, inner, outer)],
    ['e', 'shop.' + quoted(outer, inner, inner)],
  ]
    .map(([graph, view]) => '```mermaid\nflowchart LR\n' + graph + '\n%%@relay 1\n%%@view ' + view + '\n```\n')
    .join('\n')
  const { roots } = value(await prepareDocument(markdown, { strict: true }))
  const names = value(renderSheet(roots)).pictures.map(({ name }) => name)
  assert.equal(new Set(names).size, 5)
  for (const name of names) assert.ok(name.length < 255 && !/%[^0-9A-F]|%.[^0-9A-F]/.test(name), name)
})

test('a new ID that would run into its link is set apart from it', () => {
  const after = (graph, id, next) => renamed(fence(graph, '%%@view shop "Shop"'), 'shop', id, next).split('\n')[2]
  assert.equal(after('a---b', 'b', 'orders'), 'a--- orders')
  assert.equal(after('a---b---c', 'b', 'xo'), 'a--- xo ---c')
  assert.equal(after('a-->b', 'a', 'x'), 'x -->b')
  assert.equal(after('a-->b', 'a', 'api-'), 'api- -->b')
  assert.equal(after('a==>b[Box]', 'b', 'orders'), 'a==>orders[Box]')
  assert.equal(after('a-->b', 'a', 'shop1'), 'shop1-->b')
})

test('a new ID that would color another part or link is refused', () => {
  const refused = (graph, id, next) =>
    refusal('```mermaid\nflowchart LR\n' + graph + '\n```', 'diagram', id, next).map(([code, at]) => [code, at])
  assert.deepEqual(refused('A-->b\nclass A green', 'A', 'a,b'), [['E_CONFLICT', 'A']])
  assert.deepEqual(refused('A e@--> B\nclassDef slow stroke:red\nclass A slow', 'A', 'e'), [['E_CONFLICT', 'A']])
})

test('a class on a link stays with it when a part of the same name is renamed', () => {
  const graph = (part) =>
    '```mermaid\nflowchart LR\n' + part + ' e@--> B\nclassDef slow stroke:red\nclass e slow\n```'
  assert.equal(renamed(graph('e'), 'diagram', 'e', 'shop'), graph('shop'))
})

test('a participant or a box written with an entity code is found and renamed', () => {
  const source = (desk, team) =>
    '```mermaid\nsequenceDiagram\nbox ' + team + '\nparticipant shop\nend\nshop->>' + desk + ': Call\n```'
  const markdown = source('desk #35;1', 'Team #35;2')
  const document = value(compileDocument(markdown))
  for (const [written, next, edited] of [
    ['desk #35;1', 'till', source('till', 'Team #35;2')],
    ['Team #35;2', 'Sales', source('desk #35;1', 'Sales')],
  ]) {
    const { range, ...part } = partAt(document, markdown.indexOf(written) + 1)
    assert.equal(markdown.slice(range.start, range.end), written)
    assert.equal(value(renamePart(document, part, next)).markdown, edited)
  }
})

const er = (graph, ...commands) => fence(graph, ...commands).replace('flowchart LR', 'erDiagram')

test('a renamed table changes in its links, colors, commands and paths, and not in the same text', () => {
  const source = (ID) =>
    er(
      `${ID}["order"] {
int order FK "order"
}
customer ||--o{ ${ID} : order
${ID}:::order ||--|{ item : "order"
subgraph sales["order"]
${ID}
end
style ${ID} stroke:navy
class customer,${ID} order
classDef order fill:pink`,
      '%%@view shop "order"',
      `%%@subtitle ${ID} "order"`,
      '%%@legend order "order"',
    ) + er('job ||--|| task : order', `%%@view shop.${ID}`)
  assert.equal(renamed(source('order'), 'shop', 'order', 'purchase'), source('purchase'))
})

test('a renamed subgraph changes in its links, its colors and the path of the view inside', () => {
  const source = (ID) =>
    er(
      `subgraph ${ID}\norder\nend\n${ID} ||--o{ bill : sales\nstyle ${ID} fill:pink`,
      '%%@view shop "Shop"',
    ) + er('job ||--|| task : does', `%%@view shop.${ID}`)
  assert.equal(renamed(source('sales'), 'shop', 'sales', 'front'), source('front'))
})

const lineItems = (name) =>
  er(
    `order ||--|{ ${name} : holds\n${name} {\nint id PK\n}\nsubgraph sales\n${name}\nend`,
    '%%@view shop "Shop"',
    `%%@subtitle ${name} "One thing"`,
  ) + er('job ||--|| task : does', `%%@view shop.${name}`)

test('a table’s new name with a space gets quotes everywhere, and a plain one loses them', () => {
  assert.equal(renamed(lineItems('item'), 'shop', 'item', 'Order line'), lineItems('"Order line"'))
  assert.equal(renamed(lineItems('"Order line"'), 'shop', 'Order line', 'item'), lineItems('item'))
})

test('a cursor in a table’s quoted name names the table', () => {
  assert.deepEqual(named('"Order| line" : holds', lineItems('"Order line"')), [
    'shop', 'Order line', '"Order line"',
  ])
})

for (const [name, graph, next] of [
  ['with a character that quotes can’t hold', 'order ||--|| item : has', '50% off'],
  ['with a quote in it', 'order ||--|| item : has', 'the "order"'],
  // Mermaid takes no quotes in these two lines.
  ['with a space when a style line names it', 'order ||--|| item : has\nstyle order fill:pink', 'an order'],
  ['with a space when a class line names it', 'order ||--|| item : has\nclass item,order hot', 'an order'],
])
  test('a table cannot get a name ' + name, () => {
    assert.deepEqual(refusal(er(graph, '%%@view shop "Shop"'), 'shop', 'order', next), [
      ['E_SYNTAX', 'order', undefined],
    ])
  })

const code = (graph, ...commands) => fence(graph, ...commands).replace('flowchart LR', 'classDiagram')

test('a renamed class changes in its links, notes, colors, commands and paths, and not in equal text', () => {
  const source = (ID) =>
    code(
      `class ${ID}~order~["order"] {
order order
+order(order) order
}
${ID} : +order total
customer "1" --> "order" ${ID}~order~ : order
order ()-- customer
note for ${ID} "order"
<<order>> ${ID}
cssClass "customer,${ID}" order
style ${ID} stroke:navy
classDef order fill:pink
link ${ID} "/order"
namespace sales["order"] {
class ${ID}
}`,
      '%%@view shop "order"',
      `%%@subtitle ${ID} "order"`,
      '%%@legend order "order"',
    ) + code('job --> task : order', `%%@view shop.${ID}`)
  assert.equal(renamed(source('order'), 'shop', 'order', 'purchase'), source('purchase'))
})

const lineClass = (name, inList, inCommand) =>
  code(
    `class ${name}~T~ {\nint id\n}\norder --> ${name}\n${name} : int count\nnote for ${name} "One"\n` +
      `cssClass "order,${inList}" hot\nclassDef hot fill:pink`,
    '%%@view shop "Shop"',
    `%%@subtitle ${inCommand} "One thing"`,
    '%%@legend hot "Changes often"',
  ) + code('job --> task', `%%@view shop.${inCommand}`)
const spaced = lineClass('`Order line`', 'Order line', '"Order line"')

test('a class’s new name with a space gets backticks, but not in a quoted list, and a plain one none', () => {
  const plain = lineClass('item', 'item', 'item')
  assert.equal(renamed(plain, 'shop', 'item', 'Order line'), spaced)
  assert.equal(renamed(spaced, 'shop', 'Order line', 'item'), plain)
})

test('a cursor in a class’s name in backticks names the class, without its generic type', () => {
  assert.deepEqual(named('`Order| line`~T~', spaced), ['shop', 'Order line', '`Order line`'])
})

test('a renamed namespace changes wherever it is opened and in the path of the view inside', () => {
  const source = (ID) =>
    code(`namespace ${ID} {\nclass sales\n}\nnamespace ${ID} {\nclass bill\n}`, '%%@view shop "Shop"') +
    code('job --> task', `%%@view shop.${ID}`)
  assert.equal(renamed(source('front'), 'shop', 'front', 'back'), source('back'))
})

test('a namespace that only a name with dots makes cannot be renamed, and its classes can', () => {
  const source = (ID) => code(`namespace shop.orders {\nclass ${ID}\n}`)
  assert.equal(renamed(source('order'), 'diagram', 'order', 'purchase'), source('purchase'))
  const refused = refusal(source('order'), 'diagram', 'shop', 'store')
  assert.deepEqual(refused.map(([found]) => found), ['E_REFERENCE'])
})

for (const [name, graph, next] of [
  ['with a backtick', 'order --> item', 'the `order'],
  // Mermaid reads this word as a keyword in backticks too.
  ['that starts with the word note', 'order --> item', 'note order'],
  // Mermaid takes no backticks in this line.
  ['with a space when a style line names it', 'order --> item\nstyle order fill:pink', 'an order'],
])
  test('a class cannot get a name ' + name, () => {
    assert.deepEqual(refusal(code(graph, '%%@view shop "Shop"'), 'shop', 'order', next), [
      ['E_SYNTAX', 'order', undefined],
    ])
  })
