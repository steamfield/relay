/** One source and its expected view for each chart besides a pie. */
import assert from 'node:assert/strict'
import { compile } from '@steamfield/relay'
import { renderFigure, renderSvg } from '@steamfield/relay/render'
import { value } from './fixtures.mjs'
import { pieView } from './pictures-fixtures.mjs'

const commands = (path, summary) => `%%@relay 1\n%%@view ${path}\n%%@summary "${summary}"\n`

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']
const plotted = (values) => values.map((y, i) => ({ x: months[i], y }))
const orders = [180, 210, 260, 250, 340, 430]
const goal = [200, 240, 280, 320, 360, 400]
const xychart = `xychart
  title "Orders a day"
  x-axis [Jan, Feb, Mar, Apr, May, Jun]
  y-axis "Orders a day"
  bar "2027" [180, 210, 260, 250, 340, 430]
  line "Goal" [200, 240, 280, 320, 360, 400]
${commands('orders', 'Orders grew in the first half of the year.')}`

const mindmap = `mindmap
  root((Our shop))
    Selling
      Website
      Two shops in town
    Packing
      Check the stock
      Pack within a day
    Delivery
      Bikes in the city
      Post for everywhere else
    Help
      Returns within 30 days
      Answer by phone
${commands('work', 'What the shop does every day.')}`
const topics = [
  ['Our shop', 0],
  ['Selling', 1], ['Website', 2], ['Two shops in town', 2],
  ['Packing', 1], ['Check the stock', 2], ['Pack within a day', 2],
  ['Delivery', 1], ['Bikes in the city', 2], ['Post for everywhere else', 2],
  ['Help', 1], ['Returns within 30 days', 2], ['Answer by phone', 2],
].map(([name, depth]) => ({ name, depth }))

const timeline = `timeline
  title How the shop grew
  section First year
    2023 spring : One shop in town : Orders by phone
    2023 autumn : The website opens
  section Growing
    2024 spring : Delivery by bike the same day
    2024 autumn : A second shop : 1,000 orders a month
${commands('history', 'Two years from one shop to two.')}`

const gitGraph = `gitGraph
  commit id: "Start"
  commit id: "Basket"
  branch payments
  commit id: "Card form"
  commit id: "Refunds" tag: "Trial"
  checkout main
  commit msg: "Fix the totals"
  commit
  merge payments tag: "Version 1"
${commands('changes', 'How payments came into the shop.')}`

const example = (kind, name, source, [path, title, summary], data) => {
  const view = {
    ...pieView,
    path,
    title,
    summary,
    nodes: [{ ...pieView.nodes[0], label: name }],
    picture: { kind, options: {}, own: [], data: { kind, ...data } },
  }
  return { source, view }
}

/** The examples by kind. */
export const typeExamples = {
  xychart: example('xychart', 'Chart', xychart, ['orders', 'Orders a day', 'Orders grew in the first half of the year.'], {
    x: { title: '', names: months },
    y: { title: 'Orders a day' },
    series: [
      { type: 'bar', name: '2027', points: plotted(orders) },
      { type: 'line', name: 'Goal', points: plotted(goal) },
    ],
  }),
  mindmap: example('mindmap', 'Mindmap', mindmap, ['work', '', 'What the shop does every day.'], { topics }),
  timeline: example('timeline', 'Timeline', timeline, ['history', 'How the shop grew', 'Two years from one shop to two.'], {
    sections: [
      { name: 'First year', periods: [
        { name: '2023 spring', events: ['One shop in town', 'Orders by phone'] },
        { name: '2023 autumn', events: ['The website opens'] },
      ] },
      { name: 'Growing', periods: [
        { name: '2024 spring', events: ['Delivery by bike the same day'] },
        { name: '2024 autumn', events: ['A second shop', '1,000 orders a month'] },
      ] },
    ],
  }),
  gitGraph: example('gitGraph', 'Git graph', gitGraph, ['changes', '', 'How payments came into the shop.'], {
    branches: ['main', 'payments'],
    commits: [
      { id: 'Start', branch: 'main', tags: [] },
      { id: 'Basket', branch: 'main', tags: [] },
      { id: 'Card form', branch: 'payments', tags: [] },
      { id: 'Refunds', branch: 'payments', tags: ['Trial'] },
      { message: 'Fix the totals', branch: 'main', tags: [], parents: [1] },
      { branch: 'main', tags: [] },
      { branch: 'main', tags: ['Version 1'], merges: 'payments', parents: [5, 3] },
    ],
  }),
}

