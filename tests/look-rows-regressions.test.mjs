/** What a look changes in sequences, tables and plans, and what has to survive it. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { renderFigure, renderSvg } from '@steamfield/relay/render'
import { value } from './fixtures.mjs'
import { longPlan } from './gantt-fixtures.mjs'
import { all, drawn, fence, look, near, scenesOf } from './look-fixtures.mjs'
import { source as playedSource } from './sequence-play-fixtures.mjs'

const css = readFileSync(new URL(import.meta.resolve('@steamfield/relay/figure.css')), 'utf8')
let browser
before(async () => {
  browser = await chromium.launch()
})
after(() => browser?.close())

const [conversation] = await scenesOf(fence(`sequenceDiagram
  box Our side
    participant shop as Shop
    participant orders@{ "type": "database" } as Orders
  end
  participant bank as Bank
  rect lightblue
    shop->>+orders: Save
  end
  loop Every hour
    orders->>orders: Check
    orders-->>shop: Saved
  end
  orders-)-bank: Tell
  Note over shop,orders: Both wait
  bank-xorders: Refuse`))
const [played] = await scenesOf(fence(playedSource))
const [tables] = await scenesOf(fence(`erDiagram
  CUSTOMER ||--o{ ORDER : places
  ORDER }|..|| ADDRESS : "goes to"
  CUSTOMER {
    string id PK
  }`))
const [crowded] = await scenesOf(fence(`erDiagram
  subgraph title1
    A1 ||--|| A2 : links
  end
  subgraph title2
    B1 ||--|| B2 : links
  end
  subgraph title3
    C1 ||--|| C2 : links
  end
  title1 ||--|| title2 : links
  title2 ||--|| title3 : links
  title2 ||--|| C2 : links`))
const [classes] = await scenesOf(fence('classDiagram\n  Animal <|-- Duck\n  Duck : +swim()'))
const [plan] = await scenesOf(fence(`gantt
  dateFormat YYYY-MM-DD
  section Build
    Plain :a, 2027-01-01, 10d
    Key work :crit, b, 2027-01-11, 10d
    Under way :active, c, 2027-01-21, 10d
    A day :d, 2027-02-01, 1d`))

/** Every element of a drawing that a condition holds for. */
const elements = (svg, tag, ...having) =>
  [...svg.matchAll(new RegExp(`<${tag} [^>]*>`, 'g'))].map(([element]) => element)
    .filter((element) => having.every((words) => element.includes(words)))
