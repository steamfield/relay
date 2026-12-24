/** What the system says about its plans, even on a page without scripts. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { prepareDocument } from '@steamfield/relay/publish'
import { figure } from '../dist/render/figure.js'
import { value } from './fixtures.mjs'
import { plan } from './gantt-fixtures.mjs'
import { mount, open } from './gantt-page.mjs'
import { five, one, shop, two } from './planned-fixtures.mjs'

const [store, payments] = value(await prepareDocument(shop, { strict: true })).roots[0].views
const single = one.views['shop.payments']
const tasks = five.views['shop.payments']
const provider = 'Move to the new card provider'
const sentence = 'Planned: Move to the new card provider, 11 to 22 January'
const render = (planned, view = payments) =>
  value(figure(view.scene, view.id, 'auto', undefined, false, { planned }))
const show = (t, planned, column = 1088) => open(t, render(planned), { scripts: false, column })
const line = '.relay-planned'
const rest = '.relay-planned-rest'
const words = async (locator) => (await locator.allInnerTexts()).map((s) => s.replace(/\s+/g, ' ').trim())
const links = (locator) => locator.locator('a').evaluateAll((links) => links.map((a) =>
  [a.textContent, a.dataset.task, a.dataset.relayTo, a.getAttribute('href')]))

test('an empty task list adds nothing to the figure', () => {
  const plain = value(figure(payments.scene, payments.id))
  assert.doesNotMatch(plain, /relay-planned/)
  assert.equal(render([]), plain)
})

for (const [view, planned, expected] of [
  [payments, single, sentence],
  [store, two.views.shop, 'Under way for Card provider: Move to the new card provider, 11 to 22 January'],
]) {
  test('between the drawing and the caption the reader sees “' + expected + '”', async (t) => {
    const page = await open(t, render(planned, view), { scripts: false })
    assert.equal(await page.locator('.relay-map + div.relay-planned + figcaption').count(), 1)
    assert.deepEqual(await words(page.locator(line + ' p')), [expected])
    assert.deepEqual(await links(page.locator(line)), [[provider, 'provider', 'plan', '#plan-v0']])
    assert.equal(await page.locator(rest).count(), 0)
  })
}

test('exactly three tasks each get a paragraph with no count or extra list', async (t) => {
  const page = await show(t, tasks.slice(0, 3))
  assert.deepEqual(await words(page.locator(line + ' p')), [
    'Under way: Move to the new card provider, 11 to 22 January',
    'Planned: Refunds in one click, 1 to 5 February',
    'Planned for Retries: Retry failed charges, 8 to 12 February',
  ])
  assert.equal(await page.locator(rest).count(), 0)
})

test('the count below the map leads to the fourth task and the list comes before the steps', async (t) => {
  const page = await show(t, tasks)
  const shown = page.locator(line)
  assert.match((await words(shown)).join(''), /and 2 more in Checkout rebuild$/)
  assert.deepEqual(await links(shown), [
    [provider, 'provider', 'plan', '#plan-v0'],
    ['Refunds in one click', 'refunds', 'plan', '#plan-v0'],
    ['Retry failed charges', 'retry', 'plan', '#plan-v0'],
    ['2 more in Checkout rebuild', 'receipts', 'plan', '#plan-v0'],
  ])
  assert.equal(await page.locator('figcaption .relay-relations + ul.relay-planned-rest + .relay-transcript')
    .count(), 1)
  assert.deepEqual(await words(page.locator(rest + ' li')), [
    'Planned: Receipts by email, 1 to 5 March',
    'Planned: Gift cards, 8 to 19 March',
  ])
  assert.deepEqual(await links(page.locator(rest)), [
    ['Receipts by email', 'receipts', 'plan', '#plan-v0'],
    ['Gift cards', 'gifts', 'plan', '#plan-v0'],
  ])
})

test('plans with the same title and task ID have separate counts and destinations', async (t) => {
  const other = { ...tasks[3], plan: 'warehouse', figureId: 'warehouse-v0', name: 'Print receipts' }
  const page = await show(t, [...tasks.slice(0, 4), other, tasks[4]])
  const shown = page.locator(line)
  assert.match((await words(shown)).join(''), /and 2 more in Checkout rebuild and 1 more in Checkout rebuild$/)
  assert.deepEqual((await links(shown)).slice(3), [
    ['2 more in Checkout rebuild', 'receipts', 'plan', '#plan-v0'],
    ['1 more in Checkout rebuild', 'receipts', 'warehouse', '#warehouse-v0'],
  ])
})

test('the fourth task alone gives an untitled plan a way back', async (t) => {
  const page = await show(t, tasks.slice(0, 4).map(({ title, ...entry }) => entry))
  assert.deepEqual((await links(page.locator(line))).slice(3), [
    ['1 more in the plan', 'receipts', 'plan', '#plan-v0'],
  ])
  assert.deepEqual(await words(page.locator(rest + ' li')), ['Planned: Receipts by email, 1 to 5 March'])
})

test('a screen reader encounters each of the five task names once in the whole figure', async (t) => {
  const page = await show(t, tasks)
  // Chromium exposes each link's words as StaticText as well as the accessible name of the link.
  const cdp = await page.context().newCDPSession(page)
  const { nodes } = await cdp.send('Accessibility.getFullAXTree')
  const spoken = nodes.filter((n) => n.role.value === 'StaticText').map((n) => n.name.value).join(' ')
  const names = [provider, 'Refunds in one click', 'Retry failed charges', 'Receipts by email', 'Gift cards']
  for (const name of names) {
    assert.equal(spoken.split(name).length - 1, 1, name)
    assert.equal(await page.getByRole('link', { name, exact: true }).count(), 1, name)
  }
})

test('markup and quotes stay literal in names, dates, counts and link addresses', async (t) => {
  const task = 'id" data-extra="task'
  const path = 'plan."a&b"'
  const id = 'plan" data-extra="address'
  const entry = {
    ...single[0], task, plan: path, figureId: id, title: '<i>Cards & "cash"</i>',
    parts: ['A < B'], name: '<b>Pay "now" & save</b>', when: '1 < 2 <em>March</em>',
  }
  const page = await show(t, [{ ...entry, task: 'a"b' }, tasks[1], tasks[2], entry])
  assert.deepEqual((await links(page.locator(line)))[0], ['<b>Pay "now" & save</b>', 'a"b', path, '#' + id])
  assert.deepEqual((await links(page.locator(line))).at(-1), [
    '1 more in <i>Cards & "cash"</i>', task, path, '#' + id,
  ])
  assert.deepEqual(await words(page.locator(rest + ' li')), [
    'Planned for A < B: <b>Pay "now" & save</b>, 1 < 2 <em>March</em>',
  ])
  assert.deepEqual(await links(page.locator(rest)), [['<b>Pay "now" & save</b>', task, path, '#' + id]])
  assert.equal(await page.locator('[data-extra]').count(), 0)
})

test('an Arabic task name stays between its English lead and date', async (t) => {
  const page = await show(t, [{ ...single[0], name: 'تحديث الدفع' }])
  const row = page.locator(line + ' p')
  assert.deepEqual(await words(row), ['Planned: تحديث الدفع, 11 to 22 January'])
  const ordered = await row.evaluate((p) => {
    const name = p.querySelector('a').getBoundingClientRect()
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT)
    const range = document.createRange()
    let lead, date
    while (walker.nextNode()) {
      const node = walker.currentNode
      range.selectNodeContents(node)
      if (node.data.includes('Planned')) lead = range.getBoundingClientRect().right
      if (node.data.includes('11')) {
        range.setStart(node, node.data.indexOf('11'))
        range.setEnd(node, range.startOffset + 2)
        date = range.getBoundingClientRect().left
      }
    }
    return lead <= name.left && name.right <= date
  })
  assert.ok(ordered)
})

test('a missing plan leaves plain words for the task, the count and the text version', async (t) => {
  const page = await show(t, tasks.map(({ figureId, ...entry }) => entry))
  const shown = (await words(page.locator(line))).join('')
  assert.match(shown, /Under way: Move to the new card provider, 11 to 22 January/)
  assert.match(shown, /and 2 more in Checkout rebuild/)
  assert.deepEqual(await words(page.locator(rest + ' li')), [
    'Planned: Receipts by email, 1 to 5 March', 'Planned: Gift cards, 8 to 19 March',
  ])
  assert.equal(await page.locator('.relay-planned a, .relay-planned-rest a').count(), 0)
})

test('all 60 tasks for one part fit in three sentences and a list of 57', async (t) => {
  const planned = Array.from({ length: 60 }, (_, i) => ({
    ...single[0], task: 't' + i, name: 'Change ' + i, parts: ['Retries'],
  }))
  const page = await show(t, planned)
  const shown = await links(page.locator(line))
  assert.deepEqual(shown.map(([name]) => name), [
    'Change 0', 'Change 1', 'Change 2', '57 more in Checkout rebuild',
  ])
  assert.equal(shown[3][1], 't3')
  assert.deepEqual(await words(page.locator(rest + ' li')), Array.from({ length: 57 }, (_, i) =>
    'Planned for Retries: Change ' + (i + 3) + ', 11 to 22 January'))
})

test('at 328 px an 80-character word wraps inside the outline without widening the page', async (t) => {
  const name = 'W'.repeat(80)
  const page = await show(t, [{ ...single[0], name }], 328)
  const link = page.getByRole('link', { name, exact: true })
  assert.equal(await link.count(), 1)
  const bounds = await link.evaluate((a) => {
    const box = a.closest('.relay-planned').getBoundingClientRect()
    const text = document.createRange()
    text.selectNodeContents(a)
    const lines = [...text.getClientRects()]
    return {
      wraps: lines.some((rect) => rect.top > lines[0].top),
      inside: lines.every((r) => r.left >= box.left && r.right <= box.right &&
        r.top >= box.top && r.bottom <= box.bottom),
      fits: box.width <= 328 && document.documentElement.scrollWidth <= innerWidth,
    }
  })
  assert.deepEqual(bounds, { wraps: true, inside: true, fits: true })
})

test('the task, count and text links each have a target at least 24 px high', async (t) => {
  const page = await show(t, tasks)
  const heights = await page.locator('.relay-planned a, .relay-planned-rest a')
    .evaluateAll((links) => links.map((a) => a.getBoundingClientRect().height))
  assert.equal(heights.length, 6)
  assert.ok(heights.every((height) => height >= 24), heights.join(', '))
})

test('without scripts the task name takes the reader to the plan figure', async (t) => {
  const target = value(figure(plan.scene, 'plan-v0'))
  const page = await open(t, render(single) + target, { scripts: false })
  const link = page.getByRole('link', { name: provider, exact: true })
  assert.equal(await link.count(), 1)
  await link.click()
  await page.locator('figure#plan-v0:target').waitFor()
})

test('the line prints below the drawing and moves below the caption after playback starts', async (t) => {
  const page = await open(t, '<main>' + render(single) + '</main>', {
    mount: false, reducedMotion: 'no-preference',
  })
  await page.emulateMedia({ media: 'print' })
  const printed = page.locator('.relay-planned:visible')
  assert.deepEqual(await words(printed), [sentence])
  const caption = page.locator('figcaption:visible')
  const first = await printed.boundingBox()
  const map = await page.locator('.relay-map').boundingBox()
  assert.ok(map.y + map.height <= first.y)
  assert.ok(first.y + first.height <= (await caption.boundingBox()).y)
  await page.emulateMedia({ media: 'screen' })
  await mount(page)
  await page.getByRole('button', { name: 'Play from start' }).click()
  await page.emulateMedia({ media: 'print' })
  await caption.waitFor()
  assert.deepEqual(await words(printed), [sentence])
  const last = await caption.boundingBox()
  assert.ok(last.y + last.height <= (await printed.boundingBox()).y)
})