/** Measures the words, their smallest enclosing shapes and the branches in a drawing. */
export async function look(browsers, t, scene, { layout = 'wide', theme = 'light', engine = 'chromium' } = {}) {
  const page = await browsers[engine].newPage()
  t.after(() => page.close())
  await page.setContent('<style>body{margin:0}svg{display:block}</style>' + value(renderSvg(scene, { layout, theme })))
  return page.evaluate(() => {
    const drawing = document.querySelector('[data-node="picture"]')
    const all = (names) => [...drawing.querySelectorAll(names)]
    const isPainted = (color) => color !== 'none' && !/, 0\)$/.test(color)
    const place = (element) => {
      const { left, top, right, bottom } = element.getBoundingClientRect()
      return { left, top, right, bottom, x: (left + right) / 2, y: (top + bottom) / 2 }
    }
    /** An outline is half outside its shape, so a shape is measured without it. */
    const shapeOf = (element) => {
      const { x, y, width, height } = element.getBBox()
      const matrix = element.getScreenCTM()
      const [start, end] = [new DOMPoint(x, y), new DOMPoint(x + width, y + height)].map((p) => p.matrixTransform(matrix))
      return {
        left: start.x, top: start.y, right: end.x, bottom: end.y, x: (start.x + end.x) / 2, y: (start.y + end.y) / 2,
        name: element.localName, corner: Number(element.getAttribute('rx')), fill: getComputedStyle(element).fill,
      }
    }
    const isArrowhead = ({ left, right, top, bottom }) => Math.max(right - left, bottom - top) < 15
    const filled = all('rect, path, circle, polygon').filter((shape) => isPainted(getComputedStyle(shape).fill)).map(shapeOf)
    const boxes = filled.filter((shape) => !isArrowhead(shape))
    const area = ({ left, right, top, bottom }) => (right - left) * (bottom - top)
    const texts = all('text').filter((text) => text.textContent.trim()).map((text) => {
      const matrix = text.getScreenCTM()
      const { fill, fontSize } = getComputedStyle(text)
      const words = place(text)
      const [box] = boxes
        .filter(({ left, right, top, bottom }) => left < words.x && words.x < right && top < words.y && words.y < bottom)
        .sort((a, b) => area(a) - area(b))
      return {
        ...words, box, fill, size: parseFloat(fontSize) * matrix.a, name: text.textContent.replace(/\s/g, ''),
      }
    })
    const branches = all('path')
      .filter((path) => !isPainted(getComputedStyle(path).fill))
      .map((path) => getComputedStyle(path).strokeWidth)
    const { width, height } = document.querySelector('svg').getBoundingClientRect()
    return { width, height, texts, branches }
  })
}

/** Each line of a list with the lines under it, as a reader finds them on a page. */
export async function listOf(browsers, t, source) {
  const page = await browsers.chromium.newPage({ javaScriptEnabled: false })
  t.after(() => page.close())
  await page.setContent(value(renderFigure(value(await compile(source)), { instanceId: 'words' })))
  const details = page.locator('figcaption details.relay-numbers')
  assert.equal(await details.locator('summary').innerText(), 'See it as a list')
  assert.equal(await details.evaluate((element) => element.open), false)
  await details.locator('summary').click()
  assert.ok(await details.getByRole('listitem').first().isVisible())
  return details.evaluate((element) => {
    const read = (list) => [...list.children].map((item) => {
      const inside = item.querySelector(':scope > ul, :scope > ol')
      const words = [...item.childNodes].filter((node) => node !== inside).map((node) => node.textContent).join('').trim()
      return inside ? [words, read(inside)] : words
    })
    return read(element.querySelector('ul, ol'))
  })
}

/** What a screen reader says after the title of the drawing. */
export async function spoken(browsers, t, source) {
  const page = await browsers.chromium.newPage({ javaScriptEnabled: false })
  t.after(() => page.close())
  await page.setContent(value(renderSvg(value(await compile(source)))))
  return page.locator('svg > desc').textContent()
}
