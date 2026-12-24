/** A part borrowed from an earlier view with %%@same, from the source to the page a reader opens. */
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { compile } from '@steamfield/relay'
import { compileDocument } from '@steamfield/relay/markdown'
import { decodeIndex, encodeIndex } from '@steamfield/relay/payload'
import { prepareDocument } from '@steamfield/relay/publish'
import { parse } from '@steamfield/relay/source'
import { value } from './fixtures.mjs'

const fence = (graph, ...commands) =>
  ['```mermaid', 'flowchart LR', graph, '%%@relay 1', ...commands, '```', ''].join('\n')
const shop = fence(
  `web[Website] --> orders[Orders] --> work[Background work]
orders --> stripe[Stripe]
subgraph ops[Operations]
logs[Logs]
end`,
  '%%@view shop "Shop"',
)
const orders = fence('orders_api[Order API] --> pricing[Pricing]\npricing --> stripe', '%%@view shop.orders')
const workGraph =
  'orders[Orders] --> refunds[Refunds]\nrefunds --> stripe[Stripe]\nrefunds --> mailer[Mailer]'
const work = (...commands) => fence(workGraph, '%%@view shop.work', ...commands)
const borrowed = shop + orders + work('%%@same stripe shop.stripe')

const partsOf = (view) => view.nodes.map(({ id, outside }) => (outside ? id + ' (outside)' : id))
const insideOf = (view, id) => view.nodes.find((node) => node.id === id).inside?.count ?? 0
const indexOf = (root) => value(decodeIndex(root.html.match(/data-relay-index>([^<]+)/)[1]))
const viewsOf = (markdown) => value(compileDocument(markdown)).roots.flatMap((root) => root.views)

/** Every finding as its code, the source it points at and the source it relates to. */
function findings(markdown) {
  const at = (range) => range && markdown.slice(range.start, range.end)
  return value(compileDocument(markdown)).diagnostics.map(({ code, range, related }) => [
    code,
    at(range),
    at(related),
  ])
}

let browser
before(async () => {
  browser = await chromium.launch()
})
after(() => browser?.close())

test('a borrowed part is drawn as one from elsewhere and is not counted again', async () => {
  const { roots, diagnostics } = value(await prepareDocument(borrowed, { strict: true }))
  const [root, , inner] = roots[0].views.map((view) => view.scene)
  assert.deepEqual(diagnostics, [])
  assert.deepEqual(partsOf(inner), ['orders (outside)', 'refunds', 'stripe (outside)', 'mailer'])
  assert.equal(insideOf(root, 'work'), 2)
  assert.deepEqual(indexOf(roots[0]).views[2].nodes, [
    { id: 'orders', inside: null, outside: true },
    { id: 'refunds', inside: null, outside: false },
    { id: 'stripe', inside: null, outside: true, same: 'shop.stripe' },
    { id: 'mailer', inside: null, outside: false },
  ])
})

test('without the command a matching ID is a separate part, and the index says nothing new', async () => {
  const { roots } = value(await prepareDocument(shop + orders + work(), { strict: true }))
  assert.equal(insideOf(roots[0].views[0].scene, 'work'), 3)
  assert.deepEqual(partsOf(roots[0].views[2].scene), ['orders (outside)', 'refunds', 'stripe', 'mailer'])
  assert.doesNotMatch(roots[0].html, /"same"/)
})

test('the explorer opens a view that borrows a part', async (t) => {
  const { roots } = value(await prepareDocument(borrowed, { strict: true }))
  const bundle = await build({
    entryPoints: ['dist/explorer/index.js'],
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'relay',
  })
  const page = await browser.newPage()
  t.after(() => page.close())
  const css = readFileSync(new URL(import.meta.resolve('@steamfield/relay/interactive.css')), 'utf8')
  await page.setContent('<style>' + css + '</style>' + roots[0].html)
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  const opened = await page.evaluate(() => {
    const mounted = relay.mountExplorer(document.querySelector('section'))
    if (!mounted.ok) return mounted.diagnostics
    mounted.value.open('shop.work')
    return mounted.value.current()
  })
  assert.equal(opened, 'shop.work')
})

