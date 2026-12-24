/** Every shape Mermaid has a name or brackets for, drawn as one of Relay's 14 outlines. */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { SHAPE_GROUPS } from '@mermaid-js/shared/parser/flow'
import { parseFlowchart } from '@mermaid-js/diagram-flowchart/language'
import { chromium } from 'playwright-core'
import { compile, renderSvg } from '@steamfield/relay'
import { parse, toView } from '@steamfield/relay/source'
import { value } from './fixtures.mjs'

const view = (graph) => value(parse('flowchart LR\n' + graph))
const draw = async (graph) => value(await compile('flowchart LR\n' + graph))
/** The code of the first problem and the text it points at. */
function problem(graph) {
  const source = 'flowchart LR\n' + graph
  const [{ code, range }] = parse(source).diagnostics
  return [code, source.slice(range.start, range.end)]
}
/** The markup of one part. */
const partOf = (svg, id) => svg.slice(svg.indexOf(`data-node="${id}"`)).split('data-node=')[1]

const outlines = [
  ...['square', 'round', 'pill', 'circle', 'ring', 'diamond', 'hexagon'],
  ...['cylinder', 'pipe', 'slanted', 'document', 'stacked', 'framed', 'note'],
]

for (const [open, close, shape] of [
  ['([', '])', 'pill'],
  ['((', '))', 'circle'],
  ['(((', ')))', 'ring'],
  ['{{', '}}', 'hexagon'],
  ['[[', ']]', 'framed'],
  ['[/', '/]', 'slanted'],
  ['[\\', '\\]', 'slanted'],
  ['[/', '\\]', 'slanted'],
  ['[\\', '/]', 'slanted'],
])
  test(`a${open}Pay now${close} is a part with the outline "${shape}"`, () => {
    const source = `flowchart LR\na${open}Pay now${close} --> b`
    const { nodes, edges } = value(parse(source))
    const { label, labelRange } = nodes[0]
    assert.deepEqual([nodes[0].shape, label, edges.length], [shape, 'Pay now', 1])
    assert.equal(source.slice(labelRange.start, labelRange.end), 'Pay now')
  })

test('the two kinds of brackets the plan gives no outline still draw as one Relay has', () => {
  for (const written of ['a>Pay]', 'a(-Pay-)']) {
    const [{ shape, label }] = view(written).nodes
    assert.ok(outlines.includes(shape), written + ' is ' + shape)
    assert.equal(label, 'Pay')
  }
})

/** The names whose outline the plan and the mock settle. */
const settled = {
  square: ['rect', 'proc', 'process', 'rectangle'],
  round: ['rounded', 'event'],
  pill: ['stadium', 'terminal', 'pill'],
  circle: ['circle', 'circ', 'sm-circ', 'start', 'small-circle', 'f-circ', 'junction', 'filled-circle'],
  ring: ['dbl-circ', 'double-circle', 'doublecircle', 'fr-circ', 'stop', 'framed-circle'],
  diamond: ['diam', 'decision', 'diamond', 'question'],
  hexagon: ['hex', 'hexagon', 'prepare'],
  cylinder: [
    ...['cyl', 'db', 'database', 'cylinder', 'lin-cyl', 'disk', 'lined-cylinder'],
    ...['bow-rect', 'stored-data', 'bow-tie-rectangle'],
  ],
  pipe: ['h-cyl', 'das', 'horizontal-cylinder'],
  slanted: [
    ...['lean-r', 'lean-right', 'in-out', 'lean-l', 'lean-left', 'out-in'],
    ...['trap-b', 'priority', 'trapezoid-bottom', 'trapezoid'],
    ...['trap-t', 'manual', 'trapezoid-top', 'inv-trapezoid'],
    ...['sl-rect', 'manual-input', 'sloped-rectangle'],
  ],
  document: ['doc', 'document', 'tag-doc', 'tagged-document'],
  stacked: [
    ...['docs', 'documents', 'st-doc', 'stacked-document'],
    ...['st-rect', 'procs', 'processes', 'stacked-rectangle'],
  ],
  framed: ['fr-rect', 'subprocess', 'subproc', 'framed-rectangle', 'subroutine'],
  note: ['note', 'brace', 'comment', 'brace-l'],
}
/** The rest. Each needs an outline, and all the names of one shape need the same. */
const open = [
  ...['state', 'odd', 'delay half-rounded-rectangle', 'notch-rect card notched-rectangle'],
  ...['lin-rect lined-rectangle lined-process lin-proc shaded-process', 'fork join', 'hourglass collate'],
  ...['bolt com-link lightning-bolt', 'curv-trap curved-trapezoid display'],
  ...['div-rect div-proc divided-rectangle divided-process', 'tri extract triangle'],
  ...['win-pane internal-storage window-pane', 'notch-pent loop-limit notched-pentagon'],
  ...['flip-tri manual-file flipped-triangle', 'cross-circ summary crossed-circle'],
  ...['tag-rect tagged-rectangle tag-proc tagged-process', 'flag paper-tape', 'lin-doc lined-document'],
  ...['datastore data-store', 'folder directory'],
].map((names) => names.split(' '))

