/** Transit draws every type of diagram as a metro map, and says the same as Relay's own look. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { renderSvg } from '@steamfield/relay/render'
import { chromium } from 'playwright-core'
import { themes } from '../dist/theme/themes.js'
import { fence, near, read, scenesOf } from './look-fixtures.mjs'
import { order } from './state-play-fixtures.mjs'
import { checkTheme, linesOnAuthorsGround } from './theme-checks.mjs'
import { documents } from './theme-documents.mjs'

checkTheme('transit', {
  'every word and line can be read against what is behind it': [linesOnAuthorsGround],
})

let browser
before(async () => { browser = await chromium.launch() })
after(() => browser?.close())

/** Draws a scene in Transit, with a site's own colors over the theme's. */
function inTransit(scene, options = {}) {
  const svg = renderSvg(scene, { theme: 'transit', ...options })
  assert.ok(svg.ok, svg.diagnostics?.[0].message)
  return svg.value
}
async function transit(markdown, options) {
  const [scene] = await scenesOf(markdown)
  assert.ok(scene, 'nothing was prepared')
  return inTransit(scene, options)
}
const documentOf = (name) => documents.find((document) => document.name === name).markdown

/** The markup of one part or group, up to the next one. */
const partOf = (svg, id) => svg.split(/(?=<g data-(?:node|group|legend)=)/).find((part) => part.includes(`="${id}"`))
const valueOf = (tag, name) => new RegExp(` ${name}="([^"]*)"`).exec(tag)?.[1]
/** The element with the face of a part, which has its outline too. */
const faceOf = (part) => /<\w+ class="face"[^>]*>/.exec(part)[0]
const weightOf = (svg, id) => Number(valueOf(faceOf(partOf(svg, id)), 'stroke-width'))

/** WCAG's contrast between two colors, worked out here so that the product can't vouch for itself. */
function contrast(...colors) {
  const [a, b] = colors.map((color) => [1, 3, 5]
    .map((at) => parseInt(color.slice(at, at + 2), 16) / 255)
    .map((c) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0)).sort((x, y) => y - x)
  return (a + 0.05) / (b + 0.05)
}
/** Whether a color is more green and blue than red, as the theme's teal is. */
const isTeal = (color) => {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16))
  return g > r + 60 && b > r + 60
}

const paper = { light: '#ffffff', dark: '#121826' }
const ink = { light: '#16203a', dark: '#f1f4fa' }
const store = 'flowchart LR\n  a[Shop] --> b[(Orders)]\n\n  %%@relay 1\n'

for (const [mode, tint] of [['light', '#d9f1ef'], ['dark', '#1a4549']])
  test(`a part with a job has an outline in its color and a face with a little of it, ${mode}`, async () => {
    const svg = await transit(fence(store), { mode })
    const outline = faceOf(partOf(svg, 'b'))
    assert.equal(valueOf(outline, 'fill'), tint)
    const line = valueOf(outline, 'stroke')
    assert.ok(isTeal(line), line)
    for (const behind of [paper[mode], tint]) assert.ok(contrast(line, behind) >= 3, `${line} on ${behind}`)
    // The lid of the store is the same line.
    const [, lid] = partOf(svg, 'b').match(/<path [^>]*d="[^"]*"[^>]*>/g)
    assert.equal(valueOf(lid, 'stroke'), line)
    assert.equal(valueOf(faceOf(partOf(svg, 'a')), 'stroke'), ink[mode])
    const [plain, colored] = [weightOf(svg, 'a'), weightOf(svg, 'b')]
    assert.equal(plain, 2.5)
    assert.ok(colored >= plain && colored <= plain + 1, `${colored} px`)
  })

test('in a story the face stays clear and only the outline has the color', async () => {
  const outline = faceOf(partOf(await transit(fence(store + '  %%@step one "It sells"\n  %%@send a -> b\n')), 'b'))
  assert.equal(valueOf(outline, 'fill'), '#ffffff')
  assert.ok(isTeal(valueOf(outline, 'stroke')))
})

test('an author’s fill is flat behind the words, and an author’s stroke is the outline of a part with a job', async () => {
  const svg = await transit(fence(store.replace('\n\n', '\n  c[(Stock)]\n  style b stroke:#aa0000\n  style c fill:#ffd9a0\n\n')))
  const [lined, filled] = ['b', 'c'].map((id) => faceOf(partOf(svg, id)))
  assert.equal(valueOf(lined, 'stroke'), '#aa0000')
  assert.equal(valueOf(lined, 'fill'), '#d9f1ef')
  assert.equal(valueOf(filled, 'fill'), '#ffd9a0')
  assert.ok(contrast(valueOf(filled, 'stroke'), '#ffd9a0') >= 3)
})

