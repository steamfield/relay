/** Sentences for links that go through marks, and what a drawing must leave out. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium } from 'playwright-core'
import { compile } from '@steamfield/relay'
import { renderFigure, renderSvg } from '@steamfield/relay/render'
import { value } from './fixtures.mjs'
import { scene } from './state-fixtures.mjs'

const shapes = { start: 'circle', end: 'circle', choice: 'diamond', fork: 'square', join: 'square' }
const names = { start: 'Start', end: 'End', choice: 'Choice', fork: 'Split', join: 'Join' }

/**
 * Stands every part in a row, with each link over the top from one to the other.
 *
 * @param parts - The ID of each part, with its name, or with `{ mark }`.
 * @param links - From, to and the text.
 * @param holds - The parts of a composite state called Shipping.
 */
function diagram(parts, links, holds = []) {
  const groups = holds.length ? [{ id: 'Shipping', label: 'Shipping', nodes: holds, inside: null }] : []
  const nodes = Object.entries(parts).map(([id, part]) => ({
    ...scene.nodes[0], id, label: names[part.mark] ?? part, group: holds.includes(id) ? 'Shipping' : null,
    ...(part.mark && { mark: part.mark, shape: shapes[part.mark] }),
  }))
  const edges = links.map(([from, to, label = '']) => ({ ...scene.edges[0], id: from + '>' + to, from, to, label }))
  const boxes = nodes.map(({ id, mark, label }, i) => ({
    ...scene.layouts.wide.boxes[0], id, x: 20 + i * 160, y: 80, lines: mark ? [] : [label],
    ...(mark && { w: 30, h: 30, titleY: 0, detailY: 30 }),
  }))
  const areas = groups.map(({ id }) => ({
    id, x: 20, y: 200, w: 300, h: 100, headingX: 34, headingY: 223, headingWidth: 60,
  }))
  const middle = (id) => {
    const { x, y, w } = [...boxes, ...areas].find((box) => box.id === id)
    return { x: x + w / 2, y }
  }
  const routes = edges.map(({ id, from, to, label }) => {
    const [a, b] = [middle(from), middle(to)]
    const points = [a, { x: a.x, y: 40 }, { x: b.x, y: 40 }, b]
    const [up, across, down] = [a.y - 40, Math.abs(a.x - b.x), b.y - 40]
    return {
      key: id, points, distances: [0, up, up + across, up + across + down],
      label: label ? { x: (a.x + b.x) / 2, y: 34 } : null,
    }
  })
  const layout = { width: 1600, height: 320, solves: 0, boxes, groups: areas, routes }
  return { ...scene, nodes, edges, groups, layouts: { wide: layout, compact: layout } }
}

/** The paragraph under a figure that says its links. */
function said(view) {
  const caption = value(renderFigure(view, { instanceId: 'order' })).split('<figcaption>')[1]
  return caption.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
}

test('a split and a join say what starts together and what is waited for', () => {
  const text = said(diagram(
    { paid: 'Paid', split: { mark: 'fork' }, pack: 'Packing', bill: 'Billing', meet: { mark: 'join' }, sent: 'Sent' },
    [['paid', 'split'], ['split', 'pack'], ['split', 'bill'], ['pack', 'meet'], ['bill', 'meet', 'card charged'], ['meet', 'sent']],
  ))
  assert.match(text, /After Paid, all of them start: Packing, Billing\. After all of Packing and Billing \(card charged\), it goes to Sent\./)
  assert.doesNotMatch(text, /Split|Join/)
})

test('a choice after a choice is said by where each leads, with neither mark named', () => {
  const text = said(diagram(
    { cart: 'Cart', stock: { mark: 'choice' }, pay: { mark: 'choice' }, paid: 'Paid', lost: 'Lost', stop: { mark: 'end' } },
    [['cart', 'stock'], ['stock', 'pay', 'in stock'], ['stock', 'stop', 'sold out'], ['pay', 'paid', 'approved'], ['pay', 'lost', 'declined']],
  ))
  assert.match(text, /After Cart, one or the other: Paid or Lost if in stock, the end if sold out\./)
  assert.match(text, /After Cart \(in stock\), one or the other: Paid if approved, Lost if declined\./)
  assert.doesNotMatch(text, /Choice/)
})

