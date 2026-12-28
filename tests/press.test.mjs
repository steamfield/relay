/** Press draws every type of diagram with dots and heavy lines, and says the same as Relay's own look. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { gzipSync } from 'node:zlib'
import { renderSvg } from '@steamfield/relay/render'
import { chromium } from 'playwright-core'
import { repainted } from '../dist/color/author.js'
import { behindJobs } from '../dist/render/behind.js'
import { readTheme } from '../dist/theme/read.js'
import { themes } from '../dist/theme/themes.js'
import { fence, near, read, scenesOf as preparedScenes } from './look-fixtures.mjs'
import { source as conversation } from './sequence-play-fixtures.mjs'
import { order } from './state-play-fixtures.mjs'
import { checkTheme, linesOnAuthorsGround } from './theme-checks.mjs'

checkTheme('press', {
  'every word and line can be read against what is behind it': [linesOnAuthorsGround],
})

let browser
before(async () => { browser = await chromium.launch() })
after(() => browser?.close())

/** The scenes of a document that has to have some. */
async function scenesOf(markdown) {
  const scenes = await preparedScenes(markdown)
  assert.ok(scenes.length, 'nothing was prepared')
  return scenes
}

const { light, dark } = themes.press.colors
/** Puts Press on a scene, with a site's own colors over the theme's. */
function inPress(scene, colors = {}) {
  const read = readTheme(undefined, { light: { ...light, ...colors.light }, dark: { ...dark, ...colors.dark } })
  assert.ok(read.ok, read.diagnostics?.[0].message)
  return { ...repainted(scene, { ...read.value, look: themes.press.look }, behindJobs).scene, palette: read.value.palette }
}
function svgOf(scene, options) {
  const svg = renderSvg(scene, options)
  assert.ok(svg.ok, svg.diagnostics?.[0].message)
  return svg.value
}
const press = async (markdown, options, colors) => {
  const [scene] = await scenesOf(markdown)
  return svgOf(inPress(scene, colors), options)
}
/** The markup of one part or group, up to the next one. */
const partOf = (svg, id) => svg.split(/(?=<g data-(?:node|group|legend)=)/).find((part) => part.includes(`="${id}"`))
/** The paths that are rows of dots. */
const dotsIn = (svg) => svg.match(/<path[^>]*stroke-dasharray="0 \d+"[^>]*>/g) ?? []

/** Every outline that a part can have, in a group. Those that can have a job have one. */
const jobs = fence(`flowchart LR
  subgraph all [All shapes]
    store[(Store)] --> circle((Circle)) --> choice{Choice} --> six{{Hexagon}} --> pill([Pill])
    round(Round) --> pipe@{ shape: das, label: "Pipe" } --> lean[/Slanted/] --> ring(((Ring))) --> page@{ shape: doc, label: "Page" }
  end
  gate[Gateway] ==> store
  pill -.-> plain[Plain]

  %%@relay 1
  %%@kind round worker
  %%@kind gate gateway`)
/** One document for each type, or two where a story draws other shapes. */
const documents = {
  flowchart: jobs,
  'a story': read('Examples/checkout.md'),
  sequence: fence(conversation),
  state: fence(order),
  er: fence('erDiagram\n  CLIENT ||--o{ INVOICE : gets\n  INVOICE {\n    int id PK\n  }'),
  class: fence('classDiagram\n  Animal <|-- Duck\n  class Duck {\n    +quack()\n  }'),
  gantt: read('Examples/plan.md'),
  pie: read('Examples/pie.md'),
  xychart: read('Examples/xychart.md'),
  mindmap: read('Examples/mindmap.md'),
  timeline: read('Examples/timeline.md'),
  gitGraph: read('Examples/git-graph.md'),
}
const views = ['wide', 'compact'].flatMap((layout) => ['light', 'dark'].map((mode) => ({ layout, mode })))

