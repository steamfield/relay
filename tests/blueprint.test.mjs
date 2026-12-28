/** Blueprint's squared paper, extended corners and colored lines inside the shapes they describe. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { compile } from '@steamfield/relay'
import { renderFigure, renderSvg } from '@steamfield/relay/render'
import { chromium } from 'playwright-core'
import { contrast } from '../dist/color/value.js'
import { value } from './fixtures.mjs'
import { longPlan } from './gantt-fixtures.mjs'
import { near } from './look-fixtures.mjs'
import { checkTheme, linesOnAuthorsGround } from './theme-checks.mjs'

checkTheme('blueprint', {
  'every word and line can be read against what is behind it': [linesOnAuthorsGround],
})

const css = readFileSync(new URL('../dist/render/figure.css', import.meta.url), 'utf8')

let browser
before(async () => { browser = await chromium.launch() })
after(() => browser?.close())

// Mermaid doesn't take %%@kind on every shape. A prepared diagram can carry those jobs.
const parts = value(await compile(`flowchart LR
  plain[Shop] --> frame[[Print]] --> round((Mail)) --> six{{Ship}}
  bare[[Plain]] --> bank[Bank]
  %%@relay 1
  %%@kind bank external`))
const jobs = { ...parts, nodes: parts.nodes.map(n =>
  ['frame', 'round', 'six'].includes(n.id) ? { ...n, kind: 'worker' } : { ...n, outside: n.id === 'bank' }) }
const svgOf = (scene, options) => value(renderSvg(scene, { theme: 'blueprint', ...options }))

async function show(t, svg) {
  const page = await browser.newPage()
  t.after(() => page.close())
  await page.setContent(svg)
  return page
}

/** The visible outlines from the outside in, in the coordinates of the drawing. */
function outlines(page, id) {
  return page.locator(`[data-node="${id}"] [stroke]`).evaluateAll(elements =>
    elements.filter(el => el.matches('rect,circle,path') && el.getBBox().width > 24 &&
      Number(el.getAttribute('stroke-width') ?? 1) >= 1)
      .map(el => {
        const { x, y, width, height } = el.getBoundingClientRect()
        const point = new DOMPoint(el.getBBox().x + 1, el.getBBox().y + 1)
        return { x, y, width, height, square: el.isPointInFill(point), color: el.getAttribute('stroke') }
      }).sort((a, b) => b.width - a.width))
}

test('the job is inside both lines of a frame and clear of its words', async t => {
  const page = await show(t, svgOf(jobs))
  const framed = await outlines(page, 'frame')
  assert.equal(framed.length, 3)
  const [outer, frame, job] = framed
  assert.equal(frame.color, outer.color)
  assert.notEqual(job.color, frame.color)
  near([frame.x - outer.x, job.x - frame.x, job.y - frame.y], [5, 4, 4])
  const words = await page.locator('[data-node="frame"] text').boundingBox()
  assert.ok(words.x > job.x && words.x + words.width < job.x + job.width)
  assert.ok(words.y > job.y && words.y + words.height < job.y + job.height)
  assert.equal((await outlines(page, 'bare')).length, 2)
  assert.equal((await outlines(page, 'plain')).length, 1)
})

test('the job follows the circle and the hexagon four pixels inside', async t => {
  const page = await show(t, svgOf(jobs))
  for (const id of ['round', 'six']) {
    const lines = await outlines(page, id)
    assert.equal(lines.length, 2, id)
    const [outer, job] = lines
    assert.equal(job.square, false, id)
    near([job.x - outer.x, job.y - outer.y, outer.width - job.width, outer.height - job.height], [4, 4, 8, 8])
    if (id === 'round') near(job.width, job.height)
  }
})