const number = (element, name) => Number(new RegExp(` ${name}="([\\d.]+)"`).exec(element)[1])
const linksOf = (svg) => [...svg.matchAll(/<g data-route="[^"]*"><path [^>]*>/g)].map(([element]) => element)
const terminalsOf = (svg) => [...svg.matchAll(/<g data-terminal="[^"]*"[^>]*>(.*?)<\/g>(?=<g data-|<[^g]|$)/g)].map(([, marks]) => marks)

test('nothing in a sequence on a phone keeps a corner under square ones', () => {
  for (const scene of [conversation, played]) {
    assert.ok(all(drawn(scene, 'compact').split('data-legend')[0], 'rx').length)
    const square = drawn(scene, 'compact', { corners: 'square' }).split('data-legend')[0]
    assert.deepEqual(all(square, 'rx').filter(Boolean), [])
  }
})

test('blocks, boxes, notes and small names take the outlines of the look, and none gets two', () => {
  const heavy = drawn(conversation, 'compact', { line: 'heavy' }).split('data-legend')[0]
  // A lifeline has the border color too, and only a note's outline has round joins.
  const outlines = [
    ...elements(heavy, 'rect', 'data-stroke="border"'), ...elements(heavy, 'path', 'data-stroke="border"', 'linejoin'),
  ]
  assert.ok(outlines.length >= 4)
  for (const outline of outlines) assert.equal(number(outline, 'stroke-width'), 1.5, outline)
  const names = [...heavy.matchAll(/<g data-node="[^"]*".*?<text/g)].map(([name]) => name)
  assert.equal(names.length, 3)
  for (const name of names) {
    assert.equal(name.match(/class="face"/g).length, 1)
    assert.equal(number(name, 'stroke-width'), 2.5)
  }
})

test('the head of a message grows with its line and never past 12 px', () => {
  const scales = (chosen) => [...drawn(conversation, 'wide', chosen).split('data-legend')[0]
    .matchAll(/<path (?:data-end="(\w+)" )?transform="translate\([^)]*\)(?: rotate\([^)]*\)| scale\(-1 1\))? scale\(([\d.]+)\)"/g)]
    .map(([, end = 'arrow', scale]) => [end, scale])
  assert.deepEqual(scales({}), [])
  const track = scales({ links: 'track' })
  assert.deepEqual(track.map(([end]) => end), ['arrow', 'arrow', 'arrow', 'open'], 'the cross is 15 px long already')
  near(track.map(([, scale]) => scale), track.map(() => 4 / 3))
  const fine = scales({ links: 'fine' })
  assert.ok(fine.length)
  near(fine.map(([, scale]) => scale), fine.map(() => 0.9))
})

test('the key shows each head at the size it has in the drawing', () => {
  for (const [links, size] of [['fine', 0.9], ['heavy', 4 / 3], ['track', 4 / 3]]) {
    const key = drawn(conversation, 'wide', { links }).split('data-legend')[1]
    const heads = [...key.matchAll(/<g transform="translate\(30 10\) scale\(([\d.]+)\)/g)].map(([, scale]) => scale)
    assert.ok(heads.length >= 2, 'a message and one without waiting')
    near(heads, heads.map(() => size), links)
  }
})

test('a message stops as far before the lifeline as its head needs', () => {
  const endOf = (chosen) => {
    const [d] = /(?<= d=")[^"]*/.exec(linksOf(drawn(conversation, 'wide', chosen))[0])
    return Number(/L([\d.]+) [\d.]+$/.exec(d)[1])
  }
  near(endOf() - endOf({ links: 'track' }), 7 / 3)
})

test('a dotted message stays dotted at every weight, while it is sent too', () => {
  for (const links of ['fine', 'regular', 'heavy', 'track']) for (const step of [undefined, 'answer']) {
    const svg = value(renderSvg({ ...played, look: { ...look, links } }, { step }))
    const dotted = linksOf(svg).filter((link) => link.includes('stroke-dasharray'))
    assert.equal(dotted.length, 3)
    for (const link of dotted) {
      const gap = Number(/stroke-dasharray="4 ([\d.]+)"/.exec(link)[1])
      // Each round cap takes half the weight of the line. A held link of Relay's own look has 2 px left too.
      assert.ok(gap - number(link, 'stroke-width') >= 1.99, link)
    }
  }
})

test('a message says how far it got by its weight, in every look', () => {
  for (const [links, widths] of Object.entries({ regular: [1.5, 1.5, 2.5, 2.5, 1.25], track: [3.2, 3.2, 5, 5, 2.95] })) {
    const svg = value(renderSvg({ ...played, look: { ...look, links } }, { step: 'answer' }))
    assert.deepEqual(linksOf(svg).map((link) => number(link, 'stroke-width')), widths, links)
  }
})

test('the plates behind keys and methods, and their sample, follow the corners', () => {
  for (const [scene, token] of [[tables, 'storeGround'], [classes, 'tint']]) {
    const cornersOf = (corners) => all(
      elements(drawn(scene, 'wide', { corners }), 'rect', `data-fill="${token}"`).join(''), 'rx')
    const sample = scene === classes
    assert.deepEqual(cornersOf('small'), sample ? [2, 1] : [2])
    assert.deepEqual(cornersOf('square'), sample ? [0, 0] : [0])
    assert.deepEqual(cornersOf('soft'), sample ? [4, 2] : [4])
  }
})

test('the marks that say how many keep their size, their line gets heavier and a dashed one keeps its gaps', () => {
  const svg = drawn(tables, 'wide', { links: 'track' }).split('data-legend')[0]
  const before = drawn(tables, 'wide').split('data-legend')[0]
  const shapes = (drawing) => terminalsOf(drawing).map((marks) => marks.match(/ d="[^"]*"| r="[^"]*"|scale/g))
  assert.equal(shapes(before).length, 2)
  assert.deepEqual(shapes(svg), shapes(before))
  assert.deepEqual(linksOf(svg).map((link) => number(link, 'stroke-width')), [3.2, 3.2])
  const [solid, dotted] = linksOf(svg).map((link) => /stroke-dasharray="([^"]*)"/.exec(link)?.[1])
  assert.equal(solid, undefined)
  near(dotted.split(' '), [4, 5.2])
  // Two bars are 5 px apart, so a thicker line would close the gap between them.
  for (const marks of terminalsOf(svg)) for (const mark of all(marks, 'stroke-width')) assert.ok(mark <= 2.5)
})

/** Every point in the path of a link. */
const pointsOf = (link) =>
  [.../ d="([^"]*)"/.exec(link)[1].matchAll(/([-\d.]+) ([-\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)])

/** How far from its corner the first turn of a drawing starts. */
const firstTurn = (svg) => {
  const link = linksOf(svg).find((line) => line.includes('Q'))
  const [, bend, corner] = pointsOf(link)
  return Math.hypot(corner[0] - bend[0], corner[1] - bend[1])
}

test('a relation turns wider in a wider look', () => {
  near(firstTurn(drawn(crowded, 'wide')), 10)
  near(firstTurn(drawn(crowded, 'wide', { links: 'track' })), 17, 'half of the 34 px there are')
})

test('a message to its own sender turns wider in a wider look, with a straight end for its head', () => {
  near(firstTurn(drawn(conversation, 'wide')), 6)
  const track = drawn(conversation, 'wide', { links: 'track' })
  near(firstTurn(track), 10.8)
  const [end, bend] = pointsOf(linksOf(track).find((link) => link.includes('Q'))).toReversed()
  assert.ok(bend[0] > end[0], 'the line under the head is straight')
})

/** The bars of a plan, without the ones in its legend. */
const barsOf = (svg) => elements(svg.split('data-legend')[0], 'rect', 'height="18"', 'stroke-width')

test('a critical bar is heavier than a plain one, and a bar under way is blue, in every look', () => {
  for (const line of ['fine', 'regular', 'heavy']) {
    const bars = barsOf(drawn(plan, 'wide', { line }))
    const [plain, critical, active] = bars.map((bar) => number(bar, 'stroke-width'))
    assert.ok(critical > plain + 1, line)
    assert.equal(active, plain)
    assert.match(bars[2], /data-stroke="action"/)
  }
})

test('a bar takes the corners of the look, up to half its width', () => {
  const bars = barsOf(drawn(plan, 'wide', { corners: 'soft' }))
  const [short] = bars.splice(3)
  assert.deepEqual(bars.map((bar) => number(bar, 'rx')), [8, 8, 8])
  assert.ok(number(short, 'width') < 16)
  assert.equal(number(short, 'rx'), number(short, 'width') / 2)
})

/** What a page shows around and inside a closed section of a long plan on a phone. */
async function frameOf(t, scene) {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 }, javaScriptEnabled: false })
  t.after(() => page.close())
  await page.setContent('<!doctype html><style>' + css + '</style>' + value(renderFigure(scene, { instanceId: 'shop' })))
  return page.locator('.relay-section').first().evaluate((section) => {
    const [style, ground] = [getComputedStyle(section), getComputedStyle(section, '::before')]
    const [strip, bar] = section.querySelectorAll('.relay-closed rect')
    return {
      corners: [style.borderRadius, ground.borderRadius, strip.getAttribute('rx'), bar.getAttribute('rx')],
      // Chromium rounds an outline down to whole pixels here, so this is what the stylesheet was given.
      line: style.getPropertyValue('--relay-frame-line') || style.outlineWidth,
      ground: [ground.top, ground.right, ground.backgroundColor],
      fonts: [...new Set([...section.querySelectorAll('svg')].map((svg) => svg.getAttribute('font-family')))],
      words: getComputedStyle(section.querySelector('text')).fontFamily,
    }
  })
}