test('two choices that lead back to each other still get their sentences', () => {
  const text = said(diagram(
    { cart: 'Cart', a: { mark: 'choice' }, b: { mark: 'choice' }, paid: 'Paid' },
    [['cart', 'a'], ['a', 'b', 'yes'], ['b', 'a', 'again'], ['b', 'paid', 'done']],
  ))
  assert.match(text, /After Cart, it goes to this point again or Paid if yes\./)
  assert.match(text, /After Cart \(yes\), one or the other: this point again if again, Paid if done\./)
})

test('a choice that leads back to itself does not say it goes to another state', async () => {
  const source = 'stateDiagram-v2\nstate c <<choice>>\nCart --> c\nc --> c : wait\nc --> Paid : ready'
  const text = said(value(await compile(source)))
  assert.match(text, /After Cart, one or the other: this point again if wait, Paid if ready\./)
})

test('a condition that already starts with "if" or "otherwise" does not get another', () => {
  const text = said(diagram(
    { cart: 'Cart', check: { mark: 'choice' }, paid: 'Paid', lost: 'Lost' },
    [['cart', 'check'], ['check', 'paid', 'if approved'], ['check', 'lost', 'otherwise']],
  ))
  assert.match(text, /one or the other: Paid if approved, Lost otherwise\./)
})

test('a composite state has a start and an end of its own', () => {
  const text = said(diagram(
    { begin: { mark: 'start' }, first: { mark: 'start' }, pack: 'Packing', done: { mark: 'end' } },
    [['begin', 'Shipping'], ['first', 'pack'], ['pack', 'done']],
    ['first', 'pack', 'done'],
  ))
  assert.match(text, /It starts at Shipping\. Shipping starts at Packing\. Packing is an end of Shipping\./)
})

test('a state called Start needs no more than its name beside the start mark', () => {
  const text = said(diagram({ begin: { mark: 'start' }, go: 'Start' }, [['begin', 'go', 'power on']]))
  assert.match(text, /It starts at Start: power on\./)
  assert.doesNotMatch(text, /Start \(/)
})

test('the name of a mark is never drawn, and the legend leaves out marks that are not there', () => {
  const view = diagram(
    { begin: { mark: 'start' }, paid: 'Paid', split: { mark: 'fork' }, pack: 'Packing' },
    [['begin', 'paid'], ['paid', 'split'], ['split', 'pack']],
  )
  for (const layout of ['wide', 'compact']) {
    const words = [...value(renderSvg(view, { layout })).matchAll(/<text [^>]*>([^<]*)</g)].map((m) => m[1])
    assert.deepEqual(words, ['Paid', 'Packing', 'starts here', 'all of them start'])
  }
})

test('the words of the legend stay inside a drawing that is narrower than they are', async (t) => {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage()
  for (const kind of ['fork', 'join']) {
    const links = kind === 'join' ? 'A --> bar\nB --> bar' : 'bar --> A\nbar --> B'
    const figure = value(await compile(`stateDiagram-v2\nstate bar <<${kind}>>\n${links}`))
    await page.setContent(value(renderFigure(figure, { instanceId: 'bar' })))
    const spare = await page.$$eval('svg[data-layout]', (drawings) => drawings.map((svg) =>
      svg.viewBox.baseVal.x + svg.viewBox.baseVal.width - svg.getBBox.call(svg.querySelector('[data-legend]')).width))
    assert.equal(spare.length, 2)
    assert.ok(spare.every((room) => room >= 14), kind + ' leaves ' + spare)
  }
})

for (const [type, source] of [
  ['flowchart', 'flowchart LR\nA --> B\nclick A "/a"'],
  ['state', 'stateDiagram-v2\nA --> B\nclick A href "/a"'],
  ['class', 'classDiagram\nA --> B\nlink A "/a"'],
])
  test('the keyboard visits a link in a ' + type + ' figure once, and still finds it in an SVG', async (t) => {
    const browser = await chromium.launch()
    t.after(() => browser.close())
    const page = await browser.newPage()
    const view = value(await compile(source))
    const stops = async (html) => {
      await page.setContent(html)
      const seen = []
      for (let i = 0; i < 6; i++) {
        await page.keyboard.press('Tab')
        seen.push(await page.evaluate(() => document.activeElement.closest('a') && !!document.activeElement.closest('svg')))
      }
      return seen.filter((inSvg) => inSvg !== null)
    }
    const inFigure = new Set(await stops(value(renderFigure(view, { instanceId: 'one' }))))
    assert.deepEqual([...inFigure], [false])
    assert.ok((await stops(value(renderSvg(view)))).includes(true))
  })
