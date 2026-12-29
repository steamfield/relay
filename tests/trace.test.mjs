/** Following the connections of a still flowchart, one part at a time. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { article, open } from './gantt-page.mjs'

const read = (name) => readFileSync(new URL(`fixtures/complex-systems/${name}.md`, import.meta.url), 'utf8')
const battle = await article(read('battle'))
const fence = (...lines) => ['```mermaid', ...lines, '```', ''].join('\n')
const opens = await article([
  fence('flowchart LR', 'a[Site] --> b[Orders] -->|Save| c[Books]', '%%@relay 1', '%%@view shop "Shop"'),
  fence('flowchart LR', 'd[Desk]', '%%@relay 1', '%%@view shop.b'),
].join('\n'))

const part = (page, id) => page.locator(`[data-layout]:visible [data-node="${id}"]`)
const panel = (page, name) => page.getByRole('group', { name })
const lists = (page, name) => panel(page, name).getByRole('list').evaluateAll((all) => all.map((list) => [
  list.getAttribute('aria-label') ?? document.getElementById(list.getAttribute('aria-labelledby'))?.textContent,
  [...list.querySelectorAll('button')].map((button) => button.textContent.trim()),
]))
/** The parts the drawing in sight shows at full strength. */
const lit = (page) => page.locator('[data-layout]:visible [data-node]').evaluateAll((all) => {
  const strength = (el) => (el instanceof SVGElement || el instanceof HTMLElement ? Number(getComputedStyle(el).opacity) : 1)
  const shown = (el) => { let k = 1; for (let at = el; at; at = at.parentElement) k *= strength(at); return k }
  return all.filter((el) => shown(el) > 0.9).map((el) => el.dataset.node).sort()
})
/** The panel comes with code that loads after the figure. */
const ready = (page) => page.getByRole('button', { name: 'Follow a connection' }).waitFor()

test('a part shows where its links come from and lead, with their words', async (t) => {
  const page = await open(t, battle)
  await ready(page)
  await part(page, 'dns').click()
  assert.deepEqual(await lists(page, 'Global traffic manager'), [
    ['From', ['Clients', 'Payment processor · Notify', 'Monitoring · Drain']],
    ['To', ['Ingress East', 'Ingress West · On failure']],
  ])
  assert.deepEqual(await lit(page), ['a', 'b', 'dns', 'payment', 'telemetry', 'user'])
})

test('a button walks on to the next part, scrolls it into view and keeps the hop marked', async (t) => {
  for (const column of [1088, 328]) {
    const page = await open(t, battle, { column })
    await ready(page)
    await page.getByRole('button', { name: 'Follow a connection' }).click()
    assert.equal(await panel(page, 'Clients').count(), 1)
    await panel(page, 'Clients').getByRole('button', { name: 'Global traffic manager' }).click()
    await panel(page, 'Global traffic manager').getByRole('button', { name: 'Ingress West · On failure' }).click()
    assert.deepEqual(await lit(page), ['b', 'bx', 'by', 'dns'])
    const marked = panel(page, 'Ingress West').locator('button[aria-current]')
    assert.deepEqual(await marked.allTextContents(), ['Global traffic manager · On failure'])
    const inside = await part(page, 'b').locator('.face').evaluate((face) => {
      const box = face.getBoundingClientRect(), map = face.closest('.relay-map').getBoundingClientRect()
      return box.left >= map.left - 1 && box.right <= map.right + 1
    })
    assert.ok(inside, 'at ' + column)
  }
})

test('the keyboard selects, walks along links and clears', async (t) => {
  const page = await open(t, battle)
  await ready(page)
  await page.getByRole('button', { name: 'Follow a connection' }).focus()
  await page.keyboard.press('Enter')
  await panel(page, 'Clients').getByRole('button', { name: 'Global traffic manager' }).focus()
  await page.keyboard.press('Enter')
  assert.equal(await panel(page, 'Global traffic manager').count(), 1)
  assert.ok(await page.evaluate(() => document.activeElement !== document.body))
  await page.keyboard.press('Escape')
  assert.equal(await page.getByRole('list', { name: 'From' }).count(), 0)
  assert.equal((await lit(page)).length, await page.locator('[data-layout]:visible [data-node]').count())
})

test('a click on empty space clears', async (t) => {
  const page = await open(t, battle)
  await ready(page)
  await part(page, 'dns').click()
  assert.equal(await panel(page, 'Global traffic manager').count(), 1)
  await page.locator('.relay-map').click({ position: { x: 3, y: 3 } })
  assert.equal(await panel(page, 'Global traffic manager').count(), 0)
})

test('the selection stays when the width swaps the drawing', async (t) => {
  const page = await open(t, battle)
  await ready(page)
  await part(page, 'dns').click()
  await page.setViewportSize({ width: 360, height: 800 })
  assert.deepEqual(await lit(page), ['a', 'b', 'dns', 'payment', 'telemetry', 'user'])
})

test('a part that opens still opens, and its connections are reached from the others', async (t) => {
  const page = await open(t, opens)
  await part(page, 'a').click()
  await panel(page, 'Site').getByRole('button', { name: 'Orders' }).click()
  assert.deepEqual(await lists(page, 'Orders'), [['From', ['Site']], ['To', ['Books · Save']]])
  await page.getByRole('button', { name: 'Explore Orders', exact: true }).first().click()
  assert.equal(await page.evaluate(() => window.articles[0].current().path), 'shop.b')
  assert.equal(await panel(page, 'Orders').count(), 0)
})

test('print shows every part at full strength', async (t) => {
  const page = await open(t, battle)
  await ready(page)
  await part(page, 'dns').click()
  await page.emulateMedia({ media: 'print' })
  assert.equal((await lit(page)).length, await page.locator('[data-layout]:visible [data-node]').count())
  assert.equal(await panel(page, 'Global traffic manager').isVisible(), false)
})

test('a figure with a story and a sequence have nothing to follow', async (t) => {
  const page = await open(t, await article(read('system')))
  await page.locator('figure').first().waitFor()
  await page.evaluate(() => new Promise((done) => setTimeout(done, 300)))
  assert.equal(await page.getByRole('button', { name: 'Follow a connection' }).count(), 0)
  assert.equal(await page.locator('[data-from]').count(), 0)
})

test('a figure published before links said their ends draws and has nothing to follow', async (t) => {
  const page = await open(t, battle.replace(/ data-(from|to|label)="[^"]*"/g, ''))
  await page.evaluate(() => new Promise((done) => setTimeout(done, 300)))
  await part(page, 'dns').click()
  assert.equal(await page.getByRole('button', { name: 'Follow a connection' }).count(), 0)
  assert.equal(await page.getByRole('list', { name: 'From' }).count(), 0)
})

test('labels from a document stay text', async (t) => {
  const source = fence('flowchart LR', 'a["Say &lt;b&gt;hi&lt;/b&gt;"] -->|"1 &lt; 2"| b[Bank]', '%%@relay 1')
  const page = await open(t, await article(source))
  await page.waitForFunction(() => document.querySelector('[data-from]'))
  await page.waitForTimeout(200)
  await part(page, 'b').click()
  assert.deepEqual(await lists(page, 'Bank'), [['From', ['Say <b>hi</b> · 1 < 2']]])
})
