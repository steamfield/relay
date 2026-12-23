/** The two outlines written with Mermaid's shape names: a stack of the same part, and a note. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile, renderSvg } from 'relay-diagrams'
import { summarize } from 'relay-diagrams/author'
import { layout } from 'relay-diagrams/layout'
import { encodeScene } from 'relay-diagrams/payload'
import { prepareDocument } from 'relay-diagrams/publish'
import { parse } from 'relay-diagrams/source'
import { value } from './fixtures.mjs'
import { clear } from './geometry.mjs'

const fence = (graph, command) => '```mermaid\nflowchart LR\n' + graph + '\n%%@relay 1\n' + command + '\n```\n\n'
const view = (graph, direction = 'LR') => value(parse('flowchart ' + direction + '\n' + graph))

test('Mermaid’s names for a stack and a note give those outlines, and others give the ones Relay has', () => {
  const shapes = {
    stacked: ['st-rect', 'procs', 'processes', 'stacked-rectangle', 'docs', 'documents', 'st-doc', 'stacked-document'],
    note: ['note', 'comment', 'brace', 'brace-l'],
    square: ['rect', 'process'],
    round: ['rounded', 'event'],
    cylinder: ['cyl', 'database'],
    diamond: ['diam', 'decision'],
  }
  for (const [shape, names] of Object.entries(shapes))
    for (const name of names) {
      const [part] = view(`a@{ shape: ${name}, label: "Many things" }`).nodes
      assert.deepEqual([part.shape, part.label], [shape, 'Many things'], name)
    }
  assert.equal(view('a@{ shape: docs }').nodes[0].label, 'a')
})

for (const [name, graph, text] of [
  ['a shape Relay doesn’t draw', 'a@{ shape: bolt, label: "x" }', 'bolt'],
  ['another setting', 'a@{ shape: docs, icon: "fa:x" }', 'icon'],
])
  test(name + ' is refused where it’s named', () => {
    const source = 'flowchart LR\n' + graph
    const [{ code, range }] = parse(source).diagnostics
    assert.deepEqual([code, source.slice(range.start, range.end)], ['E_UNSUPPORTED', text])
  })

test('a note takes no commands about a part of the system', async () => {
  for (const command of ['%%@kind n queue', '%%@step go "Go"\n%%@state n done']) {
    const read = parse('flowchart LR\na --> n@{ shape: note, label: "Remember" }\n%%@relay 1\n' + command)
    assert.deepEqual([read.ok, read.diagnostics?.[0].code], [false, 'E_CONFLICT'], command)
  }
})

/** A stack of three sheets leaves the top left and bottom right of its box empty. */
function onASheet(box, { x, y }) {
  const [left, top, right, bottom] = [x - box.x, y - box.y, box.x + box.w - x, box.y + box.h - y]
  return !(left < 10 && top < 10) && !(right < 10 && bottom < 10)
}

const around = 'a --> s@{ shape: docs, label: "Orders" }\ns --> b\ns --> c\ns --> d\nd --> s\ns --> s'
for (const direction of ['LR', 'RL', 'TB', 'BT'])
  for (const width of [1088, 328])
    test(`links around a stack end on a sheet, ${direction} at ${width} px`, async () => {
      const drawn = view(around, direction)
      const g = value(await layout(drawn, width))
      clear(drawn, g)
      const box = g.boxes.find(({ id }) => id === 's')
      for (const [i, { from, to }] of drawn.edges.entries()) {
        const { points, key } = g.routes[i]
        if (from === 's') assert.ok(onASheet(box, points[0]), key + ' starts in the empty corner')
        if (to === 's') assert.ok(onASheet(box, points.at(-1)), key + ' ends in the empty corner')
      }
    })

