/** One Mermaid fence can hold a whole run of views. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { compileDocument } from '@steamfield/relay/markdown'
import { parse } from '@steamfield/relay/source'
import { value } from './fixtures.mjs'

const fence = (body) => '~~~mermaid\n' + body + '\n~~~'
const embed = (name, body) => 'mermaid ' + name + ' {\n' + body + '\n}'
const chart = (parts) => 'flowchart LR\n' + parts
const marked = (parts) => fence(chart(parts) + '\n%%@relay 1\n%%@view shop "Shop"')
const read = (markdown, options) => value(compileDocument(markdown, { strict: true, ...options }))
const slice = (source, { start, end }) => source.slice(start, end)
const pay = embed('pay["Payments"]', 'sequenceDiagram\npay->>bank: Charge\nbank-->>pay: Approved')

function errorIn(markdown, options) {
  const result = compileDocument(markdown, { strict: true, ...options })
  assert.equal(result.ok, false)
  const errors = result.diagnostics.filter((d) => d.severity === 'error')
  assert.equal(errors.length, 1, JSON.stringify(errors))
  return errors[0]
}

test('an embed adds one part where it is written and only that part opens its body', () => {
  const markdown = marked('cart --> pay\n' + pay + '\npay --> receipt')
  const { views } = read(markdown).roots[0]
  assert.deepEqual(views.map((v) => [v.path, v.title]), [['shop', 'Shop'], ['shop.pay', 'Payments']])
  assert.deepEqual(
    views[0].nodes.map((n) => [n.id, n.label, n.inside]),
    [
      ['cart', 'cart', null],
      ['pay', 'Payments', { type: 'sequence', count: 2 }],
      ['receipt', 'receipt', null],
    ],
  )
  assert.deepEqual(views[0].edges.map((e) => [e.from, e.to]), [['cart', 'pay'], ['pay', 'receipt']])
  assert.deepEqual(views[1].edges.map((e) => e.label), ['Charge', 'Approved'])
})

test('an untitled embed in a subgraph belongs to the group and uses its ID as the title', () => {
  const source = marked('subgraph desk[Desk]\n' + embed('stock', chart('bins')) + '\nend')
  const [outer, inner] = read(source).roots[0].views
  assert.deepEqual(outer.groups.map((g) => [g.id, g.nodes, g.inside]), [['desk', ['stock'], null]])
  assert.deepEqual(outer.nodes.map((n) => [n.label, n.group, n.inside]), [
    ['stock', 'desk', { type: 'flowchart', count: 1 }],
  ])
  assert.deepEqual([inner.path, inner.title], ['shop.stock', 'stock'])
})

test('front matter in a body cannot replace the title of the part it opens', () => {
  const body = '---\ntitle: Other\n---\nsequenceDiagram\na->>b: Ready'
  const { roots, diagnostics } = read(marked(embed('desk["Till"]', body)))
  assert.deepEqual(roots[0].views.map((v) => [v.title, v.type]), [['Shop', undefined], ['Till', 'sequence']])
  assert.deepEqual(diagnostics.map((d) => d.code), ['W_IGNORED'])
})

test('parse directs an author with an embedded diagram to compileDocument', () => {
  const result = parse(chart(pay))
  assert.equal(result.ok, false)
  assert.match(result.diagnostics[0].repair, /compileDocument/)
})

const nested = (last) => embed('sales', chart(embed('orders', chart(embed('card', chart(last))))))

test('four successive embeds open all the way to a sequence', () => {
  const { views } = read(marked(nested(pay))).roots[0]
  assert.deepEqual(
    views.map((v) => [v.path, v.nodes.filter((n) => n.inside).map((n) => n.id)]),
    [
      ['shop', ['sales']],
      ['shop.sales', ['orders']],
      ['shop.sales.orders', ['card']],
      ['shop.sales.orders.card', ['pay']],
      ['shop.sales.orders.card.pay', []],
    ],
  )
})

const fifth = nested(embed('charge', chart(pay)))

test('the fifth embed exceeds the limit at its opening line', () => {
  const problem = errorIn(marked(fifth))
  assert.deepEqual([problem.code, problem.range.line], ['E_LIMIT', 11])
})

test('an unmarked chart beyond the nesting limit stays source with a warning', () => {
  const { blocks, diagnostics, roots } = read(fence(chart(fifth)))
  assert.deepEqual(diagnostics.map((d) => [d.code, d.severity, d.line]), [['E_LIMIT', 'warning', 11]])
  assert.equal(blocks[0].disposition, 'fallback')
  assert.deepEqual(roots, [])
})

// Spread the views across three branches so no individual chart reaches its part limit.
function many(last) {
  const branch = (name, count) =>
    embed(name, chart(Array.from({ length: count }, (_, i) => embed('item' + i, chart('bin'))).join('\n')))
  return marked([branch('a', 16), branch('b', 16), branch('c', last)].join('\n'))
}

test('one fence can hold 50 views including its root', () => {
  assert.equal(read(many(14)).roots[0].views.length, 50)
})

test('a 51st view in the same fence exceeds the view limit', () => {
  assert.equal(errorIn(many(15)).code, 'E_LIMIT')
})

test('a later authored root reserves its path before pasted diagrams get names', () => {
  const paste = fence(chart(pay))
  const named = marked('basket').replace('view shop', 'view diagram')
  const { roots } = read([paste, named, paste].join('\n\n'))
  assert.deepEqual(roots.map((r) => r.views.map((v) => v.path)), [
    ['diagram-2', 'diagram-2.pay'],
    ['diagram'],
    ['diagram-3', 'diagram-3.pay'],
  ])
})

test('a separate fence cannot claim the same destination as an embed', () => {
  const later = fence('flowchart LR\nledger\n%%@relay 1\n%%@view shop.pay')
  const markdown = marked(pay) + '\n\n' + later
  const problem = errorIn(markdown)
  assert.deepEqual([problem.code, slice(markdown, problem.range)], ['E_CONFLICT', 'shop.pay'])
  assert.equal(problem.range.start, markdown.lastIndexOf('shop.pay'))
  assert.equal(slice(markdown, problem.related), 'pay')
})

test('Mermaid refuses a second embed with the same ID at that ID', () => {
  const markdown = marked(pay + '\n' + embed('pay', chart('ledger')))
  const { code, range } = errorIn(markdown)
  assert.deepEqual([code, slice(markdown, range)], ['E_SYNTAX', 'pay'])
  assert.equal(range.start, markdown.lastIndexOf('pay'))
})

test('a body with an unsupported diagram names the diagram type in the source', () => {
  const markdown = marked(embed('mix', 'journey\nPay: 5: Buyer'))
  const { code, range } = errorIn(markdown)
  assert.deepEqual([code, range.line, slice(markdown, range)], ['E_UNSUPPORTED', 4, 'journey'])
})

test('an empty embed reports an error at the empty block', () => {
  const markdown = marked('mermaid pay {\n}')
  const { code, range } = errorIn(markdown)
  assert.equal(code, 'E_SYNTAX')
  assert.ok(range.line === 3 || range.line === 4)
})

test('an unclosed block explains how a trailing opening brace in a message affects nesting', () => {
  const markdown = marked(embed('pay', 'sequenceDiagram\na->>b: Start {'))
  const { code, range, repair, message } = errorIn(markdown)
  assert.deepEqual([code, slice(markdown, range)], ['E_SYNTAX', 'mermaid pay {'])
  assert.match(message, /unclosed/i)
  assert.match(repair, /\{/)
  assert.match(repair, /end|last|trail/i)
})

for (const [name, head, code, token] of [
  ['a reserved ID', 'end', 'E_SYNTAX', 'end'],
  ['an oversized title', 'pay["' + 'x'.repeat(81) + '"]', 'E_LIMIT', 'x'.repeat(81)],
]) {
  test(name + ' in an embed points to the offending text', () => {
    const markdown = marked(embed(head, chart('bank')))
    const problem = errorIn(markdown)
    assert.deepEqual([problem.code, slice(markdown, problem.range)], [code, token])
  })
}

const story = chart('api --> jobs') + '\n%%@relay 1\n%%@step submit "Submit"\n%%@send api -> jobs'

test('a marker inside a body cannot claim the fence for a marker-only host', () => {
  const { blocks, roots, diagnostics } = read(fence(chart(embed('pay', story))), { mode: 'marker' })
  assert.deepEqual([blocks[0].disposition, roots, diagnostics], ['preserve', [], []])
})

test('the orphan command scan skips commands in a body before selecting a fence', () => {
  const markdown = fence(chart(embed('pay', chart('a') + '\n%%@summary "Private"')))
  const { blocks, diagnostics } = read(markdown, { mode: 'marker' })
  assert.deepEqual([blocks[0].disposition, diagnostics], ['preserve', []])
})

test('commands in a selected body need a marker on the outer flowchart', () => {
  const { code, range, repair } = errorIn(fence(chart(embed('pay', story))))
  assert.deepEqual([code, range.line], ['E_SYNTAX', 6])
  assert.match(repair, /%%@relay 1/)
  assert.match(repair, /outer|outside|parent|containing|enclosing|surrounding/i)
})

test('commands belong to their own body even when the outer graph continues', () => {
  const markdown = marked(embed('pay', story) + '\npay --> done')
  const [outer, inner] = read(markdown, { mode: 'marker' }).roots[0].views
  assert.equal(outer.story, null)
  assert.deepEqual(outer.actions.map((a) => a.name), ['relay', 'view'])
  assert.deepEqual(inner.story.steps.map((s) => s.caption), ['Submit'])
  const send = inner.actions.find((a) => a.name === 'send')
  assert.equal(slice(markdown, send.range), '%%@send api -> jobs')
  assert.deepEqual(send.argumentRanges.map((r) => slice(markdown, r)), ['api', '->', 'jobs'])
})

test('an embedded view gets its path from the part and cannot declare a different one', () => {
  const markdown = marked(embed('pay', 'flowchart LR\napi\n%%@relay 1\n%%@view other "Other"'))
  const { range, code } = errorIn(markdown)
  assert.equal(range.line, 7)
  assert.match(code, /^E_(SYNTAX|CONFLICT)$/)
  assert.deepEqual(value(compileDocument(markdown)).roots.map((r) => r.path), ['shop'])
})

for (const host of ['remark', 'markdown-it']) {
  test(host + ' locates a nested error in the original quoted list, including CRLF and prefixes', () => {
    const bad = chart('a --> b') + '\n%%@relay 1\n%%@subtitle gone "Where?"'
    const block = marked(embed('desk', chart(embed('pay', bad))))
    const markdown = 'Orders 🛒\r\n\r\n> - ' + block.replaceAll('\n', '\r\n>   ')
    const { code, line, column, range } = errorIn(markdown, { host })
    const start = markdown.indexOf('gone')
    assert.deepEqual([code, line, column], ['E_REFERENCE', 11, 17])
    assert.deepEqual(range, { line: 11, column: 17, endColumn: 21, start, end: start + 4 })
  })
}