test('a closed section takes the corners, the lines and the font of the look', async (t) => {
  const own = {
    corners: ['7px', '7px', '3', '4'],
    line: '1px',
    ground: ['6px', '-6px'],
    fonts: ['system-ui, sans-serif'],
    words: 'system-ui, sans-serif',
  }
  const plain = await frameOf(t, longPlan.scene)
  assert.deepEqual(plain, { ...own, ground: [...own.ground, plain.ground[2]] })
  assert.notEqual(plain.ground[2], 'rgba(0, 0, 0, 0)')
  const themed = await frameOf(t, {
    ...longPlan.scene, look: { ...look, corners: 'square', line: 'heavy', font: 'bitter' },
  })
  assert.deepEqual(themed, {
    corners: ['0px', '0px', '0', '0'],
    line: '1.5px',
    ground: plain.ground,
    fonts: ["'Relay Bitter', system-ui, sans-serif"],
    words: '"Relay Bitter", system-ui, sans-serif',
  })
})

test('a page can draw the frame of a section its own way', async (t) => {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } })
  t.after(() => page.close())
  const html = value(renderFigure(longPlan.scene, { instanceId: 'shop' }))
  await page.setContent('<!doctype html><style>' + css +
    '.relay-figure { --relay-frame-line: 3px; --relay-frame-inset: 3px; --relay-frame-fill: rgb(1, 2, 3) }</style>' + html)
  const frame = await page.locator('.relay-section').first().evaluate((section) => {
    const { outlineWidth, outlineOffset } = getComputedStyle(section)
    const { top, right, backgroundColor } = getComputedStyle(section, '::before')
    return [outlineWidth, outlineOffset, top, right, backgroundColor]
  })
  assert.deepEqual(frame, ['3px', '-3px', '3px', '3px', 'rgb(1, 2, 3)'])
})
