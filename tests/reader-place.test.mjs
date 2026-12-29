/** What a page takes for the diagram in sight, and whether a reader can see the control they are on. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { article, follow, open, settled, system, task } from './gantt-page.mjs'

const read = (name) => readFileSync(new URL(`fixtures/complex-systems/${name}.md`, import.meta.url), 'utf8')
const rollout = await article(read('rollout'))
const commerce = await article(read('system'))
const current = (page) => page.evaluate(() => {
  const { path, step } = window.articles[0].current()
  return { path, step }
})

test('after a task is followed, the destination is the current diagram, until the reader returns', async (t) => {
  const page = await open(t, rollout)
  await follow(page, 'keys')
  assert.deepEqual(await current(page), { path: 'commerce.db', step: undefined })
  await page.getByRole('button', { name: /^Return to/ }).click()
  assert.equal((await current(page)).path, 'rollout')
  await follow(page, 'review')
  assert.equal((await current(page)).path, 'commerce.work')
})

test('the keyboard follows a task to the same current diagram, also when it was open already', async (t) => {
  const page = await open(t, rollout)
  for (let visit = 0; visit < 2; visit++) {
    await page.locator('figure[data-type=gantt] a[data-task=keys]').first().focus()
    await page.keyboard.press('Enter')
    assert.equal((await current(page)).path, 'commerce.db')
    await page.getByRole('button', { name: /^Return to/ }).click()
    assert.equal((await current(page)).path, 'rollout')
  }
})

test('the current step is the one in sight, after a choice, a replay and a scrub', async (t) => {
  const page = await open(t, commerce)
  const step = async () => (await current(page)).step
  assert.equal(await step(), undefined)
  await page.getByRole('button', { name: 'Paid', exact: true }).click()
  assert.equal(await step(), 'paid')
  await page.evaluate(() => window.articles[0].current().player.seek(0))
  await page.waitForFunction(() => window.articles[0].current().step === undefined)
})

const story = (name) => `\`\`\`mermaid
flowchart LR
  a[${name} shop] --> b[${name} bank]
%%@relay 1
%%@view ${name} "${name}"
%%@step paid "Paid"
%%@send a -> b "Pay"
%%@step kept "Kept"
%%@state b done "Kept"
\`\`\`
`

test('a story that plays on doesn’t take over from the diagram in use', async (t) => {
  const page = await open(t, await article(story('east') + '\nText.\n\n' + story('west')))
  await page.getByRole('button', { name: 'Paid', exact: true }).last().click()
  const result = await page.evaluate(() => {
    const [host] = window.articles
    let changes = 0
    document.addEventListener('relay-change', () => changes++)
    host.current(0).player.seek(1e9)
    host.current(0).player.select('kept')
    return [host.current().path, host.current().step, host.current(0).step, changes]
  })
  assert.deepEqual(result, ['west', 'paid', 'kept', 0])
})

for (const key of ['Tab', 'Shift+Tab'])
  test(`${key} never puts the focus behind the playback panel on a small phone`, async (t) => {
    const page = await open(t, commerce, { column: 288, height: 640 })
    const root = system(page, 'Order processing')
    await root.locator('.relay-map').first().focus().catch(() => {})
    const seen = new Set()
    if (key === 'Shift+Tab') await page.evaluate(() => {
      const last = [...document.querySelectorAll('[data-relay-active] :is(button, summary, input)')]
        .filter((el) => el.getClientRects().length).at(-1)
      last.focus()
    })
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press(key)
      await settled(page)
      const found = await page.evaluate(() => {
        const at = document.activeElement
        const name = at.getAttribute('aria-label') ?? at.textContent.trim()
        // The map itself scrolls under the panel. Only what's on it has to be clear.
        if (at.matches('.relay-map') || !at.closest('.relay-map, .relay-scope')) return { name }
        const box = at.getBoundingClientRect()
        const dock = document.querySelector('[data-relay-active] figure:not([data-relay-away]) .relay-dock')
        const { top, bottom } = dock.getBoundingClientRect()
        return { name, control: true, covered: box.top < bottom - 1 && box.bottom > top + 1, inside: box.bottom <= innerHeight + 1 && box.top >= -1 }
      })
      if (!found.control) continue
      seen.add(found.name)
      assert.equal(found.covered, false, found.name + ' is covered')
    }
    assert.ok(seen.has('Explore Payments'), [...seen].join(', '))
  })

test('a sequence that skips a branch says how many of its messages it plays', async (t) => {
  const page = await open(t, commerce)
  await page.getByRole('button', { name: 'Explore Payments' }).click()
  await page.getByText('6 of 7 messages on this path', { exact: true }).waitFor()
})