test('only square solid outlines run past their corners', async t => {
  const page = await show(t, svgOf(jobs))
  const ends = await page.locator('[data-node="plain"] path').evaluateAll(paths => paths.map(path => {
    const { x, y, width, height } = path.getBBox()
    const face = path.closest('[data-node]').querySelector('.face').getBBox()
    return [x, y, x + width - face.width, y + height - face.height, Number(path.getAttribute('stroke-width'))]
  }))
  assert.equal(ends.length, 1)
  near(ends[0], [-3, -3, 5, 5, 0.9])
  assert.equal(await page.locator(':is([data-node=round], [data-node=bank], [data-legend]) [stroke-width="0.9"]').count(), 0)
  assert.ok(await page.locator('[data-node=bank] [stroke-dasharray]').count())
  assert.ok(await page.locator('[data-node=bank] [data-stroke=hatch]').count())
})

test('the grid spans wide and compact paper, except in print or forced colors', async t => {
  const page = await show(t, '')
  for (const [layout, mode] of [['wide', 'light'], ['compact', 'dark']]) {
    await page.emulateMedia({ media: 'screen', forcedColors: 'none' })
    const svg = svgOf(jobs, { layout, mode })
    assert.deepEqual([...svg.matchAll(/ id="([^"]+)"/g)].map(m => m[1]), ['relay-title', 'relay-desc'])
    await page.setContent(`<style>${css}</style><figure class="relay-figure">${svg}</figure>`)
    const grid = page.locator('path[stroke-dasharray="1 15"]')
    const lines = await grid.evaluateAll(paths => paths.map(path => {
      const { width, height } = path.ownerSVGElement.viewBox.baseVal
      const length = path.getTotalLength()
      const pen = Number(path.getAttribute('stroke-width'))
      return path.getPointAtLength(length).y === path.getPointAtLength(0).y
        ? [0, length - width, pen - height, getComputedStyle(path).strokeOpacity]
        : [1, length - height, pen - width, getComputedStyle(path).strokeOpacity]
    }))
    assert.equal(lines.length, 2, layout)
    near(lines.sort().flatMap(line => line.slice(0, 3)), [0, 0, 0, 1, 0, 0])
    near(lines.map(line => Number(line[3])), [0.085, 0.085])
    for (const [media, forcedColors, shown] of [['screen', 'none', true], ['print', 'none', false], ['screen', 'active', false]]) {
      await page.emulateMedia({ media, forcedColors })
      assert.deepEqual(await grid.evaluateAll(paths => paths.map(p => !!p.getClientRects().length)), [shown, shown])
    }
  }
})

test('the squares of a figure are behind its drawing, between the sections of a folded plan and behind a key that stays in sight', async t => {
  const page = await show(t, '')
  await page.setViewportSize({ width: 390, height: 800 })
  const names = Array.from({ length: 7 }, (_, i) => `participant p${i} as Service ${i}`).join('\n')
  const conversation = value(await compile(`sequenceDiagram\n${names}\np0->>p1: Ask\np1-->>p6: Pass on`))
  /** Whether a place looks different without the squares. */
  const squared = async clip => {
    const map = page.locator('.relay-map')
    const shown = await page.screenshot({ clip })
    await map.evaluate(el => { el.style.background = 'none' })
    const bare = await page.screenshot({ clip })
    await map.evaluate(el => { el.style.background = '' })
    return !shown.equals(bare)
  }
  const boxOf = selector => page.locator(selector).first().boundingBox()
  for (const mode of ['light', 'dark']) {
    const figure = scene => `<style>body{margin:0}${css}</style>` +
      value(renderFigure(scene, { instanceId: 'squares', theme: 'blueprint', mode }))
    await page.setContent(figure(longPlan.scene))
    const [first, second] = [await boxOf('details'), await boxOf('details:nth-of-type(2)')]
    const end = first.y + first.height
    const gap = { x: 0, y: end, width: 390, height: second.y - end }
    assert.ok(await squared(gap), mode)
    await page.emulateMedia({ media: 'print' })
    assert.equal(await squared(gap), false, mode)
    await page.emulateMedia({ media: 'screen', forcedColors: 'active' })
    assert.equal(await squared(gap), false, mode)
    await page.emulateMedia({ forcedColors: 'none' })

    await page.setContent(figure(conversation))
    const [drawn, key] = [await boxOf('svg[data-layout=compact]'), await boxOf('div[data-layout=compact]')]
    assert.ok(await squared({ ...drawn, width: 390 }), mode)
    assert.ok(await squared(key), mode)
    await page.locator('.relay-map').evaluate(el => { el.scrollLeft = 200 })
    assert.ok(await squared(key), mode)
  }
})

test('a small part has its job three pixels inside, clear of its words', async t => {
  const conversation = value(await compile(`sequenceDiagram
    participant web as Shop
    participant mail as Receipts
    %%@relay 1
    %%@kind mail worker
    web->>mail: Send`))
  const page = await show(t, svgOf(conversation, { layout: 'compact' }))
  const lines = await outlines(page, 'mail')
  const [outer, job] = lines
  assert.equal(lines.length, 2)
  near([job.x - outer.x, job.y - outer.y, outer.width - job.width, outer.height - job.height], [3, 3, 6, 6])
  const words = await page.locator('[data-node="mail"] text').first().boundingBox()
  assert.ok(words.x > job.x && words.x + words.width < job.x + job.width)
})

test('a job stands out against its pale face even when its color matches the paper', async t => {
  const page = await show(t, '')
  for (const mode of ['light', 'dark']) {
    const paper = mode === 'light' ? '#ffffff' : '#10305f'
    const colors = { [mode]: { paper, later: paper } }
    for (const custom of [undefined, colors]) {
      await page.setContent(svgOf(jobs, { colors: custom, mode }))
      const face = await page.locator('[data-node=frame] .face').getAttribute('fill')
      const [, , job] = await outlines(page, 'frame')
      assert.ok(contrast(face, job.color) >= 3, job.color + ' on ' + face)
    }
  }
})

test('a chart keeps the color inside a bar and skips the line on zero and short bars', async t => {
  const page = await show(t, '')
  for (const direction of ['', ' horizontal']) {
    const scene = value(await compile(`xychart${direction}\nx-axis [A, B, C]\nbar [0, 1, 900]`))
    const svg = svgOf(scene)
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/)
    await page.setContent(svg)
    const bars = await page.locator('[data-node=picture] rect').evaluateAll(rects =>
      rects.map(el => {
        const { x, y, width, height } = el.getBoundingClientRect()
        return { x, y, width, height, fill: el.getAttribute('fill'), stroke: el.getAttribute('stroke') }
      }))
    assert.equal(bars.length, 7)
    const [face, job, outline] = bars.slice(-3)
    assert.equal(job.stroke, '#8ea2f2')
    assert.notEqual(face.fill, job.stroke)
    assert.equal(outline.fill, 'none')
    near([job.x - face.x, job.y - face.y, face.width - job.width, face.height - job.height], [3, 3, 6, 6])
  }
})

test('a slice keeps its inner line out of the hole and the next slice', async t => {
  const page = await show(t, '')
  for (const values of [[42, 27, 31], [5000, 1], [1]]) {
    const slices = values.map((v, i) => `  "${i}" : ${v}`).join('\n')
    const pie = value(await compile('---\nconfig:\n  pie:\n    donutHole: 0.5\n---\npie\n' + slices))
    const svg = svgOf(pie)
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/)
    await page.setContent(svg)
    const contained = await page.locator('[data-node=picture] path').evaluateAll(paths => {
      const faces = paths.filter(p => p.getAttribute('fill') !== 'none')
      const lines = paths.filter(p => p.getAttribute('stroke-width') === '1.5')
      return lines.map((line, i) => {
        const length = line.getTotalLength()
        for (let n = 0; n < length; n++)
          if (!faces[i].isPointInFill(line.getPointAtLength(n))) return false
        return true
      })
    })
    assert.deepEqual(contained, values.length === 3 ? [true, true, true] : [true])
  }
})