/** Where every word, link end and the paper is. */
const placesOf = (svg) => ({
  paper: /viewBox="[^"]*"/.exec(svg)[0],
  words: [...svg.matchAll(/<text ([^>]*)>(.*?)<\/text>/g)]
    .map(([, at, words]) => [/(?:^| )x="([^"]*)"/.exec(at)?.[1], / y="([^"]*)"/.exec(at)?.[1], words.replace(/<[^>]*>/g, '')]),
  ends: [...svg.matchAll(/<g[^>]*data-terminal=.*?<\/g>/g)]
    .map(([end]) => [...end.matchAll(/translate\([^)]*\)/g)].map(([at]) => at)),
})

for (const [name, markdown] of Object.entries(documents)) {
  test(`${name}: Press moves no word and no arrow, has no ID of its own and stays small`, async () => {
    for (const scene of await scenesOf(markdown)) {
      for (const step of [undefined, ...(scene.story?.steps ?? []).map(({ id }) => id)]) for (const view of views) {
        const own = svgOf(scene, { ...view, step }), svg = svgOf(inPress(scene), { ...view, step })
        assert.deepEqual(placesOf(svg), placesOf(own))
        assert.deepEqual([...svg.matchAll(/ id="([^"]*)"/g)].map(([, id]) => id), ['relay-title', 'relay-desc'])
        assert.doesNotMatch(svg, /url\(|<pattern|<clipPath|NaN|undefined|Infinity/)
        const ratio = gzipSync(svg).length / gzipSync(own).length
        assert.ok(ratio <= 2, `${ratio} times as large`)
      }
    }
  })
}

/**
 * Finds the dots whose rim is outside the shape and the line around it, as the browser sees them.
 * @returns How many dots there are, and where the ones outside are.
 */
async function strayDots(svg) {
  const page = await browser.newPage()
  try {
    await page.setContent(svg)
    return await page.evaluate(() => {
      const outside = []
      let count = 0
      for (const row of document.querySelectorAll('path[stroke-dasharray^="0 "]')) {
        const shell = row.closest('.shell')
        let shape = row.previousElementSibling
        if (shell) shape = [...shell.children].findLast((each) => !each.matches('[stroke-dasharray^="0 "]'))
        else while (shape.matches('[stroke-dasharray^="0 "]')) shape = shape.previousElementSibling
        shape = shape.cloneNode()
        // A chart's outline comes later. The thinnest a theme has is 1 px.
        if (!shape.hasAttribute('stroke-width')) shape.setAttribute('stroke-width', '1')
        shape.removeAttribute('stroke-dasharray')
        row.after(shape)
        const pitch = Number(row.getAttribute('stroke-dasharray').split(' ')[1])
        const radius = Number(row.getAttribute('stroke-width')) / 2
        for (const [, x, y, length] of row.getAttribute('d').matchAll(/M(\S+) (\S+)h([\d.]+)/g)) {
          for (let along = 0; along <= Number(length); along += pitch) {
            count++
            const strays = Array.from({ length: 8 }, (_, i) => i * Math.PI / 4).some((angle) => {
              // The browser rounds places, so a rim that is right on the edge gets a little room.
              const reach = radius - 0.1
              const rim = new DOMPoint(Number(x) + along + reach * Math.cos(angle), Number(y) + reach * Math.sin(angle))
              return !shape.isPointInFill(rim) && !shape.isPointInStroke(rim)
            })
            if (strays) outside.push([shape.getAttribute('d') ?? shape.localName, Number(x) + along, Number(y)].join(' '))
          }
        }
        shape.remove()
      }
      return { count, outside }
    })
  } finally {
    await page.close()
  }
}

for (const name of ['flowchart', 'a story', 'sequence', 'state', 'gantt', 'pie', 'xychart', 'mindmap', 'gitGraph'])
  test(`${name}: no dot shows outside its shape`, async () => {
    let dots = 0
    for (const scene of await scenesOf(documents[name])) for (const layout of ['wide', 'compact']) {
      const { count, outside } = await strayDots(svgOf(inPress(scene), { layout }))
      assert.deepEqual(outside, [])
      dots += count
    }
    assert.ok(dots > 20, dots + ' dots')
  })

test('a part at rest has even dots on a pale fill of its color, and in a story they move out from under a clear face', async () => {
  const store = 'flowchart LR\n  a[Shop] --> b[(Orders)]\n\n  %%@relay 1\n'
  const still = partOf(await press(fence(store)), 'b')
  assert.equal(dotsIn(still).length, 1)
  assert.match(dotsIn(still)[0], /data-stroke="store"/)
  assert.doesNotMatch(dotsIn(still)[0], /transform/)
  assert.match(still, /class="face" fill="#\w{6}" data-fill="shade"/)
  assert.ok(still.indexOf('class="face"') < still.indexOf('stroke-dasharray'))

  const played = partOf(await press(fence(store + '  %%@step one "It sells"\n  %%@send a -> b\n')), 'b')
  assert.equal(dotsIn(played).length, 1)
  assert.match(dotsIn(played)[0], /transform="translate\(6 6\)"[^>]*data-stroke="store"/)
  assert.ok(played.indexOf('stroke-dasharray') < played.indexOf('class="face"'))
})

test('an author’s fill is one flat color, on a part, a group and its sample', async () => {
  const svg = await press(fence(`flowchart LR
  subgraph area [Area]
    a[(Orders)]
  end
  classDef hot fill:#ffd9a0
  class a,area hot
  %%@relay 1
  %%@legend hot "Busy"`))
  assert.deepEqual(dotsIn(svg), [])
  assert.equal(svg.match(/fill="#ffd9a0"/g).length, 3)
})

test('the current state has the action color in its line and its dots, around an author’s fill', async () => {
  const [scene] = await scenesOf(fence(order.replace('%%@relay', 'classDef hot fill:#ffd9a0\n  class packing hot\n  %%@relay')))
  const drawn = (step) => svgOf(inPress(scene), { step })
  const lines = (part) => [...part.matchAll(/data-stroke="(\w+)"/g)].map(([, token]) => token)
  const now = partOf(drawn('pack'), 'packing')
  assert.deepEqual(lines(now).slice(0, 2), ['action', 'action'])
  assert.equal(dotsIn(now).length, 1)
  assert.match(now, /class="face" fill="#ffd9a0"/)
  // Before that, its dots are the author's.
  assert.ok(!lines(partOf(drawn('pay'), 'packing')).includes('action'))
})

test('a task under way has even dots and a line in the action color, inside its bar', async () => {
  const svg = await press(read('Examples/plan.md'))
  const bar = svg.match(/<g class="shell">(?:(?!<\/g>).)*data-stroke="action".*?<\/g>/)[0]
  assert.equal(dotsIn(bar).length, 1)
  assert.match(dotsIn(bar)[0], /data-stroke="action"/)
  assert.doesNotMatch(dotsIn(bar)[0], /transform/)
})

/** WCAG's contrast between two colors, worked out here so that the product can't vouch for itself. */
function contrast(...colors) {
  const [a, b] = colors.map((color) => [1, 3, 5]
    .map((at) => parseInt(color.slice(at, at + 2), 16) / 255)
    .map((c) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0)).sort((x, y) => y - x)
  return (a + 0.05) / (b + 0.05)
}

test('words can be read on the dots and on the face between them', async () => {
  // Navy reads on white and not on this gray. White is what a flat store in it would have.
  const navy = { light: { ink: '#12336b', store: '#757575' } }
  const stores = ['#000000', '#444444', '#757575', '#8b0000', '#ffffff'].flatMap((store) =>
    ['light', 'dark'].map((mode) => [mode, { [mode]: { store } }]))
  for (const [mode, own] of [['light', undefined], ['dark', undefined], ['light', navy], ...stores]) {
    const svg = await press(fence('flowchart LR\n  a[Shop] --> b[(Orders)]\n\n  %%@relay 1'), { mode }, own)
    const part = partOf(svg, 'b')
    const word = /<text[^>]* fill="(#\w{6})"/.exec(part)[1]
    const face = /class="face" fill="(#\w{6})"/.exec(part)[1]
    const dot = / stroke="(#\w{6})"/.exec(dotsIn(part)[0])[1]
    for (const behind of [face, dot]) assert.ok(contrast(word, behind) >= 4.5, `${mode}: ${word} on ${behind}`)
  }
})

test('a shade has a color for each mode, so a page changes mode without drawing again', async () => {
  for (const name of ['flowchart', 'pie']) {
    const [day, night] = await Promise.all(['light', 'dark'].map((mode) => press(documents[name], { mode })))
    const shades = (svg) => [...svg.matchAll(/(?:fill|stroke)="(#\w{6})" data-\w+="shade" style="--own:(#\w{6});--own-dark:(#\w{6})"/g)]
    assert.ok(shades(day).length)
    for (const [, drawn, light, dark] of shades(day)) {
      assert.equal(drawn, light)
      assert.notEqual(light, dark)
    }
    assert.deepEqual(shades(night).map(([, drawn]) => drawn), shades(day).map(([, , , dark]) => dark))
  }
})

test('a chart has a pale fill under dots of its color, and all of them are under the first outline', async () => {
  const svg = await press(read('Examples/pie.md'))
  const pie = svg.slice(svg.indexOf('data-node='))
  const slices = [...pie.matchAll(/<path d="M[^"]*A[^"]*"[^>]*>/g)]
  const faces = slices.filter(([slice]) => slice.includes('data-fill="shade"'))
  const outlines = slices.filter(([slice]) => slice.includes('fill="none"'))
  assert.deepEqual([faces.length, outlines.length], [4, 4])
  const between = pie.slice(faces[0].index, outlines[0].index)
  assert.equal(dotsIn(between).length, 4)
  assert.doesNotMatch(pie, /translate\(6,6\)/)
})

test('an author’s color in a chart is flat', async () => {
  const svg = await press(fence('---\nconfig:\n  themeVariables:\n    pie1: "#ffd9a0"\n    pie2: "#c0e8c0"\n---\npie\n  "A" : 3\n  "B" : 2'))
  assert.deepEqual(dotsIn(svg), [])
  // A slice and its sample.
  assert.equal(svg.match(/fill="#ffd9a0"/g).length, 2)
})

test('shapes too small for a dot, and a color like the paper, still draw', async () => {
  for (const [markdown, colors] of [
    [fence('pie\n  "Most" : 5000\n  "Hardly any" : 1')],
    [fence('xychart-beta\n  x-axis [a, b, c]\n  bar [0, 0.1, 900]')],
    [fence('gantt\n  dateFormat YYYY-MM-DD\n  Long :done, 2027-01-01, 900d\n  Short :active, 2027-01-01, 1d')],
    [jobs, { light: { store: '#ffffff', later: '#ffffff' } }],
  ]) for (const layout of ['wide', 'compact'])
    assert.doesNotMatch(await press(markdown, { layout }, colors), /NaN|undefined|Infinity/)
})

const weightOf = (svg, link) => Number(new RegExp(`data-route="${link.replace('>', '&gt;')}".*?stroke-width="([\\d.]+)"`).exec(svg)[1])

test('links get thinner where two would touch on a phone, and keep their weight on a wide page', async () => {
  const [scene] = await scenesOf(fence('flowchart TB\n  a[One] --> b[Two] --> c[Three] --> d[Four]\n  a --> c\n  a ==> d'))
  const [first, second] = ['a>c', 'a>d'].map((key) => scene.layouts.compact.routes.find((route) => route.key === key))
  // Both leave to a side and run down it.
  const from = second.points[1].x, lane = first.points[1].x + 5.5
  const points = second.points.map((point) => point.x === from ? { ...point, x: lane } : point)
  let length = 0
  const distances = points.map((point, i) => i && (length += Math.hypot(point.x - points[i - 1].x, point.y - points[i - 1].y)))
  const closer = { ...second, points, distances }
  const { layouts } = scene
  const routes = layouts.compact.routes.map((route) => route === second ? closer : route)
  const crowded = { ...scene, layouts: { ...layouts, compact: { ...layouts.compact, routes } } }

  const [wide, phone] = ['wide', 'compact'].map((layout) => svgOf(inPress(crowded), { layout }))
  near([weightOf(wide, 'a>c'), weightOf(wide, 'a>d')], [2.25, 3])
  // The widest a link gets is 4.5. With 1.5 between two, 5.5 is half a pixel short.
  near([weightOf(phone, 'a>c'), weightOf(phone, 'a>d')], [1.75, 2.5])
})

test('two arrows that arrive side by side leave paper between their heads', async () => {
  const links = Array.from({ length: 18 }, (_, i) => `  p${i % 6} --> p${(i * 5 + 1 + Math.floor(i / 6)) % 6}`)
    .filter((link) => new Set(link.trim().split(' --> ')).size === 2)
  const [scene] = await scenesOf(fence(['flowchart LR', ...new Set(links)].join('\n')))
  const svg = svgOf(inPress(scene))
  const heads = [...svg.matchAll(/translate\((\S+) (\S+)\) rotate\((\S+)\)(?: scale\((\S+)\))?" d="M0 0L-8 -4.5V4.5Z/g)]
    .map(([, x, y, angle, scale = 1]) => ({ x: +x, y: +y, angle: +angle, half: 4.5 * scale }))
  assert.ok(heads.length > 10)
  let pairs = 0
  for (const a of heads) for (const b of heads) {
    const across = a.angle % 180 ? 'x' : 'y', along = a.angle % 180 ? 'y' : 'x'
    if (a === b || a.angle !== b.angle || a[along] !== b[along] || Math.abs(a[across] - b[across]) > 16) continue
    pairs++
    assert.ok(Math.abs(a[across] - b[across]) - a.half - b.half >= 1.4, JSON.stringify([a, b]))
  }
  assert.ok(pairs, 'some arrows arrive side by side')
})

test('words in a branch lie on the paper between the dots, and lifelines are lighter than messages', async () => {
  const svg = await press(documents.sequence)
  assert.ok(dotsIn(svg).length)
  assert.doesNotMatch(svg, /data-(?:fill|stroke)="workGround"/)
  const lifeline = Number(/<path d="M[\d.]+ [\d.]+V[\d.]+"[^>]*data-stroke="border"[^>]*stroke-width="([\d.]+)"/.exec(svg)[1])
  const message = Number(/<path [^>]*data-stroke="stroke" stroke-width="([\d.]+)"/.exec(svg)[1])
  assert.ok(lifeline < message, `${lifeline} against ${message}`)
})

test('forced colors take the dots away, so none is behind a word', async (t) => {
  const markdown = fence('flowchart LR\n  a[(Orders)] --> b[Shop]\n  style a stroke:#aa0000\n\n  %%@relay 1')
  const page = await browser.newPage({ forcedColors: 'active' })
  t.after(() => page.close())
  const css = readFileSync(new URL('../dist/render/figure.css', import.meta.url), 'utf8')
  await page.setContent(`<style>${css}</style><figure class="relay-figure">${await press(markdown)}</figure>`)
  const dots = page.locator('[data-node] .shell [stroke-dasharray^="0 "]')
  assert.ok(await dots.count())
  assert.equal(await dots.filter({ visible: true }).count(), 0)
  assert.ok(await page.locator('[data-node] .shell [fill=none]').last().isVisible())
})