test('both Markdown hosts resolve a borrowed part alike, inside a quote too', () => {
  const quoted = borrowed.replace(/^/gm, '> ')
  const [a, b] = ['remark', 'markdown-it'].map((host) => value(compileDocument(quoted, { host })))
  assert.deepEqual(a.roots, b.roots)
  assert.equal(a.roots[0].views[2].nodes[2].same, 'shop.stripe')
})

test('the command leaves the graph as it was written', () => {
  const facts = (markdown) =>
    viewsOf(markdown).map(({ nodes, edges }) => [
      nodes.map(({ id, label, shape }) => [id, label, shape]),
      edges.map(({ from, to, label }) => [from, to, label]),
    ])
  assert.deepEqual(facts(borrowed), facts(shop + orders + work()))
})

test('a part can be borrowed under another ID, and from a view that is not an ancestor', () => {
  const inner = fence('refunds --> price[Pricing]', '%%@view shop.work', '%%@same price shop.orders.pricing')
  const view = viewsOf(shop + orders + inner)[2]
  assert.deepEqual(partsOf(view), ['refunds', 'price (outside)'])
  assert.equal(view.nodes[1].same, 'shop.orders.pricing')
})

test('IDs that are also names of object members are ordinary parts', async () => {
  const root = fence('constructor[Builder] --> valueOf[Prices]\nvalueOf --> hub', '%%@view toString "Site"')
  const inner = fence(
    'a --> constructor[Builder]',
    '%%@view toString.hub',
    '%%@same constructor toString.constructor',
  )
  const { roots } = value(await prepareDocument(root + inner, { strict: true }))
  assert.equal(indexOf(roots[0]).views[1].nodes[1].same, 'toString.constructor')
  assert.deepEqual(findings(root + inner.replace('toString.constructor', 'toString.hasOwnProperty')), [
    ['E_REFERENCE', 'toString.hasOwnProperty', undefined],
  ])
})

const refused = [
  ['a missing part', work('%%@same stripe shop.paypal'), 'E_REFERENCE', 'shop.paypal'],
  ['a missing view', work('%%@same stripe shop.web.stripe'), 'E_REFERENCE', 'shop.web.stripe'],
  [
    'a later view',
    work('%%@same stripe shop.web.page') + fence('page', '%%@view shop.web'),
    'E_REFERENCE',
    'shop.web.page',
    'shop.web',
  ],
  ['its own view', work('%%@same stripe shop.work.mailer'), 'E_REFERENCE', 'shop.work.mailer', 'shop.work'],
  ['a group', work('%%@same stripe shop.ops'), 'E_REFERENCE', 'shop.ops', 'ops'],
  ['a direct neighbor', work('%%@same orders shop.orders'), 'E_CONFLICT', 'shop.orders', 'orders'],
  ['the part it opens', work('%%@same stripe shop.work'), 'E_CONFLICT', 'shop.work', 'work'],
  ['a neighbor drawn here', work('%%@same stripe shop.orders'), 'E_CONFLICT', 'shop.orders', 'orders'],
  [
    'a part borrowed here already',
    work('%%@same stripe shop.stripe', '%%@same mailer shop.stripe'),
    'E_CONFLICT',
    'shop.stripe',
    'stripe',
  ],
]
for (const [name, inner, code, token, related] of refused)
  test('a part cannot be borrowed from or as ' + name, () => {
    assert.deepEqual(findings(shop + orders + inner), [[code, token, related]])
    assert.ok(!viewsOf(shop + orders + inner).some((view) => view.path === 'shop.work'))
  })

const copies = [
  ['a neighbor', 'shop.orders.stripe', 'shop.stripe'],
  ['a part borrowed under another ID', 'shop.work.payments', 'shop.stripe'],
  [
    'a neighbor of a view inside, borrowed by the view around it',
    'shop.work.refunds.payments',
    'shop.stripe',
  ],
  ['a neighbor two levels up', 'shop.work.refunds.orders', 'shop.orders'],
]
for (const [name, path, original] of copies)
  test('a reference to ' + name + ' names the path of the original', () => {
    const outer = fence(
      'orders --> refunds --> payments\nrefunds --> mailer',
      '%%@view shop.work',
      '%%@same payments shop.stripe',
    )
    const inner = fence('orders --> job --> payments', '%%@view shop.work.refunds')
    const last = fence('page --> pay', '%%@view shop.web', '%%@same pay ' + path)
    const { diagnostics } = value(compileDocument(shop + orders + outer + inner + last))
    assert.deepEqual(
      diagnostics.map(({ code, repair }) => [code, repair]),
      [['E_REFERENCE', 'Use ' + original + '.']],
    )
  })

