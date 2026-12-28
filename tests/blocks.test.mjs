/** How Blocks gives a part, its legend and the marks of a chart solid sides. */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { renderSvg } from '@steamfield/relay/render'
import { chromium } from 'playwright-core'
import { value } from './fixtures.mjs'
import { fence, near, scenesOf } from './look-fixtures.mjs'
import { checkTheme, linesOnAuthorsGround } from './theme-checks.mjs'

checkTheme('blocks', {
  'every word and line can be read against what is behind it': [linesOnAuthorsGround],
})

let browser
before(async () => { browser = await chromium.launch() })
after(() => browser?.close())

async function draw(t, source, options) {
  const [scene] = await scenesOf(fence(source))
  const page = await browser.newPage()
  t.after(() => page.close())
  await page.setContent(value(renderSvg(scene, { theme: 'blocks', ...options })))
  return page
}

const shop = 'flowchart LR\n  shop[Shop] --> db[(Orders)]\n  %%@relay 1'

test('a side fits the depth reserved for a part, a legend sample and a participant', async (t) => {
  const page = await draw(t, shop)
  const depth = (element) => {
    const face = element.querySelector('.face').getBBox()
    const sides = [...element.querySelectorAll('[data-fill=shade]')].map((side) => side.getBBox())
    return [Math.max(...sides.map((s) => s.x + s.width)) - face.x - face.width,
      Math.max(...sides.map((s) => s.y + s.height)) - face.y - face.height]
  }
  near(await page.locator('[data-node=shop]').evaluate(depth), [6, 6])
  near(await page.locator('[data-legend] > g').first().evaluate(depth), [4, 4])
  const sequence = await draw(t, 'sequenceDiagram\n  A->>B: Hello', { layout: 'compact' })
  near(await sequence.locator('[data-node=A]').evaluate(depth), [4, 4])
})

test('a round piece has a curved side right up to both tangents', async (t) => {
  const page = await draw(t, 'flowchart LR\n  a((Circle)) --> b[Next]')
  const gaps = await page.locator('[data-node=a]').evaluate((part) => {
    const { width, height } = part.querySelector('.face').getBBox()
    const r = width / 2
    const sides = [...part.querySelectorAll('[data-fill=shade]')]
    const onSide = (angle, radius) => {
      const point = new DOMPoint(r + 6 + radius * Math.cos(angle), height / 2 + 6 + radius * Math.sin(angle))
      return sides.some((side) => side.isPointInFill(point))
    }
    const wrong = []
    for (let degrees = -40; degrees <= 130; degrees += 5) {
      const angle = degrees * Math.PI / 180
      if (!onSide(angle, r - 0.5) || onSide(angle, r + 0.5)) wrong.push(degrees)
    }
    return wrong
  })
  assert.deepEqual(gaps, [])
})

test('the two shades of a store follow the paper when a reader changes mode', async (t) => {
  const shades = async (mode) => {
    const page = await draw(t, shop, { mode })
    return page.locator('[data-node=db] [data-fill=shade]').evaluateAll((sides) => sides.map((side) => ({
      fill: side.getAttribute('fill'), dark: side.style.getPropertyValue('--own-dark'),
    })))
  }
  const light = await shades('light'), dark = await shades('dark')
  assert.equal(light.length, 2)
  assert.notEqual(light[0].fill, light[1].fill)
  for (const [i, side] of light.entries()) {
    assert.equal(dark[i].fill, side.dark)
    assert.notEqual(side.fill, dark[i].fill)
  }
})

test('a bar stops at its axis in either direction, even when shorter than its bevel', async (t) => {
  for (const up of [true, false]) {
    const header = up ? 'xychart' : 'xychart horizontal'
    const page = await draw(t, header + '\n  x-axis [a, b, c]\n  bar [0, 0.1, 100]')
    const bars = await page.locator('g.face').evaluate((picture) => {
      const box = (el) => {
        const { x, y, width, height } = el.getBBox()
        return [x, y, x + width, y + height]
      }
      const faces = [...picture.querySelectorAll('rect[data-fill]')].filter((face) => {
        const { width, height } = face.getBBox()
        return width && height
      })
      const sides = [...picture.querySelectorAll('[data-fill=shade]')]
      return { faces: faces.map(box), sides: sides.map(box) }
    })
    assert.equal(bars.faces.length, 2)
    assert.equal(bars.sides.length, 2)
    for (const [i, [x, y, right, bottom]] of bars.faces.entries())
      near(bars.sides[i], up ? [right, y, right + 5, bottom] : [x, bottom, right, bottom + 5])
  }
})

test('the arrow back into a current state meets the outer edge of its action side', async () => {
  const [scene] = structuredClone(await scenesOf(fence(`stateDiagram-v2
  [*] --> paid
  paid --> sent
  sent --> paid
  %%@relay 1
  %%@step pay "Paid"
  %%@send start -> paid`)))
  for (const layout of ['wide', 'compact']) {
    const { routes, boxes } = scene.layouts[layout]
    const out = routes.find(({ key }) => key === 'paid>sent')
    const back = routes.find(({ key }) => key === 'sent>paid')
    // Come back along the outgoing link so it enters on the right or below.
    back.points = out.points.toReversed()
    back.distances = out.distances.map((d) => out.distances.at(-1) - d).reverse()
    const { x, y, w, h } = boxes.find(({ id }) => id === 'paid')
    const tip = back.points.at(-1)
    const svg = value(renderSvg(scene, { theme: 'blocks', layout, step: 'pay' }))
    const arrow = /data-terminal="sent&gt;paid".*?translate\(([\d.]+) ([\d.]+)\)/.exec(svg)
    near(arrow.slice(1), tip.x === x + w ? [x + w + 6, tip.y] : [tip.x, y + h + 6])
  }
})