test('a part that opens, one that is held and a critical task each have a heavier outline than the one before', async () => {
  const svg = await transit(documentOf('story'), { step: 'take' })
  const colored = Math.max(weightOf(svg, 'work'), weightOf(svg, 'store'))
  const plan = await transit(documentOf('gantt'))
  const critical = Math.max(...[...plan.matchAll(/<rect [^>]*stroke-width="([\d.]+)"/g)].map(([, weight]) => Number(weight)))
  const weights = [weightOf(svg, 'plain'), colored, weightOf(svg, 'open'), weightOf(svg, 'lock'), critical]
  for (const [i, weight] of weights.entries()) assert.ok(!i || weight > weights[i - 1], weights.join(', '))
})

test('a part with a colored outline that opens is still lighter than one that is held', async () => {
  const [view] = await scenesOf(documentOf('story').replace('open[Name]', 'open[(Name)]'))
  for (const line of ['fine', 'regular', 'heavy']) {
    const svg = inTransit({ ...view, look: { ...themes.transit.look, line } }, { theme: undefined, step: 'take' })
    const [opens, held] = ['open', 'lock'].map((id) => weightOf(svg, id))
    assert.ok(opens < held, `${line}: ${opens}, and ${held} when held`)
  }
})

test('in a story an author’s fill shows beside an author’s line, on the part and in the legend', async () => {
  const drawn = (fill) => transit(fence(`flowchart LR
  a[Shop] --> b[Bank]
  classDef mine fill:${fill},stroke:#333333
  class b mine
  %%@relay 1
  %%@legend mine "Mine"
  %%@step pay "Pays"
  %%@send a -> b`))
  const [red, green] = await Promise.all(['#ffcccc', '#ccffcc'].map(drawn))
  for (const svg of [red, green]) assert.ok(svg.includes('stroke="#333333"'))
  assert.equal(red.match(/stroke="#ffcccc"/g)?.length, 2)
  assert.equal(green.match(/stroke="#ccffcc"/g)?.length, 2)
})

test('a slice as pale as the paper has a line around it', async () => {
  const colors = { light: { ink: '#333333', gateway: '#ffffff' } }
  const [slice] = [...(await transit(fence('pie\n  "All": 1'), { colors })).matchAll(/<path [^>]*stroke="(#\w{6})"[^>]*>/g)]
  assert.ok(contrast(slice[1], '#ffffff') >= 3, slice[0])
})

test('words on a part are read against its tint, not against the full color of its job', async () => {
  // Ink can't be read on this brown, and it can on a pale face with a little brown in it.
  const colors = { light: { store: '#6b3a1e' } }
  const part = partOf(await transit(fence(store), { colors }), 'b')
  const word = valueOf(/<text[^>]*>/.exec(part)[0], 'fill')
  assert.equal(word, ink.light)
  assert.ok(contrast(word, valueOf(faceOf(part), 'fill')) >= 4.5)
})

test('the current state has a heavier outline in the action color, around an author’s fill', async () => {
  const [scene] = await scenesOf(fence(order.replace('%%@relay', 'classDef hot fill:#ffd9a0\n  class packing hot\n  %%@relay')))
  const [now, before] = ['pack', 'pay'].map((step) => inTransit(scene, { step }))
  const outline = faceOf(partOf(now, 'packing'))
  assert.equal(valueOf(outline, 'fill'), '#ffd9a0')
  assert.equal(valueOf(outline, 'data-stroke'), 'action')
  assert.notEqual(valueOf(faceOf(partOf(before, 'packing')), 'data-stroke'), 'action')
  assert.ok(weightOf(now, 'packing') > weightOf(before, 'packing'))
})

