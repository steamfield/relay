/** The two outlines written with Mermaid's shape names: a stack of the same part, and a note. */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { compile, renderSvg } from '@steamfield/relay'
import { summarize } from '@steamfield/relay/author'
import { layout } from '@steamfield/relay/layout'
import { encodeScene } from '@steamfield/relay/payload'
import { prepareDocument } from '@steamfield/relay/publish'
import { parse } from '@steamfield/relay/source'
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

test('a communication link has a slanted outline', () => {
  assert.equal(view('a@{ shape: bolt, label: "x" }').nodes[0].shape, 'slanted')
})

test('an icon setting gives a rectangle and a warning at the setting', () => {
  const graph = 'a@{ shape: docs, icon: "fa:x" }'
  const { nodes, warnings } = view(graph)
  assert.equal(nodes[0].shape, 'square')
  assert.deepEqual(warnings.map(({ code, column }) => [code, column]), [['W_IGNORED', 18]])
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
  assert.equal(publication.roots[0].views[0].scene.nodes.find(({ id }) => id === 'files').inside.count, 1)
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

let browser, page
before(async () => {
  browser = await chromium.launch()
  page = await browser.newPage()
})
after(() => browser?.close())

/** Tells which points of a drawing lie on the outline of a part as the browser draws it, within `near` px. */
async function onDrawn(scene, layout, id, points, near) {
  const { x, y } = scene.layouts[layout].boxes.find((box) => box.id === id)
  await page.setContent(value(renderSvg(scene, { layout })))
  return page.locator(`[data-node="${id}"]`).evaluate(
    (part, { points, near }) => {
      const face = part.querySelector('.face')
      face.style.strokeWidth = 2 * near
      face.style.strokeDasharray = 'none'
      const matrix = face.getScreenCTM().inverse().multiply(part.getScreenCTM())
      return points.map(([x, y]) => face.isPointInStroke(new DOMPoint(x, y).matrixTransform(matrix)))
    },
    { points: points.map((point) => [point.x - x, point.y - y]), near },
  )
}

/** Which way a link leaves the part it ends on. Fails on a link that comes in at a slant. */
function sideOf(end, next) {
  assert.ok((end.x === next.x) !== (end.y === next.y), 'a link meets its part at a slant')
  if (end.x === next.x) return next.y < end.y ? 'top' : 'bottom'
  return next.x < end.x ? 'left' : 'right'
}

const drawnWith = {
  ...{ pill: 's([Orders])', circle: 's((Orders))', ring: 's(((Orders)))', hexagon: 's{{Orders}}' },
  ...{ slanted: 's[/Orders/]', framed: 's[[Orders]]' },
  ...{ pipe: 's@{ shape: das, label: "Orders" }', document: 's@{ shape: doc, label: "Orders" }' },
}
for (const [shape, part] of Object.entries(drawnWith))
  for (const layout of ['wide', 'compact'])
    test(`links around "${shape}" end on its outline from every side, ${layout}`, async () => {
      const sides = []
      for (const direction of ['LR', 'RL', 'TB', 'BT']) {
        const graph = `a --> ${part}\ns --> b\ns --> c\ns --> d\nd --> s\ns --> s`
        const scene = value(await compile(`flowchart ${direction}\n${graph}`))
        const { w, h } = scene.layouts[layout].boxes.find(({ id }) => id === 's')
        if (['circle', 'ring'].includes(shape)) assert.equal(w, h, direction + ': the circle is stretched')
        const ends = scene.layouts[layout].routes.flatMap(({ points }, i) => {
          const { from, to } = scene.edges[i]
          const [start, second, last, before] = [points[0], points[1], points.at(-1), points.at(-2)]
          return [from === 's' && [start, second], to === 's' && [last, before]].filter(Boolean)
        })
        assert.equal(ends.length, 7)
        const apart = new Set(ends.map(([{ x, y }]) => x + ',' + y))
        assert.equal(apart.size, 7, direction + ': two links share an end')
        const here = ends.map(([end, next]) => sideOf(end, next))
        assert.ok(new Set(here).size < here.length)
        sides.push(...here)
        const met = await onDrawn(scene, layout, 's', ends.map(([end]) => end), 1.5)
        assert.deepEqual(here.filter((_, i) => !met[i]), [], direction + ': links that stop off the outline')
      }
      // A phone stacks the parts and keeps every other link in a lane on the right.
      const reached = layout === 'wide' ? ['bottom', 'left', 'right', 'top'] : ['bottom', 'right', 'top']
      assert.deepEqual([...new Set(sides)].sort(), reached)
    })

/** How far a round side of radius r is from the edge of its box, `along` px from the corner. */
const bow = (r, along) => r - Math.sqrt(r * r - (r - along) ** 2)
/** Points on each outline and in the corners it leaves empty, in a box of w by h. Sizes are from the mock. */
const places = {
  pill: ({ w, h }) => ({
    on: [[0, h / 2], [w, h / 2], [w / 2, 0], [bow(h / 2, h / 5), h / 5], [w - 6, h - bow(h / 2, 6)]],
    off: [[0, h / 10], [w, h - 2], [3, 0], [w - 3, h]],
  }),
  circle: ({ w, h }) => ({
    on: [[0, h / 2], [w / 2, h], [bow(w / 2, h / 5), h / 5], [w * 0.8, h - bow(w / 2, w / 5)]],
    off: [[0, h / 5], [w * 0.8, h], [w, 0]],
  }),
  hexagon: ({ w, h }) => ({
    on: [[0, h / 2], [16, 0], [w - 16, h], [8, h / 4], [w - 4, h * 0.625]],
    off: [[0, h / 4], [4, 0], [w, h * 0.75], [w - 4, h]],
  }),
  slanted: ({ w, h }) => ({
    on: [[8, h / 2], [w - 8, h / 2], [12, h / 4], [w - 12, h * 0.75], [w - 4, 0], [4, h]],
    off: [[0, h / 2], [w, h / 2], [4, 0], [w - 4, h]],
  }),
  // The wave at the foot of a document is about 9 px above the box here.
  document: ({ w, h }) => ({ on: [[0, h / 2], [w, h / 2], [w / 2, 0]], off: [[w * 0.82, h]] }),
  framed: ({ w, h }) => ({ on: [[0, h / 2], [w, h / 3], [w / 2, h]], off: [[5, h / 2], [w / 2, h - 5]] }),
}
places.ring = places.circle

for (const [shape, place] of Object.entries(places))
  test(`a page takes a link that ends on the outline drawn for "${shape}", and no other`, async () => {
    const scene = structuredClone(value(await compile('flowchart LR\na --> ' + drawnWith[shape])))
    const box = scene.layouts.wide.boxes.find(({ id }) => id === 's')
    const [route] = scene.layouts.wide.routes
    const [start] = route.points
    const { on, off } = place(box)
    const points = [...on, ...off].map(([x, y]) => ({ x: box.x + x, y: box.y + y }))
    const expected = points.map((_, i) => i < on.length)
    assert.deepEqual(await onDrawn(scene, 'wide', 's', points, 0.6), expected, 'the drawing')
    const accepted = points.map((point) => {
      route.points = [start, point]
      route.distances = [0, Math.hypot(point.x - start.x, point.y - start.y)]
      const published = encodeScene(scene)
      if (!published.ok) assert.match(published.diagnostics[0].message, /misses its target/)
      return published.ok
    })
    assert.deepEqual(accepted, expected, 'the check on published data')
  })
