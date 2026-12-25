import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium } from 'playwright-core'
import { layoutPicture } from '../dist/picture/draw.js'
import { parseMarked } from '../dist/picture/svg.js'
import { typeExamples } from './pictures-types-fixtures.mjs'

const depths = [0, 1, 2, 2, 1, 2, 1, 2]
const sample = depths.map((depth, i) => ({ depth, name: String.fromCharCode(65 + i) }))

async function draw(topics = sample, width = 720, mode = 'wide', options = {}, own = []) {
  const { view } = typeExamples.mindmap
  const picture = { ...view.picture, options, own, data: { kind: 'mindmap', topics } }
  const { geometry, fit } = await layoutPicture({ ...view, picture }, width, mode)
  const { svg } = geometry.picture
  const { children } = parseMarked(svg, own.length)
  const rects = children.filter(item => item.name === 'rect').map(item => item.attributes)
  const plates = rects.filter(r => r.stroke).map(({ x, y, width, height, fill }) => ({
    x: +x, y: +y, right: +x + +width, bottom: +y + +height, mid: +y + height / 2, fill,
  }))
  const fills = rects.filter(r => r.transform).map(r => r.fill)
  const labels = children.filter(item => item.name === 'text')
  return { svg, width: geometry.width, fit, plates, fills, labels }
}

test('both sides clear the middle and center their families with room between them', async () => {
  const { plates: [a, b, c, d, e, f, g, h] } = await draw()
  assert.equal(b.x - a.right, 40)
  assert.equal(a.x - g.right, 40)
  assert.equal(g.x - h.right, 40)
  assert.equal(c.x - Math.max(b.right, e.right), 40)
  assert.equal(d.y - c.bottom, 12)
  assert.equal(f.y - d.bottom, 28)
  assert.equal(b.mid, (c.mid + d.mid) / 2)
  assert.equal(a.mid, (b.mid + e.mid) / 2)
  assert.equal(a.mid, g.mid)
})

test('a narrower page tries all branches to the right before the list', async () => {
  const { plates } = await draw(sample, 270)
  assert.ok(plates.slice(1).every(p => p.x > plates[0].right))
  assert.ok(plates[1].mid < plates[0].mid)
  assert.ok(plates[6].mid > plates[0].mid)
})

test('the list keeps source order and steps in forty pixels per level', async () => {
  for (const [width, mode] of [[720, 'phone'], [160, 'wide']]) {
    const { plates, labels } = await draw(sample, width, mode)
    const order = plates.map((p, i) => ({ ...p, name: labels[i].children.join('') })).sort((a, b) => a.y - b.y)
    assert.deepEqual(order.map(p => p.name), sample.map(t => t.name))
    assert.deepEqual(order.map(p => p.x - order[0].x), depths.map(d => d * 40))
  }
})

test('children keep their branch fill at the edge unless colored by depth', async () => {
  const { fills, plates, labels } = await draw()
  assert.deepEqual(fills, [1, 2, 2, 2, 3, 3, 4, 4].map(n => 'fill' + n))
  assert.deepEqual(plates.map(p => p.fill), ['plate', 'none', 'face', 'face', 'none', 'face', 'none', 'face'])
  assert.equal(labels[0].attributes.fill, 'onPlate')
  assert.equal(labels[2].attributes.fill, 'ink')
  const byDepth = await draw(sample, 328, 'phone', { colorBy: 'depth' })
  assert.deepEqual(byDepth.fills, depths.map(d => 'fill' + (d + 1)))
})

test('the middle takes its own fill and label, and branch eleven uses the last fill', async () => {
  const range = { start: 0, end: 7, line: 1, column: 1 }
  const own = [
    { name: 'git0', color: '#000000', use: 'area', range },
    { name: 'gitBranchLabel0', color: '#ffffff', use: 'text', on: 'own0', range },
  ]
  const topics = [sample[0], ...Array(12).fill(sample[1])]
  const { plates, fills, labels } = await draw(topics, 720, 'wide', {}, own)
  assert.equal(plates[0].fill, 'none')
  assert.equal(fills[0], 'own0')
  assert.equal(labels[0].attributes.fill, 'own1')
  assert.deepEqual(fills.slice(-2), ['fill12', 'fill2'])
})

test('a single empty topic keeps its plate and a chain of sixty scrolls', async () => {
  const single = await draw([{ name: '', depth: 0 }])
  assert.equal(single.plates.length, 1)
  assert.doesNotMatch(single.svg, /<path/)
  const chain = Array.from({ length: 60 }, (_, depth) => ({ depth, name: 'Step ' + depth }))
  for (const mode of ['wide', 'phone']) {
    const { fit, plates } = await draw(chain, 720, mode)
    assert.equal(plates.length, 60)
    assert.equal(fit.kind, 'wide')
  }
})

test('maxNodeWidth wraps unbroken words at 200 by default', async () => {
  const name = 'W'.repeat(80)
  const lines = async options => (await draw([{ name, depth: 0 }], 720, 'wide', options)).labels
  const normal = await lines({})
  assert.deepEqual(normal, await lines({ maxNodeWidth: 200 }))
  assert.equal(normal.map(line => line.children.join('')).join(''), name)
  assert.ok((await lines({ maxNodeWidth: 120 })).length > normal.length)
  assert.ok((await lines({ maxNodeWidth: 400 })).length < normal.length)
})

function inspect() {
  const svg = document.querySelector('svg')
  const all = selector => [...svg.querySelectorAll(selector)]
  const frame = svg.getBoundingClientRect()
  const inside = (a, b) => a.left >= b.left && a.right <= b.right && a.top >= b.top && a.bottom <= b.bottom
  const overlap = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
  const boxes = all('rect[stroke]').map(r => r.getBoundingClientRect())
  const words = all('text').map(t => t.getBoundingClientRect())
  for (const shape of all('rect,path,text'))
    if (!inside(shape.getBoundingClientRect(), frame)) return 'outside drawing'
  for (const [i, box] of boxes.entries())
    if (boxes.slice(i + 1).some(other => overlap(box, other))) return 'overlapping plates'
  for (const [i, word] of words.entries()) {
    if (!boxes.some(box => inside(word, box))) return 'outside plate'
    if (words.slice(i + 1).some(other => overlap(word, other))) return 'overlapping words'
  }
  for (const path of all('path')) {
    const length = path.getTotalLength()
    for (const distance of [0, length]) {
      const { x, y } = path.getPointAtLength(distance)
      const onEdge = b => ((x === b.left || x === b.right) && y > b.top && y < b.bottom) ||
        (y === b.bottom && x > b.left && x < b.right)
      if (!boxes.some(onEdge)) return 'link misses outline'
    }
    for (let i = 1; i < length; i++) {
      const { x, y } = path.getPointAtLength(i)
      if (boxes.some(b => x > b.left && x < b.right && y > b.top && y < b.bottom)) return 'link crosses plate'
    }
  }
  return 'clear'
}

test('links meet outlines and clear every plate and word at 328 and 720', async t => {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage()
  const long = sample.map((topic, i) => i === 3 ? { ...topic, name: '東京'.repeat(40) } : topic)
  for (const topics of [sample, long]) {
    for (const [width, mode] of [[328, 'phone'], [720, 'wide']]) {
      const { svg, width: span } = await draw(topics, width, mode)
      await page.setContent(`<style>body{margin:0}svg{display:block;width:${span}px}</style>` + svg)
      assert.equal(await page.evaluate(inspect), 'clear')
    }
  }
})
