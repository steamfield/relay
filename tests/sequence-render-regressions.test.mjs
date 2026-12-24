/** Arrow shapes and meanings that depend on direction or line style. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium } from 'playwright-core'
import { renderSvg } from '@steamfield/relay'
import { value } from './fixtures.mjs'
import { scene } from './sequence-fixtures.mjs'

test('a left-facing half arrow keeps its side of the line at either end', async (t) => {
  const diagram = structuredClone(scene)
  diagram.edges[0].ends = { from: 'half-bottom', to: 'none' }
  diagram.edges[2].ends = { from: 'none', to: 'half-top' }
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage()
  await page.setContent(value(renderSvg(diagram)))
  const sides = await page.evaluate(() => {
    const bounds = (element) => element.getBoundingClientRect()
    const routes = document.querySelectorAll('[data-route]')
    const ends = document.querySelectorAll('[data-terminal]')
    return [0, 2].map((i) => {
      const line = bounds(routes[i]).y
      const head = bounds(ends[i].querySelector('path'))
      return [head.top < line, head.bottom > line]
    })
  })
  assert.deepEqual(sides, [[false, true], [true, false]])
})

test('dotted open arrows alone do not put reply in the legend', () => {
  const diagram = structuredClone(scene)
  for (const edge of diagram.edges.slice(2)) edge.ends = { from: 'none', to: 'open' }
  const svg = value(renderSvg(diagram))
  const key = svg.split('data-legend=')[1] ?? ''
  assert.deepEqual([...key.matchAll(/<text [^>]*>([^<]*)</g)].map((m) => m[1]), ['message', 'without waiting'])
})

test('a message with no words still shows its number above the arrow', () => {
  const diagram = structuredClone(scene)
  diagram.edges[0].label = ''
  diagram.sequence.items[0].number = '10'
  for (const layout of Object.values(diagram.layouts)) layout.routes[0].label = null
  const svg = value(renderSvg(diagram))
  const numbers = [...svg.matchAll(/<text [^>]*y="(\d+)"[^>]*>10<\/text>/g)]
  assert.deepEqual(numbers.map((m) => Number(m[1])), [110])
})

test('a complete accessible description flows into the participant list with one full stop', () => {
  const diagram = { ...scene, accessible: { description: 'The shop checks the card.' } }
  const svg = value(renderSvg(diagram))
  const description = svg.match(/<desc [^>]*>(.*?)<\/desc>/)[1]
  assert.match(description, /^The shop checks the card\. Checkout, Payments, Card provider\./)
})
