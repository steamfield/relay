/** Extra line characters and invisible links change where parts sit on a wide page. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile, prepare, renderSvg } from '@steamfield/relay'
import { layout } from '@steamfield/relay/layout'
import { compileDocument } from '@steamfield/relay/markdown'
import { decodeScene, encodeScene } from '@steamfield/relay/payload'
import { parse, toView } from '@steamfield/relay/source'
import { value } from './fixtures.mjs'
import { scene } from './nested-fixtures.mjs'

const view = (body, direction = 'LR') => value(parse('flowchart ' + direction + '\n' + body))
const wide = async (body) => value(await layout(view(body), 1088))
const box = (drawing, id) => drawing.boxes.find((part) => part.id === id)

// A solid or thick line with no final mark takes one extra character.
const lines = [
  ['---', '----', 'solid', 'normal', 2],
  ['----', '-----', 'solid', 'normal', 3],
  ['-..-', '-..-', 'dotted', 'normal', 2],
  ['-...-', '-...-', 'dotted', 'normal', 3],
  ['===', '====', 'solid', 'thick', 2],
  ['====', '=====', 'solid', 'thick', 3],
]
const starts = { '': 'none', '<': 'arrow', o: 'circle', x: 'cross' }
const stops = { '': 'none', '>': 'arrow', o: 'circle', x: 'cross' }

for (const [left, from] of Object.entries(starts))
  for (const [right, to] of Object.entries(stops))
    test(`longer solid, dotted and thick lines keep their ends (${from} to ${to})`, () => {
      const ends = !left && right === '>' ? undefined : { from, to }
      for (const [marked, bare, style, weight, length] of lines) {
        const link = left + (right ? marked : bare) + right
        const { edges } = view(`a ${link} b`)
        assert.deepEqual(
          edges.map((e) => [e.from, e.to, e.style, e.weight, e.length, e.ends]),
          [['a', 'b', style, weight, length, ends]],
          link,
        )
      }
    })

test('a mixed pair of marks adds no length to an ordinary link', () => {
  const { edges } = view('a o--x b x==> c <-.-o d')
  assert.deepEqual(edges.map((edge) => 'length' in edge), [false, false, false])
})

test('the line after an inline label sets the length of the link', () => {
  const { edges } = view('a -- Buy ----> b\nb -. Pay ..-> c\nc == Ship ===> d')
  assert.deepEqual(edges.map(({ label, length }) => [label, length]), [
    ['Buy', 3], ['Pay', 2], ['Ship', 2],
  ])
})

test('each kind of line stops growing at three layers', () => {
  const { edges } = view('a -----> b -....-> c =====> d')
  assert.deepEqual(edges.map((e) => e.length), [3, 3, 3])
})

test('the layout gets even a chain made entirely of spacers, capped at three layers each', () => {
  const graph = value(toView(view('a ~~~ b ~~~~ c ~~~~~ d ~~~~~~ e')))
  assert.deepEqual(graph.edges, [])
  assert.deepEqual(graph.spacers, [
    { from: 'a', to: 'b', length: 1 },
    { from: 'b', to: 'c', length: 2 },
    { from: 'c', to: 'd', length: 3 },
    { from: 'd', to: 'e', length: 3 },
  ])
})

test('a spacer takes a Mermaid position but no number among visible links between the same parts', () => {
  const graph = value(toView(view('a ~~~ b\na pay@---->|Card| b\na --> b')))
  assert.deepEqual(graph.edges.map(({ id, label, length }) => [id, label, length]), [
    ['pay', 'Card', 3], ['a>b#2', '', undefined],
  ])
})

test('a spacer leaves room for all 40 links in a story', () => {
  const story = '%%@relay 1\n%%@step pay "Pay"\n%%@state a running'
  const graph = view('a ~~~ b\n' + 'a --> b\n'.repeat(40) + story)
  assert.equal(graph.edges.length, 40)
  assert.equal(graph.edges.at(-1).id, 'a>b#40')
})

test('joining two halves with a spacer does not emphasize them as a single path', () => {
  const { edges } = view('a --> b ~~~ c --> d')
  assert.deepEqual(edges.map(({ id, heavy }) => [id, heavy]), [['a>b', false], ['c>d', false]])
})

test('a spacer beside a single path leaves its emphasis alone', () => {
  const { edges } = view('a --> b --> c\na ~~~ c')
  assert.deepEqual(edges.map(({ id, heavy }) => [id, heavy]), [['a>b', true], ['b>c', true]])
})

test('an interior inherits the part across a link and owns the part across a spacer', () => {
  const fence = (path, body) =>
    '~~~mermaid\nflowchart LR\n' + body + '\n%%@relay 1\n%%@view ' + path + '\n~~~\n'
  const markdown = fence('shop "Shop"', 'a --> b ~~~ c') + fence('shop.b', 'a --> c')
  const { roots } = value(compileDocument(markdown, { strict: true }))
  const [parent, child] = roots[0].views
  assert.deepEqual(child.nodes.map(({ id, outside }) => [id, outside]), [['a', true], ['c', false]])
  assert.deepEqual(parent.nodes.find((n) => n.id === 'b').inside, { type: 'flowchart', count: 1 })
})

test('a spacer cannot carry a send', () => {
  const source = 'flowchart LR\na ~~~ b\n%%@relay 1\n%%@step pay "Pay"\n%%@send a -> b "Go"'
  const [{ code, range, message }] = parse(source).diagnostics
  assert.deepEqual(
    [code, range.line, range.column, source.slice(range.start, range.end)],
    ['E_REFERENCE', 5, 14, 'b'],
  )
  assert.match(message, /link/i)
})

// The path a to d marks four layers without relying on the number of pixels between them.
for (const [direction, axis] of [['LR', 'x'], ['TB', 'y']])
  for (const kind of ['link', 'spacer'])
    test(`a longer ${kind} skips one or two layers in a wide ${direction} drawing`, async () => {
      const branch = kind === 'link' ? 'a --> e\na --> f' : 'e\nf'
      const graph = structuredClone(view('a --> b --> c --> d\n' + branch, direction))
      if (kind === 'link') {
        graph.edges[3].length = 2
        graph.edges[4].length = 3
      } else {
        graph.spacers = [{ from: 'a', to: 'e', length: 2 }, { from: 'a', to: 'f', length: 3 }]
      }
      const drawing = value(await prepare(graph)).layouts.wide
      const at = (id) => box(drawing, id)[axis]
      assert.ok(at('a') < at('b') && at('b') < at('c') && at('c') < at('d'))
      assert.equal(at('e'), at('c'))
      assert.equal(at('f'), at('d'))
    })

for (const [problem, change] of [
  ['an out-of-range length', (graph) => (graph.edges[0].length = 4)],
  ['a zero-length spacer', (graph) => (graph.spacers = [{ from: 'a', to: 'b', length: 0 }])],
  ['a missing spacer end', (graph) => (graph.spacers = [{ from: 'a', to: 'absent', length: 1 }])],
])
  test('layout refuses ' + problem, async () => {
    const graph = structuredClone(view('a --> b'))
    change(graph)
    const result = await layout(graph, 1088)
    assert.equal(result.ok, false)
    assert.equal(result.diagnostics[0].code, 'E_LAYOUT')
    assert.equal(result.diagnostics[0].cause, undefined)
  })

test('a single spacer puts the second half after the first on a wide page', async () => {
  const drawing = await wide('a --> b ~~~ c --> d')
  assert.ok(box(drawing, 'c').x > box(drawing, 'b').x + box(drawing, 'b').w)
  assert.deepEqual(drawing.routes.map((r) => r.key), ['a>b', 'c>d'])
})

for (const [where, from, to] of [['inside a group', 'a', 'b'], ['leaving a group', 'b', 'c']])
  test('a long link leaves extra room ' + where, async () => {
    const body = 'subgraph g[Orders]\na --> b\nend\nb --> c'
    const gap = (g) => box(g, to).x - box(g, from).x - box(g, from).w
    const longer = await wide(body.replace(from + ' -->', from + ' ---->'))
    assert.ok(gap(longer) > gap(await wide(body)))
    assert.deepEqual(longer.groups.map((g) => g.id), ['g'])
    assert.deepEqual(longer.routes.map((r) => r.key), ['a>b', 'b>c'])
  })

for (const [body, parts, links] of [
  ['a ---->|Retry| a', ['a'], ['a>a']],
  ['a --->|Retry| b --> a', ['a', 'b'], ['a>b', 'b>a']],
])
  test('a loop with a long link keeps one route per link in ' + body, async () => {
    const drawing = await wide(body)
    assert.deepEqual(drawing.boxes.map((b) => b.id).sort(), parts)
    assert.deepEqual(drawing.routes.map((r) => r.key), links)
    assert.ok(drawing.routes[0].label)
  })

for (const [kind, body] of [['long links', 'a ---> b\nc ----> d'], ['spacers', 'a --> b ~~~~~ c --> d']])
  test('a phone keeps the same boxes and routes with ' + kind, async () => {
    const phone = async (graph) => value(await compile('flowchart LR\n' + graph)).layouts.compact
    assert.deepEqual(await phone(body), await phone('a --> b\nc --> d'))
  })

test('only real parts and links reach the drawing and published scene', async () => {
  const diagram = value(await compile('flowchart LR\na pay@----> b ~~~~|Hidden| c'))
  const page = value(encodeScene(diagram))
  const published = JSON.parse(page)
  assert.equal('spacers' in published, false)
  assert.deepEqual(published.edges.map((e) => [e.id, 'length' in e]), [['pay', false]])
  assert.doesNotMatch(page, /Hidden/)
  for (const geometry of Object.values(published.layouts)) {
    assert.deepEqual(geometry.boxes.map((b) => b.id).sort(), ['a', 'b', 'c'])
    assert.deepEqual(geometry.routes.map((r) => r.key), ['pay'])
  }
  const svg = value(renderSvg(diagram))
  assert.deepEqual([...svg.matchAll(/data-node="([^"]+)"/g)].map((m) => m[1]).sort(), ['a', 'b', 'c'])
  assert.deepEqual([...svg.matchAll(/data-route="([^"]+)"/g)].map((m) => m[1]), ['pay'])
  assert.doesNotMatch(svg, /Hidden/)
})

for (const [field, location] of [['spacers', '$'], ['length', '$.edges[0]']])
  test('a published scene refuses an injected ' + field + ' field', () => {
    const page = JSON.parse(value(encodeScene(scene)))
    if (field === 'spacers') page.spacers = [{ from: 'shop', to: 'api', length: 1 }]
    else page.edges[0].length = 2
    const decoded = decodeScene(JSON.stringify(page))
    assert.equal(decoded.ok, false)
    const [{ code, location: at }] = decoded.diagnostics
    assert.deepEqual([code, at], ['E_PAYLOAD', location])
  })
