import { test } from 'node:test'
import assert from 'node:assert/strict'
import { prepare, compile, renderSvg, renderFigure } from '@steamfield/relay'
import { compileDocument } from '@steamfield/relay/markdown'
import { decodeScene } from '@steamfield/relay/payload'
import { cases, value } from './fixtures.mjs'
const fence = (s) => '~~~mermaid\nflowchart LR\n' + s + '\n~~~'
const view = (source, path) => fence(source + '\n%%@relay 1\n%%@view ' + path)

test('HTML comments and literal pre blocks never claim embedded fences', () => {
  for (const host of ['markdown-it', 'remark']) {
    const hidden = fence('hidden --> x\n%%@relay 1')
    const input = '<!--\n' + hidden + '\n-->\n\n<pre>\n' + hidden + '\n</pre>\n\n' + fence('a --> b')
    const doc = value(compileDocument(input, { host }))
    assert.deepEqual(
      doc.blocks.map((b) => b.body),
      ['flowchart LR\na --> b'],
    )
  }
})
test('a flowchart with a keyword for a part stays with Mermaid unless marked', () => {
  for (const host of ['markdown-it', 'remark']) {
    const plain = value(compileDocument(fence('a --> b\nclick --> n'), { host, strict: true }))
    assert.deepEqual(
      plain.diagnostics.map((d) => [d.code, d.severity]),
      [['E_UNSUPPORTED', 'warning']],
    )
    const marked = compileDocument(fence('a --> b\nclick --> n\n%%@relay 1'), { host, strict: true })
    assert.equal(marked.diagnostics[0].code, 'E_UNSUPPORTED')
  }
})
test('an all-boundary child reserves its destination and explains descendant errors', () => {
  const source = [
    view('a --> b', 'shop "Shop"'),
    view('b', 'shop.a'),
    view('x', 'shop.a.b'),
    view('x', 'shop.a'),
    view('y', 'shop.b'),
  ].join('\n\n')
  const doc = value(compileDocument(source))
  assert.deepEqual(
    doc.diagnostics.map((d) => d.code),
    ['E_REFERENCE', 'E_REFERENCE', 'E_CONFLICT'],
  )
  assert.deepEqual(doc.diagnostics[1].related, doc.diagnostics[0].range)
  assert.deepEqual(
    doc.roots[0].views.map((v) => v.path),
    ['shop', 'shop.b'],
  )
})
test('a group interior retains a measured count, membership and readable name', async () => {
  const source = [
    view('subgraph orders[Orders]\na[API]\nend\na --> b', 'shop "Shop"'),
    view('x --> y', 'shop.orders'),
  ].join('\n\n')
  const root = value(compileDocument(source, { strict: true })).roots[0]
  const scene = value(await prepare(root.views[0]))
  for (const layout of ['wide', 'compact']) {
    const svg = value(renderSvg(scene, { layout }))
    assert.match(svg, />Orders · 2 inside<\/text>/)
    assert.match(svg, /<desc id="relay-desc">.*Orders · 2 inside — API.*<\/desc>/)
  }
})
test('final state and narration cannot contradict one another on the wire', async () => {
  const scene = value(await compile(cases.checkout))
  for (const field of ['event', 'outcome', 'write']) {
    const copy = structuredClone(scene)
    if (field === 'event') copy.transcript.at(-1).events[0] = 'Refused'
    if (field === 'outcome') copy.transcript.at(-1).outcome = 'In progress'
    if (field === 'write') copy.story.steps.at(-1).timed[0].writes[0][2] = 'failed'
    assert.equal(decodeScene(JSON.stringify(copy)).diagnostics[0].code, 'E_PAYLOAD')
  }
})
test('distinct valid host names cannot collide with an asset name', async () => {
  const scene = value(await compile(cases.podcast))
  const page = ['shop', 'shop-wide', 'shop-compact']
    .map((instanceId) => value(renderFigure(scene, { instanceId })))
    .join('')
  const ids = [...page.matchAll(/ id="([^"]*)"/g)].map((m) => m[1])
  assert.deepEqual(ids, [...new Set(ids)])
})
test('reject accessor-backed or otherwise non-data options before serialization', async () => {
  const scene = value(await compile(cases.podcast))
  const hostile = {
    get instanceId() {
      throw Error('host')
    },
  }
  for (const options of [hostile, new Date(), Object.create({ instanceId: 'test' })]) {
    assert.equal(renderFigure(scene, options).diagnostics[0].code, 'E_INPUT')
    assert.equal(renderSvg(scene, options).diagnostics[0].code, 'E_INPUT')
  }
  assert.equal(
    renderSvg(scene, {
      get layout() {
        throw Error('host')
      },
    }).diagnostics[0].code,
    'E_INPUT',
  )
})
test('both directed hops have visible, named outcomes outside the accessible description', async () => {
  const scene = value(await compile(cases.foreman))
  for (const layout of ['wide', 'compact']) {
    const svg = value(renderSvg(scene, { layout, step: 'held' })).split('</desc>')[1]
    for (const label of ['Ask', 'Question']) assert.match(svg, new RegExp('>' + label + '</text>'))
  }
})

test('a reverse message keeps the protocol and its own label', async () => {
  const scene = value(
    await compile(
      'flowchart LR\n a -->|HTTPS| b\n%%@relay 1\n%%@step reply "Return"\n%%@send b -> a "Reply"',
    ),
  )
  for (const layout of ['wide', 'compact']) {
    const svg = value(renderSvg(scene, { layout })).split('</desc>')[1]
    assert.match(svg, />HTTPS<\/text>/)
    assert.match(svg, />Reply<\/text>/)
  }
})
test('inline message positions reserve the entire measured label inside the viewport', async () => {
  const scene = value(await compile(cases.foreman))
  for (const position of [
    { x: 0, y: 1 },
    { x: 3, y: 60 },
    { x: 500, y: scene.layouts.wide.height },
  ]) {
    const copy = structuredClone(scene)
    Object.assign(copy.layouts.wide.routes[0].messages[0], position)
    assert.equal(decodeScene(JSON.stringify(copy)).diagnostics[0].code, 'E_PAYLOAD')
  }
})