test('a reference to a view that failed points at what broke it', () => {
  const broken = orders.replace('pricing[Pricing]', 'pricing[Pricing')
  const [first, second] = value(
    compileDocument(shop + broken + work('%%@same stripe shop.orders.pricing')),
  ).diagnostics
  assert.deepEqual([first.code, second.code], ['E_SYNTAX', 'E_REFERENCE'])
  assert.match(second.message, /shop\.orders is unavailable/)
  assert.deepEqual(second.related, first.range)
})

test('a view with a bad reference fails, and the views inside it say so', () => {
  const inner = fence('job', '%%@view shop.work.refunds')
  assert.deepEqual(findings(shop + work('%%@same stripe shop.paypal') + inner), [
    ['E_REFERENCE', 'shop.paypal', undefined],
    ['E_REFERENCE', 'work', 'shop.paypal'],
  ])
})

test('a view needs a part of its own beside the borrowed ones', () => {
  const inner = fence('orders --> stripe', '%%@view shop.work', '%%@same stripe shop.stripe')
  assert.deepEqual(findings(shop + inner), [['E_REFERENCE', 'shop.work', undefined]])
})

test('a borrowed part cannot be opened', () => {
  const inner = fence('ledger', '%%@view shop.work.stripe')
  assert.deepEqual(findings(borrowed + inner), [['E_REFERENCE', 'stripe', 'stripe']])
})

test('another name for a borrowed part is a warning, and no name at all is fine', () => {
  const source = shop + work('%%@same stripe shop.stripe')
  assert.deepEqual(findings(source.replace('refunds --> stripe[Stripe]', 'refunds --> stripe[Payments]')), [
    ['W_SAME', 'stripe', 'stripe'],
  ])
  assert.deepEqual(findings(source.replace('refunds --> stripe[Stripe]', 'refunds --> stripe')), [])
})

test('there is nothing to borrow in a root, a diagram on its own or a single fence', async () => {
  const command = '%%@same b shop.b'
  for (const source of [fence('a --> b', '%%@view shop "Shop"', command), fence('a --> b', command)])
    assert.deepEqual(findings(source), [['E_REFERENCE', 'shop.b', undefined]])
  const body = 'flowchart LR\na --> b\n%%@relay 1\n%%@view shop.a\n' + command
  for (const { ok, diagnostics } of [
    parse(body),
    await compile(body),
    compileDocument(body, { mode: 'direct', strict: true }),
  ]) {
    assert.equal(ok, false)
    assert.deepEqual(
      diagnostics.map(({ code, range }) => [code, body.slice(range.start, range.end)]),
      [['E_REFERENCE', 'shop.b']],
    )
  }
})

const malformed = [
  ['a path without a view', ['%%@same stripe stripe'], 'E_SYNTAX', 'stripe'],
  ['an empty segment', ['%%@same stripe shop..stripe'], 'E_SYNTAX', 'shop..stripe'],
  ['no path', ['%%@same stripe'], 'E_SYNTAX', '%%@same stripe'],
  ['a part this view does not draw', ['%%@same paypal shop.stripe'], 'E_REFERENCE', 'paypal'],
  [
    'a second command for one part',
    ['%%@same stripe shop.stripe', '%%@same stripe shop.web'],
    'E_CONFLICT',
    '%%@same stripe shop.web',
    '%%@same stripe shop.stripe',
  ],
  [
    'a place after the first step',
    ['%%@step go "Go"', '%%@same stripe shop.stripe'],
    'E_SYNTAX',
    '%%@same stripe shop.stripe',
  ],
]
for (const [name, commands, code, token, related] of malformed)
  test('the command is refused with ' + name, () => {
    assert.deepEqual(findings(shop + work(...commands)), [[code, token, related]])
  })