test('a color of its own has a value for each mode, so a page changes mode without drawing again', async () => {
  for (const markdown of [fence(store), read('Examples/pie.md'), read('Examples/git-graph.md')]) {
    const [day, night] = await Promise.all(['light', 'dark'].map((mode) => transit(markdown, { mode })))
    // Every pair of values in the drawing, whether it is for a fill, a stroke or both.
    const pairs = (svg) => [...svg.matchAll(/style="(--own[^"]*)"/g)].map(([, style]) => style)
    assert.ok(pairs(day).length)
    assert.deepEqual(pairs(night), pairs(day))
    for (const pair of pairs(day)) {
      const [light, dark] = pair.match(/#\w{6}/g)
      assert.ok(day.includes(light) && night.includes(dark), pair)
    }
  }
})

const slicesIn = (svg) => [...svg.slice(svg.indexOf('data-node=')).matchAll(/<path [^>]*d="M[^"]*A[^"]*"[^>]*>/g)].map(([slice]) => slice)

for (const mode of ['light', 'dark'])
  test(`a slice is one flat color that stands out from the paper, with words that can be read on it, ${mode}`, async () => {
    const slices = slicesIn(await transit(read('Examples/pie.md'), { mode }))
    const fills = slices.map((slice) => valueOf(slice, 'fill')).filter((fill) => fill !== 'none')
    assert.equal(fills.length, 4)
    for (const fill of fills) {
      assert.ok(contrast(fill, paper[mode]) >= 3, fill)
      assert.ok(contrast(fill, ink[mode]) >= 4.5, fill)
    }
    // The lines between two slices are paper, after all the fills.
    const lines = slices.slice(4)
    assert.deepEqual(lines.map((line) => valueOf(line, 'stroke')), Array(4).fill(paper[mode]))
  })

/** The pixels of a drawing by color, as `#rrggbb`. */
async function pixelsOf(svg) {
  const page = await browser.newPage()
  try {
    return await page.evaluate(async (svg) => {
      const image = new Image()
      image.src = 'data:image/svg+xml,' + encodeURIComponent(svg)
      await image.decode()
      const context = new OffscreenCanvas(image.width * 2, image.height * 2).getContext('2d')
      context.drawImage(image, 0, 0, image.width * 2, image.height * 2)
      const { data } = context.getImageData(0, 0, image.width * 2, image.height * 2)
      const counts = {}
      for (let i = 0; i < data.length; i += 4) {
        const color = '#' + [0, 1, 2].map((at) => data[i + at].toString(16).padStart(2, '0')).join('')
        counts[color] = (counts[color] ?? 0) + 1
      }
      return counts
    }, svg)
  } finally {
    await page.close()
  }
}

test('the smallest slice a chart draws can be seen between two others', async () => {
  const svg = await transit(fence('pie\n  "Most" : 70\n  "Some" : 29\n  "Hardly any" : 1'))
  const [, , thin] = slicesIn(svg).map((slice) => valueOf(slice, 'fill'))
  assert.ok(thin && thin !== 'none')
  // Without its sample in the key, what is left is the slice.
  const pie = svg.replace(new RegExp(`<rect[^>]*(?:fill|stroke)="${thin}"[^>]*>(?:</rect>)?`, 'g'), '')
  assert.notEqual(pie, svg)
  const seen = (await pixelsOf(pie))[thin] ?? 0
  assert.ok(seen > 60, `${seen} pixels`)
})

test('a line in a chart is one color with paper on both sides, so a bar behind it doesn’t hide it', async () => {
  const svg = await transit(read('Examples/xychart.md'))
  const [edge, line] = [...svg.matchAll(/<path [^>]*d="M[\d., -]+L[^"]*"[^>]*>/g)].map(([path]) => path)
  assert.equal(valueOf(edge, 'd'), valueOf(line, 'd'))
  assert.equal(valueOf(edge, 'stroke'), paper.light)
  assert.ok(isTeal(valueOf(line, 'stroke')))
  assert.ok(Number(valueOf(edge, 'stroke-width')) >= Number(valueOf(line, 'stroke-width')) + 2)
})

test('an author’s colors in a chart stay as they are', async () => {
  const svg = await transit(fence('---\nconfig:\n  themeVariables:\n    pie1: "#ffd9a0"\n    pieStrokeColor: "#aa0000"\n---\npie\n  "A" : 3\n  "B" : 2'))
  const slices = slicesIn(svg)
  assert.equal(valueOf(slices[0], 'fill'), '#ffd9a0')
  assert.deepEqual(slices.slice(2).map((line) => valueOf(line, 'stroke')), ['#aa0000', '#aa0000'])
})

test('a pale color of an author’s has a line around it that differs from the paper and from the color', async () => {
  const svg = await transit(fence('---\nconfig:\n  themeVariables:\n    pie1: "#f6d58a"\n---\npie\n  "A" : 3\n  "B" : 2'))
  const line = valueOf(slicesIn(svg)[2], 'stroke')
  for (const beside of [paper.light, '#f6d58a']) assert.ok(contrast(line, beside) >= 3, `${line} beside ${beside}`)
})

for (const mode of ['light', 'dark'])
  test(`a commit is a station: a ring in the color of its line around a clear face, where a cross can be seen, ${mode}`, async () => {
    const svg = await transit(documentOf('gitGraph'), { mode })
    const cross = /<path [^>]*d="M[^"L]*L[^"M]*M[^"L]*L[^"M]*"[^>]*>/.exec(svg)
    const [fill, outline] = [...svg.slice(0, cross.index).matchAll(/<circle [^>]*>/g)].slice(-2).map(([circle]) => circle)
    assert.ok(contrast(valueOf(cross[0], 'stroke'), valueOf(fill, 'fill')) >= 3)
    for (const beside of [paper[mode], valueOf(fill, 'fill')]) assert.ok(contrast(valueOf(outline, 'stroke'), beside) >= 3)
    const line = [...svg.matchAll(/<path [^>]*stroke-width="5"[^>]*>/g)].map(([path]) => valueOf(path, 'stroke'))
    assert.ok(line.includes(valueOf(outline, 'stroke')))
  })

test('forced colors take away the paper beside a line in a chart, and keep the line', async (t) => {
  const page = await browser.newPage({ forcedColors: 'active' })
  t.after(() => page.close())
  const css = readFileSync(new URL('../dist/render/figure.css', import.meta.url), 'utf8')
  const svg = await transit(read('Examples/xychart.md'))
  await page.setContent(`<style>${css}</style><figure class="relay-figure">${svg}</figure>`)
  const strokes = await page.locator('g.face path[fill=none]').evaluateAll((lines) =>
    lines.slice(0, 2).map((line) => getComputedStyle(line).stroke))
  assert.equal(strokes[0], 'none')
  assert.notEqual(strokes[1], 'none')
})

test('a link turns with a radius of 18 px where it has the room, and a smaller one where it doesn’t', async () => {
  const svg = await transit(documentOf('crowd'))
  const radii = [...svg.matchAll(/<g data-route=[^>]*><path d="([^"]*)"/g)].flatMap(([, d]) =>
    [...d.matchAll(/L([\d.-]+) ([\d.-]+)Q([\d.-]+) ([\d.-]+)/g)].map(([, ...at]) => {
      const [x, y, cornerX, cornerY] = at.map(Number)
      return Math.hypot(cornerX - x, cornerY - y)
    }))
  near(Math.max(...radii), 18)
  assert.ok(Math.min(...radii) < 10)
})

test('where two links run close on a phone they get thinner, so there is paper between them', async () => {
  const [scene] = await scenesOf(fence('flowchart TB\n  a[One] --> b[Two] --> c[Three] --> d[Four]\n  a --> c\n  a ==> d'))
  const { layouts } = scene
  const [first, second] = ['a>c', 'a>d'].map((key) => layouts.compact.routes.find((route) => route.key === key))
  // Both leave to a side and run down it, as close as the most crowded phone drawing has them.
  const from = second.points[1].x, lane = first.points[1].x + 5.5
  const points = second.points.map((point) => point.x === from ? { ...point, x: lane } : point)
  let length = 0
  const distances = points.map((point, i) => i && (length += Math.hypot(point.x - points[i - 1].x, point.y - points[i - 1].y)))
  const routes = layouts.compact.routes.map((route) => route === second ? { ...second, points, distances } : route)
  const crowded = { ...scene, layouts: { ...layouts, compact: { ...layouts.compact, routes } } }
  const weights = (layout) => {
    const svg = inTransit(crowded, { layout })
    return ['a&gt;c', 'a&gt;d'].map((key) => Number(new RegExp(`data-route="${key}".*?stroke-width="([\\d.]+)"`).exec(svg)[1]))
  }
  near(weights('wide'), [3.2, 4.1])
  const [thin, main] = weights('compact')
  assert.ok(main > thin, 'the main path is still the heavier one')
  assert.ok(5.5 - (thin + main) / 2 >= 1.5, `${thin} and ${main} px`)
})

test('shapes with no size, and a color like the paper, still draw', async () => {
  const jobs = fence('flowchart LR\n  a[(Orders)] --> b@{ shape: das, label: "Queue" }\n\n  %%@relay 1')
  for (const [markdown, colors] of [
    [fence('pie\n  "Most" : 5000\n  "Hardly any" : 1')],
    [fence('xychart-beta\n  x-axis [a, b, c]\n  bar [0, 0.1, 900]')],
    [fence('gantt\n  dateFormat YYYY-MM-DD\n  Long :done, 2027-01-01, 900d\n  Short :active, 2027-01-01, 1d')],
    [jobs, { light: { store: '#ffffff', later: '#ffffff' } }],
  ]) for (const layout of ['wide', 'compact'])
    assert.doesNotMatch(await transit(markdown, { layout, colors }), /NaN|undefined|Infinity/)
  const white = faceOf(partOf(await transit(jobs, { colors: { light: { store: '#ffffff' } } }), 'a'))
  assert.ok(contrast(valueOf(white, 'stroke'), paper.light) >= 3)
})
