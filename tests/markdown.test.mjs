/** Test ownership, grouping, repair and source preservation through both shipped Markdown adapters. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { encodeIndex, decodeIndex } from '@steamfield/relay/payload'
import { compileDocument, tokenAt, editToken, editBlock } from '@steamfield/relay/markdown'
import { remarkRelay } from '@steamfield/relay/publish'
import remarkParse from 'remark-parse'
import { unified } from 'unified'
import { VFile } from 'vfile'
import { renderMarkdown } from '@steamfield/relay/reader'
const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const shop = read('Examples/shop.md')
const platform = read('Examples/platform.md')
const mixed = read('Examples/relay-walkthrough.md')
const fence = (body) => '~~~mermaid\n' + body + '\n~~~'
const inventory = (root) =>
  root.views.map((v) => [v.path, v.title, v.nodes.filter((n) => n.outside).map((n) => n.id)])
const shopViews = [
  ['shop', 'Shop', []],
  ['shop.payments', 'Payments', ['orders', 'bank']],
  ['shop.payments.retry', 'Retries', ['api', 'bank']],
  ['shop.orders', 'Orders', ['checkout', 'payments']],
]
const platformViews = [
  ['shop', 'Shop platform', []],
  ['shop.orders', 'Orders', ['gateway', 'payments', 'db', 'events']],
  ['shop.orders.payclient', 'Payment client', ['http', 'payments']],
]
const value = (result) => {
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics))
  return result.value
}
const failure = (result, code) => {
  assert.equal(result.ok, false)
  assert.equal(result.diagnostics[0].code, code)
  return result.diagnostics[0]
}
const nested = '> - ~~~mermaid\r\n>   flowchart LR\r\n>   A[😀] --> B\r\n>   %%@relay 1\r\n>   ~~~\r\n'
const tab = '- ```mermaid\n\tflowchart LR\n\tA[😀] --> B\n\t%%@relay 1\n  ```\n'
const duplicate = nested + '\r\n' + nested
const broken = shop.replace('api[Charge API]', 'api[Charge API')
const both = shop + '\n\nAnother system.\n\n' + platform

test('both host adapters agree on complete resolved records and original text', () => {
  for (const markdown of [both, broken, tab, nested, duplicate, mixed, read('Scenarios.md')]) {
    const { host: remark, ...a } = value(compileDocument(markdown, { host: 'remark' }))
    const { host: markdownIt, ...b } = value(compileDocument(markdown, { host: 'markdown-it' }))
    assert.deepEqual([remark, markdownIt], ['remark', 'markdown-it'])
    assert.deepEqual(a, b)
    assert.equal(a.markdown, markdown)
  }
})

for (const host of ['markdown-it', 'remark']) {
  const doc = (markdown, options = {}) => value(compileDocument(markdown, { host, ...options }))
  test(host + ' uses source order and separate root scopes for adjacent and repeated views', () => {
    for (const [markdown, expected] of [
      [both, [shopViews, platformViews]],
      [shop + '\n\n' + shop, [shopViews, shopViews]],
    ]) {
      const { roots, diagnostics } = doc(markdown)
      assert.deepEqual(roots.map(inventory), expected)
      assert.deepEqual(diagnostics, [])
      for (const { id, index, views } of roots) {
        const roundTrip = value(decodeIndex(value(encodeIndex(index))))
        assert.deepEqual(roundTrip, index)
        assert.deepEqual(
          roundTrip.views.map((v) => [v.figureId, v.path]),
          views.map((v, i) => [id + '-v' + i, v.path]),
        )
      }
      assert.notEqual(roots[0].id, roots[1].id)
      assert.notEqual(roots[0].id, doc('!\n\n' + markdown).roots[0].id)
      for (const root of roots)
        for (const { range } of root.views)
          assert.match(markdown.slice(range.start, range.end), /^```mermaid\n[^]*\n```$/)
    }
    const [map, orders] = doc(platform.replace('orders[Orders]', 'orders[Purchases]')).roots[0].views
    assert.deepEqual(
      [
        orders.title,
        map.nodes.find((n) => n.id === 'orders').inside.count,
        orders.nodes.find((n) => n.id === 'payclient').inside.count,
      ],
      ['Purchases', 6, 4],
    )
    const repeated = platform.replace('writer ==> db[(Orders)]', 'writer ==> db[(Orders)]\n  db[Different store]')
    const d = doc(repeated).diagnostics[0]
    assert.deepEqual(
      [d.code, d.line - d.related.line, repeated.slice(d.related.start, d.related.end)],
      ['E_CONFLICT', 1, 'db'],
    )
    const repaired = doc(repeated.replace('db[Different store]', 'localDb[Different store]'), { strict: true })
    assert.equal(repaired.roots[0].views[0].nodes.find((n) => n.id === 'orders').inside.count, 7)
  })

  test(host + ' retains healthy siblings and associates a descendant with a failed parent', () => {
    const { roots, diagnostics } = doc(broken + '\n\n' + platform)
    assert.deepEqual(roots.map(inventory), [[shopViews[0], shopViews[3]], platformViews])
    assert.deepEqual(
      diagnostics.map((d) => [d.code, d.range.line, d.range.column]),
      [
        ['E_SYNTAX', 34, 25],
        ['E_REFERENCE', 51, 16],
      ],
    )
    assert.equal(diagnostics[0].path, 'shop.payments')
    assert.deepEqual(diagnostics[1].related, diagnostics[0].range)
    assert.deepEqual(compileDocument(broken + '\n\n' + platform, { host, strict: true }), {
      ok: false,
      diagnostics,
    })
    const ambiguous = doc(shop.replace('%%@view shop.payments\n', '%%@view shop..payments\n'))
    assert.deepEqual(ambiguous.roots.map(inventory), [[shopViews[0]]])
    assert.equal(ambiguous.diagnostics[0].path, undefined)
    assert.deepEqual(doc(shop).roots.map(inventory), [shopViews])
  })

  test(host + ' distinguishes grouping, boundaries, duplicate destinations and changed parents', () => {
    const root = fence(
      'graph TB\nsubgraph people[Staff]\na --> b\nend\nc --> a\nb --> d\n%%@relay 1\n%%@view x "Root"',
    )
    const child = fence('graph TB\nc[Colleague] --> a --> b --> d\n%%@relay 1\n%%@view x.people')
    const detached = fence('graph TB\nz\n%%@relay 1\n%%@view x.people.c')
    const { roots, diagnostics } = doc([root, child, detached, child].join('\n\n'))
    assert.deepEqual(roots.map(inventory), [
      [
        ['x', 'Root', []],
        ['x.people', 'Staff', ['c', 'd']],
      ],
    ])
    assert.equal(roots[0].views[0].groups[0].inside.count, 2)
    assert.deepEqual(
      diagnostics.map((d) => [d.code, d.severity, d.related?.line]),
      [
        ['W_BOUNDARY', 'warning', 6],
        ['E_REFERENCE', 'error', 14],
        ['E_CONFLICT', 'error', 16],
      ],
    )
    for (const next of [
      'Text.\n\n' + child,
      child.replace(/^/gm, '> '),
      fence('journey') + '\n' + child,
      '[ref]: /test\n\n' + child,
    ]) {
      const draft = doc(root + '\n\n' + next)
      assert.deepEqual(draft.roots.map(inventory), [[['x', 'Root', []]]])
      assert.deepEqual(
        draft.diagnostics.map((d) => d.code),
        ['E_REFERENCE'],
      )
    }
    const bank = doc(shop.replace('worker --> bank[Card provider]', 'worker --> bank[Bank file]'), {
      strict: true,
    })
    assert.deepEqual(bank.roots.map(inventory), [shopViews])
    assert.deepEqual(
      bank.diagnostics.map((d) => [d.code, d.severity]),
      [['W_BOUNDARY', 'warning']],
    )
  })

  test(host + ' selects only actual mermaid fences, preserves other content and isolates errors', () => {
    const sample = doc(mixed)
    assert.deepEqual(
      sample.roots.map((root) => root.views[0].story?.total),
      [undefined, 9600, 3200, undefined],
    )
    assert.deepEqual(
      sample.blocks.map((b) => b.disposition),
      ['selected', 'selected', 'selected', 'selected'],
    )
    for (const s of ['a{{team@dev}} --> n', 'subgraph API Gateway\na\nend']) {
      const graph = doc(fence('graph LR\n' + s))
      assert.deepEqual(graph.diagnostics, [])
      assert.equal(graph.blocks[0].disposition, 'selected')
    }
    for (const s of [
      'click --> n',
      'style["x"] --> b',
    ]) {
      const body = 'graph LR\n' + s
      const plain = doc(fence(body))
      assert.deepEqual(
        plain.diagnostics.map((d) => [d.code, d.severity, d.line]),
        [['E_UNSUPPORTED', 'warning', 3]],
      )
      assert.equal(plain.blocks[0].disposition, 'fallback')
      assert.equal(doc(fence(body), { mode: 'marker' }).blocks[0].disposition, 'preserve')
      const marked = doc(fence(body + '\n%%@relay 1'), { mode: 'marker' })
      assert.deepEqual(
        marked.diagnostics.map((d) => [d.code, d.severity, d.line]),
        [['E_UNSUPPORTED', 'error', 3]],
      )
    }
    for (const mode of ['marker', 'plain']) {
      const orphan = doc(fence('graph LR\na-->b\n%%@realy 1\n%%@step x "Go"'), { mode })
      assert.deepEqual(
        orphan.diagnostics.map((d) => [d.code, d.line]),
        [['E_SYNTAX', 5]],
      )
    }
    const content = '~~~~text\n' + fence('graph LR\na --> b') + '\n~~~~\n\n> ~~~mermaid\n> graph LR\n> a --> b'
    const open = doc(content)
    assert.deepEqual(open.roots, [])
    assert.deepEqual(
      open.diagnostics.map((d) => [d.code, d.line, d.column]),
      [['E_SYNTAX', 8, 3]],
    )
    assert.equal(doc(fence('graph LR\na -->')).blocks[0].disposition, 'error')
    assert.equal(doc(fence('graph LR\na[x\0y]')).diagnostics[0].code, 'E_SYNTAX')
  })

  test(host + ' edits exactly one literal token, preserving CRLF, tab expansion and Unicode', () => {
    const expected = JSON.parse(read('tests/fixtures/scenes/ranges.json'))
    for (const [name, markdown] of Object.entries({ nested, tab, duplicate })) {
      const original = doc(markdown),
        index = original.blocks.length - 1,
        body = original.blocks[index].body
      const offset = body.lastIndexOf('B'),
        emoji = body.indexOf('😀')
      const token = value(tokenAt(markdown, host, index, offset, offset + 1))
      const { start, end, line, column } = token.range
      const check = expected.find((row) => row.name === name && row.host === host)
      assert.deepEqual([[start, end], line, column], [check.mapped, check.line, check.column])
      const edited = value(editToken(markdown, token, 'Z'))
      assert.deepEqual(Buffer.from(edited), Buffer.from(markdown.replace(/B(?![^]*B)/, 'Z')))
      assert.equal(doc(edited, { strict: true }).roots.at(-1).views[0].edges[0].to, 'Z')
      failure(editToken(markdown + '!', token, 'Z'), 'E_CONFLICT')
      failure(editToken(markdown, { ...token, text: 'other' }, 'Z'), 'E_CONFLICT')
      failure(editToken(markdown, token, 'x\ny'), 'E_INPUT')
      failure(tokenAt(markdown, host, index, emoji, emoji + 1), 'E_INPUT')
      assert.equal(value(tokenAt(markdown, host, index, emoji, emoji + 2)).text, '😀')
    }
    failure(tokenAt(tab, host, 0, 0, 1), 'E_INPUT')
  })

  test(host + ' rebuilds multiline prefixes and reparses the exact target before returning any edit', () => {
    for (const markdown of [nested, tab, duplicate]) {
      const original = doc(markdown),
        index = original.blocks.length - 1,
        body = original.blocks[index].body
      const prefix = markdown === tab ? '\n\t' : '\r\n>   '
      const target = body.replace('B', 'B\n' + (markdown === tab ? '  ' : '') + 'B --> C')
      const edited = value(editBlock(markdown, original, index, target))
      assert.equal(edited, markdown.replace(/B(?![^]*B)/, 'B' + prefix + 'B --> C'))
      assert.deepEqual(
        doc(edited, { strict: true })
          .roots.at(-1)
          .views[0].edges.map((e) => [e.from, e.to]),
        [
          ['A', 'B'],
          ['B', 'C'],
        ],
      )
      failure(editBlock(markdown + '!', original, index, target), 'E_CONFLICT')
    }
    const d = doc(nested)
    failure(editBlock(nested, d, 0, 'graph LR\n~~~\ntext'), 'E_CONFLICT')
    failure(editBlock(tab, doc(tab), 0, 'graph LR\na'), 'E_INPUT')
    assert.equal(d.markdown, nested)
  })
}

test('bad hosts, option types, document and selected fence limits fail before layout', () => {
  for (const [source, options] of [
    [null],
    [''],
    ['\ud800'],
    ['x', null],
    ['x', { host: 'no' }],
    ['x', { mode: 'bad' }],
    ['x', { strict: 1 }],
    ['x', { unknown: true }],
  ]) {
    failure(compileDocument(source, options), 'E_INPUT')
  }
  failure(compileDocument('😀'.repeat(524289)), 'E_LIMIT')
  const small = fence('graph LR\na') + '\n'
  failure(compileDocument(small.repeat(51)), 'E_LIMIT')
  assert.equal(value(compileDocument(small.repeat(51), { mode: 'marker' })).roots.length, 0)
})

test('a fence-like line parsed as content cannot silently close a selected block', () => {
  for (const host of ['markdown-it', 'remark'])
    for (const line of ['> ~~~', '    ~~~']) {
      const document = value(compileDocument('~~~mermaid\ngraph LR\na --> b\n' + line, { host }))
      assert.deepEqual(
        [document.blocks[0].closed, document.diagnostics[0].message, document.diagnostics[0].line],
        [false, 'Unclosed mermaid fence.', 1],
      )
    }
})

test('failed destinations have no published index or selected disposition', () => {
  const { blocks, roots } = value(compileDocument(broken))
  assert.deepEqual(
    blocks.map((b) => b.disposition),
    ['selected', 'error', 'error', 'selected'],
  )
  assert.deepEqual(
    roots[0].index.views.map((v) => v.path),
    ['shop', 'shop.orders'],
  )
})

test('an unmarked flowchart is found behind front matter and directives, and other types are left alone', () => {
  const disposition = (body) => compileDocument('```mermaid\n' + body + '\n```\n').value.blocks[0].disposition
  assert.equal(disposition('---\ntitle: Shop\n---\n%%{init: {\n"theme": "dark"\n}}%%\ngraph\na-->b'), 'selected')
  assert.equal(disposition('---\ntitle: Shop\nflowchart LR\na'), 'error')
  assert.equal(disposition('journey\n  title graph'), 'preserve')
})

test('a title that a view inside a part can’t use is reported', () => {
  const inside = '```mermaid\n---\ntitle: Desk\n---\nflowchart LR\nform\n%%@relay 1\n%%@view shop.web\n```\n'
  const shop = '```mermaid\nflowchart LR\nweb[Website]\n%%@relay 1\n%%@view shop "Shop"\n```\n\n'
  const { roots, diagnostics } = compileDocument(shop + inside).value
  assert.equal(roots[0].views[1].title, 'Website')
  assert.deepEqual(
    diagnostics.map(({ code, severity }) => [code, severity]),
    [['W_IGNORED', 'warning']],
  )
})

for (const host of ['markdown-it', 'remark'])
  test(`a byte order mark before a fence on the first line does not hide it from ${host}`, () => {
    const text = '```mermaid\r\nflowchart LR\r\nA --> B\r\n%%@relay 1\r\n```'
    const { blocks, roots } = value(compileDocument('\uFEFF' + text, { host }))
    assert.equal(blocks.length, 1)
    const [{ range }] = roots[0].views[0].nodes
    assert.equal(('\uFEFF' + text).slice(range.start, range.end), 'A')
  })

test('a byte order mark leaves the drawing in place, on a page and in a site', async () => {
  const first = '~~~mermaid\nflowchart LR\nA --> B\n%%@relay 1\n~~~\n'
  for (const text of [first, '# Orders\n\n' + first]) {
    const markdown = '\uFEFF' + text
    const { html } = value(await renderMarkdown(markdown))
    assert.match(html, /<figure/)
    assert.doesNotMatch(html, /~~~|<code/)
    const tree = unified().use(remarkParse).parse(markdown)
    const file = new VFile(markdown)
    await unified().use(remarkRelay).run(tree, file)
    assert.equal(tree.children.at(-1).data.hName, 'figure')
  }
})