test('the command has to follow the marker and the view declaration', () => {
  const first = fence(workGraph, '%%@same stripe shop.stripe', '%%@view shop.work')
  assert.deepEqual(findings(shop + first), [['E_SYNTAX', '%%@view shop.work', undefined]])
  const unmarked = '```mermaid\nflowchart LR\na --> b\n%%@same b shop.b\n```\n'
  assert.deepEqual(findings(unmarked), [['E_SYNTAX', '%%@same', undefined]])
})

const stripe = (index) => index.views[2].nodes[2]
const [origin, boundary, malformedValue] = [
  'Invalid borrowed part.',
  'Incorrect boundary classification.',
  'Invalid prepared value.',
]
const hostile = [
  [
    'in the root view',
    origin,
    (index) =>
      Object.assign(index.views[0].nodes[0], {
        outside: true,
        same: 'shop.gone.part',
      }),
  ],
  ['on a local part', boundary, (index) => (stripe(index).outside = false)],
  ['on a neighbor', origin, (index) => (index.views[2].nodes[0].same = 'shop.orders')],
  ['missing from an outside part', boundary, (index) => delete stripe(index).same],
  ['naming a missing part', origin, (index) => (stripe(index).same = 'shop.paypal')],
  ['naming a group', origin, (index) => (stripe(index).same = 'shop.ops')],
  ['naming a copy', origin, (index) => (stripe(index).same = 'shop.orders.stripe')],
  ['naming its own view', origin, (index) => (stripe(index).same = 'shop.work.mailer')],
  [
    'naming a later view',
    origin,
    (index) =>
      Object.assign(index.views[1].nodes[0], {
        outside: true,
        same: 'shop.work.mailer',
      }),
  ],
  ['from another run', origin, (index) => (stripe(index).same = 'site.pages.stripe')],
  // Splitting a path with no dot would drop its last letter and find the view 'shop'.
  [
    'naming no view',
    origin,
    (index) => {
      index.views[0].nodes[0].id = 'shopx'
      index.views[0].edges[0].from = 'shopx'
      stripe(index).same = 'shopx'
    },
  ],
  ['from an unknown __proto__ root', origin, (index) => (stripe(index).same = '__proto__.stripe')],
  ['that is not a path', malformedValue, (index) => (stripe(index).same = 'shop.%')],
  ['that is not text', malformedValue, (index) => (stripe(index).same = ['shop.stripe'])],
]
for (const [name, message, change] of hostile)
  test('a published index is refused with an origin ' + name, async () => {
    const index = structuredClone(value(compileDocument(borrowed)).roots[0].index)
    assert.deepEqual(value(decodeIndex(JSON.stringify(index))), index)
    change(index)
    for (const result of [decodeIndex(JSON.stringify(index)), encodeIndex(index)]) {
      assert.equal(result.ok, false)
      assert.deepEqual(
        result.diagnostics.map((d) => [d.code, d.message]),
        [['E_PAYLOAD', message]],
      )
    }
  })

test('a view still publishes when the one holding its borrowed part cannot be drawn', async () => {
  // Labels with no room between them fail the layout of Orders. Without a story it would get more room.
  const crowd = Array.from({ length: 9 }, (_, i) =>
    Array.from({ length: i }, (_, j) => `p${j} -->|${'W'.repeat(40)}| p${i}`),
  ).flat()
  const impossible = fence(crowd.join('\n'), '%%@view shop.orders', '%%@step count "Count"')
  const inner = fence('refunds --> price', '%%@view shop.work', '%%@same price shop.orders.p0')
  const { roots, diagnostics } = value(await prepareDocument(shop + impossible + inner))
  assert.deepEqual(
    diagnostics.map(({ code, path }) => [code, path]),
    [['E_LAYOUT', 'shop.orders']],
  )
  const [root, view] = roots[0].views.map(({ scene }) => scene)
  assert.deepEqual(partsOf(view), ['refunds', 'price (outside)'])
  assert.deepEqual([insideOf(root, 'orders'), insideOf(root, 'work')], [0, 1])
  assert.equal(indexOf(roots[0]).views[1].nodes[1].same, 'shop.orders.p0')
})