const named = (name) => view(`a@{ shape: ${name}, label: "Pay" }`).nodes[0].shape

for (const [shape, names] of Object.entries(settled))
  test(`Mermaid’s names for the outline "${shape}" give it`, () => {
    for (const name of names) assert.equal(named(name), shape, name)
  })

test('every other name gives an outline Relay has, the same for all the names of one shape', () => {
  for (const names of open) {
    const shapes = new Set(names.map(named))
    assert.equal(shapes.size, 1, names + ' give ' + [...shapes])
    assert.ok(outlines.includes([...shapes][0]), names[0])
  }
})

test('no name Mermaid accepts is missing from the lists above', () => {
  const accepted = SHAPE_GROUPS.flat().filter(
    (name) => !parseFlowchart(`flowchart LR\na@{ shape: ${name} }`).diagnostics.length,
  )
  assert.deepEqual([...new Set(accepted)].sort(), [...Object.values(settled), ...open].flat().sort())
})

test('a name Mermaid doesn’t have is a mistake at the name', () => {
  for (const name of ['nonsense', 'Hexagon', 'lean_right'])
    assert.deepEqual(problem(`a --> b@{ shape: ${name}, label: "x" }`), ['E_SYNTAX', name])
})

test('a part keeps its first outline, and another one later is a conflict', () => {
  assert.equal(view('a((Hub)) --> b\nb --> a').nodes[0].shape, 'circle')
  assert.equal(problem('a((Hub)) --> b\nb --> a{{Hub}}')[0], 'E_CONFLICT')
})

test('a cylinder on its side is a queue: its color, its icon and its line in the legend', async () => {
  const svg = value(renderSvg(await draw('a --> q@{ shape: das, label: "To pack" }')))
  const queue = partOf(svg, 'q')
  assert.match(queue, /data-fill="later"/)
  assert.doesNotMatch(queue, /data-fill="store"/)
  assert.ok(queue.includes('M1 3H15 M1 8H11 M1 13H15'), 'the queue icon is missing')
  assert.match(svg, />background work</)
  assert.doesNotMatch(svg, />keeps data</)
})

test('the other new outlines have no color, no icon and no legend', async () => {
  const graph =
    'a([One]) --> b((Two)) --> c(((Three))) --> d{{Four}}\ne[/Five/] --> f@{ shape: doc } --> g[[Six]]'
  const svg = value(renderSvg(await draw(graph)))
  assert.doesNotMatch(svg, /data-fill="(later|store|gateway)"/)
  assert.doesNotMatch(svg, />(does work|background work|keeps data)</)
  assert.ok(!partOf(svg, 'a').includes('M1 '), 'a pill has an icon')
})

for (const [what, settings] of [
  ['an icon', 'icon: "fa:bell", label: "Alerts"'],
  ['an image', 'img: "https://example.com/bell.png", label: "Alerts"'],
])
  test(what + ' becomes a rectangle with its label, and a warning says it was left out', async () => {
    const source = `flowchart LR\na --> b@{ ${settings} }`
    const { nodes, warnings } = value(parse(source))
    assert.deepEqual([nodes[1].shape, nodes[1].label], ['square', 'Alerts'])
    assert.deepEqual(
      warnings.map(({ code, severity }) => [code, severity]),
      [['W_IGNORED', 'warning']],
    )
    assert.equal(warnings[0].range.line, 2)
    const svg = value(renderSvg(value(await compile(source))))
    assert.match(partOf(svg, 'b'), />Alerts</)
    assert.doesNotMatch(svg, /example\.com|fa:bell/)
  })

let browser, page
before(async () => {
  browser = await chromium.launch()
  page = await browser.newPage()
})
after(() => browser?.close())

/**
 * Measures one part as a browser draws it. Each outline says which lines of text are not wholly inside it.
 * A line reaches from 11 px above its baseline to 3 px below.
 */
async function measured(scene, options, id) {
  await page.setContent(value(renderSvg(scene, options)))
  return page.locator(`[data-node="${id}"]`).evaluate((part) => {
    const from = part.getScreenCTM()
    const lines = [...part.querySelectorAll('text')].map((line) => {
      const { x, width } = line.getBBox()
      const y = Number(line.getAttribute('y'))
      const corners = [[x, y - 11], [x + width, y - 11], [x, y + 3], [x + width, y + 3]]
      return {
        text: line.textContent,
        size: getComputedStyle(line).fontSize,
        corners: corners.map(([x, y]) => new DOMPoint(x, y).matrixTransform(line.getScreenCTM())),
      }
    })
    const shapes = [...part.querySelectorAll('rect, circle, ellipse, polygon, path')].map((shape) => {
      const { x, y, width, height } = shape.getBBox()
      const matrix = from.inverse().multiply(shape.getScreenCTM())
      const at = new DOMPoint(x, y).matrixTransform(matrix)
      const back = shape.getScreenCTM().inverse()
      const holds = (corner) => shape.isPointInFill(corner.matrixTransform(back))
      return {
        face: shape.classList.contains('face'),
        box: [at.x, at.y, width, height].map(Math.round),
        outside: lines.filter(({ corners }) => !corners.every(holds)).map(({ text }) => text),
      }
    })
    const face = shapes.find((shape) => shape.face)
    // An end point and a subprocess have a second outline 5 px inside the first.
    const [x, y, w, h] = face.box
    const second = shapes.find(({ box }) => String(box) === String([x + 5, y + 5, w - 10, h - 10]))
    return { lines: lines.map(({ text, size }) => ({ text, size })), face, second }
  })
}

