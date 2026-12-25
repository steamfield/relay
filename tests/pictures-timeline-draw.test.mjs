/** What a reader can find in a timeline across the page and down it. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium, webkit } from 'playwright-core'
import { prepare } from '@steamfield/relay'
import { prepareDocument } from '@steamfield/relay/publish'
import { renderSvg } from '@steamfield/relay/render'
import { parse } from '@steamfield/relay/source'
import { parseMarked } from '../dist/picture/svg.js'
import { value } from './fixtures.mjs'
import { ratio } from './palettes.mjs'

const sceneOf = async source => value(await prepare(value(parse(source)), 720))
const items = ({ layouts, picture }, layout = 'wide') =>
  parseMarked(layouts[layout].picture.svg, picture.own.length).children
const fills = drawing => drawing.filter(item => item.name === 'rect' && item.attributes.transform)
  .map(item => item.attributes.fill)
const paths = drawing => drawing.filter(item => item.name === 'path')
const lines = drawing => drawing.filter(item => item.name === 'line').map(item => item.attributes)
const grouped = 'timeline\n Before\n section Empty\n section Market\n 2019 : Bread : Cake\n section Shops\n 2021 : Tea'

for (const layout of ['wide', 'compact']) {
  test(layout + ' periods without sections share one fill and have no groups', async () => {
    const drawing = items(await sceneOf('timeline\n 2019 : Bread\n 2020 : Tea'), layout)
    assert.deepEqual(fills(drawing), Array(4).fill('fill1'))
  })

  test(layout + ' arrows lead only to the first event of a period that has one', async () => {
    const drawing = items(await sceneOf('timeline\n 2019\n 2020 : Tea : Cake'), layout)
    assert.equal(paths(drawing).length, 2)
    const [time, event] = lines(drawing)
    const [first, second] = drawing.filter(item => item.attributes.fill === 'plate').map(item => item.attributes)
    const tea = drawing.find(item => item.children.includes('Tea'))
    const box = drawing[drawing.indexOf(tea) - 1].attributes
    const across = layout === 'wide'
    assert.equal(time['stroke-width'], '2')
    assert.equal(time.x1 === time.x2, !across)
    assert.equal(event.x1 === event.x2, across)
    assert.equal(across ? event.y1 : event.x1, String(across
      ? +second.y + +second.height : +second.x + +second.width))
    assert.equal(paths(drawing)[1].attributes.transform, across
      ? `translate(${event.x1},${box.y}) rotate(90)` : `translate(${box.x},${event.y1}) rotate(0)`)
    assert.equal(across ? first.y : first.x, across ? second.y : second.x)
  })

  test(layout + ' keeps an empty group and leaves earlier periods outside', async () => {
    const drawing = items(await sceneOf(grouped), layout)
    assert.deepEqual(fills(drawing), ['ground1', 'ground2', 'ground3', 'fill1',
      'fill2', 'fill2', 'fill2', 'fill3', 'fill3'])
    const before = drawing.find(item => item.children.includes('Before')).attributes
    const empty = drawing.find(item => item.attributes.fill === 'ground1').attributes
    assert.ok(layout === 'wide' ? +before.x < +empty.x : +before.y < +empty.y)
    assert.ok(drawing.some(item => item.children.includes('Empty')))
    const index = drawing.findIndex(item => item.name === 'line')
    assert.ok(index > drawing.findIndex(item => item.children.includes('Shops')))
    assert.ok(index < drawing.findIndex(item => item.attributes.fill === 'plate'))
  })
}

test('twenty groups cycle twelve fills unless the author chooses one', async () => {
  const source = 'timeline\n' + Array.from({ length: 20 }, (_, i) => 'section S' + i + '\nYear : Rain').join('\n')
  const drawing = items(await sceneOf(source))
  const colors = Array.from({ length: 20 }, (_, i) => i % 12 + 1)
  assert.deepEqual(fills(drawing), [...colors.map(i => 'ground' + i), ...colors.flatMap(i => ['fill' + i, 'fill' + i])])
  const config = '---\nconfig:\n  timeline:\n    disableMulticolor: true\n---\n'
  assert.deepEqual([...new Set(fills(items(await sceneOf(config + source))))], ['ground1', 'fill1'])
})

test('empty period and event names still have plates', async () => {
  const parsed = value(parse('timeline\n Day : Rain'))
  const sections = [{ name: '', periods: [{ name: '', events: [''] }] }]
  const picture = { ...parsed.picture, data: { kind: 'timeline', sections } }
  const drawing = items(value(await prepare({ ...parsed, picture }, 720)))
  assert.deepEqual(fills(drawing), ['fill1', 'fill1'])
  assert.equal(paths(drawing).length, 2)
})

for (const label of ['#ffe9a8', '#123456', undefined])
  test('event text stays readable on an authored section with label ' + label, async () => {
    const navy = '#0f3d5c'
    const config = '---\nconfig:\n  themeVariables:\n    lineColor: "#782255"\n    cScale1: "' + navy + '"\n' +
      (label ? '    cScaleLabel1: "' + label + '"\n' : '') + '---\n'
    const source = 'timeline\n section Market\n Jan : Bread\n section Shops\n Feb : Tea\n %%@relay 1'
    const markdown = '```mermaid\n' + config + source + '\n```\n'
    const { roots, diagnostics } = value(await prepareDocument(markdown))
    const [{ scene }] = roots[0].views
    const warnings = diagnostics.filter(d => markdown.slice(d.range.start, d.range.end) === '"#123456"')
    if (warnings.length) assert.deepEqual(warnings.map(d => /light|dark/.exec(d.message)[0]).sort(), ['dark', 'light'])
    assert.deepEqual(warnings.map(d => d.code), label === '#123456' ? ['W_CONTRAST', 'W_CONTRAST'] : [])
    assert.deepEqual(fills(items(scene)), ['ground1', 'ground-own0', 'fill1', 'fill1', 'own0', 'own0'])
    const color = label ? 'own2' : 'own1'
    assert.ok(lines(items(scene)).every(line => line.stroke === color))
    assert.ok(paths(items(scene)).every(head => head.attributes.fill === color))
    for (const theme of ['light', 'dark']) {
      const svg = value(renderSvg(scene, { theme }))
      assert.ok(svg.includes('fill="' + navy + '"'))
      assert.ok(svg.includes(theme === 'light' ? '#8b9dff' : '#4d59b8'))
      const words = /<text [^>]* fill="([^"]+)"[^>]*>Tea</.exec(svg)[1]
      if (label === '#ffe9a8') assert.equal(words, label)
      assert.ok(ratio(words, navy) >= 4.5)
    }
  })

const source = `timeline
 section 東京の新しい店と自転車の配達と電話の注文
 ${'W'.repeat(80)} : ${'日本語'.repeat(20)} : Final
 2020 : Short
 section Growing
 2021 : ${'WMWM'.repeat(20)} : Last`

function measure(root) {
  const all = selector => [...root.querySelectorAll(selector)]
  const bounds = node => {
    const { left, right, top, bottom } = node.getBoundingClientRect()
    return { left, right, top, bottom }
  }
  const outline = all('rect[stroke]')
  const groups = outline.filter(node => node.nextElementSibling?.getAttribute('text-anchor') === 'start')
  const plates = outline.filter(node => !groups.includes(node))
  return {
    frame: bounds(root.ownerSVGElement ?? root),
    shapes: all('rect, line, path, text').map(bounds),
    groups: groups.map(bounds),
    plates: plates.map(bounds),
    lines: all('line').map(bounds),
    words: all('text').map(node => ({ ...bounds(node), name: node.textContent,
      heading: node.getAttribute('text-anchor') === 'start' })),
  }
}

const contains = (a, b) => a.left <= b.left && a.top <= b.top && a.right >= b.right && a.bottom >= b.bottom
const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top

function readable({ frame, shapes, groups, plates, lines, words }) {
  assert.ok(shapes.every(shape => contains(frame, shape)))
  assert.equal(groups.length, 2)
  assert.equal(plates.length, 8)
  assert.equal(lines.length, 4)
  for (const plate of plates) assert.equal(groups.filter(group => contains(group, plate)).length, 1)
  for (const word of words) {
    assert.equal(plates.filter(plate => overlaps(plate, word)).length, word.heading ? 0 : 1, word.name)
    assert.ok((word.heading ? groups : plates).some(box => contains(box, word)), word.name)
    assert.ok(!words.some(other => word !== other && overlaps(word, other)), word.name)
    for (const line of lines) if (overlaps(line, word))
      assert.ok(!word.heading && plates.some(plate => contains(plate, word)), word.name)
  }
}

for (const engine of [chromium, webkit])
  test('section names clear the line and events stay inside their groups in ' + engine.name(), async t => {
    const browser = await engine.launch()
    t.after(() => browser.close())
    const page = await browser.newPage()
    const scene = await sceneOf(source)
    for (const layout of ['wide', 'compact']) {
      assert.ok(scene.layouts[layout].width <= (layout === 'wide' ? 720 : 328))
      await page.setContent(value(renderSvg(scene, { layout })))
      const drawing = await page.locator('[data-node="picture"]').evaluate(measure)
      readable(drawing)
      const [first, , , second] = drawing.plates
      if (layout === 'wide') {
        assert.equal(first.top, second.top)
        assert.equal(first.bottom, second.bottom)
      } else assert.ok(second.top > first.bottom)
    }
  })

test('columns share spare space up to 180 and turn down when their events cannot fit', async () => {
  const parsed = value(parse('timeline\n A : Short\n B : ' + 'W'.repeat(40)))
  const at = async width => items(value(await prepare(parsed, width)))
  const widths = drawing => drawing.filter(item => item.attributes.fill === 'fill1')
    .map(item => +item.attributes.width)
  const narrow = await at(318)
  assert.deepEqual(widths(narrow), [58, 116, 58, 150])
  assert.deepEqual(widths(await at(338)), [58, 126, 58, 160])
  assert.deepEqual(widths(await at(720)), [58, 180, 58, 180])
  const [time] = lines(await at(317))
  assert.equal(time.x1, time.x2)
})

test('a vertical timeline reserves up to 140 for periods and 420 for events', async () => {
  const scene = await sceneOf('timeline TD\n ' + 'W'.repeat(80) + ' : Rain\n Next : Sun')
  for (const layout of ['wide', 'compact']) {
    const drawing = items(scene, layout)
    const widths = drawing.filter(item => item.attributes.fill === 'fill1').map(item => +item.attributes.width)
    const event = layout === 'wide' ? 420 : 108
    assert.deepEqual(widths, [140, event, 140, event])
  }
})

test('a long timeline without events keeps the text size of a short one', async () => {
  for (const count of [3, 12]) {
    const scene = await sceneOf('timeline LR\n' + Array.from({ length: count }, (_, i) => 'Day ' + i).join('\n'))
    for (const layout of ['wide', 'compact']) {
      const drawing = items(scene, layout)
      assert.equal(paths(drawing).length, 1)
      const labels = drawing.filter(item => item.name === 'text')
      assert.equal(labels.length, count)
      assert.ok(labels.every(item => item.attributes['font-size'] === '15'))
      const [time] = lines(drawing)
      assert.equal(time.x1 === time.x2, layout === 'compact' || count === 12)
    }
  }
})

test('wrapped words stay centered in rounded plates on the time line and beside it', async () => {
  const scene = await sceneOf('timeline\n ' + 'M'.repeat(30) + ' : ' + 'W'.repeat(40) + '\n May : Tea')
  for (const layout of ['wide', 'compact']) {
    const drawing = items(scene, layout)
    const time = lines(drawing)[0]
    for (const [i, { attributes: box }] of drawing.entries()) {
      if (!box.stroke || !box.rx) continue
      const labels = []
      for (const item of drawing.slice(i + 1)) {
        if (item.name !== 'text') break
        labels.push(item.attributes)
      }
      assert.ok(labels.length)
      assert.ok(+box.rx > 0)
      const x = +box.x + +box.width / 2
      const y = +box.y + +box.height / 2
      assert.ok(labels.every(label => +label.x === x && label['text-anchor'] === 'middle'))
      const middle = (+labels[0].y + +labels.at(-1).y) / 2 - 0.35 * +labels[0]['font-size']
      assert.ok(Math.abs(middle - y) < 0.01)
      if (box.fill === 'plate') assert.equal(layout === 'wide' ? +time.y1 : +time.x1, layout === 'wide' ? y : x)
    }
  }
})