test('a page refuses a link that ends in the empty corner of a stack', async () => {
  const scene = structuredClone(value(await compile('flowchart LR\na --> s@{ shape: docs, label: "Orders" }')))
  assert.ok(encodeScene(scene).ok)
  const [from, stack] = scene.layouts.wide.boxes
  from.y = stack.y
  for (const [down, accepted] of [[20, true], [4, false]]) {
    for (const point of scene.layouts.wide.routes[0].points) point.y = stack.y + down
    const published = encodeScene(scene)
    assert.equal(published.ok, accepted, down + ' px down')
    if (!accepted) assert.match(published.diagnostics[0].message, /misses its target/)
  }
})

test('a page refuses a link that ends on the folded corner of a note', async () => {
  const scene = structuredClone(value(await compile('flowchart LR\nn@{ shape: note, label: "Ask first" } --> a')))
  const [note, to] = scene.layouts.wide.boxes
  to.y = note.y
  for (const [down, accepted] of [[12, true], [4, false]]) {
    for (const point of scene.layouts.wide.routes[0].points) point.y = note.y + down
    assert.equal(encodeScene(scene).ok, accepted, down + ' px down')
  }
})

test('the three sheets of a stack fill its box, each 10 px smaller than it', async () => {
  const scene = value(await compile('flowchart LR\na --> s@{ shape: docs, label: "Orders" }'))
  const [, box] = scene.layouts.wide.boxes
  const svg = value(renderSvg(scene))
  const sheets = svg.slice(svg.indexOf('data-node="s"')).matchAll(/<rect[^>]*? width="([\d.]+)" height="([\d.]+)"/g)
  const sizes = [...sheets].map(([, w, h]) => [Number(w), Number(h)])
  assert.deepEqual(sizes, Array(3).fill([box.w - 10, box.h - 10]))
})

test('text in the settings reads its entity codes as text in brackets does', () => {
  const read = (label) => parse(`flowchart LR\na@{ shape: docs, label: "${label}" }`)
  assert.equal(value(read('Use #lt;br#gt; &amp; #35;1')).nodes[0].label, 'Use <br> & #1')
  assert.equal(read('x#128;').diagnostics[0].code, 'E_SYNTAX')
})

test('a stack shows three outlines and its job’s color, and a note keeps its own', async () => {
  const outlines = async (graph, command = '') => {
    const svg = value(renderSvg(value(await compile('flowchart LR\n' + graph + '\n%%@relay 1\n' + command))))
    return svg.slice(svg.indexOf('data-node="s"')).split('data-node=')[1]
  }
  const stack = await outlines('s@{ shape: docs, label: "Orders" } --> z', '%%@kind s queue')
  assert.equal(stack.match(/data-stroke="stroke"/g).length, 3)
  assert.match(stack, /data-fill="later"/)
  const note = await outlines('s@{ shape: note, label: "Ask first" } --> z[(Data)]')
  assert.match(note, /data-fill="tint"/)
  assert.match(note, />Ask first</)
})

test('a note is not counted as a part inside another part', async () => {
  const child = (graph) =>
    prepareDocument(
      fence('web --> files[(Files)]', '%%@view shop "Shop"') + fence(graph, '%%@view shop.files'),
    )
  const note = 'why@{ shape: note, label: "Deleted after 30 days" }'
  const publication = value(await child('disk[Disk] -.- ' + note))
  assert.equal(publication.roots[0].views[0].scene.nodes.find(({ id }) => id === 'files').inside, 1)
  assert.equal(summarize(publication).diagrams[0][1].parts, 1)
  assert.match(publication.roots[0].html, /1 inside/)
  value(await prepareDocument(fence(note, '%%@view shop "Shop"'), { strict: true }))
  const only = value(await child('web -.- ' + note)).report
  assert.equal(only.status, 'invalid')
})

test('a note shows its subtitle under its text, with room for it', async () => {
  const note = 'flowchart LR\nn@{ shape: note, label: "Archive" } --- a\n%%@relay 1'
  const [without, scene] = await Promise.all([note, note + '\n%%@subtitle n "Keep 30 days"'].map(async (s) => value(await compile(s))))
  assert.match(value(renderSvg(scene)), />Keep 30 days</)
  assert.equal(scene.layouts.wide.boxes[0].h, without.layouts.wide.boxes[0].h + 18)
})