const words = 'Sends the order with its lines, the address and how the customer wants to pay it'
const unbroken = 'Reconciliation'.repeat(6).slice(0, 80)
assert.deepEqual([words.length, unbroken.length], [80, 80])

for (const shape of ['pill', 'circle', 'dbl-circ', 'hex', 'das', 'lean-r', 'doc', 'fr-rect'])
  for (const [what, label] of [['a name of 80 characters', words], ['one word of 80 characters', unbroken]])
    test(`${what} fits inside "${shape}" at full size, wide and on a phone`, async () => {
      const scene = await draw(`a --> s@{ shape: ${shape}, label: "${label}" }`)
      for (const layout of ['wide', 'compact']) {
        const { lines, face, second } = await measured(scene, { layout }, 's')
        assert.equal(lines.map(({ text }) => text).join('').replaceAll(' ', ''), label.replaceAll(' ', ''))
        assert.deepEqual([...new Set(lines.map(({ size }) => size))], ['15px'])
        assert.deepEqual(face.outside, [], layout + ': text leaves the outline')
        const twice = ['dbl-circ', 'fr-rect'].includes(shape)
        if (twice) assert.deepEqual(second?.outside, [], layout + ': text leaves the second outline')
      }
    })

test('a circle grows with its name and stays round', async () => {
  const sizes = []
  for (const label of ['Hub', words]) {
    const scene = await draw(`a --> s(("${label}"))`)
    const { w, h } = scene.layouts.wide.boxes.find(({ id }) => id === 's')
    assert.equal(w, h)
    sizes.push(w)
  }
  assert.ok(sizes[1] > sizes[0], sizes.join(' then '))
})

test('an end point with a state and an owner keeps all of it inside, at every step', async () => {
  const scene = await draw(
    'a[Printer] --> s(((Parcel sent)))\n%%@relay 1\n' +
      '%%@step first "Waits"\n%%@state s waiting "No label yet"\n' +
      '%%@step then "Goes"\n%%@owner s a\n%%@state s running',
  )
  for (const layout of ['wide', 'compact'])
    for (const [step, shown] of [['first', 'Waiting'], ['then', 'Running']]) {
      const { lines, second } = await measured(scene, { layout, step }, 's')
      assert.ok(lines.some(({ text }) => text === shown), shown + ' is missing')
      assert.deepEqual(second?.outside, [], `${layout}, ${step}`)
    }
})

test('a part that is no rectangle takes no rows', () => {
  assert.deepEqual(problem('s(((End))) --> a\n%%@relay 1\n%%@rows s a'), ['E_UNSUPPORTED', 's'])
})

test('subgraph one draws a group called one, whose title is its ID', async () => {
  const source = 'flowchart LR\nsubgraph one\na --> b\nend\nb --> c'
  const [group, ...others] = value(parse(source)).groups
  assert.deepEqual([group.id, group.label, group.nodes, others.length], ['one', 'one', ['a', 'b'], 0])
  for (const { start, end } of [group.idRange, group.labelRange])
    assert.deepEqual([start, source.slice(start, end)], [source.indexOf('one'), 'one'])
  assert.ok(!group.generated)
  assert.match(value(renderSvg(value(await compile(source)))), />one</)
})

for (const [written, title] of [
  ['Some title', 'Some title'],
  ['"Two words"', 'Two words'],
])
  test(`subgraph ${written} draws its title, and the ID made for it is marked`, async () => {
    const source = `flowchart LR\nsubgraph ${written}\na\nend\na --> c`
    const parsed = value(parse(source))
    const [group] = parsed.groups
    assert.deepEqual([group.label, group.nodes, group.generated], [title, ['a'], true])
    assert.equal(parsed.nodes[0].group, group.id)
    assert.equal(source.slice(group.labelRange.start, group.labelRange.end), title)
    assert.deepEqual(value(toView(parsed)).groups, [{ id: group.id, label: title, nodes: ['a'], inside: null }])
    assert.ok(value(renderSvg(value(await compile(source)))).includes('>' + title + '<'))
  })

test('two groups with the same title and no ID both draw', async () => {
  const { groups } = await draw('subgraph Our shop\na\nend\nsubgraph Our shop\nb\nend\na --> b')
  const found = groups.map(({ label, nodes }) => [label, nodes])
  assert.deepEqual(found, [['Our shop', ['a']], ['Our shop', ['b']]])
  assert.notEqual(groups[0].id, groups[1].id)
})
