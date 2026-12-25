/** Names and link text that take several lines, because the author broke them or because they're long. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile, renderFigure, renderSvg } from '@steamfield/relay'
import { checkMarkdown } from '@steamfield/relay/author'
import { layout } from '@steamfield/relay/layout'
import { prepareDocument } from '@steamfield/relay/publish'
import { parse } from '@steamfield/relay/source'
import { value } from './fixtures.mjs'
import { clear } from './geometry.mjs'

const view = (graph) => value(parse('flowchart LR\n' + graph))
const long = 'Sends the order with its lines, the address and how the customer wants to pay it'
assert.equal(long.length, 80)

/** The area link text covers, counting 5 px for each letter, which no letter used here is narrower than. */
function area({ label }, text) {
  const lines = label.lines ?? [text]
  const w = Math.max(...lines.map((line) => line.length)) * 5
  return { x: label.x - w / 2, y: label.y - 11, w, h: 13 + 15 * (lines.length - 1) }
}
const apart = (a, b) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y

function textClear(drawn, g) {
  const areas = g.routes.flatMap((route, i) => (route.label ? [area(route, drawn.edges[i].label)] : []))
  for (const [i, text] of areas.entries()) {
    assert.ok(text.x >= 0 && text.x + text.w <= g.width && text.y + text.h <= g.height, 'text leaves the drawing')
    for (const other of [...g.boxes, ...areas.slice(i + 1)]) assert.ok(apart(text, other), 'text over something')
    for (const { key, points } of g.routes)
      for (const [j, b] of points.slice(1).entries()) {
        const a = points[j]
        const line = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }
        assert.ok(apart(text, line), key + ' crosses link text')
      }
  }
}

const drawings = {
  'one long text': `shop -->|${long}| bank`,
  'a long text on each of two links': `shop -->|${long}| bank\nshop -->|${long}| bank`,
  'a long text on a loop': `shop --> bank\nbank -->|${long}| bank`,
  'a broken text beside a short one': 'shop -->|asks<br/>then waits| bank\nbank -->|answers| shop',
  'a long text out of a decision': `ok{Paid?} -->|${long}| bank\nok -->|no| shop`,
  'long names': `a["${long}"] --> b["First line<br/>second line<br/>third"]`,
}
for (const [name, graph] of Object.entries(drawings))
  for (const width of [1088, 720, 328])
    test(`${name} stays clear of everything at ${width} px`, async () => {
      const drawn = view(graph)
      const g = value(await layout(drawn, width))
      assert.ok(g.width <= width)
      clear(drawn, g)
      textClear(drawn, g)
    })

test('each way to write a break starts a line, and stray ones are dropped', () => {
  const { nodes, edges } = view('a["Order<br/>desk"] -->|one <br> two<BR />three| b["<br/>Bank<br/><br/>card<br/>"]')
  assert.deepEqual(nodes.map(({ label }) => label), ['Order\ndesk', 'Bank\ncard'])
  assert.equal(edges[0].label, 'one\ntwo\nthree')
})

test('a break splits the drawing where the author put it', async () => {
  const scene = value(await compile('flowchart LR\na["Order<br/>desk"] -->|asks<br/>then waits| b'))
  assert.deepEqual(scene.layouts.wide.boxes[0].lines, ['Order', 'desk'])
  assert.deepEqual(scene.layouts.wide.routes[0].label.lines, ['asks', 'then waits'])
  const svg = value(renderSvg(scene))
  for (const line of ['Order', 'desk', 'asks', 'then waits']) assert.ok(svg.includes('>' + line + '</text>'), line)
})

test('text that can break is one line wherever there is room for one', async () => {
  const source = [
    'flowchart LR',
    'board[Desk] --> a["Order<br/>desk"]',
    'a --> b["Card<br/>reader"]',
    '%%@relay 1',
    '%%@rows board a',
    '%%@step go "Go"',
    '%%@send a -> b "Pay"',
    '%%@owner b a',
  ].join('\n')
  const scene = value(await compile(source))
  const [board, , reader] = scene.layouts.wide.boxes
  assert.deepEqual(board.rows[0].lines, ['Order desk'])
  assert.equal(reader.ownerLines[1].lines.join(' '), 'Locked by Order desk')
  assert.match(scene.transcript[0].events[0], /^Order desk → Card reader · Pay/)
  assert.doesNotMatch(value(renderFigure(scene, { instanceId: 'x' })).match(/<figcaption>[\s\S]*<\/figcaption>/)[0], /desk\n|Order\n/)
})

const fence = (...lines) => ['```mermaid', 'flowchart LR', ...lines, '```', ''].join('\n')

test('a part with a break in its name opens, and its view has the name on one line', async () => {
  const markdown =
    fence('web[Web] --> o["Order<br/>desk"]', '%%@relay 1', '%%@view shop "Shop"') +
    fence('web["Web<br/>shop"] --> pack[Pack]', '%%@relay 1', '%%@view shop.o')
  const { roots, report } = value(await prepareDocument(markdown))
  assert.deepEqual(roots[0].views.map(({ scene }) => scene.title), ['Shop', 'Order desk'])
  assert.deepEqual(report.diagnostics.map(({ code }) => code), ['W_BOUNDARY'])
})

test('what an author is told about a part has its name on one line', async () => {
  const names = ['One long name', 'Another long name', 'A third long name', 'The last long name']
  const chain = names.map((name, i) => `p${i}["${name}<br/>and then some"]`).join(' --> ')
  const { report } = value(await prepareDocument(fence(chain, '%%@relay 1'), { width: 480 }))
  const [{ code, repair }] = report.diagnostics
  assert.equal(code, 'W_FOLD')
  assert.match(repair, /long name and then some \(up to/)
  assert.doesNotMatch(repair, /\n/)
})

test('a drawing is as wide as its wrapped text, not as the same text on one line', async () => {
  const { diagrams } = value(await checkMarkdown(fence(`a -->|${long}| b`, '%%@relay 1').replace('LR', 'TB')))
  assert.ok(diagrams[0][0].wide.width < 640)
})

for (const [name, graph, code, text] of [
  ['link text over 80 characters', `a -->|${long}!| b`, 'E_LIMIT', long + '!'],
  ['another tag', 'a["Order<div>desk</div>"] --> b', 'E_UNSUPPORTED', 'Order<div>desk</div>'],
  ['a break in a group’s name', 'subgraph g["One<br/>two"]\na\nend', 'E_UNSUPPORTED', 'One<br/>two'],
])
  test(name + ' is refused where it is', () => {
    const source = 'flowchart LR\n' + graph
    const [problem] = parse(source).diagnostics
    assert.deepEqual([problem.code, source.slice(problem.range.start, problem.range.end)], [code, text])
  })

test('an entity that spells a tag is text', () => {
  assert.equal(view('a["Use #lt;br#gt; here"]').nodes[0].label, 'Use <br> here')
})
