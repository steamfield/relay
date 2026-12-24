/** What the line of planned tasks looks like where its words alone can't say it. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { prepareDocument } from '@steamfield/relay/publish'
import { figure } from '../dist/render/figure.js'
import { value } from './fixtures.mjs'
import { open } from './gantt-page.mjs'
import { five, one, shop } from './planned-fixtures.mjs'

const payments = value(await prepareDocument(shop, { strict: true })).roots[0].views[1]
const single = one.views['shop.payments']
const render = (planned) => value(figure(payments.scene, payments.id, 'auto', undefined, false, { planned }))
const left = (locator) => locator.evaluate((element) => {
  const range = document.createRange()
  range.selectNodeContents(element)
  return Math.round(range.getBoundingClientRect().left)
})

for (const column of [1088, 328]) {
  test(`at ${column} px the outline has four equal sides and its words start under each other and the caption's`, async (t) => {
    const page = await open(t, render(five.views['shop.payments']), { scripts: false, column })
    const sides = await page.locator('.relay-planned').evaluate((line) => {
      const style = getComputedStyle(line)
      return ['Top', 'Right', 'Bottom', 'Left'].map((side) =>
        [style[`border${side}Width`], style[`border${side}Style`], style[`border${side}Color`]].join(' '))
    })
    assert.deepEqual(sides, Array(4).fill('1px solid rgb(123, 137, 131)'))
    assert.equal(await left(page.locator('.relay-planned p').first()), await left(page.locator('figcaption > strong')))
  })
}

test('an Arabic part stays before the task it is named for', async (t) => {
  const page = await open(t, render([{ ...single[0], parts: ['بنك'], name: 'تحديث الدفع' }]), { scripts: false })
  const [part, name] = await page.locator('.relay-planned p').evaluate((p) => {
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT)
    const range = document.createRange()
    const found = {}
    while (walker.nextNode()) for (const word of ['بنك', 'تحديث الدفع']) {
      const at = walker.currentNode.data.indexOf(word)
      if (at < 0) continue
      range.setStart(walker.currentNode, at)
      range.setEnd(walker.currentNode, at + word.length)
      found[word] = range.getBoundingClientRect()
    }
    return [found['بنك'].right, found['تحديث الدفع'].left]
  })
  assert.ok(part < name, `${part} is not before ${name}`)
})

test('the English between an Arabic part and an English one stays between them', async (t) => {
  const page = await open(t, render([{ ...single[0], parts: ['بنك', 'Card provider'] }]), { scripts: false })
  const lefts = await page.locator('.relay-planned p').evaluate((p) => {
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT)
    const range = document.createRange()
    const found = {}
    while (walker.nextNode()) for (const word of ['بنك', ' and ', 'Card provider']) {
      const at = walker.currentNode.data.indexOf(word)
      if (at < 0 || word in found) continue
      range.setStart(walker.currentNode, at)
      range.setEnd(walker.currentNode, at + word.length)
      found[word] = range.getBoundingClientRect().left
    }
    return ['بنك', ' and ', 'Card provider'].map((word) => found[word])
  })
  assert.deepEqual(lefts, lefts.toSorted((a, b) => a - b))
  assert.ok(lefts.every(Number.isFinite))
})

test('the ring around a wrapped link leaves the words above and below it alone', async (t) => {
  // Words wider than the column start a line of their own in any font.
  const page = await open(t, render([{ ...single[0], name: 'W'.repeat(80), when: 'W'.repeat(30) }]), { scripts: false, column: 328 })
  await page.locator('.relay-planned a').focus()
  const gaps = await page.locator('.relay-planned a').evaluate((link) => {
    const { outlineWidth, outlineOffset } = getComputedStyle(link)
    const reach = parseFloat(outlineWidth) + parseFloat(outlineOffset)
    const words = document.createRange()
    words.selectNodeContents(link.parentElement.firstChild)
    const above = words.getBoundingClientRect().bottom
    words.selectNodeContents(link.parentElement.lastChild)
    const below = [...words.getClientRects()].at(-1).top
    const lines = [...link.getClientRects()]
    return [lines[0].top - reach - above, below - lines.at(-1).bottom - reach]
  })
  // These are the boxes of the font, which leave at least a pixel of room under and over the letters.
  assert.ok(gaps.every((gap) => gap >= -1), gaps.join(', '))
})

test('under a player the outline starts where the controls do, and in print under the caption again', async (t) => {
  const page = await open(t, '<main>' + render(single) + '</main>')
  const edge = (selector) => page.locator(selector).first().evaluate((e) => Math.round(e.getBoundingClientRect().left))
  assert.equal(await edge('.relay-planned'), await edge('.relay-stage'))
  await page.emulateMedia({ media: 'print' })
  const caption = page.locator('figcaption:visible > strong')
  await caption.waitFor()
  assert.equal(await left(page.locator('.relay-planned p')), await left(caption))
})

test('on a phone a date goes to the next line whole, and a very long one still wraps inside the outline', async (t) => {
  const long = '28 December 2026, 08:00 to 22 January 2027, 18:00, at the latest'
  const page = await open(t, render([single[0], { ...single[0], when: long }]), { scripts: false, column: 328 })
  const dates = await page.locator('.relay-planned p').evaluateAll((lines) => lines.map((line) => {
    const words = document.createRange()
    words.selectNodeContents(line.lastChild)
    const rects = [...words.getClientRects()]
    const inside = rects.every(({ right }) => right <= line.getBoundingClientRect().right)
    return [new Set(rects.map(({ top }) => top)).size, inside]
  }))
  assert.deepEqual(dates, [[1, true], [2, true]])
})
